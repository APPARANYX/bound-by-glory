'use strict';
/* freeMarch: forming up at a line is for an objective the enemy is believed to hold. Where the general believes nobody, his whole
 * main effort goes straight to it, because the first one there has it. Meeting the enemy on the way calls nobody back to a line,
 * also when the plan is weighed again. The attack after one that failed is a prepared one. Without the option he always forms up. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch'.split(
    ' '
  );
const battle = changes =>
  createBattle({
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
for (const missing of ['approachBarrage', 'clearObjective', 'coordinatedAssault', 'freeMarch'])
  for (const value of [false, undefined])
    assert.ok(!battle({ [missing]: value }).rt.flags.freeMarch, missing + ' is a prerequisite');

// ---- the general -------------------------------------------------------------------------------------------------
// One decision at a time on the reports given: his four line squads on their way to B (250, 250, 34 m), 90 m short of it.
function begin(changes) {
  const { rt } = battle(changes),
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice(),
    sent = [],
    traced = [],
    { send, trace } = rt;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.push([to, d]);
    return send.apply(this, arguments);
  };
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  function act(t, report) {
    rt.t = t;
    sent.length = traced.length = 0;
    for (const j of rt.children[h]) {
      const more = report && report(line.indexOf(j));
      if (!more) continue;
      const data = {
        sentAt: t - 1,
        assignedAt: 0.1,
        order: null,
        posture: 'defend',
        status: 'observe',
        size: 8,
        transit: 0,
        strength: 1,
        stress: 0,
        x: 250,
        z: 160,
        contact: null,
        ...more
      };
      rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  return { rt, h, line, sent, traced, act };
}
const marching = (t, seen) => k =>
  k < 0
    ? {}
    : {
        order: 'B',
        posture: 'assault',
        z: 100 + t, // gaining ground all the time
        contact: seen ? { x: 250, z: seen, conf: 1, observedAt: t - 1 } : null
      };
// Nobody reported near B: all four go at once, by the ordinary order to attack it. Off or absent, they form up as before.
for (const on of [true, false, undefined]) {
  const { line, sent, traced, act } = begin({ freeMarch: on }),
    p = act(0.1),
    orders = sent.filter(([, d]) => d.posture === 'assault');
  assert.deepEqual(orders.map(([j]) => j).sort(), line.slice().sort());
  assert.ok(orders.every(([, d]) => d.objectiveId === 'B' && !d.wave === !!on));
  assert.equal(!p.wave, !!on);
  assert.equal(
    traced.some(s => s === 'assembly: straight to B: nobody believed there'),
    !!on
  );
}
// The enemy reported on it, or within the 50 m of the general's own estimate, before he set out: a prepared attack.
for (const [z, formed] of [
  [250, true],
  [330, true],
  [340, false]
]) {
  const p = begin().act(5, k => k >= 0 && { contact: { x: 250, z, conf: 1, observedAt: 4 } });
  assert.equal(!!p.wave, formed, 'enemy at ' + z);
}
// A defended position is no open ground: he is told at the start who holds the objectives, so he forms up from his first order
// on. The defender knows what he knew. Without the option nobody tells the attacker, as in the battles until now.
for (const scenario of ['defense', 'strongpoint', 'village'])
  for (const on of [true, false]) {
    const b = battle({ scenario, squads: 3, enemySquads: 3, freeMarch: on }),
      { rt } = b,
      [us, ge] = ['us-hq', 'ge-hq'].map(id => rt.idOf(id)),
      all = Object.fromEntries(b.objectives.map(o => [o.id, { owner: 'ge', t: 0 }]));
    assert.deepEqual({ ...rt.objBelief[us] }, on ? all : {}, scenario);
    assert.deepEqual({ ...rt.objBelief[ge] }, all, scenario);
    while (b.time < 1) b.step();
    assert.ok(rt.plans[us].wave && !rt.plans[us].march, scenario + ': a prepared attack');
    rt.reset();
    assert.deepEqual({ ...rt.objBelief[us] }, on ? all : {}, scenario + ': the same after a reset');
  }
// He turns up while they are on the way. The plan is weighed again, more than once, and the attack goes on as it is.
{
  const { rt, h, sent, traced, act } = begin();
  act(0.1);
  let weighed = 0;
  for (let t = 10; t <= 60; t += 5) {
    const p = act(t, marching(t, t >= 20 && 250));
    weighed += traced.some(s => /^plan: stronger than believed at B/.test(s));
    assert.ok(!p.wave && p.focus === 'B' && !p.consolidate, 'at ' + t);
    assert.ok(
      sent.filter(([j]) => p.effort.includes(j)).every(([, d]) => d.posture === 'assault' && !d.wave)
    );
  }
  assert.ok(weighed > 0, 'the case weighs the plan again');
  assert.equal(rt.plans[h].march, 'B');
}
// That attack fails. Going back in against an enemy he now knows of is a prepared attack.
{
  const c = begin();
  c.act(0.1);
  const facing = (t, conf) => k => k >= 0 && { contact: { x: 250, z: 250, conf, observedAt: t - 1 } };
  let t = 42;
  for (; t <= 110 && !c.rt.plans[c.h].consolidate; t += 2)
    c.act(t, k => k >= 0 && { ...facing(t, 1)(k), order: 'B', posture: 'assault' });
  assert.equal(c.rt.plans[c.h].consolidate, 'B', 'stalled in front of it');
  let p;
  for (const after of [70, 120, 160, 170]) p = c.act(t + after, facing(t + after, 0.4));
  assert.deepEqual([p.consolidate, p.focus], [null, 'B'], 'weaker than before: he goes back in');
  assert.equal(p.wave?.axis, 'B');
}

// ---- the battle --------------------------------------------------------------------------------------------------
// It is worth more than 20 s on this map.
{
  const first = [true, false].map(on => {
    const b = battle({ freeMarch: on }),
      o = b.objectives.find(q => q.id === 'B');
    while (b.time < 150 && !b.bodyList(null, true).some(m => Math.hypot(m.x - o.x, m.z - o.z) <= o.r))
      b.step();
    return b.time;
  });
  assert.ok(
    first[0] < first[1] - 20,
    'first man on B after ' + first.map(t => t.toFixed(0)).join(' and ') + ' s'
  );
}
console.log(
  'Free march: flag chain, straight orders, known and near enemies, contact on the way, the attack after a failed one and the time gained passed'
);
