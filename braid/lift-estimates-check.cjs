'use strict';
// Spec 007 G7d. Exercise the real force view and truck owner. Only the
// scene and delivered evidence are staged. No new runtime test entry point.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');
function expose(path, key, names) {
  const file = require.resolve(path),
    mod = new Module(file);
  mod.filename = file;
  mod._compile(fs.readFileSync(file, 'utf8').replace(key, key + names), file);
  return mod.exports;
}
const { forceView } = expose('./tactics.js', '      assemblyMap,', ' forceView,');
const F = expose('./tactics/force/tactics.js', 'table: force,', ' tripTimes, ledgerOf,');
const mobility = '?logisticsMobility=1',
  on = mobility + '&logisticsEstimates=1',
  next = '&frontLine=1&nextMove=1';
const make = (search, trucks = 2) =>
  createBattle({ ...battleOptions({ scenario: 'meeting', seed: 3, search }), trucks });
for (const q of [
  '',
  mobility,
  '?logisticsEstimates=1',
  on + '&respawn=0',
  on + '&logisticsTiming=0',
  on + '&logisticsFlow=0',
  mobility + '&logisticsEstimates=0'
]) {
  const { rt } = make(q);
  assert.ok(!rt.flags.logisticsEstimates && !rt.adapter.liftQuotes, q);
}
// Compare order streams and random state, including the old nextMove path.
function observe(search) {
  const b = make(search + next),
    { rt } = b,
    orders = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (kind === 'directive') orders.push(JSON.stringify([rt.t, from, to, data]));
    return send.apply(this, arguments);
  };
  for (let i = 0; i < 35; i++) b.step();
  assert.ok(orders.length);
  return [orders, b.summary(), rt.rng.s, rt.radioRng.s];
}
assert.deepEqual(observe(mobility + '&logisticsEstimates=0'), observe(mobility));
const b = make(on + next),
  { rt } = b,
  h = rt.idOf('us-hq'),
  [j, k] = rt.children[h];
assert.ok(rt.flags.logisticsEstimates && rt.flags.nextMove);
const [truck, second, other] = b.trucks.trucks;
for (const tr of [truck, second]) for (const i of rt.children[h]) tr.shun[i] = 100;
for (let i = 0; i < 140; i++) b.step();
const o = rt.objectives.get('B');
const squad = rt.ext[j],
  otherSquad = rt.ext[k];
