#version 140
in highp vec2 var_uv;
in mediump vec4 var_color;
in highp vec4 motion;
in mediump vec4 turns;
in mediump vec4 offset;
in mediump vec4 drift;
in mediump vec4 tint;
out vec4 out_fragColor;
uniform mediump sampler2D atlas;
uniform mediump sampler2D art;

vec4 plume(vec2 uv, float x)
{
    vec2 cell = vec2(x, 1104.0) + clamp(uv, -1.0, 1.0)*63.5;
    return texture(atlas, cell / vec2(1744.0, 2048.0));
}

vec2 spin(vec2 v, vec2 cs)
{
    return mat2(cs.x, cs.y, -cs.y, cs.x)*v;
}

vec4 over(vec4 a, vec4 b) { return a + b*(1.0 - a.a); }

void main()
{
    if (var_uv.x < -6.0) {
        vec2 p = var_uv + vec2(8.0, 0.0);
        float a = motion.x, detail = motion.z;
        bool trail = (var_color.x > 1.5 && var_color.x < 2.5) || var_color.x > 3.5;
        vec2 q = p;
        if (trail) {
            float u = 0.5*(p.x + 1.0);
            q.y += 0.09*sin(5.0*u - a*0.72)*u + 0.08*sin(2.0*u + a*0.38);
            q.y /= mix(0.98, 0.63 + u*0.64, smoothstep(0.0, 0.5, motion.y));
        }
        if (detail > 0.0) {
            vec2 waves = vec2(sin(6.0*q.y + 0.5*a) + 0.6*sin(12.0*q.y - 5.0*q.x - a),
                              sin(8.0*q.x - a) + 0.65*cos(13.0*q.x + 0.77*a + 4.0*q.y));
            q += waves * tint.a * detail;
            if (trail) q.y += 0.03*detail*sin(16.0*p.x - 1.4*a + 0.6*cos(18.0*p.y + a));
        }
        vec4 body = plume(spin(q - drift.xy, turns.xy)*(trail ? vec2(1.1, 1.22) : vec2(1.13)), 1472.0);
        if (detail > 0.0) {
            vec2 nearScale = trail ? vec2(2.39, 1.73) : vec2(1.41, 1.36);
            vec2 farScale = trail ? vec2(1.76, 1.15) : vec2(1.68);
            vec4 top = plume(spin((q + offset.zw)*nearScale, turns.zw), 1616.0);
            vec4 side = plume(spin((q - drift.zw)*farScale, offset.xy), trail ? 1616.0 : 1472.0);
            vec4 folds = trail ? over(top*0.87, over(side*0.91, body*0.91)) : over(top*0.93, over(side*0.74, body));
            body = mix(body, folds, detail);
        }
        // A continuous inner bank beneath the drifting folds for the dense variant.
        if (var_color.z < 0.0) {
            float rim = 0.89 * (1.0 - smoothstep(0.49, 0.79, dot(q,q)));
            body = over(body, vec4(vec3(0.81, 0.83, 0.83)*rim, rim));
        }
        float edge = (1.0 - smoothstep(0.78, 1.0, abs(p.x)))*(1.0 - smoothstep(0.76, 1.0, abs(p.y)));
        float fade = var_color.a;
        float alpha = body.a * edge * fade * mix(smoothstep(0.06, 0.75, body.a), 1.0, fade);
        vec3 rgb = body.rgb / max(body.a, 0.001);
        rgb *= tint.rgb * (0.988 - 0.073*q.y - 0.046*q.x + 0.066*body.a);
        rgb = mix(rgb, vec3(1.0, 0.97, 0.78), motion.w*(1.0 - smoothstep(0.0, 0.5, dot(p,p))));
        vec2 shadow = p - vec2(0.075, 0.12);
        float shade = (1.0 - smoothstep(0.10, 0.93, dot(shadow, shadow)))*fade*0.48*edge;
        out_fragColor = over(vec4(min(vec3(1.0), rgb)*alpha, alpha), vec4(vec3(0.035,0.04,0.043)*shade,shade));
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
