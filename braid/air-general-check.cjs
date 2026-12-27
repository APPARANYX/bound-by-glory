'use strict';
// A5, offline. Controlled observations via the real radio receiver and A2
// world receipts. No force table hook, new order producer or battle benchmark.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { consider, holdsSupport, matchesReport } = require('./tactics/force/air-general.cjs');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  airSupport: true,
  airBombing: true,
  airGeneral: true
};
const b = createBattle({ scenario: 'meeting', seed: 4, squads: 2, enemySquads: 2, perSquad: 4, ...flags });
const { rt } = b;
function to(t) {
  while (b.time < t && !b.ended) b.step();
  assert.equal(rt.t, t);
}
const deny = () => assert.fail('unauthorized input or action');
const forbidden = new Proxy({}, { get: deny });
for (const option of Object.keys(flags)) {
  for (const value of [undefined, false, 1, '1']) {
    consider({ ...flags, [option]: value }, forbidden, forbidden, forbidden);
    assert.equal(holdsSupport({ ...flags, [option]: value }, forbidden), false);
  }
}

to(20);
const watch = [];
for (const side of ['us', 'ge']) {
  const hq = rt.idOf(side + '-hq');
  const squads = rt.children[hq].map(j => rt.ext[j]);
  const ledger = rt.ledgers[hq];
  const { id, x, z, r } = rt.objectives.get('B');
  const axis = { id, x, z, r };
  for (const [i, from] of rt.children[hq].entries()) {
    rt.deliver({
      kind: 'sitrep',
      from,
      to: hq,
      data: {
        x: 120 + i,
        z: 250,
        size: 4,
        strength: 0.75,
        transit: 0,
        posture: 'assault',
        sentAt: 19,
        assignedAt: 1,
        order: 'B',
        contact: i ? null : { x: 252, z: 249, conf: 0.8, observedAt: 18 }
      }
    });
  }
  const view = {
    side,
    epoch: rt.epoch,
    t: rt.t,
    size: b.size,
    squads,
    axis,
    reports: structuredClone(rt.reports[hq]),
    // The live publication of own resources is a later dependency.
    available: { side, epoch: rt.epoch, at: rt.t, budget: 1, bomb: true }
  };
  assert.deepEqual(Object.keys(view.reports).sort(), squads);
  for (const name of ['world', 'terrain', 'enemies', 'i', 'f', 'bodies', 'orders', 'rng', 'stats'])
    Object.defineProperty(view, name, { get: deny });
  Object.defineProperty(view.axis, 'owner', { get: deny });
  const trusted = structuredClone(view);
  const calls = [];
  const c = {
    requestAirSupport(req) {
      assert.equal(matchesReport(flags, trusted, req), true);
      calls.push(req);
      const receipt = rt.adapter.requestAirSupport(hq, req);
      // Re-entry in the same cycle cannot cause a second dispatch.
      consider(flags, view, ledger, c);
      return receipt;
    },
    airSupportResult: (request, epoch) => rt.adapter.airSupportResult(hq, request, epoch),
    requestBarrage: deny,
    send: deny
  };
  const before = JSON.stringify([rt.seq, rt.orders, rt.plans[hq], rt.reports[hq], view]);
  consider(flags, view, ledger, c);
  assert.equal(ledger.air.status, 'scheduled');
  assert.ok(holdsSupport(flags, ledger));
  assert.equal(JSON.stringify([rt.seq, rt.orders, rt.plans[hq], rt.reports[hq], view]), before);
  assert.deepEqual(calls, [
    {
      id: 'air-' + side + '-' + rt.epoch,
      epoch: rt.epoch,
      kind: 'bomb',
      x: 252,
      z: 249,
      provenance: { axis: 'B', source: squads[0], seen: 18, sent: 19, delivered: 20 }
    }
  ]);
  for (const change of [
    a => a.x++,
    a => a.z++,
    a => a.epoch++,
    a => (a.id = 'forged'),
    a => (a.kind = 'drop'),
    a => (a.provenance.axis = 'other'),
    a => (a.provenance.source = squads[1]),
    a => a.provenance.seen++,
    a => a.provenance.sent++,
    a => a.provenance.delivered--,
    a => delete a.provenance
  ]) {
    const forged = structuredClone(calls[0]);
    change(forged);
    assert.equal(matchesReport(flags, trusted, forged), false, String(change));
  }
  assert.equal(matchesReport(flags, { ...trusted, t: 40 }, calls[0]), false);
  // Rebuild the plan with a different focus and a stale budget publication.
  consider(flags, { ...view, axis: { ...axis, id: 'C' } }, ledger, c);
  assert.equal(calls.length, 1);
  assert.equal(ledger.air.axis.id, 'B');
  assert.equal(rt.adapter.requestAirSupport(hq, { ...calls[0], id: 'extra' }), null);
  watch.push({ view, c, ledger, calls, hq });
}
assert.deepEqual(b.stats.airSupport.budget, [0, 0]);
to(34);
assert.equal(b.stats.airSupport.impacts, 6);
for (const { view, c, ledger, calls, hq } of watch) {
  assert.equal(rt.ledgers[hq], ledger);
  const reports = structuredClone(view.reports);
  const now = { ...view, t: 34, reports };
  for (const r of Object.values(reports)) {
    r.src = 33;
    r.t = 34;
  }
  const r = reports[view.squads[0]];
  r.contact.observedAt = 31;
  consider(flags, now, ledger, c);
  assert.equal(ledger.air.status, 'completed');
  assert.equal(ledger.air.observedAt, undefined);
  assert.ok(holdsSupport(flags, ledger));
  r.contact.observedAt = 33;
  consider(flags, now, ledger, c);
  assert.equal(ledger.air.observedAt, 33);
  assert.equal(holdsSupport(flags, ledger), false);
  assert.equal(calls.length, 1);
}

