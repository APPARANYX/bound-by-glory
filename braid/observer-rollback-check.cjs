// Spec 027 T013. One fixed scenario, no judgment of battle quality. The
// optional diagnostic counts observation records, not retained heap objects.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
// Optional trusted checkout of the pre-G8 BRAID branch, at a0d2211d.
const baseline = process.argv.find(arg => arg.startsWith('--control='));
const current = { ...require('./battle-setup.js'), ...require('./world.js') };
const prior = baseline && require('node:module').createRequire(path.resolve(baseline.slice(10), 'world.js'));
const previous = prior && { ...prior('./battle-setup.js'), ...prior('./world.js') };
const measure = process.argv.includes('--measure');
const transport = '&logisticsMobility=1&logisticsEstimates=1&logisticsRelief=1';
const switches = [
  'cohesionReports',
  'cohesionHold',
  'logisticsFlow',
  'logisticsTiming',
  'logisticsMobility',
  'logisticsEstimates',
  'logisticsRelief'
];
function fixture(search, inspect = false, { battleOptions, createBattle } = current) {
  const setup = battleOptions({ scenario: 'meeting', seed: 3, search });
  const world = createBattle(setup),
    rt = world.rt;
  const enabled = setup.g8Visibility === true;
  assert.equal(typeof world.observationAt, enabled ? 'function' : 'undefined');
  const flags = switches.map(name => !!rt.flags[name]);
  assert.deepEqual(flags, [true, true, true, true, ...Array(3).fill(search.includes('logisticsRelief=1'))]);
  const orders = [],
    trace = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (kind === 'directive') orders.push(JSON.stringify([rt.t, from, to, data]));
    return send.apply(this, arguments);
  };
  const record = { search, steps: 0, frames: 0, live: 0, downed: 0, marks: 0, stepMs: [] };
  const start = measure && process.memoryUsage();
  for (let step = 0; step < 20; step++) {
    const before = measure && performance.now();
    world.step();
    if (measure) record.stepMs.push(performance.now() - before);
    record.steps++;
    const actors = world.bodyList(null, true);
    for (const m of actors) {
      if (inspect && enabled && !m.downed) {
        const frame = world.observationAt(m);
        assert.equal(frame.at, world.time);
        assert.strictEqual(world.observationAt(m), frame);
        record.frames++;
        record.live += frame.live.length;
        record.downed += frame.downed.length;
        record.marks += frame.marks.length;
      }
      trace.push([m.idx, m.x, m.z, m.stance, [...(m.visible || [])], [...(m.visibleDown || [])]]);
    }
  }
  assert.ok(orders.length);
  if (inspect && enabled) assert.ok(record.frames);
  if (measure && inspect) {
    const after = process.memoryUsage();
    console.log(
      JSON.stringify({
        ...record,
        heapUsedChange: after.heapUsed - start.heapUsed,
        arrayBufferChange: after.arrayBuffers - start.arrayBuffers
      })
    );
  }
  return { flags, orders, trace, summary: world.summary(), rng: rt.rng.s, radio: rt.radioRng.s };
}
for (const prefix of ['?scenario=meeting', '?scenario=meeting' + transport]) {
  const off = fixture(prefix);
  if (previous) assert.deepEqual(off, fixture(prefix, false, previous));
  assert.deepEqual(fixture(prefix + '&g8Visibility=0', true), off);
  const on = fixture(prefix + '&g8Visibility=1');
  assert.deepEqual(fixture(prefix + '&g8Visibility=1', true), on);
  // Start a fresh battle after the enabled sample, just as the launchers do.
  assert.deepEqual(fixture(prefix), off);
}
console.log(
  'G8a rollback passed: default and extended G7, 20 ticks each, repeats, orders, poses, summary and two random streams'
);
