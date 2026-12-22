/* claimIndex must not change a battle: the same battle with it on and off, a tick at a time, comparing every
 * man and every number the runtime keeps. Also checks what the index relies on: no man moves, falls or gets up
 * inside rt.step.
 *   node braid/claim-index-check.cjs [scenario,... [seed,... [seconds]]] */
'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');

const scenarios = (process.argv[2] || 'meeting,ardennes,trench').split(',');
const seeds = (process.argv[3] || '7,11').split(',').map(Number);
const seconds = +(process.argv[4] || 150);

// What the Lab turns on and createBattle leaves off.
const LAB = {
  respawn: true,
  trenchSpots: true,
  wayBack: true,
  stayHere: true,
  scoutSearch: true,
  scoutHold: true,
  trenchAhead: true,
  reacquire: true,
  popSettle: true
};

function where(battle) {
  return battle.order.map(id => {
    const b = battle.bodies[id];
    return [b.id, b.idx, b.x, b.z, b.alive, !!b.downed, !!b.moving].join();
  });
}

function make(scenario, seed, claimIndex) {
  const battle = createBattle({ ...LAB, scenario, seed, duration: 1200, claimIndex });
  const think = battle.rt.step;
  battle.rt.step = function () {
    const before = where(battle);
    const out = think.apply(this, arguments);
    assert.deepEqual(where(battle), before, 'a man changed inside rt.step');
    return out;
  };
  return battle;
}

function same(on, off, label) {
  assert.deepEqual(on.order, off.order, label + ' roster');
  for (const id of on.order) assert.deepEqual(on.bodies[id], off.bodies[id], label + ' ' + id);
  for (const group of ['f', 'i'])
    for (const key of Object.keys(on.rt[group])) {
      const a = on.rt[group][key];
      const b = off.rt[group][key];
      if (ArrayBuffer.isView(a))
        assert.ok(
          Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
            Buffer.from(b.buffer, b.byteOffset, b.byteLength)
          ),
          label + ' rt.' + group + '.' + key
        );
    }
}

for (const scenario of scenarios)
  for (const seed of seeds) {
    const on = make(scenario, seed, true);
    const off = make(scenario, seed, false);
    let ticks = 0;
    while (ticks < seconds * 10 && !on.ended) {
      on.step();
      off.step();
      ticks++;
      same(on, off, `${scenario} ${seed} tick ${ticks}`);
    }
    assert.equal(on.ended, off.ended);
    assert.deepEqual(on.summary(), off.summary());
    assert.ok(on.stats.shots > 0, `${scenario} ${seed}: no shot fired, so no fight was checked`);
    console.log(`${scenario} seed ${seed}: ${ticks} ticks identical, ${on.stats.shots} shots`);
  }
