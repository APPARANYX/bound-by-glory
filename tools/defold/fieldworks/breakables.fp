#version 140
in highp vec2 uv;
uniform mediump sampler2D atlas;
out vec4 frag;
void main() {
    bool shadow = uv.x > 1.5;
    vec4 colour = texture(atlas, vec2(uv.x - (shadow ? 2.0 : 0.0), uv.y));
    frag = shadow ? vec4(.047, .082, .043, 1.0) * (.38 * colour.a) : colour;
}
