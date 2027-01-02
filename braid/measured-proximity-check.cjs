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
  openingCommitment: true
};
// Drive the real order path from delayed squad reports. Four squads
// attack B. Three start far out and each lose one man at the last sample.
// The closest joins later, without a loss. No physical position is input.
function trial({
  enabled = true,
  span = 49,
  range = 13,
  gain = 7,
  nearGain = gain,
  change,
  hidden = false
} = {}) {
  const { rt } = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 5,
    enemySquads: 5,
    trucks: 2,
    ...flags,
    ...(enabled === 'omit' ? {} : { measuredProximity: enabled })
  });
  const h = rt.idOf('us-hq'),
    initial = rt.plans[h],
    group = initial.effort.slice(),
    o = rt.objectives.get('B');
  assert.equal(initial.focus, 'B');
  assert.equal(group.length, 4);
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') sent.push([rt.ext[to], data.posture, data.objectiveId]);
    return send.apply(this, arguments);
  };
  const start = 99 - span;
  const times = [41, 45, 49, 50, 53, 57, 61, 65, 69, 73, 77, 81, 85, 89, 93, 99];
  if (!times.includes(start)) times.push(start);
  for (const t of times.sort((a, b) => a - b)) {
    rt.t = t + 1;
    sent.length = 0;
    for (const [k, j] of group.entries()) {
      const close = k === 0;
      const first = close ? start : 41;
      if (close && change === 'stale' && t > 81) continue;
      const d =
        (close ? range : 70 + k * 10) + (close ? nearGain : gain) * Math.min(1, (99 - t) / (99 - first));
      const reset = close && t >= 81;
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t,
          assignedAt: reset && change === 'epoch' ? 81 : 1,
          order: 'B',
          posture: close && t === 81 && change === 'defend' ? 'defend' : 'assault',
          x: o.x,
          z: o.z - d,
          transit: close && (t < start || (t === 81 && change === 'truck')) ? 1 : 0,
          strength: !close && t === 99 ? 7 / 8 : 1,
          size: 8,
          stress: 0,
          // Pressure starts late enough that low-gain controls without
          // losses cannot trip the high-contact veto before the last sample.
          contact: t >= 61 ? { x: o.x, z: o.z, observedAt: t, conf: 0.8 } : null
        }
      });
    }
    if (hidden) {
      for (const j of group) {
        rt.f.x[j] = 480;
        rt.f.z[j] = 21;
        rt.f.strength[j] = 0.02;
      }
      rt.f.x[rt.idOf('ge-s0')] = 100;
      for (const objective of rt.objectives.values()) objective.owner = 'ge';
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
    if (t < 99) assert.equal(rt.plans[h].focus, 'B', String(t));
  }
  const brief = Tactics.brief(rt, h);
  const raw = rt.ledgers[h].last.B;
  assert.equal(brief.axes.B.near, raw.near);
  assert.equal(brief.axes.B.measuredNear, raw.measuredNear);
  assert.equal(brief.reserveOut, false);
  const result = {
    stats: rt.ledgers[h].last.B,
    culminated: brief.axes.B.culminated,
    focus: brief.focus,
    steps: brief.steps,
    consolidate: brief.consolidate,
    why: brief.why,
    sent
  };
  rt.reset(4);
  assert.ok(!rt.ledgers && !rt.plans.length);
  return result;
}
function expectCourse(result, stop) {
  assert.equal(result.culminated, stop);
  assert.equal(result.focus, stop ? null : 'B');
  assert.equal(result.consolidate, stop ? 'B' : null);
  assert.deepEqual(result.steps, stop ? [] : ['B']);
  if (stop) assert.equal(result.why, 'axis culminated at B');
  assert.deepEqual(
    result.sent,
    [0, 1, 2, 3, 4].map(k => [
      'us-s' + k,
      stop || k === 3 ? 'defend' : 'assault',
      stop || k === 3 ? null : 'B'
    ])
  );
}

// The closest squad spent the first part of the window in transit. Its
// 49 seconds on foot cannot supply proximity for the three judged squads.
const original = trial({ enabled: 'omit' });
assert.deepEqual(trial({ enabled: false }), original);
assert.ok(!Object.hasOwn(original.stats, 'measuredNear'));
expectCourse(original, false);
const corrected = trial();
expectCourse(corrected, true);
assert.deepEqual(corrected.stats, { ...original.stats, measuredNear: 80 });
assert.deepEqual(
  [
    corrected.stats.squads,
    corrected.stats.men,
    corrected.stats.cost,
    corrected.stats.ground,
    corrected.stats.near
  ],
  [3, 21, 3, 7, 13]
);
assert.deepEqual(trial({ hidden: true }), corrected);
assert.deepEqual(trial({ span: 6 }), corrected);
assert.deepEqual(trial({ span: 6, enabled: false }), original);

// A short excursion in a truck, a defensive interval or a new assignment
// each breaks the count even with 58 s between the first and latest fixes.
for (const change of ['truck', 'defend', 'epoch']) {
  const result = trial({ span: 58, change });
  assert.deepEqual(result, corrected, change);
}
const stale = trial({ span: 58, change: 'stale' });
assert.deepEqual([stale.stats.near, stale.stats.measuredNear], [80, 80]);
expectCourse(stale, true);

// Exactly 50 s qualifies. Progress remains a manpower-weighted group
// measure; the nearest squad can be stationary while the others advance.
const still = trial({ span: 50, nearGain: 0 });
assert.deepEqual(
  [still.stats.squads, still.stats.men, still.stats.ground, still.stats.measuredNear],
  [4, 29, 5.1, 13]
);
expectCourse(still, false);
for (const [range, gain, near, ground, stop] of [
  [40, 5, 40, 5, false],
  [41, 5, 41, 5, true],
  [40, 4.9, 40, 4.9, true],
  [40.49, 4.96, 40, 5, false],
  [40.5, 5, 41, 5, true],
  [41, 15, 41, 15, false]
]) {
  const result = trial({ span: 50, range, gain });
  assert.deepEqual([result.stats.near, result.stats.measuredNear, result.stats.ground], [near, near, ground]);
  expectCourse(result, stop);
}
for (const key of Object.keys(flags)) {
  const { rt } = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 5,
    ...flags,
    measuredProximity: true,
    [key]: false
  });
  assert.ok(!rt.flags.measuredProximity, key);
}
console.log(
  'Measured proximity passed dismount, span, continuity, rounding, orders, hidden swaps and reset.'
);
