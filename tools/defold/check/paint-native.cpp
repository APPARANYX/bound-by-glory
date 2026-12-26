// A native paint check for canvas-test.cjs: the game's bundle in QuickJS with the Canvas 2D
// (canvas_ext.cpp), the terrain sheets from raw RGBA files (images.txt). The first argument is the battle's
// options (JSON); each further one a request (battle.js paint), painted into outN.rgba (rows from the top,
// not premultiplied) in the working folder. A request is painted again while its art is still loading.
#include "quickjs.h"
#include "canvas_ext.h"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>

static std::string Slurp(const std::string& path) {
    std::ifstream f(path, std::ios::binary);
    std::stringstream s;
    s << f.rdbuf();
    return s.str();
}
static int Fail(JSContext* ctx) {
    JSValue e = JS_GetException(ctx);
    JSValue stack = JS_GetPropertyStr(ctx, e, "stack");
    const char* a = JS_ToCString(ctx, e);
    const char* b = JS_ToCString(ctx, stack);
    fprintf(stderr, "%s\n%s\n", a ? a : "exception", b ? b : "");
    return 1;
}
static void Jobs(JSRuntime* rt) {
    JSContext* ctx;
    while (JS_ExecutePendingJob(rt, &ctx) > 0) {
    }
}

int main(int argc, char** argv) {
    JSRuntime* rt = JS_NewRuntime();
    JS_SetMemoryLimit(rt, 256 * 1024 * 1024);
    JS_SetMaxStackSize(rt, 4 * 1024 * 1024);
    JSContext* ctx = JS_NewContext(rt);
    BraidCanvasInstall(ctx);
    std::ifstream list("images.txt");
    std::string name;
    int w, h;
    while (list >> name >> w >> h) {
        std::string px = Slurp(name + ".rgba");
        BraidCanvasImage(name.c_str(), w, h, (const unsigned char*)px.data());
    }
    std::string src = Slurp("bundle.js");
    JSValue factory = JS_Eval(ctx, src.data(), src.size(), "bundle.js", JS_EVAL_TYPE_GLOBAL);
    if (JS_IsException(factory)) return Fail(ctx);
    JSValue options = JS_NewString(ctx, argc > 1 ? argv[1] : "{}");
    JSValue tick = JS_Call(ctx, factory, JS_UNDEFINED, 1, &options);
    if (JS_IsException(tick)) return Fail(ctx);
    Jobs(rt);
    JSValue paint = JS_GetPropertyStr(ctx, tick, "paint");
    for (int i = 2; i < argc; i++) {
        auto t0 = std::chrono::steady_clock::now();
        JSValue arg = JS_NewString(ctx, argv[i]);
        JSValue r = JS_UNDEFINED;
        for (int tries = 0; tries < 8; tries++) {
            JS_FreeValue(ctx, r);
            r = JS_Call(ctx, paint, JS_UNDEFINED, 1, &arg);
            if (JS_IsException(r)) return Fail(ctx);
            Jobs(rt);
            const char* text = JS_ToCString(ctx, r);
            bool wait = text && strstr(text, "\"need\"");
            JS_FreeCString(ctx, text);
            if (!wait) break;
        }
        double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        const char* size = JS_ToCString(ctx, r);
        printf("native %s -> %s in %.0f ms\n", argv[i], size, ms);
        int pw, ph;
        const std::vector<unsigned char>& px = BraidCanvasPainted(&pw, &ph);
        std::ofstream out("out" + std::to_string(i - 1) + ".rgba", std::ios::binary);
        out.write((const char*)px.data(), px.size());
        JS_FreeCString(ctx, size);
        JS_FreeValue(ctx, r);
        JS_FreeValue(ctx, arg);
    }
    return 0;
}
