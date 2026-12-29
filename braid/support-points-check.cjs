'use strict';
// Deterministic development fixtures. Only Meeting 4, no browser or benchmark.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createBattle } = require('./world');
const { labOptions } = require('../tools/defold/export.cjs');
const { bundle } = require('../tools/defold/live.cjs');
const flags = {
  scenario: 'meeting',
  seed: 4,
  squads: 1,
  enemySquads: 1,
  perSquad: 4,
  airSupport: true,
  airBombing: true,
  airStrafe: true,
  airDrop: true,
  respawn: true
};
const make = changes => createBattle({ ...flags, supportPoints: true, ...changes });
const at = (b, t) => {
  while (!b.ended && b.time < t) b.step();
  assert.equal(b.time, t);
};
const order = (b, kind, id, side = 'us') =>
  b.rt.adapter.requestAirSupport(b.rt.idOf(side + '-hq'), {
    id,
    epoch: b.rt.epoch,
    kind,
    x: 250,
    z: 250
  });
const row = (b, i = 0) => b.stats.supportPoints[i];
{
  const a = createBattle(flags),
    b = make({ supportPoints: false });
  for (const w of [a, b]) {
    assert.equal(w.stats.supportPoints, undefined);
    assert.ok(order(w, 'bomb', 'one'));
    assert.equal(order(w, 'strafe', 'two'), null);
    at(w, 13);
  }
  assert.deepEqual(a.summary(), b.summary());
  assert.deepEqual(a.stats, b.stats);
}
{
  const b = make();
  const paid = order(b, 'bomb', 'one');
  assert.ok(paid);
  assert.deepEqual(order(b, 'bomb', 'one'), paid);
  assert.equal(order(b, 'strafe', 'one'), null);
  assert.equal(order(b, 'bomb', 'again'), null);
  assert.ok(order(b, 'strafe', 'two'));
  assert.equal(row(b).men, 8);
  assert.equal(row(b).points, 25);
  assert.equal(row(b, 1).points, 80);
  assert.ok(order(b, 'drop', 'three'));
  assert.equal(row(b).men, 4);
  assert.equal(row(b).points, 0);
  assert.deepEqual(order(b, 'bomb', 'one'), paid);
  assert.ok(order(b, 'bomb', 'other', 'ge'));
  at(b, 3);
  assert.equal(b.stats.airSupport.planes.length, 4);
  assert.deepEqual(row(b).cooldown, { bomb: 177, strafe: 177, drop: 177 });
  const copy = row(b);
  copy.points = 999;
  copy.purchases.bomb = 12;
  assert.equal(row(b).points, 0);
  assert.equal(row(b).purchases.bomb, 1);
  b.rt.reset(4);
  assert.equal(row(b).points, 80);
  assert.deepEqual(row(b).cooldown, {});
  assert.equal(row(b).men, 8);
}
{
  const b = make();
  at(b, 0.1);
  b.reinforce.sides[0].pool = 0;
  assert.equal(order(b, 'drop', 'empty'), null);
  assert.equal(row(b).points, 80);
  assert.deepEqual(row(b).cooldown, {});
  b.objectives.forEach((o, i) => (o.owner = i === 0 ? 'us' : i === 1 ? 'ge' : 'neutral'));
  at(b, 19.9);
  assert.equal(row(b).points, 80);
  at(b, 20);
  assert.deepEqual(
    b.stats.supportPoints.map(r => [r.points, r.men]),
    [
      [82, 1],
      [82, 9]
    ]
  );
  b.objectives.forEach(o => (o.owner = 'us'));
  at(b, 40);
  assert.equal(row(b).points, 82 + 2 * b.objectives.length);
  assert.equal(row(b).men, 1 + b.objectives.length);
  assert.equal(row(b, 1).points, 82);
  at(b, 100);
  assert.equal(row(b).points, 100);
}
{
  const b = make({ respawn: false });
  assert.equal(row(b).menCap, 0);
  assert.ok(order(b, 'bomb', 'first'));
  at(b, 179.9);
  assert.equal(row(b).cooldown.bomb, 1);
  assert.equal(order(b, 'bomb', 'blocked'), null);
  at(b, 180);
  assert.ok(order(b, 'bomb', 'next'));
  assert.equal(row(b).purchases.bomb, 2);
}
{
  const b = make({ ...labOptions('?supportPoints=1'), ...flags, airGeneral: false });
  const h = b.rt.idOf('us-hq'),
    barrage = () => b.rt.adapter.requestBarrage(h, 250, 250);
  assert.equal(b.rt.adapter.requestBarrage(h, -1, 0), null);
  assert.ok(barrage());
  assert.equal(row(b).points, 65);
  assert.equal(row(b).men, 8);
  at(b, 11);
  assert.equal(barrage(), null);
  assert.equal(row(b).points, 65);
  at(b, 180);
  assert.ok(barrage());
  assert.equal(row(b).purchases.mortar, 2);
}
{
  const b = make({ armor: 1, trucks: 1 });
  const tank = b.armor.tanks[0],
    truck = b.trucks.trucks[0];
  assert.equal(row(b).points, 80);
  Object.assign(tank, { wreck: true, destroyedAt: 0 });
  b.trucks.lose(truck, 'fixture');
  b.armor.step(59.9);
  b.trucks.step(59.9);
  assert.equal(row(b).points, 80);
  const free = b.terrain.free;
  b.terrain.free = () => false;
  b.armor.step(60);
  assert.equal(tank.replaced, undefined);
  assert.equal(row(b).points, 80);
  b.terrain.free = free;
  b.armor.step(61);
  assert.equal(row(b).points, 50);
  b.trucks.step(60);
  assert.ok(tank.replaced && truck.replaced);
  b.armor.step(62);
  b.trucks.step(61);
  assert.equal(row(b).points, 40);
  assert.equal(row(b).men, 8);
  assert.deepEqual(row(b).purchases, { tank: 1, truck: 1 });
  const replacement = b.armor.tanks.find(k => k.id === tank.replaced);
  assert.equal(replacement.kind, tank.kind);
  assert.notEqual(replacement.id, tank.id);
  assert.ok(order(b, 'bomb', 'balance'));
  Object.assign(replacement, { wreck: true, destroyedAt: 61 });
  b.armor.step(121);
  assert.equal(replacement.replaced, undefined);
  assert.equal(row(b).points, 5);
}
{
  // Both clients opt in at the playable boundary. The headless fixture defaults stay pinned.
  const defaults = labOptions();
  assert.equal(defaults.supportPoints, true);
  assert.deepEqual(defaults, labOptions('?supportPoints=1'));
  for (const off of ['0', 'false', 'OFF'])
    assert.equal(labOptions('?supportPoints=' + off).supportPoints, false);
  const start = vm.runInNewContext(bundle({ ...defaults, ...flags, destruction: true }));
  const peek = params => JSON.parse(start(JSON.stringify(params))('{"peek":true,"packet":2}'));
  const ordinary = peek({});
  assert.deepEqual(ordinary.supportPoints, peek({ supportPoints: true }).supportPoints);
  assert.deepEqual(
    ordinary.supportPoints.map(r => [r.points, r.men]),
    [
      [80, 8],
      [80, 8]
    ]
  );
  assert.equal(peek({ supportPoints: false }).supportPoints, undefined);
  const drop = peek({ airDemo: true, airGeneral: false, airBombing: false, airStrafe: false });
  for (const side of drop.supportPoints) {
    assert.equal(side.points, 55);
    assert.equal(side.men, 4);
    assert.deepEqual(side.purchases, { drop: 1 });
    assert.deepEqual(side.cooldown, { drop: 180 });
  }
}
{
  const opts = labOptions('?airDemo=1&airBombing=1&airStrafe=1&airDrop=1');
  assert.equal(opts.supportPoints, true);
  const start = vm.runInNewContext(bundle({ ...opts, ...flags, destruction: true }));
  const game = start('{}'),
    tick = input => JSON.parse(game(JSON.stringify({ packet: 2, ...input })));
  const first = tick({ peek: true });
  assert.deepEqual(
    first.supportPoints.map(r => r.points),
    [0, 0]
  );
  let f;
  for (let i = 0; i < 30; i++) f = tick({});
  assert.equal(f.air.shadow.length, 6);
  assert.equal(f.air.flight.length, 6);
  assert.equal(f.supportPoints[0].cooldown.bomb, 177);
  for (let i = 30; i < 63; i++) f = tick({});
  assert.equal(f.air.flight.length, 12);
  f = tick({ pl: { now: 6400, next: true } });
  assert.ok(f.player > 0);
  assert.equal(f.supportPoints, undefined);
  const control = start('{"supportPoints":false}');
  assert.equal(JSON.parse(control('{"peek":true}')).supportPoints, undefined);
}
console.log(
  'Meeting 4 passed: playable defaults, isolated DROP, rollback, two pools, income and cap, retries, cooldown edges, vehicles, six-flight Defold packet and player privacy.'
);
