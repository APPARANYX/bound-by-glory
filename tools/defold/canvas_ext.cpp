// A Canvas 2D for the BRAID bundle in QuickJS (native builds), on canvas_ity. canvas.js wraps these
// functions (the global __cv) into the browser's canvas API so the Lab's own painters (terrain-art.js)
// paint the ground in the game. Images are registered from Lua (decoded PNGs) before the bundle runs.
// Everything here runs on the thread that owns the JS context.
#include <dmsdk/sdk.h>
#if !defined(DM_PLATFORM_HTML5)  // the browser build paints on the page's canvas
#define CANVAS_ITY_IMPLEMENTATION
#include "canvas_ity.hpp"
#include "quickjs.h"
#include "canvas_ext.h"
#include <math.h>
#include <string.h>
#include <array>
#include <map>
#include <string>
#include <vector>

namespace {
using canvas_ity::canvas;

struct Surface {
    canvas* cv = 0;                    // null for an image
    std::vector<unsigned char> rgba;  // an image's pixels, or a canvas's last snapshot
    int w = 0, h = 0;
    bool stale = true;  // the snapshot is out of date (a canvas drawn on since)
    // Ready to paint with (canvas_ity's float pixels and their halvings): the whole picture, and the
    // parts drawImage cut from it. Made once per picture; a canvas's go when it is drawn on.
    std::shared_ptr<canvas_ity::pattern_data const> whole;
    std::map<std::array<int, 4>, std::shared_ptr<canvas_ity::pattern_data const> > parts;
};

std::vector<Surface*> surfaces;  // by id; id 0 unused
std::map<std::string, int> images;
std::vector<unsigned char> painted;  // the last output() canvas, for the game
int paintedW, paintedH;

Surface* Get(JSContext* ctx, JSValueConst v) {
    int32_t id = 0;
    JS_ToInt32(ctx, &id, v);
    if (id <= 0 || id >= (int)surfaces.size() || !surfaces[id]) return 0;
    return surfaces[id];
}
canvas* Cv(JSContext* ctx, JSValueConst v) {
    Surface* s = Get(ctx, v);
    if (!s || !s->cv) return 0;
    if (!s->stale) {
        s->stale = true;
        s->whole.reset();
        s->parts.clear();
    }
    return s->cv;
}
double Num(JSContext* ctx, JSValueConst v) {
    double d = 0;
    JS_ToFloat64(ctx, &d, v);
    return d;
}
// The pixels a surface shows now (a canvas: read back once after each change).
const unsigned char* Pixels(Surface* s) {
    if (s->cv && s->stale) {
        s->rgba.resize((size_t)s->w * s->h * 4);
        s->cv->get_image_data(s->rgba.data(), s->w, s->h, s->w * 4, 0, 0);
        s->stale = false;
    }
    return s->rgba.data();
}
std::shared_ptr<canvas_ity::pattern_data const> Part(Surface* s, int x, int y, int w, int h) {
    const unsigned char* p = Pixels(s);
    if (x == 0 && y == 0 && w == s->w && h == s->h) {
        if (!s->whole) s->whole = canvas::make_pattern(p, w, h, s->w * 4);
        return s->whole;
    }
    std::array<int, 4> key = {{x, y, w, h}};
    std::shared_ptr<canvas_ity::pattern_data const>& part = s->parts[key];
    if (!part) {
        if (s->parts.size() > 512) {  // a bound: many one-off cuts of one picture
            s->parts.clear();
            return canvas::make_pattern(p + ((size_t)y * s->w + x) * 4, w, h, s->w * 4);
        }
        part = canvas::make_pattern(p + ((size_t)y * s->w + x) * 4, w, h, s->w * 4);
    }
    return part;
}
int Add(Surface* s) {
    for (size_t i = 1; i < surfaces.size(); i++)
        if (!surfaces[i]) {
            surfaces[i] = s;
            return (int)i;
        }
    if (surfaces.empty()) surfaces.push_back(0);
    surfaces.push_back(s);
    return (int)surfaces.size() - 1;
}

#define ARGS JSContext *ctx, JSValueConst, int argc, JSValueConst *argv
#define N(i) ((float)Num(ctx, argv[i]))
#define CV                       \
    canvas* c = Cv(ctx, argv[0]); \
    if (!c) return JS_UNDEFINED;

JSValue Create(ARGS) {
    int w = (int)Num(ctx, argv[0]), h = (int)Num(ctx, argv[1]);
    Surface* s = new Surface();
    s->w = w < 1 ? 1 : w > 16384 ? 16384 : w;
    s->h = h < 1 ? 1 : h > 16384 ? 16384 : h;
    s->cv = new canvas(s->w, s->h);
    return JS_NewInt32(ctx, Add(s));
}
JSValue Free(ARGS) {
    Surface* s = Get(ctx, argv[0]);
    if (!s || !s->cv) return JS_UNDEFINED;  // images stay
    int32_t id;
    JS_ToInt32(ctx, &id, argv[0]);
    delete s->cv;
    delete s;
    surfaces[id] = 0;
    return JS_UNDEFINED;
}
JSValue Image(ARGS) {
    const char* name = JS_ToCString(ctx, argv[0]);
    if (!name) return JS_EXCEPTION;
    std::map<std::string, int>::iterator it = images.find(name);
    JS_FreeCString(ctx, name);
    if (it == images.end()) return JS_NULL;
    Surface* s = surfaces[it->second];
    JSValue a = JS_NewArray(ctx);
    JS_SetPropertyUint32(ctx, a, 0, JS_NewInt32(ctx, it->second));
    JS_SetPropertyUint32(ctx, a, 1, JS_NewInt32(ctx, s->w));
    JS_SetPropertyUint32(ctx, a, 2, JS_NewInt32(ctx, s->h));
    return a;
}
JSValue SetTransform(ARGS) {
    CV c->set_transform(N(1), N(2), N(3), N(4), N(5), N(6));
    return JS_UNDEFINED;
}
JSValue Alpha(ARGS) {
    CV c->set_global_alpha(N(1));
    return JS_UNDEFINED;
}
JSValue Composite(ARGS) {
    CV c->global_composite_operation = (canvas_ity::composite_operation)(int)Num(ctx, argv[1]);
    return JS_UNDEFINED;
}
JSValue LineWidth(ARGS) {
    CV c->set_line_width(N(1));
    return JS_UNDEFINED;
}
JSValue LineCap(ARGS) {
    CV c->line_cap = (canvas_ity::cap_style)(int)Num(ctx, argv[1]);
    return JS_UNDEFINED;
}
JSValue LineJoin(ARGS) {
    CV c->line_join = (canvas_ity::join_style)(int)Num(ctx, argv[1]);
    return JS_UNDEFINED;
}
JSValue Miter(ARGS) {
    CV c->set_miter_limit(N(1));
    return JS_UNDEFINED;
}
canvas_ity::brush_type Brush(JSContext* ctx, JSValueConst v) {
    return Num(ctx, v) ? canvas_ity::stroke_style : canvas_ity::fill_style;
}
JSValue Color(ARGS) {
    CV c->set_color(Brush(ctx, argv[1]), N(2), N(3), N(4), N(5));
    return JS_UNDEFINED;
}
// stops: a flat array of offset, r, g, b, a (0 to 1).
void Stops(JSContext* ctx, canvas* c, canvas_ity::brush_type type, JSValueConst stops) {
    int64_t n = 0;
    JSValue len = JS_GetPropertyStr(ctx, stops, "length");
    JS_ToInt64(ctx, &n, len);
    JS_FreeValue(ctx, len);
    std::vector<float> v((size_t)n);
    for (int64_t i = 0; i < n; i++) {
        JSValue x = JS_GetPropertyUint32(ctx, stops, (uint32_t)i);
        v[(size_t)i] = (float)Num(ctx, x);
        JS_FreeValue(ctx, x);
    }
    for (size_t i = 0; i + 5 <= v.size(); i += 5)
        c->add_color_stop(type, v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4]);
}
JSValue Linear(ARGS) {
    CV canvas_ity::brush_type t = Brush(ctx, argv[1]);
    c->set_linear_gradient(t, N(2), N(3), N(4), N(5));
    Stops(ctx, c, t, argv[6]);
    return JS_UNDEFINED;
}
JSValue Radial(ARGS) {
    CV canvas_ity::brush_type t = Brush(ctx, argv[1]);
    c->set_radial_gradient(t, N(2), N(3), N(4), N(5), N(6), N(7));
    Stops(ctx, c, t, argv[8]);
    return JS_UNDEFINED;
}
JSValue Pattern(ARGS) {
    CV Surface* src = Get(ctx, argv[2]);
    if (!src || src->cv == c) return JS_UNDEFINED;
    c->set_pattern(Brush(ctx, argv[1]), Part(src, 0, 0, src->w, src->h),
                   (canvas_ity::repetition_style)(int)Num(ctx, argv[3]));
    // Its own matrix (CanvasPattern.setTransform), if any: [type, id, rep, a, b, c, d, e, f].
    if (argc >= 10)
        c->set_pattern_transform(Brush(ctx, argv[1]), N(4), N(5), N(6), N(7), N(8), N(9));
    return JS_UNDEFINED;
}
JSValue Begin(ARGS) {
    CV c->begin_path();
    return JS_UNDEFINED;
}
JSValue MoveTo(ARGS) {
    CV c->move_to(N(1), N(2));
    return JS_UNDEFINED;
}
JSValue LineTo(ARGS) {
    CV c->line_to(N(1), N(2));
    return JS_UNDEFINED;
}
JSValue Close(ARGS) {
    CV c->close_path();
    return JS_UNDEFINED;
}
JSValue Arc(ARGS) {
    CV c->arc(N(1), N(2), N(3), N(4), N(5), Num(ctx, argv[6]) != 0);
    return JS_UNDEFINED;
}
JSValue ArcTo(ARGS) {
    CV c->arc_to(N(1), N(2), N(3), N(4), N(5));
    return JS_UNDEFINED;
}
JSValue Bezier(ARGS) {
    CV c->bezier_curve_to(N(1), N(2), N(3), N(4), N(5), N(6));
    return JS_UNDEFINED;
}
JSValue Quad(ARGS) {
    CV c->quadratic_curve_to(N(1), N(2), N(3), N(4));
    return JS_UNDEFINED;
}
JSValue Rect(ARGS) {
    CV c->rectangle(N(1), N(2), N(3), N(4));
    return JS_UNDEFINED;
}
JSValue Fill(ARGS) {
    CV c->even_odd = argc > 1 && JS_ToBool(ctx, argv[1]);
    c->fill();
    c->even_odd = false;
    return JS_UNDEFINED;
}
JSValue Stroke(ARGS) {
    CV c->stroke();
    return JS_UNDEFINED;
}
JSValue Clip(ARGS) {
    CV c->even_odd = argc > 1 && JS_ToBool(ctx, argv[1]);
    c->clip();
    c->even_odd = false;
    return JS_UNDEFINED;
}
JSValue FillRect(ARGS) {
    CV c->fill_rectangle(N(1), N(2), N(3), N(4));
    return JS_UNDEFINED;
}
JSValue StrokeRect(ARGS) {
    CV c->stroke_rectangle(N(1), N(2), N(3), N(4));
    return JS_UNDEFINED;
}
JSValue ClearRect(ARGS) {
    CV c->clear_rectangle(N(1), N(2), N(3), N(4));
    return JS_UNDEFINED;
}
JSValue Save(ARGS) {
    CV c->save();
    return JS_UNDEFINED;
}
JSValue Restore(ARGS) {
    CV c->restore();
    return JS_UNDEFINED;
}
// draw(id, src, sx, sy, sw, sh, dx, dy, dw, dh): the source rectangle cut to whole pixels inside it
// (canvas_ity draws whole images; a part is the same pixels with the row stride kept).
JSValue Draw(ARGS) {
    CV Surface* src = Get(ctx, argv[1]);
    if (!src || src->cv == c) return JS_UNDEFINED;
    double sx = Num(ctx, argv[2]), sy = Num(ctx, argv[3]), sw = Num(ctx, argv[4]), sh = Num(ctx, argv[5]);
    double dx = Num(ctx, argv[6]), dy = Num(ctx, argv[7]), dw = Num(ctx, argv[8]), dh = Num(ctx, argv[9]);
    if (sw < 0) sx += sw, sw = -sw, dx += dw, dw = -dw;
    if (sh < 0) sy += sh, sh = -sh, dy += dh, dh = -dh;
    if (sw <= 0 || sh <= 0) return JS_UNDEFINED;
    // The spec: a source rectangle past the image is cut, the destination cut in proportion.
    double kx = dw / sw, ky = dh / sh;
    double x0 = fmax(0, sx), y0 = fmax(0, sy), x1 = fmin(src->w, sx + sw), y1 = fmin(src->h, sy + sh);
    if (x1 <= x0 || y1 <= y0) return JS_UNDEFINED;
    dx += (x0 - sx) * kx, dy += (y0 - sy) * ky, dw = (x1 - x0) * kx, dh = (y1 - y0) * ky;
    int ix = (int)floor(x0 + 1e-6), iy = (int)floor(y0 + 1e-6);
    int iw = (int)ceil(x1 - 1e-6) - ix, ih = (int)ceil(y1 - 1e-6) - iy;
    if (iw <= 0 || ih <= 0) return JS_UNDEFINED;
    // Whole pixels: widen the destination by the part of a pixel the rounding added on each side.
    dx -= (x0 - ix) * kx, dy -= (y0 - iy) * ky;
    dw += (ix + iw - x1 + x0 - ix) * kx, dh += (iy + ih - y1 + y0 - iy) * ky;
    c->flat_draw = src->cv != 0;  // a canvas: sampled as the browsers do, from its own pixels only
    c->draw_image(Part(src, ix, iy, iw, ih), (float)dx, (float)dy, (float)dw, (float)dh);
    c->flat_draw = false;
    return JS_UNDEFINED;
}
JSValue GetData(ARGS) {
    Surface* s = Get(ctx, argv[0]);
    if (!s || !s->cv) return JS_NULL;
    int x = (int)Num(ctx, argv[1]), y = (int)Num(ctx, argv[2]), w = (int)Num(ctx, argv[3]),
        h = (int)Num(ctx, argv[4]);
    if (w <= 0 || h <= 0) return JS_NULL;
    std::vector<unsigned char> out((size_t)w * h * 4);
    s->cv->get_image_data(out.data(), w, h, w * 4, x, y);
    return JS_NewArrayBufferCopy(ctx, out.data(), out.size());
}
JSValue PutData(ARGS) {
    canvas* c = Cv(ctx, argv[0]);
    if (!c) return JS_UNDEFINED;
    size_t length;
    uint8_t* data = JS_GetArrayBuffer(ctx, &length, argv[1]);
    int w = (int)Num(ctx, argv[2]), h = (int)Num(ctx, argv[3]), x = (int)Num(ctx, argv[4]),
        y = (int)Num(ctx, argv[5]);
    if (!data || w <= 0 || h <= 0 || length < (size_t)w * h * 4) return JS_UNDEFINED;
    c->put_image_data(data, w, h, w * 4, x, y);
    return JS_UNDEFINED;
}
// The finished tile, for braid_ext to hand to the game.
JSValue Output(ARGS) {
    Surface* s = Get(ctx, argv[0]);
    if (!s || !s->cv) return JS_FALSE;
    painted.resize((size_t)s->w * s->h * 4);
    s->cv->get_image_data(painted.data(), s->w, s->h, s->w * 4, 0, 0);
    paintedW = s->w, paintedH = s->h;
    return JS_TRUE;
}

