'use strict';
// Exercise the real decision functions without exporting a second runtime API.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');
const terrain = require('./tactics/force/terrain-ledger.js');
const file = require.resolve('./tactics/force/tactics.js');
const mod = new Module(file);
mod.filename = file;
const source = fs.readFileSync(file, 'utf8');
assert.equal(source.split('table: force,').length, 2);
mod._compile(
  source.replace(
    'table: force,',
    'table: force, fillEffort, joining, reviewJoiners, sendToFree, ledgerOf, endErrands, axisReserve, forcePower, reopened, axisCulminated,'
  ),
  file
);
const F = mod.exports;
const setup = search => battleOptions({ scenario: 'meeting', seed: 4, search });
// The original G5.5 fixture deliberately has no World receipts. Isolate that
// baseline and use the actual launcher defaults in the G7 review below.
const flags = createBattle(setup('?g55=1&logisticsFlow=0')).rt.flags;
assert.equal(flags.g55, true);
for (const q of ['', '?g55=0', '?general=off&g55=1', '?renewedAttack=0&g55=1'])
  assert.ok(!createBattle(setup(q)).rt.flags.g55, q);

function stage(on = true) {
  const r = { t: 99, src: 98, x: 0, z: 0, strength: 1, size: 8, transit: 0 };
  const rt = {
    t: 100,
    flags: { ...flags, g55: on },
    trace() {},
    objBelief: [{ B: { owner: 'ge', t: 97 }, A: { owner: 'neutral', t: 97 } }],
    ext: ['F', 'S1', 'S2', 'S3'],
    i: { alive: [1, 1, 1, 1], parent: [-1, 0, 0, 0], side: [0, 0, 0, 0] },
    children: [[1, 2, 3]],
    reports: { 0: { S1: { ...r }, S2: { ...r }, S3: { ...r } } },
    objectives: new Map([
      ['B', { id: 'B', x: 400, z: 0, r: 15, priority: 1 }],
      ['A', { id: 'A', x: 0, z: 0, r: 15, priority: 2 }]
    ])
  };
  const P = {
    held: [],
    garrison: {},
    effort: [1],
    errand: {},
    focus: 'B',
    steps: ['B'],
    reserve: 3,
    reserveOut: false,
    courseChoice: { selected: 'continue' },
    chosenWith: 2,
    committedAt: 5,
    history: [],
    rev: 0,
    g2: {}
  };
  rt.plans = [P];
  const L = F.ledgerOf(rt, 0);
  L.second = { axis: 'B', at: 80, squads: ['S2'] };
  const ground = [];
  const issued = Array.from(rt.objectives.values(), o => ({ ...o, radius: o.r }));
  rt.reports.shiftAccess = (axis, movers) =>
    terrain.shift(rt.flags, rt.t, 'us', axis, issued, rt.reports[0], ground, movers);
  F.endErrands(rt, 0, P);
  return { rt, P, L, ground };
}

// Missing reports cannot reopen a failure, even at the normal reinforcement dwell.
{
  const { rt, P, L } = stage();
  assert.equal(F.forcePower(rt, 0), 16);
  const c = (L.culm.B = { t: 20, threat: 1, power: 16 });
  L.freshAt = 80;
  assert.equal(F.axisCulminated(rt, 0, 'B'), false);
  for (const patch of [undefined, { src: 60 }, { size: 0 }, { strength: NaN }]) {
    const old = rt.reports[0].S2;
    rt.reports[0].S2 = patch && { ...old, ...patch };
    assert.equal(F.forcePower(rt, 0), null);
    assert.equal(F.axisCulminated(rt, 0, 'B'), true);
    rt.reports[0].S2 = old;
  }
  assert.equal(F.reopened(rt, 0, 'B', { ...c, power: null }), false);
  rt.reports[0].S1.x = 400;
  assert.equal(F.reopened(rt, 0, 'B', { ...c, power: null }), true, 'independent opposition evidence');
  P.garrison[2] = 'A';
  assert.equal(F.forcePower(rt, 0), 8);
}

