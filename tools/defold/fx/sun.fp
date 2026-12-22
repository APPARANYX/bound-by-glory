#version 140

// Daylight's light map (premultiplied, repeated: its uv drifts past 1) times the colour, premultiplied: fx.fp
// without the sprite sheets.
in mediump vec2 var_uv;
in mediump vec4 var_color;

out vec4 out_fragColor;

uniform mediump sampler2D atlas;

void main()
{
    mediump vec4 t = texture(atlas, var_uv);
    out_fragColor = vec4(t.rgb * var_color.rgb * var_color.a, t.a * var_color.a);
}
