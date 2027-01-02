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
const b = createBattle({
  scenario: 'meeting',
  seed: 4,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  ...flags,
  airGeneral: false
});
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
    // Explicit resource fixture for the offline policy.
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

// Separate reports, stable line direction and independently recomputed evidence.
for (const { view } of watch) {
  const v = structuredClone(view),
    [first, second] = v.squads;
  const opts = { ...flags, airStrafe: true, airBearing: true, airBattery: true };
  v.available.strafe = true;
  const a = v.reports[first].contact;
  const east = v.side === 'us' ? Math.PI / 2 : -Math.PI / 2;
  const north = v.side === 'us' ? 0 : -Math.PI;
  v.mappedCover = {
    side: v.side,
    epoch: v.epoch,
    segments: [
      { type: 'trench', x: 254, z: 120, x2: 254, z2: 250, w: 1 },
      { type: 'cwall', x: 252, z: 253, hw: 6, hd: 0.5, a: 0 },
      { type: 'hull', x: a.x, z: a.z, hw: 3, hd: 1, a: 0 }
    ]
  };
  const solo = stage(v, opts).req;
  assert.equal(solo.bearing, north);
  assert.equal(solo.x, a.x);
  assert.equal(solo.z, a.z);
  assert.ok(matchesReport(opts, v, solo));
  v.mappedCover.segments.reverse();
  assert.ok(matchesReport(opts, v, solo));
  v.mappedCover.epoch--;
  assert.equal(stage(v, opts).req.bearing, undefined);
  assert.ok(!matchesReport(opts, v, solo));
  v.mappedCover.epoch++;
  v.mappedCover.segments.pop();
  assert.equal(stage(v, opts).req.bearing, east);
  v.mappedCover.segments.push({ type: 'hedgerow', x: 251, z: 249, hw: 9, hd: 1, a: Math.PI / 4 });
  assert.ok(Math.abs(stage(v, opts).req.bearing - (east - Math.PI / 4)) < 1e-12);
  v.reports[second].contact = { ...a, x: a.x + 2 };
  assert.equal(stage(v, opts).req.provenance.cover, true);
  v.reports[second].contact = { ...a, x: a.x + 20, z: a.z - 20 };
  const pair = stage(v, opts).req;
  assert.equal(pair.kind, 'strafe');
  assert.equal(pair.bearing, east + Math.PI / 4);
  assert.equal(pair.x, a.x + 10);
  assert.equal(pair.z, a.z - 10);
  assert.equal(pair.provenance.second, second);
  assert.ok(matchesReport(opts, v, pair));
  v.squads.reverse();
  assert.deepEqual(stage(v, opts).req, pair);
  assert.ok(!matchesReport(opts, v, { ...pair, bearing: 0 }));
  assert.ok(!matchesReport(opts, v, { ...pair, provenance: { ...pair.provenance, second: first } }));
  assert.equal(stage(v, { ...opts, airBearing: false }).req.kind, 'bomb');
  v.reports[second].contact.observedAt = 1;
  assert.ok(!matchesReport(opts, v, pair));
  assert.equal(stage(v, opts).req, undefined);
  v.reports[second].contact = { ...a, x: a.x + 20, z: a.z - 20 };
  v.reports[first].x = pair.x;
  v.reports[first].z = pair.z;
  assert.equal(stage(v, opts).req, undefined);
}

// A map-edge adjustment may bring a previously distant friendly into the run.
{
  const v = structuredClone(watch[0].view);
  const [first, second] = v.squads;
  const opts = { ...flags, airStrafe: true, airBearing: true, airBattery: true };
  v.axis.x = 5;
  v.available.strafe = true;
  v.reports[first].contact.x = 5;
  v.mappedCover = {
    side: v.side,
    epoch: v.epoch,
    segments: [{ type: 'hedgerow', x: 10, z: 250, hw: 10, hd: 1, a: 0 }]
  };
  assert.equal(stage(v, opts).req.kind, 'strafe');
  v.reports[second].x = 95;
  assert.equal(stage(v, opts).req, undefined);
}

