#version 140

// Premultiplied colour from the persistent, transparent ground-mark target.
in highp vec2 var_uv;
in mediump vec4 var_color;
uniform mediump sampler2D decal_sheet;
out vec4 out_fragColor;

void main()
{
    out_fragColor = texture(decal_sheet, var_uv) * var_color;
}
