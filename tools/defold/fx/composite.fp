#version 140

/* The screen as lab.js ends its frame, over the world, its fog shade (shade.fp) and the sky: climate.js
   finish (its film: a soft-light warmth, a cool veil and in 'grain' a moving grain), the hole he is down in
   (drawDugIn) and the focus cone (drawBlindSoft: blur only, greyer further out, his own 2.5 m lit). In
   window pixels. The map view: the finish only. */
in highp vec2 var_uv;

out vec4 out_fragColor;

uniform mediump sampler2D scene; // all of it as drawn
uniform mediump sampler2D small; // the same at a quarter size, for the blurs

uniform fs_uniforms
{
    highp vec4 u_view;  // window width, height, seconds, 1 in the player view
    highp vec4 u_eye;   // his place (window px), px a metre, the cone's feather (px)
    highp vec4 u_cone;  // cos and sin of the cone's half angle, his sight (px), his own place (px)
    highp vec4 u_w2a;   // window px to world metres: x = a.x px + a.y py + b.x, z = a.z px + a.w py + b.y
    highp vec4 u_w2b;   // b.x, b.y, 1 with the fog shade, its feather (px)
    highp vec4 u_dug;   // his hole: kind (0 none, 1 round, 2 trench), x, z, radius or half width (m)
    highp vec4 u_dug2;  // the trench's other end x, z, the feather (m)
    highp vec4 u_film;  // climate.js film: 0 off, 1 period, 2 grain; the grain's shift (css px); px a css px
    highp vec4 u_warps; // lab.js's warps: how many; the flutter's rings, bulge and ripple (SPOT_*)
    highp vec4 u_warp[24]; // each: centre (window px), radius, kind (0 flutter, 1 shock ring); its numbers
    highp vec4 u_feel;  // lab.js drawFeel: the shake (window px), its scale (0: no shake), the grey (0-1)
    highp vec4 u_hits[8]; // its red marks: centre (window px), radius, alpha (0: none)
    highp vec4 u_medic; // lab.js drawMedicRange: the orange edge's alpha (0: none), its depth (window px), blast wash, unused
    highp vec4 u_aa;    // 1 with FXAA; a window px in uv; the cone's skip (?coneSkip: 0 off, 1 on, 2 check)
};

/* lab.js drawSpotted and drawBlastWarp (gl-layer.js warpFragment): within a warp's circle the screen is seen
   as through a lens, each ring from the rim in magnified by m and (a flutter) shifted. The first warp over a
   pixel moves where it reads the screen. */
highp vec2 warped(highp vec2 px)
{
    for (int i = 0; i < 12; i++) {
        if (float(i) >= u_warps.x) break;
        highp vec4 c = u_warp[2 * i], p = u_warp[2 * i + 1];
        highp vec2 d = (px - c.xy) / c.z;
        highp float r = length(d);
        if (r >= 1.0) continue;
        highp float a = p.x, m;
        highp vec2 shift = vec2(0.0);
        if (c.w > 0.5) {
            highp float q = (r - p.y) / p.z;
            m = 1.0 + a * exp(-q * q);
        } else {
            highp float k = (1.0 - r) * u_warps.y, t = p.y;
            m = 1.0 + a * (u_warps.z * (1.0 - r * r) + u_warps.w * sin(t * 26.0 + k * 1.1));
            shift = a * 0.06 * vec2(sin(t * 19.0 + k * 0.7), -cos(t * 23.0 + k * 1.3));
        }
        return c.xy + c.z * (d - shift) / m;
    }
    return px;
}

const highp vec2 DISC[12] = vec2[](vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457),
    vec2(-0.203, 0.621), vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
    vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598));

mediump vec4 blur(mediump sampler2D t, highp vec2 uv, highp float r)
{
    highp vec2 s = r / u_view.xy;
    mediump vec4 c = texture(t, uv);
    for (int i = 0; i < 12; i++) c += texture(t, uv + DISC[i] * s);
    return c / 13.0;
}

