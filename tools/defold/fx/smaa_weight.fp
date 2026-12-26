#version 140

/* SMAA 1x (vendor/smaa), second pass: along each edge to both its ends, then how much of the pixel the line
   the steps stand for covers, from the lookup tables. */
out vec4 out_fragColor;

uniform mediump sampler2D edges;
uniform mediump sampler2D area;
uniform mediump sampler2D search;

uniform fs_uniforms
{
    highp vec4 u_px; // a window px in uv
};

const int STEPS = 8;

highp float search_length(highp vec2 e, highp float bias)
{
    return 255.0 * texture(search, vec2(bias + 0.5 * e.x, e.y)).r;
}
highp float to_left(highp vec2 at, highp float end)
{
    highp vec2 e = vec2(0.0, 1.0);
    for (int i = 0; i < STEPS; i++) {
        e = texture(edges, at).rg;
        at.x -= 2.0 * u_px.x;
        if (!(at.x > end && e.g > 0.8281 && e.r == 0.0)) break;
    }
    return at.x + u_px.x * (3.25 - search_length(e, 0.0));
}
highp float to_right(highp vec2 at, highp float end)
{
    highp vec2 e = vec2(0.0, 1.0);
    for (int i = 0; i < STEPS; i++) {
        e = texture(edges, at).rg;
        at.x += 2.0 * u_px.x;
        if (!(at.x < end && e.g > 0.8281 && e.r == 0.0)) break;
    }
    return at.x - u_px.x * (3.25 - search_length(e, 0.5));
}
highp float to_top(highp vec2 at, highp float end)
{
    highp vec2 e = vec2(1.0, 0.0);
    for (int i = 0; i < STEPS; i++) {
        e = texture(edges, at).rg;
        at.y += 2.0 * u_px.y;
        if (!(at.y < end && e.r > 0.8281 && e.g == 0.0)) break;
    }
    return at.y - u_px.y * (3.25 - search_length(e.gr, 0.0));
}
highp float to_bottom(highp vec2 at, highp float end)
{
    highp vec2 e = vec2(1.0, 0.0);
    for (int i = 0; i < STEPS; i++) {
        e = texture(edges, at).rg;
        at.y -= 2.0 * u_px.y;
        if (!(at.y > end && e.r > 0.8281 && e.g == 0.0)) break;
    }
    return at.y + u_px.y * (3.25 - search_length(e.gr, 0.5));
}
mediump vec2 covered(highp vec2 dist, highp float e1, highp float e2)
{
    highp vec2 t = 16.0 * floor(4.0 * vec2(e1, e2) + 0.5) + dist;
    return texture(area, (t + 0.5) / vec2(160.0, 560.0)).rg;
}

void main()
{
    highp vec2 p = u_px.xy, uv = gl_FragCoord.xy * p;
    mediump vec4 weights = vec4(0.0);
    mediump vec2 e = texture(edges, uv).rg;
    highp float reach = 2.0 * float(STEPS);
    if (e.g > 0.0) { // an edge above
        highp float y = uv.y + 0.125 * p.y;
        highp float x0 = to_left(vec2(uv.x - 0.25 * p.x, y), uv.x - (0.25 + reach) * p.x);
        highp float x1 = to_right(vec2(uv.x + 1.25 * p.x, y), uv.x + (1.25 + reach) * p.x);
        highp float cross = uv.y + 0.25 * p.y;
        highp float e1 = texture(edges, vec2(x0, cross)).r;
        highp float e2 = texture(edges, vec2(x1 + p.x, cross)).r;
        weights.rg = covered(sqrt(abs(vec2(x0, x1) / p.x - gl_FragCoord.x)), e1, e2);
    }
    if (e.r > 0.0) { // an edge on the left
        highp float x = uv.x - 0.125 * p.x;
        highp float y0 = to_top(vec2(x, uv.y + 0.25 * p.y), uv.y + (0.25 + reach) * p.y);
        highp float y1 = to_bottom(vec2(x, uv.y - 1.25 * p.y), uv.y - (1.25 + reach) * p.y);
        highp float cross = uv.x - 0.25 * p.x;
        highp float e1 = texture(edges, vec2(cross, y0)).g;
        highp float e2 = texture(edges, vec2(cross, y1 - p.y)).g;
        weights.ba = covered(sqrt(abs(vec2(y0, y1) / p.y - gl_FragCoord.y)), e1, e2);
    }
    out_fragColor = weights;
}
