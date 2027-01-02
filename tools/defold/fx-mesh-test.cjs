// fx.lua itself, run in Fengari on real ticks with Defold's buffer calls checked by type (a stand-in for the
// engine's): the meshes made with footprints faded on the graphics card, unchanged layers kept and kept
// meshes grown in place hold the same triangles as with each of those off (?fxFade=0 ?fxSame=0 ?fxAppend=0).
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const { game } = require('./fx-host.cjs');
const scenario = 'ardennes',
  man = 'us-s1-m4',
  TICKS = 60;
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const script = bundle(opts, { sheets, atlases });

// The same triangles: their text equal, alphas (rounded) within a step.
function match(a, b, what) {
  assert.equal(a.length, b.length, what + ': triangles');
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const x = a[i].split(/[ ,]/).map(Number),
      y = b[i].split(/[ ,]/).map(Number);
    assert.equal(x.length, y.length);
    x.forEach((v, j) =>
      assert.ok(Number.isNaN(v) || Math.abs(v - y[j]) < 0.0151, what + ': ' + a[i] + ' | ' + b[i])
    );
  }
}

// 1. Real ticks: footprints in the snow, the objectives, strikes and effects, at a changing zoom.
const layers = ['u', 'n', 'g', 'e', 'f', 's', 'w', 'a'];
const plain = vm.runInNewContext(script)('{}'),
  fast = vm.runInNewContext(script)('{}');
const before = game({ fxFade: '0', fxSame: '0', fxAppend: '0' }, layers),
  after = game({}, layers);
let cam = [0, 0, 0],
  seen = 0,
  most = 0,
  ua = 0,
  ub = 0;
for (let i = 0; i < TICKS; i++) {
  const pl = { now: i * 100, mz: i > 3 ? 1 : 0, turn: i % 9 === 0 ? 0.04 : 0, fire: i % 20 > 12 };
  if (i === 0) Object.assign(pl, { next: true, id: man });
  const view = {
    cx: cam[0],
    cz: cam[1],
    s: 13.6,
    rot: cam[2],
    ax: 512,
    ay: 205,
    x0: -200,
    y0: 0,
    x1: 1224,
    y1: 1024
  };
  const ask = extra =>
    JSON.stringify({
      pl,
      views: 2,
      fog: 110,
      view: { ...view, reach: 90, pack: true, keepCrowns: true, keepWoods: true, ...extra }
    });
  const fa = JSON.parse(plain(ask({ keepTraces: 1 }))),
    fb = JSON.parse(fast(ask({ keepTraces: 2, keepSame: true })));
  // The woodland and crowns are part 2's, and slow here.
  for (const f of [fa, fb]) delete f.fx.fw, delete f.fx.fc;
  const zoom = i > 40 ? 2 : 1,
    ppm = 1024 / 400,
    a = before(fa.fx, fa.time, zoom, ppm),
    b = after(fb.fx, fb.time, zoom, ppm);
  match(a.tris, b.tris, 'tick ' + i);
  seen += a.tris.length;
  most = Math.max(most, a.tris.length);
  ua = a.uploads;
  ub = b.uploads;
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = c.slice(0, 3);
}
assert.ok(most > 300, 'too little drawn: ' + most);

// 2. Kept parts coming and going (plants and crowns): grown in place against joined again every time.
const joined = game({ fxAppend: '0' }, ['v', 'b']),
  grownIn = game({}, ['v', 'b']);
let seed = 5,
  id = 0;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const square = (x, z) => [4, x, z, 1, 0, 0, 1, x + 1, z, 1, 0, 0, 1, x, z + 1, 1, 0, 0, 1];
// fx.js litterQuad: a plant's litter as its four corners on a sheet.
const litter = (x, z) => [
  7,
  'wood|a|0',
  x,
  z,
  0,
  1,
  x + 1,
  z,
  0.5,
  1,
  x + 1,
  z - 1,
  0.5,
  0.5,
  x,
  z - 1,
  0,
  0.5,
  0.67
];
let live = [],
  quads = 0,
  parts = 0,
  loads = 0;
for (let i = 0; i < 80; i++) {
  const fw = { n: [], g: [] },
    fc = { n: [], g: [] };
  if (i % 7) {
    for (let k = random() * 12; k > 0; k--) {
      const x = Math.round(random() * 300),
        z = Math.round(random() * 300);
      fw.n.push([++id, x, z, 0, 1, 0.1, 1, [[litter(x, z)], [square(x + 2, z), square(x, z + 2)], []]]);
      live.push(id);
    }
    // Now and then most of them go at once, as when he turns away from a wood.
    const chance = i % 23 === 0 ? 0.9 : 0.1;
    live = live.filter(q => random() > chance || !fw.g.push(q));
    fw.g = fw.g.filter(q => !fw.n.some(n => n[0] === q) || !(fw.n = fw.n.filter(n => n[0] !== q)));
  }
  if (i === 30 || i === 50) {
    fc.reset = i === 50;
    for (let k = 1; k <= 5; k++)
      fc.n.push([i + k, k * 20, 40, 2, 3, 0.4, [0, 1, 0], [0, 0.5, 0], [square(k * 20, 40)]]);
  }
  const fx = { u: [], e: [], s: [], w: [], a: [], x: [], y: [], fw, fc };
  const a = joined(fx, i / 10, 1, 1),
    b = grownIn(fx, i / 10, 1, 1);
  match(a.tris, b.tris, 'kept parts, step ' + i);
  // A litter quad's corners carry breeze.fp's feather (-1 to 1) in leaf, and its sheet's slot in u (past 2).
  quads += b.tris.filter(t => /^v,[-\d.]+ [-\d.]+ 2\.\d+ .*,[-\d.]+ -1\.000,/.test(t)).length;
  parts += a.tris.length;
  loads = b.uploads;
}
assert.ok(quads > 500, 'litter quads missing: ' + quads);
assert.ok(parts > 1000, 'too few kept parts: ' + parts);
console.log(
  `fx mesh: ${TICKS} ${scenario} ticks, ${seen} triangles the same (${most} at most), uploads ${ua} -> ${ub};`,
  `80 steps of parts coming and going, ${parts} triangles the same`
);
