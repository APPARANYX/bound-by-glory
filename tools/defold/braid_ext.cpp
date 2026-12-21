// One in-process simulation per Defold application. No QuickJS libc bindings.
// The only JS source is the packaged bundle. Input goes through JSON.parse.
#define DLIB_LOG_DOMAIN "BraidSim"
#include <dmsdk/extension/extension.hpp>
extern "C" {
#include <dmsdk/lua/lua.h>
#include <dmsdk/lua/lauxlib.h>
}
#include "quickjs.h"
#include <string.h>

static JSRuntime* runtime;
static JSContext* context;
static JSValue advance;

static void CloseBattle() {
    if (context) {
        JS_FreeValue(context, advance);
        JS_FreeContext(context);
        context = 0;
    }
    if (runtime) JS_FreeRuntime(runtime);
    runtime = 0;
}

static int Exception(lua_State* L) {
    JSValue err = JS_GetException(context);
    JSValue stack = JS_GetPropertyStr(context, err, "stack");
    const char* desc = JS_ToCString(context, err);
    const char* trace = JS_ToCString(context, stack);
    lua_pushfstring(L, "BRAID: %s %s", desc ? desc : "exception", trace ? trace : "");
    JS_FreeCString(context, desc);
    JS_FreeCString(context, trace);
    JS_FreeValue(context, stack);
    JS_FreeValue(context, err);
    return lua_error(L);
}

static int Start(lua_State* L) {
    size_t length;
    const char* bundle = luaL_checklstring(L, 1, &length);
    CloseBattle();
    runtime = JS_NewRuntime();
    if (!runtime) return luaL_error(L, "QuickJS allocation failed");
    JS_SetMemoryLimit(runtime, 128 * 1024 * 1024);
    context = JS_NewContext(runtime);
    if (!context) { CloseBattle(); return luaL_error(L, "No JS context"); }
    advance = JS_Eval(context, bundle, length, "simulation.js", JS_EVAL_TYPE_GLOBAL);
    if (JS_IsException(advance)) return Exception(L);
    if (!JS_IsFunction(context, advance)) return luaL_error(L, "Bad BRAID bundle");
    return 0;
}

static int Tick(lua_State* L) {
    size_t length;
    const char* input = luaL_checklstring(L, 1, &length);
    if (!context) return luaL_error(L, "No BRAID battle");
    JS_UpdateStackTop(runtime);
    JSValue arg = JS_NewStringLen(context, input, length);
    JSValue result = JS_Call(context, advance, JS_UNDEFINED, 1, &arg);
    JS_FreeValue(context, arg);
    if (JS_IsException(result)) return Exception(L);
    const char* frame = JS_ToCStringLen(context, &length, result);
    JS_FreeValue(context, result);
    if (!frame) return Exception(L);
    lua_pushlstring(L, frame, length);
    JS_FreeCString(context, frame);
    return 1;
}

static ExtensionResult Init(ExtensionParams* params) {
    static const luaL_Reg api[] = {{"start", Start}, {"tick", Tick}, {0,0}};
    luaL_register(params->m_L, "braid_sim", api);
    lua_pop(params->m_L, 1);
    return EXTENSION_RESULT_OK;
}

static ExtensionResult Final(ExtensionParams*) {
    CloseBattle();
    return EXTENSION_RESULT_OK;
}

static ExtensionResult Register(HExtension ext) {
    ExtensionSetInitializeFn(ext, Init);
    ExtensionSetFinalizeFn(ext, Final);
    return EXTENSION_RESULT_OK;
}
DM_DECLARE_EXTENSION(BraidSim, Register, 0);
