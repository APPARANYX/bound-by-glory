#version 140

/* SMAA 1x (vendor/smaa), last pass: each pixel mixed with the neighbour across its strongest edge. */
out vec4 out_fragColor;

uniform mediump sampler2D scene;
uniform mediump sampler2D weights;

uniform fs_uniforms
{
    highp vec4 u_px; // a window px in uv
};

void main()
{
    highp vec2 p = u_px.xy, uv = gl_FragCoord.xy * p;
    mediump vec4 a; // right, below, left and above (w, y, z, x)
    a.xz = texture(weights, uv).xz;
    a.y = texture(weights, uv - vec2(0.0, p.y)).g;
    a.w = texture(weights, uv + vec2(p.x, 0.0)).a;
    mediump vec4 c = texture(scene, uv);
    if (dot(a, vec4(1.0)) > 1e-5) {
        highp vec2 to = vec2(a.w > a.z ? a.w : -a.z, a.y > a.x ? -a.y : a.x);
        if (abs(to.x) > abs(to.y)) to.y = 0.0;
        else to.x = 0.0;
        mediump vec4 other = texture(scene, uv + sign(to) * p);
        mediump vec3 mixed = mix(pow(c.rgb, vec3(2.2)), pow(other.rgb, vec3(2.2)), max(abs(to.x), abs(to.y)));
        c.rgb = pow(mixed, vec3(1.0 / 2.2));
    }
    out_fragColor = c;
}
