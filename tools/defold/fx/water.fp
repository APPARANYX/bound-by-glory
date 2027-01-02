#version 140

// climate.js course's water, its strips in its order and its numbers (metres; y down as the canvas, so its
// pattern origins are kept), and climate.js's rain rings. Its random glints and rings on the water come from
// a hash of the shader's own: as many, as large, not the same places.
in highp vec4 var_place;
in highp vec4 var_part;

out vec4 out_fragColor;

uniform mediump sampler2D water0;
uniform mediump sampler2D water9;
uniform mediump sampler2D water10;
uniform mediump sampler2D water11;

uniform fs_uniforms
{
    highp vec4 u_water; // time, screen px a metre, rain on the water, the phone's detail
    highp vec4 u_sea;   // sea or river, the deep's edge
    highp vec4 u_piers; // two piers' x and half width
};

const highp float PI = 3.14159265;

highp float hash(highp float n)
{
    highp float p = fract(n * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}

// climate.js pattern: a picture width metres across, turned by angle, its corner at origin (y down).
highp vec2 pat(highp vec2 p, highp vec2 origin, highp float width, highp float angle)
{
    highp vec2 d = p - origin;
    highp float c = cos(angle), s = sin(angle);
    return vec2(c * d.x + s * d.y, s * d.x - c * d.y) / width; // v up
}

// How much of this px lies between a and b (metres).
highp float between(highp float z, highp float a, highp float b)
{
    highp float px = u_water.y;
    return clamp((z - min(a, b)) * px + 0.5, 0.0, 1.0) * clamp((max(a, b) - z) * px + 0.5, 0.0, 1.0);
}

highp float overlap(highp float at, highp float a, highp float b)
{
    highp float h = 0.5 / u_water.y;
    return clamp((min(at + h, b) - max(at - h, a)) * u_water.y, 0.0, 1.0);
}

highp float fringe(highp float x)
{
    return 0.6 * sin(1.3 * x) + 0.23 * cos(4.1 * x) + 0.12 * sin(14.0 * x);
}

void over(inout mediump vec4 c, mediump vec3 color, mediump float a)
{
    c = vec4(mix(c.rgb, color, a), c.a + a * (1.0 - c.a));
}

// Over water already there: the canvas's screen. Over the bare sand: near white, laid on.
void light(inout mediump vec4 c, mediump vec3 color, mediump float a)
{
    if (c.a > 0.999) c.rgb = mix(c.rgb, c.rgb + color - c.rgb * color, a);
    else
    {
        mediump float k = a * max(color.r, max(color.g, color.b));
        c.rgb = c.rgb * (1.0 - k) + color * a;
        c.a += k * (1.0 - c.a);
    }
}

void wash(inout mediump vec4 c, highp vec2 at, highp float crest, mediump vec3 foam, highp float strength)
{
    highp float ripple = 1.0 + 0.19 * sin(2.4 * at.x + u_water.x);
    light(c, foam, strength * 0.31 * between(at.y, crest, crest - 2.2 * ripple));
    light(c, foam, strength * 0.63 * between(at.y, crest, crest - 0.91 * ripple));
}

// Mission 1. Distance follows the authored tide line. The shore painting
// remains under the translucent shallows and is untouched on dry ground.
mediump vec4 surf(highp vec2 p, highp float bank, highp float t)
{
    highp float d = p.y - bank;
    highp float drift = sin(p.x * 0.21 + t * 0.64) + 0.48 * sin(p.x * 0.53 - t * 0.83);
    highp float swell = sin(p.y * 0.46 + t * 1.63 + drift + p.x * 0.08);
    highp vec2 q = p + vec2(0.23 * drift, 0.48 * swell);
    mediump vec3 sea = texture(water9, (q + t * vec2(-0.32, 1.43)) / 33.0).rgb;
    mediump vec3 chop = texture(water0, pat(vec2(q.x,-q.y), t * vec2(-0.25,0.69), 21.0, 0.41)).rgb;
    mediump vec3 foam = texture(water11, (q + t * vec2(0.19, 1.8)) / 17.0).rgb;
    highp float noise = sea.g * 2.1 + chop.g - 0.93;
    highp float nearSand = 1.0 - smoothstep(-3.0, 19.0, d);
    // Roll the last breaker ashore, then let its thin leading edge drain back.
    highp float runup = d + 4.2 + 1.85 * sin(t * 1.24 + drift * 0.66 + p.x * 0.078)
                      + drift * 0.53 + noise * 1.22;
    highp float edge = 1.0 - smoothstep(0.0, 1.22, abs(runup));
    highp float wave = d * 0.62 + t * 2.46 + drift * 0.77 + noise * 1.45 + p.x * 0.083;
    highp float crest = smoothstep(0.53, 1.0, sin(wave)) * smoothstep(-4.0, 1.0, d);
    mediump vec3 color = mix(sea, chop, 0.36) * vec3(0.84, 0.99, 1.09) * (1.04 + 0.16 * swell);
    color += vec3(0.22, 0.24, 0.22) * nearSand;
    mediump float lace = smoothstep(0.19, 0.72, foam.g);
    mediump float white = (0.15 + 0.8 * lace) * nearSand + crest * (0.08 + nearSand * 0.67)
                        + edge * (0.53 + lace * 0.45);
    color = mix(color, vec3(0.93, 0.97, 0.95), min(1.0,white));
    mediump float a = smoothstep(-0.85,0.28,runup) * (0.89 - nearSand * 0.31 + edge * 0.31);
    return vec4(color * a, a);
}

void main()
{
    if (var_part.x < -0.5)
    {
        out_fragColor = surf(var_place.xy, var_place.z, u_water.x);
        return;
    }
    highp float t = u_water.x, px = u_water.y;
    if (var_part.x > 2.5)
    {
        mediump float a = var_place.z;
        out_fragColor = vec4(vec3(0.161, 0.141, 0.110) * a, a);
        return;
    }
    if (var_part.x > 1.5)
    {
        // climate.js rainRing: an ellipse growing and fading, 0.024 m wide; from 8 px a metre.
        highp float phase = fract(var_part.y + t * var_part.z);
        highp float c = cos(var_place.w), s = sin(var_place.w);
        highp vec2 q = vec2(c * var_place.x + s * var_place.y, (c * var_place.y - s * var_place.x) / 0.57);
        highp float w = max(0.024, 1.0 / px);
        highp float line = clamp(1.0 - abs(length(q) - var_place.z * phase) / w, 0.0, 1.0);
        mediump float a = px < 8.0 ? 0.0 : 0.66 * (1.0 - phase) * line * min(1.0, 0.024 / w * 1.5);
        out_fragColor = vec4(vec3(0.851, 0.906, 0.918) * a, a);
        return;
    }

    highp float x = var_place.x, z = var_place.y, hi = var_place.z, lo = var_place.w;
    bool sea = u_sea.x > 0.5;
    bool phone = u_water.w > 0.5;
    bool sand = var_part.x > 0.5;
    highp vec2 p = vec2(x, -z);
    highp float f = fringe(x);
    // The materials first (a texture's size of step has to be known everywhere).
    mediump vec3 a0 = texture(water0, sea ? pat(p, vec2(0.0, -t * 0.58), 18.0, -0.12) : pat(p, vec2(t * 0.61, 0.0), 9.0, -0.12)).rgb;
    mediump vec3 b0 = texture(water0, pat(p, vec2(t * 0.25, -t * 0.09), 14.0, 0.35)).rgb;
    mediump vec3 waves = texture(water9, pat(p, vec2(0.09 * t, -0.23 * t), 17.0, 0.08)).rgb;
    mediump vec3 bed = texture(water10, pat(p, vec2(0.0), 7.0, 0.08)).rgb;
    mediump vec3 glow = texture(water9, pat(p, vec2(t * (sea ? -0.13 : 0.63), -t * 0.06), 9.0, -0.31)).rgb;
    mediump vec4 foam4 = texture(water11, pat(p, vec2(t * 0.14, -t * 0.4), 8.0, 0.13));
    mediump vec3 foam = foam4.rgb;

    mediump vec4 c = vec4(0.0);
    if (!sand)
    {
        c = sea ? vec4(0.118, 0.322, 0.392, 1.0) : vec4(0.200, 0.302, 0.259, 1.0);
        c.rgb = mix(c.rgb, a0, sea ? 0.89 : 0.34);
        c.rgb = mix(c.rgb, b0, 0.21);
        c.rgb = mix(c.rgb, sea ? waves : bed, sea ? 0.87 : 0.69);
        if (px >= (phone ? 8.0 : 4.0)) light(c, glow, sea ? 0.33 : 0.39);
    }
    if (sea)
    {
        if (!sand)
        {
            over(c, vec3(0.027, 0.114, 0.188), 0.64 * between(z, -9.0, u_sea.y));
            for (int j = 1; j <= 6; j++)
                over(c, vec3(0.569, 0.792, 0.690), 0.085 * between(z, hi - 2.0 * float(j), hi + 9.0));
        }
        if (px >= (phone ? 6.0 : 3.0))
        {
            // Crests travel shoreward and fade before recycling offshore.
            highp float count = phone ? 2.0 : 3.0;
            for (int j = 0; j < 3; j++)
            {
                if (float(j) >= count) break;
                highp float phase = fract(t * 0.12 + float(j) / count);
                highp float away = (1.0 - phase) * (9.0 + sin(x * 0.41 + t));
                highp float strength = sin(PI * phase);
                wash(c, vec2(x, z), hi - away + 0.55 * sin(x * 0.64 + t) + 0.42 * f, foam, strength * strength);
            }
            highp float swash = hi + 0.66 * sin(t * 1.53 + x * 0.42) + 0.24 * f;
            wash(c, vec2(x, z), swash, foam, 1.0);
            over(c, vec3(0.941, 1.0, 0.976), 0.48 * between(z, swash - 0.25 - 0.22 * sin(x * 3.0 + t), swash));
        }
        else
            for (int j = 0; j < 3; j++)
            {
                highp float n = float(j);
                highp float crest = hi - n * 3.1 + 0.66 * sin(t * 1.53 + x * 0.42 + n) + 0.15 * f;
                over(c, vec3(0.941, 1.0, 0.976), (0.85 - n * 0.24) * between(z, crest - 0.42 - 0.24 * sin(x * 3.0 + t), crest));
            }
    }
    else if (px >= 4.0)
        for (int j = 0; j < 3; j++)
        {
            highp float d = j == 0 ? 0.32 : j == 1 ? 0.8 : 1.5;
            over(c, vec3(0.063, 0.157, 0.125), 0.17 * between(z, lo - 9.0, lo + d * (1.0 + 0.32 * f)));
            over(c, vec3(0.075, 0.141, 0.110), 0.18 * between(z, hi - d * (1.0 - 0.3 * f), hi + 9.0));
        }
    else
    {
        over(c, vec3(0.063, 0.157, 0.125), 0.47 * between(z, lo - 9.0, lo + 0.9));
        over(c, vec3(0.075, 0.141, 0.110), 0.5 * between(z, hi - 1.0, hi + 9.0));
    }
    if (px >= 2.0)
    {
        // Glints: 18 a metre along the water, each a small bright dash.
        highp float first = floor(x * 18.0);
        for (int j = 0; j < 9; j++)
        {
            highp float i = first - float(j);
            highp float gx = i / 18.0, v = hash(i + 7.0), u = hash(i + 6061.0);
            highp float gz = sea ? hi - v * v * 2.0 + 0.66 * sin(t * 1.53 + gx * 0.42) : lo + 1.0 + v * (hi - lo - 2.0);
            highp float a = overlap(x, gx, gx + 0.06 + u * (sea ? 0.15 : 0.39)) * overlap(z, gz - 0.03 - v * 0.05, gz);
            over(c, vec3(0.937, 1.0, 1.0), a * (sea ? 0.69 : 0.18 * (1.0 + sin(t * 2.0 + i))));
        }
    }
    if (u_water.z > 0.5 && px >= 8.0 && !sand)
    {
        highp float middle = floor(x * 3.0 + 0.5);
        for (int k = -1; k <= 1; k++)
        {
            highp float n = middle + float(k);
            highp float phase = fract(t * 1.7 + hash(n + 29.0));
            highp vec2 q = vec2(x - n / 3.0, (z - (hi - 1.0 - hash(n + 3001.0) * (sea ? 36.0 : 7.0))) / 0.57);
            highp float w = max(0.024, 1.0 / px);
            highp float line = clamp(1.0 - abs(length(q) - 0.32 * phase) / w, 0.0, 1.0);
            over(c, vec3(0.851, 0.906, 0.918), 0.66 * (1.0 - phase) * line * min(1.0, 0.036 / w));
        }
    }
    // The foam runs under the piers' decks.
    if (sand && (abs(x - u_piers.x) < u_piers.z || abs(x - u_piers.y) < u_piers.z)) c = vec4(0.0);
    out_fragColor = c;
}
