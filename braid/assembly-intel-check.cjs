'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
// Defold also bundles the tactics facade without the optional terrain ledger.
// The dormant feature must not make that bundle depend on the ledger at load.
const shell = {
  BraidTacticsCore: {},
  BraidTacticsSoldier: {},
  BraidTacticsSquad: {},
  BraidTacticsForce: { table: [] },
  BraidTacticsPost: {}
};
require('node:vm').runInNewContext(
  require('node:fs').readFileSync(require.resolve('./tactics.js'), 'utf8'),
  shell
);
assert.equal(typeof shell.BraidTactics.brief, 'function');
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
const { SRC } = require('./braid.js');
const enabled = { ...opts, selectiveCommitment: true, assemblyIntel: true };
function crossing(mode = 'clear') {
  const b = createBattle(enabled),
    { rt } = b,
    h = rt.idOf('us-hq'),
    m = b.bodies['us-s0-m0'],
    enemy = rt.idOf('ge-s0-m0');
  // Stage a short real walk. Only the chosen body is given a destination.
  // The world owns movement, continuity, sampling and the delayed report.
  Object.assign(rt.objectives.get('C'), { x: 109, z: 35, r: 5 });
  const step = rt.step,
    best = rt.bestTrack;
  rt.step = function (t) {
    rt.bestTrack = best;
    step.call(rt, t);
    rt.move(m.idx, 109, 35, 'dash');
    rt.bestTrack = function (i) {
      if (i !== m.idx) return best.call(rt, i);
      if (mode === 'blind') return null;
      return { sub: enemy, x: 211, z: 178, src: SRC.seen, vx: 0, vz: 0, seen: 0 };
    };
  };
  let gap = false;
  while (b.time < 25) {
    if (!gap && m.x > 98 && m.x < 103) {
      if (mode === 'gap') rt.footFix[m.idx].t -= b.dt;
      if (mode === 'transfer') rt.footFix[m.idx].sq = rt.idOf('us-s1');
      if (mode === 'relocated') rt.footFix[m.idx].x -= 20;
      gap = true;
    }
    b.step();
    const trip = rt.reports.ground?.[h]?.find(r => r.source === m.id && r.axis === 'C');
    if (trip) return { b, rt, trip, h, m };
  }
  return { b, rt, h, m };
}
const run = crossing();
assert.ok(run.trip, 'continuous foot journey from a deployment area must reach HQ');

const { rt, h, trip } = run;
assert.equal(trip.approach, '@us/slot-0');
assert.equal(trip.source, run.m.id);
assert.ok(
  trip.travelSeconds > 0 && trip.travelSeconds < trip.observedAt && trip.observedAt < trip.receivedAt
);
assert.equal(trip.receivedAt, run.b.time);
assert.equal(trip.reference.observedAt, 0);
const report = () => Tactics.brief(rt, h).assembly[0];
assert.equal(report().assessment.exposedSeconds, trip.travelSeconds);
const blind = crossing('blind');
assert.equal(blind.trip.travelSeconds, trip.travelSeconds);
assert.equal(Tactics.brief(blind.rt, blind.h).assembly[0].assessment.exposedSeconds, null);
for (const mode of ['gap', 'transfer', 'relocated']) assert.equal(crossing(mode).trip, undefined, mode);
const areas = rt.assemblyAreas[h],
  lookup = (x, z) => Tactics.assemblyAt(areas, x, z)?.id;
assert.ok(Object.isFrozen(areas) && areas.every(Object.isFrozen));
assert.equal(lookup(250, 35), '@us/line');
assert.equal(lookup(268, 32), '@us/reserve');
assert.equal(lookup(259, 33.5), undefined);
assert.equal(lookup(250, 220), undefined);
const Land = require('./tactics/force/terrain-ledger.js');
const fix = { x: 70, z: 35, t: 13, src: 12, transit: 0 };
const proof = (change = {}, issued = [], side = 'us') =>
  Land.shift(enabled, 14, side, 'C', issued, { a: fix, b: { ...fix, ...change } }, [trip], ['a', 'b'], areas);
