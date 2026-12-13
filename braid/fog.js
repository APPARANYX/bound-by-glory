/* Fog of war for the player view (#905 punch list 1): the ground his eyes
   cannot see because a house is in the way, by the world's own rule of
   sight through houses (world.js throughHouse and postedOut), as polygons
   to darken. Read-only: nothing here feeds the battle.

   Outside a room, a house hides every point whose line from his eye
   crosses its room (inset 0.6 m from the walls): the room and the ground
   behind it. Inside a room (clear of its walls by 0.6 m), with window posts
   on, he sees out only through the wall he is posted at: within 1.2 m of
   its inner face, along lines that cross it within 1.6 m of him. */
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
      return f.type === 'building' && f.doors && f.doors.length;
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
      } else if (inAny(shadow(B, ex, ez, far), x, z)) return true;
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
  /* Making him out: from first sight (0, only "something moved there") to
     the full figure (1). A solid sighting takes IDENT_T, the faintest ten
     times as long; it builds only while he stays in sight. */
  var IDENT_T = 0.3,
    IDENT_FLOOR = 0.1;
  function identify(ident, dt, q) {
    return Math.min(1, (ident || 0) + (dt * (IDENT_FLOOR + (1 - IDENT_FLOOR) * q)) / IDENT_T);
  }

  return {
    houses: houses,
    inRoom: inRoom,
    shadow: shadow,
    roomView: roomView,
    hidden: hidden,
    inAny: inAny,
    sightQuality: sightQuality,
    identify: identify
  };
});
