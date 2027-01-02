'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
const Core = require('./tactics/core/tactics.js');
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
const observe = require('./tactics/squad/tactics.js').table.find(a => a.id === 'observe');
assert.equal(createBattle(opts).rt.flags.jointRendezvous, true);
for (const k of Object.keys(flags))
  assert.equal(createBattle({ ...opts, [k]: false }).rt.flags.jointRendezvous, undefined, k);
assert.equal(createBattle({ ...opts, jointRendezvous: undefined }).rt.flags.jointRendezvous, undefined);

const { battleOptions } = require('./battle-setup.js');
const base = '?logisticsMobility=1&logisticsEstimates=1';
const timed = base + '&logisticsRelief=1';
const options = search => battleOptions({ scenario: 'meeting', seed: 4, search });
function fixture({
  timing = false,
  helperX = 210,
  helperZ = 150,
  cadence,
  reportEpoch,
  trip = {},
  contactNear = false,
  noHelper = false,
  stale = false,
  hidden = false,
  on = true,
  unsafe = false,
  holdHelper = false,
  eyesOnly = false,
  allHeld = false,
  missingFix = false
} = {}) {
  const b = createBattle({ ...(timing ? options(timed) : {}), ...opts, jointRendezvous: on }),
    { rt } = b,
    h = rt.idOf('us-hq'),
    P = rt.plans[h];
  if (timing) {
    assert.ok(rt.flags.logisticsRelief);
    if (cadence != null) rt.cfg.sitrepEvery = cadence;
    // This fixture advances the HQ review clock by hand. Mirror that time
    // on the real World report and stage only the specified trip changes.
    const read = rt.adapter.logisticsReport;
    rt.adapter.logisticsReport = hq => {
      const rf = read(hq);
      return { ...rf, at: rt.t, mobility: { ...rf.mobility, ...trip } };
    };
  }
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
  if (holdHelper) P.holdAt[helper] = { x: 210, z: 150 };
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
        ...(timing ? { probeEpoch: reportEpoch ?? rt.epoch } : {}),
        status
      }
    });
  const threat = { x: 250, z: contactNear ? 180 : 240, conf: 0.8, observedAt: 39 };
  fix(target, { contact: threat });
  fix(helper, { x: noHelper ? 20 : helperX, z: noHelper ? 450 : helperZ, sentAt: stale ? 20 : 39 });
  fix(other, timing && noHelper ? { x: 20, z: 450 } : { x: 185, z: 150 }); // second legal but slower, or disqualified below
  fix(P.reserve, { x: 240, z: 150 });
  fix(last, timing ? { x: 20, z: 450 } : { x: 240, z: 150 });
  P.garrison[last] = 'A';
  if (noHelper || stale) P.garrison[other] = 'C';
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
const direct = fixture(),
  dm = mission(direct, direct.target),
  hm = mission(direct, direct.helper);
assert.equal(dm.reaction.kind, 'awaitHelp');
assert.equal(hm.reaction.kind, 'helper');
assert.ok(
  direct.sent.some(
    o =>
      o.to === direct.helper &&
      o.data.reactionKind === 'helper' &&
      o.data.posture === 'defend' &&
      o.data.objectiveId == null
  )
);
direct.rt.t = 43;
report(direct, direct.helper, hm);
direct.run();
assert.equal(mission(direct, direct.target).jointReceipt, undefined, 'one participant is not a joint meet');
direct.rt.t = 44;
report(direct, direct.target, dm, { area: { x: dm.x + 1, z: dm.z, r: dm.r, until: dm.until } });
direct.run();
assert.equal(mission(direct, direct.target).jointReceipt, undefined);
direct.rt.t = 45;
report(direct, direct.target, dm, { partner: 'wrong' });
direct.run();
assert.equal(mission(direct, direct.target).jointReceipt, undefined);
direct.rt.t = 46;
report(direct, direct.target, dm, { x: dm.x + dm.r + 1 });
direct.run();
assert.equal(mission(direct, direct.target).jointReceipt, undefined);
direct.rt.t = 47;
report(direct, direct.target, dm);
report(direct, direct.helper, hm);
direct.run();
const receipt = mission(direct, direct.target).jointReceipt;
assert.equal(receipt.at, 47);
assert.equal(receipt.target.squad, direct.rt.ext[direct.target]);
assert.equal(receipt.helper.squad, direct.rt.ext[direct.helper]);
direct.rt.t = 48;
direct.run();
assert.deepEqual(mission(direct, direct.target).jointReceipt, receipt);
assert.equal(
  direct.rt.traces.filter(t => t.action === 'reaction' && String(t.why).includes('joint rendezvous reported'))
    .length,
  1
);

