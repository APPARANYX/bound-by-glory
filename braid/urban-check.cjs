// Static generator contract plus a short Lab smoke check, not a benchmark.
const assert = require('node:assert/strict');
const make = require('./landscapes.js');
const Terrain = require('./terrain.js');
const {createBattle} = require('./world.js');
for (const kind of ['urban-village','urban-town','metropolitan']) {
  const counts = [], grids = new Set(), squares = new Set();
  let doors = 0, ruins = 0;
  for (let seed=0;seed<64;seed++) {
    const map = make(kind,seed);
    assert.ok(JSON.stringify(map) === JSON.stringify(make(kind,seed)));
    const t = Terrain.create(map);
    const buildings = map.features.filter(f=>f.type==='building');
    const names = map.scenery.landmarks.map(l=>l.name);
    assert.equal(new Set(names).size,5);
    squares.add(JSON.stringify(map.scenery.landmarks.find(l=>l.name==='MARCHÉ')));
    grids.add(JSON.stringify(map.roads));
    counts.push(buildings.length);
    assert.equal(new Set(map.objectives.map(o=>o.x)).size,3);
    for (const o of map.objectives) assert.ok(t.free(o.x,o.z,0.65));
    for (const b of map.scenery.blocks) {
      assert.ok(b.lanes.length>=1);
      for (const lane of b.lanes) {
        assert.ok(!t.segmentBlocked(lane.x,lane.from,lane.x,lane.to,0.65), [kind,seed,lane.x,lane.to]);
      }
    }
    for (const road of map.roads) {
      const [a,b] = road.pts;
      assert.ok(!t.segmentBlocked(...a,...b,0.65),[kind,seed,a,b]);
    }
    for (const [n,f] of buildings.entries()) {
      if (f.ruin) ruins++;
      assert.equal(f.doors.length,2);
      for (const d of f.doors) {
        assert.ok(!t.segmentBlocked(d.ox,d.oz,d.ix,d.iz,0.65), [kind,seed,f.x,f.z,d.ox,d.oz]);
        doors++;
      }
      const half = b=>b.a ? [b.hd,b.hw] : [b.hw,b.hd];
      const [w,h] = half(f);
      for (let j=0;j<n;j++) {
        const other = buildings[j], [ow,oh] = half(other);
        assert.ok(Math.abs(f.x-other.x)>=w+ow+1.09 || Math.abs(f.z-other.z)>=h+oh+1.09);
      }
    }
    if (seed===7) {
      const battle = createBattle({scenario:kind,seed,squads:3,enemySquads:3,perSquad:8});
      assert.equal(battle.order.length,48);
      for (const id of battle.order) {
        const m = battle.bodies[id];
        assert.ok(battle.terrain.free(m.x,m.z,0.65));
      }
      for (let i=0;i<10;i++) battle.step();
      console.log(kind,'seed 7',buildings.length,'buildings, 48 spawns, 10 ticks passed');
    }
  }
  assert.equal(grids.size,64);
  assert.ok(squares.size>48 && ruins>0);
  if(kind==='metropolitan') assert.ok(Math.min(...counts)>=150 && Math.max(...counts)<=300);
  console.log(kind,Math.min(...counts),Math.max(...counts),'buildings across',grids.size,'layouts,',doors,'door paths');
}
