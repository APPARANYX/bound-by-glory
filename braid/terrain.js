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
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./terrain-art.js'));
  else root.BraidTerrain = factory(root.BraidTerrainArt);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Art) {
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

  /* Oriented rectangles: concrete walls, hedgerows, building walls, window
     sills and floors. (x, z) is the centre, hw/hd the half length/thickness
     along/across the axis at angle `a`. */
  var SOLID_RECT = { cwall: 1, hedgerow: 1, bwall: 1, sill: 1, hull: 1, log: 1 };
  function isRect(f) {
    return f.hw != null;
  }
  function toLocal(f, px, pz) {
    var dx = px - f.x,
      dz = pz - f.z,
      c = Math.cos(f.a || 0),
      s = Math.sin(f.a || 0);
    return { x: dx * c + dz * s, z: -dx * s + dz * c };
  }
  function fromLocal(f, lx, lz) {
    var c = Math.cos(f.a || 0),
      s = Math.sin(f.a || 0);
    return { x: f.x + lx * c - lz * s, z: f.z + lx * s + lz * c };
  }
  function rectDist(px, pz, f) {
    var l = toLocal(f, px, pz);
    var ex = Math.max(Math.abs(l.x) - f.hw, 0),
      ez = Math.max(Math.abs(l.z) - f.hd, 0);
    return Math.sqrt(ex * ex + ez * ez);
  }
  // Strictly inside (or on the edge of) the rectangle itself.
  function insideRect(px, pz, f) {
    var l = toLocal(f, px, pz);
    return Math.abs(l.x) <= f.hw && Math.abs(l.z) <= f.hd;
  }
  /* Slab clip of a segment against a rectangle: entry parameter or -1. */
  function segRect(ax, az, bx, bz, f, pad) {
    var a = toLocal(f, ax, az),
      b = toLocal(f, bx, bz);
    var hw = f.hw + (pad || 0),
      hd = f.hd + (pad || 0);
    var t0 = 0,
      t1 = 1,
      dx = b.x - a.x,
      dz = b.z - a.z;
    var p = [-dx, dx, -dz, dz],
      q = [a.x + hw, hw - a.x, a.z + hd, hd - a.z];
    for (var i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-9) {
        if (q[i] < 0) return -1;
      } else {
        var r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return -1;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return -1;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0;
  }

  /* A building is a floor, wall pieces with door gaps, and low window sills.
     Doors are recorded so movement can route through them. */
  var POST_IN = 0.85, // m: a window or door post, from the wall's inner face
    POST_REACH = 1.2, // m: farthest from the inner face he can be and still fight out of it
    POST_ALONG = 0.2; // m: beyond the opening's edge, along the wall, he is still at it
  function building(o) {
    var out = [],
      a = o.a || 0,
      hw = o.w / 2,
      hd = o.d / 2,
      T = 0.55,
      DOOR = 3.4,
      WIN = 2.4;
    /* posts: where a man stands to fight out of each window and door,
       inside, 0.85 m from the wall's inner face (the room side of the
       opening), with the face point, the outward normal, the wall's
       direction and the opening's half width. */
    var b = { type: 'building', x: o.x, z: o.z, hw: hw, hd: hd, a: a, t: T, doors: [], posts: [] };
    out.push({ type: 'floor', x: o.x, z: o.z, hw: hw, hd: hd, a: a, kind: o.kind || 'house' });
    out.push(b);
    var walls = [
      { id: 'front', len: o.w, off: -hd, along: 0, pat: ['s', 'w', 's', 'd', 's', 'w', 's'] },
      { id: 'back', len: o.w, off: hd, along: 0, pat: ['s', 'w', 's', 'd', 's', 'w', 's'] },
      { id: 'left', len: o.d, off: -hw, along: 1, pat: ['s', 'w', 's'] },
      { id: 'right', len: o.d, off: hw, along: 1, pat: ['s', 'w', 's'] }
    ];
    /* o.windows {front, back, ends}: how many windows each wall has. A
       farmhouse here has most of them on its front, one or two at the
       back, and blind gable ends; a barn or shed has none. Without it,
       every wall has the old full set (front and back 2, or 3 with no
       door; each end 1). */
    function wallPattern(n, door) {
      var p = ['s'];
      if (door) {
        var before = Math.ceil(n / 2);
        for (var q = 0; q < before; q++) p.push('w', 's');
        p.push('d', 's');
        for (var q2 = before; q2 < n; q2++) p.push('w', 's');
      } else for (var q3 = 0; q3 < n; q3++) p.push('w', 's');
      return p;
    }
    var win = o.windows;
    walls.forEach(function (w) {
      var pat = w.pat.slice();
      if (w.id === 'front' || w.id === 'back') {
        if (!o.doors || o.doors.indexOf(w.id) < 0) pat = ['s', 'w', 's', 'w', 's', 'w', 's'];
      }
      if (win) {
        var hasDoor = (w.id === 'front' || w.id === 'back') && !!o.doors && o.doors.indexOf(w.id) >= 0;
        pat = wallPattern(w.id === 'front' ? win.front : w.id === 'back' ? win.back : win.ends, hasDoor);
      }
      var fixed = 0,
        solids = 0;
      pat.forEach(function (k) {
        if (k === 'w') fixed += WIN;
        else if (k === 'd') fixed += DOOR;
        else solids++;
      });
      // A wall too short for its windows (a small shed) has none: otherwise
      // the pieces overran the corner and the door landed outside the walls.
      if ((w.len - fixed) / solids < 1.2 && pat.indexOf('w') >= 0) {
        pat = pat.filter(function (k) {
          return k !== 'w';
        });
        fixed = 0;
        solids = 0;
        pat.forEach(function (k) {
          if (k === 'd') fixed += DOOR;
          else solids++;
        });
      }
      var sl = Math.max(1.2, (w.len - fixed) / solids),
        pos = -w.len / 2;
      pat.forEach(function (k) {
        var len = k === 'w' ? WIN : k === 'd' ? DOOR : sl,
          mid = pos + len / 2;
        pos += len;
        var lx = w.along === 0 ? mid : w.off,
          lz = w.along === 0 ? w.off : mid;
        var c = fromLocal(b, lx, lz);
        if (k === 'w' || k === 'd') {
          var inx = w.along === 0 ? 0 : -Math.sign(w.off),
            inz = w.along === 0 ? -Math.sign(w.off) : 0,
            face = fromLocal(b, lx + inx * T, lz + inz * T),
            post = fromLocal(b, lx + inx * (T + POST_IN), lz + inz * (T + POST_IN)),
            tip = fromLocal(b, lx + (w.along === 0 ? 1 : 0), lz + (w.along === 0 ? 0 : 1));
          b.posts.push({
            kind: k === 'w' ? 'window' : 'door',
            x: post.x,
            z: post.z,
            fx: face.x,
            fz: face.z,
            nx: c.x - face.x === 0 && c.z - face.z === 0 ? 0 : (c.x - face.x) / T,
            nz: c.x - face.x === 0 && c.z - face.z === 0 ? 0 : (c.z - face.z) / T,
            tx: tip.x - c.x,
            tz: tip.z - c.z,
            hw: len / 2
          });
        }
        if (k === 'd') {
          var nx = w.along === 0 ? 0 : Math.sign(w.off),
            nz = w.along === 0 ? Math.sign(w.off) : 0;
          var oPt = fromLocal(b, lx + nx * 2.4, lz + nz * 2.4),
            iPt = fromLocal(b, lx - nx * 2.4, lz - nz * 2.4);
          b.doors.push({ x: c.x, z: c.z, ox: oPt.x, oz: oPt.z, ix: iPt.x, iz: iPt.z });
          return;
        }
        out.push({
          type: k === 'w' ? 'sill' : 'bwall',
          x: c.x,
          z: c.z,
          hw: len / 2,
          hd: T,
          a: a + (w.along ? Math.PI / 2 : 0),
          h: k === 'w' ? 0.95 : 3.5
        });
      });
    });
    return out;
  }

  function create(opts) {
    opts = opts || {};
    var features = opts.features || [];
    var watercourse = opts.watercourse || null;
    var size = opts.size || 500;
    /* indoors:false: a house wall offers cover on whichever side faces
       away from the threat, outside included (men crouched in front of
       windows from outside). */
    var INDOORS = opts.indoors !== false;
    /* windowPosts:false: a man anywhere in a room fights out of its
       windows, house walls are cover from inside only, and a crouched man
       at a window shows over the sill (the 4fbe2831 houses). On: he fights
       from a window or door post only (the world's sight rule), ducks below
       the sill there, and house walls are cover outside too. */
    var WINDOW_POSTS = INDOORS && opts.windowPosts !== false;
    /* postsOnly:false: the room side of a blank house wall is cover too
       (981333d7). On: inside a house the places are its window posts. */
    var POSTS_ONLY = WINDOW_POSTS && opts.postsOnly !== false;
    /* Roads: polylines {pts: [[x, z], ...], w}. Not cover and not features:
       they only make walking easier (packed earth) and are drawn. A 5 m
       raster answers "on a road?" in constant time. */
    var roads = opts.roads || [],
      RCELL = 5,
      RGRID = Math.ceil(size / RCELL),
      roadCells = new Uint8Array(RGRID * RGRID);
    roads.forEach(function (rd) {
      for (var q = 1; q < rd.pts.length; q++) {
        var a = rd.pts[q - 1],
          b = rd.pts[q],
          len = Math.hypot(b[0] - a[0], b[1] - a[1]),
          steps = Math.ceil(len / 1.5);
        for (var s = 0; s <= steps; s++) {
          var px = a[0] + ((b[0] - a[0]) * s) / steps,
            pz = a[1] + ((b[1] - a[1]) * s) / steps;
          for (var ox = -rd.w / 2; ox <= rd.w / 2; ox += 1.5)
            for (var oz = -rd.w / 2; oz <= rd.w / 2; oz += 1.5) {
              var cx = Math.floor((px + ox) / RCELL),
                cz = Math.floor((pz + oz) / RCELL);
              if (cx >= 0 && cz >= 0 && cx < RGRID && cz < RGRID) roadCells[cz * RGRID + cx] = 1;
            }
        }
      }
    });
    function onRoad(x, z) {
      var cx = Math.floor(x / RCELL),
        cz = Math.floor(z / RCELL);
      return cx >= 0 && cz >= 0 && cx < RGRID && cz < RGRID && roadCells[cz * RGRID + cx] === 1;
    }
    var occupied =
      opts.isOccupied ||
      function () {
        return false;
      };

    /* Spatial index: 25 m buckets, each feature listed in every bucket its
       bounds (plus a 4 m skin) touch. Queries visit only nearby features. */
    var CELL = 25,
      GRID = Math.ceil(size / CELL),
      buckets = null,
      bucketCount = -1,
      stamps = null,
      stampN = 0;
    function buildBuckets() {
      buckets = [];
      for (var c = 0; c < GRID * GRID; c++) buckets.push([]);
      stamps = new Int32Array(features.length);
      features.forEach(function (f, i) {
        f._bi = i;
        var x0, x1, z0, z1;
        if (f.type === 'trench') {
          x0 = Math.min(f.x, f.x2) - f.w;
          x1 = Math.max(f.x, f.x2) + f.w;
          z0 = Math.min(f.z, f.z2) - f.w;
          z1 = Math.max(f.z, f.z2) + f.w;
        } else {
          var r = isRect(f) ? Math.sqrt(f.hw * f.hw + f.hd * f.hd) : f.r;
          x0 = f.x - r;
          x1 = f.x + r;
          z0 = f.z - r;
          z1 = f.z + r;
        }
        var cx0 = Math.max(0, Math.floor((x0 - 4) / CELL)),
          cx1 = Math.min(GRID - 1, Math.floor((x1 + 4) / CELL)),
          cz0 = Math.max(0, Math.floor((z0 - 4) / CELL)),
          cz1 = Math.min(GRID - 1, Math.floor((z1 + 4) / CELL));
        for (var cz = cz0; cz <= cz1; cz++)
          for (var cx = cx0; cx <= cx1; cx++) buckets[cz * GRID + cx].push(f);
      });
      bucketCount = features.length;
    }
    function cellOf(v) {
      return Math.max(0, Math.min(GRID - 1, Math.floor(v / CELL)));
    }
    /* Solids that are not part of the ground: tank hulls (armor.js), moving or wrecked, and felled trunks. Every
       query below sees them beside the features; the art, which paints features, does not. {type: 'hull', hw along
       the length, hd, a, h, off: left out of the queries for now}. Empty unless the battle has tanks. */
    var solids = [];
    function withSolids(list, x0, z0, x1, z1) {
      var out = null;
      for (var k = 0; k < solids.length; k++) {
        var f = solids[k],
          r = f.reach;
        if (f.off || f.x + r < x0 || f.x - r > x1 || f.z + r < z0 || f.z - r > z1) continue;
        if (!out) out = list.slice();
        out.push(f);
      }
      return out || list;
    }
    // Men's planned ways read a grid that is classified once: what stands on it has come or gone here.
    function resettle(x, z, r) {
      for (var cz = Math.max(0, Math.floor(z - r)); cz <= Math.min(NAV - 1, Math.ceil(z + r)); cz++)
        for (var cx = Math.max(0, Math.floor(x - r)); cx <= Math.min(NAV - 1, Math.ceil(x + r)); cx++)
          navBlocked[cz * NAV + cx] = -1;
    }
    function near(x, z) {
      if (bucketCount !== features.length) buildBuckets();
      var list = buckets[cellOf(z) * GRID + cellOf(x)];
      return solids.length ? withSolids(list, x - 4, z - 4, x + 4, z + 4) : list;
    }
    /* Unique features within r of a point (cell range, deduplicated). */
    function region(x, z, r) {
      if (bucketCount !== features.length) buildBuckets();
      stampN++;
      var out = [];
      for (var cz = cellOf(z - r); cz <= cellOf(z + r); cz++)
        for (var cx = cellOf(x - r); cx <= cellOf(x + r); cx++) {
          var bk = buckets[cz * GRID + cx];
          for (var i = 0; i < bk.length; i++)
            if (stamps[bk[i]._bi] !== stampN) {
              stamps[bk[i]._bi] = stampN;
              out.push(bk[i]);
            }
        }
      return solids.length ? withSolids(out, x - r, z - r, x + r, z + r) : out;
    }
    /* Unique features near a segment: a sample every 5 m, so any point on the
       line is within 2.5 m of a sample and the 4 m skin catches the rest. */
    function along(ax, az, bx, bz) {
      if (bucketCount !== features.length) buildBuckets();
      stampN++;
      var out = [],
        len = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)),
        steps = Math.max(1, Math.ceil(len / 5));
      for (var s = 0; s <= steps; s++) {
        var t = s / steps,
          bk = buckets[cellOf(az + (bz - az) * t) * GRID + cellOf(ax + (bx - ax) * t)];
        for (var i = 0; i < bk.length; i++)
          if (stamps[bk[i]._bi] !== stampN) {
            stamps[bk[i]._bi] = stampN;
            out.push(bk[i]);
          }
      }
      return solids.length
        ? withSolids(
            out,
            Math.min(ax, bx) - 4,
            Math.min(az, bz) - 4,
            Math.max(ax, bx) + 4,
            Math.max(az, bz) + 4
          )
        : out;
    }

    var buildingCache = null,
      buildingCacheN = -1;
    function buildingList() {
      if (buildingCacheN !== features.length) {
        buildingCache = features.filter(function (f) {
          return f.type === 'building';
        });
        buildingCacheN = features.length;
      }
      return buildingCache;
    }

    function buildingAt(x, z) {
      var list = near(x, z);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (f.type === 'building' && rectDist(x, z, f) <= 0) return f;
      }
      return null;
    }

    function featureAt(x, z) {
      var best = null,
        floor = null,
        list = near(x, z);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (isRect(f)) {
          if (f.type === 'floor') {
            if (rectDist(x, z, f) <= 0) floor = f;
          } else if (SOLID_RECT[f.type] && rectDist(x, z, f) <= 0.4) best = f;
          continue;
        }
        if (f.type === 'trench') {
          if (distToSegment(x, z, f) <= f.w) return f;
        } else if (f.type === 'foxhole' || f.type === 'crater') {
          if (dist(x, z, f.x, f.z) <= f.r) return f;
        } else if (dist(x, z, f.x, f.z) <= f.r) {
          if (!best || f.h > (best.h || 0)) best = f;
        }
      }
      return best || floor;
    }

    /* The window or door post he is at: inside a house, his centre within
       POST_REACH of the opening's inner face and within its width. */
    function postAt(x, z, kind) {
      var B = buildingAt(x, z);
      if (!B || !B.posts) return null;
      for (var k = 0; k < B.posts.length; k++) {
        var p = B.posts[k];
        if (kind && p.kind !== kind) continue;
        var ux = x - p.fx,
          uz = z - p.fz,
          depth = -(ux * p.nx + uz * p.nz),
          along = ux * p.tx + uz * p.tz;
        if (depth > 0 && depth <= POST_REACH && Math.abs(along) <= p.hw + POST_ALONG) return p;
      }
      return null;
    }
    function eye(x, z, stance) {
      var base = stance === 'prone' ? 0.45 : stance === 'crouch' ? 1.05 : 1.65;
      var f = featureAt(x, z);
      if (!f) return base;
      /* Crouched right under a window he is down below the 0.95 m sill,
         back against the wall: hidden, and blind, until he stands to fire. */
      if (f.type === 'floor' && stance === 'crouch' && WINDOW_POSTS && postAt(x, z, 'window')) return 0.8;
      if (f.type === 'trench') return stance === 'prone' ? 0.18 : stance === 'crouch' ? 0.3 : 0.55;
      if (f.type === 'foxhole') return stance === 'prone' ? 0.12 : stance === 'crouch' ? 0.2 : 0.6;
      if (f.type === 'crater') return stance === 'prone' ? 0.25 : stance === 'crouch' ? 0.6 : 1.15;
      return base;
    }

    function insideTrench(x, z) {
      var list = near(x, z);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (f.type === 'trench' && distToSegment(x, z, f) <= f.w) return f;
      }
      return null;
    }

    /* Height-aware LOS. `eyeA/eyeB` are effective eye heights above local
       ground, so low walls protect a crouching man but not a standing one. */
    function los(ax, az, bx, bz, eyeA, eyeB) {
      var aTrench = insideTrench(ax, az),
        bTrench = insideTrench(bx, bz),
        list = along(ax, az, bx, bz);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (isRect(f)) {
          if (!SOLID_RECT[f.type]) continue;
          var rt0 = segRect(ax, az, bx, bz, f, 0);
          if (rt0 < 0) continue;
          if (eyeA + (eyeB - eyeA) * rt0 < f.h) return false;
          /* And where it leaves: a 3.4 m hedgerow was tested on the face
             nearer the looker only, so sight across it could work one way
             and not the other. */
          var rt1 = 1 - segRect(bx, bz, ax, az, f, 0);
          if (rt1 <= 1 && eyeA + (eyeB - eyeA) * rt1 < f.h) return false;
          continue;
        }
        /* Below the parapet works both ways: a man too low in a hole to be
           seen cannot see out either. (Only the far end used to be tested,
           so a man crouched in a trench shot out unseen.) */
        if (f.type === 'trench') {
          if (dist(ax, az, bx, bz) > 9) {
            if (bTrench === f && aTrench !== f && eyeB < 0.45) return false;
            if (aTrench === f && bTrench !== f && eyeA < 0.45) return false;
          }
          continue;
        }
        if (f.type === 'foxhole' || f.type === 'crater') {
          var inside = dist(bx, bz, f.x, f.z) <= f.r;
          var shooterInside = dist(ax, az, f.x, f.z) <= f.r;
          if (dist(ax, az, bx, bz) > 7) {
            if (inside && !shooterInside && eyeB < 0.45) return false;
            if (shooterInside && !inside && eyeA < 0.45) return false;
          }
          continue;
        }
        var hit = segmentHitsCircle(ax, az, bx, bz, f.x, f.z, f.r * (f.type === 'hedge' ? 0.82 : 0.9));
        if (!hit.hit) continue;
        var lineH = eyeA + (eyeB - eyeA) * hit.t;
        if (lineH < f.h) return false;
      }
      return true;
    }

    /* Cover at the target's end of a clear sight line: the height of the
       tallest wall, sill, hedge or tree trunk the line passes over within
       `near` metres of B. A man seen over a wall shows only what is above
       it; 0 means nothing in front of him. */
    function maskAt(ax, az, bx, bz, eyeA, eyeB, near) {
      var L = dist(ax, az, bx, bz);
      if (L < 0.5) return 0;
      var t0 = Math.max(0, 1 - near / L),
        list = along(ax, az, bx, bz),
        best = 0;
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (isRect(f)) {
          if (!SOLID_RECT[f.type]) continue;
          var tr = segRect(ax, az, bx, bz, f, 0);
          if (tr < t0) continue;
          best = Math.max(best, f.h || 1.2);
          continue;
        }
        if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
        var hit = segmentHitsCircle(ax, az, bx, bz, f.x, f.z, f.r * (f.type === 'hedge' ? 0.82 : 0.9));
        if (!hit.hit || hit.t < t0) continue;
        best = Math.max(best, f.h || 1);
      }
      return best;
    }

    /* What stops a thrown grenade at (x, z) at height h above the ground:
       the obstacle, or null if it flies over. Walls, sills, hedges, trees
       stop it below their height; a house stops it below its roof (6 m)
       except through a window (0.95-2.1 m) or a door (below 2.2 m). */
    function lobBlock(x, z, h) {
      var list = near(x, z),
        out = { solid: null, window: false, house: null };
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (isRect(f)) {
          if (f.type === 'building') {
            if (!f.collapsed && rectDist(x, z, f) <= 0 && h < 6) {
              const p = toLocal(f, x, z);
              if (!f.holes?.some(q => q.level >= 2 && dist(q.x, q.z, p.x, p.z) < q.level * 1.15))
                out.house = f;
            }
            continue;
          }
          if (!SOLID_RECT[f.type] || rectDist(x, z, f) > 0) continue;
          if (f.type === 'sill') {
            if (h < 0.95 || h > 2.1) out.solid = f;
            else out.window = true;
            continue;
          }
          if (h < (f.h || 1.2)) out.solid = f;
          continue;
        }
        if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
        var dx = x - f.x,
          dz = z - f.z;
        if (dx * dx + dz * dz < f.r * f.r && h < (f.h || 2)) out.solid = f;
      }
      return out;
    }
    // skip: a type left out of the question (armor.js: ground a tank could have but for a hedgerow).
    function free(x, z, margin, skip) {
      if (watercourse && watercourse.sea && z < watercourse.deepEdge + (margin || 0)) return false;
      if (x < 2 || z < 2 || x > size - 2 || z > size - 2) return false;
      var list = near(x, z);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (skip && f.type === skip) continue;
        if (isRect(f)) {
          // Inside the solid is never free; around it, the clearance margin.
          // (rectDist is 0 throughout the interior, so `< 0` let a zero
          // margin call the middle of a wall free.)
          if (SOLID_RECT[f.type] && (margin > 0 ? rectDist(x, z, f) < margin : insideRect(x, z, f)))
            return false;
          continue;
        }
        if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
        var dx = x - f.x,
          dz = z - f.z;
        if (dx * dx + dz * dz < (f.r + margin) * (f.r + margin)) return false;
      }
      return true;
    }

    /* Does a straight walk from A to B hit a solid wall, hedge or building?
       Analytic (no sampling): rectangles by slab clip, circles by distance. */
    function segmentBlocked(ax, az, bx, bz, pad) {
      if (watercourse && watercourse.sea && Math.min(az, bz) < watercourse.deepEdge + (pad || 0)) return true;
      var list = along(ax, az, bx, bz);
      for (var k = 0; k < list.length; k++) {
        var f = list[k];
        if (isRect(f)) {
          if (SOLID_RECT[f.type] && segRect(ax, az, bx, bz, f, pad) >= 0) return true;
          continue;
        }
        if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
        if (segmentHitsCircle(ax, az, bx, bz, f.x, f.z, f.r + pad).hit) return true;
      }
      return false;
    }

    /* The first thing a shell strikes flying from A (height ha) to B (hb): {t along the way, f the feature, x, z},
       or null. Tank hulls are left to their own armor (armor.js); past holds what it has already gone through. */
    function firstHit(ax, az, ha, bx, bz, hb, past) {
      var list = along(ax, az, bx, bz),
        best = null;
      for (var k = 0; k < list.length; k++) {
        var f = list[k],
          t0,
          t1;
        if (f.type === 'hull' || (past && past.indexOf(f) >= 0)) continue;
        if (isRect(f)) {
          if (!SOLID_RECT[f.type]) continue;
          t0 = segRect(ax, az, bx, bz, f, 0);
          if (t0 < 0) continue;
          t1 = 1 - Math.max(0, segRect(bx, bz, ax, az, f, 0));
        } else {
          if (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater') continue;
          var dx = bx - ax,
            dz = bz - az,
            A = dx * dx + dz * dz || 1e-9,
            r = f.r * (f.type === 'hedge' ? 0.82 : 0.9),
            B = (ax - f.x) * dx + (az - f.z) * dz,
            D = B * B - A * ((ax - f.x) * (ax - f.x) + (az - f.z) * (az - f.z) - r * r);
          if (D <= 0) continue;
          t0 = Math.max(0, (-B - Math.sqrt(D)) / A);
          t1 = Math.min(1, (-B + Math.sqrt(D)) / A);
          if (t0 > t1) continue;
        }
        // Over it at the near face, it may still drop onto its top.
        var h0 = ha + (hb - ha) * t0,
          h1 = ha + (hb - ha) * t1;
        if (h0 >= f.h) {
          if (h1 >= f.h) continue;
          t0 = (f.h - ha) / (hb - ha);
        }
        if (!best || t0 < best.t - 1e-9 || (t0 < best.t + 1e-9 && f._bi < best.f._bi))
          best = { t: t0, f: f, x: ax + (bx - ax) * t0, z: az + (bz - az) * t0 };
      }
      return best;
    }

    /* Grid A* on 1 m cells, used only when a wall blocks the straight walk.
       Cells are classified lazily; a path is string-pulled to few waypoints. */
    var NAV = Math.ceil(size),
      navBlocked = new Int8Array(NAV * NAV).fill(-1),
      navCount = features.length,
      navG = new Float32Array(NAV * NAV),
      navCame = new Int32Array(NAV * NAV),
      navOpen = new Int32Array(NAV * NAV),
      navClosed = new Int32Array(NAV * NAV),
      navRun = 0,
      hF = new Float32Array(300000),
      hI = new Int32Array(300000),
      /* Exposure for a weighted search (path cost): judged on a 2 m grid,
         once per cell per search, by the caller's exposed(x, z). */
      EXP_N = Math.ceil(size / 2),
      navExpRun = new Int32Array(EXP_N * EXP_N),
      navExpVal = new Int8Array(EXP_N * EXP_N);
    function exposedCell(cost, run, cx, cz) {
      var ex = cx >> 1,
        ez = cz >> 1;
      if (ex < 0 || ez < 0 || ex >= EXP_N || ez >= EXP_N) return 0;
      var k = ez * EXP_N + ex;
      if (navExpRun[k] !== run) {
        navExpRun[k] = run;
        navExpVal[k] = cost.exposed(ex * 2 + 1, ez * 2 + 1) ? 1 : 0;
      }
      return navExpVal[k];
    }
    function cellBlocked(cx, cz) {
      if (cx < 0 || cz < 0 || cx >= NAV || cz >= NAV) return true;
      var i = cz * NAV + cx,
        v = navBlocked[i];
      if (v < 0) {
        v = free(cx + 0.5, cz + 0.5, 0.9) ? 0 : 1;
        navBlocked[i] = v;
      }
      return v === 1;
    }
    function nearestOpen(cx, cz, r) {
      if (!cellBlocked(cx, cz)) return [cx, cz];
      for (var d = 1; d <= r; d++)
        for (var dz = -d; dz <= d; dz++)
          for (var dx = -d; dx <= d; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
            if (!cellBlocked(cx + dx, cz + dz)) return [cx + dx, cz + dz];
          }
      return null;
    }
    /* cost (optional): { exposed(x, z), weight }. A metre in the open
       (exposed) costs 1 + weight metres: the way round behind cover wins
       unless it is more than that much longer. The string-pull keeps the
       corners that keep him out of sight as well as those round walls. */
    function path(ax, az, bx, bz, maxExpand, cost) {
      if (features.length !== navCount) {
        navBlocked.fill(-1);
        navCount = features.length;
      }
      var s = nearestOpen(Math.floor(ax), Math.floor(az), 4),
        g = nearestOpen(Math.floor(bx), Math.floor(bz), 8);
      if (!s || !g) return null;
      var run = ++navRun,
        start = s[1] * NAV + s[0],
        goal = g[1] * NAV + g[0],
        size = 0,
        limit = maxExpand || 30000,
        found = false;
      function push(idx, f) {
        var i = size++;
        while (i > 0) {
          var p = (i - 1) >> 1;
          if (hF[p] <= f) break;
          hF[i] = hF[p];
          hI[i] = hI[p];
          i = p;
        }
        hF[i] = f;
        hI[i] = idx;
      }
      function pop() {
        var top = hI[0],
          lf = hF[--size],
          li = hI[size],
          i = 0;
        while (true) {
          var c = i * 2 + 1;
          if (c >= size) break;
          if (c + 1 < size && hF[c + 1] < hF[c]) c++;
          if (hF[c] >= lf) break;
          hF[i] = hF[c];
          hI[i] = hI[c];
          i = c;
        }
        hF[i] = lf;
        hI[i] = li;
        return top;
      }
      function h(idx) {
        var dx = Math.abs((idx % NAV) - g[0]),
          dz = Math.abs(((idx / NAV) | 0) - g[1]);
        return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
      }
      navG[start] = 0;
      navOpen[start] = run;
      navCame[start] = -1;
      push(start, h(start));
      var expanded = 0;
      while (size > 0 && expanded < limit) {
        var cur = pop();
        if (navClosed[cur] === run) continue;
        navClosed[cur] = run;
        expanded++;
        if (cur === goal) {
          found = true;
          break;
        }
        var cx = cur % NAV,
          cz = (cur / NAV) | 0;
        for (var dz = -1; dz <= 1; dz++)
          for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dz) continue;
            var nx = cx + dx,
              nz = cz + dz;
            if (cellBlocked(nx, nz)) continue;
            if (dx && dz && (cellBlocked(cx + dx, cz) || cellBlocked(cx, cz + dz))) continue;
            var ni = nz * NAV + nx;
            if (navClosed[ni] === run) continue;
            var stepCost = dx && dz ? 1.414 : 1;
            if (cost) stepCost *= 1 + cost.weight * exposedCell(cost, run, nx, nz);
            var ng = navG[cur] + stepCost;
            if (navOpen[ni] !== run || ng < navG[ni]) {
              navOpen[ni] = run;
              navG[ni] = ng;
              navCame[ni] = cur;
              push(ni, ng + h(ni));
            }
          }
      }
      if (!found) return null;
      var cells = [];
      for (var c2 = goal; c2 >= 0; c2 = navCame[c2])
        cells.push({ x: (c2 % NAV) + 0.5, z: ((c2 / NAV) | 0) + 0.5 });
      cells.reverse();
      cells[cells.length - 1] = {
        x: g[0] === Math.floor(bx) && g[1] === Math.floor(bz) ? bx : cells[cells.length - 1].x,
        z: g[0] === Math.floor(bx) && g[1] === Math.floor(bz) ? bz : cells[cells.length - 1].z
      };
      // String-pull: keep only the corners the straight walks need.
      var pts = [],
        anchor = 0,
        expSum = null;
      if (cost) {
        expSum = [0];
        for (var e = 0; e < cells.length; e++)
          expSum.push(expSum[e] + exposedCell(cost, run, Math.floor(cells[e].x), Math.floor(cells[e].z)));
      }
      // A straight cut that would show him more than the cells it replaces.
      function moreExposed(a, b) {
        var A = cells[a],
          B = cells[b],
          n = Math.max(1, Math.ceil(Math.sqrt((B.x - A.x) * (B.x - A.x) + (B.z - A.z) * (B.z - A.z)))),
          cnt = 0;
        for (var q = 0; q <= n; q++)
          cnt += exposedCell(
            cost,
            run,
            Math.floor(A.x + ((B.x - A.x) * q) / n),
            Math.floor(A.z + ((B.z - A.z) * q) / n)
          );
        return cnt / (n + 1) > (expSum[b + 1] - expSum[a]) / (b - a + 1) + 0.05;
      }
      for (var i = 1; i < cells.length; i++) {
        if (
          segmentBlocked(cells[anchor].x, cells[anchor].z, cells[i].x, cells[i].z, 0.6) ||
          (cost && moreExposed(anchor, i))
        ) {
          pts.push(cells[i - 1]);
          anchor = i - 1;
        }
      }
      pts.push(cells[cells.length - 1]);
      return pts;
    }

    /* Danger points: places an enemy could be hiding just out of sight — wall
       and hedgerow ends, building corners and doorways. A careful man stops
       short of one and looks round it before he walks past. */
    var dangerCache = null,
      dangerN = -1;
    function dangerPoints() {
      if (dangerN === features.length) return dangerCache;
      var out = [];
      features.forEach(function (f) {
        if (f.kind === 'nest') return; // a gun's sandbags
        if (f.type === 'cwall' || f.type === 'hedgerow') {
          [-1, 1].forEach(function (e) {
            var p = fromLocal(f, e * (f.hw + 1.8), 0);
            /* Along a bank, only its openings, and one place for each: with one at both ends of every piece a man
               went from looking round the one to looking round the other, and never through. */
            if (f.bank) {
              var end = fromLocal(f, e * (f.hw + 0.3), 0);
              if (near(end.x, end.z).some(o => o !== f && o.bank && rectDist(end.x, end.z, o) < 0.1)) return;
              if (out.some(o => o.bank && dist(o.x, o.z, p.x, p.z) < 5.5)) return;
              out.push({ id: out.length, x: p.x, z: p.z, bank: true });
              return;
            }
            out.push({ id: out.length, x: p.x, z: p.z });
          });
        } else if (f.type === 'building') {
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
          ].forEach(function (q) {
            var p = fromLocal(f, q[0] * (f.hw + 1.6), q[1] * (f.hd + 1.6));
            out.push({ id: out.length, x: p.x, z: p.z });
          });
          f.doors.forEach(function (d) {
            out.push({ id: out.length, x: d.ox, z: d.oz, door: true });
          });
        }
      });
      dangerCache = out;
      dangerN = features.length;
      return out;
    }

    /* Door routing: a body and a goal on different sides of a building wall
       go through the nearest door instead of grinding along the wall. */
    function route(x, z, tx, tz) {
      var bl = buildingList();
      for (var k = 0; k < bl.length; k++) {
        var f = bl[k];
        if (f.type !== 'building' || !f.doors.length) continue;
        var inA = rectDist(x, z, f) <= 0.2,
          inB = rectDist(tx, tz, f) <= 0.2;
        if (inA === inB) continue;
        var best = null,
          bd = 1e9;
        for (var d = 0; d < f.doors.length; d++) {
          var dr = f.doors[d];
          var near = inA ? dist(x, z, dr.ix, dr.iz) : dist(x, z, dr.ox, dr.oz);
          var far = inB ? dist(tx, tz, dr.ix, dr.iz) : dist(tx, tz, dr.ox, dr.oz);
          if (near + far < bd) {
            bd = near + far;
            best = dr;
          }
        }
        if (!best) continue;
        // The caller keeps the stage (approach, then pass through): re-deriving
        // it from distance flips at the boundary and walks the man back and forth.
        return {
          id: f._bi,
          out: inA, // leaving the building (true) or entering it
          first: inA ? { x: best.ix, z: best.iz } : { x: best.ox, z: best.oz },
          second: inA ? { x: best.ox, z: best.oz } : { x: best.ix, z: best.iz }
        };
      }
      return null;
    }

    function moveCost(x, z) {
      if (watercourse) {
        switch (watercourse.surface(x, z)) {
          case 'deep':
            return 0;
          case 'surf':
            return 0.66;
          case 'sand':
            return 0.89;
          case 'ford':
            return 0.49;
          case 'deck':
            return 1.1;
        }
      }
      var f = featureAt(x, z);
      if (!f) return onRoad(x, z) ? 1.1 : 1; // packed road beats ploughed field
      if (f.type === 'trench') return 0.78;
      if (f.type === 'foxhole') return 0.6;
      if (f.type === 'crater') return 0.85;
      return 1;
    }

    function protectedAt(x, z, stance, tx, tz, work) {
      var f = featureAt(x, z);
      var eyeHere = eye(x, z, stance);
      var threatEye = 1.55;
      if (f && f.type === 'trench') {
        var tf = insideTrench(tx, tz);
        return tf !== f && eyeHere < 0.45;
      }
      if (f && (f.type === 'foxhole' || f.type === 'crater')) {
        return eyeHere < 0.45;
      }
      var __lp = near(x, z);
      for (var k = 0; k < __lp.length; k++) {
        var c = __lp[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (isRect(c)) {
          if (!SOLID_RECT[c.type] || rectDist(x, z, c) > 2.2) continue;
        } else if (dist(x, z, c.x, c.z) > c.r + 4) continue;
        if (work) work.losTests++;
        if (!los(x, z, tx, tz, eyeHere, threatEye)) return true;
      }
      return false;
    }

    var coverGeometryCache = [],
      coverGeometryCount = -1;
    function coverGeometry(f) {
      if (coverGeometryCount !== features.length) {
        coverGeometryCache = [];
        coverGeometryCount = features.length;
      }
      var solid = f._bi == null, // a hull moves: worked out each time
        cached = solid ? null : coverGeometryCache[f._bi];
      if (cached) return cached;
      if (!isRect(f) || !SOLID_RECT[f.type]) return null;
      var step = f.type === 'hedgerow' ? 3.2 : 2.6,
        first = -f.hw + 1.2,
        last = f.hw - 1.2 + 1e-6,
        offs = f.hd + 1,
        local = [],
        negative = [],
        positive = [];
      for (var index = 0, lx = first; lx <= last; index++, lx = first + index * step) {
        local.push(lx);
        negative.push(fromLocal(f, lx, -offs));
        positive.push(fromLocal(f, lx, offs));
      }
      /* A house wall piece: which side is the room, and which house. Its
         cover is taken from inside (INDOORS). */
      var inner = 0,
        house = null;
      if (f.type === 'bwall' || f.type === 'sill') {
        var mn = fromLocal(f, 0, -offs),
          mp = fromLocal(f, 0, offs),
          bn = buildingAt(mn.x, mn.z),
          bp = buildingAt(mp.x, mp.z);
        if (bn && !bp) {
          inner = -1;
          house = bn;
        } else if (bp && !bn) {
          inner = 1;
          house = bp;
        }
      }
      cached = {
        first: first,
        step: step,
        local: local,
        negative: negative,
        positive: positive,
        inner: inner,
        house: house,
        bonus: f.type === 'sill' ? 0.3 : f.type === 'cwall' ? 0.28 : f.type === 'bwall' ? 0.24 : 0.12
      };
      if (!solid) coverGeometryCache[f._bi] = cached;
      return cached;
    }

    /* opts.near: rank by how quickly he can get there (distance dominates)
       instead of by firing position quality. Used to get out of the open. */
    var TRENCH_STEP = 2.5; // m between trench cover places (trenchSpots)
    function coverInfo(body, tx, tz, radius, dx, dz, opts) {
      var nearMode = !!(opts && opts.near);
      var spots = [];
      var work = { losTests: 0, claimTests: 0 };
      // Bound enumeration and expensive validation separately. These are work
      // counts, not elapsed time, so replay remains deterministic.
      var candidates = 0,
        checks = 0,
        featuresVisited = 0,
        truncated = false;
      var candidateBudget = 512,
        checkBudget = 64,
        featureBudget = 256;
      var stance = body.stance || 'stand';
      var fHere = featureAt(body.x, body.z);
      var hole = !!(
        fHere &&
        (fHere.type === 'trench' || fHere.type === 'foxhole' || fHere.type === 'crater')
      );
      var sheltered,
        hide = null,
        fire = null;
      if (hole) {
        sheltered =
          protectedAt(body.x, body.z, stance, tx, tz, work) ||
          (fHere.type === 'crater' && stance === 'prone');
      } else {
        /* Behind a wall, cover is judged at the posture he hides in, not the
           one he happens to be in: a man who stands up to fire over a wall is
           still behind it. (Judging at the current posture made him flip
           between standing and prone every think.) hide: the highest posture
           that is protected; fire: the lowest posture above it that can see
           over, or null if he cannot shoot from here (a tall wall, a hedge). */
        if (protectedAt(body.x, body.z, 'crouch', tx, tz, work)) hide = 'crouch';
        else if (protectedAt(body.x, body.z, 'prone', tx, tz, work)) hide = 'prone';
        sheltered = !!hide;
        if (hide === 'prone') fire = 'crouch';
        else if (hide === 'crouch' && !protectedAt(body.x, body.z, 'stand', tx, tz, work)) fire = 'stand';
      }

      /* The way into a house from outside is a door: the run to a room
         spot is to the nearest door, through it, and across the room. */
      function viaDoor(B, x, z) {
        if (rectDist(body.x, body.z, B) <= 0.2) return dist(body.x, body.z, x, z);
        var best = Infinity;
        for (var q = 0; q < B.doors.length; q++) {
          var d = B.doors[q],
            r = dist(body.x, body.z, d.ox, d.oz) + dist(d.ox, d.oz, d.ix, d.iz) + dist(d.ix, d.iz, x, z);
          if (r < best) best = r;
        }
        return best;
      }
      function addSpot(x, z, st, type, bonus, house, post) {
        if (candidates >= candidateBudget) {
          truncated = true;
          return;
        }
        candidates++;
        var straight = dist(body.x, body.z, x, z);
        if (straight > radius) return;
        if (!free(x, z, 0.8)) return;
        var dd = house ? viaDoor(house, x, z) : straight;
        if (dd > radius || straight < 1.2) return;
        var forward = ((x - body.x) * dx + (z - body.z) * dz) / (straight || 1);
        /* opts.back: how much a man pressing forward resists cover behind
           him. Cover more than 10 m back costs that much extra (0.5 is about
           17 m of extra running), so he goes to ground ahead or to the side
           rather than giving up the ground he just took. */
        var backPen = opts && opts.back ? opts.back * Math.min(0, forward) * Math.min(1, dd / 10) : 0;
        var score = nearMode
          ? 1 - dd * 0.03 + forward * 0.08 + (bonus || 0) * 0.5 + backPen
          : 1.15 - (dd / radius) * 0.42 + forward * 0.25 + (bonus || 0) + (dd < 8 ? 0.12 : 0);
        var sp0 = { x: x, z: z, stance: st, type: type, score: score, bld: house ? house._bi : undefined };
        if (post) sp0.post = true;
        spots.push(sp0);
      }

      var __lc = region(body.x, body.z, radius + 6);
      for (var k = 0; k < __lc.length; k++) {
        if (featuresVisited >= featureBudget || candidates >= candidateBudget) {
          truncated = true;
          break;
        }
        featuresVisited++;
        var f = __lc[k];
        if (isRect(f)) {
          if (!SOLID_RECT[f.type] || rectDist(body.x, body.z, f) > radius + 2) continue;
          // Behind a tank that faces the threat (or shows it its tail): across its end, not beside it.
          if (f.end) {
            var te = toLocal(f, tx, tz);
            if (Math.abs(te.x) * f.hd > Math.abs(te.z) * f.hw) f = f.end;
          }
          var tl = toLocal(f, tx, tz),
            geometry = coverGeometry(f),
            /* windowPosts off: a house wall is cover from the room side
               only, and at a window he hides below the sill lying down. */
            house = INDOORS && geometry.inner ? geometry.house : null,
            away = tl.z > 0 ? -1 : 1,
            side = house ? geometry.inner : away,
            spotStance = house && f.type === 'sill' ? 'prone' : 'crouch';
          if (house && WINDOW_POSTS) {
            /* A window is fought from inside, at its post: offered only
               when the room is the side away from the threat, the sill
               between them. Nobody crouches outside under a window. A post
               from which he sees the threat standing is the better place: a
               firing position with a wall round it. */
            if (f.type === 'sill') {
              if (away !== geometry.inner) continue;
              var pp = fromLocal(f, 0, geometry.inner * (f.hd + POST_IN));
              if (dist(body.x, body.z, pp.x, pp.z) > radius) continue;
              var sees = los(pp.x, pp.z, tx, tz, 1.65, 1.55);
              if (work) work.losTests++;
              addSpot(pp.x, pp.z, 'crouch', f.type, geometry.bonus + (sees ? 0.45 : 0), house, true);
              continue;
            }
            /* A solid house wall is cover outside, on the side away from
               the threat. Inside, the places to be are the window posts
               (postsOnly): a man sent to the inside of a blank wall ran into
               the house and stood there, unable to see or fire. */
            side = away;
            if (side !== geometry.inner) house = null;
            else if (POSTS_ONLY) continue;
            spotStance = 'crouch';
          }
          var localBody = toLocal(f, body.x, body.z),
            startIndex = Math.max(0, Math.ceil((localBody.x - radius - geometry.first) / geometry.step)),
            end = Math.min(f.hw - 1.2 + 1e-6, localBody.x + radius),
            points = side < 0 ? geometry.negative : geometry.positive;
          // Reuse static wall samples; live radius, claims, threat LOS and
          // execution clearance are still evaluated for every query.
          for (var gi = startIndex; gi < geometry.local.length && geometry.local[gi] <= end; gi++) {
            if (candidates >= candidateBudget) {
              truncated = true;
              break;
            }
            var sp = points[gi];
            addSpot(sp.x, sp.z, spotStance, f.type, geometry.bonus, house);
          }
          continue;
        }
        if (f.type === 'trench' && opts && opts.trenchSpots && f === fHere) {
          /* trenchSpots: a place every TRENCH_STEP m along the trench, near him only. Four
             fixed places on a long trench were 25 m apart: a squad that dropped into it under
             fire ran 25 m along it, then back again on its way out. */
          var tlen = Math.hypot(f.x2 - f.x, f.z2 - f.z) || 1,
            tat = ((body.x - f.x) * (f.x2 - f.x) + (body.z - f.z) * (f.z2 - f.z)) / tlen,
            ta = Math.max(0, Math.ceil((tat - radius) / TRENCH_STEP)),
            tb = Math.min(Math.floor(tlen / TRENCH_STEP), Math.floor((tat + radius) / TRENCH_STEP));
          for (var tk = ta; tk <= tb; tk++) {
            var tf = (tk * TRENCH_STEP) / tlen;
            addSpot(f.x + (f.x2 - f.x) * tf, f.z + (f.z2 - f.z) * tf, 'crouch', 'trench', 0.35);
          }
        } else if (f.type === 'trench') {
          for (var t = 0.15; t <= 0.86; t += 0.23) {
            addSpot(f.x + (f.x2 - f.x) * t, f.z + (f.z2 - f.z) * t, 'crouch', 'trench', 0.35);
          }
        } else if (f.type === 'foxhole' || f.type === 'crater') {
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
      /* Claims and sight: a spot someone else holds, or one the enemy can
         see, is not offered. Both are checked after sorting, best first,
         until five are found: a village has hundreds of wall spots and the
         line-of-sight test is the expensive part. */
      var open = [];
      for (var q = 0; q < spots.length && open.length < 5; q++) {
        if (checks >= checkBudget) {
          truncated = true;
          break;
        }
        checks++;
        var sq = spots[q];
        work.claimTests++;
        if (occupied(sq.x, sq.z, body.id)) continue;
        work.losTests++;
        if (los(sq.x, sq.z, tx, tz, eye(sq.x, sq.z, sq.stance), 1.55)) continue;
        /* opts.fire: a firing position, not only shelter. Hidden at the
           spot's posture, and able to see the threat point when he rises
           one posture (crouch spots: standing; prone spots: crouched). A
           hedge too tall to shoot over is shelter but not a position. */
        if (opts && opts.fire) {
          var up = sq.stance === 'prone' ? 'crouch' : 'stand';
          work.losTests++;
          if (!los(sq.x, sq.z, tx, tz, eye(sq.x, sq.z, up), 1.55)) continue;
          sq.fire = up;
        }
        open.push(sq);
      }
      return {
        sheltered: sheltered,
        hide: hide,
        fire: fire,
        spots: open,
        work: {
          candidates: candidates,
          checks: checks,
          features: featuresVisited,
          los: work.losTests,
          claims: work.claimTests,
          truncated: truncated
        },
        feature: fHere ? fHere.type : null
      };
    }

    /* Beside the window: for a man at a window or door post under fire,
       the wall right next to the opening, inside, with his back to it. Of
       the two sides, one the threat cannot see him at, standing or
       crouched; the side the threat is on first (fire through the opening
       slants away from it). Null if neither side is clear (a window at a
       corner) or he is not at a post. */
    function windowCover(x, z, tx, tz) {
      var p = postAt(x, z);
      if (!p) return null;
      var B = buildingAt(x, z),
        lateral = (tx - p.fx) * p.tx + (tz - p.fz) * p.tz,
        first = lateral >= 0 ? 1 : -1;
      for (var k = 0; k < 2; k++) {
        var sgn = k ? -first : first,
          along = sgn * (p.hw + 0.75),
          cx = p.fx + p.tx * along - p.nx * POST_IN,
          cz = p.fz + p.tz * along - p.nz * POST_IN;
        if (!free(cx, cz, 0.65) || buildingAt(cx, cz) !== B) continue;
        if (
          los(cx, cz, tx, tz, eye(cx, cz, 'stand'), 1.55) ||
          los(cx, cz, tx, tz, eye(cx, cz, 'crouch'), 1.55)
        )
          continue;
        // He faces into the room, turned a little toward the window.
        return {
          x: cx,
          z: cz,
          lookX: cx - p.nx * 3 - p.tx * sgn * 1.6,
          lookZ: cz - p.nz * 3 - p.tz * sgn * 1.6
        };
      }
      return null;
    }

    function grenadeValue(x, z) {
      var f = featureAt(x, z);
      if (f) {
        if (f.type === 'trench' || f.type === 'foxhole') return 1;
        if (f.type === 'crater') return 0.85;
        return 0.7;
      }
      if (buildingAt(x, z)) return 0.95;
      var __l640 = region(x, z, 6);
      for (var k = 0; k < __l640.length; k++) {
        var c = __l640[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (isRect(c)) {
          if (SOLID_RECT[c.type] && rectDist(x, z, c) < 3) return 0.65;
          continue;
        }
        if (dist(x, z, c.x, c.z) < c.r + 3) return 0.6;
      }
      return 0.5;
    }

    function blastProtection(x, z, fromX, fromZ) {
      var f = featureAt(x, z);
      if (f) {
        if (f.type === 'foxhole') return 0.2;
        if (f.type === 'trench') return 0.35;
        if (f.type === 'crater') return 0.6;
      }
      var best = 1;
      var __lb = region(x, z, 6);
      for (var k = 0; k < __lb.length; k++) {
        var c = __lb[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (isRect(c)) {
          /* A wall between the burst and the man takes most of the blast. */
          if (!SOLID_RECT[c.type] || rectDist(x, z, c) > 4) continue;
          // A house wall (3.5 m brick) stops nearly all of it: a grenade
          // thrown into a room spares the men stacked outside.
          if (segRect(fromX, fromZ, x, z, c, 0) >= 0)
            best = Math.min(best, c.h >= 3 ? 0.12 : c.h >= 2 ? 0.25 : c.h >= 1.2 ? 0.4 : 0.6);
          continue;
        }
        if (dist(x, z, c.x, c.z) > c.r + 3) continue;
        var d = norm(x - fromX, z - fromZ);
        var hx = x + d.x * (c.r + 1.2),
          hz = z + d.z * (c.r + 1.2);
        if (dist(hx, hz, c.x, c.z) < c.r + 0.5) best = Math.min(best, c.type === 'wall' ? 0.65 : 0.5);
      }
      return best;
    }

    /* Is a man at (x, z) behind something, seen from (fromX, fromZ): in a
       hole, or a solid wall (a house's too) within 4 m of him that the line
       from there to him crosses, or a round wall, hedge or tree within 4 m
       of him that the line passes through. (blastProtection reads round
       features from the far side of the burst; this is the thrower's eye.) */
    function shieldedFrom(x, z, fromX, fromZ) {
      var f = featureAt(x, z);
      if (f && (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater')) return true;
      var ux = x - fromX,
        uz = z - fromZ,
        l2 = ux * ux + uz * uz || 1,
        near = region(x, z, 6);
      for (var k = 0; k < near.length; k++) {
        var c = near[k];
        if (c.type === 'trench' || c.type === 'foxhole' || c.type === 'crater') continue;
        if (isRect(c)) {
          if (SOLID_RECT[c.type] && rectDist(x, z, c) <= 4 && segRect(fromX, fromZ, x, z, c, 0) >= 0)
            return true;
          continue;
        }
        if (dist(x, z, c.x, c.z) > c.r + 4 || dist(fromX, fromZ, c.x, c.z) < c.r) continue;
        var u = Math.max(0, Math.min(1, ((c.x - fromX) * ux + (c.z - fromZ) * uz) / l2));
        if (dist(fromX + ux * u, fromZ + uz * u, c.x, c.z) < c.r) return true;
      }
      return false;
    }

    var paint = Art.painter();
    function draw(ctx, xy, scale, ratio) {
      paint(ctx, xy, scale, features, size, ratio, roads, opts.scenery);
    }
    // Camera drawing: only the tiles in view, at the view's resolution.
    var tileSet = null;
    // State belongs to this terrain instance. Never consume battle randomness.
    /* scars: the live ones, drawn each frame until the art bakes them into its cells (settle takes them out).
       A new scar that matches a live one (same picture, within 0.75 m) merges into it (the later time, the larger
       size, broken if either was), and past MAX_SCARS the oldest go first, small cracks before broken ground, so
       the list cannot grow or be walked without bound. */
    const MAX_SCARS = 120;
    const damage = {
      revision: 0,
      scars: [],
      bursts: [],
      merged: 0,
      dropped: 0,
      settled: 0
    };
    // Not an enumerable field: the damage state compares and serialises as data.
    Object.defineProperty(damage, 'settle', {
      value: function (done) {
        const out = new Set(done);
        let w = 0;
        for (let i = 0; i < damage.scars.length; i++)
          if (!out.has(damage.scars[i])) damage.scars[w++] = damage.scars[i];
        damage.settled += damage.scars.length - w;
        damage.scars.length = w;
      }
    });
    function addScar(scar) {
      const list = damage.scars;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        if (o.art === scar.art && Math.abs(o.x - scar.x) < 0.75 && Math.abs(o.z - scar.z) < 0.75) {
          o.time = Math.max(o.time, scar.time);
          o.broken = o.broken || scar.broken;
          o.size = Math.max(o.size, scar.size);
          damage.merged++;
          return;
        }
      }
      list.push(scar);
      if (list.length > MAX_SCARS) {
        let at = list.findIndex(o => !o.broken);
        if (at < 0) at = 0;
        list.splice(at, 1);
        damage.dropped++;
      }
    }
    const sections = new Set(['bwall', 'sill', 'cwall', 'hedgerow', 'wall', 'hedge']);
    /* mode (armor.js's shells; none: a grenade's burst): 'shell', high explosive that breaks what it strikes in one
       round and wears what stands beside it; 'ap', solid shot, which wears only the place it struck and leaves
       roofs, doors and rooms alone unless the wall itself gives; 'ram', a tank with prongs through a hedgerow:
       RAM_HALF m of it to each side, at once. A hedgerow on a bank (f.bank) stands four times what another does. */
    const RAM_HALF = 2.9;
    function impact(x, z, time, mode, core = 0) {
      if (!opts.destruction || !Number.isFinite(x + z + time)) return;
      // Only air and mortar impacts supply a core. Outside it use ordinary shell wear.
      const reach = Math.max(3.2, core);
      const candidates = region(x, z, 12).slice();
      const owners = new Set(),
        gone = []; // what this impact broke, as it stood
      let changed = false;
      function dirty(f) {
        if (tileSet) tileSet.invalidate(f);
      }
      for (const f of candidates) {
        if (f.type === 'building' && mode !== 'ap' && rectDist(x, z, f) < Math.max(3.6, core)) owners.add(f);
        if (!sections.has(f.type)) continue;
        const d = isRect(f) ? rectDist(x, z, f) : Math.max(0, dist(f.x, f.z, x, z) - f.r);
        if (mode === 'ram' && f.type !== 'hedgerow') continue;
        if (d > (mode === 'ap' ? 0.3 : mode === 'ram' ? RAM_HALF : reach)) continue;
        const crushed = d < core;
        const kind = f.type;
        const wood = kind === 'hedge' || kind === 'hedgerow' || f.bench || f.skin === 26;
        const fragile = f.bench || kind === 'sill';
        const step = mode === 'ram' ? 99 : mode === 'shell' ? (d < 1.6 ? 4 : 2) : d < 1.6 ? 2 : 1;

        let at = f;
        let local = 0;
        if (isRect(f)) {
          local = clamp(toLocal(f, x, z).x, -f.hw, f.hw);
          at = fromLocal(f, local, 0);
        }
        // Strikes at opposite ends of a long wall must not combine.
        const cracks = f.cracks || (f.cracks = []);
        let crack = cracks.find(p => dist(at.x, at.z, p.x, p.z) < 2.6);
        if (!crack) {
          crack = { x: at.x, z: at.z, wear: 0 };
          cracks.push(crack);
        }
        crack.wear += step;
        const broken = crushed || crack.wear >= (fragile ? 2 : f.bank ? 16 : 4);
        const art = kind === 'sill' ? 4 : kind === 'hedge' ? 8 : wood ? 7 : f.parked ? 6 : 3;
        const scar = {
          x: at.x,
          z: at.z,
          a: f.a || 0,
          art,
          time,
          broken,
          size: broken ? Math.min(4.4, 2 * (f.hw || f.r) + 0.6) : 1.1
        };
        addScar(scar);
        if (!broken) continue;
        gone.push({ type: kind, x: at.x, z: at.z, a: f.a || 0, r: f.r, h: f.h, skin: f.skin });
        dirty(f);
        changed = true;
        const house =
          kind === 'bwall' || kind === 'sill'
            ? buildingAt(f.x, f.z) ||
              buildingAt(fromLocal(f, 0, 0.3).x, fromLocal(f, 0, 0.3).z) ||
              buildingAt(fromLocal(f, 0, -0.3).x, fromLocal(f, 0, -0.3).z)
            : null;
        // Preserve both ends of long walls. Keep the old index inert so
        // existing feature indices and the renderer's seed order stay stable.
        let lo = -f.hw,
          hi = f.hw;
        if (isRect(f) && f.hw > 2.5 && !f.skin && !f.parked) {
          const hit = toLocal(f, x, z);
          const mid = crushed || mode === 'ram' ? hit.x : local;
          // Intersect the core circle with the nearest face, including oblique and end hits.
          const across = Math.max(0, Math.abs(hit.z) - f.hd);
          const half = crushed ? Math.sqrt(core * core - across * across) : mode === 'ram' ? RAM_HALF : 2.1;
          lo = Math.max(-f.hw, mid - half);
          hi = Math.min(f.hw, mid + half);
          if (lo + f.hw < 0.65) lo = -f.hw;
          if (f.hw - hi < 0.65) hi = f.hw;
          for (const [start, end] of [
            [-f.hw, lo],
            [hi, f.hw]
          ]) {
            if (end <= start) continue;
            const center = fromLocal(f, (start + end) / 2, 0);
            features.push({
              ...f,
              ...center,
              hw: (end - start) / 2,
              cracks: cracks.filter(p => {
                const u = toLocal(f, p.x, p.z).x;
                return p !== crack && u >= start && u <= end;
              })
            });
          }
        }
        if (house) {
          owners.add(house);
          house.breached = true;
          const center = fromLocal(f, (lo + hi) / 2, 0);
          const inward = toLocal(f, house.x, house.z).z > 0 ? 1 : -1;
          const origin = fromLocal(f, (lo + hi) / 2, inward * 2.4);
          const outside = fromLocal(f, (lo + hi) / 2, -inward * 2.4);
          house.posts = house.posts.filter(p => kind !== 'sill' || dist(p.fx, p.fz, f.x, f.z) > 0.8);
          if (hi - lo >= 1.9)
            house.doors.push({
              ...center,
              ix: origin.x,
              iz: origin.z,
              ox: outside.x,
              oz: outside.z,
              breach: true,
              // The opening itself, for sight (world.js throughBreach): half its width along the wall, and the wall's angle.
              hw: (hi - lo) / 2,
              wa: f.a || 0
            });
        }
        f.type = 'breach';
        f.hw = f.hw ?? f.r;
        f.hd = f.hd ?? f.r;
        f.h = 0;
      }
      for (const b of owners) {
        for (const door of b.doors)
          if (!door.breach && !door.broken && dist(door.x, door.z, x, z) < Math.max(3.6, core)) {
            door.broken = true;
            addScar({ x: door.x, z: door.z, a: b.a, art: 5, size: 2.3, time, broken: true });
          }
        if (b.collapsed) continue;
        if (mode !== 'ap') {
          const pos = toLocal(b, x, z);
          if (!b.holes) b.holes = [];
          const hx = clamp(pos.x, -b.hw, b.hw),
            hz = clamp(pos.z, -b.hd, b.hd);
          let hole = b.holes.find(p => dist(hx, hz, p.x, p.z) < 2.8);
          if (!hole) {
            hole = { x: hx, z: hz, level: 0 };
            b.holes.push(hole);
          }
          hole.level = Math.min(4, hole.level + (mode === 'shell' ? 2 : 1));
        }
        b.damageVersion = (b.damageVersion || 0) + 1;
        if (b.damageVersion >= (b.ruin ? 3 : Math.max(5, Math.ceil((b.hw * b.hd) / 10)))) {
          b.collapsed = true;
          addScar({
            x: b.x,
            z: b.z,
            a: b.a,
            art: 6,
            size: Math.min(b.hw, b.hd),
            time,
            broken: true
          });
        }
        if (b.breached || b.collapsed) {
          for (const wall of region(b.x, b.z, Math.hypot(b.hw, b.hd) + 1)) {
            if ((wall.type === 'bwall' || wall.type === 'sill') && rectDist(wall.x, wall.z, b) < 0.1)
              wall.openRoom = true;
          }
          dirty(b);
          changed = true;
        }
      }
      if (changed) {
        bucketCount = -1;
        dangerN = -1;
        coverGeometryCount = -1;
        navBlocked.fill(-1);
        damage.revision++;
      }
      if (owners.size || changed) {
        damage.bursts.push({ x, z, time });
        if (damage.bursts.length > 32) damage.bursts.shift();
      }
      return gone;
    }

    // layer: 'ground' or 'over' (see the art's paintRegion); both if omitted.
    function drawView(ctx, view, layer) {
      if (!tileSet) tileSet = Art.tiles(features, size, roads, opts.scenery);
      tileSet.draw(ctx, view, layer);
    }

    // Spec 027. Index only simulation features and authored land, once per
    // revision. Drawn grain, decals and detail sprites are never map inputs.
    function observationProfiles(land) {
      const cells = new Map();
      let version, damageVersion, count, missing;
      function add(x0, z0, x1, z1, profile, contains) {
        if (![x0, z0, x1, z1].every(Number.isFinite)) {
          missing++;
          return;
        }
        const item = { profile, contains };
        for (let iz = cellOf(z0); iz <= cellOf(z1); iz++)
          for (let ix = cellOf(x0); ix <= cellOf(x1); ix++) {
            const key = iz * GRID + ix;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(item);
          }
      }
      function rectangle(f, profile) {
        if (![f.x, f.z, f.hw, f.hd, f.a].every(Number.isFinite) || f.hw <= 0 || f.hd <= 0) {
          missing++;
          return;
        }
        const r = Math.hypot(f.hw, f.hd);
        add(f.x - r, f.z - r, f.x + r, f.z + r, profile, (x, z) => rectDist(x, z, f) === 0);
      }
      // The authoring map starts in the north-west. Convert its vertices
      // once at index construction. Never reflect compiled World positions.
      function vertices(points, native, minimum) {
        if (
          !Array.isArray(points) ||
          points.length < minimum ||
          !points.every(v => Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]))
        )
          return null;
        return native ? points.map(([x, y]) => [x, size - y]) : points;
      }
      function strip(line, kind) {
        const points = vertices(line?.points, true, 2);
        const r = line?.width / 2;
        if (!points || !Number.isFinite(line.width) || !(r > 0)) {
          missing++;
          return;
        }
        for (let i = 1; i < points.length; i++) {
          const [x, z] = points[i - 1],
            [x2, z2] = points[i];
          const segment = { x, z, x2, z2 };
          add(
            Math.min(x, x2) - r,
            Math.min(z, z2) - r,
            Math.max(x, x2) + r,
            Math.max(z, z2) + r,
            kind,
            (px, pz) => distToSegment(px, pz, segment) <= r
          );
        }
      }
      function parcel(p, native) {
        const points = vertices(p?.points, native, 3);
        if (!points || !['wood', 'wheat', 'pasture', 'meadow', 'soil'].includes(p.kind)) {
          missing++;
          return;
        }
        let x0 = Infinity,
          z0 = Infinity,
          x1 = -Infinity,
          z1 = -Infinity;
        for (const [x, z] of points) {
          x0 = Math.min(x0, x);
          z0 = Math.min(z0, z);
          x1 = Math.max(x1, x);
          z1 = Math.max(z1, z);
        }
        const kind = p.kind === 'wood' ? 'woods' : p.kind === 'wheat' ? 'wheat' : 'open';
        add(x0, z0, x1, z1, kind, (x, z) => {
          let inside = false;
          for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const [ax, az] = points[i],
              [bx, bz] = points[j];
            if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside;
          }
          return inside;
        });
      }
      function rebuild() {
        cells.clear();
        missing = 0;
        version = land.revision;
        damageVersion = damage.revision;
        count = features.length;
        function records(items) {
          if (items == null) return [];
          if (Array.isArray(items)) return items;
          missing++;
          return [];
        }
        const native = land.format === 'braid-landscape';
        const valid = !native || (land.size === size && land.coordinates === 'north-west-positive-down');
        if (!valid) missing++;
        else for (const p of records(land.parcels)) parcel(p, native);
        if (native && valid) {
          for (const edge of records(land.hedges)) {
            if (edge?.kind === 'hedge') strip(edge, 'hedge');
            else if (edge?.kind !== 'stone' && edge?.kind !== 'fence') missing++;
          }
          // A road or lane through vegetation takes precedence over a
          // generated parcel edge. Physical World features still win.
          for (const rd of records(land.roads)) strip(rd, 'open');
          for (const lane of records(land.lanes)) strip(lane, 'open');
        }
        for (const f of records(land.fields)) {
          if (
            f?.type !== 'field' ||
            !['wheat', 'green', 'plough'].includes(f.crop) ||
            ![f.w, f.h, f.angle].every(Number.isFinite)
          ) {
            missing++;
            continue;
          }
          rectangle(
            { x: f.x, z: f.z, hw: f.w / 2, hd: f.h / 2, a: (f.angle * Math.PI) / 180 },
            f.crop === 'wheat' ? 'wheat' : 'open'
          );
        }
        for (const f of features) {
          if (f.off || f.skin != null || f.works || f.parked || f.bench || f.regional != null) continue;
          if (f.type === 'hedgerow') rectangle(f, 'hedge');
          if (f.type !== 'hedge' || !(f.h >= 4)) continue;
          const r = f.canopy ?? f.r;
          if (!(Number.isFinite(r) && r > 0)) {
            missing++;
            continue;
          }
          add(
            f.x - r,
            f.z - r,
            f.x + r,
            f.z + r,
            'woods',
            (x, z) => (x - f.x) ** 2 + (z - f.z) ** 2 <= r * r
          );
        }
      }
      function refresh() {
        if (version !== land.revision || damageVersion !== damage.revision || count !== features.length)
          rebuild();
      }
      function at(x, z) {
        if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0 || x > size || z > size) return null;
        refresh();
        const list = cells.get(cellOf(z) * GRID + cellOf(x));
        if (!list) return 'open';
        for (let i = list.length - 1; i >= 0; i--) {
          const item = list[i];
          if (!item.contains(x, z)) continue;
          if (item.profile === 'hedge') return 'hedge';
          if (onRoad(x, z) || buildingAt(x, z)) return 'open';
          return item.profile;
        }
        return 'open';
      }
      return Object.freeze({
        at,
        get missing() {
          refresh();
          return missing;
        }
      });
    }

    return {
      damage: opts.destruction ? damage : null,
      ...(opts.observationLand ? { observationProfiles: observationProfiles(opts.observationLand) } : {}),
      // Checks only: the camera tiles' cache and invalidation counters (null before the first draw).
      tileStats: function () {
        return tileSet && tileSet.stats ? tileSet.stats() : null;
      },
      impact: impact,
      lobBlock: lobBlock,
      buildingAtPoint: function (x, z) {
        return buildingAt(x, z);
      },
      drawView: drawView,
      watercourse: watercourse,
      scenery: opts.scenery || null,
      size: size,
      roads: roads,
      onRoad: onRoad,
      features: features,
      solids: solids,
      resettle: resettle,
      firstHit: firstHit,
      featureAt: featureAt,
      region: region,
      buildingAt: buildingAt,
      postAt: postAt,
      windowCover: windowCover,
      route: route,
      dangerPoints: dangerPoints,
      path: path,
      segmentBlocked: segmentBlocked,
      eye: eye,
      los: los,
      maskAt: maskAt,
      free: free,
      moveCost: moveCost,
      protectedAt: protectedAt,
      coverInfo: coverInfo,
      grenadeValue: grenadeValue,
      blastProtection: blastProtection,
      shieldedFrom: shieldedFrom,
      draw: draw
    };
  }

  return { create: create, building: building };
});