// Fresh gain plus a witnessed neutral, with no spare line squad.
function reserve(change = () => {}, on = true) {
  const w = stage(on),
    { rt, P, L } = w;
  P.effort = [1, 2];
  L.sq.S1 = [40, 98].map(t => ({ obj: 'B', t, epoch: 1, men: 8, x: t, z: 0, contact: true, seen: t }));
  L.last.B = { age: 2, ground: 58, cost: 0, contact: 1 };
  change(w);
  F.sendToFree(rt, 0, P);
  return P;
}
const guard = reserve();
assert.equal(guard.garrison[3], 'A');
assert.match(guard.reserveWhy.why, /^exploit: main effort gaining at B.*guard neutral A/);
assert.deepEqual(guard.effort, [1, 2]);
for (const change of [
  ({ L }) => (L.sq = {}),
  ({ L }) => (L.sq.S1[1].x = 41),
  ({ rt }) => (rt.objectives.get('A').priority = 0.5),
  ({ rt }) => (rt.objBelief[0].A.owner = 'ge'),
  ({ rt }) => delete rt.objBelief[0].A,
  ({ rt }) => (rt.reports[0].S2.contact = { x: 0, z: 0, conf: 1, observedAt: 98 }),
  ({ rt }) => {
    rt.objBelief[0].C = { owner: 'us', t: 97 };
    rt.objectives.set('C', { id: 'C', x: 800, z: 0, r: 15, priority: 1 });
    rt.reports[0].S2.contact = { x: 800, z: 0, conf: 1, observedAt: 98 };
  },
  ({ rt }) => (rt.reports[0].S3.src = 80),
  ({ rt }) => (rt.objectives.get('A').x = 200),
  ({ P }) => (P.departure = { at: 100 }),
  ({ P }) => (P.g2[3] = { until: 120 }),
  ({ rt }) => (rt.reports.shiftAccess = () => ({ access: 'blocked' }))
])
  assert.equal(reserve(change).reserveOut, false, String(change));
assert.equal(reserve(({ L }) => (L.sq = {}), false).reserveOut, true, 'old freeObjective fallback');

// The G3 result comes from a delivered closure on this particular A to B crossing.
const closure = {
  side: 'us',
  axis: 'B',
  approach: 'A',
  direction: 'inbound',
  mobility: 'foot',
  source: 'S1',
  observation: 'ob',
  kind: 'blocked',
  observedAt: 96,
  receivedAt: 98
};
for (const on of [false, true]) {
  const { rt, P, ground } = stage(on);
  ground.push(closure);
  F.fillEffort(rt, 0, P);
  const row = P.courseChoice.allocation.reinforcement[0];
  assert.equal(row.passage.access, 'blocked');
  assert.equal(row.selected, !on);
  assert.equal(P.effort.includes(2), !on);
}
for (const reason of ['contradiction', 'no-proof']) {
  const { rt, P } = stage();
  rt.reports.shiftAccess = () => ({ access: 'unknown', reason });
  F.fillEffort(rt, 0, P);
  assert.equal(P.effort.includes(2), reason === 'no-proof');
}
{
  const { rt, P } = stage();
  P.g2[2] = { until: 120 };
  F.fillEffort(rt, 0, P);
  assert.deepEqual(P.effort, [1]);
}

// Only the actual joiners count. No extension on partial loss or radio silence.
{
  const { rt, P, L } = stage();
  L.second.squads.push('S1');
  rt.i.alive[2] = 0;
  delete rt.reports[0].S1;
  rt.t = 169;
  F.reviewJoiners(rt, 0, P);
  assert.ok(F.joining(rt, 0, 'B'));
  assert.equal(F.joining(rt, 0, 'A'), false);
  rt.t = 170;
  assert.equal(F.joining(rt, 0, 'B'), false);
}
for (const change of [
  ({ rt }) => (rt.i.alive[2] = 0),
  ({ P }) => (P.g2[2] = { until: 120 }),
  ({ rt }) => (rt.reports[0].S2.strength = 0.2),
  ({ ground }) => ground.push(closure)
]) {
  const w = stage();
  change(w);
  F.reviewJoiners(w.rt, 0, w.P);
  assert.equal(F.joining(w.rt, 0, 'B'), false, String(change));
  w.rt.i.alive[2] = 1;
  w.rt.t = 121;
  assert.equal(F.joining(w.rt, 0, 'B'), false);
}
console.log('G5.5 power, reserve, passage, G2 protection, joining and rollback checks passed');

