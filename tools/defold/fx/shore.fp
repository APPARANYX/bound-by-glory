#version 140

// climate.js shore: the river or sea of the battle menu's "water", north of a map that has none of its own;
// its bands in its order and its numbers (metres; u: north of the map's edge). Its scattered straw, reeds and
// foam come from a hash of the shader's own: as many, as large, not the same places.
in highp vec4 var_place;
in highp vec4 var_part;

out vec4 out_fragColor;

uniform mediump sampler2D shore0;
uniform mediump sampler2D shore9;
uniform mediump sampler2D shoreBed;   // the river's bed, or the sea's foam
uniform mediump sampler2D shoreSand;
uniform mediump sampler2D shoreVerge; // grass, or snow

uniform fs_uniforms
{
    highp vec4 u_water; // time, screen px a metre, (rain), the phone's detail
    highp vec4 u_shore; // a river, winter, the map's size
};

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

void over(inout mediump vec3 c, mediump vec3 color, mediump float a)
{
    c = mix(c, color, a);
}

highp float bankAt(highp float x, bool river)
{
    return (river ? 2.4 : 4.8) + 1.21 * sin(x * 0.21) + 0.55 * sin(x * 0.53) + 0.14 * sin(x * 2.1) + 0.07 * cos(x * 5.7);
}

highp float farAt(highp float x)
{
    return 12.0 + 1.86 * sin(x * 0.24 + 1.0) + 0.6 * cos(0.7 * x);
}

// How much of this px an ellipse covers: from its middle, half sizes r, turned by a (y down).
highp float ellipse(highp vec2 d, highp vec2 r, highp float a)
{
    highp float c = cos(a), s = sin(a);
    highp vec2 q = vec2(c * d.x + s * d.y, c * d.y - s * d.x);
    return clamp((1.0 - length(q / r)) * min(r.x, r.y) * u_water.y + 0.5, 0.0, 1.0);
}

void screen(inout mediump vec3 c, mediump vec3 color, mediump float a)
{
    c = mix(c, c + color - c * color, a);
}

