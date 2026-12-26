// The desert's dust: the spec a GPU-drawn dust has to meet (the #905 slice), pinned BEFORE the slice (dust-model.cjs is the model).
// No shader, no flag. Checks:
//  1. The model is the Lab's own climate.air on the North Africa map: every puff of every cell of five windows (the whole
//     map, the game's desktop view, a phone's, and two unaligned ones), at twelve battle times through the drift's wrap;
//     none in rain, storm, snow, winter, reduced motion (the Lab draws NO dust then, not dust at t = 0), none under the
//     2 px a metre cut (5 with detail=mobile), none on another map.
//  2. The model is what the bundle sends today: fx.x's puffs, 36 vertices each, in the Lab's order, centre and alpha
//     within the packet's centimetre and 0.001.
//  3. Float32: random() is unusable in a shader for these cells (its argument reaches a million radians); with the two phases
//     of each cell baked, float32 is within 0.002 m at battle time 1,200 s. The phases of the whole map's grid are a few KB.
//  4. The Lab's window: the cells it skips lie outside the window except for ONE band: a puff skipped above the window's top
//     edge reaches up to 8 m into it. Not a bug to fix; a fact a full-grid GPU draw must either replicate (draw only the
//     Lab's cells) or show invisible. For the game's two views the screen never sees that band when upright.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');
const { createBattle } = require('../../braid/world.js');
const D = require('./dust-model.cjs');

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
// What air fills as dust (a radial gradient from #ffdfad), in metres, z up: centre, radius, alpha, the square.
function recorded(climate, map, t, view) {
  const fills = [];
  let alpha = 1,
    fill = null;
  const s = view.ppm;
  const xy = (x, z) => [x * s, -z * s];
  const g = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    stroke() {},
    fill() {},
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
      return { addColorStop() {} };
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const o = { cx: x1 / s, cz: -y1 / s, r: r1 / s, stops: [], addColorStop: (_, c) => o.stops.push(c) };
      return o;
    },
    fillRect(x, y, w, h) {
      if (fill && fill.stops && fill.stops[0] === D.COLOR)
        fills.push({ x: fill.cx, z: fill.cz, r: fill.r, a: alpha, rect: [x / s, -y / s, w / s, h / s] });
    }
  };
  climate.air(g, xy, view, map, t);
  return fills;
}
const near = (a, b, tol, what) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (${Math.abs(a - b)})`);

const battle = createBattle({ scenario: 'desert', seed: 7, destruction: true });
const T = battle.terrain;
assert.equal(T.scenery.region, 'desert', 'the desert map has the desert region');
const win = (x0, z1, w, ppm = 10.9) => ({ x0, z1, w: w * ppm, h: w * ppm, ppm });
const VIEWS = {
  'the whole map': { x0: -30, z1: 530, w: 560 * 10, h: 560 * 10, ppm: 10 },
  'the desktop view (110 m reach over the town)': win(140, 360, 220),
  'a phone view (45 m)': win(205, 295, 90),
  'unaligned 1': win(137.3, 212.9, 91.7),
  'unaligned 2': win(311.77, 77.31, 160.2, 7)
};

// ---- 1. the model is the Lab's air ---------------------------------------------------------------------------------------
const TIMES = [0, 0.05, 1.7, 7.4, 7.41, 13.3, 59.99, 61, 250.4, 600, 1200, 1234.5];
let puffs = 0;
{
  const climate = lab('');
  for (const [name, view] of Object.entries(VIEWS))
    for (const t of TIMES) {
      const rec = recorded(climate, T, t, view),
        model = D.all(view, t);
      assert.equal(
        rec.length,
        model.length,
        `${name} t ${t}: ${rec.length} puffs drawn, model ${model.length}`
      );
      rec.forEach((f, n) => {
        const m = model[n];
        near(f.x, m.x, 1e-9, `${name} t ${t} puff ${n} x`);
        near(f.z, m.z, 1e-9, `${name} t ${t} puff ${n} z`);
        near(f.r, D.RADIUS, 1e-9, 'radius');
        near(f.a, m.a, 1e-9, `${name} t ${t} puff ${n} alpha`);
        near(f.rect[2], 2 * D.RADIUS, 1e-9, 'the square is 16 m');
        near(f.rect[0], m.x - D.RADIUS, 1e-9, 'the square is centred');
      });
      puffs += rec.length;
    }
}
for (const [query, opts, reason] of [
  ['weather=rain', { weather: 'rain' }, 'rain'],
  ['weather=storm', { weather: 'storm' }, 'storm'],
  ['weather=snow', { weather: 'snow' }, 'snow'],
  ['season=winter', { season: 'winter' }, 'winter']
]) {
  assert.equal(D.drawn(opts), false);
  assert.equal(
    recorded(lab(query), T, 3.3, VIEWS['the desktop view (110 m reach over the town)']).length,
    0,
    reason + ': no dust'
  );
}
// Reduced motion: the Lab draws no dust at all (unlike the hedges' pollen, which it holds at t = 0).
assert.equal(D.drawn({ reduced: true }), false);
assert.equal(
  recorded(lab('', { reduced: true }), T, 3.3, VIEWS['the desktop view (110 m reach over the town)']).length,
  0,
  'reduced motion: no dust'
);
for (const [query, mobile, ppm, expect] of [
  ['', false, 1.9, 0],
  ['', false, 2.1, true],
  ['detail=mobile', true, 4.9, 0],
  ['detail=mobile', true, 5.1, true]
]) {
  const n = recorded(lab(query), T, 3.3, win(205, 295, 90, ppm)).length;
  assert.equal(n > 0, !!expect, `${query || 'default'} at ${ppm} px a metre: ${n} puffs`);
  assert.equal(D.drawn({ ppm, mobile }), !!expect);
}
{
  const m = createBattle({ scenario: 'metropolitan', seed: 7 }).terrain;
  assert.equal(
    recorded(lab(''), m, 3.3, VIEWS['the desktop view (110 m reach over the town)']).length,
    0,
    'no dust on another map'
  );
  assert.equal(D.drawn({ region: 'city' }), false);
}
console.log(
  `dust: the model is climate.air: ${puffs} puffs in 5 windows at ${TIMES.length} times; none in rain, storm, snow, winter, reduced motion, under 2 px a metre (5 on mobile), or on another map`
);

// ---- 2. the model is what the bundle sends today -------------------------------------------------------------------------
const { bundle, roleBooks } = require('./live.cjs');
const C = require('./fxj-census.cjs');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
{
  const opts = {
    ...require('./export.cjs').labOptions(),
    scenario: 'desert',
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
  const tick = vm.runInThisContext(bundle(opts, { sheets, atlases }))('{}');
  const V = C.VIEW;
  const view = {
    x0: V.cx - V.reach,
    z1: V.cz + V.reach,
    w: 2 * V.reach * V.s,
    h: 2 * V.reach * V.s,
    ppm: V.s
  }; // fx.js labView
  let checked = 0;
  for (let i = 0; i < 12; i++) {
    const f = JSON.parse(
      tick(
        JSON.stringify({
          pl: { now: i * 100, ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}) },
          ...C.REQUEST,
          view: { ...V, dustGpu: undefined } // ?dustGpu=0: the dust in fx.x, as the packet sent it before the GPU drew it
        })
      )
    );
    if (i === 0) continue;
    const x = (f.fx && f.fx.x) || [];
    assert.equal(x.length, 1, 'fx.x is one packed record');
    const rec = x[0];
    assert.equal(rec[0], 4);
    const v = [];
    for (let n = 1; n + 5 < rec.length; n += 6) v.push({ x: rec[n], z: rec[n + 1], a: rec[n + 5] });
    const model = D.all(view, f.time);
    assert.equal(v.length, model.length * D.VERTICES, `${model.length} puffs of ${D.VERTICES} vertices`);
    model.forEach((m, n) => {
      const block = v.slice(n * D.VERTICES, (n + 1) * D.VERTICES);
      const xs = block.map(q => q.x),
        zs = block.map(q => q.z);
      near((Math.min(...xs) + Math.max(...xs)) / 2, m.x, 0.0101, `puff ${n} centre x`);
      near((Math.min(...zs) + Math.max(...zs)) / 2, m.z, 0.0101, `puff ${n} centre z`);
      near(Math.max(...xs) - Math.min(...xs), 2 * D.RADIUS, 0.0101, 'the square is 16 m');
      near(Math.max(...block.map(q => q.a)), m.a, 0.00051, `puff ${n} alpha`);
      checked++;
    });
  }
  console.log(
    `dust: the bundle's fx.x today is the model: ${checked} puffs (${D.VERTICES} vertices each) in the desktop view, in the Lab's order, centre within a centimetre and alpha within 0.001`
  );
}

// ---- 3. float32 and the grid ---------------------------------------------------------------------------------------------
{
  const size = T.size;
  const cellsAll = [];
  for (let i = Math.floor(-D.MARGIN_X / D.CELL.x); i <= Math.ceil(size / D.CELL.x); i++)
    for (let j = -1; j <= Math.ceil(size / D.CELL.z); j++) cellsAll.push([i, j]);
  const f32 = n => {
    const arg = Math.fround(Math.fround(n * 78.233) + 4.35);
    const v = Math.fround(Math.sin(arg) * 43758.5453);
    return v - Math.floor(v);
  };
  let wrong = 0;
  for (const [i, j] of cellsAll) {
    const n = i * 931 + j;
    for (const k of [n, n + 15]) {
      const d = Math.abs(f32(k) - D.random(k));
      if (Math.min(d, 1 - d) > 0.01) wrong++;
    }
  }
  assert.ok(
    wrong / (2 * cellsAll.length) > 0.8,
    `random() in float32 is expected to be unusable: wrong by over 0.01 for ${wrong} of ${2 * cellsAll.length}`
  );
  let worst = 0,
    worstA = 0;
  for (const t of [0, 1.7, 59.99, 600, 1200, 1234.5])
    for (const [i, j] of cellsAll) {
      const a = D.puff(i, j, t),
        b = D.puff(i, j, t, { f32: true });
      worst = Math.max(worst, Math.abs(a.x - b.x), Math.abs(a.z - b.z));
      worstA = Math.max(worstA, Math.abs(a.a - b.a));
    }
  assert.ok(worst < 0.002 && worstA < 0.002, `baked phases in float32: position ${worst}, alpha ${worstA}`);
  const bytes = JSON.stringify(
    cellsAll.map(([i, j]) => {
      const p = D.phases(i, j);
      return [Math.round(p.u * 1e6) / 1e6, Math.round(p.z * 1e6) / 1e6];
    })
  ).length;
  assert.ok(bytes < 16 * 1024, "the whole grid's phases are a few KB");
  console.log(
    `dust: random() in float32 is wrong for ${wrong} of ${2 * cellsAll.length} phases (a million radians): bake them; baked, float32 is within ${worst.toExponential(1)} m at battle time 1,234 s; the map's ${cellsAll.length}-cell grid is ${(bytes / 1024).toFixed(1)} KB of phases once, against about 170 KB a tick of puffs today`
  );
}

