'use strict';
// Spec 007. Capture the actual World reservation boundary without a runtime test API.
const assert = require('node:assert/strict');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');
const Air = require('./air-support.js');
const setup = search => battleOptions({ scenario: 'meeting', seed: 3, search });
function fixture(search = '?logisticsFlow=1', extra = {}) {
  const create = Air.create;
  let reserve;
  Air.create = opts => {
    reserve = opts.reserveDrop;
    return create(opts);
  };
  try {
    const b = createBattle({ ...setup(search), ...extra });
    const { rt } = b,
      h = rt.idOf('us-hq');
    return { b, rt, h, reserve, read: () => b.tactics.brief(rt, h).logistics };
  } finally {
    Air.create = create;
  }
}
const on = '?logisticsFlow=1';
const off = '?logisticsFlow=0';
const both = on + '&logisticsTiming=1';
const flags = q => createBattle(setup(q)).rt.flags;
for (const q of ['', both, '?g55=1', '?airSupport=0', '?trucks=0', '?trucks=2']) {
  const f = flags(q);
  assert.ok(f.logisticsFlow && f.logisticsTiming, 'G7 default ' + q);
}
// G5f's Lab comparison selects the six assessment stages directly. Its
// observer switch is the only intended difference between these arms.
const assessment =
  '?strongpointEvidence=1&strongpointCourses=1&strongpointLinks=1' +
  '&strongpointComparison=1&strongpointShelter=1&strongpointCosts=1';
for (const arm of ['', '&g5Opportunity=0', '&g5Opportunity=1']) {
  const f = flags(assessment + arm);
  assert.ok(!f.logisticsFlow && !f.logisticsTiming, 'legacy G5f ' + arm);
}
assert.ok(flags(assessment + '&logisticsFlow=1&logisticsTiming=1').logisticsTiming);
assert.ok(flags('?strongpointCosts=1').logisticsTiming, 'partial settings retain ordinary play');
for (const q of [on, '?logisticsTiming=0', on + '&logisticsTiming=0', '?respawn=0']) {
  const f = flags(q);
  assert.ok(f.logisticsFlow && !f.logisticsTiming, 'reports only ' + q);
}
for (const value of ['0', 'off', 'FALSE']) {
  const f = flags('?logisticsFlow=' + value + '&logisticsTiming=1');
  assert.ok(!f.logisticsFlow && !f.logisticsTiming);
  const passive = flags('?logisticsTiming=' + value);
  assert.ok(passive.logisticsFlow && !passive.logisticsTiming);
}
for (const q of [
  '?general=off',
  '?sizedDrop=0',
  '?routeCover=0',
  '?supportScene=T1',
  '?airBombing=1&airDemo=1',
  '?cohesionHold=0',
  '?cohesionReports=1',
  '?cohesionReports=1&cohesionHold=1',
  '?g5Assessment=1',
  '?g5Opportunity=1',
  '?logisticsFlow=0',
  on + '&general=off',
  on + '&cohesionHold=0',
  on + '&supportScene=T1'
]) {
  const { rt, read } = fixture(q);
  assert.equal(rt.adapter.logisticsReport, undefined);
  assert.equal(read(), undefined);
}
{
  const { b, rt, h, reserve, read } = fixture();
  const before = read();
  assert.ok(before && before.pool === 16 && before.airHeld === 0, 'ordinary two-squad balance');
  assert.equal(b.reinforce.sides.length, 0, 'reading does not initialize the roster');
  assert.equal(rt.adapter.logisticsReport(rt.children[h][0]), null);
  assert.equal(rt.adapter.logisticsReport(-1), null);
  const cancelled = reserve(0, 2);
  assert.deepEqual([read().pool, read().airHeld, read().uncommitted], [0, 16, 0]);
  assert.equal(reserve(0, 1), null);
  assert.equal(before.pool, 16);
  const other = rt.adapter.logisticsReport(rt.idOf('ge-hq'));
  assert.equal(other.pool, 16);
  assert.equal(other.events.length, 0);
  cancelled.release();
  cancelled.release();
  assert.equal(read().pool, 16);
  assert.deepEqual(
    read().events.map(e => e.kind),
    ['hold', 'cancel']
  );
  assert.equal(read().events[0].id, read().events[1].reservation);
  const drop = reserve(0, 2);
  const points = drop.sites(200, 200, 1, 6);
  points[8] = [-100, -100];
  const arrived = drop.land(points, false);
  assert.equal(arrived.length, 1);
  assert.equal(drop.land(points, false), null);
  drop.release();
  const snap = read();
  assert.deepEqual([snap.pool, snap.airHeld, snap.arrived], [8, 0, 8]);
  assert.deepEqual(
    snap.arrivals.map(e => e.squad),
    arrived
  );
  assert.equal(snap.arrivals[0].area, 'airborne');
  assert.equal(snap.arrivals[0].reservation, snap.events[2].id);
  assert.throws(() => {
    snap.arrivals[0].squad = 'wrong';
  }, TypeError);
  b.reinforce.sides[1].pool = 0;
  assert.deepEqual(read(), snap, 'no cross-side effects or read-driven sequence');
  rt.reset(3);
  const reset = rt.adapter.logisticsReport(h);
  assert.equal(reset.epoch, snap.epoch + 1);
  assert.deepEqual(reset.events, []);
  assert.equal(reset.pool, 8, 'AI reset cannot mint credit');
}
{
  const { reserve, read } = fixture();
  const both = reserve(0, 2);
  const squads = both.land(both.sites(200, 200, 1, 6), false);
  assert.equal(squads.length, 2);
  assert.deepEqual(
    read().arrivals.map(e => e.squad),
    squads
  );
  assert.equal(read().pool, 0);
  assert.equal(read().airHeld, 0);
}
{
  const { b, read } = fixture(on, { respawn: false });
  b.step();
  assert.equal(read().enabled, false);
  assert.deepEqual([read().pool, read().nextIncome, read().pending], [0, null, null]);
}
console.log('G7 World accounting OK');

