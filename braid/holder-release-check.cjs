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
  jointRendezvous: true
};
const opts = { scenario: 'meeting', seed: 4, squads: 5, ...flags };

function fixture({
  contactNear = false,
  noHelper = false,
  stale = false,
  hidden = false,
  on = true,
  unsafe = false,
  holdHelper = false,
  eyesOnly = false,
  allHeld = false,
  missingFix = false,
  borrow = true,
  noFree = true,
  holderContact = null,
  outside = false,
  protectedHelper = false,
  holderGarrison = false,
  holderMain = false
} = {}) {
  const b = createBattle({ ...opts, jointRendezvous: on, holderRelease: borrow }),
    { rt } = b,
    h = rt.idOf('us-hq'),
    P = rt.plans[h];
  const kids = rt.children[h],
    target = kids[0],
    helper = kids[1],
    other = kids[2],
    last = kids[4];
  assert.notEqual(helper, P.reserve);
  rt.t = 40;
  P.steps = [];
  P.step = 0;
  P.focus = null;
  P.effort = [];
  P.consolidate = 'B';
  P.consolidatedAt = 20;
  P.lastKid = last;
  P.holdAt = { [target]: { x: 250, z: 150 } };
  if (!eyesOnly || holdHelper) P.holdAt[helper] = { x: 210, z: 150 };
  const fix = (
    j,
    { x = 250, z = 150, contact = null, sentAt = 39, posture = 'defend', reaction, status = 'observe' } = {}
  ) =>
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        x,
        z,
        contact,
        sentAt,
        assignedAt: 1,
        posture,
        order: null,
        strength: 0.9,
        size: 8,
        stress: 0,
        transit: 0,
        reaction,
        status
      }
    });
  const threat = { x: 250, z: contactNear ? 180 : 240, conf: 0.8, observedAt: 39 };
  fix(target, { contact: threat });
  fix(helper, {
    x: outside ? 180 : noHelper ? 20 : 210,
    z: noHelper ? 450 : 150,
    sentAt: stale ? 20 : 39,
    contact: holderContact
  });
  fix(other, { x: 185, z: 150 }); // second legal but slower, or disqualified below
  fix(P.reserve, { x: 240, z: 150 });
  fix(last, { x: 240, z: 150 });
  P.garrison[last] = 'A';
  if (noHelper || stale || noFree) P.garrison[other] = 'C';
  if (holderGarrison) P.garrison[helper] = 'C';
  if (holderMain) P.effort = [helper];
  if (protectedHelper)
    P.g2 = {
      [helper]: {
        course: 'defendObserve',
        kind: 'test',
        at: 30,
        until: 160,
        x: 210,
        z: 150,
        r: 25,
        lookX: 210,
        lookZ: 150
      }
    };
  // For an unsafe retreat, put a second reported contact behind target.
  if (unsafe) fix(other, { x: 250, z: 80, contact: { x: 250, z: 80, conf: 1, observedAt: 39 } });
  if (eyesOnly) {
    // No distress, no recent reports within eyes range. Only the
    // designated observer is eligible for the bounded quiet mission.
    for (const j of kids) {
      fix(j, { x: 250, z: 20 });
      if (j !== helper || allHeld) P.holdAt[j] = { x: 250, z: 20 };
    }
  }
  if (missingFix) {
    // Fresh contact and position, but incomplete strength/size evidence.
    rt.deliver({
      kind: 'sitrep',
      from: target,
      to: h,
      data: {
        x: 250,
        z: 20,
        contact: { x: 250, z: 100, conf: 0.8, observedAt: 39 },
        sentAt: 39,
        assignedAt: 1,
        posture: 'defend',
        order: null,
        strength: 0.9,
        stress: 0,
        transit: 0,
        status: 'observe'
      }
    });
  }
  if (hidden) {
    for (const j of kids) rt.f.x[j] += 400;
    rt.f.x[rt.idOf('ge-s0')] += 200;
    for (const o of rt.objectives.values()) o.owner = 'ge';
    Object.defineProperty(rt, 'terrain', {
      get() {
        throw Error('force read hidden terrain');
      }
    });
  }
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') {
      sent.push({ to, data: { ...data } });
      if (data.posture === 'assault') {
        assert.equal(data.objectiveId, rt.plans[h].focus);
        assert.ok(rt.plans[h].effort.includes(to));
        assert.ok(!rt.plans[h].g2?.[to] || rt.plans[h].g2[to].until <= rt.t);
      }
    }
    return send.apply(this, arguments);
  };
  const run = () => Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  run();
  return { b, rt, h, target, helper, other, P: rt.plans[h], fix, run, sent };
}

