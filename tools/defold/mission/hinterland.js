// Fictional landscape authoring. No live World state or simulation RNG.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidHinterland = factory();
})(globalThis, function () {
  'use strict';
  const SIZE = 5000,
    VERSION = 3;
  const sizes = [1000, 2000, 3000, 4000, 5000];
  const defaults = {
    size: 5000,
    settlement: 'normal',
    woodland: 'normal',
    water: 'normal',
    count: 0,
    region: 'normandy',
    season: 'summer',
    light: 'noon',
    weather: 'clear'
  };
  const density = ['low', 'normal', 'high'];
  const extras = { layout: 'country', bases: 'off', trenches: 'off', defenses: 'off' };
  const sides = ['off', 'allies', 'axis', 'both'];
  const choices = {
    layout: ['country', 'city', 'port', 'beach', 'wasteland'],
    bases: sides,
    trenches: sides,
    defenses: sides,
    size: sizes,
    settlement: density,
    woodland: density,
    water: density,
    count: Array.from({ length: 13 }, (_, i) => i),
    region: ['normandy', 'ardennes', 'tuscany', 'polders', 'desert'],
    season: ['summer', 'spring', 'autumn', 'winter'],
    light: ['noon', 'dawn', 'sunset', 'dusk', 'night'],
    weather: ['clear', 'overcast', 'mist', 'rain', 'storm', 'snow']
  };
  function settings(input = {}, strict = false) {
    const result = {};
    for (const key of Object.keys(defaults)) {
      const value = Object.hasOwn(input, key) ? input[key] : strict ? undefined : defaults[key];
      if (!choices[key].includes(value)) throw new Error('Invalid landscape setting: ' + key);
      result[key] = value;
    }
    for (const [key, fallback] of Object.entries(extras)) {
      const value = Object.hasOwn(input, key) ? input[key] : fallback;
      if (!choices[key].includes(value)) throw Error('Invalid landscape setting: ' + key);
      result[key] = value;
    }
    return result;
  }
  const markerCount = o => o.count || [3, 5, 7, 9, 12][o.size / 1000 - 1];
  const amount = (key, low, medium, high) => (key === 'low' ? low : key === 'high' ? high : medium);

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
  // Fictional names and land-use profiles. Geometry and names share the
  // seed, but none of the lighting or weather choices consume its draws.
  const regions = {
    normandy: { cells: 33, bend: 1, border: 0.84, flow: 1 },
    ardennes: {
      cells: 28,
      bend: 1.12,
      border: 0.53,
      flow: 0.81,
      roots: ['Bois', 'Roche', 'Val', 'Hêtre', 'Pré', 'Clos'],
      ends: ['de la Fagne', 'des Rocs', 'du Cerf', 'des Sources', 'de la Haye', 'des Hauts']
    },
    tuscany: {
      cells: 30,
      bend: 0.86,
      border: 0.63,
      flow: 0.68,
      roots: ['Poggio', 'Borgo', 'Colle', 'Monte', 'Casale', 'Piano'],
      ends: ['del Sole', 'dei Pini', 'delle Viti', 'del Sasso', 'del Lago', 'degli Olivi']
    },
    polders: {
      cells: 35,
      bend: 0.14,
      border: 0.33,
      flow: 1.12,
      roots: ['West', 'Oost', 'Zuid', 'Noord', 'Groen', 'Hoog'],
      ends: ['dijk', 'veen', 'dam', 'meer', 'waard', 'brug']
    },
    desert: {
      cells: 23,
      bend: 0.7,
      border: 0.11,
      flow: 0.46,
      roots: ['Bir', 'Aïn', 'Dar', 'Sidi', 'Ras', 'Ksar'],
      ends: ['el Rimal', 'al Qamar', 'el Hamra', 'el Ain', 'es Safra', 'en Nakhil']
    }
  };
  function siteName(profile, i, french) {
    if (!profile.roots) return french;
    return profile.roots[i % 6] + (profile === regions.polders ? '' : ' ') + profile.ends[Math.floor(i / 6)];
  }
  function generateV1(rawSeed = 107, options = defaults) {
    const SIZE = options.size,
      km = SIZE / 1000,
      profile = regions[options.region],
      N = Math.round((profile.cells * km) / 5),
      CELL = SIZE / N;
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
        const count =
          options.region === 'polders' ? 1 : rng() < 0.15 ? 0 : compact > 0.53 && rng() < 0.42 ? 2 : 1;
        for (let j = 0; j < count; j++) {
          const xx = (x + 0.5 + (options.region === 'polders' ? 0 : rr(-0.46, 0.46))) * CELL;
          const yy = (y + 0.5 + (options.region === 'polders' ? 0 : rr(-0.46, 0.46))) * CELL;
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
      // Shared stagger-free dike strips with gently wandering banks.
      if (options.region === 'polders') {
        const strip = (n, axis) =>
          n === 0 || n === N ? n * CELL : (n + 0.27 * (hash(seed, axis, n) - 0.5)) * CELL;
        const a = strip(cx, 1),
          b = strip(cx + 1, 1),
          c = strip(cy, 2),
          d = strip(cy + 1, 2);
        poly = [
          [a, c],
          [b, c],
          [b, d],
          [a, d]
        ];
      } else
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
        if (rng() > profile.border) continue;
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
    const side = Math.max(1, km + amount(options.settlement, -1, 0, 1));
    const across = km === 1 ? amount(options.settlement, 1, 2, 2) : side;
    const down = km === 1 ? amount(options.settlement, 1, 1, 2) : side;
    for (let y = 0; y < down; y++)
      for (let x = 0; x < across; x++) {
        const i = y * across + x;
        const sitePos = (i, num) => {
          const cell = SIZE / num,
            jitter = Math.min(0.34, 0.5 - 130 / cell);
          return (i + 0.5 + rr(-jitter, jitter)) * cell;
        };
        const c = point(sitePos(x, across), sitePos(y, down));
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
          name: siteName(
            profile,
            (i + (seed % 36)) % 36,
            shuffled[i % shuffled.length] + (i >= shuffled.length ? ' Haute' : '')
          ),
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
    if (settlements.length >= 8)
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
  // The optional v5 layers are authored scenery and spawn anchors. They have
  // their own random stream and never change a legacy countryside snapshot.
  function shorelineY(map, x) {
    const { size, seed, options } = map;
    if (options.layout === 'port') return size * 0.29;
    return (
      size * (0.24 + 0.035 * Math.sin((x * 9) / size + seed) + 0.036 * (noise(seed ^ 391, x, 0, 175) - 0.5))
    );
  }
  function cityPlan(map, port, rng) {
    const { size: S, seed, options: o } = map;
    map.settlements = [];
    map.farms = [];
    map.hedges = [];
    map.waterways = [];
    map.bridges = [];
    map.lanes = [];
    map.ponds = [];
    map.roads = [];
    map.parcels = [];
    const top = port ? shorelineY(map, 0) + 16 : 0;
    const cols = Math.max(7, Math.round(S / amount(o.settlement, 166, 140, 115)));
    const rows = Math.max(5, Math.round((S - top) / amount(o.settlement, 154, 126, 106)));
    const split = Math.floor(cols * (0.4 + 0.2 * rng()));
    // Shared junctions produce gently skewed blocks with distinct neighbourhoods.
    const step = (i, n) => (i === 0 || i === n ? i : i + (rng() - 0.5) * 0.22);
    const xs = Array.from({ length: cols + 1 }, (_, i) => (S * step(i, cols)) / cols);
    const ys = Array.from({ length: rows + 1 }, (_, i) => top + ((S - top) * step(i, rows)) / rows);
    const grid = ys.map((y, j) =>
      xs.map((x, i) => [
        i === 0 || i === cols ? x : x + (noise(seed ^ 172, x, y, 432) - 0.5) * 74,
        j === 0 || j === rows ? y : y + (noise(seed ^ 862, x, y, 390) - 0.5) * 67
      ])
    );
    const road = (points, width) =>
      map.roads.push({ id: 'r' + map.roads.length, points, width, bounds: bounds(points) });
    for (let i = 1; i < cols; i++)
      road(
        grid.map(row => row[i]),
        i % 4 === 0 ? 14 : 8
      );
    if (!port) {
      const points = [];
      for (let j = 0; j < rows; j++) {
        const a = center([grid[j][split], grid[j][split + 1]]),
          b = center([grid[j + 1][split], grid[j + 1][split + 1]]);
        for (let k = 0; k < 10; k++)
          points.push([a[0] + ((b[0] - a[0]) * k) / 10, a[1] + ((b[1] - a[1]) * k) / 10]);
      }
      points.push(center([grid[rows][split], grid[rows][split + 1]]));
      map.waterways.push({
        id: 'water0',
        points,
        bounds: bounds(points),
        width: amount(o.water, 18, 28, 36),
        kind: 'river'
      });
    }
    for (let j = port ? 0 : 1; j < rows; j++) {
      const row = grid[j],
        width = j % 3 === 0 ? 14 : 9;
      if (port || j % 3 === 1) {
        road(row, width);
        if (!port) {
          const a = row[split],
            b = row[split + 1],
            [x, y] = center([a, b]);
          map.bridges.push({
            id: 'bridge' + map.bridges.length,
            x,
            y,
            angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
            length: map.waterways[0].width * 1.45 + 12,
            width: width + 2,
            kind: 'stone'
          });
        }
      } else {
        road(row.slice(0, split + 1), width);
        road(row.slice(split + 1), width);
      }
    }
    map.blocks = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (!port && i === split) continue;
        const points = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
        const [x, y] = center(points);
        const kind =
          port && j === 0
            ? 'warehouse'
            : (i + 2 * j) % 13 === 3
              ? 'square'
              : rng() < amount(o.woodland, 0.04, 0.1, 0.2)
                ? 'park'
                : 'housing';
        map.blocks.push({ x, y, points, bounds: bounds(points), kind, seed: Math.floor(rng() * 0xffffffff) });
      }
    if (port) {
      map.docks = [];
      for (let i = 1; i < cols; i++) {
        const x = grid[0][i][0],
          y = top - 16,
          length = Math.min(y - 28, 54 + rng() * 113);
        map.docks.push({ x, y, length, width: i % 3 ? 12 : 22 });
      }
    }
  }
  function landscapeLayers(map, o) {
    const { size: S, seed } = map;
    const rng = random((seed ^ 0x518f71) >>> 0),
      layout = o.layout;
    const port = layout === 'port',
      beach = layout === 'beach',
      waste = layout === 'wasteland';
    map.version = 5;
    map.options = o;
    if (layout === 'city' || port) cityPlan(map, port, rng);
    if (port || beach) {
      map.coast = Array.from({ length: S / 5 + 1 }, (_, i) => [i * 5, shorelineY(map, i * 5)]);
      if (beach) {
        // Cut inland routes at the dunes. Keep distinct surviving runs
        // separate so a road never takes a shortcut across an inlet.
        function segments(lines, pad) {
          const pieces = [];
          for (const line of lines) {
            let points = [];
            function flush() {
              if (points.length >= 2)
                pieces.push({ ...line, id: line.id + '-' + pieces.length, points, bounds: bounds(points) });
              points = [];
            }
            for (const p of line.points) {
              if (p[1] >= shorelineY(map, p[0]) + pad) points.push(p);
              else flush();
            }
            flush();
          }
          return pieces;
        }
        map.roads = segments(map.roads, 28);
        map.lanes = segments(map.lanes, 36);
        map.hedges = segments(map.hedges, Math.min(S * 0.078, 113) + 13);
        map.waterways = segments(map.waterways, -8);
        const inland = s => s.y > shorelineY(map, s.x) + Math.min(125, S * 0.093) + s.radius;
        map.settlements = map.settlements.filter(inland);
        map.farms = map.farms.filter(inland);
        map.ponds = map.ponds.filter(p => {
          const [x, y] = center(p.points);
          return y > shorelineY(map, x) + 150;
        });
        map.bridges = map.bridges.filter(b => b.y > shorelineY(map, b.x) + 35 + b.length / 2);
      }
    }
    if (waste) {
      map.hedges = map.hedges.filter(() => rng() < 0.11);
      map.farms = [];
      map.settlements = [];
      for (const p of map.parcels) {
        p.kind = 'soil';
        p.tone *= 0.45;
      }
      map.scars = [];
      for (let i = 0; i < (S * S) / 3400; i++) {
        const x = 30 + rng() * (S - 60),
          y = 30 + rng() * (S - 60);
        if (noise(seed ^ 791, x, y, 175) + rng() * 0.4 > 0.42)
          map.scars.push({ x, y, r: 3 + rng() * 10, angle: rng() * 6.28 });
      }
    }
    function dry(x, y, r) {
      if (x < r || x > S - r || y < r || y > S - r) return false;
      if (map.coast && y < shorelineY(map, x) + r + (beach ? 25 : 0)) return false;
      for (const w of map.waterways) {
        if (x < w.bounds[0] - r - w.width || x > w.bounds[2] + r + w.width) continue;
        for (let i = 1; i < w.points.length; i++)
          if (distanceToLine([x, y], w.points[i - 1], w.points[i]) < r + w.width * 0.76 + 4) return false;
      }
      return !map.ponds.some(p => {
        const c = center(p.points);
        return dist(c, [x, y]) < r + Math.max(...p.points.map(q => dist(q, c))) + 4;
      });
    }
    map.camps = [];
    map.spawns = [];
    for (const side of ['allies', 'axis']) {
      const rng = random((seed ^ (side === 'allies' ? 8476 : 9751)) >>> 0);
      const enabled = k => o[k] === 'both' || o[k] === side;
      const base = enabled('bases'),
        trenches = enabled('trenches'),
        defenses = enabled('defenses');
      if (!base && !trenches && !defenses) continue;
      const west = side === 'allies',
        home = west ? 0.16 : 0.84;
      const available =
        map.blocks ||
        Array.from({ length: 110 }, () => ({
          x: S * (home + (rng() - 0.5) * 0.21),
          y: S * (0.1 + rng() * 0.8)
        }));
      let best,
        score = Infinity;
      for (const p of available) {
        const { x, y } = p;
        if (
          Math.abs(x / S - home) > 0.25 ||
          !dry(x, y, 67) ||
          map.camps.some(c => dist([x, y], [c.x, c.y]) < 155)
        )
          continue;
        if (beach && y < shorelineY(map, x) + 190) continue;
        let cost = Math.abs(x / S - home) * 3 + Math.abs(y / S - 0.54) + rng() * 0.21;
        if (map.blocks) {
          if (p.kind === 'warehouse') continue;
          const room = Math.min(...p.points.map((q, i) => distanceToLine([x, y], q, p.points[(i + 1) % 4])));
          cost += Math.max(0, 58 - room) * 0.08;
        } else {
          if ([...map.settlements, ...map.farms].some(s => Math.hypot(x - s.x, y - s.y) < s.radius + 64))
            cost += 6;
          let near = Infinity;
          for (const road of map.roads) {
            if (
              x < road.bounds[0] - 200 ||
              x > road.bounds[2] + 200 ||
              y < road.bounds[1] - 200 ||
              y > road.bounds[3] + 200
            )
              continue;
            for (let i = 1; i < road.points.length; i++)
              near = Math.min(near, distanceToLine([x, y], road.points[i - 1], road.points[i]));
          }
          cost += near < 61 ? 3 : Math.min(1.5, (near - 61) * 0.009);
        }
        if (cost < score) {
          score = cost;
          best = p;
        }
      }
      if (!best) throw Error('No dry camp space on this seed. Try another seed.');
      const { x, y } = best;
      const size = map.blocks
        ? Math.min(
            1,
            (Math.min(...best.points.map((q, i) => distanceToLine([x, y], q, best.points[(i + 1) % 4]))) -
              10) /
              60
          )
        : 1;
      if (map.blocks) best.kind = 'camp';
      const camp = { x, y, side, base, trenches, defenses, size };
      if (map.blocks && base) {
        // A gate in the last row opens onto the street above the block.
        const south = best.points[2][1] < S;
        const [a, b] = south ? best.points.slice(2) : best.points.slice(0, 2);
        const t = (x - a[0]) / (b[0] - a[0]);
        camp.angle = south ? 0 : Math.PI;
        camp.drive = [x, a[1] + t * (b[1] - a[1])];
      }
      if (!map.blocks && base) {
        let nearest = Infinity;
        for (const r of map.roads)
          for (const point of r.points) {
            const [px, py] = point,
              dx = px - x,
              dy = py - y,
              d = Math.hypot(dx, dy);
            if (
              d < nearest &&
              d < 320 &&
              d > 55 &&
              [0.28, 0.5, 0.76].every(t => dry(x + dx * t, y + dy * t, 5))
            ) {
              nearest = d;
              camp.drive = point;
              camp.angle = Math.atan2(dy, dx) - Math.PI / 2;
            }
          }
      }
      map.camps.push(camp);
      if (base) map.spawns.push({ side, x, y });
    }
    const away = (x, y, r) => map.camps.every(c => Math.hypot(c.x - x, c.y - y) > r + 62 * c.size);
    if (map.camps.length) {
      for (const s of [...map.settlements, ...map.farms]) {
        s.buildings = s.buildings.filter(b => away(b.x, b.y, 23));
        s.orchard = s.orchard.filter(b => away(b.x, b.y, 10));
      }
    }
    if (waste)
      map.scars = map.scars.filter(
        p =>
          away(p.x, p.y, p.r) &&
          dry(p.x, p.y, p.r) &&
          !map.roads.some(road => {
            if (
              p.x < road.bounds[0] - 25 ||
              p.x > road.bounds[2] + 25 ||
              p.y < road.bounds[1] - 25 ||
              p.y > road.bounds[3] + 25
            )
              return false;
            for (let i = 1; i < road.points.length; i++)
              if (distanceToLine([p.x, p.y], road.points[i - 1], road.points[i]) < p.r + road.width / 2)
                return true;
            return false;
          })
      );
    const labels = {
      city: ['Market', 'Boulevard', 'Old Quarter', 'Civic Square'],
      port: ['Quayside', 'Warehouse', 'Customs', 'Dock Street'],
      beach: ['Dunes', 'Beach Road', 'Headland', 'Shore Path'],
      wasteland: ['Hollow', 'Broken Road', 'Old Farm', 'Ash Field']
    };
    const positions = map.blocks
      ? map.blocks.filter(b => b.kind !== 'camp').map(b => [b.x, b.kind === 'warehouse' ? b.y - 32 : b.y])
      : [];
    if (beach)
      for (let i = 0; i < 12; i++) {
        const x = (S * (i + 0.5)) / 12;
        positions.push([x, shorelineY(map, x) + 49]);
      }
    if (!map.blocks)
      for (let i = 0; i < 160; i++) positions.push([S * (0.05 + 0.9 * rng()), S * (0.06 + 0.88 * rng())]);
    const pool = positions.filter(([x, y]) => dry(x, y, 9) && away(x, y, 12));
    const used = [];
    for (const [i, m] of map.markers.entries()) {
      if (
        !map.blocks &&
        !waste &&
        (!beach || i > 1) &&
        dry(m.x, m.y, 2) &&
        away(m.x, m.y, 10) &&
        used.every(p => dist(p, [m.x, m.y]) > 55)
      ) {
        used.push([m.x, m.y]);
        continue;
      }
      let pick,
        top = -Infinity;
      for (const p of pool) {
        const d = used.reduce((a, q) => Math.min(a, dist(p, q)), S);
        const bonus =
          beach && i < 2 && p[1] < shorelineY(map, p[0]) + 65
            ? S
            : port && i < 2 && p[1] < S * 0.29 + 170
              ? S
              : 0;
        const value = d * (0.8 + rng() * 0.2) + bonus;
        if (d > 50 && value > top) {
          top = value;
          pick = p;
        }
      }
      if (!pick) throw Error('Not enough dry marker positions.');
      used.push(pick);
      [m.x, m.y] = pick;
      m.name = (labels[layout] || ['Clearing'])[i % (labels[layout]?.length || 1)] + ' ' + m.id;
    }
    return map;
  }
  // Existing callers retain v3. Configurable previews use a separate v4 contract.
  function create(seed = 107, input = {}) {
    const options = settings(input);
    // Built-up layouts own the street grid. Skip rural Voronoi parcels,
    // orchards and village routing rather than allocating and discarding them.
    if (options.layout === 'city' || options.layout === 'port') {
      const map = {
        format: 'braid-landscape',
        preset: 'normandy-hinterland',
        size: options.size,
        coordinates: 'north-west-positive-down',
        seed: uint(seed),
        markers: Array.from({ length: markerCount(options) }, (_, i) => ({ id: String.fromCharCode(65 + i) }))
      };
      return landscapeLayers(map, options);
    }
    const legacy = Object.fromEntries(Object.keys(defaults).map(k => [k, options[k]]));
    const map = generate(seed, 4, legacy);
    return Object.keys(extras).some(k => options[k] !== extras[k]) ? landscapeLayers(map, options) : map;
  }
  function generate(rawSeed = 107, version = VERSION, options = defaults) {
    const SIZE = options.size,
      factor = SIZE / 5000,
      profile = regions[options.region];
    const map = generateV1(rawSeed, options);
    if (version === 4) map.options = options;
    if (version === 1) return map;
    if (version !== 2 && version !== VERSION && version !== 4) throw new Error('Unknown landscape version');
    const seed = map.seed,
      rng = random(seed ^ 0x458a12b7);
    const rr = (a, b) => a + (b - a) * rng();
    const point = (x, y) => [round(clamp(x, 0, SIZE)), round(clamp(y, 0, SIZE))];
    // Shared continuous distortion: neighbouring parcels retain the same
    // boundary, but acquire soft curves and a regional mixture of shapes.
    function warp(p) {
      const [x, y] = p;
      const edge = n => (options.region === 'polders' ? 0.12 : 1) * Math.min(1, n / 240, (SIZE - n) / 240);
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
    for (const p of map.parcels) {
      const c = center(p.points),
        n = noise(seed ^ 281, ...c, 450),
        k = hash(seed, c[0] | 0, c[1] | 0);
      if (options.region === 'ardennes' && n > 0.43) p.kind = 'wood';
      if (options.region === 'tuscany')
        p.kind = n > 0.76 ? 'wood' : k < 0.37 ? 'wheat' : k < 0.62 ? 'soil' : 'pasture';
      if (options.region === 'polders')
        p.kind = n > 0.8 ? 'wood' : k < 0.21 ? 'soil' : k < 0.33 ? 'wheat' : 'pasture';
      if (options.region === 'desert') p.kind = k < 0.77 ? 'soil' : k < 0.82 ? 'wood' : 'pasture';
    }
    if (options.woodland !== 'normal')
      for (const p of map.parcels) {
        const t = noise(seed ^ 835, ...center(p.points), 290);
        if (options.woodland === 'high' && t > 0.54) p.kind = 'wood';
        if (options.woodland === 'low' && p.kind === 'wood' && t < 0.69) p.kind = 'pasture';
      }
    for (const h of map.hedges) {
      h.points = curve(h.points);
      h.bounds = bounds(h.points);
      const c = center(h.points),
        q = hash(seed ^ 212, Math.round(c[0]), Math.round(c[1]));
      const region = noise(seed ^ 224, ...c, 550);
      h.kind = q < 0.18 + 0.2 * region ? 'fence' : q > 0.87 && region > 0.37 ? 'stone' : 'hedge';
    }
    for (const h of map.hedges) {
      const q = hash(seed ^ 145, Number(h.id.slice(1)), 0);
      if (options.region === 'tuscany' || options.region === 'desert') h.kind = q < 0.77 ? 'stone' : 'hedge';
      if (options.region === 'polders') h.kind = q < 0.87 ? 'fence' : 'hedge';
    }
    // A fictional meandering water landscape, not based on a real location.
    // The tributaries meet the drawn river at its own sampled vertices.
    const waterways = [],
      ponds = [],
      bridges = [],
      lanes = [];
    const flip = rng() < 0.5;
    const coord = (a, b) => point(...(flip ? [b, a] : [a, b]));
    const mid = rr(1850, 3150) * factor,
      phase = rr(0, Math.PI * 2);
    const river = [];
    for (let i = 0; i <= 220; i++) {
      const t = i / 220,
        y = t * SIZE;
      const x =
        mid +
        factor *
          profile.bend *
          (490 * Math.sin(t * 5.1 + phase) +
            165 * Math.sin(t * 17 + phase * 0.7) +
            90 * Math.sin(t * 35 + phase) +
            24 * Math.sin(t * 71 + phase * 2));
      river.push(coord(x, y));
    }
    const water = (kind, points, width) => ({
      id: 'water' + waterways.length,
      kind,
      points,
      width,
      bounds: bounds(points)
    });
    waterways.push(water('river', river, round(rr(19, 32) * profile.flow)));
    const tributaries = amount(
      options.water,
      0,
      options.region === 'desert' ? 0 : SIZE / 1000,
      SIZE / 1000 + 2
    );
    for (let i = 0; i < tributaries; i++) {
      const end = river[Math.round(38 + (i * 136) / Math.max(1, tributaries - 1)) + Math.floor(rr(-9, 9))];
      const side = i % 2 === 0 ? -1 : 1;
      const e = flip ? [end[1], end[0]] : end;
      const startX = clamp(e[0] + side * rr(1000, 1700) * factor, 90, SIZE - 90);
      const startY = clamp(e[1] + rr(-950, -300) * factor, 60, SIZE - 60);
      const n = 90,
        pts = [];
      const ph = rr(0, Math.PI * 2);
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        const dx = e[0] - startX,
          dy = e[1] - startY,
          len = Math.hypot(dx, dy) || 1;
        const wiggle =
          factor *
          profile.bend *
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
    if (version === 2)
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
    if (version >= 3) return finishLandscape({ ...map, version, waterways, ponds, bridges, lanes });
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
    return { ...map, version, waterways, ponds, bridges, lanes };
  }
  // v3. Use the old seeded parcel mosaic and town graph as a sketch.
  // The waterways now control final street alignments and building sites.
  function finishLandscape(map) {
    const {
      seed,
      settlements,
      waterways,
      ponds,
      roads,
      bridges,
      lanes,
      size: SIZE,
      options = defaults
    } = map;
    const pondLimit = amount(
      options.water,
      0,
      Math.ceil(6 * (SIZE / 5000) ** 2),
      Math.ceil(10 * (SIZE / 5000) ** 2) + 1
    );
    const loc = s => [s.x, s.y];
    const xy = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const shift = (p, angle, d) => [p[0] + Math.cos(angle) * d, p[1] + Math.sin(angle) * d];
    const within = (p, r = 0) => p.every(v => v >= r && v <= SIZE - r);
    const distance = (p, points) => {
      let d = Infinity;
      for (let i = 1; i < points.length; i++) d = Math.min(d, distanceToLine(p, points[i - 1], points[i]));
      return d;
    };
    // A local index over conservative river envelopes. Every road stroke
    // outside a bridge must fit on dry land, including on a tight bend.
    const cells = new Map(),
      key = (x, y) => x + y * 128;
    function reserve(a, b, r) {
      for (
        let y = Math.floor((Math.min(a[1], b[1]) - r - 120) / 100);
        y <= Math.floor((Math.max(a[1], b[1]) + r + 120) / 100);
        y++
      )
        for (
          let x = Math.floor((Math.min(a[0], b[0]) - r - 120) / 100);
          x <= Math.floor((Math.max(a[0], b[0]) + r + 120) / 100);
          x++
        ) {
          const k = key(x, y);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push({ a, b, r });
        }
    }
    for (const w of waterways)
      for (let i = 1; i < w.points.length; i++) reserve(w.points[i - 1], w.points[i], w.width * 0.84 + 2);
    const clearance = p => {
      let d = Infinity;
      for (const { a, b, r } of cells.get(key(Math.floor(p[0] / 100), Math.floor(p[1] / 100))) || [])
        d = Math.min(d, distanceToLine(p, a, b) - r);
      return d;
    };
    // Leave an open shore for a path and a small mill yard.
    ponds.length = 0;
    for (let i = 0; i < 24 && ponds.length < pondLimit; i++) {
      const a = waterways[0].points[14 + ((i * 57) % 191)],
        phase = hash(seed ^ 239, i, 7) * Math.PI * 2;
      const c = shift(a, phase, 165 + hash(seed, i, 56) * 230);
      if (!within(c, 125) || clearance(c) < 95 || ponds.some(p => dist(center(p.points), c) < 340)) continue;
      const size = 23 + hash(seed, i, 92) * 16;
      const points = Array.from({ length: 48 }, (_, j) => {
        const t = (j * Math.PI) / 24,
          r = size * (0.88 + 0.13 * Math.sin(3 * t + phase) + 0.09 * Math.cos(5 * t + i));
        return [c[0] + Math.cos(t) * r * 1.32, c[1] + Math.sin(t) * r];
      });
      ponds.push({ id: 'pond' + ponds.length, points, bounds: bounds(points) });
      reserve(c, c, size * 1.48 + 2);
    }
    for (const s of settlements) {
      const old = loc(s);
      let c = old;
      for (let i = 0; clearance(c) < 95 || !within(c, 120); i++) {
        if (i > 1400) throw new Error('No dry village site for ' + s.name);
        c = shift(old, i * 2.39996, 14 * Math.sqrt(i + 1));
      }
      s.x = c[0];
      s.y = c[1];
    }

    // Only curves that meet a water envelope need redrawing. A temporary
    // 20 m drawing grid guides these curves between dry strokes and a few
    // shared perpendicular crossings. Nothing here enters the game world.
    const step = 20,
      n = SIZE / step + 1,
      total = n * n;
    const pos = i => [(i % n) * step, Math.floor(i / n) * step];
    const grid = p => Math.round(p[0] / step) + Math.round(p[1] / step) * n;
    const dry = new Uint8Array(total);
    for (let i = 0; i < total; i++) dry[i] = clearance(pos(i)) > 25;
    const spans = new Map(),
      abutments = new Set();
    for (const w of waterways) {
      const pts = w.points;
      let last = null;
      for (let i = 4; i < pts.length - 4; i++) {
        const c = pts[i],
          a = pts[i - 1],
          b = pts[i + 1];
        if (!within(c, 105) || (last && dist(last, c) < (w.kind === 'river' ? 435 : 320))) continue;
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
        const half = w.width * 0.84 + 9;
        const ends = [-1, 1].map(sign => shift(c, angle, sign * half));
        const joins = [-1, 1].map(sign => grid(shift(c, angle, sign * (half + 36))));
        if (ends.some(p => clearance(p) < 6) || joins.some(j => !dry[j] || spans.has(j))) continue;
        const bridge = {
          x: c[0],
          y: c[1],
          angle,
          length: half * 2,
          width: 11,
          kind: w.kind === 'river' ? 'stone' : 'timber'
        };
        for (const k of [0, 1])
          spans.set(joins[k], { to: joins[1 - k], bridge, ends: [ends[k], ends[1 - k]] });
        last = c;
      }
    }
    const cost = new Float64Array(total),
      previous = new Int32Array(total);
    // Bounded best-first search, following the original hand-drawn bends
    // where possible. Curve corners are rounded on dry ground only.
    function reink(stroke) {
      const start = grid(stroke[0]),
        goal = grid(stroke.at(-1)),
        end = pos(goal);
      const queue = [];
      const penalty = new Float32Array(total).fill(1);
      for (const [x, y] of stroke) {
        for (
          let iy = Math.max(0, Math.floor((y - 175) / step));
          iy <= Math.min(n - 1, (y + 175) / step);
          iy++
        )
          for (
            let ix = Math.max(0, Math.floor((x - 175) / step));
            ix <= Math.min(n - 1, (x + 175) / step);
            ix++
          ) {
            const j = iy * n + ix;
            penalty[j] = Math.min(penalty[j], Math.sqrt((x - ix * step) ** 2 + (y - iy * step) ** 2) / 175);
          }
      }
      cost.fill(Infinity);
      function push(i, d, prev) {
        if (cost[i] <= d) return;
        cost[i] = d;
        previous[i] = prev;
        const weight = d + dist(pos(i), end);
        let j = queue.length;
        while (j > 0 && queue[(j - 1) >> 1].weight > weight) {
          queue[j] = queue[(j - 1) >> 1];
          j = (j - 1) >> 1;
        }
        queue[j] = { i, d, weight };
      }
      push(start, 0, -1);
      while (queue.length) {
        const { i, d } = queue[0],
          tail = queue.pop();
        if (queue.length) {
          let j = 0;
          while (j * 2 + 1 < queue.length) {
            let child = j * 2 + 1;
            if (queue[child + 1]?.weight < queue[child].weight) child++;
            if (tail.weight <= queue[child].weight) break;
            queue[j] = queue[child];
            j = child;
          }
          queue[j] = tail;
        }
        if (i === goal) break;
        if (d > cost[i]) continue;
        const span = spans.get(i);
        if (span) push(span.to, d + dist(pos(i), pos(span.to)) + 32, i);
        for (const delta of [-n - 1, -n, 1 - n, -1, 1, n - 1, n, n + 1]) {
          const j = i + delta;
          if (!dry[j] || Math.abs((j % n) - (i % n)) > 1 || cost[j] <= d + step) continue;
          const length = delta === 1 || delta === -1 || Math.abs(delta) === n ? step : Math.SQRT2 * step;
          if (cost[j] > d + length) push(j, d + length * (1 + penalty[j]), i);
        }
      }
      if (!Number.isFinite(cost[goal])) throw new Error('No dry road alignment.');
      const chain = [];
      for (let i = goal; i !== -1; i = previous[i]) chain.push(i);
      chain.reverse();
      const out = [];
      function smooth(line) {
        for (let pass = 0; pass < 3; pass++) {
          const next = [line[0]];
          for (let i = 1; i < line.length - 1; i++) {
            const [a, b, c] = [line[i - 1], line[i], line[i + 1]];
            const p = xy(xy(a, c, 0.5), b, 0.5);
            next.push(clearance(p) > 24 ? p : b);
          }
          next.push(line.at(-1));
          line = next;
        }
        out.push(...line);
      }
      let part = [stroke[0]];
      for (let k = 0; k < chain.length; k++) {
        const j = chain[k],
          s = spans.get(j);
        if (k && k < chain.length - 1) part.push(pos(j));
        if (s && s.to === chain[k + 1]) {
          smooth(part);
          if (!bridges.includes(s.bridge)) {
            s.bridge.id = 'bridge' + bridges.length;
            bridges.push(s.bridge);
          }
          for (const p of s.ends) abutments.add(p);
          out.push(...s.ends);
          part = [];
        }
      }
      part.push(stroke.at(-1));
      smooth(part);
      return out;
    }
    const towns = new Map(settlements.map(s => [s.id, s]));
    for (const r of roads) {
      const p = r.points,
        a = loc(towns.get(r.from)),
        b = towns.has(r.to) ? loc(towns.get(r.to)) : p.at(-1);
      if (!towns.has(r.to) && !dry[grid(b)]) {
        const axis = b[0] === 0 || b[0] === SIZE ? 1 : 0,
          initial = b[axis];
        for (let i = 1; !dry[grid(b)] && i < 2 * n; i++)
          b[axis] = clamp(initial + Math.ceil(i / 2) * (i % 2 ? step : -step), 0, SIZE);
      }
      for (let i = 1; i < p.length - 1; i++) {
        const t = i / (p.length - 1);
        p[i] = p[i].map((z, j) => clamp(z + (a[j] - p[0][j]) * (1 - t) + (b[j] - p.at(-1)[j]) * t, 0, SIZE));
      }
      p[0] = a;
      p[p.length - 1] = b;
      if (p.some((q, i) => clearance(q) < 24 + (i ? dist(p[i - 1], q) : 0))) r.points = reink(p);
      // Soften kinks on the approach without drifting either deck end.
      const curve = [r.points[0]];
      for (let i = 1; i < r.points.length - 1; i++) {
        const p = r.points[i],
          left = r.points[i - 1],
          right = r.points[i + 1];
        const u = dist(left, p),
          v = dist(p, right);
        if (abutments.has(p) || u < 2 || v < 2 || dist(left, right) > 0.996 * (u + v)) {
          curve.push(p);
          continue;
        }
        const start = xy(p, left, Math.min(0.44, 16 / u)),
          end = xy(p, right, Math.min(0.44, 16 / v));
        const fillet = [0, 0.25, 0.5, 0.75, 1].map(t => xy(xy(start, p, t), xy(p, end, t), t));
        if (fillet.every(p => clearance(p) > 13)) curve.push(...fillet);
        else curve.push(p);
      }
      curve.push(r.points.at(-1));
      r.points = curve;
      r.bounds = bounds(r.points);
      // Stop shaded banks before a junction or water. Do not overprint a deck.
      let pts = [];
      const flush = () => {
        if (pts.length >= 5 && dist(pts[0], pts.at(-1)) > 100)
          lanes.push({ id: 'lane' + lanes.length, points: pts, width: r.width, bounds: bounds(pts) });
        pts = [];
      };
      if (hash(seed ^ 914, Number(r.id.slice(1)), 0) > 0.28) {
        for (const q of r.points) {
          if (dist(q, a) > 140 && dist(q, b) > 140 && clearance(q) > 45) pts.push(q);
          else flush();
        }
        flush();
      }
    }
    // Finish field use after the water and road layers. Turn furrows
    // with the long side of each holding and soften wet lowlands.
    for (const f of map.parcels) {
      const p = center(f.points);
      if (clearance(p) < 58) f.kind = 'meadow';
      if (
        options.region === 'desert' &&
        clearance(p) > 45 &&
        !(f.kind === 'wood' && options.woodland === 'high')
      )
        f.kind = 'soil';
      if (
        options.region === 'desert' &&
        clearance(p) <= 45 &&
        options.woodland !== 'low' &&
        hash(seed, 17, Number(f.id.slice(1))) < 0.22
      )
        f.kind = 'wood';
      const box = f.bounds;
      if (f.kind === 'wheat' || f.kind === 'soil') {
        f.angle =
          (box[2] - box[0] > box[3] - box[1] ? Math.PI / 2 : 0) + 0.6 * (noise(seed ^ 129, ...p, 380) - 0.5);
      }
    }
    const nearRoad = (p, r) =>
      roads.some(
        o =>
          p[0] >= o.bounds[0] - r &&
          p[0] <= o.bounds[2] + r &&
          p[1] >= o.bounds[1] - r &&
          p[1] <= o.bounds[3] + r &&
          distance(p, o.points) < r
      );
    const farmSites = [];
    for (const farm of map.farms) {
      const old = loc(farm);
      let best = Infinity,
        anchor;
      for (const r of roads)
        for (const p of r.points) {
          const d = dist(old, p);
          if (
            d < best &&
            d < 170 &&
            clearance(p) > 85 &&
            within(p, 105) &&
            settlements.every(s => dist(p, loc(s)) > s.radius + 105)
          ) {
            anchor = p;
            best = d;
          }
        }
      if (!anchor) continue;
      const angle = Math.atan2(old[1] - anchor[1], old[0] - anchor[0]);
      const c = shift(anchor, angle, 54);
      if (farmSites.some(s => dist(c, loc(s)) < 130) || nearRoad(c, 24)) continue;
      farm.x = c[0];
      farm.y = c[1];
      farm.local = [anchor, c];
      farmSites.push(farm);
    }
    map.farms = farmSites;
    const sites = [...settlements, ...map.farms];
    for (const [i, s] of sites.entries()) {
      const c = loc(s);
      const farm = i >= settlements.length;
      const angle = farm
        ? Math.atan2(s.y - s.local[0][1], s.x - s.local[0][0])
        : Math.atan2(s.local[2][1] - s.local[0][1], s.local[2][0] - s.local[0][0]);
      if (!farm) {
        const arm = sign => {
          let d = s.radius * 0.85;
          while (d > 25 && clearance(shift(c, angle, sign * d)) < 35) d -= 8;
          return shift(c, angle, sign * d);
        };
        s.local = [arm(-1), c, arm(1)];
      }
      // Front doors face the street. Large villages have a church, a
      // market frontage and a second row of cottages behind their gardens.
      for (const [j, b] of s.buildings.entries()) {
        const side = j % 2 ? 1 : -1,
          row = Math.floor(j / 12),
          col = Math.floor((j % 12) / 2);
        const along =
          (col - (Math.min(6, Math.ceil(s.buildings.length / 2)) - 1) / 2) * 36 +
          (hash(seed, i, j) - 0.5) * 7;
        const p = shift(
          shift(c, angle, along),
          angle + (side * Math.PI) / 2,
          26 + row * 36 + hash(seed ^ 117, i, j) * 6
        );
        b.x = clamp(p[0], 20, SIZE - 20);
        b.y = clamp(p[1], 20, SIZE - 20);
        b.angle = angle + (side > 0 ? Math.PI : 0) + (hash(seed ^ 118, i, j) - 0.5) * 0.18;
        if (options.region === 'tuscany' || options.region === 'desert') b.roof = 'clay';
        if (options.region === 'ardennes' && j % 5 !== 0) b.roof = 'slate';
        if (options.region === 'polders' && j % 4 === 0) b.roof = 'tin';
        if (s.kind === 'village' && j === 4 && options.region !== 'desert')
          Object.assign(b, { role: 'church', w: 23, h: 12, roof: 'slate' });
        else if (s.kind === 'village' && [5, 6, 7].includes(j)) b.role = 'market';
        else b.role = hash(seed ^ 19, i, j) > 0.55 ? 'garden' : 'cottage';
      }
      s.orchard = [];
      // Reserve whole groves on adjoining land, out of the lots and lanes.
      for (let k = 0; k < 22; k++) {
        const a = angle + k * 2.39996,
          q = shift(c, a, s.radius + 95 + k * 3);
        if (
          !within(q, 50) ||
          clearance(q) < 62 ||
          nearRoad(q, 67) ||
          sites.some(o => o !== s && dist(q, loc(o)) < o.radius + 95)
        )
          continue;
        for (let j = 0; j < (s.kind === 'farm' ? 12 : 24); j++) {
          const t = shift(shift(q, a, ((j % 6) - 2.5) * 9), a + Math.PI / 2, (Math.floor(j / 6) - 1.5) * 10);
          s.orchard.push({ x: t[0], y: t[1], r: 3.7 + hash(seed ^ 121, i, j) * 1.4 });
        }
        const parcel = map.parcels.find(f => inside(f.points, ...q));
        if (parcel) parcel.kind = 'pasture';
        break;
      }
    }
    // Anchor labels to final features. Choose spread-out candidates with
    // seed jitter, then assign A–L in a consistent north-to-south order.
    const selected = [],
      target = markerCount(options);
    function choose(name, options) {
      if (selected.length >= target) return;
      let best,
        score = -1;
      for (const [j, p] of options.entries()) {
        if (!within(p, 90) || (name !== 'Mill Pond' && clearance(p) < 3)) continue;
        const gap = selected.length ? Math.min(...selected.map(m => dist(p, loc(m)))) : 1000;
        if (gap < 1) continue;
        const value = gap * (0.8 + 0.4 * hash(seed ^ 46, selected.length, j));
        if (value > score) {
          best = p;
          score = value;
        }
      }
      if (best)
        selected.push({
          name: name || settlements.find(s => s.x === best[0] && s.y === best[1]).name,
          x: best[0],
          y: best[1]
        });
    }
    choose(
      'Mill Pond',
      ponds.map(p => {
        const edge = p.points[0];
        return [edge[0] + 15, edge[1]];
      })
    );
    choose(
      'Old Orchard',
      sites.filter(s => s.orchard.length).map(s => loc(s.orchard[7]))
    );
    for (const [name, kind] of [
      ['Willow Meadow', 'meadow'],
      ['Birch Copse', 'wood']
    ]) {
      choose(
        name,
        map.parcels
          .filter(f => f.kind === kind)
          .map(f => center(f.points))
          .filter(p => !nearRoad(p, 38) && sites.every(s => dist(p, loc(s)) > s.radius + 50))
      );
    }
    // Keep settlement markers on small maps even when four rural sights exist.
    if (target <= 4 && selected.length === target) selected.pop();
    for (let i = 0; i < settlements.length && selected.length < target; i++) {
      const n = selected.length;
      choose(null, settlements.filter(s => !selected.some(m => s.name === m.name)).map(loc));
      if (n === selected.length) break;
    }
    if (selected.length < target) {
      // Very small oasis maps may have fewer parcels than markers.
      const fields = map.parcels.map(f => center(f.points));
      for (let y = 100; y < SIZE; y += 150) for (let x = 100; x < SIZE; x += 150) fields.push([x, y]);
      for (let i = 0; i < target && selected.length < target; i++) choose('Field ' + (i + 1), fields);
      if (selected.length < target) throw new Error('Too few dry sites for these markers.');
    }
    if (options.region === 'desert')
      for (const m of selected) {
        if (m.name === 'Mill Pond') m.name = 'Oasis Pool';
        if (m.name === 'Willow Meadow') m.name = 'Irrigated Garden';
        if (m.name === 'Birch Copse') m.name = 'Shelter Grove';
      }
    map.markers = selected
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((m, i) => ({ id: String.fromCharCode(65 + i), ...m }));
    return map;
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
      ...(map.version === 4
        ? { options: Object.fromEntries(Object.keys(defaults).map(k => [k, map.options[k]])) }
        : {}),
      ...(map.version === 5
        ? {
            options: settings(map.options, true),
            spawns: map.spawns.map(({ side, x, y }) => ({ side, x, y }))
          }
        : {}),
      markers: map.markers.map(({ id, name, x, y }) => ({ id, name, x, y }))
    };
  }
  function restore(raw) {
    if (raw?.version === 5 && Object.keys(extras).some(k => !Object.hasOwn(raw.options || {}, k)))
      throw Error('Missing landscape layer settings.');
    const config = raw?.version >= 4 ? settings(raw.options ?? {}, true) : defaults;
    if (
      !raw ||
      raw.format !== 'braid-landscape' ||
      ![1, 2, VERSION, 4, 5].includes(raw.version) ||
      !Number.isInteger(raw.seed) ||
      raw.preset !== 'normandy-hinterland' ||
      raw.size !== config.size ||
      !Array.isArray(raw.markers) ||
      raw.markers.length !== markerCount(config)
    )
      throw new Error('Choose a valid Hinterland landscape (versions 1–5).');
    const map = raw.version >= 4 ? create(raw.seed, config) : generate(raw.seed, raw.version);
    if (
      map.version !== raw.version ||
      (map.version === 5 &&
        (!Array.isArray(raw.spawns) ||
          raw.spawns.length !== map.spawns.length ||
          map.spawns.some(
            ({ side, x, y }, i) =>
              raw.spawns[i]?.side !== side || raw.spawns[i].x !== x || raw.spawns[i].y !== y
          )))
    )
      throw Error('Invalid landscape layout or spawn anchors.');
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
        m.x > map.size ||
        m.y > map.size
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
    create,
    settings,
    choices,
    markerCount,
    shorelineY,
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
