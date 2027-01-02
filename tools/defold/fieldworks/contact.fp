#version 140
in highp vec2 uv;
out vec4 frag;
void main() {
    frag = vec4(vec3(14.0,20.0,12.0)/255.0,1.0)*0.34;
}
