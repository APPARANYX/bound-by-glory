// One in-process battle per Defold application, in two QuickJS runtimes on their own threads. No QuickJS
// libc bindings: the only JS source is the packaged bundle, and input goes through JSON.parse.
//
// The simulation: QuickJS takes 20-40 ms a tick for a full battle, which would stall rendering, so Lua
// submits one input, carries on drawing and polls for the result. Only its worker touches its context
// while a tick is pending; start, submit, poll and wait run on the Lua thread.
//
// The painter: the same bundle and battle in a second runtime, with a Canvas 2D (canvas_ext.cpp), paints
// the ground's tiles with the Lab's own painter (terrain-art.js) while the battle runs. A tile takes tens
// of milliseconds, so it never waits on a tick nor a tick on it. Damage reaches it as the battle's
// impacts, replayed in order (terrain.impact is deterministic), inside the paint requests.
#define DLIB_LOG_DOMAIN "BraidSim"
// The browser build runs the bundle in the page's own JS (live.script, html5.run): nothing here for it.
#include <dmsdk/extension/extension.hpp>
#if !defined(DM_PLATFORM_HTML5)
#include <dmsdk/dlib/thread.h>
#include <dmsdk/dlib/mutex.h>
#include <dmsdk/dlib/condition_variable.h>
#include <dmsdk/dlib/buffer.h>
#include <dmsdk/dlib/hash.h>
#include <dmsdk/gamesys/script.h>
extern "C" {
#include <dmsdk/lua/lua.h>
#include <dmsdk/lua/lauxlib.h>
}
#include "quickjs.h"
#include "canvas_ext.h"
// PNG only, its functions private to this file (the engine has its own image code).
#define STB_IMAGE_STATIC
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_NO_STDIO
#include "stb_image.h"
#include <string.h>
#include <stdlib.h>
#include <deque>
#include <string>
#include <vector>

