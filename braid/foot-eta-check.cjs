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

// G3g. The forecast needs a witness for the duration and for every
// contributing location. The clocks can come from different witnesses.
const stack = { ...flags, shiftTies: true };
const enabled = { ...stack, etaSources: true };
const estimate = (reports, patch = {}, f = enabled) => shift(reports, 40, patch, f).footEta;
const expected = {
  ...eta,
  validUntil: 54,
  sources: {
    crossing: { source: 'walker', observation: '1', observedAt: 32, receivedAt: 35 },
    fixes: [
      { source: 'a', observedAt: 36, receivedAt: 38 },
      { source: 'b', observedAt: 24, receivedAt: 39 }
    ],
    oldestAt: 24,
    receivedAt: 39
  }
};
const patch = { src: 24, t: 39 };
const copies = [
  { ...trip, receivedAt: 40 },
  { ...trip, observation: '2' },
  { ...trip, source: 'z' },
  { ...trip, source: 'a', receivedAt: 37 },
  { ...trip, source: 'earlier', observedAt: 31, receivedAt: 33 },
  { ...trip, source: 'enemy', side: 'ge', receivedAt: 33 },
  { ...trip, source: 'unknown', receivedAt: 41 },
  trip
];
assert.deepEqual(estimate(copies, patch), expected);
assert.deepEqual(estimate(copies.reverse(), patch), expected);
assert.deepEqual(estimate([trip], {}, stack), eta);
assert.deepEqual(estimate([trip], {}, { ...stack, etaSources: false }), eta);
assert.equal(estimate([trip, closed]), undefined);
assert.equal(estimate([trip, { ...trip, observation: 'other', travelSeconds: 15 }]), undefined);
assert.equal(estimate([trip], { src: 9 }), undefined);
assert.equal(estimate([trip], { x: 40 }), undefined);
assert.equal(estimate([trip], { transit: 1 }), undefined);
assert.equal(estimate([trip, closed, renewed]).sources.crossing.observation, '3');
for (const key of Object.keys(enabled))
  assert.equal(createBattle({ ...options, ...enabled, [key]: false }).rt.flags.etaSources, undefined, key);
const live = createBattle({ ...options, ...enabled });
const battle = live.rt;
while (live.time < 7) live.step();
battle.t = 40;
const hq = battle.idOf('us-hq');
const sender = battle.children[hq][0];
for (const o of area) Object.assign(battle.objectives.get(o.id), { x: o.x, z: o.z, r: o.radius });
battle.deliver({
  kind: 'sitrep',
  from: sender,
  to: hq,
  data: { x: 0, z: 0, sentAt: 36, transit: 0, ground: [trip] }
});
const issued = () => live.tactics.brief(battle, hq).footEtas;
const projected = {
  ...eta,
  sources: {
    crossing: { ...expected.sources.crossing, receivedAt: 40 },
    fixes: [{ source: battle.ext[sender], observedAt: 36, receivedAt: 40 }],
    oldestAt: 32,
    receivedAt: 40
  }
};
assert.deepEqual(issued(), [projected]);
battle.f.x[sender] = 999;
battle.objectives.get('A').owner = 'ge';
assert.deepEqual(issued(), [projected]);
issued()[0].sources.crossing.source = 'copy';
assert.deepEqual(issued(), [projected]);
battle.objectives.get('B').r = 41;
assert.deepEqual(issued(), []);
battle.reset(7);
assert.equal(battle.reports.ground, undefined);
assert.equal(battle.ledgers, undefined);
assert.equal(battle.plans.length, 0);
console.log('G3g trip and fix provenance, relays, expiry, vetoes, HQ delivery, rollback and reset passed');
