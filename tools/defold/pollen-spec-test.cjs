// The hedges' pollen: the spec a retained, GPU-drawn pollen has to meet (the held slice, Sol's #905 design, gate plan
// in Sonnet's #905 comment 8019313958), pinned BEFORE the slice so its shader is written against a tested model.
// pollen-model.cjs is that model. Checks, with no shader and no flag:
//  1. The model is the Lab's own climate.air: every mote of every one of metropolitan's 23 tall hedges, at times that
//     span the phase wrap, summer and autumn, and at sunset (rays and glints drawn first, per hedge, then its
//     pollen); none in rain, storm, snow or winter; none under 2 px a metre (5 with detail=mobile); and in reduced
//     motion (still) the Lab draws t = 0, as fx.lua's smoke does.
//  2. The model is what the bundle sends today (flag off): the pollen vertices of fx.j, in order, are the model's
//     motes within the packet's centimetre and 0.001 alpha; what remains at sunset is the 669 ray and glint
//     vertices, each hedge's rays directly before its pollen (the order a one-mesh pollen would change), none at noon.
//  3. Float32: a shader that has each mote's phase baked in is within 0.002 m at battle time 1,200; a shader that
//     computes the Lab's random() in float32 is wrong for most motes (so the phases are made in Lua, in doubles).
//  4. Drawing all 23 hedges, not only those in the Lab's window, changes no pixel: a mote strays at most 9.2 m from
//     its hedge, and the window's margin is 10 m.
//  5. The hedge list does not change in a battle, and its descriptor is small and once.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');
const { createBattle } = require('../../braid/world.js');
const P = require('./pollen-model.cjs');