const JSCFunctionListEntry api[] = {
    JS_CFUNC_DEF("create", 2, Create),       JS_CFUNC_DEF("free", 1, Free),
    JS_CFUNC_DEF("image", 1, Image),         JS_CFUNC_DEF("setTransform", 7, SetTransform),
    JS_CFUNC_DEF("alpha", 2, Alpha),         JS_CFUNC_DEF("composite", 2, Composite),
    JS_CFUNC_DEF("lineWidth", 2, LineWidth), JS_CFUNC_DEF("lineCap", 2, LineCap),
    JS_CFUNC_DEF("lineJoin", 2, LineJoin),   JS_CFUNC_DEF("miter", 2, Miter),
    JS_CFUNC_DEF("color", 6, Color),         JS_CFUNC_DEF("linear", 7, Linear),
    JS_CFUNC_DEF("radial", 9, Radial),       JS_CFUNC_DEF("pattern", 10, Pattern),
    JS_CFUNC_DEF("begin", 1, Begin),         JS_CFUNC_DEF("moveTo", 3, MoveTo),
    JS_CFUNC_DEF("lineTo", 3, LineTo),       JS_CFUNC_DEF("close", 1, Close),
    JS_CFUNC_DEF("arc", 7, Arc),             JS_CFUNC_DEF("arcTo", 6, ArcTo),
    JS_CFUNC_DEF("bezier", 7, Bezier),       JS_CFUNC_DEF("quad", 5, Quad),
    JS_CFUNC_DEF("rect", 5, Rect),           JS_CFUNC_DEF("fill", 2, Fill),
    JS_CFUNC_DEF("stroke", 1, Stroke),       JS_CFUNC_DEF("clip", 2, Clip),
    JS_CFUNC_DEF("fillRect", 5, FillRect),   JS_CFUNC_DEF("strokeRect", 5, StrokeRect),
    JS_CFUNC_DEF("clearRect", 5, ClearRect), JS_CFUNC_DEF("save", 1, Save),
    JS_CFUNC_DEF("restore", 1, Restore),     JS_CFUNC_DEF("draw", 10, Draw),
    JS_CFUNC_DEF("getData", 5, GetData),     JS_CFUNC_DEF("output", 1, Output),
    JS_CFUNC_DEF("putData", 6, PutData),
};
}  // namespace

