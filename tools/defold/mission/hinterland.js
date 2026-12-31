// Fictional landscape authoring. No live World state or simulation RNG.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidHinterland = factory();
})(globalThis, function () {
  'use strict';
  const SIZE = 5000,
    VERSION = 2,
    N = 33,
    CELL = SIZE / N;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = n => Math.round(n * 10) / 10;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function uint(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw new Error('Seed must be a whole number from 0 to 4294967295.');
    return seed >>> 0;
  }
  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(seed, x, y) {
    let h = (seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(seed, x, y, span) {
    const u = x / span,
      v = y / span,
      ix = Math.floor(u),
      iy = Math.floor(v);
    const ease = t => t * t * (3 - 2 * t);
    const a = ease(u - ix),
      b = ease(v - iy);
    const p = hash(seed, ix, iy) * (1 - a) + hash(seed, ix + 1, iy) * a;
    const q = hash(seed, ix, iy + 1) * (1 - a) + hash(seed, ix + 1, iy + 1) * a;
    return p * (1 - b) + q * b;
  }
  // Clip a polygon by the perpendicular bisector of two imaginary field centres.
  function clip(poly, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const k = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2;
    const value = p => p[0] * dx + p[1] * dy - k;
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length];
      const d = value(p),
        e = value(q);
      if (d <= 0) out.push(p);
      if (d < 0 !== e < 0) {
        const t = d / (d - e);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out;
  }
  function bounds(points) {
    let x0 = SIZE,
      y0 = SIZE,
      x1 = 0,
      y1 = 0;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  }
  function inside(points, x, y) {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i],
        b = points[j];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }
  function center(points) {
    return points.reduce((a, p) => [a[0] + p[0] / points.length, a[1] + p[1] / points.length], [0, 0]);
  }
  const names = [
    'Les Ormes',
    'La Rosière',
    'Valbois',
    'Le Coudray',
    'Bellecombe',
    'La Tuilerie',
    'Fontaine-Verte',
    'Le Petit Clos',
    'Montclair',
    'Les Bruyères',
    'La Haute-Ferme',
    'Pré Fleuri',
    'La Violette',
    'Les Noisetiers',
    'La Marelle',
    'Le Vieux Moulin',
    'Bois d’Argent',
    'Les Aulnes',
    'Clairmont',
    'La Chênaie',
    'Les Saules',
    'La Prairie',
    'Le Grand Verger',
    'Les Fougères',
    'Rochebrune'
  ];
  function generateV1(rawSeed = 107) {
    const seed = uint(rawSeed),
      rng = random(seed ^ 0x57be2b89);
    const rr = (a, b) => a + (b - a) * rng();
    const point = (x, y) => [round(clamp(x, 0, SIZE)), round(clamp(y, 0, SIZE))];
    // A warped mosaic of imaginary field centres avoids repetitive square parcels.
    const sites = [],
      buckets = Array.from({ length: N * N }, () => []);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        // Larger pastures alternate with tight groups of smaller parcels.
        const compact = noise(seed ^ 203, x * CELL, y * CELL, 570);
        const count = rng() < 0.15 ? 0 : compact > 0.53 && rng() < 0.42 ? 2 : 1;
        for (let j = 0; j < count; j++) {
          const xx = (x + 0.5 + rr(-0.46, 0.46)) * CELL;
          const yy = (y + 0.5 + rr(-0.46, 0.46)) * CELL;
          const item = { xy: [xx, yy], cx: x, cy: y };
          sites.push(item);
          buckets[y * N + x].push(item);
        }
      }
    const parcels = [],
      hedges = [],
      seen = new Set();
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i],
        a = site.xy,
        { cx, cy } = site;
      let poly = [
        [0, 0],
        [SIZE, 0],
        [SIZE, SIZE],
        [0, SIZE]
      ];
      for (let y = Math.max(0, cy - 4); y <= Math.min(N - 1, cy + 4); y++)
        for (let x = Math.max(0, cx - 4); x <= Math.min(N - 1, cx + 4); x++) {
          for (const other of buckets[y * N + x]) if (other !== site) poly = clip(poly, a, other.xy);
        }
      poly = poly.map(p => point(...p));
      const c = center(poly);
      const shade = 0.75 * noise(seed ^ 21, ...c, 660) + 0.25 * noise(seed ^ 37, ...c, 295);
      const wet = noise(seed ^ 124, ...c, 380);
      const k =
        shade > 0.625
          ? 'wood'
          : wet < 0.22
            ? 'meadow'
            : rr(0, 1) < 0.17
              ? 'soil'
              : rr(0, 1) < 0.39
                ? 'wheat'
                : 'pasture';
      const p = {
        id: 'f' + i,
        kind: k,
        points: poly,
        bounds: bounds(poly),
        tone: round(rr(-18, 18)),
        angle: rr(0, Math.PI)
      };
      parcels.push(p);
      for (let j = 0; j < poly.length; j++) {
        const q = poly[j],
          r = poly[(j + 1) % poly.length];
        const len = dist(q, r);
        if (
          len < 9 ||
          (q[0] === r[0] && (q[0] === 0 || q[0] === SIZE)) ||
          (q[1] === r[1] && (q[1] === 0 || q[1] === SIZE))
        )
          continue;
        const key = [q.join(','), r.join(',')].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        if (rng() > 0.84) continue;
        // Small, irregular breaks in the decorative field boundary.
        const t0 = rng() < 0.24 ? rr(0.025, 0.095) : 0;
        const t1 = rng() < 0.25 ? 1 - rr(0.025, 0.095) : 1;
        const s = point(q[0] + (r[0] - q[0]) * t0, q[1] + (r[1] - q[1]) * t0);
        const e = point(q[0] + (r[0] - q[0]) * t1, q[1] + (r[1] - q[1]) * t1);
        const bend = Math.min(5.5, len * 0.033) * rr(-1, 1);
        const m = point(
          (s[0] + e[0]) / 2 - ((e[1] - s[1]) / len) * bend,
          (s[1] + e[1]) / 2 + ((e[0] - s[0]) / len) * bend
        );
        hedges.push({
          id: 'h' + hedges.length,
          points: [s, m, e],
          width: round(rr(3.5, 7.5)),
          bounds: bounds([s, m, e])
        });
      }
    }
    // The road artwork joins invented settlement centres. These are aesthetic
    // geography, not tactical locations or movement orders.
    const settlements = [];
    const shuffled = [...names];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) {
        const i = y * 5 + x;
        const c = point((x + 0.5 + rr(-0.34, 0.34)) * 1000, (y + 0.5 + rr(-0.34, 0.34)) * 1000);
        const kind = rng() < 0.27 ? 'village' : rng() < 0.57 ? 'hamlet' : 'farm';
        const radius = kind === 'village' ? rr(110, 150) : kind === 'hamlet' ? rr(70, 95) : rr(35, 52);
        const buildings = [],
          orchard = [];
        const heading = rr(0, Math.PI * 2),
          ux = Math.cos(heading),
          uy = Math.sin(heading);
        const count = kind === 'village' ? 24 : kind === 'hamlet' ? 11 : 4;
        const rows = kind === 'village' ? 3 : 2,
          cols = Math.ceil(count / rows);
        for (let j = 0; j < count; j++) {
          const along = ((j % cols) - (cols - 1) / 2) * 26 + rr(-7, 7);
          const row = Math.floor(j / cols);
          const across = (row - (rows - 1) / 2) * 31 + rr(-8, 8) + (row === 1 ? 7 : 0);
          const bx = c[0] + ux * along - uy * across,
            by = c[1] + uy * along + ux * across;
          const p = point(bx, by);
          buildings.push({
            x: p[0],
            y: p[1],
            w: round(rr(10, 20)),
            h: round(rr(7, 12)),
            angle: heading + rr(-0.19, 0.19) + (rng() < 0.22 ? Math.PI / 2 : 0),
            roof: ['slate', 'clay', 'clay', 'tin'][Math.floor(rng() * 4)]
          });
        }
        const orchardX = c[0] + Math.cos(heading + 1.5) * radius * 0.62;
        const orchardY = c[1] + Math.sin(heading + 1.5) * radius * 0.62;
        for (let j = 0; j < (kind === 'village' ? 24 : kind === 'hamlet' ? 15 : 8); j++) {
          const p = point(orchardX + ((j % 6) - 2.5) * 9, orchardY + (Math.floor(j / 6) - 1.2) * 10);
          orchard.push({ x: p[0], y: p[1], r: round(rr(3.2, 5.2)) });
        }
        const local = [
          point(c[0] - ux * radius * 0.78, c[1] - uy * radius * 0.78),
          point(c[0] - uy * 6, c[1] + ux * 6),
          point(c[0] + ux * radius * 0.78, c[1] + uy * radius * 0.78)
        ];
        settlements.push({
          id: 's' + i,
          name: shuffled[i],
          kind,
          x: c[0],
          y: c[1],
          radius: round(radius),
          buildings,
          orchard,
          local
        });
      }
    const roads = [];
    function link(idA, idB, a, b, w) {
      const length = dist(a, b);
      const count = Math.max(4, Math.ceil(length / 36));
      const phase = rr(0, Math.PI * 2),
        bend = Math.min(140, length * 0.15) * rr(0.55, 1.2);
      const pts = [a];
      for (let j = 1; j < count; j++) {
        const t = j / count;
        const d =
          Math.sin(Math.PI * t) *
          bend *
          (0.68 * Math.sin(t * Math.PI * 2 + phase) + 0.21 * Math.cos(t * Math.PI * 5 + phase));
        pts.push(
          point(
            a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / length) * d,
            a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / length) * d
          )
        );
      }
      pts.push(b);
      roads.push({ id: 'r' + roads.length, from: idA, to: idB, width: w, points: pts, bounds: bounds(pts) });
    }
    const loc = s => [s.x, s.y];
    const edges = [];
    for (let i = 0; i < settlements.length; i++)
      for (let j = i + 1; j < settlements.length; j++) {
        const d = dist(loc(settlements[i]), loc(settlements[j]));
        edges.push({ i, j, d, weight: d * rr(0.84, 1.16) });
      }
    edges.sort((a, b) => a.weight - b.weight);
    const parent = settlements.map((_, i) => i);
    function root(i) {
      while (parent[i] !== i) i = parent[i];
      return i;
    }
    const chosen = new Set();
    for (const { i, j } of edges) {
      if (root(i) === root(j)) continue;
      parent[root(i)] = root(j);
      chosen.add(i + '/' + j);
      link(settlements[i].id, settlements[j].id, loc(settlements[i]), loc(settlements[j]), 9);
    }
    for (const { i, j, d } of edges) {
      if (chosen.has(i + '/' + j) || d > 1600 || rng() > 0.5 || roads.length >= 49) continue;
      chosen.add(i + '/' + j);
      link(
        settlements[i].id,
        settlements[j].id,
        loc(settlements[i]),
        loc(settlements[j]),
        rng() < 0.5 ? 6 : 8
      );
    }
    const boundaries = [
      [0, points => points[0], s => [0, s.y]],
      [1, points => SIZE - points[0], s => [SIZE, s.y]],
      [2, points => points[1], s => [s.x, 0]],
      [3, points => SIZE - points[1], s => [s.x, SIZE]]
    ];
    for (const [i, d, border] of boundaries) {
      const s = settlements.slice().sort((a, b) => d(loc(a)) - d(loc(b)))[0];
      link(s.id, 'edge' + i, loc(s), point(...border(s)), 8);
    }
    // Smaller roadside farms add incidental architecture between named places.
    const farms = [];
    for (const road of roads) {
      if (road.to.startsWith('edge') || road.points.length < 12 || rng() > 0.72) continue;
      const j = Math.floor(road.points.length * rr(0.32, 0.68));
      const p = road.points[j],
        a = road.points[j - 1],
        angle = Math.atan2(p[1] - a[1], p[0] - a[0]);
      const side = rng() > 0.5 ? 1 : -1,
        off = rr(28, 53) * side;
      const c = point(p[0] - Math.sin(angle) * off, p[1] + Math.cos(angle) * off);
      if (settlements.some(s => dist(c, loc(s)) < s.radius + 90) || farms.some(s => dist(c, loc(s)) < 135))
        continue;
      const buildings = [];
      for (let k = 0; k < 3; k++) {
        const a2 = angle + k * Math.PI * 0.7,
          b = point(c[0] + Math.cos(a2) * 17, c[1] + Math.sin(a2) * 17);
        buildings.push({
          x: b[0],
          y: b[1],
          w: round(rr(12, 20)),
          h: round(rr(8, 13)),
          angle: a2,
          roof: k === 0 ? 'clay' : k === 1 ? 'slate' : 'tin'
        });
      }
      const orchard = [];
      for (let k = 0; k < 8; k++) {
        const q = point(c[0] + 18 + (k % 4) * 9, c[1] - 18 + Math.floor(k / 4) * 9);
        orchard.push({ x: q[0], y: q[1], r: round(rr(3.2, 5.1)) });
      }
      farms.push({
        id: 'farm' + farms.length,
        name: '',
        kind: 'farm',
        x: c[0],
        y: c[1],
        radius: 39,
        buildings,
        orchard,
        local: [p, c]
      });
    }
    // Exactly twelve neutral game-map labels; a mix of rural landmarks and
    // settlements. These carry no faction, ability, priority, orders, or tactics.
    const markers = [];
    const landmarkNames = ['Old Orchard', 'Willow Meadow', 'Birch Copse', 'Mill Pond'];
    const usedTowns = new Set();
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 4; x++) {
        const i = y * 4 + x;
        const c = point(((x + rr(0.33, 0.67)) * SIZE) / 4, ((y + rr(0.33, 0.67)) * SIZE) / 3);
        let name, p;
        if (i % 3 === 1) {
          const best = parcels
            .slice()
            .sort((a, b) => dist(center(a.points), c) - dist(center(b.points), c))[0];
          p = point(...center(best.points));
          name = landmarkNames[(i / 3) | 0];
        } else {
          const s = settlements
            .filter(s => !usedTowns.has(s.id))
            .sort((a, b) => dist(loc(a), c) - dist(loc(b), c))[0];
          usedTowns.add(s.id);
          p = loc(s);
          name = s.name;
        }
        markers.push({ id: String.fromCharCode(65 + i), name, x: p[0], y: p[1] });
      }
    return {
      format: 'braid-landscape',
      version: 1,
      preset: 'normandy-hinterland',
      size: SIZE,
      coordinates: 'north-west-positive-down',
      seed,
      parcels,
      hedges,
      settlements,
      farms,
      roads,
      markers
    };
  }
  // Version 2 is a separate, purely decorative geography pass. The v1
  // algorithm is kept intact so previously exported landscapes still reopen.
  function distanceToLine(p, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  }
  function generate(rawSeed = 107, version = VERSION) {
    const map = generateV1(rawSeed);
    if (version === 1) return map;
    if (version !== VERSION) throw new Error('Unknown landscape version');
    const seed = map.seed,
      rng = random(seed ^ 0x458a12b7);
    const rr = (a, b) => a + (b - a) * rng();
    const point = (x, y) => [round(clamp(x, 0, SIZE)), round(clamp(y, 0, SIZE))];
    // Shared continuous distortion: neighbouring parcels retain the same
    // boundary, but acquire soft curves and a regional mixture of shapes.
    function warp(p) {
      const [x, y] = p;
      const edge = n => Math.min(1, n / 240, (SIZE - n) / 240);
      return [
        clamp(
          x +
            edge(x) *
              (96 * (noise(seed ^ 581, x, y, 470) - 0.5) +
                62 * Math.sin(y / 410 + (seed % 17)) +
                22 * (noise(seed ^ 23, x, y, 105) - 0.5)),
          0,
          SIZE
        ),
        clamp(
          y +
            edge(y) *
              (86 * (noise(seed ^ 812, x, y, 490) - 0.5) +
                54 * Math.sin(x / 460 + (seed % 13)) +
                22 * (noise(seed ^ 63, x, y, 105) - 0.5)),
          0,
          SIZE
        )
      ];
    }
    function curve(points, closed = false) {
      const out = [];
      for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
        const a = points[i],
          b = points[(i + 1) % points.length],
          n = Math.max(1, Math.ceil(dist(a, b) / 18));
        for (let j = 0; j < n; j++)
          out.push(warp([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]));
      }
      if (!closed) out.push(warp(points[points.length - 1]));
      return out;
    }
    for (const p of map.parcels) {
      p.points = curve(p.points, true);
      p.bounds = bounds(p.points);
      const c = center(p.points);
      // Larger coherent wooded/meadow patches instead of a uniform patchwork.
      if (noise(seed ^ 827, ...c, 1150) > 0.73) p.kind = 'wood';
      if (p.kind === 'pasture' && noise(seed ^ 215, ...c, 810) < 0.31) p.kind = 'meadow';
    }
    for (const h of map.hedges) {
      h.points = curve(h.points);
      h.bounds = bounds(h.points);
      const c = center(h.points),
        q = hash(seed ^ 212, Math.round(c[0]), Math.round(c[1]));
      const region = noise(seed ^ 224, ...c, 550);
      h.kind = q < 0.18 + 0.2 * region ? 'fence' : q > 0.87 && region > 0.37 ? 'stone' : 'hedge';
    }
    // A fictional meandering water landscape, not based on a real location.
    // The tributaries meet the drawn river at its own sampled vertices.
    const waterways = [],
      ponds = [],
      bridges = [],
      lanes = [];
    const flip = rng() < 0.5;
    const coord = (a, b) => point(...(flip ? [b, a] : [a, b]));
    const mid = rr(1850, 3150),
      phase = rr(0, Math.PI * 2);
    const river = [];
    for (let i = 0; i <= 220; i++) {
      const t = i / 220,
        y = t * SIZE;
      const x =
        mid +
        490 * Math.sin(t * 5.1 + phase) +
        165 * Math.sin(t * 17 + phase * 0.7) +
        90 * Math.sin(t * 35 + phase) +
        24 * Math.sin(t * 71 + phase * 2);
      river.push(coord(x, y));
    }
    const water = (kind, points, width) => ({
      id: 'water' + waterways.length,
      kind,
      points,
      width,
      bounds: bounds(points)
    });
    waterways.push(water('river', river, round(rr(19, 32))));
    for (let i = 0; i < 5; i++) {
      const end = river[38 + i * 34 + Math.floor(rr(-9, 9))];
      const side = i % 2 === 0 ? -1 : 1;
      const e = flip ? [end[1], end[0]] : end;
      const startX = clamp(e[0] + side * rr(1000, 1700), 90, SIZE - 90);
      const startY = clamp(e[1] + rr(-950, -300), 60, SIZE - 60);
      const n = 90,
        pts = [];
      const ph = rr(0, Math.PI * 2);
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        const dx = e[0] - startX,
          dy = e[1] - startY,
          len = Math.hypot(dx, dy) || 1;
        const wiggle =
          Math.sin(t * Math.PI) *
          (145 * Math.sin(t * 8.4 + ph) + 58 * Math.sin(t * 18 + ph) + 19 * Math.sin(t * 39 + ph));
        pts.push(coord(startX + dx * t - (dy / len) * wiggle, startY + dy * t + (dx / len) * wiggle));
      }
      pts[n] = end;
      waterways.push(water('stream', pts, round(rr(4.4, 8.6))));
    }
    function waterDistance(p, padding = 0) {
      let d = Infinity;
      for (const w of waterways) {
        const pad = w.width / 2 + padding;
        if (
          p[0] < w.bounds[0] - pad - 60 ||
          p[0] > w.bounds[2] + pad + 60 ||
          p[1] < w.bounds[1] - pad - 60 ||
          p[1] > w.bounds[3] + pad + 60
        )
          continue;
        for (let i = 1; i < w.points.length; i++)
          d = Math.min(d, distanceToLine(p, w.points[i - 1], w.points[i]) - w.width / 2);
      }
      return d;
    }
    // Small, irregular pools in the meadow mosaic.
    for (let i = 0; i < 7; i++) {
      const p = river[20 + i * 28],
        c = point(p[0] + rr(-220, 220), p[1] + rr(-220, 220));
      if (
        waterDistance(c) < 35 ||
        map.roads.some(r => r.points.slice(1).some((p, j) => distanceToLine(c, r.points[j], p) < 55))
      )
        continue;
      const radius = rr(18, 38),
        pts = Array.from({ length: 30 }, (_, j) => {
          const t = (j * Math.PI * 2) / 30,
            r = radius * (0.75 + 0.18 * Math.sin(t * 3 + i) + 0.12 * Math.cos(t * 5 + i));
          return point(c[0] + Math.cos(t) * r * 1.4, c[1] + Math.sin(t) * r);
        });
      ponds.push({ id: 'pond' + ponds.length, points: pts, bounds: bounds(pts) });
    }
    for (const f of map.parcels) {
      const d = waterDistance(center(f.points), 120);
      if (d < 78 && hash(seed ^ 43, Number(f.id.slice(1)), 0) > 0.28) f.kind = 'meadow';
    }
    function wet(p, pad = 0) {
      return waterDistance(p, pad) < pad || ponds.some(w => inside(w.points, ...p));
    }
    // Do not draw roofs or orchard trees in the water texture.
    for (const s of [...map.settlements, ...map.farms]) {
      s.buildings = s.buildings.filter(b => !wet([b.x, b.y], Math.hypot(b.w, b.h) / 2 + 3));
      s.orchard = s.orchard.filter(b => !wet([b.x, b.y], b.r + 1));
    }
    function intersection(a, b, c, d) {
      const x = b[0] - a[0],
        y = b[1] - a[1],
        u = d[0] - c[0],
        v = d[1] - c[1];
      const den = x * v - y * u;
      if (Math.abs(den) < 1e-8) return null;
      const q = c[0] - a[0],
        r = c[1] - a[1],
        t = (q * v - r * u) / den,
        z = (q * y - r * x) / den;
      if (t < 0 || t > 1 || z < 0 || z > 1) return null;
      return {
        p: [a[0] + t * x, a[1] + t * y],
        angle: Math.atan2(y, x),
        cross: Math.abs(den) / (Math.hypot(x, y) * Math.hypot(u, v))
      };
    }
    // Bridge symbols align to existing decorative road artwork at water
    // intersections. There is no movement/pathfinding or collision metadata.
    for (const r of map.roads) {
      for (const w of waterways) {
        if (
          r.bounds[0] > w.bounds[2] ||
          r.bounds[2] < w.bounds[0] ||
          r.bounds[1] > w.bounds[3] ||
          r.bounds[3] < w.bounds[1]
        )
          continue;
        for (let i = 1; i < r.points.length; i++)
          for (let j = 1; j < w.points.length; j++) {
            const hit = intersection(r.points[i - 1], r.points[i], w.points[j - 1], w.points[j]);
            if (!hit || bridges.some(b => dist(hit.p, [b.x, b.y]) < Math.max(12, w.width))) continue;
            const span = w.width / Math.max(0.35, hit.cross) + 12;
            bridges.push({
              id: 'bridge' + bridges.length,
              x: hit.p[0],
              y: hit.p[1],
              angle: hit.angle,
              length: span,
              width: r.width + 2,
              kind: w.kind === 'river' ? 'stone' : 'timber'
            });
          }
      }
      // Short, discontinuous shaded banks suggest old rural lanes in the
      // overhead illustration only; terrain elevation and collision are unmodified.
      if (r.points.length > 14 && hash(seed ^ 914, Number(r.id.slice(1)), 0) > 0.4) {
        const start = Math.floor(r.points.length * 0.25),
          end = Math.floor(r.points.length * 0.73);
        const pts = r.points.slice(start, end + 1);
        lanes.push({ id: 'lane' + lanes.length, points: pts, width: r.width, bounds: bounds(pts) });
      }
    }
    return { ...map, version: VERSION, waterways, ponds, bridges, lanes };
  }
  // Compact, version-pinned landscape save: all original geography is
  // reproduced exactly by seed; the twelve editable annotations are retained.
  function snapshot(map) {
    return {
      format: map.format,
      version: map.version,
      preset: map.preset,
      size: map.size,
      seed: map.seed,
      markers: map.markers.map(({ id, name, x, y }) => ({ id, name, x, y }))
    };
  }
  function restore(raw) {
    if (
      !raw ||
      raw.format !== 'braid-landscape' ||
      ![1, VERSION].includes(raw.version) ||
      raw.preset !== 'normandy-hinterland' ||
      raw.size !== SIZE ||
      !Array.isArray(raw.markers) ||
      raw.markers.length !== 12
    )
      throw new Error('Choose a Normandy Hinterland landscape, version 1 or 2.');
    const map = generate(raw.seed, raw.version);
    raw.markers.forEach((m, i) => {
      if (
        !m ||
        m.id !== map.markers[i].id ||
        typeof m.name !== 'string' ||
        !m.name.trim() ||
        m.name.length > 50 ||
        !Number.isFinite(m.x) ||
        !Number.isFinite(m.y) ||
        m.x < 0 ||
        m.y < 0 ||
        m.x > SIZE ||
        m.y > SIZE
      )
        throw new Error('Invalid landscape marker ' + (i + 1) + '.');
    });
    map.edited = JSON.stringify(map.markers) !== JSON.stringify(raw.markers);
    map.markers = raw.markers.map(({ id, name, x, y }) => ({ id, name, x, y }));
    return map;
  }
  return Object.freeze({
    SIZE,
    VERSION,
    generate,
    snapshot,
    restore,
    bounds,
    inside,
    center,
    hash,
    random,
    noise
  });
});
