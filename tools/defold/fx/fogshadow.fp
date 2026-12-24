#version 140

/* fx/fogshadow.vp's shapes into the fog shade's mask. Counted by winding they write only the stencil; the part of a
   room he sees into through one face (kind 2, fog.js roomSeen by world.js postedOut's rule) keeps only what is seen:
   a man there is within 1.2 m (the span's depths) of the inner face the line from the eye leaves by, the line
   crossing that face (within its length) no more than 1.6 m along it from him. Exact where fog.js samples the
   face every 0.4 m. The shortened shades (kind 6) write their fade as fx/fog.fp: full to a third of the way along,
   then out to nothing at the far end. */
in highp vec2 var_q;
in highp vec4 var_a;
in highp vec4 var_b;
in highp float var_kind;
in highp float var_along;

out vec4 out_fragColor;

const highp float POST_SPAN = 1.6;

void main()
{
    if (var_kind > 1.5 && var_kind < 2.5) {
        highp float ax = var_b.z, az = var_b.w;
        highp float X = ax * var_q.x + az * var_q.y, Z = -az * var_q.x + ax * var_q.y;
        highp float d = var_b.x - X, D = var_a.z, PZ = var_a.w;
        highp float c = (Z * D + d * PZ) / (D + d); // where the line from his eye to here crosses the face
        if (d < var_a.x - 1e-6 || d > var_a.y + 1e-6 || abs(c) > var_b.y || d * abs(c - PZ) > POST_SPAN * D) discard;
    }
    mediump float a = clamp(1.0 - (var_along - 0.33) / 0.67, 0.0, 1.0);
    out_fragColor = vec4(a);
}
