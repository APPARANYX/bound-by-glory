'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Land = require('./tactics/force/terrain-ledger.js');
const prior = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true
};
const flags = { ...prior, footEta: true };
const options = { ...flags, scenario: 'meeting', seed: 7 };
for (const key of Object.keys(flags))
  assert.equal(createBattle({ ...options, [key]: false }).rt.flags.footEta, undefined, key);
const area = [
  { id: 'A', x: 0, z: 0, radius: 5 },
  { id: 'B', x: 40, z: 0, radius: 5 }
];
const fix = { x: 0, z: 0, t: 38, src: 36, transit: 0 };
const trip = {
  side: 'us',
  axis: 'B',
  approach: 'A',
  direction: 'inbound',
  mobility: 'foot',
  source: 'walker',
  observation: '1',
  observedAt: 32,
  receivedAt: 35,
  kind: 'traversed',
  complete: true,
  travelSeconds: 16
};
const shift = (reports, now = 40, patch = {}, f = flags) =>
  Land.shift(f, now, 'us', 'B', area, { a: fix, b: { ...fix, ...patch } }, reports, ['a', 'b']);
const eta = shift([trip]).footEta;
assert.equal(eta.secondsFromDeparture, 16);
// Lock the prediction before the next departure. Its own crossing must
// never be used to calculate the estimate against which it is measured.
const later = { ...trip, observation: 'next', observedAt: 59, receivedAt: 60, travelSeconds: 18 };
const departed = later.observedAt - later.travelSeconds;
assert.ok(eta.issuedAt < departed && departed <= eta.validUntil);
assert.deepEqual(shift([trip, later]).footEta, eta);
assert.equal(shift([trip, later], 60).footEta.secondsFromDeparture, 18);
assert.equal(Math.abs(eta.secondsFromDeparture - later.travelSeconds) / later.travelSeconds, 2 / 18);
assert.equal(shift([trip], 40, { src: 24 }).footEta.validUntil, 54);
assert.deepEqual(shift([trip], 62).footEta, { ...eta, issuedAt: 62 });
assert.equal(shift([trip], 62.001).footEta, undefined);
assert.equal(shift([trip], 40, { transit: 1 }).footEta, undefined);
assert.equal(shift([trip], 40, { x: 40 }).footEta, undefined);
assert.equal(shift([trip], 40, {}, prior).footEta, undefined);
const closed = { ...trip, observation: '2', kind: 'blocked', observedAt: 33 };
const renewed = { ...trip, observation: '3', observedAt: 34, travelSeconds: 15 };
for (const reports of [
  [closed, trip],
  [trip, closed]
]) {
  assert.equal(shift(reports).access, 'blocked');
  assert.equal(shift(reports).footEta, undefined);
  assert.equal(shift([...reports, renewed]).footEta.secondsFromDeparture, 15);
}
assert.equal(shift([trip, { ...trip, observation: 'dispute', travelSeconds: 11 }]).footEta, undefined);
assert.deepEqual(shift([trip, { ...trip, receivedAt: 39 }]).footEta, eta);
for (const patch of [
  { travelSeconds: null },
  { travelSeconds: 0 },
  { travelSeconds: -1 },
  { travelSeconds: 33 },
  { travelSeconds: Infinity },
  { travelSeconds: NaN },
  { complete: false },
  { receivedAt: 41 },
  { receivedAt: 31 },
  { side: 'ge' },
  { mobility: 'truck' },
  { direction: 'outbound' },
  { approach: 'B' },
  { axis: 'A' }
])
  assert.equal(shift([{ ...trip, ...patch }]).footEta, undefined, JSON.stringify(patch));
// The actual force brief must see only delivered evidence for this HQ.
const b = createBattle(options),
  { rt } = b,
  h = rt.idOf('us-hq'),
  s = rt.children[h][0];
while (b.time < 7) b.step();
rt.t = 40;
for (const o of area) Object.assign(rt.objectives.get(o.id), { x: o.x, z: o.z, r: o.radius });
rt.ledgers[h].last.B = { men: 6 };
const read = () => b.tactics.brief(rt, h).axes.B.terrain.find(e => e.approach === 'A').footEta;
const deliver = ground =>
  rt.deliver({ kind: 'sitrep', from: s, to: h, data: { x: 0, z: 0, sentAt: 36, transit: 0, ground } });
deliver([]);
assert.equal(read(), undefined);
deliver([trip]);
assert.deepEqual(read(), eta);
const brief = () => b.tactics.brief(rt, h);
assert.deepEqual(brief().footEtas, [eta]);
delete rt.ledgers[h].last.B;
const untried = brief();
assert.deepEqual(untried.footEtas, [eta]);
assert.equal(untried.axes.B, undefined);
assert.equal(rt.ledgers[h].last.B, undefined);
rt.ledgers[h].last.B = { men: 6 };
rt.f.x[s] = 999;
rt.objectives.get('A').owner = 'ge';
assert.deepEqual(read(), eta);
rt.objectives.get('B').r = 41;
assert.equal(read(), undefined);
rt.objectives.get('B').r = 5;
deliver([closed]);
assert.deepEqual(brief().footEtas, []);
assert.equal(read(), undefined);
deliver([renewed]);
assert.equal(read().secondsFromDeparture, 15);
rt.reset(7);
assert.equal(rt.reports.ground, undefined);
assert.equal(rt.ledgers, undefined);
assert.equal(rt.plans.length, 0);
console.log('G3e foot ETA, source ages, closure, relay, HQ, hidden swaps, reset and prerequisites passed');
