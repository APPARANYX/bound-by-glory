'use strict';
/* resumedAssault: how a recovery ends. The general goes back to the axis his attack failed on once the balance there has
 * changed, on the ledger's own test, and with the squads that still face the enemy there. An assault that only stopped leaves no
 * ledger record, so it is held to the balance noted when the recovery began. And when the objective becomes his, the recovery is
 * over. Without the option a recovery never ends on that axis: it was compared to itself, by squads that had to be out of contact. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault'.split(
    ' '
  );
function begin(changes = {}) {
  const b = createBattle({
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice(),
    sent = [],
    traced = [];
  const { send, trace } = rt;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.push([to, d]);
    return send.apply(this, arguments);
  };
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  // One general's decision on the reports given.
  function act(t, report) {
    rt.t = t;
    sent.length = traced.length = 0;
    for (const j of rt.children[h]) {
      const k = line.indexOf(j),
        changes = report(k);
      if (!changes) continue;
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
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
          z: 160 + k,
          contact: null,
          ...changes
        }
      });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  return { rt, h, line, sent, traced, act };
}
// The enemy at B as every line squad reports him, 90 m short of it. `conf` is how much of him there is.
const facing = (t, conf) => k => ({
  contact: k < 0 || !conf ? null : { x: 250, z: 250, conf, observedAt: t - 1 }
});
const assaults = sent => sent.filter(([, d]) => d.posture === 'assault').map(([, d]) => d.objectiveId);

for (const missing of ['resumedAssault', 'contactAssault', 'haltedCourse'])
  for (const value of [false, undefined])
    assert.ok(!begin({ [missing]: value }).rt.flags.resumedAssault, missing + ' is a prerequisite');

// An assault that stopped: one squad halts at 10 s, and the general recovers from 30 s.
function stopped(changes) {
  const c = begin(changes);
  c.act(0.1, () => null);
  const w = c.rt.plans[c.h].wave;
  const wave = (t, halted) => k => ({
    ...facing(t, 1)(k),
    order: 'B',
    posture: 'assault',
    assignedAt: w.at,
    x: w.x,
    z: w.z,
    wave: {
      squad: c.rt.ext[k < 0 ? c.rt.plans[c.h].reserve : c.line[k]],
      at: w.at,
      axis: 'B',
      ready: true,
      halted
    }
  });
  c.act(5, wave(5, false));
  c.act(10, wave(10, true));
  const p = c.act(31, wave(31, true));
  assert.equal(p.consolidate, 'B');
  assert.equal(p.consolidatedCulminated, false);
  assert.equal(c.rt.ledgers[c.h].culm.B, undefined);
  return c;
}
{
  const c = stopped();
  // Not in the first 60 s, however weak he looks, and not while as much of him is met there as when it stopped.
  assert.equal(c.act(80, facing(80, 0.4)).consolidate, 'B');
  for (const t of [92, 100, 200]) assert.equal(c.act(t, facing(t, 1)).consolidate, 'B');
  // Nor when nobody has a look at it: unknown is not weak.
  assert.equal(c.act(232, () => null).consolidate, 'B');
  // Half of him gone, on fresh reports: the squads in contact with him go back in.
  const p = c.act(240, facing(240, 0.4));
  assert.deepEqual([p.consolidate, p.focus, p.steps], [null, 'B', ['B']]);
  assert.ok(p.effort.length >= 3 && !p.effort.includes(p.reserve) && !p.reserveOut);
  assert.ok(assaults(c.sent).length && assaults(c.sent).every(id => id === 'B'));
  assert.ok(c.traced.some(s => /^axis: consolidation at B ends: us-s\d report \d+ s old/.test(s)));
}
for (const change of [{ resumedAssault: false }, { resumedAssault: undefined }]) {
  const c = stopped(change);
  for (const t of [92, 160, 240, 400]) assert.equal(c.act(t, facing(t, 0.4)).consolidate, 'B');
}
// A way back that a fresh report says is shut stays shut.
{
  const c = stopped();
  c.rt.reports.shiftAccess = () => ({ access: 'blocked', reason: 'blocked' });
  assert.equal(c.act(240, facing(240, 0.4)).consolidate, 'B');
}

// An attack the ledger culminated: its own hold of 160 s and its own changed balance still rule.
function culminated(changes) {
  const c = begin(changes);
  for (let t = 42; t <= 100 && !c.rt.plans[c.h].consolidate; t += 2)
    c.act(t, k => (k < 0 ? {} : { ...facing(t, 1)(k), order: 'B', posture: 'assault' }));
  const p = c.rt.plans[c.h];
  assert.equal(p.consolidate, 'B');
  assert.equal(p.consolidatedCulminated, true);
  return { ...c, from: p.consolidatedAt };
}
for (const on of [true, false]) {
  const c = culminated({ resumedAssault: on });
  for (const after of [70, 120, 158])
    assert.equal(c.act(c.from + after, facing(c.from + after, 0.4)).consolidate, 'B');
  assert.equal(c.act(c.from + 164, facing(c.from + 164, 0.8)).consolidate, 'B', 'down by too little');
  const p = c.act(c.from + 170, facing(c.from + 170, 0.4));
  assert.equal(p.consolidate, on ? null : 'B');
  assert.equal(assaults(c.sent).length > 0, on);
}

// The objective becomes his while he recovers: he holds it, once, and says on whose report.
for (const on of [true, false]) {
  const c = culminated({ resumedAssault: on }),
    t = c.from + 20;
  c.rt.objBelief[c.h] = { B: { owner: 'us', t: t - 1 } };
  const p = c.act(t, k => ({ ...facing(t, 1)(k), z: 240 + k }));
  assert.equal(p.consolidate, on ? null : 'B');
  assert.equal(assaults(c.sent).length, 0);
  if (!on) continue;
  assert.equal(p.why, 'B taken while recovering');
  assert.deepEqual([p.steps, p.focus], [[], 'B']);
  assert.ok(c.traced.some(s => /^axis: consolidation at B ends: us-s\d/.test(s)));
  assert.equal(
    c.act(t + 1, k => ({ ...facing(t + 1, 1)(k), z: 240 + k })),
    p,
    'decided once'
  );
}
console.log(
  'Resumed assault: flag chain, changed balance after a stop and after a culmination, unknown and shut ways, and a win while recovering passed'
);
