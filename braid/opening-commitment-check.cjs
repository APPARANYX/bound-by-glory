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
function start(extra = {}) {
  const b = createBattle({ scenario: 'meeting', seed: 4, squads: 5, enemySquads: 5, ...flags, ...extra });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    p = rt.plans[h];
  const line = rt.children[h].filter(j => j !== p.reserve);
  return { b, rt, h, p, line };
}
for (const key of Object.keys(flags)) assert.ok(!start({ [key]: false }).rt.flags.openingCommitment, key);
const prior = start({ openingCommitment: false });
assert.equal(prior.p.effort.length, 3);
assert.ok(!prior.p.opening);
for (const squads of [2, 3]) {
  const r = start({ squads });
  assert.equal(r.p.reserve, -1);
  assert.equal(r.p.opening, undefined);
  assert.deepEqual(r.p.effort, start({ squads, openingCommitment: false }).p.effort);
}
function initial(trucks, hidden = false) {
  const { b, rt, h, p, line } = start({ trucks });
  const brief = b.tactics.brief(rt, h);
  const { opening } = brief;
  assert.deepEqual(p.steps, prior.p.steps);
  assert.equal(p.score, prior.p.score);
  assert.equal(opening.axis, p.focus);
  assert.equal(opening.line, 4);
  assert.equal(opening.lifts, trucks === true ? 2 : Math.min(4, trucks));
  assert.deepEqual(
    opening.members,
    line.map(j => rt.ext[j])
  );
  assert.equal(opening.reserve, rt.ext[p.reserve]);
  assert.ok(!opening.members.includes(opening.reserve));
  assert.equal(brief.reportedPower.denominator, null);
  const row = brief.courseChoice.candidates.find(c => c.plan === p.id);
  assert.deepEqual(row.members, opening.members);
  assert.equal(row.power.share, null);
  assert.equal(row.confidence, 0);
  assert.equal(row.passage, null);
  assert.ok(!p.departure);
  if (opening.lifts >= 2) {
    assert.equal(opening.cases.find(v => v.riding === 2 && v.protectedCount === 0).feasible, true);
    assert.equal(opening.cases.find(v => v.riding === 2 && v.protectedCount === 1).feasible, false);
  }
  opening.members.length = 0;
  assert.equal(p.opening.members.length, 4);
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') sent.push([rt.ext[to], data.posture, data.objectiveId]);
    return send.apply(this, arguments);
  };
  if (hidden) {
    for (const j of line) {
      rt.f.x[j] += 100;
      rt.f.strength[j] = 0.02;
    }
    for (const o of rt.objectives.values()) o.owner = 'ge';
    rt.f.x[rt.idOf('ge-s0')] -= 140;
  }
  rt.t = 0.1;
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  assert.deepEqual(
    sent.filter(v => v[1] === 'assault'),
    line.map(j => [rt.ext[j], 'assault', p.focus])
  );
  assert.ok(sent.some(v => v[0] === rt.ext[p.reserve] && v[1] === 'defend'));
  rt.reset(4);
  assert.ok(!rt.plans.length);
  return sent;
}
for (const trucks of [0, true, 2, 4]) assert.deepEqual(initial(trucks), initial(trucks, true));

function stage({ riding = [], protectedIds = [], omit = -1, weak = -1, enabled = true } = {}) {
  const { rt, h, p, line } = start({ trucks: 2, openingCommitment: enabled });
  const original = p.opening;
  rt.t = 10;
  for (const id of protectedIds) {
    (p.g2 || (p.g2 = {}))[line[id]] = {
      course: 'pullBackObserve',
      axis: p.focus,
      at: 5,
      until: 65,
      x: 250,
      z: 24,
      r: 25,
      lookX: 250,
      lookZ: 250
    };
  }
  for (const [id, j] of line.entries())
    if (id !== omit)
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: 9,
          assignedAt: 1,
          order: p.focus,
          posture: 'assault',
          x: 250,
          z: 35,
          transit: riding.includes(id) ? 0.01 : 0,
          strength: id === weak ? 0.75 : 1,
          size: 8,
          stress: 0
        }
      });
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  const current = rt.plans[h];
  assert.equal(current.reserveOut, false);
  assert.ok(!current.effort.includes(p.reserve));
  assert.equal(current.opening, original);
  for (const id of protectedIds) assert.ok(!current.effort.includes(line[id]));
  return {
    main: p.courseChoice.allocation?.main,
    consolidate: current.consolidate,
    steps: current.steps,
    why: current.why
  };
}
for (let i = 0; i < 4; i++) {
  const pull = stage({ protectedIds: [i], weak: i });
  assert.deepEqual(pull.main, { power: 24, denominator: 30, share: 0.8 });
  assert.ok(pull.steps.length);
  assert.equal(stage({ omit: i }).main.share, null);
  for (let j = i + 1; j < 4; j++) {
    const lift = stage({ riding: [i, j] });
    assert.deepEqual(lift.main, { power: 16, denominator: 16, share: 1 });
    assert.ok(lift.steps.length);
    for (let k = 0; k < 4; k++)
      if (k !== i && k !== j) {
        const short = stage({ riding: [i, j], protectedIds: [k] });
        assert.equal(short.main.share, 0.5);
        assert.equal(short.consolidate, 'B');
        assert.equal(short.steps.length, 0);
      }
  }
}
assert.equal(stage({ enabled: false, protectedIds: [1], weak: 1 }).main.share, 16 / 30);
assert.equal(stage({ enabled: false, riding: [0, 2] }).main.share, 0.5);
assert.equal(stage({ protectedIds: [0, 1] }).consolidate, 'B');
console.log(
  'Opening roster, original dispatch, reserve, hidden swaps, rider and withdrawal permutations, fallback and reset passed'
);