// Another live fix cannot refresh the older local arrival timestamp.
const expiry = fixture(),
  ex = mission(expiry, expiry.target),
  eh = mission(expiry, expiry.helper);
expiry.rt.t = 43;
report(expiry, expiry.target, ex, { area: { x: ex.x, z: ex.z, r: ex.r, until: ex.until + 1 } });
report(expiry, expiry.helper, eh);
expiry.run();
assert.equal(mission(expiry, expiry.target).jointReceipt, undefined);
const denied = fixture(),
  dt = mission(denied, denied.target),
  dh = mission(denied, denied.helper);
denied.rt.t = 43;
report(denied, denied.target, dt);
report(denied, denied.helper, dh, { status: 'refused' });
denied.run();
assert.equal(mission(denied, denied.target).jointReceipt, undefined);

for (const timing of [false, true]) {
  const actual = fixture({ timing });
  actual.rt.t = 43;
  actual.rt.adapter.boundMember = () => true;
  actual.rt.adapter.wayBlocked = () => false;
  for (const j of [actual.target, actual.helper]) {
    const ord = actual.sent.find(o => o.to === j && o.data.reactionKind).data;
    actual.rt.deliver({ kind: 'directive', from: actual.h, to: j, data: ord });
    actual.rt.f.x[j] = ord.x;
    actual.rt.f.z[j] = ord.z;
    const c = Object.assign(Core.context(actual.rt, j), {
      contact: false,
      threat: null,
      danger: false,
      underFire: false,
      kind: KIND.SQUAD
    });
    actual.rt.actionName[j] = 'observe';
    observe.run(c);
    assert.equal(actual.rt.reactionStatus[j].status, 'arrived');
    const sent = [],
      old = actual.rt.send;
    actual.rt.send = function (from, to, kind, data) {
      if (from === j && kind === 'sitrep') sent.push({ from, to, kind, data });
      return old.apply(this, arguments);
    };
    actual.rt.f.sitrepAt[j] = 0;
    Tactics.post(c);
    actual.rt.send = old;
    assert.equal(sent.length, 1);
    actual.rt.deliver(sent[0]);
  }
  actual.rt.t = 44;
  actual.run();
  assert.ok(mission(actual, actual.target).jointReceipt);
  if (timing) assert.equal(mission(actual, actual.helper).reaction.meeting.reviewedAt, 44);
}

const stalePair = fixture(),
  sm = mission(stalePair, stalePair.target),
  sh = mission(stalePair, stalePair.helper);
stalePair.rt.t = 57;
report(stalePair, stalePair.target, sm);
report(stalePair, stalePair.helper, sh, { observedAt: 41 });
stalePair.run();
assert.equal(mission(stalePair, stalePair.target).jointReceipt, undefined);
const held = fixture({ holdHelper: true });
assert.equal(mission(held, held.helper), undefined);
assert.equal(mission(held, held.target).reaction.partner, held.rt.ext[held.other]);

const rear = fixture({ noHelper: true }),
  rm = mission(rear, rear.target);
