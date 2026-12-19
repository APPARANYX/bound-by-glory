// Offline movement contract for the three optional Lab maps. No browser or benchmark.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const create = scenario => createBattle({ scenario, squads: 3, enemySquads: 3, perSquad: 8, seed: 7 });
for (const kind of ['crossing', 'landing', 'station', 'port']) {
  const battle = create(kind), t = battle.terrain;
  assert.equal(battle.order.length, 48);
  for (const id of battle.order) {
    const m = battle.bodies[id];
    assert.ok(t.free(m.x, m.z, 0.65), id);
    if (kind === 'landing' && m.side === 0) assert.equal(t.watercourse.surface(m.x, m.z), 'surf');
  }
  for (const o of battle.objectives) assert.ok(t.free(o.x, o.z, 0.65));
  if (kind === 'crossing') {
    const c = t.watercourse;
    assert.equal(c.bridges.length, 3);
    for (const b of c.bridges) {
      for (let dx = -4; dx <= 4; dx++) {
        assert.ok(b.z + b.hd > c.north(b.x + dx) && b.z - b.hd < c.south(b.x + dx));
        assert.equal(t.moveCost(b.x + dx, b.z), 1.1);
      }
      assert.ok(!t.segmentBlocked(b.x, b.z - 14, b.x, b.z + 14, 0.65));
      assert.ok(t.free(b.x + 6, b.z, 0.65));
      assert.equal(t.moveCost(b.x + 6, b.z), 0.49);
    }
  } else if (kind === 'landing') {
    assert.ok(!t.free(250, 8, 0));
    assert.ok(t.segmentBlocked(250, 26, 250, 9, 0));
    assert.ok(!t.segmentBlocked(250, 18, 250, 93, 0.65));
    assert.equal(t.moveCost(250, 24), 0.66);
    assert.equal(t.moveCost(250, 57), 0.89);
  } else if (kind === 'port') {
    assert.equal(t.watercourse.piers.length, 2);
    for (const p of t.watercourse.piers) {
      assert.ok(!t.segmentBlocked(p.x, p.start, p.x, p.end, 0.65));
      assert.equal(t.moveCost(p.x, 27), 1.1);
      assert.equal(t.moveCost(p.x + 3, 27), 0.66);
      assert.ok(!t.free(p.x - 6, 31, 0));
    }
    assert.ok(!t.free(238, 48, 0));
    assert.ok(t.buildingAtPoint(242, 112));
  } else {
    assert.ok(!t.free(250, 250, 0));
    assert.ok(t.segmentBlocked(180, 250, 204, 250, 0.65));
    const path = t.path(180, 250, 204, 250, 20000);
    assert.ok(path && path.length > 1);
    let x = 180, z = 250;
    for (const point of path) {
      assert.ok(!t.segmentBlocked(x, z, point.x, point.z, 0.65));
      x = point.x;
      z = point.z;
    }
    assert.equal(x, 204);
    assert.equal(z, 250);
  }
  for (let i = 0; i < 50; i++) battle.step();
  for (const id of battle.order) {
    const m = battle.bodies[id];
    assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z));
    if (kind === 'landing') assert.ok(m.z >= 10);
  }
  console.log(kind, '48 spawns, 3 objectives, terrain checks and 50 ticks passed');
}
const original = create('meeting').terrain;
assert.equal(original.watercourse, null);
assert.equal(original.scenery, null);
assert.ok(original.free(250, 8, 0));