// ---- the Lab's climate.js, its air drawn on a canvas that records what it fills ----------------------------------
function lab(query, { reduced = false } = {}) {
  const env = vm.createContext({
    URLSearchParams,
    location: { search: '?terrainArt=normandy&' + query },
    matchMedia: q => ({ matches: reduced && q.includes('reduced-motion') }),
    document: { createElement: () => createCanvas(1, 1) },
    Image: function () {
      return createCanvas(1, 1);
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../braid/climate.js'), 'utf8'), env);
  return env.BraidClimate;
}
// What air fills, in metres (z up), by kind: pollen (the two solid pollen colours), ray (linear gradient triangles),
// glint (radial gradient squares of the sun's glint), other (smoke, embers, fountain, dust: not this model's).
function recorded(climate, map, t, ppm = 10) {
  const fills = [];
  let alpha = 1,
    fill = null;
  const xy = (x, z) => [x * ppm, -z * ppm];
  const g = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    stroke() {},
    fill() {
      if (fill && fill.kind === 'linear') fills.push({ kind: 'ray' });
    },
    set globalAlpha(v) {
      alpha = v;
    },
    get globalAlpha() {
      return alpha;
    },
    set fillStyle(v) {
      fill = v;
    },
    set strokeStyle(v) {},
    set lineWidth(v) {},
    createLinearGradient() {
      return { kind: 'linear', addColorStop() {} };
    },
    createRadialGradient() {
      const o = { kind: 'radial', stops: [], addColorStop: (_, c) => o.stops.push(c) };
      return o;
    },
    fillRect(x, y, w, h) {
      if (fill === P.COLOR.summer || fill === P.COLOR.autumn)
        fills.push({
          kind: 'pollen',
          x0: x / ppm,
          x1: (x + w) / ppm,
          top: -y / ppm,
          bottom: -(y + h) / ppm,
          a: alpha,
          color: fill
        });
      else if (fill && fill.kind === 'radial' && fill.stops[0] === '#fff6b8bb') fills.push({ kind: 'glint' });
      else fills.push({ kind: 'other' });
    }
  };
  const R = 270 / 1; // a window far larger than the map, so no hedge is culled
  climate.air(g, xy, { x0: -20, z1: 520, w: 540 * ppm, h: 540 * ppm, ppm }, map, t);
  return fills;
}
const battle = createBattle({ scenario: 'metropolitan', seed: 7, destruction: true });
const T = battle.terrain;
const hedges = P.emitters(T.features);
assert.equal(hedges.length, 23, 'metropolitan has 23 tall hedges');
const near = (a, b, tol, what) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (${Math.abs(a - b)})`);

// ---- 1. the model is the Lab's air ------------------------------------------------------------------------------
const TIMES = [0, 0.05, 1.7, 5.5, 5.56, 13.3, 59.99, 61, 250.4, 600, 1200, 1234.5];
let motes = 0;
for (const [query, season] of [
  ['', 'summer'],
  ['season=autumn', 'autumn'],
  ['light=sunset&weather=clear', 'summer'],
  ['light=dawn&weather=clear', 'summer'],
  ['weather=mist', 'summer']
]) {
  const climate = lab(query);
  for (const t of TIMES) {
    const pollen = recorded(climate, T, t).filter(f => f.kind === 'pollen');
    const model = P.all(T.features, t, { season });
    assert.equal(
      pollen.length,
      model.length,
      `${query} t ${t}: ${pollen.length} motes drawn, model ${model.length}`
    );
    pollen.forEach((f, n) => {
      const m = model[n];
      assert.equal(f.color, m.color);
      for (const q of ['x0', 'x1', 'top', 'bottom', 'a'])
        near(f[q], m[q], 1e-9, `${query} t ${t} mote ${n} ${q}`);
    });
    motes += pollen.length;
  }
}
for (const [query, season, weather] of [
  ['weather=rain', 'summer', 'rain'],
  ['weather=storm', 'summer', 'storm'],
  ['weather=snow', 'summer', 'snow'],
  ['season=winter', 'winter', 'clear']
]) {
  assert.equal(P.drawn({ season, weather }), false);
  assert.equal(
    recorded(lab(query), T, 3.3).filter(f => f.kind === 'pollen').length,
    0,
    query + ': no pollen'
  );
}
assert.equal(P.drawn({}), true);
// Under the px a metre cut: nothing drawn at all (the Lab's air returns first), at 2 and at 5 on a phone's detail.
for (const [query, mobile, ppm, expect] of [
  ['', false, 1.9, 0],
  ['', false, 2.1, 253],
  ['detail=mobile', true, 4.9, 0],
  ['detail=mobile', true, 5.1, 253]
]) {
  const n = recorded(lab(query), T, 3.3, ppm).filter(f => f.kind === 'pollen').length;
  assert.equal(n, expect, `${query || 'default'} at ${ppm} px a metre`);
  assert.equal(P.drawn({ ppm, mobile }), expect > 0);
}
// Reduced motion: the Lab's air runs at t = 0, whatever the battle's time.
{
  const still = lab('', { reduced: true }),
    moving = lab('');
  const a = recorded(still, T, 500).filter(f => f.kind === 'pollen'),
    b = recorded(moving, T, 0).filter(f => f.kind === 'pollen'),
    m = P.all(T.features, 500, { still: true });
  assert.equal(a.length, 253);
  a.forEach((f, n) => {
    for (const q of ['x0', 'x1', 'top', 'bottom', 'a']) {
      near(f[q], b[n][q], 1e-12, 'still is t = 0 ' + q);
      near(f[q], m[n][q], 1e-9, 'model still ' + q);
    }
  });
}
// At sunset and dawn each hedge's rays and glint come first and its pollen straight after (climate.air's order).
{
  const seq = recorded(lab('light=sunset&weather=clear'), T, 3.3).filter(f => f.kind !== 'other');
  const shape = seq
    .map(f => (f.kind === 'pollen' ? 'P' : 'R'))
    .join('')
    .replace(/R+/g, 'R')
    .replace(/P+/g, 'P');
  assert.equal(shape, 'RP'.repeat(23), 'sunset: rays then pollen, hedge by hedge');
  assert.equal(seq.filter(f => f.kind === 'pollen').length, 253);
}
console.log(
  `pollen: the model is climate.air: ${motes} motes at ${TIMES.length} times (summer, autumn, sunset, dawn, mist); none in rain, storm, snow, winter; the 2 and 5 px cuts; still is t = 0`
);

// ---- 2. the model is what the bundle sends today -----------------------------------------------------------------
const { bundle, roleBooks } = require('./live.cjs');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const VIEW = {
  cx: 250,
  cz: 250,
  s: 10.9,
  rot: 0,
  ax: 512,
  ay: 307,
  x0: -307,
  y0: 0,
  x1: 1331,
  y1: 1024,
  reach: 110,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  grenadeArt: true,
  gore: true,
  airGpu: true,
  dustGpu: true
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
function bundleJ(scenery, season) {
  const opts = {
    ...require('./export.cjs').labOptions(),
    scenario: 'metropolitan',
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true,
    ...(scenery ? { scenery } : {})
  };
  const tick = vm.runInThisContext(bundle(opts, { sheets, atlases }))('{}');
  const frames = [];
  for (let i = 0; i < 12; i++) {
    const f = JSON.parse(
      tick(
        JSON.stringify({
          pl: { now: i * 100 },
          views: 0,
          packet: 2,
          fogReuse: true,
          fogEach: true,
          fog: 0,
          view: VIEW
        })
      )
    );
    if (i) frames.push(f);
  }
  return frames.map(f => {
    const v = [];
    for (const rec of (f.fx && f.fx.j) || []) {
      assert.equal(rec[0], 4, 'fx.j is packed flat colour');
      for (let n = 1; n + 5 < rec.length; n += 6)
        v.push({ x: rec[n], z: rec[n + 1], c: rec.slice(n + 2, n + 5), a: rec[n + 5] });
    }
    return { time: f.time, v };
  });
}
// climate.air's window for the game's view (fx.js labView): reach round the centre, 10 m margin.
const x0 = VIEW.cx - VIEW.reach,
  z1 = VIEW.cz + VIEW.reach,
  span = 2 * VIEW.reach;
const inWindow = f =>
  f.x >= x0 - P.MARGIN && f.x <= x0 + span + P.MARGIN && f.z <= z1 + P.MARGIN && f.z >= z1 - span - P.MARGIN;
const visible = hedges.filter(inWindow);
assert.equal(visible.length, 9, "nine tall hedges in the payload budget's view");
let checked = 0;
for (const [label, scenery, season, rays] of [
  ['noon', null, 'summer', 0],
  ['autumn', { season: 'autumn' }, 'autumn', 0],
  ['sunset', { light: 'sunset', weather: 'clear' }, 'summer', 669]
]) {
  for (const { time, v } of bundleJ(scenery, season)) {
    const tone = rgb(P.COLOR[season === 'autumn' ? 'autumn' : 'summer']);
    const isPollen = q => q.c.every((c, n) => Math.abs(c - tone[n]) < 0.0011);
    const pollen = v.filter(isPollen),
      rest = v.filter(q => !isPollen(q));
    assert.equal(pollen.length, 9 * P.MOTES * 6, `${label}: pollen vertices`);
    assert.equal(rest.length, rays, `${label}: ray and glint vertices`);
    // In order: hedge by hedge, mote by mote, six vertices a rectangle.
    const model = P.all(visible, time, { season });
    model.forEach((m, n) => {
      const six = pollen.slice(n * 6, n * 6 + 6);
      const xs = six.map(q => q.x),
        zs = six.map(q => q.z);
      near(Math.min(...xs), m.x0, 0.00501, `${label} mote ${n} x0`);
      near(Math.max(...xs), m.x1, 0.00501, `${label} mote ${n} x1`);
      near(Math.max(...zs), m.top, 0.00501, `${label} mote ${n} top`);
      near(Math.min(...zs), m.bottom, 0.00501, `${label} mote ${n} bottom`);
      for (const q of six) near(q.a, m.a, 0.00051, `${label} mote ${n} alpha`);
    });
    if (rays) {
      // Each visible hedge's ray and glint vertices, then its 66 pollen vertices.
      const kinds = v
        .map(q => (isPollen(q) ? 'P' : 'R'))
        .join('')
        .replace(/R+/g, 'R')
        .replace(/P+/g, 'P');
      assert.equal(kinds, 'RP'.repeat(9), "sunset: the hedge-by-hedge order of today's fx.j");
    }
    checked += model.length;
  }
}
console.log(
  `pollen: the bundle's fx.j today is the model: ${checked} motes in 3 climates (centimetre, 0.001 alpha); at sunset 669 ray and glint vertices, each hedge's before its pollen; none at noon`
);

// ---- 3. float32 --------------------------------------------------------------------------------------------------
{
  let worstPos = 0,
    worstAlpha = 0;
  for (const t of [0, 1.7, 59.99, 600, 1200, 1234.5])
    for (const f of hedges)
      for (let i = 0; i < P.MOTES; i++) {
        const a = P.mote(f, i, t),
          b = P.mote(f, i, t, { f32: true });
        worstPos = Math.max(worstPos, Math.abs(a.x0 - b.x0), Math.abs(a.top - b.top));
        worstAlpha = Math.max(worstAlpha, Math.abs(a.a - b.a));
      }
  assert.ok(worstPos < 0.002, 'float32 position error with baked phases: ' + worstPos);
  assert.ok(worstAlpha < 0.002, 'float32 alpha error with baked phases: ' + worstAlpha);
  // The Lab's random() in float32: its argument alone (up to 28,000 rad) loses 1e-3 rad, which the 43,758 multiplier
  // makes a whole turn: the phase is not a shader's to compute.
  const f32 = n => {
    const arg = Math.fround(Math.fround(n * 78.233) + 4.35);
    const v = Math.fround(Math.sin(arg) * 43758.5453);
    return v - Math.floor(v);
  };
  let wrong = 0,
    all = 0;
  for (const f of hedges)
    for (let i = 0; i < P.MOTES; i++) {
      all++;
      const d = Math.abs(f32(f.x + i) - P.random(f.x + i));
      if (Math.min(d, 1 - d) > 0.05) wrong++;
    }
  assert.ok(
    wrong / all > 0.5,
    `random() in float32 is expected to be unusable; wrong by over 0.05 for ${wrong} of ${all}`
  );
  console.log(
    `pollen: baked phases in float32 at battle time 1,234 s: position within ${worstPos.toExponential(1)} m, alpha ${worstAlpha.toExponential(1)}; random() in float32 is wrong for ${wrong} of ${all} motes: bake the phases in Lua`
  );
}

// ---- 4. drawing every hedge changes no pixel ---------------------------------------------------------------------
{
  const worst = { east: 0, west: 0, north: 0, south: 0 };
  for (const season of ['summer', 'autumn'])
    for (const f of hedges)
      for (let i = 0; i < P.MOTES; i++)
        for (let g = 0; g <= 1000; g++) {
          // every phase k, and sin(i + t) at both ends of its range
          for (const w of [-1, 1]) {
            const d = P.SIZE[season];
            const dx = (g / 1000) * 7 + Math.sin(i) * 2,
              dz = (g / 1000) * 5 + w * 0.5;
            worst.east = Math.max(worst.east, dx + d);
            worst.west = Math.max(worst.west, -dx);
            worst.south = Math.max(worst.south, dz + P.HEIGHT * d);
            worst.north = Math.max(worst.north, -dz);
          }
        }
  const bound = P.stray('autumn');
  for (const k of Object.keys(worst))
    assert.ok(worst[k] <= bound[k] + 1e-9, `${k}: ${worst[k]} within ${bound[k]}`);
  assert.ok(
    Math.max(bound.east, bound.west, bound.north, bound.south) < P.MARGIN,
    'a mote stays inside the 10 m margin'
  );
  // A hedge outside the Lab's window (past its margin) has no mote on the window: sampled over windows and times.
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let outside = 0;
  for (let n = 0; n < 4000; n++) {
    const reach = 15 + rnd() * 140,
      cx = rnd() * 500,
      cz = rnd() * 500,
      t = rnd() * 1300;
    const win = { x0: cx - reach, x1: cx + reach, z0: cz - reach, z1: cz + reach };
    for (const f of hedges) {
      if (
        f.x >= win.x0 - P.MARGIN &&
        f.x <= win.x1 + P.MARGIN &&
        f.z <= win.z1 + P.MARGIN &&
        f.z >= win.z0 - P.MARGIN
      )
        continue;
      outside++;
      for (let i = 0; i < P.MOTES; i++) {
        const m = P.mote(f, i, t, { season: 'autumn' });
        assert.ok(
          m.x1 < win.x0 || m.x0 > win.x1 || m.top < win.z0 || m.bottom > win.z1,
          `an outside hedge's mote lies on the window (hedge ${f.x}, ${f.z})`
        );
      }
    }
  }
  console.log(
    `pollen: a mote strays at most ${Math.max(bound.east, bound.south).toFixed(2)} m of the 10 m margin (every phase, both ends of the wobble); ${outside} outside-hedge samples: none reaches the window`
  );
}