assert.equal(rm.reaction.kind, 'rendezvous');
assert.equal(rm.reaction.partner, null);
rear.rt.t = 43;
report(rear, rear.target, rm);
rear.fix(rear.helper, { x: rm.x + 5, z: rm.z, sentAt: 42 });
// Controlled release by the fixture only; actual HQ never deletes a hold to get help.
delete plan(rear).holdAt[rear.helper];
rear.run();
assert.equal(mission(rear, rear.target).reaction.partner, rear.rt.ext[rear.helper]);
assert.equal(mission(rear, rear.helper).until, rm.until);
rear.rt.t = 44;
report(rear, rear.target, mission(rear, rear.target));
report(rear, rear.helper, mission(rear, rear.helper));
rear.run();
assert.ok(mission(rear, rear.target).jointReceipt);

const eyes = fixture({ eyesOnly: true }),
  em = mission(eyes, eyes.helper);
assert.equal(em?.reaction?.kind, 'eyes');
assert.ok(em.eyes && em.course === 'defendObserve' && em.until > eyes.rt.t);
assert.ok(
  eyes.sent.some(
    o =>
      o.to === eyes.helper &&
      o.data.reactionKind === 'eyes' &&
      o.data.objectiveId == null &&
      o.data.posture === 'defend'
  )
);
eyes.rt.t = 43;
report(eyes, eyes.helper, em, { status: 'accepted' });
eyes.run();
assert.equal(mission(eyes, eyes.helper).eyesAt, undefined);
eyes.rt.t = 44;
report(eyes, eyes.helper, em);
eyes.run();
assert.equal(mission(eyes, eyes.helper).eyesAt, 43);
const comparable = f => ({ mission: mission(f, f.helper), sent: f.sent });
assert.deepEqual(
  comparable(fixture({ eyesOnly: true, hidden: true })),
  comparable(fixture({ eyesOnly: true }))
);
const all = fixture({ eyesOnly: true, allHeld: true });
assert.ok(!Object.values(plan(all).g2).some(m => m.eyes));
const incomplete = fixture({ eyesOnly: true, allHeld: true, missingFix: true });
const fallback = mission(incomplete, incomplete.target);
assert.equal(fallback.course, 'defendObserve');
assert.equal(fallback.reaction, undefined);
assert.ok(
  !Object.values(plan(incomplete).g2).some(m => m.eyes),
  'missing reaction fix must not bypass the free-only eyes policy'
);
assert.ok(!incomplete.sent.some(o => o.data.reactionKind === 'eyes'));

const eyeOrder = eyes.sent.find(o => o.to === eyes.helper && o.data.reactionKind === 'eyes').data,
  rt = eyes.rt;
rt.t = 45;
rt.deliver({ kind: 'directive', from: eyes.h, to: eyes.helper, data: eyeOrder });
rt.f.x[eyes.helper] = 250;
rt.f.z[eyes.helper] = 20;
rt.adapter.boundMember = () => true;
rt.adapter.wayBlocked = () => true;
const ctx = Object.assign(Core.context(rt, eyes.helper), {
  contact: false,
  threat: null,
  danger: false,
  underFire: false,
  kind: KIND.SQUAD
});
rt.actionName[eyes.helper] = 'observe';
observe.run(ctx);
assert.equal(rt.reactionStatus[eyes.helper].status, 'refused');
assert.deepEqual(rt.reactionStatus[eyes.helper].area, {
  x: eyeOrder.x,
  z: eyeOrder.z,
  r: eyeOrder.r,
  until: eyeOrder.expiresAt
});
const sent = [],
  oldSend = rt.send;
