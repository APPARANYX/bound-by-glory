const assert = require('node:assert/strict');
const make = require('./landscapes.js');
const {createBattle} = require('./world.js');
const Terrain = require('./terrain.js');
for (const kind of ['station','crossing','landing','port','ardennes','tuscany','desert','polders']) {
  const layouts = new Set();
  for (let seed = 0; seed < 64; seed++) {
    const data = make(kind, seed);
    assert.equal(JSON.stringify(make(kind, seed)) === JSON.stringify(data), true);
    layouts.add(JSON.stringify(data.roads));
    const t = Terrain.create(data);
    const buildings = data.features.filter(f => f.type === 'building');
    for (const f of buildings) {
      for (const d of f.doors) {
        assert.ok(!t.segmentBlocked(d.ox, d.oz, d.ix, d.iz, 0.65), [kind,seed,f.x,f.z]);
      }
      for (const o of buildings) {
        if (f !== o) assert.ok(Math.abs(f.x-o.x) >= f.hw+o.hw+0.9 || Math.abs(f.z-o.z) >= f.hd+o.hd+0.9, [kind,seed,f.x,f.z,o.x,o.z]);
      }
    }
    for (const o of data.objectives) assert.ok(t.free(o.x,o.z,0.65), [kind,seed,o.x,o.z]);
    if (data.watercourse) for (const b of data.watercourse.bridges) {
      assert.ok(!t.segmentBlocked(b.x,b.z-13,b.x,b.z+13,0.65));
      assert.equal(t.watercourse.surface(b.x,b.z),'deck');
    }
    if (seed % 8 === 7) {
      const battle = createBattle({scenario:kind,seed,squads:3,enemySquads:3,perSquad:8});
      assert.deepEqual(battle.terrain.roads,data.roads);
      for (const id of battle.order) {
        const m = battle.bodies[id];
        assert.ok(battle.terrain.free(m.x,m.z,0.65));
      }
      if (seed === 7) for (let i=0;i<50;i++) battle.step();
    }
  }
  assert.ok(layouts.size > 12);
  console.log(kind, layouts.size, 'distinct road layouts in 64 seeds');
}
