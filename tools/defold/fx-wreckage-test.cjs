// Compare the complete Defold damage layers across seasons, scales and visibility.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const factory = file => vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\ncreateFx');
const make = factory(require.resolve('./fx.js'));
const prior = process.env.FX_CONTROL && factory(process.env.FX_CONTROL);
const frames = createHash('sha256');
let total = 0;
function sample(build, s, pack, time, weather, season, visible) {
  const xy = { x: 4.125, z: -1.505, time: 0 };
  const scars = Array.from({ length: 9 }, (_, art) => ({
    ...xy,
    art,
    size: 1.55 + art / 4,
    a: art * 0.781,
    broken: art % 2 === 0
  }));
  const bursts = [xy, { ...xy, x: 900 }, { ...xy, time: 12 }];
  const battle = {
    rt: {},
    time,
    terrain: { damage: { scars, bursts } },
    bodyList: () => [],
    order: [],
    objectives: [],
    grenades: [],
    smokes: [],
    effects: []
  };
  const look = {
    viewer: () => (visible ? null : { id: 1 }),
    sees: () => false,
    memory: {},
    memo: () => null
  };
  const { e, w } = build(battle, look, { options: { weather, season } }).frame({
    s,
    pack,
    cx: 0,
    cz: 0,
    reach: 100
  });
  assert.equal(e[0].length, 1 + 34 * 48);
  assert.equal(w.filter(r => r[0] === 1).length, visible && s >= 3 && time <= 9 ? 10 : 0);
  return JSON.stringify([e, w]);
}
for (const s of [2.99, 3, 8, 13.6, 32])
  for (const pack of [false, true])
    for (const time of [0, 0.015, 0.6, 0.795, 1, 1.99, 2, 8.99, 9, 9.01])
      for (const [weather, season, visible] of [
        ['clear', 'summer', true],
        ['rain', 'summer', true],
        ['storm', 'winter', true],
        ['clear', 'winter', false]
      ]) {
        const now = sample(make, s, pack, time, weather, season, visible);
        if (prior)
          assert.ok(
            sample(prior, s, pack, time, weather, season, visible) === now,
            'wreckage drift at ' + [s, pack, time, weather, season, visible]
          );
        frames.update(now);
        total++;
      }
// Reference vertices remapped to the 1744 x 2048 atlas, including the white sample.
assert.equal(frames.digest('hex'), 'd5dd3d074701d27c051fffa100b75508ed53ede98c9f9ea1961b0c5b8d1c0c21');
console.log(total, 'wreckage frames matched the remapped R7f control');
