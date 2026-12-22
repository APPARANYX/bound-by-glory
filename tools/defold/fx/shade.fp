#version 140

/* The fog shade over the drawn world (lab.js drawFogShade with shadeLook, shadeFog, mistAlpha, mistBlur,
   cloudEdge), the first of the player view's two screen passes: the sky is drawn over its result (as lab.js
   draws daylight, the air and the atmosphere after it), then composite.fp. In window pixels. */
in mediump vec2 var_uv;

out vec4 out_fragColor;

uniform mediump sampler2D scene; // the world as drawn (its alpha: the tops' cover, which the shade leaves)
uniform mediump sampler2D small; // the same at a quarter size, for the blurs
uniform mediump sampler2D mask;  // the fog shade, sharp, at a quarter size

uniform fs_uniforms
{
    highp vec4 u_view;  // window width, height, seconds, 1 in the player view
    highp vec4 u_eye;   // his place (window px), px a metre, the cone's feather (px)
    highp vec4 u_w2a;   // window px to world metres: x = a.x px + a.y py + b.x, z = a.z px + a.w py + b.y
    highp vec4 u_w2b;   // b.x, b.y, 1 with the fog shade, its feather (px)
};

const mediump vec2 DISC[12] = vec2[](vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457),
    vec2(-0.203, 0.621), vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
    vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598));

mediump vec4 blur(mediump sampler2D t, mediump vec2 uv, highp float r)
{
    mediump vec2 s = r / u_view.xy;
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

// The fog shade over colour c (sharp or lightly blurred): sm its mask here, heavy the scene blurred ~3 m.
mediump vec3 shade(mediump vec3 c, mediump float sm, mediump vec3 heavy, highp vec2 w)
{
    if (sm <= 0.0) return c;
    highp float d1 = layer(w, 96.0, vec2(0.9, 0.35)), d2 = layer(w, 41.0, vec2(1.6, -0.25));
    // shadeLook: grey, 90% black; the mist painted over it (its two layers' alphas, lab.js FOG_LAYERS).
    mediump vec3 dark = vec3(luma(heavy)) * 0.1;
    mediump float m1 = 0.3 * d1, m2 = 0.16 * d2;
    dark = mix(dark, vec3(0.659, 0.675, 0.690), m1);
    dark = mix(dark, vec3(0.659, 0.675, 0.690), m2);
    // mistAlpha: see-through by half in the gaps, near solid in the banks; 90% overall (MIST_OPACITY).
    mediump float g = 0.5 / 0.46;
    mediump float a = 0.9 * (1.0 - 0.5 * (1.0 - m1 * g) * (1.0 - m2 * g));
    // mistBlur: under the gaps the ground is blurred but keeps its colour.
    return mix(c, mix(heavy, dark, a), sm);
}

void main()
{
    mediump vec4 base = texture(scene, var_uv);
    mediump vec3 c = base.rgb;
    if (u_w2b.z > 0.5) {
        highp vec2 px = var_uv * u_view.xy;
        highp vec2 w = vec2(dot(u_w2a.xy, px) + u_w2b.x, dot(u_w2a.zw, px) + u_w2b.y);
        mediump vec3 heavy = blur(small, var_uv, 3.0 * u_eye.z).rgb;
        // The sharp mask feathered, with a broken, drifting fringe outside it (cloudEdge).
        highp float fr = u_w2b.w;
        mediump float sm = blur(mask, var_uv, fr).r;
        mediump float wide = blur(mask, var_uv, fr * 2.3).r;
        highp float e = layer(w, 32.0, vec2(0.9, 0.35)) + 0.52 * layer(w, 15.0, vec2(1.6, -0.25));
        sm = max(sm, smoothstep(0.0, 1.0, wide * min(1.0, e)));
        // The tops (the scene's alpha: roofs, walls) lie over the shade, as lab.js draws them after it.
        c = mix(shade(c, sm, heavy, w), c, base.a);
    }
    out_fragColor = vec4(c, 1.0);
}
