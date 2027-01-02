// Run with node braid/nests-check.cjs: the machine guns in their nests (nests.js): who mans one, what stays with it,
// and the hedgerow map with them and its sunken lane (landscapes.js).
const assert = require('node:assert/strict');
const Nests = require('./nests.js');
const World = require('./world.js');
const Landscapes = require('./landscapes.js');
const DT = 0.1;

{
  // Empty; one takes the gun, a second loads; the gunner goes and the second has the gun, as himself; both leave; the
  // enemy takes it. The gun, its ammunition and its damage stay throughout.
  let time = 0;
  const men = {},
    at = {};
  const man = (id, side, role) =>
    (men[id] = {
      id,
      side,
      role,
      x: 100,
      z: 95,
      alive: true,
      heading: 0,
      weapon: { label: 'his own' },
      ammo: 5,
      reload: 0,
      cooldown: 0
    });
  const make = { label: 'gun', magazine: 250 };
  const nests = Nests.create({
    places: [{ x: 100, z: 100, a: 0, side: 0 }],
    weapon: () => make,
    time: () => time,
    body: id => men[id],
    acting: b => !!at[b.id],
    going: id => !!at[id] && men[id].alive,
    medic: 4
  });
  const [gun] = nests.guns;
  const tick = (n, shoot) => {
    for (let i = 0; i < n; i++, time += DT) {
      nests.step();
      for (const b of Object.values(men)) {
        if (!b.alive || (!at[b.id] && !b.gun)) continue;
        const it = { move: true, aim: 0.2, fire: 1, stance: 'stand', treat: -1, drag: -1 };
        const ask = at[b.id] && nests.gunFor(b, { x: 100, z: 130 }, { x: 100, z: 160, d: 60 });
        if (ask && !b.gun) [b.x, b.z] = [ask.x, ask.z];
        nests.before(b, it, ask, DT);
        nests.settle(b, DT);
        if (it.fire && shoot && b.gun && b.reload <= 0 && b.ammo > 0) b.ammo--;
        if (b.reload > 0) b.reload -= DT;
        else if (b.gun && b.gun.role === 'gunner' && b.ammo <= 0) b.reload = 5;
        nests.after(b, DT);
      }
    }
  };
  const a = man('a', 0, 0),
    b = man('b', 0, 1),
    enemy = man('g', 1, 0),
    medic = man('m', 0, 4);
  tick(5, true);
  assert.deepEqual(gun.men, { gunner: null, assistant: null }, 'nobody by himself');
  at.a = true;
  tick(5, true);
  assert.equal(gun.men.gunner, 'a');
  assert.equal(gun.shots, 0, 'not before he is behind it');
  tick(20, true);
  assert.ok(gun.shots > 5 && a.weapon === make, 'one man can fire it');
  assert.ok(Math.abs(a.heading - 0.2) < 0.01 && a.heading === gun.heading, 'he and the gun as one');
  at.b = true;
  tick(5, true);
  assert.deepEqual(gun.men, { gunner: 'a', assistant: 'b' });
  assert.ok(b.gun.feeding && b.weapon.label === 'his own', 'the second loads, and has his own rifle');
  // The gunner is hit.
  const shots = gun.shots,
    left = gun.belt + gun.rounds;
  a.alive = false;
  tick(3, true);
  assert.deepEqual(gun.men, { gunner: 'b', assistant: null }, 'the assistant takes it over');
  assert.equal(b.role, 1, 'and is who he was');
  assert.equal(gun.shots, shots, 'after a moment');
  tick(20, true);
  assert.ok(gun.shots > shots);
  assert.equal(gun.belt + gun.rounds, left - (gun.shots - shots), 'every round from the same belts');
  // He leaves: the gun is silent and keeps what it had, he has his own again.
  delete at.b;
  tick(2, true);
  const [n, belt, rounds] = [gun.shots, gun.belt, gun.rounds];
  assert.ok(!b.gun && b.weapon.label === 'his own' && b.ammo === 5);
  tick(20, true);
  assert.deepEqual([gun.shots, gun.belt, gun.rounds], [n, belt, rounds], 'abandoned, it stops');
  assert.equal(nests.gunFor(b, { x: 100, z: 130 }, null), null, 'he does not turn straight back to it');
  at.g = true;
  tick(20, true);
  assert.equal(gun.men.gunner, 'g', 'the other side has it now');
  assert.ok(enemy.weapon === make && gun.side === 0 && gun.belt + gun.rounds < belt + rounds, 'the same gun');
  assert.equal(nests.stats.captured, 1);
  [b.x, b.z] = [enemy.x, enemy.z];
  assert.equal(nests.near(b), null, 'not beside an enemy');
  // To the last round, belt after belt.
  tick(20000, true);
  assert.deepEqual([gun.belt, gun.rounds, gun.shots], [0, 0, 1000]);
  assert.ok(!enemy.gun, 'and then it is left');
  gun.rounds = 100;
  tick(5);
  time += 30;
  tick(5);
  assert.ok(enemy.gun);
  // A shell on it: wrecked for good.
  nests.blast(101, 100, 1.6);
  assert.ok(gun.wreck && !enemy.gun && enemy.weapon.label === 'his own');
  tick(5, true);
  assert.equal(gun.men.gunner, null);
  assert.equal(nests.near(medic), null);
  console.log('A gun: taken, loaded, handed over, left, captured, emptied, wrecked');
}

{
  // The map: the same with the lane level as before but for the lane's own banks, and by its seed; the lane open its
  // whole length, a nest in reach of men from behind and closed to them in front.
  for (const seed of [1, 7]) {
    const map = Landscapes('bocage', seed),
      old = Landscapes('bocage', seed, { sunkenLanes: false });
    assert.deepEqual(map, Landscapes('bocage', seed));
    assert.ok(map.features.some(f => f.lane != null) && old.features.every(f => f.lane == null));
    assert.deepEqual(map.objectives, old.objectives);
  }
  const make = more =>
    World.createBattle({ scenario: 'bocage', seed: 2, armor: 2, destruction: true, ...more });
  const b = make();
  assert.equal(b.nests.guns.length, 8);
  assert.equal(make({ nests: false }).nests, null);
  assert.equal(make({ armor: undefined }).nests, null, 'none without tanks');
  const own = new Map(b.order.map(id => [id, [b.bodies[id].role, b.bodies[id].weapon]]));
  for (const g of b.nests.guns) {
    const p = Nests.at(g, g.a, Nests.PLACE.gunner),
      front = Nests.at(g, g.a, [-100, -25]);
    assert.ok(b.terrain.free(p.x, p.z, 0.3), g.id + ': his place');
    assert.ok(!b.terrain.free(front.x, front.z, 0.3), g.id + ': the bags');
  }
  // A battle: they come to them by themselves, fire, and whoever left has his own arms.
  let manned = 0;
  for (let i = 0; i < 1500 && b.step(); i++)
    for (const g of b.nests.guns)
      for (const role of ['gunner', 'assistant']) {
        const m = g.men[role] && b.bodies[g.men[role]];
        if (!m || !m.alive || !m.gun) continue;
        manned++;
        assert.equal(m.gun.role, role);
        assert.notEqual(m.role, 4, 'no medic');
      }
  for (const id of b.order) {
    const m = b.bodies[id];
    if (!m.gun && own.has(id)) assert.deepEqual([m.role, m.weapon], own.get(id), id);
  }
  assert.ok(manned > 100 && b.nests.stats.shots > 0, 'manned ' + manned);
  console.log('Hedgerows: 8 nests, ' + JSON.stringify(b.nests.stats));
}