const L = F.ledgerOf(rt, h);
function reset() {
  for (const tr of [truck, second])
    Object.assign(tr, {
      x: 250,
      z: 15,
      mission: 'park',
      squad: null,
      way: null,
      v: 0,
      shun: {},
      wreck: false
    });
  second.wreck = true;
  b.terrain.onRoad = () => false;
  b.terrain.free = () => true;
  b.terrain.moveCost = () => 1;
  rt.reports[h] = {};
  for (const id of [squad, otherSquad]) {
    rt.reports[h][id] = {
      x: 250,
      z: 25,
      size: 8,
      strength: 1,
      src: 13,
      t: 14,
      order: 'A',
      assignedAt: 1,
      assignmentConfirmed: true,
      contact: null,
      transit: 0
    };
    L.hist[id] = [3, 8, 13].map(t => ({ t, contact: false, obj: 'A', pickupOrder: 1, x: 250, z: 25 }));
  }
}
function trial(change = () => {}, ids = [j], twoTrucks = false) {
  reset();
  if (twoTrucks) second.wreck = false;
  const view = forceView(rt, h),
    reports = view.reports;
  const crossing = { access: 'reported-passable', origin: 'A', travelSeconds: 130, exposedSeconds: 0 };
  reports.trip = () => ({ walk: 290, drive: 35 });
  reports.shiftAccess = (axis, [id]) => ({
    ...crossing,
    footEta: {
      side: 'us',
      axis,
      origin: 'A',
      direction: 'inbound',
      mobility: 'foot',
      issuedAt: 14,
      validUntil: 20,
      secondsFromDeparture: 130,
      sources: { fixes: [{ source: id, observedAt: 13, receivedAt: 14 }] }
    }
  });
  change({ view, reports, crossing, r: reports[h][squad], hist: L.hist[squad] });
  return F.tripTimes(view, h, ids, o);
}
const one = trial()[0];
assert.ok(one.lift);
const e = one.estimate;
assert.equal(e.squad, squad);
assert.equal(e.axis, 'B');
assert.equal(e.foot, 128);
assert.equal(e.seconds, e.fetch + e.load + e.transit + e.dismount + e.footFinish);
assert.equal(one.s, e.seconds);
assert.ok(
  e.fetch > 0 && e.transit > 0 && Math.abs(e.footFinish - 8) < 1e-9 && e.dismount > 0 && e.load === 30
);
assert.equal(truck.squad, null);
assert.deepEqual(
  trial(() => {
    other.x = 250;
    other.z = 125;
    other.mission = 'drive';
  })[0],
  one
);
assert.equal(trial(undefined, [j, k]).filter(t => t.lift).length, 1);
// Both available before the snapshot. Two distinct slot IDs can be quoted.
const two = trial(undefined, [j, k], true);
assert.equal(new Set(two.map(t => t.estimate?.slot)).size, 2);
assert.ok(two.every(t => t.lift));
for (const deny of [
  ({ r }) => (r.assignmentConfirmed = false),
  ({ r }) => (r.size = 9),
  ({ r }) => (r.contact = { x: 1, z: 1 }),
  ({ hist }) => hist.shift(),
  ({ hist }) => (hist[1].contact = true),
  ({ hist }) => (hist[0].pickupOrder = 0),
  ({ reports }) => (reports.routeWarnings[h] = [{ contact: { x: 250, z: 105 }, src: 12, t: 13 }]),
  ({ hist }) => (hist[1].x += 50),
  ({ crossing }) => (crossing.exposedSeconds = 1),
  ({ crossing }) => (crossing.access = 'blocked'),
  ({ reports }) => (reports.shiftAccess = () => null),
  () => (truck.shun[j] = 50),
  () => (truck.mission = 'return'),
  () => (truck.wreck = true),
  () => (truck.x = 499),
  () => (b.terrain.free = (x, z) => z < 100),
  () => (b.terrain.moveCost = () => 0),
  ({ reports }) => (reports.liftQuotes = () => null),
  ...[
    q => q.epoch++,
    q => (q.squad = otherSquad),
    q => (q.axis = 'A'),
    q => (q.side = 'ge'),
    q => q.at--,
    q => q.observedAt--,
    q => (q.offers[0].transit = NaN),
    q => (q.offers[0].load = 0),
    q => delete q.offers[0].dismount,
    q => (q.offers[0].capacity = 7),
    q => (q.offers[0].load = 150)
  ].map(corrupt => ({ reports }) => {
    const original = reports.liftQuotes;
    reports.liftQuotes = (...args) => {
      const q = structuredClone(original(...args));
      corrupt(q);
      return q;
    };
  })
]) {
  const t = trial(deny)[0];
  assert.equal(t.lift, undefined, String(deny));
  assert.equal(t.s, 128, String(deny));
}
for (const modify of [
  ({ reports }) => (reports.logistics = { ...reports.logistics, epoch: 0.5 }),
  ({ reports }) =>
    (reports.logistics = {
      ...reports.logistics,
      mobility: { ...reports.logistics.mobility, busy: [squad] }
    }),
  ({ reports }) =>
    (reports.logistics = {
      ...reports.logistics,
      mobility: { ...reports.logistics.mobility, released: { [squad]: 13 } }
    })
])
  assert.equal(trial(modify)[0].s, Infinity);
reset();
const snap = rt.adapter.logisticsReport(h);
const savedFix = rt.reports[h][squad];
assert.equal(rt.adapter.liftQuotes(h, snap, squad, 'B', { ...savedFix }, 3, 2), null);
assert.ok(Object.isFrozen(rt.adapter.liftQuotes(h, snap, squad, 'B', savedFix, 3, 2).offers[0]));
assert.equal(
  rt.adapter.liftQuotes(h, snap, rt.ext[rt.children[rt.idOf('ge-hq')][0]], 'B', rt.reports[h][squad], 3, 2),
  null
);
rt.reset(3);
assert.equal(rt.adapter.liftQuotes(h, snap, squad, 'B', rt.reports[h]?.[squad], 3, 2), null);
console.log('G7d launcher, owner, five travel legs, shared fleet, evidence, refusals and rollback passed');