// Controlled A3/A4 availability and acknowledgements. These tests cover the
// request side only. Neither resource spending nor troop spawning lives here.
function stage(v, options = flags, ledger = {}, answer) {
  const requests = [];
  const c = {
    requestAirSupport(req) {
      requests.push(req);
      return answer === undefined ? { ...req, accepted: true, launch: v.t + 2, end: v.t + 12 } : answer;
    },
    airSupportResult: () => null
  };
  consider(options, v, ledger, c);
  assert.ok(requests.length <= 1);
  return { req: requests[0], ledger, c };
}
for (const { view } of watch) {
  const [first, second] = view.squads;
  const v = structuredClone(view);
  const invalid = [
    a => delete a.reports[second],
    a => (a.reports[second].x = 240),
    a => (a.reports[second].src = 1),
    a => (a.reports[first].contact.observedAt = 4),
    a => (a.reports[first].contact.observedAt = 20),
    a => (a.reports[first].contact.x = NaN),
    a => (a.reports[first].contact.z = -1),
    a => (a.reports[first].contact.conf = 0),
    a => (a.reports[first].contact = null),
    a => (a.reports[first].t = 18),
    a => (a.reports[first].transit = 1),
    a => (a.reports[first].strength = 0),
    a => (a.available.budget = 0),
    a => a.available.at--,
    a => a.available.epoch++,
    a => (a.available.side = 'other'),
    a => (a.available.bomb = false),
    a => (a.belief = { owner: a.side, t: 19 }),
    a => a.squads.push('other-s0'),
    a => (a.axis.x = 12)
  ];
  for (const change of invalid) {
    const copy = structuredClone(v);
    change(copy);
    assert.deepEqual(stage(copy).ledger, {}, String(change));
  }
  // No duplicate spend while artillery is pending or remains unobserved.
  for (const barrage of [{ end: 24 }, { end: 17 }, { end: 17, observedAt: 16 }, { end: 17, observedAt: 21 }])
    assert.equal(stage(v, flags, { barrage }).req, undefined);
  assert.ok(stage(v, flags, { barrage: { end: 17, observedAt: 19 } }).req);
  const stale = stage(v, flags, {}, null);
  assert.equal(stale.ledger.air.status, 'rejected');
  assert.equal(stage({ ...v }, flags, stale.ledger).req, undefined);
  const newer = structuredClone(v);
  newer.t = newer.available.at = 22;
  Object.assign(newer.reports[first], { src: 21, t: 22 });
  newer.reports[first].contact.observedAt = 21;
  assert.equal(stage(newer, flags, stale.ledger).req.kind, 'bomb');
  const bad = stage(v, flags, {}, { accepted: true, epoch: v.epoch, id: 'wrong', launch: 22, end: 32 });
  assert.equal(bad.ledger.air.status, 'unconfirmed');
  assert.equal(stage(v, flags, bad.ledger).req, undefined);
  const { ledger, c, req } = stage(v);
  const ack = { id: req.id, epoch: req.epoch, status: 'aborted', time: 24 };
  Object.defineProperty(ack, 'kills', { get: deny });
  for (const badAck of [
    { ...ack, epoch: 0 },
    { ...ack, id: 'other' },
    { ...ack, time: 26 },
    { ...ack, status: 'completed' }
  ]) {
    consider(flags, { ...v, t: 25 }, ledger, { ...c, airSupportResult: () => badAck });
    assert.equal(ledger.air.status, 'scheduled');
  }
  consider(flags, { ...v, t: 25 }, ledger, { ...c, airSupportResult: () => ack });
  assert.equal(ledger.air.status, 'aborted');
  assert.equal(holdsSupport(flags, ledger), false);
  assert.equal(stage(v, flags, ledger).req, undefined);
  assert.ok(!Object.hasOwn(ledger.air, 'kills'));

  const all = { ...flags, airStrafe: true, airDrop: true, respawn: true };
  Object.assign(v.available, { drop: true, strafe: true, replacementAvailable: true, respawnPending: false });
  assert.equal(stage(v, all).req.kind, 'strafe');
  v.reports[second].contact = { ...v.reports[first].contact };
  assert.equal(stage(v, all).req.kind, 'strafe');
  v.reports[second].contact.x += 20;
  v.squads.reverse();
  assert.equal(stage(v, all).req.kind, 'bomb');
  assert.equal(stage(v, all).req.provenance.source, first);
  v.belief = { owner: v.side, t: 19 };
  Object.assign(v.reports[first], { posture: 'defend', x: 251, z: 251, contact: null });
  assert.equal(stage(v, all).req, undefined);
  v.reports[second].contact = null;
  const drop = stage(v, all).req;
  assert.equal(drop.kind, 'drop');
  assert.equal(drop.x, v.axis.x);
  assert.equal(drop.z, v.axis.z);
  assert.equal(drop.provenance.seen, 19);
  for (const key of ['airDrop', 'respawn']) assert.equal(stage(v, { ...all, [key]: false }).req, undefined);
  for (const state of [
    { drop: false },
    { replacementAvailable: false },
    { respawnPending: true },
    { budget: 0 }
  ])
    assert.equal(stage({ ...v, available: { ...v.available, ...state } }, all).req, undefined);
  v.belief.t = 1;
  assert.equal(stage(v, all).req, undefined);
}
rt.reset(4);
assert.equal(rt.ledgers, undefined);
assert.deepEqual(b.stats.airSupport.budget, [1, 1]);
console.log(
  'A5 offline: both HQs, real A2 receipts and six impacts, report clocks, side and resource scope, replan, abort, reset, staged drop/strafe passed'
);

