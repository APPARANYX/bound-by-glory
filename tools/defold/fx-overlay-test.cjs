// Check overlay spacing, occlusion and fallback circles as complete Defold records.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const factory = file => vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\ncreateFx');
const make = factory(require.resolve('./fx.js'));
const prior = process.env.FX_CONTROL && factory(process.env.FX_CONTROL);
const frames = createHash('sha256');
let total = 0;
function sample(build, s, pack, t, gore, view) {
  const pos = { x: 3.025, z: 2.555 },
    gr = {
      ...pos,
      kind: 'satchel',
      side: 0,
      flight: 1.75,
      t,
      h: 1.345,
      fuse: 5,
      landed: t >= 1.75,
      from: 2,
      tx: 3,
      tz: 2
    };
  const battle = {
    rt: {},
    terrain: {},
    time: t,
    bodyList: () => [],
    order: [],
    objectives: [],
    smokes: [],
    grenades: [
      gr,
      { ...gr, side: 1, from: 1, on: { heading: 2.79 }, lie: [0, 0, 0.925] },
      { ...gr, placed: true, landed: true, a: -0.23 }
    ],
    effects: ['torso', 'head', 'arm'].map(part => ({
      ...pos,
      part,
      kind: 'hit',
      max: 6,
      life: 6 - t,
      ang: t
    }))
  };
  const look = {
    viewer: () => (view ? { id: 1, side: 1, x: 200, z: 200 } : null),
    sees: () => false,
    seesEffect: () => true,
    memory: {},
    memo: () => null
  };
  const out = build(battle, look).frame({ s, pack, gore, cx: 0, cz: 0, reach: 100 });
  assert.equal(out.e.length, gore ? 18 : 0);
  // Each visible bag has a shadow, a canvas sprite, and three smoke wisps.
  const vertices = out.s.filter(r => r[0] === 0).flatMap(r => r.slice(1));
  assert.equal(vertices.length, (view ? 1 : 3) * 5 * 6 * 8);
  for (let j = 0; j < vertices.length; j += 8) {
    const u = vertices[j + 2] * 1744,
      v = (1 - vertices[j + 3]) * 2048;
    const smoke = Math.floor(j / 48) % 5 >= 2;
    const x = smoke ? 1264 : 1040,
      width = smoke ? 128 : 208;
    assert(Math.min(Math.abs(u - x), Math.abs(u - x - width)) < 1);
    assert(Math.min(Math.abs(v - 880), Math.abs(v - 1008)) < 1.1);
  }
  return JSON.stringify([out.e, out.s]);
}
for (const scale of [0.25, 1, 3, 8, 13.6, 32])
  for (const pack of [true, false])
    for (const t of [0, 0.3125, 1.745, 1.75, 2, 3.545, 5, 5.64])
      for (const gore of [true, false])
        for (const view of [true, false]) {
          const now = sample(make, scale, pack, t, gore, view);
          if (prior)
            assert.ok(
              now === sample(prior, scale, pack, t, gore, view),
              'overlay drift at ' + [scale, pack, t, gore, view]
            );
          frames.update(now);
          total++;
        }
// Pinned canvas bag, wisp, countdown ring and hit vertices across both packet modes.
assert.equal(frames.digest('hex'), 'aa58a9df8f824fa763102b0854bb2da83eca3f3f2b9fc783a1fb7c2751b7ba4e');
console.log(total, 'textured satchel overlay frames matched');