assert.equal(proof().footEta.sources.fixes.length, 2);
assert.equal(proof({ x: 250 }).reason, 'mixed origins');
assert.equal(proof({ transit: 1 }).access, 'unknown');
assert.equal(proof({}, [], 'ge').access, 'unknown');
assert.equal(proof({}, [{ id: 'B', x: 70, z: 35, radius: 10 }]).origin, 'B');
const bad = [
  { side: 'ge' },
  { approach: '@ge/slot-0' },
  { axis: 'wrong' },
  { assemblyEpoch: 0 },
  { source: 'ge-s0-m0' },
  { source: 'us-s1-m0' },
  { direction: 'outbound' },
  { mobility: 'truck' }
];
rt.deliver({
  kind: 'sitrep',
  from: rt.idOf('us-s0'),
  to: h,
  data: { sentAt: 13, ground: bad.map(change => ({ ...trip, ...change })) }
});
assert.equal(rt.reports.ground[h].length, 1);
rt.t = 31;
assert.equal(report().assessment.travelSeconds, trip.travelSeconds);
assert.equal(report().assessment.exposedSeconds, null);
rt.t = trip.observedAt + 31;
assert.equal(report().reason, 'expired');
rt.reset(4);
assert.ok(!rt.footFix && !rt.pendingGround && !rt.reports.ground);
for (const name of [...Object.keys(flags), 'selectiveCommitment', 'assemblyIntel']) {
  const control = createBattle({ ...enabled, [name]: false }).rt;
  assert.ok(!control.flags.assemblyIntel && !control.assemblyAreas, name);
}
// Replay the actual walk at a later consolidation with a fresh squad
// report from each mover. Preserve its elapsed time and sighting age.
function stage({
  on = true,
  mixed = false,
  noSight = false,
  missing = false,
  second = false,
  hidden = false,
  blocked = false,
  young = false,
  protectedSquad = false,
  riding = false,
  stale = false,

  pinnedSize = 8,
  withoutCrossing = false
} = {}) {
  const { rt } = createBattle({ ...enabled, assemblyIntel: on }),
    h = rt.idOf('us-hq'),
    p = rt.plans[h],
    kids = rt.children[h];
  const line = kids.filter(j => j !== p.reserve),
    [pinned, other] = line;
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
  Object.assign(rt.objectives.get('C'), { x: 109, z: 35, r: 5 });
  rt.objectives.get('B').priority = 2.5;
  const ground = [
    {
      ...trip,
      observation: trip.approach + '/75',
      observedAt: 75,
      reference: noSight ? undefined : { ...trip.reference, observedAt: 75 - trip.observedAt }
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
        x: j === pinned ? 100 : mixed && j === other ? 250 : 70,
        z: j === pinned ? 250 : 35,
        ground: !withoutCrossing && j === rt.idOf('us-s0') ? ground : undefined,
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
  {
    rt.reset(4);
    assert.equal(rt.plans.length, 0);
    Tactics.prepare(rt);
    assert.equal(rt.plans[h].courseChoice.selected, 'initial');
    return out;
  }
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
assert.equal(chosen.passage.origin, trip.approach);
const riding = stage({ riding: true });
assert.deepEqual(riding.effort, movers.slice(1));
assert.deepEqual(riding.choice.allocation.main, { power: 16, denominator: 24, share: 2 / 3 });
assert.equal(stage({ pinnedSize: 16 }).choice.allocation.main.share, 0.6);
for (const args of [
  { on: false },
  { mixed: true },
  { missing: true },
  { young: true },
  { noSight: true },
  { pinnedSize: 17 },
  { blocked: true },
  { stale: true },
  { second: true },
  { protectedSquad: true },
  { withoutCrossing: true }
]) {
  const check = stage(args);
  assert.equal(check.hold, 'B', JSON.stringify(args));
  assert.ok(!check.sent.some(x => x.posture === 'assault'));
}
console.log('Assembly intelligence passed physical, delayed, scoped, age, reset, order and refusal checks.');