// Exercise the other two world paths on this checkout in every CI run.
// The reports and published availability remain controlled fixtures.
for (const kind of ['drop', 'strafe']) {
  const drop = kind === 'drop';
  const options = { ...flags, airDrop: drop, respawn: drop, airStrafe: !drop };
  const game = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 2,
    enemySquads: 2,
    perSquad: 4,
    ...options
  });
  const sim = game.rt;
  while (game.time < 20 && !game.ended) game.step();
  const pending = [];
  for (const { view } of watch) {
    const v = structuredClone(view);
    const side = v.side;
    const hq = sim.idOf(side + '-hq');
    const ledger = sim.ledgers[hq];
    const c = {
      requestAirSupport: req =>
        matchesReport(options, trusted, req) ? sim.adapter.requestAirSupport(hq, req) : null,
      airSupportResult: (id, epoch) => sim.adapter.airSupportResult(hq, id, epoch)
    };
    v.available[kind] = true;
    if (drop) {
      const { id, x, z, r } = sim.objectives.get(side === 'us' ? 'A' : 'C');
      v.axis = { id, x, z, r };
      v.belief = { owner: side, t: 19 };
      Object.assign(v.available, { replacementAvailable: true, respawnPending: false });
      Object.assign(v.reports[v.squads[0]], { x, z, order: id, posture: 'defend', contact: null });
    }
    const trusted = structuredClone(v);
    consider(options, v, ledger, c);
    assert.equal(ledger.air.kind, kind);
    assert.equal(ledger.air.status, 'scheduled');
    assert.equal(
      sim.adapter.requestAirSupport(hq, { kind: 'bomb', id: 'other', epoch: v.epoch, x: 252, z: 249 }),
      null
    );
    pending.push({ v, c, ledger });
  }
  while (game.time < 34 && !game.ended) game.step();
  for (const { v, c, ledger } of pending) {
    consider(options, { ...v, t: sim.t }, ledger, c);
    assert.equal(ledger.air.status, 'completed');
  }
  assert.deepEqual(game.stats.airSupport.budget, [0, 0]);
  assert.equal(game.stats.airSupport.impacts, 0);
  if (drop) assert.equal(game.reinforce.log.filter(r => r.at === 'airborne').length, 2);
  else assert.equal(game.stats.airSupport.strafeRounds, 30);
  console.log('A5 ' + kind + ' requests completed for both sides');
}