highp float hash(highp vec2 p)
{
    p = mod(p, 289.0);
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// lab.js cloudTile: fractal value noise (falling by 0.42 an octave), soft-thresholded into banks and gaps.
highp float cloud(highp vec2 p)
{
    highp float v = 0.0, a = 1.0, sum = 0.0;
    for (int k = 0; k < 5; k++) {
        highp vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        v += a * mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        sum += a;
        p *= 2.0;
        a *= 0.42;
    }
    highp float d = clamp((v / sum - 0.3) / 0.45, 0.0, 1.0);
    return d * d * (3.0 - 2.0 * d);
}
// One drifting layer (lab.js FOG_LAYERS, EDGE_LAYERS): tile metres, drift m/s; four cells a tile.
highp float layer(highp vec2 w, highp float tile, highp vec2 drift)
{
    return cloud((w - drift * u_view.z) / tile * 4.0);
}

mediump float luma(mediump vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// The canvas's 'soft-light' (W3C compositing) of colour s over b.
mediump vec3 softLight(mediump vec3 b, mediump vec3 s)
{
    mediump vec3 d = mix(sqrt(b), ((16.0 * b - 12.0) * b + 4.0) * b, step(b, vec3(0.25)));
    mediump vec3 lo = b - (1.0 - 2.0 * s) * b * (1.0 - b);
    mediump vec3 hi = b + (2.0 * s - 1.0) * (d - b);
    return mix(hi, lo, step(s, vec3(0.5)));
}
// climate.js finish: #c6aa77 soft-light at 31%, then #344c51 at 7.5% (and the grain, in main).
mediump vec3 film(mediump vec3 c)
{
    if (u_film.x < 0.5) return c;
    c = mix(c, softLight(c, vec3(0.776, 0.667, 0.467)), 0.31);
    return mix(c, vec3(0.204, 0.298, 0.318), 0.075);
}

/* lab.js drawFeel and drawMedicRange, over all his view: the colour drains, each hit's red glow on the edge
   toward its shooter, and the ten orange bands in from the edges of a medic too far from his side. */
mediump vec3 felt(mediump vec3 c, highp vec2 px)
{
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), u_feel.w);
    // Cool the world before drawing directional marks. Keep black black.
    c *= mix(vec3(1.0), vec3(0.76, 0.91, 1.06), u_medic.z);
    for (int i = 0; i < 8; i++) {
        highp vec4 h = u_hits[i];
        if (h.w <= 0.0) continue;
        highp float t = length(px - h.xy) / h.z;
        if (t >= 1.0) continue;
        mediump vec4 near = vec4(0.784, 0.063, 0.063, 1.0), mid = vec4(0.667, 0.039, 0.039, 0.45);
        mediump vec4 g = t < 0.45 ? mix(near, mid, t / 0.45) : mix(mid, vec4(0.588, 0.0, 0.0, 0.0), (t - 0.45) / 0.55);
        c = mix(c, g.rgb, g.a * h.w);
    }
    if (u_medic.x > 0.0) {
        highp vec2 e = min(px, u_view.xy - px);
        highp float n = floor(max(min(e.x, e.y), 0.0) / u_medic.y * 10.0);
        if (n < 10.0) {
            highp float t = 1.0 - n / 10.0;
            c = mix(c, vec3(1.0, 0.502, 0.063), u_medic.x * t * t);
        }
    }
    return c;
}

/* The scene through the Lab's FXAA (gl-layer.js fxaaFragment, the console version of Lottes' FXAA): edges by
   luminance around the pixel, blended along them. */
mediump vec3 smoothed(highp vec2 uv)
{
    mediump vec3 m = texture(scene, uv).rgb;
    if (u_aa.x < 0.5) return m;
    highp vec2 p = u_aa.yz;
    highp float nw = luma(texture(scene, uv + vec2(-1.0, 1.0) * p).rgb), ne = luma(texture(scene, uv + p).rgb);
    highp float sw = luma(texture(scene, uv - p).rgb), se = luma(texture(scene, uv + vec2(1.0, -1.0) * p).rgb);
    highp float lm = luma(m);
    highp float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
    if (hi - lo < max(0.0312, hi * 0.125)) return m;
    highp vec2 dir = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw)); // (uv runs up, in the Lab down)
    highp float reduce = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), vec2(-8.0), vec2(8.0)) * p;
    mediump vec3 a = 0.5 * (texture(scene, uv - dir / 6.0).rgb + texture(scene, uv + dir / 6.0).rgb);
    mediump vec3 b = 0.5 * a + 0.25 * (texture(scene, uv - 0.5 * dir).rgb + texture(scene, uv + 0.5 * dir).rgb);
    highp float lb = luma(b);
    return lb < lo || lb > hi ? a : b;
}

/* The player view over c (the world, its film and grain): the hole he is down in (drawDugIn) and the focus
   cone (drawBlindSoft). skip: the blurs and the cone's banks are worked out only where they count. The
   heavy blur counts only in his hole; the light one only where the cone is not clear (soft > 0, as
   mix(c, light, 0) is c); the banks only where they could move the soft edge: they add 0 to `reach` to d, so
   at d <= -reach the pixel is clear and past 2 fr (with a margin for the division) fully soft either way. */