void BraidCanvasInstall(JSContext* ctx) {
    JSValue global = JS_GetGlobalObject(ctx);
    JSValue cv = JS_NewObject(ctx);
    JS_SetPropertyFunctionList(ctx, cv, api, sizeof(api) / sizeof(api[0]));
    JS_SetPropertyStr(ctx, global, "__cv", cv);
    JS_FreeValue(ctx, global);
}

void BraidCanvasImage(const char* name, int w, int h, const unsigned char* rgba) {
    Surface* s = new Surface();
    s->w = w, s->h = h, s->stale = false;
    s->rgba.assign(rgba, rgba + (size_t)w * h * 4);
    std::map<std::string, int>::iterator it = images.find(name);
    if (it != images.end()) {
        delete surfaces[it->second];
        surfaces[it->second] = s;
    } else
        images[name] = Add(s);
}

// Drops the canvases (a new battle); the images stay.
void BraidCanvasReset() {
    for (size_t i = 1; i < surfaces.size(); i++)
        if (surfaces[i] && surfaces[i]->cv) {
            delete surfaces[i]->cv;
            delete surfaces[i];
            surfaces[i] = 0;
        }
    painted.clear();
}

const std::vector<unsigned char>& BraidCanvasPainted(int* w, int* h) {
    *w = paintedW, *h = paintedH;
    return painted;
}

#endif  // !DM_PLATFORM_HTML5
