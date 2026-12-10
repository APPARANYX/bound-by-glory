/* BRAID reference terrain — small, readable battlefield geometry.
 *
 * Four feature families, each with a different tactical meaning:
 *   hedge    tall, blocks movement and sight
 *   wall     short hard cover: stand over it or crouch/prone behind it
 *   trench   enterable, strong against fire from outside, weak along its axis
 *   foxhole  one-man enterable cover
 *   crater   shallow enterable cover
 *
 * The AI sees these only through cover queries and observations. The world
 * owns the geometry; BRAID never reads it directly.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrain = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function dist(ax, az, bx, bz) {
    var dx = ax - bx,
      dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }
  function norm(x, z) {
    var d = Math.sqrt(x * x + z * z) || 1;
    return { x: x / d, z: z / d };
  }
  function closestOnSegment(px, pz, x1, z1, x2, z2) {
    var dx = x2 - x1,
      dz = z2 - z1;
    var len2 = dx * dx + dz * dz || 1e-9;
    var t = clamp(((px - x1) * dx + (pz - z1) * dz) / len2, 0, 1);
    return { x: x1 + dx * t, z: z1 + dz * t, t: t };
  }
  function distToSegment(px, pz, f) {
    var p = closestOnSegment(px, pz, f.x, f.z, f.x2, f.z2);
    return dist(px, pz, p.x, p.z);
  }
  function segmentHitsCircle(ax, az, bx, bz, cx, cz, r) {
    var dx = bx - ax,
      dz = bz - az;
    var len2 = dx * dx + dz * dz || 1e-9;
    var t = clamp(((cx - ax) * dx + (cz - az) * dz) / len2, 0, 1);
    var px = ax + dx * t - cx,
      pz = az + dz * t - cz;
    return { hit: px * px + pz * pz < r * r, t: t };
  }

  function create(opts) {
    opts = opts || {};
    var features = opts.features || [];
    var size = opts.size || 500;
    var occupied =
      opts.isOccupied ||
      function () {
        return false;
      };

    function featureAt(x, z) {
      var best = null;
      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench') {
          if (distToSegment(x, z, f) <= f.w) return f;
        } else if (f.type === 'foxhole' || f.type === 'crater') {
          if (dist(x, z, f.x, f.z) <= f.r) return f;
        } else if (dist(x, z, f.x, f.z) <= f.r) {
          if (!best || f.h > (best.h || 0)) best = f;
        }
      }
      return best;
    }

    function eye(x, z, stance) {
      var base = stance === 'prone' ? 0.45 : stance === 'crouch' ? 1.05 : 1.65;
      var f = featureAt(x, z);
      if (!f) return base;
      if (f.type === 'trench') return stance === 'prone' ? 0.18 : stance === 'crouch' ? 0.3 : 0.55;
      if (f.type === 'foxhole') return stance === 'prone' ? 0.12 : stance === 'crouch' ? 0.2 : 0.6;
      if (f.type === 'crater') return stance === 'prone' ? 0.25 : stance === 'crouch' ? 0.6 : 1.15;
      return base;
    }

    function insideTrench(x, z) {
      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench' && distToSegment(x, z, f) <= f.w) return f;
      }
      return null;
    }

    /* Height-aware LOS. `eyeA/eyeB` are effective eye heights above local
       ground, so low walls protect a crouching man but not a standing one. */
    function los(ax, az, bx, bz, eyeA, eyeB) {
      var aTrench = insideTrench(ax, az),
        bTrench = insideTrench(bx, bz);
      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench') {
          if (bTrench === f && !aTrench && eyeB < 0.45 && dist(ax, az, bx, bz) > 9) return false;
          continue;
        }
        if (f.type === 'foxhole' || f.type === 'crater') {
          var inside = dist(bx, bz, f.x, f.z) <= f.r;
          var shooterInside = dist(ax, az, f.x, f.z) <= f.r;
          if (inside && !shooterInside && eyeB < 0.45 && dist(ax, az, bx, bz) > 7) return false;
          continue;
        }
        var hit = segmentHitsCircle(ax, az, bx, bz, f.x, f.z, f.r * (f.type === 'hedge' ? 0.82 : 0.9));
        if (!hit.hit) continue;
        var lineH = eyeA + (eyeB - eyeA) * hit.t;
        if (lineH < f.h) return false;
      }
      return true;
    }

    function free(x, z, margin) {
      if (x < 2 || z < 2 || x > size - 2 || z > size - 2) return false;
      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
        var dx = x - f.x,
          dz = z - f.z;
        if (dx * dx + dz * dz < (f.r + margin) * (f.r + margin)) return false;
      }
      return true;
    }

    function moveCost(x, z) {
      var f = featureAt(x, z);
      if (!f) return 1;
      if (f.type === 'trench') return 0.78;
      if (f.type === 'foxhole') return 0.6;
      if (f.type === 'crater') return 0.85;
      return 1;
    }

    function protectedAt(x, z, stance, tx, tz) {
      var f = featureAt(x, z);
      var eyeHere = eye(x, z, stance);
      var threatEye = 1.55;
      if (f && f.type === 'trench') {
        var outside = !insideTrench(tx, tz);
        return outside && eyeHere < 0.45;
      }
      if (f && (f.type === 'foxhole' || f.type === 'crater')) {
        return eyeHere < 0.45;
      }
      for (var k = 0; k < features.length; k++) {
        var c = features[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (dist(x, z, c.x, c.z) > c.r + 4) continue;
        if (!los(x, z, tx, tz, eyeHere, threatEye)) return true;
      }
      return false;
    }

    function coverInfo(body, tx, tz, radius, dx, dz) {
      var spots = [];
      var stance = body.stance || 'stand';
      var fHere = featureAt(body.x, body.z);
      var sheltered = protectedAt(body.x, body.z, stance, tx, tz);
      if (fHere && (fHere.type === 'trench' || fHere.type === 'foxhole' || fHere.type === 'crater')) {
        sheltered = sheltered || (fHere.type === 'crater' && stance === 'prone');
      }

      function addSpot(x, z, st, type, bonus) {
        if (dist(body.x, body.z, x, z) > radius) return;
        if (!free(x, z, 0.25)) return;
        var dd = dist(body.x, body.z, x, z);
        if (dd < 1.5) return;
        var eyeHere = eye(x, z, st);
        if (los(x, z, tx, tz, eyeHere, 1.55)) return;
        var forward = ((x - body.x) * dx + (z - body.z) * dz) / (dd || 1);
        var score = 1.15 - (dd / radius) * 0.42 + forward * 0.25 + (bonus || 0) + (dd < 8 ? 0.12 : 0);
        spots.push({ x: x, z: z, stance: st, type: type, score: score });
      }

      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench') {
          for (var t = 0.15; t <= 0.86; t += 0.23) {
            addSpot(f.x + (f.x2 - f.x) * t, f.z + (f.z2 - f.z) * t, 'crouch', 'trench', 0.35);
          }
        } else if (f.type === 'foxhole' || f.type === 'crater') {
          if (occupied(f.x, f.z, body.id)) continue;
          addSpot(
            f.x,
            f.z,
            f.type === 'foxhole' ? 'crouch' : 'prone',
            f.type,
            f.type === 'foxhole' ? 0.5 : 0.25
          );
        } else {
          if (dist(body.x, body.z, f.x, f.z) > radius + f.r + 3) continue;
          var d = norm(f.x - tx, f.z - tz);
          var hx = f.x + d.x * (f.r + 1.35),
            hz = f.z + d.z * (f.r + 1.35);
          addSpot(hx, hz, f.type === 'wall' ? 'crouch' : 'crouch', f.type, f.type === 'wall' ? 0.15 : 0.2);
        }
      }
      spots.sort(function (a, b) {
        return b.score - a.score;
      });
      if (spots.length > 5) spots.length = 5;
      return { sheltered: sheltered, spots: spots, feature: fHere ? fHere.type : null };
    }

    function grenadeValue(x, z) {
      var f = featureAt(x, z);
      if (f) {
        if (f.type === 'trench' || f.type === 'foxhole') return 1;
        if (f.type === 'crater') return 0.85;
        return 0.7;
      }
      for (var k = 0; k < features.length; k++) {
        var c = features[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (dist(x, z, c.x, c.z) < c.r + 3) return 0.6;
      }
      return 0.15;
    }

    function blastProtection(x, z, fromX, fromZ) {
      var f = featureAt(x, z);
      if (f) {
        if (f.type === 'foxhole') return 0.2;
        if (f.type === 'trench') return 0.35;
        if (f.type === 'crater') return 0.6;
      }
      var best = 1;
      for (var k = 0; k < features.length; k++) {
        var c = features[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (dist(x, z, c.x, c.z) > c.r + 3) continue;
        var d = norm(x - fromX, z - fromZ);
        var hx = x + d.x * (c.r + 1.2),
          hz = z + d.z * (c.r + 1.2);
        if (dist(hx, hz, c.x, c.z) < c.r + 0.5) best = Math.min(best, c.type === 'wall' ? 0.65 : 0.5);
      }
      return best;
    }

    function draw(ctx, xy, scale) {
      for (var k = 0; k < features.length; k++) {
        var f = features[k];
        if (f.type === 'trench') {
          var a = xy(f.x, f.z),
            b = xy(f.x2, f.z2);
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#2a2119';
          ctx.lineWidth = f.w * 2 * scale;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
          ctx.strokeStyle = '#766145';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#9b8760';
          ctx.lineWidth = 2;
          var dx = b[0] - a[0],
            dz = b[1] - a[1],
            len = Math.sqrt(dx * dx + dz * dz) || 1;
          var nx = (-dz / len) * f.w * scale,
            nz = (dx / len) * f.w * scale;
          for (var p = 0; p <= 1.001; p += 0.12) {
            var px = a[0] + dx * p,
              pz = a[1] + dz * p;
            ctx.beginPath();
            ctx.moveTo(px + nx, pz + nz);
            ctx.lineTo(px - nx, pz - nz);
            ctx.stroke();
          }
        } else if (f.type === 'foxhole' || f.type === 'crater') {
          var p = xy(f.x, f.z);
          ctx.fillStyle = f.type === 'foxhole' ? '#1c1712' : '#352b20';
          ctx.strokeStyle = f.type === 'foxhole' ? '#8a7451' : '#6d5940';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p[0], p[1], f.r * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(210,190,150,.25)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p[0] - 1, p[1] - 1, f.r * scale * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        } else if (f.type === 'wall') {
          var p = xy(f.x, f.z);
          ctx.fillStyle = 'rgba(0,0,0,.22)';
          ctx.beginPath();
          ctx.arc(p[0] + 2, p[1] + 2, f.r * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#6c685e';
          ctx.strokeStyle = '#99917f';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p[0], p[1], f.r * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(40,36,30,.45)';
          ctx.lineWidth = 1;
          for (var a = 0.35; a < f.r; a += 1.2) {
            ctx.beginPath();
            ctx.arc(p[0], p[1], a * scale, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          var p = xy(f.x, f.z);
          ctx.fillStyle = '#263a29';
          ctx.strokeStyle = '#425c3c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p[0], p[1], f.r * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(90,120,70,.35)';
          for (var h = 0; h < 6; h++) {
            var ang = h * 1.7 + f.x;
            var rr = f.r * (0.25 + 0.12 * (h % 3));
            ctx.beginPath();
            ctx.arc(
              p[0] + Math.cos(ang) * rr * scale,
              p[1] + Math.sin(ang) * rr * scale,
              f.r * 0.32 * scale,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
      ctx.lineCap = 'butt';
    }

    return {
      features: features,
      featureAt: featureAt,
      eye: eye,
      los: los,
      free: free,
      moveCost: moveCost,
      coverInfo: coverInfo,
      grenadeValue: grenadeValue,
      blastProtection: blastProtection,
      draw: draw
    };
  }

  return { create: create };
});
