#version 140

// Only the landing mesh uses this material. The hull and ramp use the
// ordinary fx.fp coordinates. The wash travels under them in the same draw.
in highp vec2 var_uv;
in mediump vec4 var_color;
out vec4 out_fragColor;
uniform mediump sampler2D atlas;
uniform mediump sampler2D art;
uniform fs_uniforms
{
    highp vec4 u_wake; // seconds, remaining travel (m), seconds since stop, coast duration
};

// Mirror within the painted foam tile. The dissimilar drifts below break
// up the reflection, without sampling another tile at the boundaries.
float foam(vec2 p)
{
    vec2 uv = 1.0 - abs(mod(p, 2.0) - 1.0);
    return texture(art, var_color.xy + uv * var_color.zw).g;
}

void main()
{
    if (var_uv.x < 4.0) {
        vec4 t = var_uv.x >= 2.0 ? texture(art, var_uv - vec2(2.0, 0.0)) : texture(atlas, var_uv);
        out_fragColor = vec4(t.rgb * var_color.rgb * var_color.a, t.a * var_color.a);
        return;
    }

    float berth = floor((var_uv.x - 4.0) / 16.0);
    float x = var_uv.x - 12.0 - 16.0 * berth;
    float aft = var_uv.y + 5.15;
    float time = u_wake.x;
    float age = u_wake.z;
    // Old water drifts away as the bow stops throwing fresh foam.
    float curl = 1.0 - smoothstep(-u_wake.w, 0.05, age);
    float tail = 1.0 - smoothstep(-0.55, 2.45, age);
    vec2 key = vec2(0.73, 1.39) * berth;
    float trail = aft + u_wake.y;
    float a = foam(key + vec2(x * 0.19 + 0.041 * trail, trail * 0.137 + time * 0.035));
    float b = foam(key.yx + vec2(x * 0.35 - 0.059 * aft, (trail - time * 0.92) * 0.22) + a * 0.11);
    float froth = smoothstep(0.19, 0.68, a * 0.57 + b * 0.68);

    // Bow water curls outwards, then fragments into shear along the sides.
    float d = max(0.0, aft + (a - 0.4) * 0.95);
    float reach = sqrt(d);
    float edge = abs(x) - (1.26 + 0.53 * reach + 0.066 * d);
    float width = 0.32 + 0.058 * d;
    float ridge = 1.0 - smoothstep(0.0, width, abs(edge + (b - 0.43) * width));
    float lace = 1.0 - smoothstep(0.0, width * 1.75, abs(edge + width * 0.55));
    float side = (ridge * (0.2 + 0.65 * froth) + lace * froth * 0.48)
               * smoothstep(-0.38, 0.38, aft + 0.44 * (a - 0.4))
               * (1.0 - smoothstep(1.2, 18.0, d)) * curl;
    // A separate, longer-lived churn wells up behind the transom.
    float stern = aft - 10.25;
    float fan = abs(x + (a - 0.43) * 1.18) / (1.32 + 0.18 * max(stern, 0.0));
    float churn = (1.0 - smoothstep(0.16, 1.05, fan)) * smoothstep(-0.65, 0.68, stern)
                * (1.0 - smoothstep(0.35, 14.5, stern)) * tail;
    float alpha = min(0.91, side + churn * (0.14 + 0.83 * froth));
    vec3 tint = mix(vec3(0.39, 0.64, 0.66), vec3(0.94, 0.98, 0.94), froth);
    out_fragColor = vec4(tint * alpha, alpha);
}
