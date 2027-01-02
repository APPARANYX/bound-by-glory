// M4 presentation. Watch each moving door and each visible touchdown independently
// of the world's single squad registration. No generated art or browser required.
'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const { sampleBattle } = require('./air-art');
const manifest = require('./sprites/air/air.json');
const Air = require('./air-support');
const scenario = {
  seed: 4,
  squads: 1,
  perSquad: 8,
  respawn: true,
  airSupport: true,
  airDrop: true,
  airDemo: true,
  airDropAltitudeFt: 300
};
const tick = t => Math.round(t * 10);
function demo(dropStagger, airDropPlayer = false) {
  const b = createBattle({ ...scenario, dropStagger, airDropPlayer });
  const start = b.rt.n,
    exit = [[], []],
    land = [[], []],
    phases = new Set();
  let max = 0,
    registered,
    prior;
  while (b.time < 25.5) {
    b.step();
    const t = tick(b.time),
      state = b.stats.airSupport,
      art = sampleBattle(manifest, state);
    if (t < 221) assert.equal(b.rt.n, start);
    if (t === 221) {
      registered = b.rt.n;
      assert.equal(registered, start + 18);
      assert.equal(state.jumpers.length, 0);
      assert.equal(state.silks.length, 16);
      if (dropStagger) assert(new Set(state.silks.map(j => j.progress)).size === 8);
      assert.equal(!!state.landedPlayer, airDropPlayer);
      // Folding fabric continues across the transition, it cannot reopen.
      assert(art.canopy.every((row, i) => row[5] <= prior[i][5]));
    }
    if (t === 220) prior = art.canopy;
    if (t === 255) assert(!state.silks);
    if (t === 120) assert.equal(state.planes.length, 0);
    if (t === 48) assert.equal(art.flight.length, 2);
    for (const j of state.jumpers) {
      phases.add(j.phase);
      if (!j.age) {
        const plane = state.planes.find(p => p.side === j.side);
        assert(plane && plane.alpha === 1);
        assert.equal(j.x, j.doorX);
        assert.equal(j.z, j.doorZ);
        assert.equal(j.x, plane.x + (j.side ? 5 : -5));
        exit[j.side].push(t);
      }
      if (j.phase === 'touchdown' && j.progress === 0) land[j.side].push(t);
    }
    if (airDropPlayer && t >= 48 && t < 215) assert(state.playerDrop.h > 0);
    max = Math.max(max, state.jumpers.length);
  }
  assert.deepEqual([...phases], ['exit', 'deploy', 'descent', 'touchdown']);
  assert.equal(max, 16);
  for (const side of [0, 1]) {
    if (dropStagger) {
      assert.deepEqual(exit[side], [48, 52, 56, 60, 64, 68, 72, 76]);
      assert.deepEqual(land[side], [187, 191, 195, 199, 203, 207, 211, 215]);
    } else assert.deepEqual(land[side], Array(8).fill(215));
  }
  return [
    registered,
    b.summary(),
    b.rt.rng,
    b.reinforce.sides.map(s => s.pool),
    b.order.map(i => b.bodies[i].id)
  ];
}
assert.deepEqual(demo(true), demo(false));
assert.deepEqual(demo(true, true), demo(false, true));
console.log(
  'Both transports, 0.4 s exits and touchdowns, folding, steering, roster, RNG and rollback passed'
);

// Split flights with a partially filled second plane must not release two
// passengers on the same tick. Keep both planes in frame at every exit.
for (const men of [16, 24, 32]) {
  let time = 0;
  const points = Array.from({ length: men }, (_, i) => [150 + 2 * i, 200]);
  const air = Air.create({
    size: 500,
    epoch: () => 1,
    clock: () => time,
    ended: () => false,
    forceSide: () => 1,
    dropStagger: true,
    reserveDrop: () => ({
      men,
      field: (x, z) => [x, z],
      sites: () => points,
      steer: p => p,
      land: () => ['arrived'],
      available: () => false,
      playing: () => null,
      release() {}
    })
  });
  const receipt = air.request(1, { id: 'split', epoch: 1, kind: 'drop', x: 180, z: 200, squads: men / 8 });
  const exits = [],
    touch = [];
  for (let k = 0; k <= tick(receipt.end); k++) {
    time = k / 10;
    air.step();
    const state = air.snapshot();
    for (const j of state.jumpers) {
      if (!j.age) {
        assert(state.planes.some(p => p.x + 5 === j.x && Math.abs(p.z - 1.15 - j.z) < 1e-6 && p.alpha === 1));
        exits.push(k);
      }
      if (j.phase === 'touchdown' && !j.progress) touch.push(k);
    }
  }
  for (const a of [exits, touch]) {
    assert.equal(a.length, men);
    assert.equal(new Set(a).size, men);
  }
  assert.equal(touch.at(-1), tick(receipt.end) - 6);
}
console.log('16/24/32 passengers exit and flare on distinct ticks');
