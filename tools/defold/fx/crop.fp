#version 140

// crop.vp's stalks (drawCrops: a dark stroke the whole length, a light one over its upper half), gaps and chaff,
// each only where the crops' picture says something grows; premultiplied.
in highp vec4 var_at;
in highp vec4 var_shape;

out vec4 out_fragColor;

uniform mediump sampler2D crops; // a px a metre: red grain, green tall grass

uniform fs_uniforms
{
    highp vec4 u_dots; // the picture's px, css px a metre, window px a metre (crop.vp's constants by another name:
                       // the engine sets one of a name)
};

// How much of this pixel a line from a to b along the stalk covers, w wide.
mediump float line(highp float a, highp float b, highp float w)
{
    highp vec2 d = vec2(var_at.z - clamp(var_at.z, a, b), var_at.w);
    return clamp((0.5 * w - length(d)) * u_dots.z + 0.5, 0.0, 1.0);
}

void main()
{
    mediump vec4 here = texture(crops, (floor(var_at.xy) + 0.5) / u_dots.x);
    mediump vec4 c = vec4(0.0);
    if (here.a > 0.5 && var_at.x >= 0.0 && var_at.y >= 0.0)
    {
        if (var_shape.z < 0.5)
        {
            mediump float dark = 0.29 * line(0.0, var_shape.x, max(0.75 / u_dots.y, 0.046));
            mediump vec4 tip = here.r < 0.5 ? vec4(196.0, 195.0, 106.0, 0.42 * 255.0)
                : var_shape.y > 0.5 ? vec4(255.0, 230.0, 155.0, 0.60 * 255.0) : vec4(239.0, 200.0, 108.0, 0.38 * 255.0);
            tip /= 255.0;
            mediump float light = tip.a * line(0.52 * var_shape.x, var_shape.x, max(0.75 / u_dots.y, 0.067));
            c = vec4(vec3(45.0, 41.0, 15.0) / 255.0 * dark, dark) * (1.0 - light) + vec4(tip.rgb * light, light);
        }
        else if (var_shape.z < 1.5)
        {
            mediump float a = 0.53 * max(0.0, 1.0 - length(var_at.zw));
            c = vec4(vec3(44.0, 34.0, 10.0) / 255.0 * a, a);
        }
        else if (here.r > 0.5)
        {
            mediump float edge = clamp((1.0 - length(var_at.zw)) * var_shape.x * u_dots.z + 0.5, 0.0, 1.0);
            mediump float a = (var_shape.z < 2.5 ? 0.1 : 0.78) * var_shape.w * edge;
            c = vec4(vec3(255.0, 237.0, 178.0) / 255.0 * a, a);
        }
    }
    out_fragColor = c;
}
