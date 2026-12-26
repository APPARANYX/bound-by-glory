#version 140
in highp vec2 uv;
uniform mediump sampler2D atlas;
out vec4 frag;
// Add world-anchored fine grain only where the overview magnifies.
void main() {
    vec4 base = texture(atlas,uv);
    vec3 p = fract(floor(uv.xyx*8192.0)*.1031);
    p += dot(p,p.yzx+33.33);
    float grain = fract((p.x+p.y)*p.z) - .5;
    float fade = 1.0-smoothstep(.5,1.5,fwidth(uv.x)*8192.0);
    frag = vec4(base.rgb + grain * fade * .045,base.a);
}
