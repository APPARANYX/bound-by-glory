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
const Core = require('./tactics/core/tactics.js');
const observe = Tactics.tables[KIND.SQUAD].find(x => x.id === 'observe');
const fallback = Tactics.tables[KIND.SOLDIER].find(x => x.id === 'fallback');
const make = (extra = {}) => createBattle({ ...opts, ...extra });
function setup(extra = {}) {
  const b = make(extra),
    { rt } = b,
    s = rt.idOf('us-s0'),
    h = rt.idOf('us-s1'),
    kids = rt.children[s],
    peer = rt.ext[h];
  rt.t = 10;
  const order = {
    x: rt.f.x[s],
    z: rt.f.z[s],
    r: 20,
    dx: 0,
    dz: -1,
    mission: 'reinforceObserve',
    posture: 'defend',
    observe: 1,
    expiresAt: 69,
    reactionAt: 9,
    reactionPartner: peer,
    reactionKind: 'helper'
  };
  rt.orders[s] = order;
  rt.orders[h] = {
    ...order,
    mission: 'defendObserve',
    reactionPartner: rt.ext[s],
    reactionKind: 'awaitHelp'
  };
  const sight = (id = s) => ({
    ...Core.context(rt, id),
    threat: { x: 70, z: 125, seen: rt.t, conf: 1 },
    contact: true,
    danger: true
  });
  rt.actionName[s] = rt.actionName[h] = 'observe';
  for (const j of kids) {
    const m = b.bodies[rt.ext[j]];
    rt.observe(j, { x: m.x, z: m.z, hp: 100, ammo: 8, visible: [], friends: [] });
  }
  return { b, rt, s, h, kids, order, sight };
}
{
  const f = setup();
  observe.run(f.sight());
  assert.equal(
    f.rt.reactionStatus[f.s].status,
    'arrived',
    'fresh quiet under visible contact permits in-place help'
  );
}
const M = require('./tactics/squad/mutual-support.js');
for (const k of Object.keys(flags)) assert.equal(make({ [k]: false }).rt.flags.mutualSupport, undefined, k);
assert.equal(make({ mutualSupport: undefined }).rt.flags.mutualSupport, undefined);
{
  const { rt, s, h, kids, order, sight } = setup();
  const quiet = M.assess(sight(), kids, true);
  assert.equal(quiet.fire, 'quiet');
  rt.memberCheck[kids[0]] = 5;
  const unknown = M.assess(sight(), kids, true);
  assert.equal(unknown.fire, 'unknown');
  assert.equal(quiet.score - unknown.score, 50);
  rt.signal(kids[0], 'suppressed', { x: 70, z: 125 });
  const shot = M.assess(sight(), kids, true);
  assert.equal(shot.score - unknown.score, -80);
  assert.equal(shot.accept, false);
  observe.run(sight());
  assert.equal(rt.reactionStatus[s].status, 'refused');
  rt.t = 14;
  rt.i.underFire[kids[0]] = 0;
  rt.memberCheck.fill(14);
  observe.run(sight());
  assert.equal(rt.reactionStatus[s].status, 'refused', 'no reissue of declined journey');
}
{
  const { rt, s, h, kids, order, sight } = setup();
  rt.f.x[h] = rt.f.x[s];
  rt.f.z[h] = rt.f.z[s];
  rt.f.sitrepAt[h] = 0;
  observe.run(sight(h));
  Tactics.post(sight(h));
  const msg = rt.mailHeap.a.find(m => m.kind === 'peer-support' && m.to === s);
  assert.ok(msg && msg.at > rt.t && msg.data.smoke > 0 && msg.data.contact.conf === 1);
  assert.equal(M.partnerReport(sight()), null);
  rt.t = msg.at;
  for (const invalid of [{ epoch: 0 }, { sentAt: rt.t + 1 }, { observedAt: 0 }, { until: rt.t }]) {
    rt.deliver({ ...msg, data: { ...msg.data, ...invalid } });
    assert.equal(rt.peerReports, undefined);
  }
  rt.deliver({ ...msg, from: rt.idOf('ge-s0') });
  assert.equal(rt.peerReports, undefined);
  rt.deliver(msg);
  assert.equal(M.partnerReport(sight()).status, 'arrived');
  assert.equal(rt.orders[s], order);
  assert.equal(rt.reactionStatus[s], undefined);
  order.reactionAt++;
  assert.equal(M.partnerReport(sight()), null);
  order.reactionAt--;
  rt.t += 7;
  assert.equal(M.partnerReport(sight()), null);
  rt.reset(4);
  assert.equal(rt.peerReports, undefined);
  assert.equal(rt.memberCheck, undefined);
}
function retreat() {
  const b = make(),
    { rt } = b,
    s = rt.idOf('us-s0'),
    kids = rt.children[s],
    j = kids[0];
  // Stage an isolated failure of the short bound. The world still owns the
  // throw, cloud, terrain, message delivery and body movement.
  rt.think = () => {};
  const stepTo = t => {
    while (b.time < t) b.step();
  };
  stepTo(3);
  kids.forEach((k, n) => {
    const body = b.bodies[rt.ext[k]];
    body.x = rt.f.x[k] = 175 + (n % 2) * 3;
    body.z = rt.f.z[k] = 120 + Math.floor(n / 2) * 3;
  });
  rt.syncGroup(s);
  rt.orders[s] = {
    x: 175,
    z: 198,
    r: 10,
    dx: 0,
    dz: -1,
    mission: 'pullBackObserve',
    posture: 'defend',
    observe: 1,
    expiresAt: 63,
    reactionKind: 'rendezvous',
    reactionAt: 3,
    reactionPartner: null
  };
  rt.adapter.cover = () => ({ spots: [] });
  const decide = () =>
    observe.run({ ...Core.context(rt, s), contact: true, threat: { x: 175, z: 40, seen: rt.t, conf: 1 } });
  return { b, rt, s, kids, j, stepTo, decide };
}
{
  const { rt, s, kids, decide } = retreat();
  for (const k of kids) rt.f.smokes[k] = 0;
  decide();
  assert.equal(rt.reactionStatus[s].status, 'refused');
  assert.ok(rt.smokePending[s] == null);
}
{
  const { b, rt, s, kids, j, stepTo, decide } = retreat();
  decide();
  const screen = rt.rearScreen[s];
  assert.equal(screen.phase, 'wait');
  assert.ok(rt.smokePending[s]);
  stepTo(4);
  assert.equal(rt.tasks[j].roleCode, Core.TASK.support);
  for (const k of kids) Tactics.post(Core.context(rt, k));
  stepTo(5);
  assert.equal(b.stats.smokes, 1);
  decide();
  assert.ok(!kids.some(k => rt.tasks[k]?.rearDash));
  stepTo(7);
  assert.equal(rt.smokeResults[s].status, 'landed');
  const original = rt.smokePending[s];
  assert.ok(rt.t < rt.smokeResults[s].readyAt);
  const previous = rt.orders[s];
  // Losing the partner preserves the same local withdrawal but never
  // carries a partner's status over to the new HQ request.
  previous.reactionPartner = 'us-s1';
  const update = { ...previous, reactionPartner: null, reactionAt: 6, issuedAt: 6 };
  rt.deliver({ kind: 'directive', from: rt.i.parent[s], to: s, data: update });
  decide();
  assert.equal(rt.smokePending[s], original, 'partner change cannot orphan the cloud');
  assert.equal(rt.reactionStatus[s].at, 6);
  assert.equal(rt.reactionStatus[s].partner, null);
  stepTo(14);
  assert.equal(rt.smokeResults[s].status, 'landed');
  const clouds = b.smokes.splice(0);
  decide();
  assert.ok(!rt.mailHeap.a.some(m => m.data?.rearDash));
  b.smokes.push(...clouds);
  decide();
  stepTo(15);
  const runner = kids.find(k => rt.tasks[k]?.rearDash);

  assert.ok(runner);
  assert.ok(
    Math.hypot(screen.ends[runner].x - rt.f.x[runner], screen.ends[runner].z - rt.f.z[runner]) >
      Core.defaults.coverRadius
  );
  assert.equal(rt.adapter.rearShelter(screen.ends[runner].x, screen.ends[runner].z, screen.points), true);
  // Simulate a squad centre crossing the order radius before a man is sheltered.
  rt.f.z[s] = rt.orders[s].z;
  decide();
  assert.equal(screen.phase, 'dash');
  assert.equal(rt.smokePending[s], null);
  const body = b.bodies[rt.ext[runner]],
    before = body.z;
  fallback.run(Core.context(rt, runner));
  assert.ok(rt.intent(runner).move);
  stepTo(15.5);
  assert.ok(body.z > before);
  assert.equal(b.stats.smokes, 1);
  const distance = screen.ends[runner].z - before;
  console.log(
    'Actual smoke, rear destination (m)',
    distance,
    'movement in first half second (m)',
    body.z - before
  );
  const issued = rt.tasks[runner],
    prior = rt.lastDirective[runner];
  rt.deliver({
    from: s,
    to: runner,
    kind: 'directive',
    data: { ...issued, issuedAt: rt.t, rearDash: { ...issued.rearDash, until: rt.t } }
  });
  assert.equal(rt.lastDirective[runner], prior);
  assert.equal(rt.tasks[runner], issued);
  b.smokes.length = 0;
  fallback.run(Core.context(rt, runner));
  assert.equal(rt.intent(runner).move, false);
  rt.reset(4);
  assert.equal(rt.rearScreen, undefined);
}
{
  const { rt, s, kids, order, sight } = setup();
  for (const j of kids) rt.f.ammo[j] = 0;
  observe.run(sight());
  assert.equal(rt.reactionStatus[s].status, 'refused');
}
{
  const { rt, s, h, kids, order, sight } = setup();
  rt.f.x[h] = rt.f.x[s] + 120;
  observe.run(sight(h));
  Tactics.post(sight(h));
  assert.ok(!rt.mailHeap.a.some(m => m.kind === 'peer-support' && m.to === s));
  order.x += 30;
  rt.adapter.wayBlocked = () => true;
  observe.run({ ...sight(), contact: false, danger: false, threat: null });
  assert.equal(rt.reactionStatus[s].status, 'refused');
}
{
  const { rt, s, kids, decide } = retreat();
  decide();
  const request = rt.smokePending[s];
  rt.t += 10;
  rt.smokeResults[s] = { request, status: 'landed', readyAt: rt.t, expiresAt: rt.t + 15 };
  decide();
  assert.equal(rt.rearScreen[s].phase, 'screen', 'no screened leg yet, recheck the live cloud');
  assert.ok(!rt.mailHeap.a.some(m => m.data?.rearDash));
}
{
  const { rt, s, decide } = retreat();
  decide();
  const request = rt.smokePending[s];
  rt.t += 10;
  rt.smokeResults[s] = { request, status: 'landed', readyAt: rt.t, expiresAt: rt.t + 15 };
  decide();
  assert.equal(rt.rearScreen[s].phase, 'screen');
  // A centroid in the order circle must not retire a live screen while
  // individual men are still exposed and a leg may open as the cloud moves.
  rt.f.z[s] = rt.orders[s].z;
  decide();
  assert.equal(rt.rearScreen[s].phase, 'screen', 'in-area centroid keeps live screen rechecks');
}
{
  const { rt, s, decide } = retreat();
  decide();
  rt.t += 21;
  decide();
  assert.equal(rt.rearScreen[s].phase, 'done');
  assert.equal(rt.reactionStatus[s].status, 'refused');
  assert.ok(!rt.mailHeap.a.some(m => m.data?.rearDash));
}
for (const change of [{ x: 176 }, { z: 210 }, { r: 30 }, { expiresAt: 90 }, { mission: 'defendObserve' }]) {
  const { rt, s, decide } = retreat();
  decide();
  const update = { ...rt.orders[s], ...change, reactionAt: rt.t, issuedAt: rt.t };
  rt.deliver({ kind: 'directive', from: rt.i.parent[s], to: s, data: update });
  assert.equal(rt.smokePending[s], null);
  assert.equal(rt.rearScreen[s], null);
}
console.log('Mutual support checks passed');
