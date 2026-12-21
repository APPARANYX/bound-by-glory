// One in-process simulation per Defold application. No QuickJS libc bindings.
// The only JS source is the packaged bundle. Input goes through JSON.parse.
// A tick runs on its own thread (QuickJS takes 20-40 ms a tick for a full battle, which would stall
// rendering): Lua submits one input, carries on drawing, and polls for the result. Only the worker
// touches the JS context while a tick is pending; start, submit, poll and wait run on the Lua thread.
#define DLIB_LOG_DOMAIN "BraidSim"
#include <dmsdk/extension/extension.hpp>
#include <dmsdk/dlib/thread.h>
#include <dmsdk/dlib/mutex.h>
#include <dmsdk/dlib/condition_variable.h>
extern "C" {
#include <dmsdk/lua/lua.h>
#include <dmsdk/lua/lauxlib.h>
}
#include "quickjs.h"
#include <string.h>
#include <stdlib.h>
#include <string>

static JSRuntime* runtime;
static JSContext* context;
static JSValue advance;

static dmThread::Thread worker;
static dmMutex::HMutex lock;
static dmConditionVariable::HConditionVariable wake;
static bool running;  // the worker thread exists
static bool pending;  // a submitted input not yet taken
static bool busy;     // a tick in progress or a result not yet collected
static bool done;     // a result (or an error) waits to be collected
static bool failed;
static std::string input, output;

static std::string Describe() {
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

// Runs one tick on the calling thread. Returns false and sets out to the error on an exception.
static bool Run(const std::string& in, std::string& out) {
    JS_UpdateStackTop(runtime);
    JSValue arg = JS_NewStringLen(context, in.data(), in.size());
    JSValue result = JS_Call(context, advance, JS_UNDEFINED, 1, &arg);
    JS_FreeValue(context, arg);
    if (JS_IsException(result)) {
        out = Describe();
        return false;
    }
    size_t length;
    const char* frame = JS_ToCStringLen(context, &length, result);
    JS_FreeValue(context, result);
    if (!frame) {
        out = Describe();
        return false;
    }
    out.assign(frame, length);
    JS_FreeCString(context, frame);
    return true;
}

static void Work(void*) {
    dmMutex::Lock(lock);
    for (;;) {
        while (running && !pending) dmConditionVariable::Wait(wake, lock);
        if (!running) break;
        std::string in;
        in.swap(input);
        pending = false;
        dmMutex::Unlock(lock);
        std::string out;
        bool ok = Run(in, out);
        dmMutex::Lock(lock);
        output.swap(out);
        failed = !ok;
        done = true;
        dmConditionVariable::Broadcast(wake);
    }
    dmMutex::Unlock(lock);
}

static void StopWorker() {
    if (!running) return;
    dmMutex::Lock(lock);
    running = false;
    dmConditionVariable::Broadcast(wake);
    dmMutex::Unlock(lock);
    dmThread::Join(worker);
    pending = busy = done = failed = false;
}

static void CloseBattle() {
    StopWorker();
    if (context) {
        JS_FreeValue(context, advance);
        JS_FreeContext(context);
        context = 0;
    }
    if (runtime) JS_FreeRuntime(runtime);
    runtime = 0;
}

static int Start(lua_State* L) {
    size_t length;
    const char* bundle = luaL_checklstring(L, 1, &length);
    CloseBattle();
    runtime = JS_NewRuntime();
    if (!runtime) return luaL_error(L, "QuickJS allocation failed");
    JS_SetMemoryLimit(runtime, 256 * 1024 * 1024);
    JS_SetMaxStackSize(runtime, 4 * 1024 * 1024);
    context = JS_NewContext(runtime);
    if (!context) {
        CloseBattle();
        return luaL_error(L, "No JS context");
    }
    advance = JS_Eval(context, bundle, length, "simulation.js", JS_EVAL_TYPE_GLOBAL);
    if (JS_IsException(advance)) {
        std::string text = Describe();
        CloseBattle();
        return luaL_error(L, "%s", text.c_str());
    }
    if (!JS_IsFunction(context, advance)) {
        CloseBattle();
        return luaL_error(L, "Bad BRAID bundle");
    }
    running = true;
    pending = busy = done = failed = false;
    worker = dmThread::New(Work, 16 * 1024 * 1024, 0, "braid_sim");
    return 0;
}

static int Submit(lua_State* L) {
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
static int Collect(lua_State* L) {
    std::string out;
    out.swap(output);
    bool bad = failed;
    done = busy = failed = false;
    dmMutex::Unlock(lock);
    if (bad) return luaL_error(L, "%s", out.c_str());
    lua_pushlstring(L, out.data(), out.size());
    return 1;
}

static int Poll(lua_State* L) {
    if (!running || !busy) return 0;
    dmMutex::Lock(lock);
    if (!done) {
        dmMutex::Unlock(lock);
        return 0;
    }
    return Collect(L);
}

static int Wait(lua_State* L) {
    if (!running || !busy) return luaL_error(L, "No BRAID tick pending");
    dmMutex::Lock(lock);
    while (!done) dmConditionVariable::Wait(wake, lock);
    return Collect(L);
}

// Submit and wait: one tick on the worker, the caller blocked meanwhile.
static int Tick(lua_State* L) {
    Submit(L);
    return Wait(L);
}

static ExtensionResult Init(ExtensionParams* params) {
    lock = dmMutex::New();
    wake = dmConditionVariable::New();
    static const luaL_Reg api[] = {{"start", Start}, {"submit", Submit}, {"poll", Poll},
                                   {"wait", Wait},   {"tick", Tick},     {0, 0}};
    luaL_register(params->m_L, "braid_sim", api);
    lua_pop(params->m_L, 1);
    return EXTENSION_RESULT_OK;
}

static ExtensionResult Final(ExtensionParams*) {
    CloseBattle();
    dmConditionVariable::Delete(wake);
    dmMutex::Delete(lock);
    return EXTENSION_RESULT_OK;
}

static ExtensionResult Register(HExtension ext) {
    ExtensionSetInitializeFn(ext, Init);
    ExtensionSetFinalizeFn(ext, Final);
    return EXTENSION_RESULT_OK;
}
DM_DECLARE_EXTENSION(BraidSim, Register, 0);