const plan = f => f.rt.plans[f.h];
const mission = (f, j) => plan(f).g2[j];
function report(
  f,
  j,
  m,
  {
    status = 'arrived',
    x = m.x,
    z = m.z,
    at = m.reaction.at,
    partner = m.reaction.partner,
    area = { x: m.x, z: m.z, r: m.r, until: m.until },
    observedAt = f.rt.t - 1,
    sentAt = f.rt.t - 1
  } = {}
) {
  f.fix(j, { x, z, sentAt, reaction: { at, kind: m.reaction.kind, partner, status, observedAt, area } });
}

const f = fixture(),
  h = mission(f, f.helper),
  t = mission(f, f.target);
const initialHelper = structuredClone(h);
assert.equal(h?.reaction?.kind, 'helper', 'clear holder may be borrowed when no free helper exists');
assert.equal(f.rt.flags.holderRelease, true);
assert.equal(t.reaction.partner, f.rt.ext[f.helper]);
assert.equal(h.holderRelease.source, 39);
assert.deepEqual(h.holderRelease.ground, { x: 210, z: 150, r: 25 });
assert.ok(
  f.sent.some(
    o =>
      o.to === f.helper &&
      o.data.reactionKind === 'helper' &&
      o.data.posture === 'defend' &&
      o.data.objectiveId == null
  )
);
assert.equal(f.P.holderReleased[f.helper], 40);
assert.equal(h.until, t.until);
f.rt.t = 43;
f.run();
assert.equal(mission(f, f.helper).reaction.at, 40, 'next cycle keeps committed helper');
assert.equal(mission(f, f.helper).until, h.until);
report(f, f.helper, h);
report(f, f.target, t);
f.run();
assert.equal(mission(f, f.target).jointReceipt.helper.squad, f.rt.ext[f.helper]);
assert.equal(
  f.rt.traces.filter(x => x.action === 'reaction' && x.why.startsWith('holder release ')).length,
  1
);

const replan = fixture();
const beforeReplan = mission(replan, replan.helper);
replan.P.lastKid = replan.rt.children[replan.h].at(-2); // existing newcomer recommit path
replan.rt.t = 43;
replan.run();
assert.equal(mission(replan, replan.helper).reaction.at, beforeReplan.reaction.at);
assert.equal(mission(replan, replan.helper).until, beforeReplan.until);
assert.equal(mission(replan, replan.helper).holderRelease.at, 40);
assert.ok(!plan(replan).effort.includes(replan.helper));
assert.equal(plan(replan).garrison[replan.helper], undefined);

const free = fixture({ noFree: false });
assert.equal(mission(free, free.target).reaction.partner, free.rt.ext[free.other]);
assert.equal(mission(free, free.other).holderRelease, undefined);
assert.equal(mission(free, free.helper), undefined);

