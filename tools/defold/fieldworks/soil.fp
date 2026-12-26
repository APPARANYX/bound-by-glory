#version 140
in highp vec2 uv;
uniform mediump sampler2D terrain;
uniform mediump sampler2D grain;
uniform fs_uniforms { highp vec4 u_world; };
out vec4 frag;
void main() {
    vec4 base = texture(terrain, uv);
    // World-locked fine grain from the existing pasture. Fade before minification.
    vec2 metres = uv * u_world.x;
    float footprint = max(length(dFdx(metres)), length(dFdy(metres)));
    vec2 p = mat2(.982, .189, -.189, .982) * metres / 28.0;
    float detail = texture(grain, fract(p)).g - texture(grain, fract(p + vec2(.008, .005))).g;
    float fade = 1.0 - smoothstep(.035, .32, footprint);
    frag = vec4(clamp(base.rgb + vec3(detail * .52 * fade * base.a), vec3(0.0), vec3(base.a)), base.a);
}
