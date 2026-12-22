#version 140

// The texture's texel (premultiplied: the fx atlas, or past u 2 the painter's sprite sheets in their shared
// texture, fx.lua) times the colour, premultiplied: the tiles and men's pass, the tops' pass, the sky and the
// added light all blend premultiplied colour.
in mediump vec2 var_uv;
in mediump vec4 var_color;

out vec4 out_fragColor;

uniform mediump sampler2D atlas;
uniform mediump sampler2D art;

void main()
{
    mediump vec4 t = var_uv.x >= 2.0 ? texture(art, var_uv - vec2(2.0, 0.0)) : texture(atlas, var_uv);
    out_fragColor = vec4(t.rgb * var_color.rgb * var_color.a, t.a * var_color.a);
}
