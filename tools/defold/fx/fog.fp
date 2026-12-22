#version 140

// The fog shade into its mask. Fans counted by winding write only the stencil; the short shades (lab.js
// shadeTail) write their fade: full to a third of the way along, then out to nothing at the far end.
in mediump vec2 var_t;

out vec4 out_fragColor;

void main()
{
    mediump float a = clamp(1.0 - (var_t.x - 0.33) / 0.67, 0.0, 1.0);
    out_fragColor = vec4(a);
}