// Optional comparison against a clean control tree. Checks every message and periodic decision state.
if (process.argv[2]) {
  const crypto = require('node:crypto'),
    path = require('node:path');
  function run(root, search) {
    const base = path.resolve(root, 'braid');
    const options = require(base + '/battle-setup').battleOptions({ scenario: 'meeting', seed: 4, search });
    const b = require(base + '/world').createBattle(options);
    const h = crypto.createHash('sha256');
    const send = b.rt.send;
    b.rt.send = function (...args) {
      h.update(JSON.stringify(args));
      return send.apply(this, args);
    };
    for (let k = 0; k < 600; k++) {
      b.step();
      if (k % 50 === 0)
        h.update(JSON.stringify([b.rt.plans, b.rt.stats, b.rt.ledgers, b.rt.orders, b.summary()]));
    }
    return h.update(JSON.stringify(b.summary())).digest('hex');
  }
  const prior = run(process.argv[2], '?logisticsFlow=1&logisticsTiming=1');
  const rollback = run(process.argv[2], '?logisticsFlow=0');
  assert.equal(run(path.resolve(__dirname, '..'), '?logisticsFlow=0'), rollback);
  console.log('control', prior);
  for (const flag of ['', '?g55=0']) {
    const next = run(path.resolve(__dirname, '..'), flag);
    console.log(flag || 'absent', next);
    assert.equal(next, prior);
  }
  const on = run(path.resolve(__dirname, '..'), '?g55=1');
  console.log('on', on);
  assert.equal(run(path.resolve(__dirname, '..'), '?g55=1'), on);
  console.log('deterministic restart passed');
}

