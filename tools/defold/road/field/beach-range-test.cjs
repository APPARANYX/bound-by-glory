'use strict';
const assert = require('node:assert/strict');

// Use the shipped mission and controller. No actor moves, task inputs,
// sight records or shot events are injected by this check.
module.exports = function beachRange(start) {
  function approach(enabled) {
    const { b, select, step } = start(true, 1, true, true, enabled);
    const player = select(0, 0);
    const crew = new Set();
    let first = null;
    assert.equal(b.bodyList(0).length, 48);
    assert.equal(b.bodyList(1).length, 32);
    while (b.time < 13.9 && !b.ended) {
      step();
      assert(b.landing.has(player) && b.landing.phase === 'riding');
      for (const g of b.nests.guns) {
        if (g.men.gunner) crew.add(g.id);
        if (g.shots && first == null) first = b.time;
      }
    }
    const shots = b.nests.guns.map(g => g.shots);
    console.log('M1 beachRange', enabled, { crewed: crew.size, first, shots, alive: b.survivors().alive });
    assert(!b.ended && b.survivors().alive >= 25);
    if (enabled) {
      const assigned = b.bodyList(1).filter(m => m.beachPost);
      assert.equal(assigned.length, 2);
      assert(b.nests.guns.every(g => g.beachRange && g.shots > 0));
      for (let i = 0; i < 14; i++) step();
      assert(b.landing.open);
      assert(
        b.nests.guns.every(g => !g.beachRange),
        'opening rule survived ramp release'
      );
    }
    return { crew, shots, first };
  }
  const off = approach(false);
  assert.equal(off.crew.size, 0);
  assert.equal(off.first, null);
  const on = approach(true);
  assert.equal(on.crew.size, 2);
  assert(on.first !== null && on.first < 14);
  for (const [boats, chapter, armor] of [
    [false, 1, true],
    [true, 1, false],
    [true, 2, true]
  ]) {
    const { b } = start(boats, chapter, true, armor, true);
    assert(!b.bodyList(1).some(m => m.beachPost), 'unexpected deployment');
    assert(!b.nests?.guns.some(g => g.beachRange), 'range leaked outside landing');
  }
};
