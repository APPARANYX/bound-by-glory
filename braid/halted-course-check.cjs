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
    haltedCourse: true,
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
const halt = (d, k) => {
  if (k === 1) d.wave.halted = true;
};
for (const options of [
  { haltedCourse: false },
  { haltedCourse: undefined },
  { coordinatedAssault: false },
  { recoveryBarrage: false }
]) {
  const { rt, h, cycle } = begin(options);
  assert.ok(!rt.flags.haltedCourse);
  if (rt.flags.coordinatedAssault) {
    cycle(5);
    cycle(10, halt);
    assert.equal(cycle(31).stopped, 10);
  }
}
for (const threat of [false, true]) {
  const { rt, h, line, sent, cycle } = begin();
  const w = cycle(5);
  assert.ok(w.step > 5);
  const before = rt.plans[h],
    reserve = before.reserve;
  assert.equal(cycle(10, halt).stopped, 10);
  assert.equal(cycle(29, halt), w);
  assert.equal(rt.plans[h], before);
  cycle(30, (d, k) => {
    halt(d, k);
    if (threat && k === 1) {
      const o = rt.objectives.get(w.axis);
      d.contact = { x: o.x, z: o.z, conf: 1, observedAt: 29 };
    }
  });
  const p = rt.plans[h];
  assert.equal(p.why, (threat ? 'stronger than believed at ' : 'coordinated assault stopped at ') + w.axis);
  assert.ok(
    p.courseChoice.candidates.some(
      r => r.course === 'stay' && !r.legal && r.veto === 'coordinated assault stopped'
    )
  );
  assert.equal(p.consolidate, w.axis);
  assert.equal(p.reserve, reserve);
  assert.ok(!p.reserveOut && !p.failedPush && !p.wave && !p.effort.length);
  assert.ok(line.every(j => p.holdAt[j]));
  assert.ok(sent.every(([, d]) => d.posture !== 'assault'));
  assert.equal(before.wave.stopped, 10);
  for (const t of [31, 60, 91, 300]) {
    // Old positive readiness cannot revive a retired group.
    for (const j of line)
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: 8,
          assignedAt: w.at,
          order: w.axis,
          posture: 'assault',
          x: w.x,
          z: w.z,
          size: 8,
          transit: 0,
          strength: 1,
          wave: { squad: rt.ext[j], axis: w.axis, at: w.at, halted: false, ready: true }
        }
      });
    cycle(t);
    assert.equal(rt.plans[h], p);
    assert.ok(!p.wave && !p.failedPush && !rt.ledgers[h]?.barrage);
    assert.ok(sent.every(([, d]) => d.posture !== 'assault'));
  }
  rt.reset(4);
  assert.ok(!rt.plans?.[h]?.wave?.stopped);
}
{
  const { rt, h, cycle, line } = begin();
  const w = cycle(5);
  const old = rt.plans[h];
  for (const t of [10, 29, 30, 60]) {
    cycle(t, (d, k) => {
      if (k === 1) {
        const stale = { ...d, sentAt: t - 5, wave: { ...d.wave, halted: true } };
        for (const data of [d, stale, stale]) rt.deliver({ kind: 'sitrep', from: line[k], to: h, data });
        return false;
      }
    });
    assert.equal(rt.plans[h], old);
    assert.equal(w.stopped, undefined);
  }
}
// A newly halted group beyond the original plan dwell exits on the
// next decision. The halt alone cannot justify a failed push or a barrage.
{
  const { rt, h, cycle, sent } = begin();
  const w = cycle(5);
  assert.equal(cycle(42, halt).stopped, 42);
  const stopped = sent.filter(([, o]) => o.wave?.stopped);
  assert.equal(stopped.length, w.members.length);
  cycle(42.1, halt);
  assert.equal(rt.plans[h].consolidate, w.axis);
  assert.equal(rt.plans[h].failedPush, false);
  assert.ok(!sent.some(([, o]) => o.posture === 'assault'));
}
// A routine effort refill after the recorded stop is not a new assignment.
// Keep the released wave (and its local refusals) until the force decision,
// even when the remaining roster no longer matches the released group.
{
  const { rt, h, cycle, sent } = begin();
  const w = cycle(5);
  assert.equal(cycle(10, halt).stopped, 10);
  cycle(20, (d, k) => {
    halt(d, k);
    if (k === 0) d.strength = 0.2;
  });
  assert.equal(rt.plans[h].wave, w);
  assert.equal(rt.plans[h].wave.stopped, 10);
  assert.ok(!sent.some(([, d]) => d.wave && d.wave.at !== w.at));
  cycle(30, (d, k) => {
    halt(d, k);
    if (k === 0) d.strength = 0.2;
  });
  assert.equal(rt.plans[h].why, 'coordinated assault stopped at ' + w.axis);
  assert.equal(rt.plans[h].consolidate, w.axis);
  assert.ok(!rt.plans[h].wave && !rt.plans[h].failedPush);
  assert.ok(sent.every(([, d]) => d.posture !== 'assault'));
}
console.log(
  'Halted course: independent stop, priority, dwell, delayed duplicates, protection, no restart, rollback and reset passed'
);
