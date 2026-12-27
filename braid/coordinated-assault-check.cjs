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
  reportedPower: true,
  singleAssault: true,
  courseChoice: true,
  reactionConfidence: true,
  jointRendezvous: true,
  holderRelease: true,
  mutualSupport: true,
  selectiveCommitment: true,
  assemblyIntel: true,
  boundedProbe: true,
  openingCommitment: true,
  measuredProximity: true
};
function begin(opts = {}) {
  const b = createBattle({
    ...flags,
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    recoveryBarrage: true,
    coordinatedAssault: true,
    ...opts
  });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice(),
    sent = [];
  const send = rt.send;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.push([to, d]);
    return send.apply(this, arguments);
  };
  function cycle(t, mutate, hidden) {
    rt.t = t;
    sent.length = 0;
    const w = rt.plans[h].wave;
    if (w)
      for (const j of rt.children[h]) {
        const data = {
          sentAt: t - 1,
          assignedAt: w.at,
          x: w.x,
          z: w.z,
          order: w.axis,
          posture: 'assault',
          status: 'observe',
          transit: 0,
          size: 8,
          strength: 1,
          stress: 0,
          wave: { squad: rt.ext[j], at: w.at, axis: w.axis, ready: true, halted: false }
        };
        if (mutate && mutate(data, line.indexOf(j)) === false) continue;
        rt.deliver({ kind: 'sitrep', from: j, to: h, data });
      }
    if (hidden) {
      for (const j of line) rt.f.x[j] += 300;
      for (const o of rt.objectives.values()) o.owner = 'us';
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h].wave;
  }
  cycle(0.1);
  return { b, rt, h, line, sent, cycle };
}
for (const change of [
  { coordinatedAssault: false },
  { coordinatedAssault: undefined },
  { recoveryBarrage: false },
  { measuredProximity: false }
]) {
  const { rt, h } = begin(change);
  assert.ok(!rt.flags.coordinatedAssault && !rt.plans[h].wave);
}
for (const veto of [
  d => false,
  d => {
    d.wave.ready = false;
  },
  d => {
    d.wave.at = 0;
  },
  d => {
    d.wave.axis = 'wrong';
  },
  d => {
    d.wave.squad = 'somebody else';
  },
  d => {
    d.sentAt = 1;
  },
  d => {
    d.transit = 1;
  },
  d => {
    d.x += 100;
  },
  d => {
    d.status = 'withdraw';
  },
  d => {
    d.contact = { x: 2, z: 3, observedAt: 18 };
  },
  d => {
    d.wave.halted = true;
  }
]) {
  const { cycle } = begin();
  assert.equal(cycle(20, (d, k) => (k === 0 ? veto(d) : true)).step, null);
}
{
  const { cycle, line, rt, h } = begin();
  rt.plans[h].effort = line.slice(0, 3);
  const updated = cycle(1);
  assert.equal(updated.members.length, 3);
  // Three of four line squads, one watching, leaves only 50% moving.
  const w = cycle(5);
  assert.equal(w.step, null);
}
{
  const { cycle } = begin();
  assert.ok(cycle(5).step > 5);
  assert.equal(cycle(30, () => false).stopped, 30);
}
function release(hidden) {
  const { rt, h, line, sent, cycle } = begin();
  const w = cycle(5, null, hidden);
  assert.ok(w.step > rt.t && w.power.share >= 0.6);
  assert.equal(w.ready.length, line.length);
  assert.ok(!w.members.includes(rt.ext[rt.plans[h].reserve]));
  const orders = sent.filter(([j, d]) => d.wave);
  assert.equal(orders.length, line.length);
  assert.equal(orders.filter(([j, d]) => d.wave.watch).length, 1);
  for (const [j, d] of orders) {
    assert.equal(d.wave.step, w.step);
    assert.equal(d.objectiveId, rt.plans[h].focus);
    assert.ok(line.includes(j));
    rt.deliver({ from: h, to: j, kind: 'directive', data: d });
    rt.f.x[j] = w.x;
    rt.f.z[j] = w.z;
    assert.equal(Tactics.context(rt, j).order.mission, 'departureLine');
  }
  rt.t = w.step;
  for (const [j, d] of orders) {
    const local = Tactics.context(rt, j);
    assert.equal(local.order.posture, d.wave.watch ? 'defend' : 'assault');
    if (!d.wave.watch) {
      rt.i.underFire[j] = 1;
      assert.equal(Tactics.context(rt, j).order.posture, 'defend');
      rt.i.underFire[j] = 0;
      assert.equal(Tactics.context(rt, j).order.posture, 'defend');
    }
  }
  assert.equal(
    cycle(10, (d, k) => {
      if (k === 1) d.wave.halted = true;
    }).stopped,
    10
  );
  const result = JSON.stringify(w);
  rt.reset(4);
  assert.ok(!rt.waveStatus && !rt.plans?.[h]?.wave);
  return result;
}
assert.equal(release(false), release(true));
console.log(
  'Coordinated assault: flag chain, current reports, role separation, common step, hidden swaps, refusal, interruption and reset passed'
);