rt.send = function (from, to, kind, data) {
  if (from === eyes.helper && kind === 'sitrep') sent.push({ from, to, kind, data });
  return oldSend.apply(this, arguments);
};
rt.f.sitrepAt[eyes.helper] = 0;
Tactics.post(ctx);
assert.equal(sent.length, 1);
rt.deliver(sent[0]);
assert.equal(rt.reports[eyes.h][rt.ext[eyes.helper]].reaction.status, 'refused');
assert.deepEqual(rt.reports[eyes.h][rt.ext[eyes.helper]].reaction.area, rt.reactionStatus[eyes.helper].area);
rt.reset(4);
assert.equal(rt.reactionStatus, undefined);
assert.equal(rt.plans.length, 0);
console.log('G4b4 delivered reciprocal rendezvous, bounded eyes, protected duty, refusal and reset passed');

// G7e exercises real launch options and the existing issue and report paths.
for (const search of [
  '',
  base,
  base + '&logisticsRelief=0',
  '?logisticsRelief=1',
  timed + '&respawn=0',
  timed + '&logisticsTiming=0',
  timed + '&jointRendezvous=0'
]) {
  assert.ok(!createBattle(options(search)).rt.flags.logisticsRelief, search);
}
const pair = fixture({ timing: true });
const targetMission = mission(pair, pair.target);
const helperMission = mission(pair, pair.helper);
assert.equal(targetMission.reaction.kind, 'awaitHelp');
assert.equal(helperMission.reaction.kind, 'helper');
const window7 = targetMission.reaction.reliefWindow;
assert.deepEqual(window7, helperMission.reaction.reliefWindow);
assert.ok(window7.reviewAt < window7.until);
assert.equal(
  window7.reviewAt,
  window7.issue + window7.stepLead + Math.max(window7.helperEta, window7.targetEta) + window7.reportLead
);
assert.equal(window7.until, 100);
assert.equal(window7.issue, 40);
const summary = f =>
  Tactics.brief(f.rt, f.h).courseChoice.protection.find(r => r.squad === f.rt.ext[f.target]).relief;
