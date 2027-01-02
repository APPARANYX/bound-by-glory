'use strict';
// Spec 007 G7c. Real owner and delivery boundaries, then controlled force
// decisions through the same private-module seam as g55-check.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');
const file = require.resolve('./tactics/force/tactics.js');
const mod = new Module(file);
mod.filename = file;
mod._compile(
  fs
    .readFileSync(file, 'utf8')
    .replace('table: force,', 'table: force, postGuards, reportedArrival, reactionRow, handoverReady,'),
  file
);
const F = mod.exports;
const on = '?logisticsMobility=1';
function battle(search, trucks = 0) {
  return createBattle({ ...battleOptions({ scenario: 'meeting', seed: 3, search }), trucks });
}
for (const search of [
  '',
  '?logisticsMobility=0',
  on + '&respawn=0',
  on + '&logisticsFlow=0',
  on + '&logisticsTiming=0',
  on + '&logisticsFlow=1',
  on + '&general=off'
]) {
  const { rt } = battle(search);
  assert.ok(!rt.flags.logisticsMobility, search);
  assert.equal(rt.adapter.logisticsReport?.(rt.idOf('us-hq'))?.mobility, undefined);
}
{
  const b = battle(on),
    { rt } = b,
    h = rt.idOf('us-hq');
  assert.ok(rt.flags.logisticsMobility);
  assert.deepEqual(b.tactics.brief(rt, h).logistics.mobility, {
    vehicles: 0,
    parked: 0,
    seats: 0,
    busy: [],
    released: {}
  });
  // Ordinary HQ issues and squad acknowledgements work even without G5 sightings.
  for (let i = 0; i < 65; i++) b.step();
  const j = rt.children[h].find(j => rt.reports[h]?.[rt.ext[j]]?.assignmentConfirmed);
  assert.ok(Number.isInteger(j));
  const read = () => rt.reports[h][rt.ext[j]];
  const { order, posture, assignedAt } = read();
  const issue = axis => {
    rt.t++;
    rt.send(h, j, 'directive', { objectiveId: axis, posture, issuedAt: rt.t }, 'voice');
    return rt.t;
  };
  const ack = (time, epoch = rt.epoch) => {
    rt.t++;
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: rt.t,
        assignedAt: time,
        probeEpoch: epoch,
        order,
        posture,
        assignmentConfirmed: true // an untrusted sender cannot grant itself confirmation
      }
    });
    return read().assignmentConfirmed;
  };
  issue(order);
  assert.ok(read().assignmentConfirmed, 'an ordinary retry preserves the receipt');
  issue('other');
  assert.ok(!read().assignmentConfirmed, 'a different assignment revokes the old receipt immediately');
  const current = issue(order);
  assert.ok(!ack(assignedAt), 'return to the same objective cannot revive an older assignment');
  assert.ok(!ack(current, rt.epoch - 1));
  assert.ok(ack(current));
}
{
  const b = battle(on, 2),
    { rt } = b,
    h = rt.idOf('us-hq'),
    j = rt.children[h][0],
    squad = rt.ext[j];
  const read = () => rt.adapter.logisticsReport(h).mobility;
  const k = b.trucks.trucks.find(k => k.side === 0);
  const other = b.trucks.trucks.find(k => k.side === 1);
  const parked = read();
  assert.deepEqual(parked, { vehicles: 2, parked: 2, seats: 16, busy: [], released: {} });
  other.squad = rt.children[rt.idOf('ge-hq')][0];
  other.mission = 'wait';
  assert.deepEqual(read(), parked);
  other.squad = null;
  other.mission = 'park';
  k.squad = j;
  for (const phase of ['fetch', 'load', 'drive', 'wait', 'unload']) {
    k.mission = phase;
    const active = read();
    assert.deepEqual(active.busy, [squad]);
    assert.equal(active.seats, 8);
    assert.throws(() => active.busy.push('x'), TypeError);
  }
  const rider = rt.children[h][1];
  k.seats[0] = rt.ext[rt.children[rider][0]];
  assert.deepEqual(read().busy, [squad, rt.ext[rider]]);
  k.seats[0] = null;
  k.mission = 'park';
  b.step(); // owner releases the empty claim, even if HQ never polled it
  assert.equal(read().released[squad], rt.t);
  assert.ok(Object.isFrozen(read().released));
  assert.deepEqual(parked.released, {});
  assert.deepEqual(rt.adapter.logisticsReport(rt.idOf('ge-hq')).mobility.released, {});
  rt.reset(3);
  assert.deepEqual(read().released, {});
}
function stage() {
  const r = {
    assignmentConfirmed: true,
    x: 100,
    z: 0,
    order: 'B',
    posture: 'defend',
    assignedAt: 70,
    t: 99,
    src: 98,
    transit: 0,
    size: 8,
    strength: 1,
    status: 'observe'
  };
  const m = { busy: [], released: {} };
  const rf = { enabled: true, side: 'us', epoch: 2, at: 100, mobility: m };
  const rt = {
    t: 100,
    flags: { logisticsMobility: true, evidenceAge: true, cohesionHold: true },
    trace() {},
    ext: ['HQ', 'keeper', 'leaving'],
    children: [[1, 2], [], []],
    i: { side: [0, 0, 0], parent: [-1, 0, 0], alive: [1, 1, 1] },
    f: { safeX: [0], safeZ: [0] },
    reports: { 0: { keeper: r, leaving: { ...r, x: 105 } }, logisticsEpoch: 2, logistics: rf },
    objBelief: [{ A: { owner: 'us' }, B: { owner: 'us' } }],
    objectives: new Map(['A', 'B', 'C'].map((id, i) => [id, { id, x: 100 * i, z: 0, r: 10 }]))
  };
  const P = { garrison: { 1: 'B', 2: 'B' }, effort: [], g2: {} };
  return { rt, P, m, r, rf };
}
function relieved(change) {
  const x = stage();
  change(x);
  F.postGuards(x.rt, 0, x.P);
  assert.deepEqual(x.P.line, ['B']);
  return x.P.garrison[2] == null;
}
assert.ok(relieved(() => {}));
assert.ok(relieved(({ m }) => (m.released.keeper = 97)));
assert.ok(
  relieved(({ rt, m }) => {
    rt.flags.logisticsMobility = false;
    m.busy.push('keeper');
  })
);
for (const deny of [
  ({ m }) => m.busy.push('keeper'),
  ({ m }) => (m.released.keeper = 98),
  ({ m }) => (m.released.keeper = NaN),
  ({ rf }) => (rf.side = 'ge'),
  ({ rf }) => rf.epoch++,
  ({ rf }) => rf.at--,
  ({ rf }) => delete rf.mobility,
  ({ r }) => delete r.assignmentConfirmed,
  ({ r }) => (r.order = 'A'),
  ({ r }) => (r.posture = 'assault'),
  ({ r }) => (r.x = 89),
  ({ r }) => (r.transit = 0.25),
  ({ r }) => (r.src = 84),
  ({ r }) => (r.t = 97),
  ({ r }) => (r.strength = 0.2),
  ({ r }) => (r.size = 0),
  ({ P }) => (P.g2[1] = { until: 101 }),
  ({ P }) => (P.errand = { 1: true }),
  ({ rt }) => (rt.reports.cohesion = { keeper: { protected: true } })
])
  assert.equal(relieved(deny), false, String(deny));
{
  const { rt, P, m } = stage();
  P.garrison = { 2: 'B' };
  const canSwap = proposed => F.handoverReady(rt, 0, P, ['B'], [1, 2], proposed);
  assert.ok(canSwap({ 1: 'B' }));
  assert.ok(!canSwap({}));
  m.busy.push('keeper');
  assert.ok(!canSwap({ 1: 'B' }));
  assert.ok(canSwap({ 2: 'B' }));
  P.line = ['C'];
  assert.ok(canSwap({}));
}
{
  const { rt, P, r, m } = stage();
  const mission = {
    at: 80,
    until: 120,
    x: 100,
    z: 0,
    r: 10,
    reaction: { at: 80, kind: 'rendezvous', partner: 'leaving' }
  };
  r.reaction = { ...mission.reaction, status: 'arrived', observedAt: 96 };
  const arrived = () => F.reportedArrival(rt, 0, 1, mission);
  P.garrison = {};
  const helper = () => F.reactionRow(rt, 0, P, 1, 2, mission, 120, [], 'rendezvous', false).legal;
  assert.ok(arrived() && helper());
  m.busy.push('keeper');
  assert.ok(!arrived() && !helper());
  m.busy.length = 0;
  m.released.keeper = 96;
  assert.ok(!arrived() && helper(), 'a fresh fix cannot renew an old joint acknowledgement');
  r.reaction.observedAt = 97;
  assert.ok(arrived());
}
console.log('G7c fleet scope, releases, acknowledgements, helper and guard handover checks passed');
