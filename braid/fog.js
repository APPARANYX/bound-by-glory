/* Fog of war for the player view (#905 punch list 1): the ground his eyes
   cannot see because a house is in the way, by the world's own rule of
   sight through houses (world.js throughHouse and postedOut), as polygons
   to darken. Read-only: nothing here feeds the battle.

   Outside a room, a house hides every point whose line from his eye
   crosses its room (inset 0.6 m from the walls): the room and the ground
   behind it, except the part of the room where a man would be posted at
   the wall toward him (roomSeen). Inside a room (clear of its walls by
   0.6 m), with window posts on, he sees out only through the wall he is
   posted at: within 1.2 m of its inner face, along lines that cross it
   within 1.6 m of him. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidFog = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // The world's numbers (world.js throughHouse, postedOut).
  var INSET = 0.6,
    POST_REACH = 1.2,
    POST_SPAN = 1.6,
    WALL = 0.55;

  function local(B, x, z) {
    var co = Math.cos(B.a || 0),
      si = Math.sin(B.a || 0),
      dx = x - B.x,
      dz = z - B.z;
    return { x: dx * co + dz * si, z: -dx * si + dz * co };
  }
  function world(B, lx, lz) {
    var co = Math.cos(B.a || 0),
      si = Math.sin(B.a || 0);
    return [B.x + lx * co - lz * si, B.z + lx * si + lz * co];
  }
  // The houses the world counts for sight: buildings with a door.
  function houses(features) {
    return features.filter(function (f) {
      return f.type === 'building' && !f.breached && !f.collapsed && f.doors && f.doors.length;
    });
  }
  // Is (x, z) in B's room, clear of its walls by 0.6 m (where the world's sight rule changes)?
  function inRoom(B, x, z) {
    var p = local(B, x, z);
    return Math.abs(p.x) <= B.hw - INSET && Math.abs(p.z) <= B.hd - INSET;
  }
  /* What edge (a, b) hides from the eye e, out to far metres: a, b, then
     an arc at far metres back round to a's direction, in steps of at most
     15 degrees (seen from close by, an edge spans nearly half the view, and
     one straight far side would cut the region short). Wound the same way
     every time, so a union of them fills as one. */
  function extrude(e, a, b, far) {
    var aa = Math.atan2(a[1] - e[1], a[0] - e[0]),
      ab = Math.atan2(b[1] - e[1], b[0] - e[0]),
      span = Math.atan2(Math.sin(aa - ab), Math.cos(aa - ab)),
      steps = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 12))),
      q = [a, b];
    for (var k = 0; k <= steps; k++) {
      var t = ab + (span * k) / steps;
      q.push([e[0] + Math.cos(t) * far, e[1] + Math.sin(t) * far]);
    }
    return area(q) < 0 ? q.reverse() : q;
  }
  function area(poly) {
    var s = 0;
    for (var k = 0; k < poly.length; k++) {
      var p = poly[k],
        q = poly[(k + 1) % poly.length];
      s += p[0] * q[1] - q[0] * p[1];
    }
    return s / 2;
  }
  /* Outside B's room: what B hides from the eye (ex, ez), as four quads
     whose union is the room and everything behind it. */
  function shadow(B, ex, ez, far) {
    var ihw = B.hw - INSET,
      ihd = B.hd - INSET,
      c = [world(B, -ihw, -ihd), world(B, ihw, -ihd), world(B, ihw, ihd), world(B, -ihw, ihd)],
      e = [ex, ez],
      out = [];
    for (var k = 0; k < 4; k++) out.push(extrude(e, c[k], c[(k + 1) % 4], far));
    return out;
  }
  /* Inside B's room: what he sees, as polygons: the house itself (out to
     its walls' outer face), and for each wall he is posted at, the wedge
     out through the 3.2 m of it in front of him. windowPosts false: he
     sees out of the room anywhere (returns null: no darkness from it). */
  function roomView(B, ex, ez, far, windowPosts) {
    if (windowPosts === false) return null;
    var T = B.t || WALL,
      p = local(B, ex, ez),
      fx = B.hw - T,
      fz = B.hd - T,
      e = [ex, ez],
      lit = [
        [
          world(B, -B.hw - T, -B.hd - T),
          world(B, B.hw + T, -B.hd - T),
          world(B, B.hw + T, B.hd + T),
          world(B, -B.hw - T, B.hd + T)
        ]
      ];
    /* Each inner face he counts as posted at: the span of it within 1.6 m
       of him, along the face. As postedOut has it, the distance is to the
       nearer face of each pair (|p.x|, |p.z|): within 1.2 m of one wall,
       he also sees out through the opposite one, in that span. */
    var nx = fx - Math.abs(p.x),
      nz = fz - Math.abs(p.z),
      faces = [
        {
          n: nx,
          a: world(B, fx, Math.max(-fz, p.z - POST_SPAN)),
          b: world(B, fx, Math.min(fz, p.z + POST_SPAN))
        },
        {
          n: nx,
          a: world(B, -fx, Math.max(-fz, p.z - POST_SPAN)),
          b: world(B, -fx, Math.min(fz, p.z + POST_SPAN))
        },
        {
          n: nz,
          a: world(B, Math.max(-fx, p.x - POST_SPAN), fz),
          b: world(B, Math.min(fx, p.x + POST_SPAN), fz)
        },
        {
          n: nz,
          a: world(B, Math.max(-fx, p.x - POST_SPAN), -fz),
          b: world(B, Math.min(fx, p.x + POST_SPAN), -fz)
        }
      ];
    for (var k = 0; k < 4; k++)
      if (faces[k].n <= POST_REACH) lit.push(extrude(e, faces[k].a, faces[k].b, far));
    return lit;
  }
  /* Outside B's room: the part of the room he sees into, as polygons. The
     same rule from the other end (world.js postedOut, the man inside at q):
     a man in the room is seen from outside only at the wall the line
     leaves by, his centre within 1.2 m of its inner face (by |x| and |z|,
     as postedOut has it, so also at the opposite wall, seen straight
     across the room), the line crossing the face within 1.6 m of him along
     it. From the house's own footprint (a doorway, the wall's line), the
     whole room. step: metres between the samples of a face (the edge
     where a line leaves 1.6 m off is curved). windowPosts false: the whole
     room. Polygons wound against shadow()'s, to cut out of it. */
  function roomSeen(B, ex, ez, windowPosts, step) {
    var T = B.t || WALL,
      p = local(B, ex, ez),
      ihw = B.hw - INSET,
      ihd = B.hd - INSET,
      out = [];
    if (windowPosts === false || (Math.abs(p.x) <= B.hw + T && Math.abs(p.z) <= B.hd + T))
      out.push([
        [-ihw, -ihd],
        [ihw, -ihd],
        [ihw, ihd],
        [-ihw, ihd]
      ]);
    // Each face in its own frame: the face at X = fX, along Z.
    else
      [
        [1, 0, B.hw, B.hd],
        [-1, 0, B.hw, B.hd],
        [0, 1, B.hd, B.hw],
        [0, -1, B.hd, B.hw]
      ].forEach(function (f) {
        var ax = f[0],
          az = f[1],
          fX = f[2] - T,
          fZ = f[3] - T,
          ihX = f[2] - INSET,
          ihZ = f[3] - INSET,
          // local (x, z) to the face frame: X along the face's normal, Z along it
          PX = ax * p.x + az * p.z,
          PZ = -az * p.x + ax * p.z,
          D = PX - fX;
        if (D <= 1e-9) return; // he is not beyond this face: no line leaves by it toward him
        var spans = [[fX - ihX, Math.min(POST_REACH, fX + ihX)]],
          far0 = 2 * fX - POST_REACH; // depth past the face where the opposite wall's 1.2 m begins
        if (far0 <= spans[0][1]) spans[0][1] = fX + ihX;
        else spans.push([far0, fX + ihX]);
        spans.forEach(function (sp) {
          var lo = sp[0],
            hi = sp[1],
            cs = [],
            n = Math.max(2, Math.ceil((2 * fZ) / (step || 0.1)));
          for (var k = 0; k <= n; k++) cs.push(-fZ + (2 * fZ * k) / n);
          // Where the 1.6 m limit meets the span's ends: exact corners.
          [lo, hi].forEach(function (d) {
            var w = (POST_SPAN * D) / d;
            if (Math.abs(PZ + w) < fZ) cs.push(PZ + w);
            if (Math.abs(PZ - w) < fZ) cs.push(PZ - w);
          });
          if (Math.abs(PZ) < fZ) cs.push(PZ);
          cs.sort(function (a, b) {
            return a - b;
          });
          var run = [];
          function q(c, d) {
            var X = fX - d,
              Z = c + (d * (c - PZ)) / D;
            return [ax * X - az * Z, az * X + ax * Z]; // back to local x, z
          }
          function flush() {
            if (run.length > 1) {
              var poly = [];
              for (var i = 0; i < run.length; i++) poly.push(q(run[i][0], lo));
              for (var j = run.length - 1; j >= 0; j--) poly.push(q(run[j][0], run[j][1]));
              poly = clipZ(poly, ax, az, ihZ);
              if (poly.length > 2) out.push(poly);
            }
            run = [];
          }
          for (var c = 0; c < cs.length; c++) {
            var u = Math.abs(cs[c] - PZ),
              d = Math.min(hi, u < 1e-12 ? Infinity : (POST_SPAN * D) / u);
            if (d >= lo - 1e-9) run.push([cs[c], Math.max(lo, d)]);
            else flush();
          }
          flush();
        });
      });
    return out.map(function (poly) {
      var w = poly.map(function (v) {
        return world(B, v[0], v[1]);
      });
      return area(w) > 0 ? w.reverse() : w;
    });
  }
  // Keep the part of a face-frame polygon (local coordinates) with |Z| <= ihZ.
  function clipZ(poly, ax, az, ihZ) {
    function Z(v) {
      return -az * v[0] + ax * v[1];
    }
    [1, -1].forEach(function (sg) {
      var res = [];
      for (var k = 0; k < poly.length; k++) {
        var a = poly[k],
          b = poly[(k + 1) % poly.length],
          da = ihZ - sg * Z(a),
          db = ihZ - sg * Z(b);
        if (da >= 0) res.push(a);
        if (da >= 0 !== db >= 0) {
          var t = da / (da - db);
          res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      poly = res;
    });
    return poly;
  }
  function inPoly(poly, x, z) {
    var inside = false;
    for (var k = 0, j = poly.length - 1; k < poly.length; j = k++) {
      var a = poly[k],
        b = poly[j];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function inAny(polys, x, z) {
    for (var k = 0; k < polys.length; k++) if (inPoly(polys[k], x, z)) return true;
    return false;
  }
  /* For checks: is (x, z) hidden from the eye (ex, ez) by the houses, by
     these polygons? */
  function hidden(list, ex, ez, x, z, far, windowPosts) {
    for (var k = 0; k < list.length; k++) {
      var B = list[k];
      if (inRoom(B, ex, ez)) {
        var lit = roomView(B, ex, ez, far, windowPosts);
        if (lit && !inAny(lit, x, z)) return true;
      } else if (inAny(shadow(B, ex, ez, far), x, z) && !inAny(roomSeen(B, ex, ez, windowPosts, 0.02), x, z))
        return true;
    }
    return false;
  }

  /* Fog shade (Ivan, 2026-12-14): every object he cannot see through
     hides what is behind it, opaque, feathered on screen. The casters are
     the world's sight blockers outside the houses (terrain.js los): walls
     and hedgerows (rectangles, full size) and round ones (hedges and trees
     at 0.82 of their radius, rubble at 0.9, as the sight line uses them).
     Holes and trenches cast none (they are dug into the ground); a house
     keeps its own rule (shadow, roomSeen) and its parts (bwall, sill) are
     not casters. */
  var SHADE_RECT = { cwall: 1, hedgerow: 1 },
    NO_SHADE = { building: 1, floor: 1, bwall: 1, sill: 1, trench: 1, foxhole: 1, crater: 1 },
    ROUND = 16;
  function shadeCasters(features) {
    return features.filter(function (f) {
      if (f.openRoom && (f.type === 'bwall' || f.type === 'sill')) return true;
      if (NO_SHADE[f.type]) return false;
      if (f.hw != null) return !!SHADE_RECT[f.type];
      return f.r > 0;
    });
  }
  // The caster's outline, counter-clockwise (positive area) in x, z.
  function outline(f) {
    var v = [];
    if (f.hw != null)
      v = [world(f, -f.hw, -f.hd), world(f, f.hw, -f.hd), world(f, f.hw, f.hd), world(f, -f.hw, f.hd)];
    else {
      var r = f.r * (f.type === 'hedge' ? 0.82 : 0.9);
      for (var k = 0; k < ROUND; k++) {
        var t = (k / ROUND) * Math.PI * 2;
        v.push([f.x + Math.cos(t) * r, f.z + Math.sin(t) * r]);
      }
    }
    return area(v) < 0 ? v.reverse() : v;
  }
  /* The line the shade starts on (Ivan 2026-12-14): the object's midline
     along its length. A wall or hedgerow: its centre line end to end (the
     longer side). A round one (hedge, tree, rubble): its diameter across
     the line of sight. So the near half of it shows and its far half fades
     into the shade. */
  function midline(f, ex, ez) {
    if (f.hw != null)
      return f.hw >= f.hd ? [world(f, -f.hw, 0), world(f, f.hw, 0)] : [world(f, 0, -f.hd), world(f, 0, f.hd)];
    var r = f.r * (f.type === 'hedge' ? 0.82 : 0.9),
      dx = f.x - ex,
      dz = f.z - ez,
      d = Math.hypot(dx, dz) || 1,
      px = (-dz / d) * r,
      pz = (dx / d) * r;
    return [
      [f.x - px, f.z - pz],
      [f.x + px, f.z + pz]
    ];
  }
  /* What caster f hides from the eye (ex, ez), out to far metres, as one
     polygon: its midline, then an arc at far metres between the lines from
     the eye through the midline's ends (extrude). Wound like shadow()'s
     quads. null if he is inside it (he sees out of a hedge he stands in).
     eye (optional, Ivan 2026-12-14: the shade of what he sees over
     shortens as he comes up to it): his eye height. Over a caster lower
     than his eye, the shade ends where his line over its top comes down to
     a man lying behind it (SHADE_LOW, the lying figure's top): at k times
     the midline's distance along each line, k = (eye - SHADE_LOW) / (eye -
     h). Standing close behind a low wall, he sees almost all round it. */
  var SHADE_LOW = 0.5;
  function shadeReach(f, eye) {
    if (eye == null || !(f.h > 0) || eye <= f.h + 1e-6) return Infinity;
    return Math.max(1, (eye - SHADE_LOW) / (eye - f.h));
  }
  function shade(f, ex, ez, far, eye) {
    if (inPoly(outline(f), ex, ez)) return null;
    var m = midline(f, ex, ez),
      k = shadeReach(f, eye);
    if (k === Infinity) return extrude([ex, ez], m[0], m[1], far);
    function out(p) {
      var d = Math.hypot(p[0] - ex, p[1] - ez),
        s = Math.min(k, far / (d || 1));
      return [ex + (p[0] - ex) * s, ez + (p[1] - ez) * s];
    }
    var q = [m[0], m[1], out(m[1]), out(m[0])];
    q = area(q) < 0 ? q.reverse() : q;
    // Its tail, for a fade: from the midline's middle to the far end's middle.
    var o = out([(m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2]);
    q.tail = [[(m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2], o];
    return q;
  }
  // For checks: is (x, z) in the fog shade of these casters, from the eye (ex, ez)?
  function shaded(casters, ex, ez, x, z, far, eye) {
    for (var k = 0; k < casters.length; k++) {
      var p = shade(casters[k], ex, ez, far, eye);
      if (p && inPoly(p, x, z)) return true;
    }
    return false;
  }

  /* Spotting (Kit 7679052880: detection first, identification second). How
     solid his sighting of a man is, 0 to 1, by two of the world's own rules:
     how deep inside his sight range the man stands (world.js perception:
     112 m standing, x0.75 crouched, x0.5 lying, x1.18 moving, all round
     within 12 m), solid over the nearer half of that range and nothing at
     its edge; times how much of the man shows over the cover in front of
     him (the world's aim rule: terrain.maskAt within 2.5 m of him, figure
     tops 1.75 / 1.2 / 0.5 m, at least 0.15). */
  var SIGHT = 112,
    NEAR = 12,
    FAR_PART = 0.5, // the far half of his range is where a man is hard to make out
    TOP = { stand: 1.75, crouch: 1.2, prone: 0.5 };
  function sightQuality(terrain, ax, az, aStance, bx, bz, bStance, moving) {
    var d = Math.hypot(bx - ax, bz - az);
    if (d <= NEAR) return 1;
    var range = SIGHT * (bStance === 'prone' ? 0.5 : bStance === 'crouch' ? 0.75 : 1) * (moving ? 1.18 : 1),
      deep = Math.max(0, Math.min(1, (range - d) / (range * FAR_PART)));
    if (!deep || !terrain || !terrain.maskAt) return deep;
    var top = TOP[bStance] || TOP.stand,
      mask = terrain.maskAt(ax, az, bx, bz, terrain.eye(ax, az, aStance), terrain.eye(bx, bz, bStance), 2.5);
    return deep * (mask > 0 ? Math.max(0.15, Math.min(1, (top - mask) / top)) : 1);
  }
  /* What he is doing (Kit 7680245029, Ivan's rule): movement is what the
     eye catches. A man moving is made out at the full rate; a still man at
     half of it (STILL), times how much of a standing man's shape he shows
     (the figure tops: crouched 0.69, lying 0.29). So staying still pays and
     dashing across a sightline does not. */
  var STILL = 0.5;
  function activity(stance, moving) {
    if (moving) return 1;
    return (STILL * (TOP[stance] || TOP.stand)) / TOP.stand;
  }
  /* Making him out: from first sight (0, only "something moved there") to
     the full figure (1), built only while he stays in sight. A solid
     sighting of a moving man takes IDENT_T, the faintest ten times as
     long; act (activity) slows it: a still standing man twice as long, a
     still man lying seven times (2.1 s close in, 21 s at the faintest). */
  var IDENT_T = 0.3,
    IDENT_FLOOR = 0.1;
  // How fast he is making him out, 0 to 1 (1: a solid sighting of a moving man).
  function rate(q, act) {
    return (IDENT_FLOOR + (1 - IDENT_FLOOR) * q) * (act == null ? 1 : act);
  }
  function identify(ident, dt, q, act) {
    return Math.min(1, (ident || 0) + (dt * rate(q, act)) / IDENT_T);
  }

  return {
    houses: houses,
    inRoom: inRoom,
    shadow: shadow,
    roomView: roomView,
    roomSeen: roomSeen,
    hidden: hidden,
    shadeCasters: shadeCasters,
    shade: shade,
    midline: midline,
    shadeReach: shadeReach,
    shaded: shaded,
    inAny: inAny,
    sightQuality: sightQuality,
    activity: activity,
    rate: rate,
    identify: identify
  };
});
