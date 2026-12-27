'use strict';
// Exercise the live body -> squad -> radio -> force view path. Small surveyed
// areas on a known opening walk, no navigation or controller substitutes.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const on = {
  scenario: 'meeting',
  seed: 7,
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true
};
function walk(terrainIntel, interrupt) {
  const b = createBattle({ ...on, terrainIntel }),
    { rt } = b,
    m = b.bodies['us-s0-m0'];
  const h = rt.idOf('us-hq'),
    s = rt.i.parent[m.idx];
  while (b.time < 2.5) b.step();
  for (const [id, x, z] of [
    ['A', 65.6, 35.1],
    ['B', 67.68, 37.54]
  ])
    Object.assign(rt.objectives.get(id), { x, z, r: 0.42 });
  while (b.time < 3.1) b.step();
  if (interrupt) {
    assert.equal(rt.footFix[m.idx].origin, 'A');
    if (interrupt === 'ride') m.aboard = true;
    if (interrupt === 'gap') rt.footFix[m.idx].t -= b.dt;
    if (interrupt === 'relocate') m.x += 0.01;
    b.step();
    if (interrupt === 'ride') m.aboard = false;
  }
  while (b.time < 4) b.step();
  assert.equal(rt.reports.ground, undefined);
  if (terrainIntel && !interrupt) assert.equal(rt.pendingGround[s][0].source, m.id);
  while (b.time < 7) b.step();
  return { rt, b, h, s, m };
}
for (const interrupt of ['ride', 'gap', 'relocate']) {
  const { rt, h, m } = walk(true, interrupt);
  assert.equal(rt.footFix[m.idx].origin, 'B');
  assert.equal(rt.reports.ground?.[h]?.length ?? 0, 0);
}
const off = walk(false),
  { rt, b, h, s, m } = walk(true);
assert.equal(off.rt.footFix, undefined);
assert.equal(off.rt.pendingGround, undefined);
assert.equal(off.rt.reports.ground, undefined);
for (const key of ['orders', 'tasks', 'plans', 'traces', 'metrics', 'rng', 'ledgers'])
  assert.deepEqual(rt[key], off.rt[key], key);
const [trip] = rt.reports.ground[h];
assert.equal(trip.source, m.id);
assert.equal(trip.approach, 'A');
assert.equal(trip.axis, 'B');
assert.ok(trip.receivedAt > trip.observedAt);
assert.equal(rt.reports.ground[rt.idOf('ge-hq')], undefined);
// Supply the existing axis slot without waiting for a full G1 combat window.
rt.ledgers[h].last.B = { men: 6 };
const read = () => b.tactics.brief(rt, h).axes.B.terrain.find(row => row.approach === 'A');
assert.equal(read().assessment.access, 'reported-passable');
assert.equal(read().assessment.cover, null);
assert.equal(read().assessment.travelSeconds, trip.travelSeconds);
assert.equal(read().fromReportedPosition, 'unknown');
function report(ground) {
  rt.deliver({
    kind: 'sitrep',
    from: s,
    to: h,
    data: { x: 65.6, z: 35.1, sentAt: rt.t, transit: 0, ground }
  });
}
report();
const before = read();
assert.equal(before.fromReportedPosition, 'reported-passable');
assert.equal(before.positionSource, rt.ext[s]);
assert.equal(rt.ledgers[h].last.B.terrain, undefined);
rt.f.x[s] = 999;
rt.f.x[m.idx] = 999;
rt.f.x[rt.idOf('ge-s0')] = 999;
rt.objectives.get('A').owner = 'ge';
rt.footFix[m.idx].origin = null;
assert.deepEqual(read(), before);
report([
  { ...trip, kind: 'blocked', observedAt: rt.t + 1 },
  { ...trip, mobility: 'truck', kind: 'blocked' }
]);
assert.deepEqual(read(), before);
rt.t = trip.observedAt + 30;
report([trip]);
assert.equal(read().fromReportedPosition, 'reported-passable');
rt.t += 0.001;
assert.equal(read().assessment.access, 'unknown');
report([{ ...trip, observation: 'closure', kind: 'blocked', observedAt: rt.t }]);
assert.equal(read().fromReportedPosition, 'blocked');
rt.reset(7);
for (const key of ['footFix', 'pendingGround', 'ledgers']) assert.equal(rt[key], undefined);
assert.equal(rt.reports.ground, undefined);
for (const key of ['axisLedger', 'ownForceReports', 'evidenceAge'])
  assert.ok(!createBattle({ ...on, terrainIntel: true, [key]: false }).rt.flags.terrainIntel);
console.log(
  'G3a live foot passage, radio delay, interrupted trips, rollback, hidden swaps, expiry and reset passed'
);
