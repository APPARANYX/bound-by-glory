#version 140
in highp vec2 uv;
in mediump float opacity;
uniform mediump sampler2D atlas;
out vec4 frag;
void main() {
    frag = texture(atlas, uv) * opacity;
}