mediump vec4 blurLod(mediump sampler2D t, highp vec2 uv, highp float r)
{
    // As blur, read at level 0 (the same texels: the targets have no mipmaps), as a branch may not have the
    // neighbours' derivatives a plain texture() reads its level by.
    highp vec2 s = r / u_view.xy;
    mediump vec4 c = textureLod(t, uv, 0.0);
    for (int i = 0; i < 12; i++) c += textureLod(t, uv + DISC[i] * s, 0.0);
    return c / 13.0;
}
mediump vec3 cone(mediump vec3 c, highp vec2 px, highp vec2 uv, bool skip)
{
    highp vec2 w = vec2(dot(u_w2a.xy, px) + u_w2b.x, dot(u_w2a.zw, px) + u_w2b.y);
    highp float ppm = u_eye.z;
    bool dug = u_dug.x > 0.5;

    // The focus cone, pointing up the screen from his place, out to his sight; his own place stays clear.
    highp vec2 v = px - u_eye.xy;
    highp float r = length(v);
    highp float cosT = r > 0.0 ? v.y / r : 1.0;
    highp float th = acos(clamp(cosT, -1.0, 1.0)), h = acos(u_cone.x);
    highp float dc = th <= h ? -r * sin(h - th) : (th - h < 1.5707963 ? r * sin(th - h) : r);
    highp float d = min(max(dc, r - u_cone.z), r - u_cone.w);
    highp float fr = u_eye.w;
    // cloudEdge on the cone: the same banks push its soft edge in and out a little.
    highp float reach = min(fr, 2.0 * ppm);
    mediump float soft;
    if (skip && d <= -reach) soft = 0.0;
    else if (skip && d >= 2.002 * fr) soft = 1.0;
    else {
        highp float edge = layer(w, 32.0, vec2(0.9, 0.35)) * reach;
        soft = smoothstep(0.0, 2.0 * fr, d + edge);
    }

    mediump vec3 heavy = vec3(0.0), light = vec3(0.0);
    if (!skip) {
        heavy = film(blur(small, uv, 3.0 * ppm).rgb);
        light = film(blur(small, uv, max(4.0, 0.25 * u_eye.w)).rgb);
    } else {
        if (dug) heavy = film(blurLod(small, uv, 3.0 * ppm).rgb);
        if (soft > 0.0) light = film(blurLod(small, uv, max(4.0, 0.25 * u_eye.w)).rgb);
    }

    // dugIn: everything outside his hole blurred and half black, the hole's edge feathered.
    if (dug) {
        highp float dd;
        if (u_dug.x < 1.5) dd = length(w - u_dug.yz) - u_dug.w;
        else {
            highp vec2 ab = u_dug2.xy - u_dug.yz;
            highp float t = clamp(dot(w - u_dug.yz, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
            dd = length(w - u_dug.yz - ab * t) - u_dug.w;
        }
        mediump float md = smoothstep(-u_dug2.z, u_dug2.z, dd);
        c = mix(c, heavy * 0.5, md);
        light = mix(light, heavy * 0.5, md);
    }

    mediump float grey = smoothstep(0.0, 6.0 * fr, d);
    light = mix(light, vec3(luma(light)), grey);
    return mix(c, light, soft);
}

void main()
{
    highp vec2 px = var_uv * u_view.xy;
    // The shake moves and swells the whole view about its middle.
    if (u_feel.z > 0.0) px = (px - 0.5 * u_view.xy - u_feel.xy) / u_feel.z + 0.5 * u_view.xy;
    highp vec2 uv = (u_warps.x > 0.5 ? warped(px) : px) / u_view.xy;
    mediump vec3 c = film(smoothed(uv));
    if (u_film.x > 1.5) {
        // Its grain: a 192 css px tile of grey noise, shifted 16 times a second, at 5.3%.
        highp vec2 css = vec2(px.x, u_view.y - px.y) / u_film.w + u_film.yz;
        highp vec2 cell = mod(floor(css), 192.0);
        c = mix(c, vec3(hash(cell + 0.5)), 0.053);
    }
    if (u_view.w < 0.5) {
        out_fragColor = vec4(c, 1.0);
        return;
    }
    // ?coneSkip (live.script, u_aa.w): 0 the old order, every blur and the cone's banks worked out for every
    // pixel; 1 (the default) those whose share of the pixel is nothing left out; 2 check: both, and red where
    // the two would put different 8-bit colours on the screen (none, if the skip is lossless).
    if (u_aa.w < 0.5) out_fragColor = vec4(felt(cone(c, px, uv, false), px), 1.0);
    else if (u_aa.w < 1.5) out_fragColor = vec4(felt(cone(c, px, uv, true), px), 1.0);
    else {
        mediump vec3 a = felt(cone(c, px, uv, false), px), b = felt(cone(c, px, uv, true), px);
        bool same = all(equal(floor(clamp(a, 0.0, 1.0) * 255.0 + 0.5), floor(clamp(b, 0.0, 1.0) * 255.0 + 0.5)));
        out_fragColor = same ? vec4(a * 0.35, 1.0) : vec4(1.0, 0.0, 0.0, 1.0);
    }
}