namespace {

// One runtime and the function it runs per job: the battle's tick, or its tick.paint.
struct Engine {
    JSRuntime* runtime = 0;
    JSContext* context = 0;
    JSValue fn = JS_UNDEFINED;
};

std::string Describe(JSContext* context) {
    JSValue err = JS_GetException(context);
    JSValue stack = JS_GetPropertyStr(context, err, "stack");
    const char* desc = JS_ToCString(context, err);
    const char* trace = JS_ToCString(context, stack);
    std::string text = std::string("BRAID: ") + (desc ? desc : "exception") + " " + (trace ? trace : "");
    JS_FreeCString(context, desc);
    JS_FreeCString(context, trace);
    JS_FreeValue(context, stack);
    JS_FreeValue(context, err);
    return text;
}

// Promise jobs (an image's onload, set as the browser does after the script that set its src).
void Jobs(Engine& e) {
    JSContext* ctx;
    while (JS_ExecutePendingJob(e.runtime, &ctx) > 0) {
    }
}

void Close(Engine& e) {
    if (e.context) {
        JS_FreeValue(e.context, e.fn);
        JS_FreeContext(e.context);
    }
    if (e.runtime) JS_FreeRuntime(e.runtime);
    e = Engine();
}

// The bundle evaluates to a factory: factory(options JSON) starts the battle and returns its tick.
// paint: take tick.paint instead, with the Canvas 2D installed first. Returns "" or the error.
std::string Open(Engine& e, const char* bundle, size_t length, const char* options, bool paint) {
    e.runtime = JS_NewRuntime();
    if (!e.runtime) return "QuickJS allocation failed";
    JS_SetMemoryLimit(e.runtime, 256 * 1024 * 1024);
    JS_SetMaxStackSize(e.runtime, 4 * 1024 * 1024);
    e.context = JS_NewContext(e.runtime);
    if (!e.context) return "No JS context";
    if (paint) BraidCanvasInstall(e.context);
    JSValue factory = JS_Eval(e.context, bundle, length, paint ? "painter.js" : "simulation.js", JS_EVAL_TYPE_GLOBAL);
    if (JS_IsException(factory)) return Describe(e.context);
    if (!JS_IsFunction(e.context, factory)) {
        JS_FreeValue(e.context, factory);
        return "Bad BRAID bundle";
    }
    JSValue arg = JS_NewString(e.context, options);
    JSValue tick = JS_Call(e.context, factory, JS_UNDEFINED, 1, &arg);
    JS_FreeValue(e.context, arg);
    JS_FreeValue(e.context, factory);
    if (JS_IsException(tick)) return Describe(e.context);
    if (paint) {
        e.fn = JS_GetPropertyStr(e.context, tick, "paint");
        JS_FreeValue(e.context, tick);
    } else
        e.fn = tick;
    if (!JS_IsFunction(e.context, e.fn)) return "Bad BRAID bundle";
    Jobs(e);
    return "";
}

// Runs one job on the calling thread. Returns false and sets out to the error on an exception.
bool Run(Engine& e, const std::string& in, std::string& out) {
    JS_UpdateStackTop(e.runtime);
    JSValue arg = JS_NewStringLen(e.context, in.data(), in.size());
    JSValue result = JS_Call(e.context, e.fn, JS_UNDEFINED, 1, &arg);
    JS_FreeValue(e.context, arg);
    if (JS_IsException(result)) {
        out = Describe(e.context);
        return false;
    }
    Jobs(e);
    size_t length;
    const char* text = JS_ToCStringLen(e.context, &length, result);
    JS_FreeValue(e.context, result);
    if (!text) {
        out = Describe(e.context);
        return false;
    }
    out.assign(text, length);
    JS_FreeCString(e.context, text);
    return true;
}

Engine sim, painter;
dmThread::Thread simThread, paintThread;
dmMutex::HMutex lock;
dmConditionVariable::HConditionVariable wake;
bool running;  // the worker threads exist

// The simulation's one job at a time.
bool pending;  // a submitted input not yet taken
bool busy;     // a tick in progress or a result not yet collected
bool done;     // a result (or an error) waits to be collected
bool failed;
std::string input, output;

// The painter's queue and its finished tiles (header JSON, then the tile's rows bottom-up, premultiplied).
struct Painted {
    std::string header, pixels;
};
std::deque<std::string> paintQueue;
// Sheets the game gave while the painter runs: it takes them before its next job (it owns the canvases).
struct Given {
    std::string name;
    int w, h;
    std::vector<unsigned char> rgba;  // or, w == 0, PNG bytes to decode first
};
// Decodes a PNG given as bytes, then hands the sheet to the canvas (on the thread that owns it).
void Install(Given& g) {
    if (g.w == 0) {
        int w, h, n;
        unsigned char* px = stbi_load_from_memory(g.rgba.data(), (int)g.rgba.size(), &w, &h, &n, 4);
        if (!px) {
            unsigned char none[4] = {0, 0, 0, 0};
            BraidCanvasImage(g.name.c_str(), 1, 1, none);  // the painter goes on without it
            return;
        }
        BraidCanvasImage(g.name.c_str(), w, h, px);
        stbi_image_free(px);
    } else
        BraidCanvasImage(g.name.c_str(), g.w, g.h, g.rgba.data());
}
std::deque<Given> given;
std::deque<Painted> paintDone;
bool painting;  // a paint job in progress

void SimWork(void*) {
    dmMutex::Lock(lock);
    for (;;) {
        while (running && !pending) dmConditionVariable::Wait(wake, lock);
        if (!running) break;
        std::string in;
        in.swap(input);
        pending = false;
        dmMutex::Unlock(lock);
        std::string out;
        bool ok = Run(sim, in, out);
        dmMutex::Lock(lock);
        output.swap(out);
        failed = !ok;
        done = true;
        dmConditionVariable::Broadcast(wake);
    }
    dmMutex::Unlock(lock);
}

// The game's textures: rows from the bottom, alpha premultiplied (as image.load_buffer gives them).
void ForGame(const std::vector<unsigned char>& rgba, int w, int h, std::string& out) {
    out.resize((size_t)w * h * 4);
    for (int y = 0; y < h; y++) {
        const unsigned char* from = rgba.data() + (size_t)(h - 1 - y) * w * 4;
        unsigned char* to = (unsigned char*)&out[(size_t)y * w * 4];
        for (int x = 0; x < w; x++, from += 4, to += 4) {
            unsigned a = from[3];
            to[0] = (unsigned char)((from[0] * a + 127) / 255);
            to[1] = (unsigned char)((from[1] * a + 127) / 255);
            to[2] = (unsigned char)((from[2] * a + 127) / 255);
            to[3] = (unsigned char)a;
        }
    }
}

void PaintWork(void*) {
    dmMutex::Lock(lock);
    for (;;) {
        while (running && paintQueue.empty()) dmConditionVariable::Wait(wake, lock);
        if (!running) break;
        std::string in = paintQueue.front();
        paintQueue.pop_front();
        painting = true;
        std::deque<Given> sheets;
        sheets.swap(given);
        dmMutex::Unlock(lock);
        for (size_t i = 0; i < sheets.size(); i++) Install(sheets[i]);
        Painted p;
        std::string out;
        if (!Run(painter, in, out)) {
            JSValue msg = JS_NewString(painter.context, out.c_str());
            const char* q = 0;
            JSValue quoted = JS_JSONStringify(painter.context, msg, JS_UNDEFINED, JS_UNDEFINED);
            q = JS_ToCString(painter.context, quoted);
            p.header = std::string("{\"error\":") + (q ? q : "\"paint failed\"") + ",\"q\":" + in + "}";
            JS_FreeCString(painter.context, q);
            JS_FreeValue(painter.context, quoted);
            JS_FreeValue(painter.context, msg);
        } else if (out.find("\"need\"") != std::string::npos)
            p.header = "{\"wait\":" + out + ",\"q\":" + in + "}";  // its pictures not all there: ask again
        else if (out.find("{\"cropRuns\":") == 0)
            // battle.js returns one compact JSON object. Forward its rows without
            // reading the preceding tile's canvas or allocating a pixel payload.
            p.header = "{\"q\":" + in + "," + out.substr(1);
        else if (out.find("\"w\"") == std::string::npos)
            p.header = "{\"q\":" + in + "}";  // impacts only: nothing painted
        else {
            int w, h;
            const std::vector<unsigned char>& rgba = BraidCanvasPainted(&w, &h);
            if ((size_t)w * h * 4 == rgba.size()) ForGame(rgba, w, h, p.pixels);
            p.header = "{\"size\":" + out + ",\"q\":" + in + "}";
        }
        dmMutex::Lock(lock);
        painting = false;
        paintDone.push_back(p);
    }
    dmMutex::Unlock(lock);
}

void StopWorkers() {
    if (!running) return;
    dmMutex::Lock(lock);
    running = false;
    dmConditionVariable::Broadcast(wake);
    dmMutex::Unlock(lock);
    dmThread::Join(simThread);
    dmThread::Join(paintThread);
    pending = busy = done = failed = painting = false;
    paintQueue.clear();
    paintDone.clear();
    for (size_t i = 0; i < given.size(); i++) Install(given[i]);  // given, not taken yet: for the next battle
    given.clear();
}

void CloseBattle() {
    StopWorkers();
    Close(sim);
    Close(painter);
    BraidCanvasReset();
}

// braid_sim.start(bundle, options JSON): a new battle (and its painter).
int Start(lua_State* L) {
    size_t length;
    const char* bundle = luaL_checklstring(L, 1, &length);
    const char* options = luaL_optstring(L, 2, "{}");
    CloseBattle();
    std::string err = Open(sim, bundle, length, options, false);
    if (err.empty()) err = Open(painter, bundle, length, options, true);
    if (!err.empty()) {
        CloseBattle();
        return luaL_error(L, "%s", err.c_str());
    }
    running = true;
    pending = busy = done = failed = painting = false;
    simThread = dmThread::New(SimWork, 16 * 1024 * 1024, 0, "braid_sim");
    paintThread = dmThread::New(PaintWork, 16 * 1024 * 1024, 0, "braid_paint");
    return 0;
}

int Submit(lua_State* L) {
    size_t length;
    const char* json = luaL_checklstring(L, 1, &length);
    if (!running) return luaL_error(L, "No BRAID battle");
    if (busy) return luaL_error(L, "BRAID tick already pending");
    dmMutex::Lock(lock);
    input.assign(json, length);
    pending = busy = true;
    dmConditionVariable::Broadcast(wake);
    dmMutex::Unlock(lock);
    return 0;
}

// Pushes the collected result, or raises the tick's error. Called with the lock held and done set.
int Collect(lua_State* L) {
    std::string out;
    out.swap(output);
    bool bad = failed;
    done = busy = failed = false;
    dmMutex::Unlock(lock);
    if (bad) return luaL_error(L, "%s", out.c_str());
    lua_pushlstring(L, out.data(), out.size());
    return 1;
}

int Poll(lua_State* L) {
    if (!running || !busy) return 0;
    dmMutex::Lock(lock);
    if (!done) {
        dmMutex::Unlock(lock);
        return 0;
    }
    return Collect(L);
}

int Wait(lua_State* L) {
    if (!running || !busy) return luaL_error(L, "No BRAID tick pending");
    dmMutex::Lock(lock);
    while (!done) dmConditionVariable::Wait(wake, lock);
    return Collect(L);
}

// Submit and wait: one tick on the worker, the caller blocked meanwhile.
int Tick(lua_State* L) {
    Submit(L);
    return Wait(L);
}

// braid_sim.paint(request JSON): queue a tile (battle.js paint).
int Paint(lua_State* L) {
    size_t length;
    const char* json = luaL_checklstring(L, 1, &length);
    if (!running) return luaL_error(L, "No BRAID battle");
    dmMutex::Lock(lock);
    paintQueue.push_back(std::string(json, length));
    dmConditionVariable::Broadcast(wake);
    dmMutex::Unlock(lock);
    return 0;
}

// braid_sim.painted(): the next finished tile as header JSON and its pixels as a buffer (stream "rgba",
// ready for resource.create_texture; nil when it has none), or nil when none is finished.
int PaintedTile(lua_State* L) {
    if (!running) return 0;
    dmMutex::Lock(lock);
    if (paintDone.empty()) {
        dmMutex::Unlock(lock);
        return 0;
    }
    Painted p;
    std::swap(p, paintDone.front());
    paintDone.pop_front();
    dmMutex::Unlock(lock);
    lua_pushlstring(L, p.header.data(), p.header.size());
    if (p.pixels.empty()) return 1;
    const dmBuffer::StreamDeclaration rgba[] = {{dmHashString64("rgba"), dmBuffer::VALUE_TYPE_UINT8, 4}};
    dmBuffer::HBuffer buffer = 0;
    if (dmBuffer::Create((uint32_t)(p.pixels.size() / 4), rgba, 1, &buffer) != dmBuffer::RESULT_OK)
        return luaL_error(L, "BRAID: no buffer for a tile");
    void* bytes = 0;
    uint32_t size = 0;
    dmBuffer::GetBytes(buffer, &bytes, &size);
    memcpy(bytes, p.pixels.data(), size < p.pixels.size() ? size : p.pixels.size());
    dmScript::PushBuffer(L, dmScript::LuaHBuffer(buffer, dmScript::OWNER_LUA));
    return 2;
}

// braid_sim.image(name, png): a picture for the painter (terrain-art.js's sheets) as PNG bytes, decoded on
// the painter's thread; or braid_sim.image(name, width, height, pixels): already decoded, rows from the top,
// RGBA or RGB, not premultiplied. Any time; kept for later battles.
int Image(lua_State* L) {
    const char* name = luaL_checkstring(L, 1);
    Given g;
    g.name = name;
    size_t length;
    if (lua_gettop(L) == 2) {
        const unsigned char* png = (const unsigned char*)luaL_checklstring(L, 2, &length);
        g.w = g.h = 0;
        g.rgba.assign(png, png + length);
    } else {
        int w = luaL_checkint(L, 2), h = luaL_checkint(L, 3);
        const unsigned char* px = (const unsigned char*)luaL_checklstring(L, 4, &length);
        if (w <= 0 || h <= 0) return luaL_error(L, "Bad image size");
        size_t n = (size_t)w * h;
        g.w = w, g.h = h;
        if (length == n * 4)
            g.rgba.assign(px, px + length);
        else if (length == n * 3) {
            g.rgba.resize(n * 4);
            for (size_t i = 0; i < n; i++) {
                memcpy(&g.rgba[i * 4], px + i * 3, 3);
                g.rgba[i * 4 + 3] = 255;
            }
        } else
            return luaL_error(L, "Bad image data");
    }
    if (!running) {
        Install(g);
        return 0;
    }
    dmMutex::Lock(lock);
    given.push_back(g);
    dmMutex::Unlock(lock);
    return 0;
}

ExtensionResult Init(ExtensionParams* params) {
    lock = dmMutex::New();
    wake = dmConditionVariable::New();
    static const luaL_Reg api[] = {{"start", Start}, {"submit", Submit},       {"poll", Poll},
                                   {"wait", Wait},   {"tick", Tick},           {"paint", Paint},
                                   {"painted", PaintedTile}, {"image", Image}, {0, 0}};
    luaL_register(params->m_L, "braid_sim", api);
    lua_pop(params->m_L, 1);
    return EXTENSION_RESULT_OK;
}

ExtensionResult Final(ExtensionParams*) {
    CloseBattle();
    dmConditionVariable::Delete(wake);
    dmMutex::Delete(lock);
    return EXTENSION_RESULT_OK;
}

ExtensionResult Register(HExtension ext) {
    ExtensionSetInitializeFn(ext, Init);
    ExtensionSetFinalizeFn(ext, Final);
    return EXTENSION_RESULT_OK;
}
}  // namespace

DM_DECLARE_EXTENSION(BraidSim, Register, 0);

#else
// The engine still links the extension by name: one that does nothing.
static ExtensionResult RegisterNothing(HExtension) { return EXTENSION_RESULT_OK; }
DM_DECLARE_EXTENSION(BraidSim, RegisterNothing, 0);
#endif  // !DM_PLATFORM_HTML5
