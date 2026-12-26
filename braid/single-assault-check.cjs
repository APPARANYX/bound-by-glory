'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true,
  footEta: true,
  shiftTies: true,
  etaSources: true,
  reportedPower: true
};
const options = { scenario: 'meeting', seed: 4, squads: 5, enemySquads: 5, ...flags };
function stage({ flag = true, held = false, hidden = false, mission = false, gains = false } = {}) {
  const b = createBattle(flag === null ? options : { ...options, singleAssault: flag, courseChoice: flag });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    p = rt.plans[h];
  const spare = rt.children[h].find(j => !p.effort.includes(j) && j !== p.reserve);
  assert.equal(p.focus, 'B');
  rt.t = 12;
  if (held) rt.objBelief[h] = { C: { owner: 'us' } };
  if (gains) {
    rt.objBelief[h] = { B: { owner: 'us' } };
    p.steps = [];
    p.step = 0;
    p.held = ['B'];
    p.heldAtStart = [];
  }
  if (mission)
    p.g2 = {
      [spare]: {
        course: 'defendObserve',
        axis: 'B',
        at: 10,
        until: 70,
        x: 250,
        z: 250,
        r: 25,
        lookX: 160,
        lookZ: 250
      }
    };
  if (hidden) {
    rt.f.x[spare] += 500;
    rt.f.z[rt.idOf('ge-s0')] += 500;
    for (const o of rt.objectives.values()) o.owner = 'ge';
    rt.orders[spare] = { objectiveId: 'A', posture: 'assault' };
  }
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') {
      assert.equal(rt.i.kind[to], KIND.SQUAD);
      sent.push({ to, ...data });
      if (flag && data.posture === 'assault') {
        assert.equal(data.objectiveId, rt.plans[h].focus);
        assert.ok(rt.plans[h].effort.includes(to));
      }
    }
    return send.apply(this, arguments);
  };
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  assert.equal(sent.length, 5);
  assert.equal(sent.find(o => o.to === p.reserve).posture, 'defend');
  const result = { spare: sent.find(o => o.to === spare), support: rt.plans[h].support[spare], sent };
  rt.reset(4);
  assert.equal(rt.plans.length, 0);
  Tactics.prepare(rt);
  assert.ok(!Object.values(rt.plans[h].support).some(Boolean));
  return result;
}
const before = stage({ flag: false });
assert.equal(before.spare.posture, 'assault');
assert.equal(before.support, 'A');
assert.deepEqual(stage({ flag: null }), before);
const free = stage();
assert.equal(free.spare.posture, 'defend');
assert.equal(free.spare.objectiveId, null);
assert.ok(!free.support);
assert.deepEqual(stage({ hidden: true }), free);
const guard = stage({ held: true });
assert.equal(guard.spare.posture, 'defend');
assert.equal(guard.spare.objectiveId, 'C');
assert.deepEqual(stage({ held: true, hidden: true }), guard);
assert.equal(stage({ gains: true, flag: false }).spare.posture, 'assault');
assert.equal(stage({ gains: true }).spare.posture, 'defend');
const protectedOrder = stage({ mission: true }).spare;
assert.equal(protectedOrder.mission, 'defendObserve');
assert.equal(protectedOrder.expiresAt, 70);
for (const key of Object.keys(flags))
  assert.equal(
    createBattle({ ...options, singleAssault: true, courseChoice: true, [key]: false }).rt.flags
      .singleAssault,
    undefined,
    key
  );
console.log(
  'G4b support sunset, captured ground, actual directives, protection, hidden swaps, reset and rollback passed'
);
require('./course-choice-check.cjs');
