// Compare every emitted vertex against the reference pose at fixed times.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const traces = require('../../braid/field-traces.js');
const source = fs.readFileSync(require.resolve('./fx.js'), 'utf8');
const direct = vm.runInNewContext(source + '\nfxBirds');
const recorder = vm.runInNewContext(
  (process.env.FX_CONTROL ? fs.readFileSync(process.env.FX_CONTROL, 'utf8') : source) + '\ncreateRecorder'
);
const reference = process.env.TRACES_CONTROL
  ? require(require('node:path').resolve(process.env.TRACES_CONTROL))
  : traces;
function start(factory, still) {
  const local = factory({ season: 'summer' }, still);
  const viewer = { id: 1, alive: true, x: 5, z: 5 };
  const battle = {
    time: 0,
    terrain: {
      features: [{ type: 'hedge', x: 5, z: 6, h: 6, r: 2 }],
      buildingAtPoint: () => false,
      onRoad: () => false
    }
  };
  local.sample(battle, viewer);
  viewer.z += 0.7;
  battle.time = 0.2;
  local.sample(battle, viewer);
  return local;
}
let count = 0,
  visible = 0;
const frames = createHash('sha256');
for (const still of [true, false]) {
  const control = start(reference, still);
  const current = start(traces, still);
  for (const ppm of [1, 2.999, 3, 6.25, 10, 17.5, 32, 40, 100])
    for (const pack of [false, true])
      for (const time of [0, 0.2, 0.26, 0.262, 0.5, 0.71, 1, 1.7, 2.875, 3.2, 3.69, 4.199, 4.3, 4.45, 5]) {
        const xy = (x, z) => [x * ppm, -z * ppm];
        const g = recorder(false, pack);
        g.metre = ppm;
        g.layer = 'x';
        control.birds(g, xy, { ppm }, time);
        const list = [];
        direct(list, current, xy, { ppm }, time, pack);
        const raw = JSON.stringify(list);
        assert.ok(raw === JSON.stringify(g.lists.x), 'Bird mesh drift at ' + [ppm, time, pack, still]);
        if (list.length) visible++;
        if (still || ppm < 3 || time < 0.2 || time >= 4.45) assert.equal(list.length, 0);
        frames.update(raw);
        count++;
      }
}
assert.equal(visible, 168);
// Reference vertices remapped to the 1744 x 2048 atlas, including the white sample.
assert.equal(frames.digest('hex'), 'df70c53fa4ffcb816958b31779eea95d9631d1335dd564324787c80bc3b74119');
console.log(count, 'bird poses matched, including', visible, 'visible flocks');
