#version 140

// One flat value over the stencil's marked pixels (the fog mask's fill).
in mediump vec2 var_uv;

out vec4 out_fragColor;

uniform fs_uniforms
{
    mediump vec4 fill;
};

void main()
{
    out_fragColor = fill;
}
