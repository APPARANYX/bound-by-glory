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
      assert(b.nests.guns.every(g => g.autoFill && g.beachRange && g.shots > 0));
      for (let i = 0; i < 14; i++) step();
      assert(b.landing.open);
      assert(
        b.nests.guns.every(g => g.autoFill && !g.beachRange),
        'opening rule survived ramp release'
      );
    }
    return { crew, shots, first };
  }
  // Separate casualty fixture. Leave movement, decisions and position entirely
  // to the shipped worker. The incoming actor must actually arrive.
  {
    const { b } = start(true, 1, true, true, true, true);
    const [post] = b.nests.guns;
    while (b.time < 4.6 && !b.ended) b.step();
    const original = b.bodies[post.men.gunner];
    assert(original);
    Object.assign(original, { hp: 0.025, bleedMajor: 0.2 });
    for (let i = 0; i < 4; i++) b.step();
    assert(!original.alive && !post.men.gunner);
    const relief = b.bodies[post.relief];
    assert(relief && relief.id !== original.id && !relief.gun);
    while (b.time < 30 && !b.ended && !post.men.gunner) b.step();
    assert.equal(post.men.gunner, relief.id);
    console.log('M1 auto-fill', original.id, 'to', relief.id, 'at', b.time);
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