// ---- 5. the hedge list, and what a retained descriptor costs -------------------------------------------------------
{
  const before = JSON.stringify(hedges.map(f => [f.x, f.z, f.h]));
  for (let i = 0; i < 100; i++) battle.step();
  assert.equal(
    JSON.stringify(P.emitters(battle.terrain.features).map(f => [f.x, f.z, f.h])),
    before,
    'the tall hedges do not change in a battle'
  );
  const r2 = v => Math.round(v * 100) / 100;
  const full = JSON.stringify(hedges.map((f, i) => [i, f.x, f.z])).length,
    cm = JSON.stringify(hedges.map((f, i) => [i, r2(f.x), r2(f.z)])).length;
  assert.ok(
    cm < 512 && full < 1024,
    `a descriptor for 23 hedges: ${cm} bytes at a centimetre, ${full} in full`
  );
  assert.equal(hedges.length * P.MOTES * 6, 1518, 'the mesh a retained pollen builds: 1,518 vertices');
  console.log(
    `pollen: 23 hedges do not change over 100 ticks of battle; descriptor ${cm} bytes at a centimetre (${full} full), mesh 1,518 vertices`
  );
}

// ---- 6. the phone census counts what is in view (Sol's note on #1113) ------------------------------------------------
// fxj-census.cjs --phone peeks at the bundle once a man. With keepSame the bundle sends a layer equal to the one it last
// made as a marker (fx.j undefined), which reads as an empty layer, so a man who sees the hedges the one before him saw
// counted none. The count here is checked against the hedges themselves, not against another reading of the bundle.
{
  const C = require('./fxj-census.cjs');
  // (the Lab's window: x0 = cx - reach, z1 = cz + reach, a square of 2 reach: x in [cx - r, cx + r], z in [cz - r, cz + r])
  const win = (m, f) =>
    f.x >= m.x - 45 - P.MARGIN &&
    f.x <= m.x + 45 + P.MARGIN &&
    f.z <= m.z + 45 + P.MARGIN &&
    f.z >= m.z - 45 - P.MARGIN;
  const census = C.phoneCensus(null, [300, 600]);
  let men = 0,
    withAny = 0;
  for (const { battleSeconds, men: list } of census)
    for (const m of list) {
      const inView = hedges.filter(f => win(m, f)).length;
      assert.equal(
        m.vertices,
        inView * P.MOTES * 6,
        `battle ${battleSeconds} s, man at ${m.x.toFixed(1)}, ${m.z.toFixed(1)}: ${inView} hedges in view`
      );
      assert.equal(m.kb > 0.1, inView > 0, `battle ${battleSeconds} s: has-any follows the hedges in view`);
      men++;
      if (inView) withAny++;
    }
  assert.ok(
    withAny >= 2 && withAny < men,
    `the cells have men with and without hedges in view (${withAny} of ${men})`
  );
  // The mistake itself, so the guard cannot pass for the wrong reason: two peeks at one view, with keepSame, the second is
  // a marker; with the census's view it is the whole layer again.
  const tick = C.make(null);
  tick(JSON.stringify({ pl: { now: 0, next: true, id: 'us-s0-m1' }, ...C.REQUEST, views: 0, view: C.VIEW }));
  const at = hedges[0];
  const peek = view =>
    JSON.parse(tick(JSON.stringify({ pl: { now: 0 }, peek: true, ...C.REQUEST, views: 0, view }))).fx;
  const kept = { ...C.phoneView(at.x, at.z), keepSame: true };
  const first = peek(kept),
    second = peek(kept);
  assert.ok(first.j && first.j.length, "the first peek has the hedge's layer");
  assert.equal(second.j, undefined, 'with keepSame the second, identical peek is a marker, not a layer');
  assert.equal(second.sm && second.sm.j, 1);
  const fixed = [peek(C.phoneView(at.x, at.z)), peek(C.phoneView(at.x, at.z))];
  assert.deepEqual(fixed[0].j, fixed[1].j, 'the census view gives the layer every time');
  assert.ok(fixed[1].j.length > 0);
  console.log(
    `pollen: the phone census counts hedges in view exactly (${men} man-views, ${withAny} with pollen in view); keepSame would have read an identical second peek as empty`
  );
}
