// G9 preparation. Exercise the actual parser and runtime on the current
// branch. A cleared decision clock does not rewind World or certify a build.
'use strict';
const assert = require('node:assert/strict');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');
const prefix = ['logisticsMobility', 'logisticsEstimates', 'logisticsRelief'];
const normal = [
  'evidenceAge',
  'axisLedger',
  'defendObserve',
  'pullBackObserve',
  'terrainIntel',
  'routeCover',
  'courseChoice',
  'coordinatedAssault',
  'cohesionReports',
  'cohesionHold',
  'logisticsFlow',
  'logisticsTiming'
];
function launch(scenario, search) {
  return createBattle(battleOptions({ scenario, search, seed: 3 }));
}
function flags(rt, depth, personal) {
  assert.equal(rt.cfg.ownForceReports, true);
  for (const key of normal) assert.equal(rt.flags[key], true, key);
  prefix.forEach((key, i) => assert.equal(!!rt.flags[key], i < depth, key));
  assert.equal(!!rt.flags.g8Visibility, personal);
  assert.ok(!rt.flags.fixMission);
}
function query(mask, personal) {
  return (
    '?g8Visibility=' +
    Number(personal) +
    prefix.map((key, i) => '&' + key + '=' + Number(!!(mask & (1 << i)))).join('')
  );
}
for (const personal of [false, true]) {
  for (let mask = 0; mask < 8; mask++) {
    const depth = [0, 1, 0, 2, 0, 1, 0, 3][mask];
    flags(launch('meeting', query(mask, personal)).rt, depth, personal);
  }
}
const neutral = launch('meeting', '');
flags(neutral.rt, 0, false);
assert.equal(neutral.observationAt, undefined);
let resets = 0;
for (const scenario of ['meeting', 'defense']) {
  for (const personal of [false, true]) {
    const world = launch(scenario, query(7, personal)),
      rt = world.rt;
    const hqs = ['us', 'ge'].map(side => rt.idOf(side + '-hq'));
    const expected = hqs.map(h => JSON.stringify(rt.objBelief[h]));
    for (const h of hqs) assert.equal(rt.objBelief[h]?.A?.owner, scenario === 'defense' ? 'ge' : undefined);
    const actor = world.bodyList(0, true)[0];
    for (let cycle = 0; cycle < 3; cycle++) {
      const epoch = rt.epoch;
      assert.ok(rt.possess(actor.idx));
      world.step();
      if (personal) assert.equal(world.observationAt(actor).epoch, epoch);
      rt.t = 51;
      for (const [side, hq] of hqs.entries()) {
        const squad = rt.idOf((side ? 'ge' : 'us') + '-s0');
        rt.deliver({
          from: squad,
          to: hq,
          kind: 'objective',
          data: { id: 'A', owner: 'us', observedAt: 40 }
        });
        assert.deepEqual(rt.objBelief[hq].A, { owner: 'us', t: 40 });
        // An older report cannot replace the newer observation.
        rt.deliver({
          from: squad,
          to: hq,
          kind: 'objective',
          data: { id: 'A', owner: 'ge', observedAt: 39 }
        });
        assert.equal(rt.objBelief[hq].A.owner, 'us');
        rt.f.assignedAt[squad] = 49;
        rt.lastDirective[squad] = { issuedAt: 49 };
        rt.orders[squad] = { epoch };
        rt.reports[hq] = [{ epoch }];
      }
      rt.reset(3);
      assert.equal(rt.epoch, epoch + 1);
      assert.equal(rt.t, 0);
      assert.equal(rt.player, -1);
      assert.equal(rt.ledgers, undefined);
      if (personal) assert.equal(world.observationAt(actor), null);
      flags(rt, 3, personal);
      for (const [side, hq] of hqs.entries()) {
        const squad = rt.idOf((side ? 'ge' : 'us') + '-s0');
        assert.equal(JSON.stringify(rt.objBelief[hq]), expected[side]);
        assert.equal(rt.f.assignedAt[squad], 0);
        assert.equal(rt.lastDirective[squad], null);
        assert.equal(rt.orders[squad], null);
        assert.equal(rt.reports[hq], null);
      }
      resets++;
    }
  }
}
console.log(
  'G9 preflight passed: 16 launch combinations, default control, two scenarios, both sides, ' +
    resets +
    ' clock resets. Readiness pending independent evidence.'
);
