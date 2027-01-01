#version 140

// Grenade smoke and the ordinary effects sharing its layer. Preserve the
// original three color stops, linear alpha ramps and premultiplied blend.
in highp vec2 var_uv;
in mediump vec4 var_color;
in highp vec4 var_lobes;
in mediump vec4 var_tint;
out vec4 out_fragColor;
uniform mediump sampler2D atlas;
uniform mediump sampler2D art;

// Sample inside the two padded 128 px cells. The atlas is premultiplied.
vec4 plume(vec2 uv, float x)
{
    vec2 cell = vec2(x, 1104.0) + clamp(uv, -1.0, 1.0)*63.5;
    return texture(atlas, cell / vec2(1744.0, 2048.0));
}

void main()
{
    if (var_uv.x < -6.0) {
        vec2 p = var_uv + vec2(8.0, 0.0);
        float rr = dot(p, p);
        vec4 body = plume(var_lobes.xy, 1472.0);
        if (var_color.y > 0.0) {
            vec4 top = plume(var_lobes.zw, 1616.0) * (0.73 * var_color.y);
            body = top + body * (1.0 - top.a);
        }
        float veil = (1.0 - smoothstep(0.04, 0.63, rr)) * var_color.x;
        body += vec4(vec3(0.82, 0.84, 0.85), 1.0) * veil * (1.0 - body.a);
        float hot = var_tint.w * (1.0 - smoothstep(0.0, 0.33, rr));
        vec3 rgb = mix(body.rgb * var_tint.rgb, vec3(1.0, 0.91, 0.68) * body.a, hot);
        float edge = 1.0 - smoothstep(0.54, 1.0, rr);
        out_fragColor = vec4(min(rgb, vec3(body.a)), body.a) * (var_color.w * edge);
    } else if (var_uv.x < -2.0) {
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
