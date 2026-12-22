#version 140

// fx.fp, with a feathered edge for the woodland's litter (woodland.js feather: full to 12 of its 80 px radius,
// then fading out to the edge). The texture's texel (premultiplied: the fx atlas, or past u 2 the painter's sprite sheets in their shared
// texture, fx.lua) times the colour, premultiplied: the tiles and men's pass, the tops' pass, the sky and the
// added light all blend premultiplied colour.
in mediump vec2 var_uv;
in mediump vec4 var_color;
in mediump vec2 var_feather;

out vec4 out_fragColor;

uniform mediump sampler2D atlas;
uniform mediump sampler2D art;

void main()
{
    mediump vec4 t = var_uv.x >= 2.0 ? texture(art, var_uv - vec2(2.0, 0.0)) : texture(atlas, var_uv);
    mediump float alpha = var_color.a * (1.0 - clamp((length(var_feather) * 80.0 - 12.0) / 68.0, 0.0, 1.0));
    out_fragColor = vec4(t.rgb * var_color.rgb * alpha, t.a * alpha);
}
