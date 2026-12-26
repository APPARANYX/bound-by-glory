// What glides between two ticks (fx.lua GLIDE: birds, chimney smoke, the fountain, pollen, flying debris): at a tick's
// end every triangle is where it is with ?fxGlide=0, and at its start where the last tick left it, on real ticks of
// a town by day (a sunset's rays stand still) and on debris landing one piece after another.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const { game } = require('./fx-host.cjs');
const TICKS = 14,
  PPM = 1024 / 400,
  layers = ['x', 'w'];

const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const scenario = 'urban-town';
const options = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true,
  trueFlight: true
};
const battle = vm.runInNewContext(bundle(options, { sheets, atlases }))('{}');
const steps = game({ fxGlide: '0' }, layers),
  glides = game({}, layers);

// The glide's corners: [layer, gliding, x, y, alpha, x a tick ago, y, alpha, u, v].
let corners = 0,
  moved = 0,
  fresh = 0,
  far = 0;
for (let i = 0; i < TICKS; i++) {
  const f = battle(
    JSON.stringify({
      pl: { now: i * 100 },
      views: 2,
      view: {
        cx: 250,
        cz: 250,
        s: 8,
        rot: 0,
        ax: 512,
        ay: 512,
        x0: 0,
        y0: 0,
        x1: 2048,
        y1: 2048,
        reach: 150,
        pack: true
      }
    })
  );
  const fx = JSON.parse(f).fx,
    zoom = 1;
  const a = steps(fx, i / 10, zoom, PPM),
    b = glides(fx, i / 10, zoom, PPM);
  assert.deepEqual(b.tris, a.tris, 'where a tick ends, tick ' + i);
  // Off, the buffers still carry the stream (the engine takes no others), and nothing glides.
  assert.ok(a.glides.length >= a.tris.length * 3 && a.glides.every(c => c[1] === 0));
  for (const [, , x, y, alpha, px, py, was] of b.glides) {
    if (i === 0 || (x === 0 && y === 0 && alpha === 0)) continue;
    corners++;
    if (px !== x || py !== y || was !== alpha) {
      moved++;
      far = Math.max(far, Math.hypot(px - x, py - y) / PPM);
    } else fresh++;
  }
}
assert.ok(corners > 5000, 'too little in the air: ' + corners);
assert.ok(moved / corners > 0.9, `gliding: ${moved} of ${corners}`);
assert.ok(far < 2.2, 'glided too far in a tick: ' + far);

// Debris: twelve pieces flying at their own speeds, landing (gone from the list) one by one.
const flying = game({}, ['w']);
let whole = 0;
for (let i = 0; i < 14; i++) {
  const list = [],
    was = [];
  for (let k = 0; k < 12; k++) {
    if (i >= 3 + ((k * 5) % 12)) continue;
    const at = t => [40 + k * 0.3 + t * (0.1 + k * 0.05), 40 + t * 0.2];
    const [x, z] = at(i),
      [px, pz] = at(i - 1);
    list.push([
      0,
      x,
      z,
      0.1,
      k / 20,
      1,
      1,
      1,
      1,
      x + 1,
      z,
      0.2,
      k / 20,
      1,
      1,
      1,
      1,
      x,
      z + 1,
      0.1,
      0.9,
      1,
      1,
      1,
      1
    ]);
    was.push([px, pz]);
  }
  const g = flying({ u: [], e: [], s: [], a: [], x: [], y: [], w: list }, i / 10, 1, PPM).glides;
  if (i === 0) continue;
  was.forEach(([px, pz], k) => {
    const c = g[k * 3];
    assert.ok(
      Math.abs(c[5] - (px * PPM - 512)) < 0.01 && Math.abs(c[6] - (pz * PPM - 512)) < 0.01,
      `piece ${k}, tick ${i}`
    );
    whole++;
  });
}
console.log(
  `fx glide: ${TICKS} ticks, ${moved} of ${corners} corners glide (${fresh} new or still), ${far.toFixed(2)} m a tick at most;`,
  `${whole} pieces of debris followed to the ground`
);
