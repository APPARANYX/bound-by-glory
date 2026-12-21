#version 140

// The scene at a quarter size: four bilinear taps, each the mean of a 2 x 2 block (lab.js sceneLow halves).
in mediump vec2 var_uv;

out vec4 out_fragColor;

uniform mediump sampler2D scene;

void main()
{
    mediump vec2 t = 1.0 / vec2(textureSize(scene, 0));
    out_fragColor = 0.25 * (texture(scene, var_uv + vec2(-t.x, -t.y)) + texture(scene, var_uv + vec2(t.x, -t.y))
        + texture(scene, var_uv + vec2(-t.x, t.y)) + texture(scene, var_uv + vec2(t.x, t.y)));
}
