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
    highp vec4 u_w2b;   // b.x, b.y, 0 off, 1 original, 2 wisps, its feather (px)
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

// Two concentric, staggered six-point rings share the center sample. Keep the
// original scene blur, so lighter mist never restores detail behind cover.
mediump vec3 wisps(mediump vec4 base, highp vec2 w)
{
    if (base.a >= 1.0) return base.rgb;
    highp vec2 stepUV = u_w2b.w / u_view.xy;
    highp vec2 dir = vec2(0.97, 0.243);
    highp mat2 turn = mat2(0.5, 0.8660254, -0.8660254, 0.5);
    highp mat2 offsetRing = mat2(0.8660254, 0.5, -0.5, 0.8660254);
    mediump float center = texture(mask, var_uv).r;
    mediump float inner = center * 2.0;
    mediump float outer = 0.0;
    for (int i = 0; i < 6; i++) {
        inner += texture(mask, var_uv + stepUV * dir * 0.66).r;
        outer += texture(mask, var_uv + stepUV * (offsetRing * dir) * 1.65).r;
        dir = turn * dir;
    }
    inner *= 0.125;
    outer = (outer + inner * 4.0) * 0.1;
    if (outer <= 0.0) return base.rgb;

    // Bend thin, wind-aligned ribbons around slow banks in world metres.
    // Limit their reach to the feather, leaving dense interiors fully blurred.
    highp float bank = layer(w, 76.0, vec2(0.9, 0.35));
    highp vec2 flow = w - vec2(1.32, 0.34) * u_view.z;
    highp vec2 ribbon = vec2(dot(flow, vec2(0.12, 0.03)), dot(flow, vec2(-0.11, 0.46)));
    highp float vapor = cloud(ribbon + vec2(0.64, 1.6) * (bank - 0.5));
    highp float thread = 1.0 - smoothstep(0.035, 0.31, abs(vapor - 0.52));
    mediump float fringe = smoothstep(0.0, 0.52, outer) * (1.0 - inner);
    mediump float cover = inner + fringe * (0.08 + 0.24 * vapor + 0.33 * thread);
    mediump vec3 heavy = blur(small, var_uv, 3.0 * u_eye.z).rgb;
    mediump vec3 silver = vec3(0.68, 0.71, 0.74);
    mediump vec3 mist = mix(vec3(luma(heavy) * 0.24), silver, 0.08 + 0.22 * bank + 0.09 * vapor);
    mediump vec3 shaded = mix(heavy, mist, 0.44 + 0.18 * bank + 0.08 * vapor);
    return mix(base.rgb, shaded, cover * (1.0 - base.a));
}

void main()
{
    mediump vec4 base = texture(scene, var_uv);
    mediump vec3 c = base.rgb;
    if (u_w2b.z > 1.5) {
        highp vec2 px = var_uv * u_view.xy;
        c = wisps(base, vec2(dot(u_w2a.xy, px), dot(u_w2a.zw, px)) + u_w2b.xy);
    } else if (u_w2b.z > 0.5) {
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