// Exercise the other two world paths on this checkout in every CI run.
// The reports and published availability remain controlled fixtures.
for (const [kind, airBattery] of [
  ['drop', false],
  ['strafe', false],
  ['strafe', true]
]) {
  const drop = kind === 'drop';
  const options = { ...flags, airDrop: drop, respawn: drop, airStrafe: !drop, airBattery, airBearing: !drop };
  const game = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 2,
    enemySquads: 2,
    perSquad: 4,
    ...options,
    airGeneral: false // Exercise the policy independently of the force loop.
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
    if (!drop) {
      const p = v.reports[v.squads[0]].contact;
      v.reports[v.squads[1]].contact = { ...p, z: p.z + 20 };
    }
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
    if (!drop) assert.equal(ledger.air.bearing, side === 'us' ? 0 : -Math.PI);
    assert.equal(ledger.air.status, 'scheduled');
    assert.equal(
      sim.adapter.requestAirSupport(hq, { kind: 'bomb', id: 'other', epoch: v.epoch, x: 252, z: 249 }),
      null
    );
    pending.push({ v, c, ledger });
  }
  const end = Math.max(...pending.map(p => p.ledger.air.end));
  assert.ok(Number.isFinite(end) && end > 20 && end < 70);
  while (game.time < end && !game.ended) {
    game.step();
    if (!drop)
      for (const p of game.stats.airSupport.planes) {
        assert.equal(p.heading, p.side === 0 ? 0 : -Math.PI);
        assert.ok(Math.abs(p.x - 252) < 1e-6);
      }
    if (drop && game.time === 34)
      for (const { v, c, ledger } of pending) {
        consider(options, { ...v, t: sim.t }, ledger, c);
        assert.equal(ledger.air.status, 'scheduled');
      }
  }
  assert.equal(game.time, end);
  for (const { v, c, ledger } of pending) {
    consider(options, { ...v, t: sim.t }, ledger, c);
    assert.equal(ledger.air.status, 'completed');
  }
  assert.deepEqual(game.stats.airSupport.budget, [0, 0]);
  assert.equal(game.stats.airSupport.impacts, 0);
  if (drop) assert.equal(game.reinforce.log.filter(r => r.at === 'airborne').length, 2);
  else assert.equal(game.stats.airSupport.strafeRounds, airBattery ? 544 : 30);
  console.log('A5 ' + kind + ' requests completed for both sides');
}

// Replay oblique passes through the mission clock, including both fighter
// profiles and the map boundary. No browser, automatic HQ hook or new seed.
const { create } = require('./air-support');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
for (const side of [0, 1])
  for (const edge of [false, true]) {
    let t = 0;
    const shots = [],
      sounds = [];
    const setup = {
      size: 500,
      epoch: () => 1,
      forceSide: f => f,
      clock: () => t,
      ended: () => false,
      battery: true,
      strafe: (x, z, f, dir, shot) => shots.push({ x, z, shot }),
      cue: (key, x, z) => sounds.push({ key, x, z })
    };
    const bearing = side ? (-3 * Math.PI) / 4 : Math.PI / 4;
    const req = { id: 'line', kind: 'strafe', epoch: 1, x: edge ? 0 : 250, z: edge ? 0 : 250, bearing };
    assert.equal(create(setup).request(side, req), null);
    const svc = create({ ...setup, bearings: true });
    for (const bad of [NaN, Infinity, 4, '0', null])
      assert.equal(svc.request(side, { ...req, bearing: bad }), null);
    assert.equal(svc.request(side, { ...req, kind: 'bomb' }), null);
    const receipt = svc.request(side, req);
    assert.ok(receipt.accepted);
    assert.deepEqual(svc.request(side, req), receipt);
    assert.equal(svc.request(side, { ...req, bearing: 0 }), null);
    const ux = Math.sin(bearing),
      uz = Math.cos(bearing);
    const cs = [];
    for (let i = 20; i <= 72; i++) {
      t = i / 10;
      svc.step();
      svc.step();
      const plane = svc.snapshot().planes[0];
      close(plane.heading, bearing);
      close(plane.x, plane.z);
      for (const c of sounds.splice(0)) {
        cs.push(c.key);
        close(c.x, plane.x);
        close(c.z, plane.z);
      }
      for (const { x, z, shot } of shots.splice(0)) {
        assert.ok(x >= 0 && x <= 500 && z >= 0 && z <= 500);
        assert.ok(Math.abs((x - z) * ux) < 4);
        const station = Math.floor(shot.gun / 2);
        const px = (side ? [14, 44, 118] : [96, 109, 122, 135])[station];
        const py = (side ? [91, 131, 149] : [146, 150, 154, 158])[station];
        const along = ((264 - py) * 18) / 528,
          across = ((shot.gun % 2 ? 1 : -1) * px * 18) / 528;
        close(shot.x, plane.x + along * ux + across * uz);
        close(shot.z, plane.z + along * uz - across * ux);
      }
    }
    assert.equal(svc.snapshot().strafeRounds, side ? 224 : 320);
    assert.deepEqual(cs, ['fighterPass', 'dive', ...(side ? ['mg131', 'mg151'] : ['anM2'])]);
  }
console.log('Bearing checks passed for both HQs, cover, midpoint, oblique flights, audio, replay and edges.');
