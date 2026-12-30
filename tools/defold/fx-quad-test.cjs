// Exercise every atlas row on the ordinary Defold mesh paths. No drawing host.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const factory = file => vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\ncreateFx');
const make = factory(require.resolve('./fx.js'));
const prior = process.env.FX_CONTROL && factory(process.env.FX_CONTROL);
const frames = createHash('sha256');
const arts =
  'scrap shards brick timber concrete sandbags stump felled hedge fence kit_us kit_ge track_us track_ge spatter tread cloth_us cloth_ge'.split(
    ' '
  );
let total = 0;
function sample(build, s, pack, age, turn) {
  const xy = { x: 3.005, z: 10.175 };
  const battle = {
    rt: {},
    time: age,
    terrain: {},
    bodyList: () => [],
    order: [],
    objectives: [],
    grenades: [],
    smokes: [],
    aaSites: () =>
      Array.from({ length: 16 }, (_, i) => ({ ...xy, x: xy.x + i, row: i >> 2, stage: i % 4, angle: turn })),
    armor: {
      debris: arts.map((art, i) => ({ ...xy, art, heading: turn + i, size: 0.15 + i / 9 })),
      events: [{ ...xy, kind: 'direct', heading: turn, t: age - 19.875, side: 'us' }]
    },
    effects: [{ ...xy, kind: 'explosion', r: 11, max: 1, life: 1 - age }]
  };
  const look = { viewer: () => null, sees: () => false, memory: {}, memo: () => null };
  const { u, e } = build(battle, look).frame({
    s,
    pack,
    gore: true,
    grenadeArt: true,
    cx: 0,
    cz: 0,
    reach: 500
  });
  assert.equal(u.length, 1);
  assert.equal(u[0].length, 1 + 16 * 48);
  assert.equal(e.length, 1);
  assert.equal(e[0].length, 1 + 22 * 48);
  return JSON.stringify([u, e]);
}
for (const s of [0.25, 1, 8, 13.6, 32])
  for (const pack of [false, true])
    for (const age of [0, 0.09, 0.28, 0.55, 0.777, 1])
      for (const turn of [0, 0.125, -1.78, Math.PI / 2]) {
        const now = sample(make, s, pack, age, turn);
        if (prior)
          assert.ok(sample(prior, s, pack, age, turn) === now, 'atlas quad drift at ' + [s, pack, age, turn]);
        frames.update(now);
        total++;
      }
// Reference vertices remapped to the 1744 x 2048 atlas, including the white sample.
assert.equal(frames.digest('hex'), 'cc55763502a08ca14381a5679e83c2a0ed3e5f5a4e1e3886455599f4d3944ea6');
console.log(total, 'atlas frames matched the remapped R5c control');
