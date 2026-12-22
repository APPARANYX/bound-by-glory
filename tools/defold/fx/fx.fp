#version 140

// The atlas's texel (straight alpha) times the colour, premultiplied: the tiles and men's pass, the tops'
// pass and the added light all blend premultiplied colour.
in mediump vec2 var_uv;
in mediump vec4 var_color;

out vec4 out_fragColor;

uniform mediump sampler2D atlas;

void main()
{
    mediump vec4 c = texture(atlas, var_uv) * var_color;
    out_fragColor = vec4(c.rgb * c.a, c.a);
}
