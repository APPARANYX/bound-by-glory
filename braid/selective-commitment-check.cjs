'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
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
  mutualSupport: true
};
const opts = { scenario: 'meeting', seed: 4, squads: 5, ...flags };
const trip = (axis, exposure) => ({
  side: 'us',
  axis,
  approach: 'B',
  direction: 'inbound',
  mobility: 'foot',
  source: 'us-s0-m0',
  observation: axis,
  kind: 'traversed',
  complete: true,
  observedAt: 35,
  travelSeconds: 20,
  reference: { x: 220, z: 115, observedAt: 12 },
  cover: 'partial',
  exposedSeconds: exposure
});
function stage({
  on = true,
  missing = false,
  second = false,
  hidden = false,
  blocked = false,
  young = false,
  protectedSquad = false,
  riding = false,
  stale = false,
  held = false,
  pinnedSize = 8,
  withoutCrossing = false,
  garrison = false,
  keep = false
} = {}) {
  const { rt } = createBattle({ ...opts, selectiveCommitment: on }),
    h = rt.idOf('us-hq'),
    p = rt.plans[h],
    kids = rt.children[h];
  const line = kids.filter(j => j !== p.reserve),
    [pinned, other, observer] = line;
  p.g2log = Object.fromEntries(line.map(j => [j, 12]));
  rt.t = 80;
  Object.assign(p, {
    focus: null,
    consolidate: 'B',
    consolidatedAt: young ? 70 : 10,
    steps: [],
    step: 0,
    effort: [],
    holdAt: {},
    lastKid: kids.at(-1),
    committedAt: 10
  });
  for (const k of line) p.holdAt[k] = { x: k === pinned ? 100 : 250, z: 250 };
  for (const id of ['A', 'C'])
    Object.assign(rt.objectives.get(id), { priority: 2.4, x: id === 'A' ? 175 : 325 });
  rt.objectives.get('B').priority = 2.5;
  if (held || garrison) {
    rt.objBelief[h] = {};
    rt.objBelief[h].B = { owner: 'us', t: 79 };
    if (garrison) p.garrison[other] = 'B';
  }
  const ground = [
    {
      ...trip('C', 2),
      source: rt.ext[observer] + '-m0',
      observedAt: 75,
      reference: { x: 220, z: 115, observedAt: 52 }
    }
  ];
  if (blocked) ground.push({ ...ground[0], observation: 'blocked', kind: 'blocked', observedAt: 78 });
  if (protectedSquad)
    p.g2 = {
      [other]: {
        course: 'defendObserve',
        axis: 'B',
        at: 75,
        until: 115,
        x: 250,
        z: 250,
        r: 25,
        lookX: 200,
        lookZ: 250
      }
    };
  for (const j of kids)
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: stale && j === other ? 60 : 79,
        assignedAt: 1,
        posture: 'defend',
        order: 'B',
        size: missing && j === pinned ? undefined : j === pinned ? pinnedSize : 8,
        strength: 1,
        stress: 0,
        transit: riding && j === other ? 1 : 0,
        x: j === pinned ? 100 : 250,
        z: 250,
        ground: !withoutCrossing && j === observer ? ground : undefined,
        ...(j === pinned || (second && j === other)
          ? { contact: { x: 110, z: 250, conf: 0.5, observedAt: 79 } }
          : {})
      }
    });
  if (hidden) {
    for (const j of kids) rt.f.x[j] += 300;
    rt.f.x[rt.idOf('ge-s0')] += 400;
    for (const o of rt.objectives.values()) o.owner = 'ge';
  }
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive')
      sent.push({
        to: rt.ext[to],
        objective: data.objectiveId,
        posture: data.posture,
        x: data.x,
        z: data.z,
        mission: data.mission
      });
    return send.apply(this, arguments);
  };
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  const plan = rt.plans[h],
    out = {
      choice: plan.courseChoice,
      focus: plan.focus,
      hold: plan.consolidate,
      effort: plan.effort.map(j => rt.ext[j]),
      line: line.map(j => rt.ext[j]),
      reserve: rt.ext[p.reserve],
      sent
    };
  if (!keep) {
    rt.reset(4);
    assert.equal(rt.plans.length, 0);
    Tactics.prepare(rt);
    assert.equal(rt.plans[h].courseChoice.selected, 'initial');
    return out;
  }
  return { ...out, rt, h };
}
const result = stage();
assert.equal(result.focus, 'C', 'a clear 75% can leave B without the engaged holder');
const chosen = result.choice.candidates.find(c => c.axis === 'C');
const movers = result.line.slice(1);
assert.equal(result.choice.selected, 'shift');
assert.deepEqual(chosen.power, { power: 24, denominator: 32, share: 0.75 });
assert.deepEqual(chosen.members, movers);
assert.deepEqual(chosen.passage.movers, movers);
assert.deepEqual(
  chosen.passage.footEta.sources.fixes.map(r => r.source),
  movers
);
assert.deepEqual(result.choice.departure.members, movers);
assert.deepEqual(result.effort, movers);
assert.deepEqual(
  result.sent.filter(x => x.posture === 'assault').map(x => x.to),
  movers
);
assert.ok(result.sent.filter(x => x.posture === 'assault').every(x => x.objective === 'C'));
assert.equal(result.sent.find(x => x.to === result.reserve).posture, 'defend');
assert.deepEqual(stage({ hidden: true }), result);
const guard = stage({ held: true });
const staying = guard.sent.find(x => x.to === guard.line[0]);
assert.deepEqual([staying.posture, staying.objective, staying.x, staying.z], ['defend', null, 100, 250]);
assert.equal(stage({ pinnedSize: 16 }).choice.allocation.main.share, 0.6);
for (const args of [
  { on: false },
  { second: true },
  { pinnedSize: 17 },
  { stale: true },
  { missing: true },
  { protectedSquad: true },
  { blocked: true },
  { withoutCrossing: true },
  { young: true }
]) {
  const check = stage(args);
  assert.equal(check.hold, 'B', JSON.stringify(args));
  assert.ok(!check.sent.some(x => x.posture === 'assault'));
  if (args.protectedSquad)
    assert.equal(check.sent.find(x => x.to === check.line[1]).mission, 'defendObserve');
}
for (const arg of ['garrison', 'riding']) {
  const check = stage({ [arg]: true });
  assert.deepEqual(check.effort, movers.slice(1));
  assert.deepEqual(check.choice.allocation.main, { power: 16, denominator: 24, share: 2 / 3 });
  if (arg === 'garrison') assert.equal(check.sent.find(x => x.to === check.line[1]).objective, 'B');
}
for (const key of Object.keys(flags))
  assert.equal(
    createBattle({ ...opts, selectiveCommitment: true, [key]: false }).rt.flags.selectiveCommitment,
    undefined,
    key
  );
for (const value of [undefined, false, 1, 'true'])
  assert.equal(createBattle({ ...opts, selectiveCommitment: value }).rt.flags.selectiveCommitment, undefined);
// A same-plan recommit must keep the selected movers in the brief, not only
// in the internal plan state.
const replay = stage({ keep: true });
const before = replay.rt.plans[replay.h];
replay.rt.t = 81;
before.lastKid = replay.rt.children[replay.h][0];
Tactics.tables[KIND.FORCE][0].run({ rt: replay.rt, i: replay.h, t: replay.rt.t });
const after = replay.rt.plans[replay.h];
assert.deepEqual(after.courseChoice.departure, after.departure);
console.log(
  'G4b7 selective commitment passed through force orders, membership, 60% boundary, protections, evidence, reset and rollback'
);
