#version 140

/* SMAA 1x (vendor/smaa), first pass: where a pixel's colour steps from its left (r) and upper (g) neighbour. */
out vec4 out_fragColor;

uniform mediump sampler2D scene;

uniform fs_uniforms
{
    highp vec4 u_px; // a window px in uv
};

mediump float step_from(mediump vec3 c, highp vec2 uv)
{
    mediump vec3 t = abs(c - texture(scene, uv).rgb);
    return max(max(t.r, t.g), t.b);
}

void main()
{
    highp vec2 p = u_px.xy, uv = gl_FragCoord.xy * p;
    mediump vec3 c = texture(scene, uv).rgb;
    mediump vec4 d;
    d.x = step_from(c, uv + vec2(-1.0, 0.0) * p);
    d.y = step_from(c, uv + vec2(0.0, 1.0) * p);
    mediump vec2 edges = step(vec2(0.1), d.xy);
    if (dot(edges, vec2(1.0)) == 0.0) discard;
    // Only the strongest step around counts (local contrast).
    d.z = step_from(c, uv + vec2(1.0, 0.0) * p);
    d.w = step_from(c, uv + vec2(0.0, -1.0) * p);
    mediump float most = max(max(d.x, d.y), max(d.z, d.w));
    d.z = step_from(c, uv + vec2(-2.0, 0.0) * p);
    d.w = step_from(c, uv + vec2(0.0, 2.0) * p);
    most = max(most, max(d.z, d.w));
    out_fragColor = vec4(edges * step(vec2(0.5 * most), d.xy), 0.0, 1.0);
}
