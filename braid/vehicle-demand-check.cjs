'use strict';
// Development fixture, Meeting 4. Use the shipping Defold settings and the real replacement clocks.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const { labOptions } = require('../tools/defold/export.cjs');
const { vehicleDemand } = require('./tactics');
const base = {
  ...labOptions(''),
  scenario: 'meeting',
  seed: 4,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  armor: 1,
  trucks: 2
};
function fixture(extra = {}) {
  const b = createBattle({ ...base, vehicleDemand: true, ...extra });
  b.step();
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    s = rt.idOf('us-s0'),
    man = rt.children[s][0];
  const row = () => b.stats.supportPoints[0];
  return { b, rt, h, s, man, row };
}
function loseTank(b) {
  const k = b.armor.tanks.find(k => k.side === 0 && !k.wreck);
  Object.assign(k, { wreck: true, destroyedAt: 0 });
  return k;
}
{
  const { b, rt, h, s, man, row } = fixture();
  const lost = loseTank(b);
  const notice = { kind: 'armor-notice', to: s, from: man, data: { at: rt.t, epoch: rt.epoch } };
  rt.deliver({ ...notice, from: rt.idOf('ge-s0-m0') });
  rt.deliver({ ...notice, data: { epoch: rt.epoch - 1, at: 0 } });
  assert.equal(rt.armorNotices, undefined);
  rt.send(man, s, notice.kind, notice.data, 'voice');
  b.armor.step(60);
  assert(!lost.replaced);
  assert.equal(row().decision.tank, 'save');
  assert.equal(row().points, 80);
  while (b.time < 8) b.step();
  assert.equal(rt.reports[h]['us-s0'].armorAt, 0.1);
  assert(!rt.reports[rt.idOf('ge-hq')]['ge-s0'].armorAt);
  b.armor.step(61);
  assert(lost.replaced);
  assert.equal(row().points, 50);
  assert.equal(row().decision.tank, 'reported armor');
  b.armor.step(62);
  assert.equal(row().purchases.tank, 1);
  assert.equal(b.stats.supportPoints[1].points, 80);
  rt.reset(4);
  assert.equal(rt.armorNotices, undefined);
  assert.deepEqual(row().decision, {});
}
{
  const { b, row } = fixture();
  const us = b.trucks.trucks.filter(k => k.side === 0);
  us.forEach(k => b.trucks.lose(k, 'fixture'));
  b.trucks.step(59.9);
  assert.equal(row().points, 80);
  b.trucks.step(60);
  b.trucks.step(61);
  assert.equal(us.filter(k => k.replaced).length, 1);
  assert.equal(row().purchases.truck, 1);
  assert.equal(row().points, 70);
}
{
  const { rt, h, s } = fixture();
  const own = {
    hasTank: false,
    hasTruck: true,
    freeTruck: false,
    carried: new Set(),
    lift: 140,
    covered: new Set(['B']),
    air: () => false
  };
  const needs = () => vehicleDemand(rt, h, own);
  const r = {
    t: 20,
    src: 19,
    assignedAt: 1,
    order: 'B',
    x: 40,
    z: 50,
    posture: 'assault',
    transit: 0,
    size: 4,
    strength: 1
  };
  rt.t = 20;
  rt.reports[h] = { 'us-s0': r };
  rt.plans[h].focus = 'B';
  rt.plans[h].sent[s] = 'B';
  assert.equal(needs().truck, 'long transfer');
  own.carried.add(s);
  assert(!needs().truck);
  own.reinforcing = true;
  assert.equal(needs().truck, 'reinforcement lift');
  own.freeTruck = true;
  assert(!needs().truck);
  r.contact = { x: 250, z: 250, conf: 1, observedAt: 17 };
  assert.equal(needs().tank, 'reported pressure without air');
  own.air = () => true;
  assert(!needs().tank);
  r.contact = null;
  rt.objBelief[h] = { B: { owner: 'us', t: 19 } };
  Object.assign(r, { x: 250, z: 250, posture: 'defend' });
  rt.plans[h].focus = 'A';
  assert.equal(needs().tank, 'hold while advancing');
  r.armorAt = 16;
  assert.equal(needs().tank, 'reported armor');
  own.hasTank = true;
  assert(!needs().tank);
  own.hasTank = false;
  rt.t = 36;
  assert(!needs().tank);
}
for (const vehicleDemand of [undefined, false]) {
  const { b, row } = fixture({ vehicleDemand });
  const lost = loseTank(b);
  b.armor.step(60);
  assert(lost.replaced);
  assert.equal(row().points, 50);
  assert.equal(row().decision, undefined);
}
console.log(
  'Vehicle demand passed: voice and sitrep, freshness, holding, pressure, lifts, reserve, one debit, reset and rollback.'
);
