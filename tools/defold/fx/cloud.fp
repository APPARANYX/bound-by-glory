#version 140

// Grenade smoke and the ordinary effects sharing its layer. Preserve the
// original three color stops, linear alpha ramps and premultiplied blend.
in highp vec2 var_uv;
in mediump vec4 var_color;
out vec4 out_fragColor;
uniform mediump sampler2D atlas;
uniform mediump sampler2D art;

void main()
{
    if (var_uv.x < -2.0) {
        highp float d = length(var_uv + vec2(4.0, 0.0));
        highp float t = clamp((d - var_color.x) / max(0.0001, var_color.y - var_color.x), 0.0, 1.0);
        highp float u = clamp((d - var_color.y) / max(0.0001, 1.0 - var_color.y), 0.0, 1.0);
        mediump vec3 rgb = mix(vec3(0.839, 0.851, 0.816), vec3(0.769, 0.784, 0.745), t);
        rgb = mix(rgb, vec3(0.745, 0.765, 0.725), u);
        mediump float a = mix(var_color.z, var_color.w, t) * (1.0 - u);
        out_fragColor = vec4(rgb * a, a);
    } else {
        mediump vec4 texel = var_uv.x >= 2.0 ? texture(art, var_uv - vec2(2.0, 0.0)) : texture(atlas, var_uv);
        out_fragColor = vec4(texel.rgb * var_color.rgb * var_color.a, texel.a * var_color.a);
    }
}