void main()
{
    highp float t = u_water.x, px = u_water.y;
    bool river = u_shore.x > 0.5, winter = u_shore.y > 0.5, phone = u_water.w > 0.5;
    highp float x = var_place.x, u = var_place.y - u_shore.z;
    highp vec2 p = vec2(x, -u);
    highp float bank = bankAt(x, river);
    highp float tide = bank + (river ? 0.0 : 0.62 * sin(t * 1.4 + x * 0.35) + 0.11 * sin(x * 2.0 + t));
    highp float far = farAt(x), end = river ? far : 1e4;

    mediump vec3 c = texture(shoreSand, pat(p, vec2(0.0), 10.0, 0.15)).rgb;
    mediump vec3 a0 = texture(shore0, pat(p, vec2(t * (river ? 0.54 : 0.12), t * 0.24), river ? 8.0 : 15.0, -0.19)).rgb;
    mediump vec3 b0 = texture(shore0, pat(p, vec2(0.0, t * 0.51), 22.0, 0.37)).rgb;
    mediump vec3 waves = texture(shore9, pat(p, vec2(0.09 * t, -0.23 * t), 17.0, 0.08)).rgb;
    mediump vec3 glow = texture(shore9, pat(p, vec2(t * (river ? 0.63 : -0.13), -t * 0.06), 9.0, -0.31)).rgb;
    mediump vec3 bed = texture(shoreBed, river ? pat(p, vec2(0.0), 7.0, 0.08) : pat(p, vec2(t * 0.14, t * 0.4), 8.0, 0.13)).rgb;
    mediump vec3 verge = texture(shoreVerge, pat(p, vec2(0.0), winter ? 22.0 : 28.0, 0.19)).rgb;

    if (river) over(c, winter ? vec3(0.780, 0.824, 0.847) : vec3(0.224, 0.243, 0.106), winter ? 0.733 : 0.851);
    over(c, vec3(0.314, 0.239, 0.173), 0.35 * between(u, bank - 1.2, end));
    mediump float wet = between(u, tide, end);
    if (wet > 0.0)
    {
        mediump vec3 w = river ? vec3(0.208, 0.325, 0.298) : vec3(0.086, 0.267, 0.322);
        w = mix(w, a0, river ? 0.29 : 0.89);
        w = mix(w, b0, 0.24);
        w = mix(w, river ? bed : waves, river ? 0.69 : 0.87);
        if (px >= (phone ? 8.0 : 4.0)) screen(w, glow, river ? 0.39 : 0.33);
        for (int j = 1; j <= 6; j++)
            over(w, river ? vec3(0.071, 0.114, 0.067) : vec3(0.553, 0.792, 0.753),
                0.09 * between(u, tide - 1.0, tide + float(j) * (river ? 0.21 : 0.66)));
        c = mix(c, w, wet);
    }
    if (river) over(c, vec3(0.090, 0.141, 0.118), 0.5 * between(u, far - 0.7, far));
    else
    {
        highp float ripple = 1.0 + 0.19 * sin(2.4 * x + t);
        highp float foamy = px >= (phone ? 6.0 : 3.0) ? 1.0 : 0.0;
        screen(c, bed, foamy * 0.31 * between(u, tide, tide + 2.2 * ripple));
        screen(c, bed, foamy * 0.63 * between(u, tide, tide + 0.91 * ripple));
        over(c, vec3(0.949, 1.0, 0.988), 0.72 * between(u, tide, tide + 0.22 + 0.14 * sin(x * 4.0 + t)));
        over(c, vec3(0.808, 0.918, 0.910), 0.41 * between(u, tide + 1.8, tide + 1.97 + 0.22 * sin(x + t)));
    }
    // The pasture runs on into the margin with a broken fringe of marram grass.
    highp float fringe = min(bank * 0.68, 1.08 + 0.53 * sin(1.32 * x) + 0.21 * cos(x * 5.4) + 0.16 * sin(x * 19.0));
    for (int k = 1; k <= 4; k++) over(c, verge, 0.45 * between(u, -1.0, fringe * float(k) * 0.46));

    if (px >= 2.0 && u < 20.0)
    {
        // As many a metre as climate.js scatters there: 42, or 6 on a phone and from afar.
        highp float some = phone || px < 9.0 ? 0.143 : 1.0;
        if (u < 3.5)
            for (int j = -3; j <= 3; j++) // straw: 10.5 a metre along the fringe
            {
                highp float i = floor(x * 10.5) + float(j), h = hash(i + 11.0), v = hash(i + 503.0);
                if (hash(i + 907.0) > some) continue;
                highp float a = ellipse(vec2(x - (i + h) / 10.5, fringe + (v - 0.5) * 0.6 - u),
                    vec2(0.048, 0.01 + h * 0.31), v - 0.8);
                over(c, winter ? vec3(0.925, 0.937, 0.953) : v > 0.5 ? vec3(0.600, 0.533, 0.267) : vec3(0.282, 0.271, 0.125),
                    0.72 * a);
            }
        if (river)
        {
            // Reeds along both banks: 21 a metre each.
            bool near = u < 0.5 * (bank + far);
            highp float line = near ? bank : far, seed = near ? 0.0 : 4001.0;
            if (abs(u - line) < 0.9)
                for (int j = -5; j <= 5; j++)
                {
                    highp float i = floor(x * 21.0) + float(j) + seed, h = hash(i + 31.0), v = hash(i + 701.0);
                    if (hash(i + 1301.0) > some) continue;
                    highp float a = ellipse(vec2(x - (i - seed + h) / 21.0, line - (v - 0.5) * 0.8 - u),
                        vec2(0.038, 0.1 + 0.26 * v), h - 0.6);
                    over(c, winter ? vec3(0.847, 0.855, 0.835) : h > 0.5 ? vec3(0.675, 0.592, 0.341) : vec3(0.337, 0.376, 0.212),
                        0.86 * a);
                }
        }
        else if (u > bank - 3.0 && u < tide + 4.0)
            for (int j = 0; j < 7; j++) // foam in the shallows (one in three further out), wrack on the sand
            {
                highp float i = floor(x * 42.0) - float(j), h = hash(i + 53.0), v = hash(i + 809.0), g = hash(i + 1709.0);
                if (hash(i + 2203.0) > some) continue;
                bool foam = g > 0.167;
                highp float at = foam ? tide + h * h * 1.3 + (g > 0.72 ? 1.8 : 0.0) : bank - 1.45 - v;
                highp float left = i / 42.0;
                highp float a = between(x, left, left + 0.04 + v * 0.13) * between(u, at - 0.025 - h * 0.06, at);
                over(c, foam ? vec3(0.937, 1.0, 1.0) : vec3(0.388, 0.310, 0.224), (0.38 + 0.46 * v) * a);
            }
    }
    out_fragColor = vec4(c, 1.0);
}
