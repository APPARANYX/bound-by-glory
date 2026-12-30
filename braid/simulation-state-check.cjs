'use strict';
// Exercise state transitions through the shared world, with no browser or game assets.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createBattle } = require('./world');
const field = opts => createBattle({ seed: 7, squads: 1, perSquad: 4, ...opts });

test('transfer and recovery use the live squad for both roster and boarding', () => {
  const b = field({ squads: 2, trucks: 1 });
  const rt = b.rt;
  const old = rt.idOf('us-s0');
  const next = rt.idOf('us-s1');
  const truck = b.trucks.trucks.find(k => k.side === 0);
  truck.mission = 'load';
  function checkMember(m) {
    assert.equal(rt.i.parent[m.idx], next);
    assert.equal(m.squad, rt.ext[next]);
    assert(!rt.children[old].includes(m.idx));
    assert.equal(rt.children[next].filter(i => i === m.idx).length, 1);
    truck.squad = old;
    assert.equal(rt.adapter.boardFor(m.id), null);
    truck.squad = next;
    assert.equal(rt.adapter.boardFor(m.id).truck, truck.id);
  }
  const survivor = b.bodies['us-s0-m3'];
  survivor.sectorBounds = {};
  rt.reparent(survivor.idx, next);
  assert.equal(survivor.id, 'us-s0-m3');
  assert(!survivor.sectorBounds);
  checkMember(survivor);
  const recovered = b.bodies['us-s0-m2'];
  rt.signal(recovered.idx, 'incapacitated');
  rt.i.alive[old] = 0;
  rt.signal(recovered.idx, 'recovered');
  checkMember(recovered);
});

test('every capture requires five uncontested seconds, including a return to a previous owner', () => {
  const b = field();
  const o = b.objectives[0];
  // Follow a member of the occupying side so route choices do not affect the timer.
  function occupy(side, ticks) {
    for (let i = 0; i < ticks; i++) {
      const { x, z } = b.fightingList(side)[0];
      Object.assign(o, { x, z });
      b.step();
    }
  }
  occupy(0, 10);
  const partial = o.progress.us;
  assert(partial > 0);
  const radius = o.r;
  Object.assign(o, { x: -100, z: -100 });
  b.step(); // empty
  Object.assign(o, { x: 250, z: 250, r: 1000 });
  b.step(); // contested
  o.r = radius;
  assert.equal(o.progress.us, partial);
  occupy(0, 41);
  assert.equal(o.owner, 'us');
  occupy(0, 51); // a holder cannot bank a future recapture
  for (const side of [1, 0, 1]) {
    const owner = o.owner;
    occupy(side, 49);
    assert.equal(o.owner, owner);
    occupy(side, 2);
    assert.equal(o.owner, side ? 'ge' : 'us');
  }
  assert.deepEqual(
    b.stats.captures.map(c => c.owner),
    ['us', 'ge', 'us', 'ge']
  );
});

test('death after incapacitation is terminal and blocks recovery', () => {
  const b = field();
  const m = b.bodies['us-s0-m3'];
  Object.assign(m, { hp: 0.025, bleedMajor: 0.2 });
  b.step();
  assert.equal(b.rt.snapshot(m.idx).action, 'down');
  b.step();
  assert.equal(m.alive, false);
  assert.equal(b.rt.snapshot(m.idx).action, 'dead');
  for (const event of ['death', 'incapacitated', 'recovered']) b.rt.signal(m.idx, event);
  assert.equal(b.rt.snapshot(m.idx).action, 'dead');
  assert.equal(b.rt.i.alive[m.idx], 0);
  assert.equal(b.stats.care.diedOfWounds.us, 1);
});

test('uneven starting strength counts both sides and excludes later arrivals', () => {
  for (const [squads, enemySquads] of [
    [1, 2],
    [2, 1]
  ]) {
    const b = field({ squads, enemySquads, respawn: true });
    assert.equal(b.summary().alive.start, 12);
    b.step(); // initialize the reinforcement ledger
    b.reinforce.sides[0].due = 0.2;
    b.step();
    assert.equal(b.summary().alive.total, 16);
    assert.equal(b.summary().alive.start, 12);
  }
});

test('a runtime reset re-arms the decision queue without reviving inactive members', () => {
  const b = field();
  const rt = b.rt;
  for (let i = 0; i < 10; i++) b.step();
  const m = b.bodies['us-s0-m3'];
  m.alive = false;
  rt.signal(m.idx, 'death');
  const before = rt.stats.thinks;
  rt.reset(7);
  assert.equal(rt.thinkHeap.a.length, rt.n - 1);
  assert.equal(rt.i.alive[m.idx], 0);
  assert.equal(rt.f.thinkAt[m.idx], Infinity);
  assert.equal(rt.snapshot(m.idx).action, 'dead');
  for (let i = 0; i < 10; i++) b.step();
  assert(rt.stats.thinks > before);
  assert(rt.thinkHeap.a.length > 0);
});
