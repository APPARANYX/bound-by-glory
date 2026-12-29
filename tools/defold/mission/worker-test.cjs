'use strict';
const assert = require('node:assert/strict'),
  vm = require('node:vm'),
  exported = require('../export.cjs');
const source = require('../live.cjs').bundle({
  ...exported.labOptions(),
  seed: 7,
  scenario: 'meeting',
  trueFlight: true,
  destruction: true
});
const make = vm.runInNewContext(require('../road/field/build.cjs')(source), { URLSearchParams });
const template = require('./templates.js');
for (const [kind, size, count] of [
  ['bocage', 400, 48],
  ['ridge', 400, 56],
  ['hamlet', 250, 12]
]) {
  const m = template(kind, size, 107);
  const mission = JSON.stringify({ ...m, campaign: true });
  for (const side of [0, 1]) {
    const run = make(
      JSON.stringify({
        scenario: 'mission',
        mission,
        armor: 1,
        trucks: 2,
        airSupport: true,
        supportPoints: true
      })
    );
    const tick = x => JSON.parse(run(JSON.stringify(x)));
    const f = tick({ peek: true });
    assert.equal(f.setup.size, size);
    assert.equal(f.men.length, count);
    const { groups, vehicles, locked, time } = tick({ field: { side } });
    assert.equal(vehicles.length, 0);
    assert.equal(locked, false);
    assert.equal(time, 0);
    const group = groups[0].id,
      id = groups[0].men[0].id;
    assert(tick({ field: { side, id, group } }).ok);
    assert(tick({ pl: { now: 100 }, views: 2, packet: 2 }).player > 0);
    assert.equal(tick({ field: { side: 1 - side } }).side, side);
  }
  console.log(kind, 'v1 both sides, roster and possession passed');
}
assert.throws(() => make(JSON.stringify({ mission: '{}' })));
