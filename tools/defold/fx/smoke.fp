#version 140

/* fx/smoke.vp's puffs: the cloud's radial gradient, '#161b19aa' at its centre to '#27282000' at its radius and
   clear past it (a canvas gradient: colour and alpha interpolated unpremultiplied); the ember '#ffac44'. Times
   the puff's alpha, premultiplied as the sky pass blends. */
in highp vec2 var_at;
in mediump float var_alpha;
in mediump float var_part;

out vec4 out_fragColor;

void main()
{
    mediump vec4 c = var_part < 0.5
        ? mix(vec4(0.086275, 0.105882, 0.098039, 0.666667), vec4(0.152941, 0.156863, 0.125490, 0.0),
              clamp(length(var_at), 0.0, 1.0))
        : vec4(1.0, 0.674510, 0.266667, 1.0);
    mediump float a = c.a * var_alpha;
    out_fragColor = vec4(c.rgb * a, a);
}