pair.rt.t = 44;
report(pair, pair.helper, helperMission);
pair.run();
assert.ok(!targetMission.jointReceipt && summary(pair).conditional);
pair.rt.t = 46;
report(pair, pair.target, targetMission);
pair.rt.t = 47;
pair.run();
assert.equal(targetMission.jointReceipt.at, 47);
assert.deepEqual(summary(pair).meeting, {
  issue: 40,
  observedAt: 45,
  receivedAt: 46,
  reviewedAt: 47,
  remaining: 53
});
assert.equal(summary(pair).conditional, false);
assert.equal(helperMission.until, 100);
assert.equal(targetMission.until, 100);
console.log('G7e reciprocal delivery before original expiry passed');
const equalCadence = pair.rt.cfg.sitrepEvery + window7.until - window7.reviewAt;
const proposal = f => mission(f, f.target).reaction.candidates.find(row => row.j === f.helper);
for (const delta of [-0.1, 0, 0.1]) {
  const f = fixture({ timing: true, cadence: equalCadence + delta });
  const row = proposal(f);
  assert.equal(row.legal, delta < 0, JSON.stringify(row));
  assert.ok(Math.abs(row.reliefWindow.reviewAt - 100 - delta) < 1e-9);
}
const slow = fixture({ timing: true, helperX: 150 });
assert.ok(proposal(slow).eta < 60 && !proposal(slow).timely);
assert.equal(mission(slow, slow.target).reaction.partner, slow.rt.ext[slow.other]);
// The helper is already inside the rear area. The target has the longer journey.
const rearFirst = fixture({ timing: true, contactNear: true, helperX: 250, helperZ: 90 });
const rearWindow = mission(rearFirst, rearFirst.target).reaction.reliefWindow;
assert.ok(rearWindow.targetEta > rearWindow.helperEta);
assert.equal(rearWindow.expectedAt, rearWindow.issue + rearWindow.stepLead + rearWindow.targetEta);
const noLead = fixture({ timing: true, cadence: NaN });
assert.equal(proposal(noLead).reason, 'missing relief timing');
assert.equal(proposal(noLead).legal, false);
const hiddenPair = fixture({ timing: true, hidden: true });
assert.deepEqual(mission(hiddenPair, hiddenPair.target).reaction.reliefWindow, window7);
for (const test of [
  'wrong epoch',
  'wrong order',
  'busy',
  'old observation',
  'accepted',
  'refused',
  'late',
  'deadline'
]) {
  const trip = {};
  const f = fixture({ timing: true, trip, reportEpoch: test === 'wrong epoch' ? -1 : undefined });
  const m = mission(f, f.target),
    helper = mission(f, f.helper);
  f.rt.t = test === 'deadline' ? 100 : 45;
  const opts = {};
  if (test === 'busy') trip.busy = [f.rt.ext[f.helper]];
  if (test === 'old observation') trip.released = { [f.rt.ext[f.helper]]: 43 };
  if (test === 'accepted' || test === 'late') opts.status = test;
  if (test === 'old observation') opts.observedAt = 43;
  report(f, f.target, m, test === 'refused' ? { status: 'refused' } : {});
  report(f, f.helper, helper, opts);
  if (test === 'wrong order') f.rt.reports[f.h][f.rt.ext[f.helper]].order = 'B';
  f.run();
  assert.equal(m.jointReceipt, undefined, test);
  if (test === 'refused' || test === 'late') {
    assert.equal(helper.reaction.kind, 'helperStopped');
    assert.equal(helper.until, 100);
    assert.equal(m.until, 100);
    assert.ok(!summary(f).legal && !summary(f).meeting);
  }
}
// An old refusal cannot cancel a helper already on a different issue.
const newer = fixture({ timing: true });
const newHelper = mission(newer, newer.helper);
newer.rt.t = 45;
newHelper.reaction.at = 44;
report(newer, newer.target, mission(newer, newer.target), { status: 'refused' });
newer.run();
assert.equal(newHelper.reaction.kind, 'helper');
assert.equal(newHelper.reaction.at, 44);
const rejoin = fixture({ timing: true, noHelper: true });
const m7 = mission(rejoin, rejoin.target);
assert.equal(m7.reaction.kind, 'rendezvous');
assert.equal(m7.reaction.partner, null);
rejoin.rt.t = 56;
report(rejoin, rejoin.target, m7);
rejoin.fix(rejoin.helper, { x: m7.x + 5, z: m7.z, sentAt: 55 });
// Stage a free helper. A live review never releases a guard for this purpose.
delete plan(rejoin).garrison[rejoin.helper];
delete plan(rejoin).errand?.[rejoin.helper];
delete plan(rejoin).holdAt?.[rejoin.helper];
rejoin.run();
assert.equal(m7.reaction.partner, rejoin.rt.ext[rejoin.helper]);
assert.equal(m7.reaction.reliefWindow.issue, 56);
assert.equal(m7.reaction.reliefWindow.until, 100);
const h7 = mission(rejoin, rejoin.helper);
rejoin.rt.t = 58;
report(rejoin, rejoin.target, m7, { observedAt: 55 });
report(rejoin, rejoin.helper, h7);
rejoin.run();
assert.equal(m7.jointReceipt, undefined, 'old observation cannot certify a new pairing');
rejoin.rt.t = 60;
report(rejoin, rejoin.target, m7);
rejoin.run();
assert.equal(m7.jointReceipt.at, 60);
console.log('G7e deadline, opposite reports, interruption, refusal, expiry and re-pairing passed');

function rollback(search) {
  const b = createBattle({ ...options(search), trucks: 2 }),
    { rt } = b;
  const orders = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (kind === 'directive') orders.push(JSON.stringify([rt.t, from, to, data]));
    return send.apply(this, arguments);
  };
  for (let step = 0; step < 40; step++) b.step();
  assert.ok(orders.length);
  return { orders, summary: b.summary(), rng: rt.rng.s, radio: rt.radioRng.s };
}
assert.deepEqual(rollback(base), rollback(base + '&logisticsRelief=0'));
console.log('G7e omitted/off order stream, RNG and summary match');