// Trigger a real pending replacement, then advance the due boundary for a single controlled tick.
for (const mode of ['post', 'lost', 'held', 'overlap']) {
  const { b, read, reserve } = fixture();
  b.step();
  const rf = b.reinforce,
    s = rf.sides[0];
  s.start += 8;
  b.step();
  const scheduled = read();
  assert.equal(scheduled.pending.due, b.time + 30);
  assert.equal(scheduled.uncommitted, 8);
  assert.equal(scheduled.arrived, 0);
  const flight = mode === 'held' ? reserve(0, 2) : mode === 'overlap' ? reserve(0, 1) : null;
  if (flight) assert.equal(read().uncommitted, 0);
  const post = {
    id: 'us-post42',
    side: 0,
    objective: 'A',
    builtAt: 0,
    state: 'built',
    x: 22,
    z: 22,
    coolUntil: 0,
    used: 0,
    overrun: 0
  };
  rf.posts.push(post);
  if (mode === 'lost') b.objectives.find(o => o.id === 'A').owner = 'ge';
  s.due = b.time;
  b.step();
  const result = read();
  assert.equal(result.pending, null);
  assert.equal(result.events.at(-1).reservation, scheduled.pending.id);
  assert.equal(result.arrivals.length, mode === 'held' ? 0 : 1);
  assert.equal(result.pool, flight ? 0 : 8);
  if (mode === 'held') assert.equal(result.events.at(-1).kind, 'cancel');
  if (mode === 'lost') {
    assert.equal(result.posts[0].state, 'destroyed');
    assert.equal(result.arrivals[0].area, 'start line');
    assert.equal(result.events.at(-2).kind, 'lost');
  }
  if (mode === 'post') {
    assert.equal(result.arrivals[0].area, 'A');
    assert.equal(result.posts[0].coolUntil, b.time + 60);
    assert.ok(!JSON.stringify(result).includes('us-post42'));
  }
  if (flight) {
    flight.release();
    assert.equal(read().pool, mode === 'overlap' ? 8 : 16);
  }
}
{
  const { b, read, reserve } = fixture();
  const drop = reserve(0, 2);
  b.reinforce.sides[0].pool = 16;
  b.objectives[0].owner = 'us';
  b.reinforce.nextIncome = b.time;
  b.step();
  assert.equal(read().wasted, 1);
  drop.release();
  assert.equal(read().pool, read().cap);
}
function observe(search, respawn, trucks) {
  const { b, rt } = fixture(search, { respawn, trucks });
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
for (const respawn of [false, true])
  for (const trucks of [0, 2]) {
    const control = observe(off, respawn, trucks);
    assert.deepEqual(observe(on, respawn, trucks), control);
    assert.deepEqual(observe('?logisticsTiming=0', respawn, trucks), control);
    const normal = observe('', respawn, trucks);
    assert.deepEqual(normal, observe(both, respawn, trucks));
    assert.deepEqual(normal, observe('?logisticsMobility=0', respawn, trucks));
  }
console.log('G7 pending, post loss, cooldown, cap and four order/RNG controls passed');

// Exercise World -> HQ without replacing the report adapter. Force only the
// replacement due boundary, leaving the general on its normal review clock.
function ordinaryReview(search) {
  const { b, rt, h } = fixture(search);
  b.step();
  const s = b.reinforce.sides[0];
  s.start += 8;
  b.step();
  assert.ok(s.due > b.time);
  s.due = b.time;
  b.step();
  assert.equal(s.arrived, 8);
  const at = b.time;
  for (let i = 0; i < 35; i++) b.step();
  return { at, fresh: rt.ledgers[h].freshAt };
}
const controlReview = ordinaryReview(off);
assert.ok(controlReview.fresh > controlReview.at);
assert.deepEqual(ordinaryReview(on), controlReview);
assert.deepEqual(ordinaryReview(on + '&logisticsTiming=0'), controlReview);
const timedReview = ordinaryReview(both);
assert.deepEqual(ordinaryReview(''), timedReview);
assert.deepEqual(ordinaryReview('?logisticsTiming=0'), controlReview);
assert.equal(timedReview.fresh, timedReview.at);
console.log('G7 World arrival through the general and rollback passed');