// ---- 4. the Lab's window: what it skips ---------------------------------------------------------------------------------
{
  const worst = { left: 0, right: 0, bottom: 0, top: 0 };
  const grid = [];
  for (let i = -3; i <= 20; i++) for (let j = -4; j <= 40; j++) grid.push([i, j]);
  let skipped = 0,
    topCells = new Set();
  const rects = [...Object.values(VIEWS)];
  for (let n = 0; n < 60; n++)
    rects.push(win(((n * 37.3) % 400) + 20, ((n * 53.9) % 400) + 60, 30 + ((n * 17.1) % 170), 5 + (n % 9)));
  for (const view of rects) {
    const inLoop = new Set(D.cells(view).map(c => c.join(',')));
    const W = view.w / view.ppm,
      H = view.h / view.ppm;
    const left = view.x0,
      right = view.x0 + W,
      top = view.z1,
      bottom = view.z1 - H;
    for (const t of [0, 2.5, 5, 7.3]) // u spans its whole range [0, 1) over 7.4 s
      for (const [i, j] of grid) {
        if (inLoop.has(i + ',' + j)) continue;
        skipped++;
        const p = D.puff(i, j, t);
        const ox = Math.min(p.x + D.RADIUS, right) - Math.max(p.x - D.RADIUS, left),
          oz = Math.min(p.z + D.RADIUS, top) - Math.max(p.z - D.RADIUS, bottom);
        if (ox <= 0 || oz <= 0) continue; // outside the window
        // overlaps the window: which edge does it come through?
        if (p.z + D.RADIUS > top && p.z - D.RADIUS < top && p.z < top + D.RADIUS) {
          worst.top = Math.max(worst.top, oz);
          topCells.add(j - Math.floor(view.z1 / D.CELL.z));
        } else if (p.x + D.RADIUS > left && p.x < left) worst.left = Math.max(worst.left, ox);
        else if (p.x - D.RADIUS < right && p.x > right) worst.right = Math.max(worst.right, ox);
        else worst.bottom = Math.max(worst.bottom, oz);
      }
  }
  assert.equal(worst.left, 0, 'no skipped puff reaches the left of the window');
  assert.equal(worst.right, 0, 'nor the right');
  assert.equal(worst.bottom, 0, 'nor the bottom');
  assert.ok(
    worst.top > 0 && worst.top <= D.RADIUS + 1e-9,
    `skipped puffs reach into the window's top by up to ${worst.top.toFixed(2)} m`
  );
  assert.deepEqual([...topCells], [1], 'only the row of cells just above the loop');
  // The game's views, upright: how far the screen reaches above the camera's centre against the window's top edge less
  // the 8 m band (px above the anchor / px per metre; the anchor is the man, the window is centred on him).
  const geometry = (name, v) => ({
    name,
    above: v.ay / v.s,
    clear: v.reach - D.RADIUS
  });
  const desktop = geometry('desktop', C.VIEW);
  assert.ok(
    desktop.above < desktop.clear,
    `desktop: the screen reaches ${desktop.above.toFixed(1)} m above the centre, the window ${C.VIEW.reach} m (less 8 m for the band)`
  );
  // The phone arm (390 x 844, reach 45, anchored low at 600 px) reaches 55 m above the man, past the window's 45 m
  // top: the top band is on screen there, and so is the window's own cut-off. A GPU port must reproduce the Lab's
  // window edge (cells and band) or the phone's top rows differ. Pinned so a change to the phone geometry is seen.
  const phone = geometry('phone', C.phoneView(0, 0));
  assert.ok(
    phone.above > phone.clear,
    `phone: expected the top band on screen (screen ${phone.above.toFixed(1)} m above the centre, clear ${phone.clear} m)`
  );
  console.log(
    `dust: ${skipped} skipped puffs checked: none reaches the window's left, right or bottom; those in the one row above its top reach in up to ${worst.top.toFixed(1)} m (the desktop view never sees that band; the phone arm does, so a port must replicate it)`
  );
}