for (const opts of [
  { borrow: false },
  { stale: true },
  { outside: true },
  { holderContact: { x: 210, z: 150, observedAt: 39, conf: 1 } },
  { contactNear: true },
  { holderGarrison: true },
  { holderMain: true },
  { protectedHelper: true },
  { on: false }
]) {
  const q = fixture(opts);
  assert.ok(!mission(q, q.helper)?.holderRelease, JSON.stringify(opts));
  assert.ok(!q.sent.some(o => o.to === q.helper && o.data.reactionKind === 'helper'), JSON.stringify(opts));
}
const hidden = fixture({ hidden: true });
assert.deepEqual(mission(hidden, hidden.helper), initialHelper);
const refusal = fixture();
const rh = mission(refusal, refusal.helper);
refusal.rt.t = 43;
report(refusal, refusal.helper, rh, { status: 'refused' });
refusal.run();
assert.equal(mission(refusal, refusal.helper).reaction.kind, 'helperStopped');
assert.equal(mission(refusal, refusal.helper).until, rh.until);
assert.equal(refusal.P.holderReleased[refusal.helper], 40);
refusal.rt.t = rh.until + 1;
refusal.fix(refusal.helper, { x: 210, z: 150, sentAt: rh.until });
refusal.fix(refusal.target, {
  contact: { x: 250, z: 240, observedAt: rh.until, conf: 0.8 },
  sentAt: rh.until
});
refusal.run();
assert.equal(
  refusal.rt.traces.filter(x => x.action === 'reaction' && x.why.startsWith('holder release ')).length,
  1
);
const eyes = fixture({ eyesOnly: true, allHeld: true });
assert.ok(!Object.values(plan(eyes).g2).some(m => m.eyes || m.holderRelease));
for (const k of Object.keys(flags))
  assert.equal(
    createBattle({ ...opts, holderRelease: true, [k]: false }).rt.flags.holderRelease,
    undefined,
    k
  );
assert.equal(createBattle(opts).rt.flags.holderRelease, undefined);
assert.equal(createBattle({ ...opts, holderRelease: false }).rt.flags.holderRelease, undefined);
// Verify independent accounting, including an initially held objective
// lost then recaptured and backfilled. Synthetic observer world only.
const { createHolderReleaseAudit } = require('./holder-release-audit.cjs');
const audit = createHolderReleaseAudit();
const syntheticMission = {
  holderRelease: {
    at: 1,
    consolidation: 'B',
    consolidatedAt: 0,
    source: 0,
    ground: { x: 0, z: 0, r: 25 },
    objectives: [{ id: 'B', believedOwner: 'us' }]
  },
  x: 100,
  z: 0,
  r: 20,
  until: 5,
  reaction: { kind: 'helper', at: 1, partner: 'target' }
};
const synthetic = {
  t: 1,
  ext: ['hq', 'holder', 'target', 'backfill'],
  i: { alive: [1, 1, 1, 1, 1, 1, 1], side: [0] },
  children: [[1, 2, 3], [4], [5], [6]],
  f: { x: [0, 0, 0, 0, 0, 100, 100], z: [0, 0, 0, 0, 0, 0, 0] },
  objectives: new Map([['B', { owner: 'us' }]]),
  plans: [{ g2: { 1: syntheticMission, 2: {} } }]
};
audit.directive(synthetic, 0, 1, { reactionKind: 'helper', reactionAt: 1 });
audit.sample(synthetic);
synthetic.t = 2;
synthetic.f.x[4] = 100;
synthetic.objectives.get('B').owner = 'ge';
audit.sample(synthetic);
synthetic.t = 3;
audit.sample(synthetic);
synthetic.t = 4;
synthetic.f.x[6] = 0;
synthetic.objectives.get('B').owner = 'us';
synthetic.plans[0].g2[2].jointReceipt = {
  issue: 1,
  helper: { squad: 'holder' },
  target: { squad: 'target' }
};
audit.sample(synthetic);
synthetic.t = 5;
delete synthetic.plans[0].g2[1];
audit.sample(synthetic);
const row = audit.results()[0];
assert.equal(row.uncoveredSeconds, 2);
assert.equal(row.uncoveredWithinMissionSeconds, 2);
assert.equal(row.objectives[0].outcome, 'recaptured');
assert.equal(row.backfill[0].squad, 'backfill');
assert.equal(row.physicalCoPresenceAt, 2);
assert.equal(row.jointReceipt.issue, 1);
assert.equal(row.commitmentEndedAt, 5);
assert.equal(row.directives, 1);
f.rt.reset(4);
assert.equal(f.rt.plans.length, 0);
console.log(
  'G4b5 quiet holder fallback, free priority, protected/contact guards, commitment, receipt, refusal and reset passed'
);
