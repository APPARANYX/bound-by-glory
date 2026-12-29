/* BRAID countryside — a 1.2 km Normandy-style map, generated from the seed.
 *
 * Open fields cut by bocage hedgerows, dirt roads, three villages on a road
 * (the objectives), copses, shell holes and a few dug positions. Large enough
 * that sound and sight distances matter: two forces start ~700 m apart.
 *
 * Deterministic per seed with its own generator, so the map never consumes
 * the battle's combat dice. Output is plain terrain data for Terrain.create:
 *   { size, features, roads, objectives, spawn }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./terrain.js'));
  else root.BraidCountryside = factory(root.BraidTerrain);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Terrain) {
  'use strict';

  function mulberry(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dist(ax, az, bx, bz) {
    return Math.hypot(ax - bx, az - bz);
  }
  function segDist(px, pz, a, b) {
    var dx = b[0] - a[0],
      dz = b[1] - a[1],
      l2 = dx * dx + dz * dz || 1,
      t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
    return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
  }

  function generate(seed, size, gopts) {
    var FEW = !(gopts && gopts.fewWindows === false);
    size = size || 1200;
    var rnd = mulberry((((seed | 0) * 2654435761) ^ 0xc0ffee) >>> 0),
      R = function (a, b) {
        return a + (b - a) * rnd();
      },
      mid = size / 2,
      features = [],
      roads = [],
      solids = []; // footprints placed so far: {x, z, r}

    function roadDist(x, z) {
      var best = 1e9;
      roads.forEach(function (rd) {
        for (var q = 1; q < rd.pts.length; q++)
          best = Math.min(best, segDist(x, z, rd.pts[q - 1], rd.pts[q]) - rd.w / 2);
      });
      return best;
    }
    function clearOf(x, z, r) {
      for (var k = 0; k < solids.length; k++)
        if (dist(x, z, solids[k].x, solids[k].z) < r + solids[k].r) return false;
      return x > r + 4 && z > r + 4 && x < size - r - 4 && z < size - r - 4;
    }
    function claim(x, z, r) {
      solids.push({ x: x, z: z, r: r });
    }

    /* ---- villages and roads ---- */
    const valleys = gopts && gopts.twinValleys;
    let V;
    const bases = [];
    if (valleys) {
      // Both ends have the same distances to the two junctions and the outer farms.
      // Roads are laid out before buildings, hedgerows and woods use roadDist.
      const farm = R(225, 265),
        inset = R(340, 370),
        offset = R(142, 158);
      const node = (id, x, z, priority = 1) => ({ id, x, z, priority });
      const south = node('S', mid, 100),
        north = node('N', mid, size - 100);
      bases.push(south, north);
      V = [
        node('A', farm, inset),
        node('B', mid - offset, mid, 1.35),
        node('C', size - farm, inset),
        node('D', farm, size - inset),
        node('E', mid + offset, mid),
        node('F', size - farm, size - inset)
      ];
      const [a, b, c, d, e, f] = V;
      const road = (...nodes) => roads.push({ pts: nodes.map(v => [v.x, v.z]), w: 7 });
      road(south, b, north);
      road(south, e, north);
      road(south, a, d, north);
      road(south, c, f, north);
      road(a, b, d);
      road(c, e, f);
      road(b, e);
      // Leave the starting lines and both headquarters free of scenery.
      for (const base of bases) claim(base.x, base.z, 58);
      for (const v of V) {
        // Inside the objective radius so normal sightings can reach the G5 observer.
        for (const dx of [-28, 28]) {
          const x = v.x + dx;
          if (roadDist(x, v.z) <= 5) continue;
          features.push({ type: 'foxhole', x, z: v.z, r: 1.8, depth: 1.4 });
          claim(x, v.z, 4);
        }
      }
    } else {
      var band = mid + R(-40, 40);
      V = [
        { id: 'A', x: size * 0.25 + R(-30, 30), z: band + R(-45, 45), priority: 1 },
        { id: 'B', x: mid + R(-30, 30), z: band + R(-20, 20), priority: 1.35 },
        { id: 'C', x: size * 0.75 + R(-30, 30), z: band + R(-45, 45), priority: 1 }
      ];
      // East-west road through the three villages, wandering between them.
      var ew = [[0, V[0].z + R(-30, 30)]];
      var stops = [V[0], V[1], V[2]];
      var prev = ew[0];
      stops.forEach(function (v) {
        var n = 6;
        for (var s = 1; s <= n; s++) {
          var t = s / n,
            bow = Math.sin(Math.PI * t) * R(6, 18) * (rnd() < 0.5 ? -1 : 1);
          ew.push([prev[0] + (v.x - prev[0]) * t, prev[1] + (v.z - prev[1]) * t + (s < n ? bow : 0)]);
        }
        prev = [v.x, v.z];
      });
      ew.push([size, V[2].z + R(-30, 30)]);
      roads.push({ pts: ew, w: 6 });
      // North-south road through B: the crossroads.
      var ns = [],
        p1 = R(0, 6),
        p2 = R(0, 6);
      for (var z = 0; z <= size + 1; z += 40) {
        var wob = 34 * Math.sin(z / 170 + p1) + 14 * Math.sin(z / 61 + p2),
          wobB = 34 * Math.sin(V[1].z / 170 + p1) + 14 * Math.sin(V[1].z / 61 + p2),
          fade = Math.min(1, Math.abs(z - V[1].z) / 90);
        ns.push([V[1].x + (wob - wobB) * fade, z]);
      }
      roads.push({ pts: ns, w: 6 });
      // Farm lanes: from A to the south edge, from C to the north edge.
      function lane(from, toZ) {
        var pts = [[from.x, from.z]],
          x = from.x,
          steps = 10;
        for (var s = 1; s <= steps; s++) {
          x += R(-14, 14);
          pts.push([x, from.z + ((toZ - from.z) * s) / steps]);
        }
        roads.push({ pts: pts, w: 4 });
      }
      lane(V[0], 0);
      lane(V[2], size);
    }

    function roadAngleAt(x, z) {
      // Direction of the nearest road segment, as a building angle.
      var best = 1e9,
        ang = 0;
      roads.forEach(function (rd) {
        for (var q = 1; q < rd.pts.length; q++) {
          var d = segDist(x, z, rd.pts[q - 1], rd.pts[q]);
          if (d < best) {
            best = d;
            ang = Math.atan2(rd.pts[q][1] - rd.pts[q - 1][1], rd.pts[q][0] - rd.pts[q - 1][0]);
          }
        }
      });
      return ang;
    }

    /* A Normandy farmhouse has its windows on the front, to the road: two
       and the door; one at the back by the back door; the gable ends are
       blind. A barn or shed has doors and no windows. (FEW off: every
       wall has the old full set.) */
    function house(x, z, w, d, a, kind) {
      var windows = !FEW
        ? null
        : kind === 'shed'
          ? { front: 0, back: 0, ends: 0 }
          : { front: 2, back: 1, ends: 0 };
      Terrain.building({
        x: x,
        z: z,
        w: w,
        d: d,
        a: a,
        doors: ['front', 'back'],
        kind: kind,
        windows: windows
      }).forEach(function (p) {
        features.push(p);
      });
      claim(x, z, Math.hypot(w, d) / 2 + 1.5);
    }

    V.forEach(function (v) {
      var a = roadAngleAt(v.x, v.z),
        ux = Math.cos(a),
        uz = Math.sin(a),
        nx = -uz,
        nz = ux,
        slots = [];
      [-54, -28, 28, 54].forEach(function (along) {
        [-1, 1].forEach(function (side) {
          slots.push({ along: along, side: side });
        });
      });
      // Shuffle and take 5-7 houses.
      for (var k = slots.length - 1; k > 0; k--) {
        var j = Math.floor(rnd() * (k + 1)),
          tmp = slots[k];
        slots[k] = slots[j];
        slots[j] = tmp;
      }
      var want = 5 + Math.floor(rnd() * 3),
        placed = 0;
      for (var s = 0; s < slots.length && placed < want; s++) {
        var sl = slots[s],
          w = R(13, 18),
          d = R(9, 12),
          lat = 3 + 5 + d / 2,
          hx = v.x + ux * sl.along + nx * sl.side * lat,
          hz = v.z + uz * sl.along + nz * sl.side * lat;
        if (roadDist(hx, hz) < d / 2 + 3 || !clearOf(hx, hz, Math.hypot(w, d) / 2 + 1.5)) continue;
        // The front wall (local -z) faces the road from the +1 side; turn
        // the houses across the road round so theirs does too.
        house(hx, hz, w, d, FEW && sl.side < 0 ? a + Math.PI : a, 'house');
        placed++;
        // A walled yard behind it, a gap left for the gate.
        var yl = lat + d / 2 + 7,
          yx = v.x + ux * (sl.along + R(-3, 3)) + nx * sl.side * yl,
          yz = v.z + uz * (sl.along + R(-3, 3)) + nz * sl.side * yl;
        if (clearOf(yx, yz, 6)) {
          features.push({ type: 'cwall', x: yx, z: yz, hw: R(5, 8), hd: 0.5, a: a, h: 1.3 });
          claim(yx, yz, 5);
        }
      }
      // Barns and sheds farther out.
      for (var b = 0; b < 2; b++) {
        var side = b ? 1 : -1,
          bx = v.x + ux * R(-40, 40) + nx * side * R(36, 46),
          bz = v.z + uz * R(-40, 40) + nz * side * R(36, 46);
        if (roadDist(bx, bz) > 8 && clearOf(bx, bz, 8))
          house(bx, bz, R(8, 11), R(6, 8), a + (rnd() < 0.5 ? 0 : Math.PI / 2), 'shed');
      }
      // Garden hedgerows round the edge of the village.
      [-1, 1].forEach(function (side) {
        var gx = v.x + nx * side * 62,
          gz = v.z + nz * side * 62;
        // A garden hedge can reach 30 m either way. Keep its ends off connecting roads.
        if (roadDist(gx, gz) > (valleys ? 32 : 10) && clearOf(gx, gz, 4))
          features.push({ type: 'hedgerow', x: gx, z: gz, hw: R(18, 30), hd: 1.6, a: a, h: 2.0 });
      });
      /* Low stone walls, waist high (0.9-1.3 m): what makes a village
         fightable. A man crouches behind one or goes prone along it, and
         moves wall to wall instead of standing at a window. */
      function lowWall(x, z, half, ang, h) {
        // Not on a road, not into another solid, inside the map.
        for (var s = -half; s <= half; s += 2) {
          var px = x + Math.cos(ang) * s,
            pz = z + Math.sin(ang) * s;
          if (roadDist(px, pz) < 1.5) return false;
          for (var q = 0; q < solids.length; q++)
            if (dist(px, pz, solids[q].x, solids[q].z) < solids[q].r + 1.2) return false;
        }
        if (x < 20 || z < 20 || x > size - 20 || z > size - 20) return false;
        features.push({ type: 'cwall', x: x, z: z, hw: half, hd: 0.4, a: ang, h: h, kind: 'stone' });
        for (var s2 = -half; s2 <= half; s2 += 4) claim(x + Math.cos(ang) * s2, z + Math.sin(ang) * s2, 1.6);
        return true;
      }
      // Garden walls along the village street, both sides, with gaps.
      [-1, 1].forEach(function (side) {
        for (var al = -70; al <= 70; al += R(14, 20)) {
          var off = 3 + 3.5 + R(0, 1.5),
            wx = v.x + ux * al + nx * side * off,
            wz = v.z + uz * al + nz * side * off;
          lowWall(wx, wz, R(3.5, 6.5), a, R(1.0, 1.3));
        }
      });
      // Short walls across the gaps between houses, and cross walls
      // running back from the street (the lines men fight along).
      for (var cw = 0; cw < 14; cw++) {
        var al2 = R(-70, 70),
          side2 = rnd() < 0.5 ? -1 : 1,
          lat2 = R(12, 55),
          across = rnd() < 0.5,
          cx2 = v.x + ux * al2 + nx * side2 * lat2,
          cz2 = v.z + uz * al2 + nz * side2 * lat2;
        lowWall(cx2, cz2, R(3, 7), across ? a + Math.PI / 2 : a, R(0.9, 1.3));
      }
      // Rubble: shelled masonry, low mounds to go prone behind.
      for (var rb = 0; rb < 9; rb++) {
        var ra = R(0, Math.PI * 2),
          rd = R(12, 70),
          rx = v.x + Math.cos(ra) * rd,
          rz = v.z + Math.sin(ra) * rd,
          rr2 = R(1.4, 2.4);
        if (roadDist(rx, rz) > 2 && clearOf(rx, rz, rr2 + 1.2)) {
          features.push({ type: 'wall', x: rx, z: rz, r: rr2, h: 0.9 });
          claim(rx, rz, rr2);
        }
      }
      // Field walls on the approaches, out to 120 m, so an attacker has
      // somewhere to go to ground on the way in.
      [-1, 1].forEach(function (front) {
        for (var fw = 0; fw < 4; fw++) {
          var fx2 = v.x + R(-70, 70),
            fz2 = v.z + front * R(70, 125);
          lowWall(fx2, fz2, R(5, 10), R(-0.25, 0.25), R(1.0, 1.25));
        }
      });
      // Orchard trees.
      for (var t = 0; t < 7; t++) {
        var ang = R(0, Math.PI * 2),
          rr = R(55, 85),
          tx = v.x + Math.cos(ang) * rr,
          tz = v.z + Math.sin(ang) * rr;
        if (roadDist(tx, tz) > 6 && clearOf(tx, tz, 4)) {
          features.push({ type: 'hedge', x: tx, z: tz, r: R(2.6, 4), h: 5 });
          claim(tx, tz, 3);
        }
      }
      // Dug in: foxholes and a short trench out in front of the village on
      // both approaches, astride the road.
      [-1, 1].forEach(function (front) {
        for (var f = 0; f < 3; f++) {
          var fx = v.x + R(-50, 50),
            fz = v.z + front * R(80, 110);
          if (roadDist(fx, fz) > 5 && clearOf(fx, fz, 3)) {
            features.push({ type: 'foxhole', x: fx, z: fz, r: 1.8, depth: 1.4 });
            claim(fx, fz, 2);
          }
        }
        if (!valleys && v.id === 'B') {
          var tz2 = v.z + front * 95,
            tx1 = v.x - 75,
            tx2 = v.x - 25;
          features.push({ type: 'trench', x: tx1, z: tz2, x2: tx2, z2: tz2, w: 2.4, depth: 1.5 });
          claim((tx1 + tx2) / 2, tz2, 26);
        }
      });
    });

    /* ---- bocage: hedgerows along field edges, with gates ---- */
    var FIELD = 130;
    for (var gx = FIELD; gx < size; gx += FIELD)
      for (var gz = FIELD / 2; gz < size; gz += FIELD) {
        [0, 1].forEach(function (vert) {
          if (rnd() > 0.55) return;
          var cx = vert ? gx + R(-12, 12) : gx - FIELD / 2 + R(-12, 12),
            cz = vert ? gz : gz + FIELD / 2 + R(-12, 12),
            half = R(22, 50),
            a = vert ? Math.PI / 2 + R(-0.12, 0.12) : R(-0.12, 0.12);
          // Not across a road, not into a village, not on another solid.
          var ok = true;
          for (var s = -half; s <= half && ok; s += 5) {
            var px = cx + Math.cos(a) * s,
              pz = cz + Math.sin(a) * s;
            if (roadDist(px, pz) < 7 || (valleys && (pz < 200 || pz > size - 200))) ok = false;
            for (var vi = 0; vi < V.length; vi++) if (dist(px, pz, V[vi].x, V[vi].z) < 95) ok = false;
            for (var k = 0; k < solids.length && ok; k++)
              if (dist(px, pz, solids[k].x, solids[k].z) < solids[k].r + 3) ok = false;
          }
          if (!ok || cx < 30 || cz < 30 || cx > size - 30 || cz > size - 30) return;
          features.push({ type: 'hedgerow', x: cx, z: cz, hw: half, hd: 1.7, a: a, h: 2.2 });
          for (var s2 = -half; s2 <= half; s2 += 8) claim(cx + Math.cos(a) * s2, cz + Math.sin(a) * s2, 3);
        });
      }

    /* ---- copses ---- */
    for (var w = 0; w < 4; w++) {
      var wx = R(120, size - 120),
        wz = R(220, size - 220),
        nearV = V.some(function (v) {
          return dist(wx, wz, v.x, v.z) < 140;
        });
      if (nearV || roadDist(wx, wz) < 30) continue;
      for (var tr = 0; tr < 16; tr++) {
        var ta = R(0, Math.PI * 2),
          trr = Math.sqrt(rnd()) * 28,
          tx = wx + Math.cos(ta) * trr,
          tz = wz + Math.sin(ta) * trr,
          r = R(3, 5.5);
        if (roadDist(tx, tz) > 6 && clearOf(tx, tz, r + 1.5)) {
          features.push({ type: 'hedge', x: tx, z: tz, r: r, h: 6 });
          claim(tx, tz, r);
        }
      }
    }

    /* ---- shell holes across the fields ---- */
    for (var c = 0; c < 70; c++) {
      var sx = R(40, size - 40),
        sz = R(180, size - 180),
        sr = R(2.2, 3.4);
      if (roadDist(sx, sz) > 5 && clearOf(sx, sz, sr + 2)) {
        features.push({ type: 'crater', x: sx, z: sz, r: sr, depth: 0.7 });
        claim(sx, sz, sr);
      }
    }

    return {
      size: size,
      features: features,
      roads: roads,
      objectives: V.concat(bases).map(function (v) {
        return { id: v.id, x: v.x, z: v.z, r: 42, priority: v.priority };
      }),
      spawn: valleys
        ? { usZ: 160, geZ: size - 160, hqUsZ: 100, hqGeZ: size - 100, spacing: 110 }
        : { usZ: 250, geZ: size - 250, hqUsZ: 120, hqGeZ: size - 120, spacing: 170 }
    };
  }

  return { generate: generate };
});