// G7b. Existing G5.5 controls supply real G3 passage assessment and an active
// G5 opportunity until t=120. Both clocks below are independent of that window.
{
  const on = '?logisticsFlow=1&logisticsTiming=1';
  const flags = q => createBattle(setup(q)).rt.flags;
  assert.equal(flags(on).logisticsTiming, true);
  const defaults = flags('');
  assert.equal(defaults.logisticsTiming, true);
  for (const q of [
    '?logisticsTiming=0',
    '?logisticsFlow=1',
    '?logisticsFlow=0&logisticsTiming=1',
    on + '&respawn=0',
    on + '&cohesionHold=0',
    on + '&general=off',
    on + '&supportScene=T1'
  ])
    assert.ok(!flags(q).logisticsTiming, q);
  function review(change = () => {}, g55 = true) {
    const w = stage(g55),
      { rt, P, L, ground } = w;
    rt.flags = { ...defaults, g55 };
    L.second.at = 30;
    rt.reports.logisticsEpoch = 2;
    rt.reports.stepLead = 2;
    const receipt = { kind: 'arrival', id: 'us/2/1', squad: 'S2', at: 25, area: 'airborne' };
    const rf = (rt.reports.logistics = { enabled: true, epoch: 2, at: 100, side: 'us', arrivals: [receipt] });
    const leg = {
      ...closure,
      kind: 'traversed',
      complete: true,
      travelSeconds: 17,
      cover: 'partial',
      exposedSeconds: 5,
      reference: { x: 0, z: 0, observedAt: 75 }
    };
    ground.push(leg);
    change({ ...w, rf, receipt, leg, r: rt.reports[0].S2 });
    F.fillEffort(rt, 0, P);
    return { effort: P.effort, row: P.courseChoice.allocation?.reinforcement.find(r => r.squad === 'S2') };
  }
  for (const g55 of [false, true]) {
    const { row } = review(undefined, g55);
    assert.equal(row.selected, true, JSON.stringify(row));
    assert.equal(row.timing.expectedAt, 119);
    const estimate = (joins, cost) =>
      review(({ rt, rf, r, L, leg, P }) => {
        rt.flags.logisticsMobility = rt.flags.logisticsEstimates = true;
        if (!joins) {
          delete L.second;
          rf.arrivals = [];
          P.line = ['A'];
        }
        rf.mobility = { parked: 1, busy: [], released: {} };
        Object.assign(r, { assignmentConfirmed: true, assignedAt: 32, order: 'A', contact: null });
        L.hist.S2 = [87, 93, 98].map(t => ({ t, x: 0, z: 0, contact: false, pickupOrder: 32, obj: 'A' }));
        if (!joins)
          Object.assign(leg, {
            travelSeconds: 80,
            exposedSeconds: 0,
            cover: 'continuous',
            reference: { x: 0, z: 0, observedAt: 16 }
          });
        else leg.travelSeconds = 19;
        rt.reports.liftQuotes = (squad, axis) => ({
          squad,
          axis,
          side: 'us',
          epoch: 2,
          at: 100,
          observedAt: 98,
          receivedAt: 99,
          offers: [{ slot: 0, capacity: 8, fetch: 2, load: 30, transit: cost, dismount: 4, footFinish: 10 }]
        });
      }, g55).row;
    const quicker = estimate(false, 16);
    assert.ok(
      quicker.selected && quicker.passage.travelSeconds === 80 && quicker.passage.exposedSeconds === null,
      JSON.stringify(quicker)
    );
    assert.equal(quicker.liftEstimate.seconds, 62);
    assert.equal(estimate(false, 40).liftEstimate, undefined);
    const late = estimate(true, 16);
    assert.equal(late.timing.veto, 'late');
    assert.ok(!late.selected && !late.liftEstimate);
    const trip = mobility =>
      review(({ rt, rf }) => {
        rt.flags.logisticsMobility = true;
        rf.mobility = mobility;
      }, g55).row;
    assert.equal(trip(undefined).timing.veto, 'unknown mobility');
    assert.equal(trip({ busy: ['S2'], released: {} }).timing.veto, 'transport committed');
    assert.equal(trip({ busy: [], released: { S2: 98 } }).timing.veto, 'await post-trip report');
    assert.equal(trip({ busy: [], released: { S2: 97 } }).selected, true);
    assert.equal(
      review(({ L, receipt }) => {
        delete L.second;
        receipt.at = 70;
      }, g55).row.timing.pastAssignmentWindow,
      false
    );
    const later = review(({ L, receipt }) => {
      delete L.second;
      receipt.at = 69;
    }, g55).row;
    assert.ok(later.selected && later.timing.pastAssignmentWindow);
    assert.equal(review(({ leg }) => (leg.travelSeconds = 18), g55).row.timing.veto, 'late');
    assert.equal(review(({ leg }) => (leg.travelSeconds = 19), g55).row.timing.veto, 'late');
    assert.equal(review(({ ground }) => (ground.length = 0), g55).row.timing.veto, 'unknown passage');
    assert.equal(review(({ leg }) => (leg.kind = 'blocked'), g55).row.timing.veto, 'closed');
    assert.equal(review(({ L }) => (L.last.B = { ground: 0, contact: 1 }), g55).row.timing.veto, 'stalled');
    for (const change of [
      ({ rf }) => (rf.side = 'ge'),
      ({ rf }) => (rf.epoch = 1),
      ({ rf }) => (rf.at = 101),
      ({ rf }) => (rf.at = 99),
      ({ rf }) => (rf.arrivals = []),
      ({ receipt }) => (receipt.area = 'start line'),
      ({ receipt }) => (receipt.at = 31),
      ({ rf, receipt }) => rf.arrivals.push({ ...receipt }),
      ({ receipt }) => (receipt.at = 101),
      ({ receipt }) => (receipt.at = 99),
      ({ receipt }) => (receipt.kind = 'pending'),
      ({ r }) => (r.transit = 1),
      ({ r }) => (r.src = 50),
      ({ rt }) => (rt.reports.stepLead = NaN),
      ({ P }) => (P.garrison[2] = 'A'),
      ({ P }) => (P.g2[2] = { until: 130 }),
      ({ rt }) => (rt.reports.cohesion = { S2: { awaitingRecovery: true } }),
      ({ L }) => (L.culm.B = { t: 99, threat: 2, power: 16 })
    ])
      assert.deepEqual(review(change, g55).effort, [1], String(change));
    const ordinary = review(({ L, receipt }) => {
      delete L.second;
      receipt.area = 'start line';
    }, g55).row;
    const before = review(({ L, receipt }) => {
      delete L.second;
      receipt.at = 99;
    }, g55).row;
    assert.equal(before.timing.veto, 'await foot report');
    assert.ok(ordinary.selected && ordinary.timing.deadline === undefined);
    const observe = review(({ rt, ground }) => {
      rt.flags.logisticsTiming = false;
      ground.length = 0;
    }, g55).row;
    assert.ok(observe.selected && !('timing' in observe));
  }
  console.log('G7 receipt scope, ETA, assignment age, late and protected controls passed');
}
