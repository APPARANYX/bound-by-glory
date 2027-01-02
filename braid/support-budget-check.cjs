'use strict';
// Use real admission, accounting, timers and placement with deterministic resource contention.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const { labOptions } = require('../tools/defold/export.cjs');
const defaults = {
  ...labOptions(''),
  scenario: 'meeting',
  seed: 4,
  armor: 1,
  trucks: 1,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  airGeneral: false,
  vehicleDemand: true,
  supportBudget: true
};
function setup(extra = {}) {
  const b = createBattle({ ...defaults, ...extra });
  b.step();
  const rt = b.rt,
    h = rt.idOf('us-hq');
  const row = () => b.stats.supportPoints[0];
  const air = (kind, id = kind) =>
    rt.adapter.requestAirSupport(h, { id, epoch: rt.epoch, kind, x: 175, z: 150 });
  const mortar = () => rt.adapter.requestBarrage(h, 250, 250);
  const tank = b.armor.tanks[0],
    truck = b.trucks.trucks[0];
  const due = () => {
    Object.assign(tank, { wreck: true, destroyedAt: b.time - 60 });
    rt.reports[h] = { 'us-s0': { t: rt.t, src: rt.t, armorAt: rt.t } };
  };
  return { b, rt, h, air, row, mortar, tank, truck, due };
}
{
  const { b, air, row, tank, truck, mortar, due } = setup();
  const ticket = air('bomb');
  assert(ticket);
  due();
  assert.deepEqual(air('bomb'), ticket);
  assert.equal(air('strafe'), null);
  assert.equal(air('drop'), null);
  assert.equal(row().points, 45);
  assert.equal(row().men, 8);
  assert(!b.reinforce.sides[0].airHeld);
  assert(mortar());
  assert.equal(row().points, 30);
  b.trucks.lose(truck, 'fixture');
  truck.destroyedAt = b.time - 60;
  b.reinforce.sides[0].due = 15;
  b.trucks.step(b.time);
  assert(!truck.replaced);
  b.armor.step(b.time);
  assert(tank.replaced);
  assert.equal(row().points, 0);
  assert.deepEqual(row().purchases, { bomb: 1, mortar: 1, tank: 1 });
  assert.equal(b.stats.supportPoints[1].points, 80);
}
{
  const { b, air, row, truck, mortar } = setup();
  assert(air('bomb'));
  assert(air('strafe'));
  b.trucks.lose(truck, 'fixture');
  truck.destroyedAt = b.time - 60;
  b.reinforce.sides[0].due = 15;
  assert.equal(air('drop'), null);
  assert(mortar());
  b.trucks.step(b.time);
  assert(truck.replaced);
  assert.equal(row().points, 0);
}
{
  const { b, rt, h, row, air, mortar, due } = setup();
  assert(air('bomb'));
  assert(air('strafe'));
  due();
  assert.equal(mortar(), null);
  assert.equal(row().points, 25);
  assert.equal(row().cooldown.mortar, undefined);
  delete rt.reports[h]['us-s0'];
  assert(mortar());
  assert.equal(row().points, 10);
}
{
  const { b, air, row, due, tank } = setup();
  assert(air('bomb'));
  due();
  b.terrain.free = () => false;
  b.armor.step(b.time);
  assert(!tank.replaced);
  assert.equal(row().points, 45);
  assert(air('strafe'));
  assert.equal(row().points, 25);
}
{
  // A replacement with no legal parking space must not freeze the last points.
  const { b, row, air, truck } = setup();
  assert(air('bomb'));
  assert(air('strafe'));
  b.trucks.lose(truck, 'fixture');
  truck.destroyedAt = b.time - 60;
  b.reinforce.sides[0].due = 15;
  const free = b.terrain.free;
  b.terrain.free = () => false;
  b.trucks.step(b.time);
  assert(!truck.replaced);
  assert.equal(row().points, 25);
  assert(air('drop'));
  assert.equal(row().points, 0);
  b.terrain.free = free;
}
for (const supportBudget of [undefined, false]) {
  const { air, row, due } = setup({ supportBudget });
  assert(air('bomb'));
  due();
  assert(air('strafe'));
  assert.equal(row().points, 25);
}
console.log(
  'Support budget passed: shared funds, exact balance, priority under contention, release, rejected orders, retries, isolation and rollback.'
);
