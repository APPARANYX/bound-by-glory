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
  assert.equal(out.s.filter(r => r[0] === 1).length, view ? 3 : 9);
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
// Reference vertices remapped to the 1744 x 2048 atlas, including the white sample.
assert.equal(frames.digest('hex'), '82ab5743422416450b92bdb5ec764455f58d476ff6857e088b1bcadd0dd0f8ec');
console.log(total, 'overlay frames matched the remapped R7g control');
