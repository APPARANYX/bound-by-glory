#version 140

/* fx/dust.vp's puffs as the game drew them from air's gradient (fx.js fillPoly, its colours to 3 places): '#ffdfad' at
   the centre to clear at the square 5.657 m from it each way, linear on each of the fan's four triangles, times the
   puff's alpha; premultiplied, as the sky pass blends. */
in highp vec2 var_at;
in mediump float var_alpha;

out vec4 out_fragColor;

void main()
{
    mediump float a = var_alpha * clamp(1.0 - max(abs(var_at.x), abs(var_at.y)), 0.0, 1.0);
    out_fragColor = vec4(vec3(1.0, 0.875, 0.678) * a, a);
}
