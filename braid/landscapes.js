// Seeded Lab maps. No simulation state or URL reads.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./terrain.js'), require('./watercourse.js'));
  else root.BraidLandscapes = factory(root.BraidTerrain, root.BraidWatercourse);
})(globalThis, function (Terrain, watercourse) {
  'use strict';
  // Shared by the existing urban generator and the landscape authoring bundle.
  // No terrain, renderer or simulation dependencies. The caller owns the random stream.
  function urbanGeometry() {
    const delta = (p, q) => [p[0] - q[0], p[1] - q[1]];
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
    const along = (p, u, t) => [p[0] + u[0] * t, p[1] + u[1] * t];
    const normal = u => [-u[1], u[0]];
    const length = p => Math.hypot(...p);
    const unit = a => [Math.cos(a), Math.sin(a)];
    const center = poly => poly.reduce((p, q) => along(p, q, 1 / poly.length), [0, 0]);
    const area = poly =>
      Math.abs(poly.reduce((sum, p, k) => sum + dot(normal(p), poly[(k + 1) % poly.length]), 0)) / 2;
    function cut(poly, p, u) {
      const halves = [[], []],
        ends = [],
        n = normal(u);
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length];
        const d = dot(delta(a, p), n),
          e = dot(delta(b, p), n);
        halves[d < 0 ? 0 : 1].push(a);
        if (d < 0 !== e < 0) {
          const q = along(a, delta(b, a), d / (d - e));
          halves.forEach(h => h.push(q));
          ends.push(q);
        }
      }
      return {
        halves: halves.map(h => h.filter((q, i) => length(delta(q, h[(i + 1) % h.length])) > 1e-6)),
        ends
      };
    }
    function plan(parcels, target, road, random, int, village, metro, axes, hub, localInset = 7) {
      const blocks = [];
      while (parcels.length < target) {
        parcels.sort((p, q) => area(q) - area(p));
        const poly = parcels.shift(),
          mid = center(poly);
        let span = 0,
          bearing = 0;
        for (const a of poly)
          for (const b of poly) {
            const d = delta(a, b);
            if (length(d) > span) {
              span = length(d);
              bearing = Math.atan2(d[1], d[0]);
            }
          }
        let best;
        for (let i = 0; i < 12; i++) {
          const u = unit(bearing + Math.PI / 2 + (random() - 0.5) * 1.35);
          const offset = (random() - 0.5) * span * 0.19;
          const choice = cut(poly, i === 11 && !best ? mid : along(mid, normal(u), offset), u);
          if (choice.ends.length !== 2) continue;
          const score = Math.min(...choice.halves.map(area)) / length(delta(...choice.ends));
          if (!best || score > best.score) best = { ...choice, score };
        }
        road(...best.ends, int(5, 8));
        parcels.push(...best.halves);
      }

      // Inward edge coordinates let us fit rectangular houses into oblique
      // lots without warping sprites, moving doors or blocking the street.
      const edges = poly =>
        poly
          .map((p, k) => {
            const d = delta(poly[(k + 1) % poly.length], p),
              len = length(d);
            const u = [d[0] / len, d[1] / len],
              n = normal(u);
            const avenue = axes.find(
              ax => Math.abs(dot(ax.u, n)) < 1e-7 && Math.abs(dot(delta(p, hub), n)) < 1e-6
            );
            return { p, u, n, len, inset: avenue ? avenue.w / 2 + 3 : localInset };
          })
          .sort((a, b) => b.len - a.len);
      const project = (box, u) => Math.abs(dot(box.u, u)) * box.hw + Math.abs(dot(box.n, u)) * box.hd;
      function overlaps(a, b) {
        const d = delta(a.p, b.p);
        return [a.u, a.n, b.u, b.n].every(u => Math.abs(dot(d, u)) < project(a, u) + project(b, u) + 1.15);
      }
      // Reserve an open market inside a broad parcel, away from the tram.
      const openSpace = poly =>
        Math.min(...edges(poly).map(e => dot(delta(center(poly), e.p), e.n) - e.inset));
      const marketPoly = parcels.slice().sort((a, b) => openSpace(b) - openSpace(a))[0];
      for (const poly of parcels) {
        const sides = edges(poly),
          mid = center(poly);
        const lots = [],
          lanes = [],
          passages = [];
        for (const edge of sides) {
          const { p, u, n, len, inset } = edge;
          const depth = village ? 11 : int(10, 13);
          let lo = 0,
            hi = len;
          // Clip the two long faces to every neighbouring setback line.
          for (const wall of sides) {
            if (wall === edge) continue;
            const rate = dot(u, wall.n);
            const margin =
              dot(delta(p, wall.p), wall.n) -
              wall.inset +
              Math.min(inset * dot(n, wall.n), (inset + depth) * dot(n, wall.n));
            if (rate > 1e-7) lo = Math.max(lo, -margin / rate);
            else if (rate < -1e-7) hi = Math.min(hi, -margin / rate);
            else if (margin < 0) hi = -1;
          }
          const span = hi - lo,
            gap = village ? 6 : metro ? 1.25 : 2.8;
          if (span < 10) continue;
          const count = Math.max(1, Math.floor((span + gap) / (village ? 22 : metro ? 13 : 16)));
          const extra = count > 1 && !village ? 3 : 0;
          const width = Math.min(19, (span + gap - extra) / count - gap);
          const step = (span - width - extra) / Math.max(1, count - 1);
          for (let i = 0; i < count; i++) {
            const base = along(
              p,
              u,
              lo + width / 2 + (count === 1 ? (span - width) / 2 : i * step + (i > 0 ? extra : 0))
            );
            const lot = { p: along(base, n, inset + depth / 2), u, n, hw: width / 2, hd: depth / 2 };
            // Reserve the back-door path in addition to the physical footprint.
            const reservation = { ...lot, p: along(lot.p, n, 1.45), hd: lot.hd + 1.45 };
            if (poly === marketPoly && length(delta(lot.p, mid)) < Math.hypot(lot.hw, lot.hd) + 10) continue;
            if (
              lots.some(b => overlaps(b.reservation, reservation)) ||
              passages.some(b => overlaps(b, reservation))
            )
              continue;
            lots.push({ ...lot, reservation, edge, base });
            if (i === 1) {
              const intercept = along(base, u, -step / 2 - extra / 2);
              const passage = {
                p: along(intercept, n, (inset + depth) / 2),
                u,
                n,
                hw: 0.8,
                hd: (inset + depth) / 2 + 0.8
              };
              if (lots.some(b => overlaps(b, passage))) continue;
              passages.push(passage);
              lanes.push({ from: intercept, to: along(intercept, n, inset + depth + 0.8), width: 3 });
            }
          }
        }
        const [x, z] = mid;
        blocks.push({ x, z, poly, lots, lanes, sides });
      }
      return { blocks, edges, overlaps, marketPoly };
    }
    return { delta, dot, along, normal, length, unit, area, cut, plan };
  }
  // One private stream per layout. The renderer consumes geometry, never this stream.
  function settlement(kind, seed, columns, rows) {
    let state = (seed ^ 0x79ba9ef3) >>> 0;
    function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
    const metro = columns === 6,
      village = columns === 3;
    const features = [],
      roads = [],
      litter = [],
      smoke = [],
      landmarks = [];
    const shops = ['CAFÉ', 'ÉPICERIE', 'PHARMACIE', 'BOULANGERIE', 'TABAC', 'LIBRAIRIE', 'FLEURISTE'];
    // A clipped town boundary, three intersecting avenues, then local
    // subdivisions. Each cut ends on an existing street (a T junction).
    const damage = 0.04 + random() * 0.23;
    const scale = village ? 0.56 : metro ? 1 : 0.8;
    const point = (x, z) => [250 + x * scale, 250 + z * scale];
    const rim = [
      point(-int(110, 185), -int(173, 194)),
      point(int(46, 154), -int(178, 192)),
      point(int(204, 228), -int(96, 141)),
      point(int(213, 232), int(41, 98)),
      point(int(116, 172), int(161, 191)),
      point(-int(26, 95), int(175, 193)),
      point(-int(179, 215), int(117, 154)),
      point(-int(211, 234), -int(27, 80))
    ];
    const approaches = [rim[0], rim[4]];
    // Preserve a convex perimeter even when two corner offsets nearly align.
    for (let i = rim.length - 1; i >= 0; i--) {
      const a = rim[(i + rim.length - 1) % rim.length],
        b = rim[i],
        c = rim[(i + 1) % rim.length];
      if ((b[0] - a[0]) * (c[1] - b[1]) <= (b[1] - a[1]) * (c[0] - b[0])) rim.splice(i, 1);
    }
    const { delta, dot, along, normal, length, unit, area, cut, plan } = urbanGeometry();
    function road(a, b, w, tram = false) {
      roads.push({ region: 'urban', pts: [a, b], w, tram });
    }
    rim.forEach((p, i) => road(p, rim[(i + 1) % rim.length], 7));
    const hub = point(int(-39, 39), int(-35, 35));
    const angle = (int(-26, 26) * Math.PI) / 180;
    let parcels = [rim];
    const axes = [];
    for (let j = 0; j < (village ? 2 : 3); j++) {
      const a = angle + (j * Math.PI) / (village ? 2 : 3) + (j ? (random() - 0.5) * 0.28 : 0);
      const u = unit(a);
      const { ends } = cut(rim, hub, u);
      const w = j === 0 ? 15 : village ? 8 : 11;
      road(...ends, w, !village && j === 0);
      axes.push({ u, w });
      parcels = parcels.flatMap(poly => {
        const { halves } = cut(poly, hub, u);
        return halves.filter(h => area(h) > 1);
      });
    }
    // Connect both deployment strips to the perimeter.
    for (const [i, z] of [
      [0, 12],
      [4, 488]
    ]) {
      const k = Math.max(0, rim.indexOf(approaches[i / 4]));
      const p = along(rim[k], delta(rim[k + 1], rim[k]), 0.35 + random() * 0.3);
      road(p, [p[0] + int(-35, 35), z], 9);
    }
    const approachRoads = roads.slice(-2);
    const { blocks, edges, overlaps, marketPoly } = plan(
      parcels,
      columns * rows,
      road,
      random,
      int,
      village,
      metro,
      axes,
      hub
    );
    blocks.sort((a, b) => b.lots.length - a.lots.length);
    const crowded = blocks.filter(b => b.lots.length);
    const market = blocks.find(b => b.poly === marketPoly);
    const sites = crowded.filter(b => b !== market);
    for (const name of ['ÉGLISE', 'MAIRIE', 'BANQUE', 'HÔTEL']) {
      const b = sites.splice(int(0, sites.length - 1), 1)[0];
      if (b) b.role = name;
      else crowded[0].extra = (crowded[0].extra || []).concat(name);
    }
    const works = delta(rim[int(0, rim.length - 1)], hub);
    for (const parcel of blocks) {
      const { x, z, lots, sides } = parcel;
      const plaza = parcel === market;
      const district = plaza
        ? 'market'
        : parcel.role
          ? 'civic'
          : dot(delta([x, z], hub), works) > dot(works, works) * 0.37
            ? 'industrial'
            : length(delta([x, z], hub)) < 118 * scale
              ? 'commercial'
              : 'residential';
      const bombed = !plaza && !parcel.role && random() < damage;
      Object.assign(parcel, { district, bombed });
      function building(cx, cz, w, d, a, side, role) {
        const parts = Terrain.building({ x: cx, z: cz, w, d, a, doors: ['front', 'back'] });
        const b = parts.find(f => f.type === 'building');
        b.district = district;
        if (role) landmarks.push({ name: role, x: cx, z: cz });
        if (role === 'ÉGLISE') b.roofSkin = 16;
        else if (!role && random() < (bombed ? 0.76 : damage * 0.38)) {
          b.ruin = true;
          b.exposed = true;
          litter.push({ sprite: 11, x: cx, z: cz, size: Math.min(w, d) * 0.87, a: random() * 3 });
          if (random() < 0.24) smoke.push([cx, cz]);
        } else if (district === 'industrial') {
          b.blockRoof = int(2, 3);
          if (b.blockRoof === 3) smoke.push([cx, cz]);
        } else if (role || district === 'commercial' || plaza) {
          Object.assign(b, {
            blockRoof: int(0, 1),
            shop: role || shops[int(0, shops.length - 1)],
            shopSide: side,
            shopColor: int(0, 3)
          });
        } else if (random() < 0.52) b.blockRoof = int(0, 1);
        features.push(...parts);
      }
      for (const [i, lot] of lots.entries()) {
        building(
          ...lot.p,
          2 * lot.hw,
          2 * lot.hd,
          Math.atan2(lot.u[1], lot.u[0]),
          1,
          i === 0 ? parcel.role : parcel.extra?.[i - 1]
        );
      }
      function clear(p, r) {
        return (
          parcel.lanes.every(l => {
            const d = delta(l.to, l.from),
              f = Math.max(0, Math.min(1, dot(delta(p, l.from), d) / dot(d, d)));
            return length(delta(p, along(l.from, d, f))) > r + 1;
          }) &&
          sides.every(e => dot(delta(p, e.p), e.n) > e.inset + r) &&
          lots.every(
            ({ reservation: b }) =>
              Math.abs(dot(delta(p, b.p), b.u)) > b.hw + r + 0.8 ||
              Math.abs(dot(delta(p, b.p), b.n)) > b.hd + r + 0.8
          )
        );
      }
      const yard = [
        [x, z],
        ...sides.map(e => along(e.p, e.u, e.len / 2)).map(p => along([x, z], delta(p, [x, z]), 0.32))
      ].find(p => clear(p, 3.2));
      if (plaza && yard) {
        landmarks.push({ name: 'MARCHÉ', x: yard[0], z: yard[1] });
        features.push({ type: 'wall', skin: 14, x: yard[0], z: yard[1], r: 3.1, h: 1.05 });
      } else if (yard && district !== 'industrial') {
        parcel.garden = yard;
        features.push({ type: 'hedge', x: yard[0], z: yard[1], r: 2.4, h: 5 });
      }
      // Park parallel to the frontage. Use a clear length of curb between
      // intersections, with the pavement and front-door crossing kept free.
      for (const lot of lots) {
        const { base, edge, u, n } = lot;
        const curb = along(base, u, lot.hw - 1.8);
        const car = along(curb, n, edge.inset - 4.45);
        const bench = along(curb, n, edge.inset - 1.3);
        if (parcel.lanes.some(l => length(delta(l.from, car)) < 4)) continue;
        if (
          roads.some(({ pts: [a, b], w }) => {
            const ab = delta(b, a),
              ac = delta(car, a);
            if (Math.abs(dot(ab, n)) < 1e-6 && Math.abs(dot(delta(base, a), n)) < 1e-6) return false;
            const f = Math.max(0, Math.min(1, dot(ac, ab) / dot(ab, ab)));
            return length(delta(car, along(a, ab, f))) < w / 2 + 7;
          })
        )
          continue;
        const a = Math.atan2(u[1], u[0]);
        features.push({
          type: 'cwall',
          x: bench[0],
          z: bench[1],
          hw: 1.1,
          hd: 0.32,
          a,
          h: 0.85,
          bench: true
        });
        if (random() < 0.75) {
          const wreck = bombed || random() < 0.23;
          features.push({
            type: 'cwall',
            x: car[0],
            z: car[1],
            hw: 1,
            hd: 2.25,
            a: a + Math.PI / 2,
            h: 1.3,
            ...(wreck ? { skin: 10 } : { parked: int(1, 4) })
          });
          if (wreck) smoke.push(car);
        }
        break;
      }
      // Trace the building line in half-metre steps. Keep a walkable
      // strip around the corners, through entrances and along every alley.
      const reserved = lots.map(l => l.reservation);
      for (const lane of parcel.lanes) {
        const d = delta(lane.to, lane.from),
          len = length(d),
          u = [d[0] / len, d[1] / len];
        reserved.push({ p: along(lane.from, d, 0.5), u, n: normal(u), hw: len / 2, hd: lane.width / 2 });
      }
      for (const e of sides) {
        const { u, n, len, inset } = e;
        const start = along(e.p, n, inset);
        const at = t => along(start, u, t);
        function available(t) {
          const p = at(t);
          if (sides.some(s => s !== e && dot(delta(p, s.p), s.n) < s.inset + 2.6)) return false;
          if (yard && length(delta(p, yard)) < (plaza ? 10 : 4.5)) return false;
          const slice = { p, u, n, hw: 0.25, hd: 0.38 };
          return !reserved.some(box => overlaps(box, slice));
        }
        function span(lo, hi) {
          // Interrupt long garden walls with a 3.5 m gateway.
          const pieces = Math.ceil((hi - lo) / 15);
          const width = (hi - lo - 3.5 * (pieces - 1)) / pieces;
          if (width < 3) return;
          for (let k = 0; k < pieces; k++) {
            const p = at(lo + width / 2 + k * (width + 3.5));
            features.push({
              type: 'cwall',
              kind: 'stone',
              frontage: true,
              x: p[0],
              z: p[1],
              hw: width / 2,
              hd: 0.38,
              h: 0.95,
              a: Math.atan2(u[1], u[0])
            });
            reserved.push({ p, u, n, hw: width / 2, hd: 0.38 });
          }
        }
        let from = null;
        for (let t = 0; t <= len; t += 0.5) {
          if (t + 0.5 <= len && available(t + 0.25)) {
            if (from === null) from = t;
          } else if (from !== null) {
            span(from, t);
            from = null;
          }
        }
      }
      delete parcel.sides;
      delete parcel.lots;
    }
    // Roads continue past the last full blocks. The fringe thins out into
    // short, uneven terraces and then scattered trees at the map margins.
    for (const [i, side] of [
      [1, 1],
      [3, 1],
      [5, -1],
      [7, -1]
    ]) {
      const start = rim[i];
      if (!start) continue;
      const dx = side;
      const end = [dx > 0 ? 493 : 7, Math.max(28, Math.min(472, start[1] + int(-85, 85)))];
      const mid = along(start, delta(end, start), 0.52);
      mid[1] += int(-15, 15);
      const outward = p =>
        edges(rim).some(e => dot(delta(start, e.p), e.n) < 1e-5 && dot(delta(p, start), e.n) < -2);
      if (!outward(mid) || !outward(end)) continue;
      for (const [a, b] of [
        [start, mid],
        [mid, end]
      ]) {
        road(a, b, 6);
        approachRoads.push(roads[roads.length - 1]);
      }
    }
    const distanceTo = (p, { pts: [a, b] }) => {
      const ab = delta(b, a);
      const t = Math.max(0, Math.min(1, dot(delta(p, a), ab) / dot(ab, ab)));
      return length(delta(p, along(a, ab, t)));
    };
    const fringe = [];
    let count = features.filter(f => f.type === 'building').length;
    const perimeter = edges(rim);
    for (const e of perimeter) {
      if (random() < 0.22) continue;
      const start = random() * 0.54 + 0.08;
      const n = int(2, village ? 3 : 6);
      for (let k = 0; k < n && count < 300; k++) {
        const t = start * e.len + k * 15.5;
        if (t > e.len - 12) break;
        const p = along(along(e.p, e.u, t), e.n, -13);
        if (p[0] < 14 || p[0] > 486 || p[1] < 68 || p[1] > 432) continue;
        if (approachRoads.some(r => distanceTo(p, r) < 17)) continue;
        const box = { p, u: e.u, n: e.n, hw: 7, hd: 8 };
        if (fringe.some(b => overlaps(box, b))) continue;
        fringe.push(box);
        count++;
        const parts = Terrain.building({
          x: p[0],
          z: p[1],
          a: Math.atan2(-e.u[1], -e.u[0]),
          w: int(11, 14),
          d: int(9, 11),
          doors: ['front', 'back']
        });
        parts.find(f => f.type === 'building').district = 'residential';
        features.push(...parts);
      }
    }
    for (let j = 0; j < 90; j++) {
      const p = [int(8, 492), int(69, 431)];
      if (fringe.some(b => length(delta(b.p, p)) < 14)) continue;
      if (!perimeter.some(e => dot(delta(p, e.p), e.n) < -12)) continue;
      if (
        approachRoads.some(({ pts: [a, b] }) => {
          const ab = delta(b, a);
          return Math.abs(dot(delta(p, a), normal(ab))) < 12 * length(ab);
        })
      )
        continue;
      features.push({ type: 'hedge', x: p[0], z: p[1], r: 2.7, h: 6 });
    }
    // Outlying lanes keep the base earth and wheel tracks. Only sections
    // of the old boundary have been widened and paved.
    for (const r of approachRoads) r.unpaved = true;
    for (let i = 0; i < rim.length; i++) roads[i].unpaved = village || (seed + i * 3) % 5 !== 0;
    const scenery = { urban: true, kind, blocks, landmarks, damage, litter, smoke, hub };
    const [a, b] = roads[rim.length].pts;
    return {
      size: 500,
      features,
      roads,
      scenery,
      spawn: { usZ: 34, geZ: 466, hqUsZ: 13, hqGeZ: 487, spacing: 130 },
      objectives: [along(hub, delta(a, hub), 0.63), hub, along(hub, delta(b, hub), 0.63)]
        .sort((p, q) => p[0] - q[0])
        .map(([x, z], i) => ({ id: 'ABC'[i], x, z, r: 19 }))
    };
  }
  /* Bocage (Ivan's hedgerow notes, 2026-12-21, #905): small Norman fields, about 95 m by 70, each shut in by an
     earth bank with a hedge on it, 3.4 m through. A tank's way out of a field is its one gate or the lane up the
     middle, sunk between two banks. A man has more: gaps he can squeeze through, and slots cut down to the bank to
     fire over. The north half is the south half turned round, so neither side has the better ground. */
  /* The lane's pieces (terrain-art.js lanes: normandy-lanes.webp, LANE_M of the map a side, the lane running up the
     picture). road: how far right of the middle of the picture the road comes in and goes out. banks: each side's
     bank as [forward, right, half thickness] from the road there, forward from the piece's middle. mouth: a gate
     into the field on its left. */
  const LANE_M = 19.486, // from one piece to the next
    LANE_LAP = 512 / 480, // and its picture so much longer, to fade into the next
    LANE_BENDS = [
      [-9.75, -6.0, 3.8, 1.7, 1.7],
      [-4.87, -5.5, 3.6, 1.6, 1.7],
      [0, -7.9, 2.8, 0.9, 1.7],
      [4.87, -7.6, 3.1, 1.2, 1.7],
      [9.75, -6.4, 4.8, 1.7, 1.7]
    ];
  function lanePieces(random, range, MID, from) {
    const S = 512 / (LANE_M * LANE_LAP),
      kinds = [];
    // Each field along it has a gate on it; by the bank between two fields the lane runs straight.
    for (let half = 0; half < 2; half++) {
      const set = ['left', 'right', random() < 0.65 ? 'bend' : 'straight'];
      for (let i = 2; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [set[i], set[j]] = [set[j], set[i]];
      }
      kinds.push(...set);
      if (!half) kinds.push('straight');
    }
    return kinds.map((kind, i) => {
      const z = from + (i + 0.5) * LANE_M,
        gate = kind === 'left' || kind === 'right',
        // The picture's turn, clockwise quarters: a gate's has its road across, its mouth down.
        turn = gate ? (kind === 'left' ? 1 : 3) : random() < 0.5 ? 2 : 0,
        road = gate ? 90 : kind === 'bend' ? 7.5 : 0.5,
        side = kind === 'right' ? -1 : 1,
        flip = turn === 2 ? -1 : 1,
        banks = [];
      const run = (z0, x0, z1, x1, hd) =>
        banks.push({ x0: MID + x0, z0: z + z0, x1: MID + x1, z1: z + z1, hd, cut: false });
      if (gate) {
        run(-LANE_M / 2, side * 5.2, LANE_M / 2, side * 5.2, 1.3);
        for (const e of [-1, 1]) run(e * 4.4, -side * 5.6, (e * LANE_M) / 2, -side * 5.6, 1.7);
      } else if (kind === 'bend') {
        for (let k = 1; k < LANE_BENDS.length; k++) {
          const a = LANE_BENDS[k - 1],
            b = LANE_BENDS[k];
          for (const [c, h] of [
            [1, 3],
            [2, 4]
          ])
            run(flip * a[0], flip * a[c], flip * b[0], flip * b[c], Math.min(a[h], b[h]));
        }
      } else
        for (const e of [-1, 1]) {
          // Now and then men can get through it, or fire over it.
          const way = random(),
            u = range(-3, 3),
            half = LANE_M / 2;
          if (way < 0.35) {
            run(-half, e * 6.1, u - 1.5, e * 6.1, 1.7);
            run(u + 1.5, e * 6.1, half, e * 6.1, 1.7);
          } else if (way < 0.7) {
            run(-half, e * 6.1, u - 1.2, e * 6.1, 1.7);
            run(u - 1.2, e * 6.1, u + 1.2, e * 6.1, 0);
            run(u + 1.2, e * 6.1, half, e * 6.1, 1.7);
          } else run(-half, e * 6.1, half, e * 6.1, 1.7);
        }
      return {
        art: gate ? 'gate' : kind,
        x: MID + ((kind === 'right' ? 1 : -1) * flip * road) / S,
        z,
        turn,
        size: LANE_M * LANE_LAP,
        gate: gate ? side : 0,
        banks
      };
    });
  }
  function bocage(seed, { sunkenLanes = true } = {}) {
    let state = (seed ^ 0x3c6ef35f) >>> 0;
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296,
      range = (a, b) => a + (b - a) * random();
    random();
    const SIZE = 500,
      MID = SIZE / 2,
      LANE = 5.5, // half the lane between its banks
      GATE = 3.8, // half a field gate
      HD = 1.7,
      features = [];
    // Each thing and its twin across the middle of the map.
    // lane: the number of the lane's piece it is drawn from (lanes), its twin's the next.
    function put(f, lane = null) {
      const twin = { ...f, x: SIZE - f.x, z: SIZE - f.z };
      if (lane != null) {
        f.lane = lane;
        twin.lane = lane + 1;
      }
      features.push(f, twin);
    }
    // A bank from u0 to u1 along x (or, `up`, along z) at v, with gates at the places given.
    function bank(up, v, u0, u1, gates, dry) {
      const piece = (a, b, low) => {
        if (dry || b - a < 0.6) return;
        const u = (a + b) / 2;
        put({
          type: 'hedgerow',
          x: up ? v : u,
          z: up ? u : v,
          hw: (b - a) / 2,
          hd: low ? 1.1 : HD,
          a: up ? Math.PI / 2 : 0,
          h: low ? 1.1 : 2.2,
          bank: true
        });
      };
      const stops = [...gates].sort((p, q) => p - q);
      let u = u0;
      for (const end of [...stops.map(g => g - GATE), u1]) {
        let slot = random() < 0.5;
        while (end - u > 17) {
          const long = range(8, 12);
          piece(u, u + long, false);
          u += long;
          if (slot) piece(u, u + 2.4, true);
          u += slot ? 2.4 : 3;
          slot = !slot;
        }
        piece(u, end, false);
        u = end + 2 * GATE;
      }
    }
    const rows = [82, 146 + range(-4, 4), 215],
      cross = [
        [60, 152].map(x => x + range(-8, 8)).concat([348, 440].map(x => x + range(-8, 8))),
        [104, 396].map(x => x + range(-10, 10))
      ];
    rows.forEach((z, r) => {
      // One gate a field, by one of its corners.
      const ends = [4, ...cross[Math.min(r, 1)].filter(x => x < MID), MID - LANE],
        far = [MID + LANE, ...cross[Math.min(r, 1)].filter(x => x > MID), SIZE - 4];
      for (const line of [ends, far]) {
        const gates = [];
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1],
            b = line[i];
          if (b - a > 40) gates.push(random() < 0.5 ? a + range(11, 18) : b - range(11, 18));
        }
        bank(false, z, line[0], line[line.length - 1], gates);
      }
    });
    cross.forEach((xs, r) => {
      const z0 = rows[r] + HD,
        z1 = rows[r + 1] - HD;
      for (const x of xs) bank(true, x, z0, z1, random() < 0.5 ? [range(z0 + 12, z1 - 12)] : []);
      for (const x of [MID - LANE - HD, MID + LANE + HD])
        bank(true, x, z0, z1, [range(z0 + 14, z1 - 14)], sunkenLanes);
    });
    // The lane itself, cut out by its pictures, and its twin.
    const lanes = [];
    if (sunkenLanes)
      for (const { banks, ...p } of lanePieces(random, range, MID, rows[0] - HD)) {
        const k = lanes.length;
        lanes.push(p, { ...p, x: SIZE - p.x, z: SIZE - p.z, turn: (p.turn + 2) % 4 });
        for (const b of banks) {
          const dx = b.x1 - b.x0,
            dz = b.z1 - b.z0,
            low = !b.hd;
          put(
            {
              type: 'hedgerow',
              x: (b.x0 + b.x1) / 2,
              z: (b.z0 + b.z1) / 2,
              hw: Math.hypot(dx, dz) / 2,
              hd: low ? 1.1 : b.hd,
              a: Math.atan2(Math.abs(dz), Math.sign(dz) * dx),
              h: low ? 1.1 : 2.2,
              bank: true
            },
            low ? null : k
          );
        }
      }
    // The fields the objectives stand in, open to the road along the middle.
    for (const x of [62, 186]) {
      bank(true, x, rows[2] + HD, MID - 5, []);
      bank(true, x, MID + 5, SIZE - rows[2] - HD, []);
    }
    const house = (x, z, w, d, a) => {
      for (const q of [0, 1])
        features.push(
          ...Terrain.building({
            x: q ? SIZE - x : x,
            z: q ? SIZE - z : z,
            w,
            d,
            a: a + q * Math.PI,
            doors: ['front', 'back'],
            windows: { front: 2, back: 1, ends: 0 }
          })
        );
    };
    house(108, 239, 15, 10, Math.PI);
    house(228, 263, 13, 10, 0);
    for (const [x, z, hw, a] of [
      [131, 240, 6, Math.PI / 2],
      [118, 259, 8, 0],
      [92, 262, 6, 0.1],
      [146, 262, 5, -0.1],
      [262, 262, 6, 0],
      [215, 240, 5, Math.PI / 2]
    ])
      put({ type: 'cwall', x, z, hw, hd: 0.4, a, h: 1.15, kind: 'stone' });
    // Orchard trees and shell holes, clear of the banks and the roads.
    const clear = (x, z, r) =>
      Math.abs(x - MID) > r + 11 &&
      Math.abs(z - MID) > r + 5 &&
      features.every(f => {
        const c = Math.cos(f.a || 0),
          s = Math.sin(f.a || 0),
          u = Math.abs((x - f.x) * c + (z - f.z) * s) - (f.hw || f.r || 0),
          v = Math.abs((z - f.z) * c - (x - f.x) * s) - (f.hd || f.r || 0);
        return Math.hypot(Math.max(0, u), Math.max(0, v)) > r + 6;
      });
    for (let i = 0; i < 26; i++) {
      const x = range(20, SIZE - 20),
        z = range(90, MID),
        tree = i % 3 === 0,
        r = tree ? 2.8 : range(2.2, 3);
      if (!clear(x, z, r)) continue;
      put(tree ? { type: 'hedge', x, z, r, h: 5 } : { type: 'crater', x, z, r, depth: 0.7 });
    }
    return {
      size: SIZE,
      features,
      roads: [
        {
          pts: [
            [MID, 0],
            [MID, SIZE]
          ],
          w: 5,
          lanes: lanes.length ? lanes : undefined
        },
        {
          pts: [
            [0, MID],
            [SIZE, MID]
          ],
          w: 5
        }
      ],
      // Machine guns in the far corners of the fields the objectives stand in, each side's under its own bank.
      nests: [71, 177, 323, 429].flatMap(x => {
        const z = SIZE - rows[2] - HD - 7.5,
          mid = x < MID ? 124 : 376,
          a = Math.atan2(mid - x, rows[2] + 14 - z);
        return [
          { x, z, a, side: 1 },
          { x: SIZE - x, z: SIZE - z, a: a > 0 ? a - Math.PI : a + Math.PI, side: 0 }
        ];
      }),
      spawn: { usZ: 54, geZ: 446, hqUsZ: 24, hqGeZ: 476, spacing: 100 },
      objectives: [120, 250, 380].map((x, i) => ({ id: 'ABC'[i], x, z: MID, r: 30 }))
    };
  }
  // options: sunkenLanes (bocage; false: the lane between two straight banks, as it was).
  function landscape(kind, seed = 7, options) {
    if (kind === 'bocage') return bocage(seed, options);
    if (kind === 'urban-village') return settlement(kind, seed, 3, 3);
    if (kind === 'urban-town') return settlement(kind, seed, 5, 4);
    if (kind === 'metropolitan') return settlement(kind, seed, 6, 5);
    const forest = kind === 'ardennes',
      dutch = kind === 'polders';
    const hills = kind === 'tuscany',
      desert = kind === 'desert';
    const regional = forest || dutch || hills || desert;
    if (!regional && !['crossing', 'landing', 'station', 'port'].includes(kind)) return null;
    // Layout stream stays independent of the battle and presentation streams.
    let state = (seed ^ 0xa67f35d1) >>> 0;
    function jitter(range) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.round((state / 2147483648 - 1) * range);
    }
    jitter(1);
    jitter(1);
    const reference = !regional && seed === 7;
    const port = kind === 'port',
      city = kind === 'station',
      sea = kind === 'landing' || port;
    const dx = port && !reference ? jitter(26) : 0;
    const dz = city && !reference ? jitter(21) : 0;
    const posts = port ? [198, 216, 234, 252, 270, 288, 306].map(x => x + dx) : [];
    const features = [],
      roads = [],
      litter = [],
      smoke = [];
    const lanes = [120, 250, 380].map(x =>
      city || reference ? x : x + (port && x === 250 ? dx : jitter(port ? 6 : regional ? 8 : 18))
    );
    const water = watercourse(kind, lanes, dx);
    function block(skin, x, z, w, d, h, a = 0) {
      features.push({ type: 'cwall', x, z: z + dz, hw: w / 2, hd: d / 2, a, h, skin });
    }
    function house(x, z, w, d, damaged, roof) {
      const parts = Terrain.building({ x, z: z + dz, w, d, a: 0, doors: ['front', 'back'] });
      if (roof) parts.find(f => f.type === 'building').roofSkin = roof;
      if (damaged) parts.find(f => f.type === 'building').ruin = true;
      features.push(...parts);
      return parts.find(f => f.type === 'building');
    }
    function decal(sprite, x, z, size, a = 0) {
      litter.push({ sprite, x, z: z + dz, size, a });
    }
    function wreck(x, z, a) {
      block(8, x, z, 2.6, 6, 1.7, a);
      smoke.push([x, z + dz]);
      decal(0, x + 2.5, z + 1, 0.42);
      decal(3, x + 3, z - 2, 1.9);
      decal(1, x - 2.6, z + 1, 1.2);
    }
    function grove(x, z) {
      for (let i = 0; i < 4; i++) {
        features.push({
          type: 'hedge',
          x: x + i * 6,
          z: z + dz + 2 * Math.sin(i * 2),
          h: i === 1 ? 2 : 6,
          r: i === 1 ? 2 : 3.5
        });
      }
      decal(4, x - 2, z - 5, 1.4);
      decal(5, x + 6, z - 7, 7, 0.36);
      for (let i = 0; i < 34; i++)
        decal(i % 4 ? 6 : 7, x - 4 + i * 0.82, z - 3 + Math.sin(2.75 * i) * 2, 1.3 + 0.6 * Math.cos(i), i);
    }
    // Reserve a corridor through every parcel and both deployment strips.
    // Landmark parcels move with the road, including their walls and doors.
    if (regional) {
      const landmarks = [];
      for (const x of lanes) {
        const bend = jitter(forest ? 6 : 12);
        const row = 245 + jitter(22);
        const side = jitter(10) < 0 ? -1 : 1;
        roads.push({
          region: kind,
          pts: [
            [x, 15],
            [x + bend, 137],
            [x, 224],
            [x, 276],
            [x - bend, 363],
            [x, 485]
          ],
          w: desert ? 4 : 6
        });
        function crown(cx, cz, rock = false) {
          const r = (rock ? 3 : forest ? 4 : 2.8) + jitter(6) / 10;
          features.push({
            type: rock ? 'wall' : 'hedge',
            x: cx,
            z: cz,
            r,
            h: rock ? 2 : forest ? 9 : 5,
            regional: rock ? 7 : forest ? 0 : desert ? 2 : 8
          });
        }
        function home(cx, cz) {
          const b = house(cx, cz, 15 + jitter(2), 12 + jitter(2), false);
          if (desert || hills) b.regional = desert ? 5 : 4;
          return b;
        }
        if (dutch) {
          const mx = x + side * 21;
          features.push({ type: 'wall', x: mx, z: 270, r: 6, h: 10, regional: 3 });
          landmarks.push([mx, 270]);
          home(x - side * 23, 226);
        } else {
          const hx = x + side * 26;
          home(hx, row);
          landmarks.push([hx, row]);
          if (hills) {
            for (const step of [-1, 1]) home(hx + step * (4 + jitter(3)), row + step * 22);
            for (const offset of [-21, 0, 21]) home(x - side * (29 + jitter(4)), row + offset + jitter(2));
          }
        }
        // Plant irregular clumps between dwellings, clear of their through paths.
        for (const sign of [-1, 1]) {
          if (hills || desert || dutch) {
            const cz = dutch ? 273 : row;
            if (!dutch || sign !== side) {
              for (const d of [-8, -2, 5, 12]) crown(x + sign * (12 + jitter(2)), cz + d + jitter(1));
            }
          }
          if (forest) {
            for (let i = 0; i < 58; i++) {
              const cx = x + sign * (31 + jitter(11)),
                cz = 96 + i * 5 + jitter(2);
              if ([107, 167, 333, 393].some(z => Math.abs(z - cz) < 22) || Math.abs(row - cz) < 15) continue;
              crown(cx, cz);
            }
          }
          for (const z of [107, 167, 333, 393]) {
            const cx = x + sign * (30 + jitter(4)),
              cz = z + jitter(9);
            if (hills || jitter(9) > (forest ? 6 : 2)) home(cx, cz);
            else crown(cx, cz, desert && jitter(3) >= 0);
          }
          for (let j = 0; j < 32; j++) {
            const z = 90 + j * 10 + jitter(2);
            if (!forest && (jitter(10) < 1 || (dutch && Math.abs(z - 250) < 13))) continue;
            crown(x + sign * (48 + jitter(3)), z, desert && jitter(8) > -3);
            if (forest && jitter(8) > -6) crown(x + sign * (13 + jitter(3)), z + jitter(3));
          }
        }
      }
      const houses = features.filter(f => f.type === 'building');
      const clear = features.filter(
        f =>
          f.r == null ||
          !houses.some(b => Math.abs(b.x - f.x) < b.hw + f.r + 1 && Math.abs(b.z - f.z) < b.hd + f.r + 3.2)
      );
      return {
        size: 500,
        roads,
        features: clear,
        watercourse: water,
        scenery: { region: kind, landmarks, litter, smoke },
        spawn: { usZ: 54, geZ: 446, hqUsZ: 24, hqGeZ: 476, spacing: 130 },
        objectives: lanes.map((x, i) => ({ id: 'ABC'[i], x, z: dutch ? 250 : landmarks[i][1], r: 24 }))
      };
    }
    for (const x of lanes) {
      roads.push({
        pts: [
          [x, sea ? 60 : 15],
          [x, 485]
        ],
        w: city ? 10 : 6
      });
      for (const z of port && x === 250 + dx
        ? [237, 324]
        : city
          ? [102, 164, 334, 397]
          : sea
            ? [100, 159, 237, 324]
            : [110, 185, 307, 390]) {
        grove(x - 48, z);
        house(
          x + 26 + (reference || city || port ? 0 : jitter(3)),
          z,
          city ? 29 : 17,
          city ? 20 : 12,
          z === 164 || z === 159
        );
        features.push({ type: 'crater', x: x - 10, z: z + dz + 6, r: 3, depth: 0.7 });
      }
      if (port && x === 250 + dx) continue;
      if (city) {
        for (const z of [210, 290]) {
          house(x - 27, z, 27, 18, z === 210);
          house(x + 24, z, 22, 18, false);
        }
        block(11, x - 16, 227, 7, 6, 0.9);
        block(10, x + 3, 264, 2.1, 4.7, 1.25, 0.31);
        wreck(x - 9, 247, 1.18);
      } else {
        wreck(x - 8, sea ? 61 : 231, 0.51);
        block(9, x + 8, sea ? 57 : 271, 3, 3, 1, -0.5);
        block(2, x + 8, sea ? 53 : 267, 2.2, 2, 1);
        if (sea) grove(x + 8, 78);
        else grove(x + 13, 275);
      }
    }
    if (city) {
      for (const z of [137, 250, 365])
        roads.push({
          pts: [
            [15, z + dz],
            [485, z + dz]
          ],
          w: 10
        });
      // The train straddles the central street. Platforms are walkable.
      block(12, 192, 277, 3.6, 12, 4);
      for (let i = 0; i < 3; i++) block(13, 192, 264 - i * 13, 3.5, 12.6, 3.5);
      house(212, 267, 18, 19, false);
      house(212, 232, 18, 17, false);
      features.push({ type: 'wall', x: 250, z: 250 + dz, r: 3.8, h: 1.05, skin: 14 });
      block(9, 238, 257, 3, 3, 1, 0.32);
      block(2, 202, 254, 2.2, 2, 1);
      smoke.push([192, 281 + dz]);
      // Two facing rows on the east shopping street, with alleys and rear courts.
      const signs = [
        'BOULANGERIE',
        'ÉPICERIE',
        'CAFÉ DU MARCHÉ',
        'LIBRAIRIE',
        'PHARMACIE',
        'HÔTEL DU NORD',
        'BOUCHERIE',
        'MERCERIE',
        'POSTES',
        'LE PETIT JOURNAL'
      ];
      for (let i = 0; i < signs.length; i++) {
        const side = i < 5 ? 1 : -1;
        const b = house(274 + 17 * (i % 5), 250 + side * 16, 14, 13 + (i % 3), false);
        Object.assign(b, { shop: signs[i], shopSide: side, shopColor: i % 4, blockRoof: i % 2 });
      }
      for (const z of [210, 290]) {
        house(298, z, 17, 19, false).blockRoof = 0;
        house(320, z, 18, 17, false).blockRoof = 1;
      }
      // Mill yard west of the railway. Smoke origins match both flues in the roof tile.
      roads.push({
        pts: [
          [57, 184 + dz],
          [57, 316 + dz]
        ],
        w: 8
      });
      for (const z of [209, 233, 268, 292]) {
        house(35, z, 26, 18, false).blockRoof = 2;
        const mill = house(70, z, 13, 18, false);
        mill.blockRoof = z === 233 || z === 268 ? 3 : 2;
        if (mill.blockRoof === 3) smoke.push([69, z + dz + 6.9], [69, z + dz - 2.3]);
      }
    }
    if (port) {
      roads.push(
        {
          pts: [
            [85, 86],
            [405, 86]
          ],
          w: 6
        },
        {
          pts: [
            [187 + dx, 129],
            [329 + dx, 129]
          ],
          w: 5
        }
      );
      for (const pier of water.piers) {
        block(18, pier.x - 6, 31, 4.9, 12, 2.4, -0.06);
        block(19, pier.x + 5, 39, 2.3, 5.3, 0.66, 0.17);
        block(21, pier.x + 5, 61, 3, 2.6, 1.2);
      }
      features.push({ type: 'wall', x: 238 + dx, z: 48, r: 5, h: 8, skin: 17 });
      for (const x of [222 + dx, 231 + dx, 254 + dx, 281 + dx]) {
        features.push({ type: 'hedge', x, z: 119, h: 5.8, r: 2.7 });
        for (let i = 0; i < 14; i++) decal(i % 4 ? 6 : 7, x + Math.sin(i) * 3, 116 + Math.cos(2 * i), 1.5, i);
      }
      for (const x of [226 + dx, 232 + dx]) block(26, x, 104, 5.8, 0.6, 1);
      // The long nave and short transept share a single roof image.
      house(242 + dx, 112, 12, 25, false, 16);
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) decal(22, 225 + dx + 2.6 * col, 108 + row * 3.4, 2.15);
      Object.assign(house(264 + dx, 105, 17, 10, false), {
        shop: 'CAFÉ DU PORT',
        shopSide: 1,
        shopColor: 1
      });
      block(29, 260 + dx, 95, 2.6, 2.6, 1.5);
      block(29, 266 + dx, 95, 2.6, 2.6, 1.5);
      block(31, 275 + dx, 92, 2.2, 4.4, 1.9, -0.14);
      house(294 + dx, 101, 19, 14, false, 30);
      smoke.push([297 + dx, 105]);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) {
          features.push({ type: 'hedge', x: 265 + dx + i * 6, z: 137 + j * 5, r: 2, h: 4, skin: 23 });
        }
        block(26, 264 + dx + i * 6, 133, 5.9, 0.65, 1.1);
        if (i % 2 === 0)
          features.push({ type: 'wall', x: 219 + dx + i * 4, z: 139 + dz, r: 2, h: 2, skin: 24 });
      }
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) block(25, 301 + dx + i * 4, 136 + j * 5, 2.1, 4.8, 1.4);
      for (const x of posts) features.push({ type: 'wall', x, z: 82, r: 0.32, h: 5, skin: 27 });
    }
    return {
      size: 500,
      roads,
      features,
      watercourse: water,
      scenery: { city, litter, smoke, port, posts, dx, dz },
      spawn: {
        usZ: sea ? 28 : 54,
        geZ: sea ? 298 : 446,
        hqUsZ: sea ? 13 : 24,
        hqGeZ: sea ? 320 : 476,
        spacing: 130
      },
      objectives: lanes.map((x, i) => ({
        id: 'ABC'[i],
        x,
        z: sea ? 141 : city ? 240 + dz : water.bridges[i].z,
        r: 24
      }))
    };
  }
  landscape.urbanGeometry = urbanGeometry;
  return landscape;
});
