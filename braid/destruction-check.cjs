// Run with node braid/destruction-check.cjs. No DOM or graphics required.
const assert = require('node:assert/strict');
const Terrain = require('./terrain.js');
const Fog = require('./fog.js');
const World = require('./world.js');

function house(a, ends = 0) {
  const features = Terrain.building({
    x: 50,
    z: 50,
    w: 16,
    d: 12,
    a,
    doors: ['front', 'back'],
    windows: { front: 0, back: 0, ends }
  });
  return Terrain.create({ features, size: 100, destruction: true });
}
for (const a of [0, 0.61]) {
  const t = house(a);
  const point = (x, z) => [50 + x * Math.cos(a) - z * Math.sin(a), 50 + x * Math.sin(a) + z * Math.cos(a)];
  const cross = z => [...point(-11, z), ...point(-5, z)];
  const room = t.buildingAt(50, 50);
  assert.equal(Fog.houses(t.features).length, 1);
  t.path(...cross(0), 1500);
  assert.ok(t.route(...cross(0)));
  for (let i = 0; i < 2; i++) {
    assert.ok(t.segmentBlocked(...cross(0), 0.3));
    assert.ok(!t.free(...point(-8, 0), 0.3));
    assert.ok(!t.los(...cross(0), 1.6, 1.6));
    t.impact(...point(-8, 0), i);
  }
  assert.ok(t.free(...point(-8, 0), 0.3));
  assert.ok(t.los(...cross(0), 1.6, 1.6));
  assert.ok(!t.segmentBlocked(...cross(0), 0.3));
  const { first, second } = t.route(...cross(0));
  assert.ok(!t.segmentBlocked(first.x, first.z, second.x, second.z, 0.3));
  assert.ok(t.path(...cross(0), 1500));
  assert.ok(t.segmentBlocked(...cross(4), 0.3));
  assert.ok(!t.los(...cross(-4), 1.6, 1.6));
  assert.equal(Fog.houses(t.features).length, 0);
  assert.ok(Fog.shadeCasters(t.features).some(f => f.openRoom));
  assert.ok(room.doors.some(d => d.breach));
  assert.equal(t.lobBlock(...point(-7, 0), 3).house, null);
  assert.equal(t.lobBlock(50, 50, 3).house, room);
  for (let i = 2; i < 5; i++) t.impact(50, 50, i);
  assert.ok(room.collapsed);
  assert.equal(t.lobBlock(50, 50, 3).house, null);
  assert.ok(!t.free(...point(8, 0), 0.3));
  for (let i = 5; i < 50; i++) t.impact(50, 50, i);
  assert.ok(t.damage.bursts.length <= 32);
  assert.ok(!house(a).free(...point(-8, 0), 0.3));
}
{
  const t = house(0, 1),
    room = t.buildingAt(50, 50),
    n = room.posts.length;
  t.impact(42, 50, 0);
  assert.equal(room.posts.length, n - 1);
  assert.ok(t.free(42, 50, 0.3));
}
{
  const t = house(0);
  for (const z of [47, 53, 47]) t.impact(42, z, 1);
  assert.ok(t.free(42, 47, 0.3));
  assert.ok(!t.free(42, 53, 0.3));
  t.impact(42, 53, 2);
  assert.ok(t.free(42, 53, 0.3));
}
function run(destruction) {
  const b = World.createBattle({ scenario: 'metropolitan', seed: 7, destruction });
  const f = b.terrain.features.find(f => f.type === 'bwall');
  function pop(kind) {
    b.grenades.push({ kind, tx: f.x, tz: f.z, t: 0, flight: 0, flightA: 0, fuse: 0, side: 0 });
    b.step();
  }
  pop('smoke');
  assert.equal(f.type, 'bwall');
  assert.equal(b.terrain.damage?.scars.length || 0, 0);
  pop('frag');
  assert.equal(f.type, 'bwall');
  pop('frag');
  for (let i = 0; i < 6; i++) b.step();
  assert.equal(f.type, destruction ? 'breach' : 'bwall');
  return b.terrain.damage;
}
assert.equal(run(false), null);
assert.deepEqual(run(true), run(true));
console.log('Breach geometry, routing, sight, fog, roofs, local wear, reset and grenade replay passed');
