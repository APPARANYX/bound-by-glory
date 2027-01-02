'use strict';
// Offline presentation check. The same packets are consumed by both hosts.
const assert = require('node:assert/strict');
const { sampleBattle } = require('./air-art');
const { createBattle } = require('./world');
const m = require('./sprites/air/air.json');
const a = m.atlases.aircraft;
const film = m.fallingBomb;
assert.equal(film.rects.length, 2);
const used = new Set();
for (const seq of film.rects) {
  assert.equal(seq.length, 21);
  for (const rect of seq) {
    const [x, y, w, h] = rect;
    assert.ok(rect.every(Number.isInteger) && w === h && w > 1);
    assert.ok(x >= 0 && y >= 3 * a.cell && x + w <= a.width && y + h <= a.height);
    used.add(rect.join(','));
  }
}
assert.equal(used.size, 42);
const b = createBattle({
  seed: 4,
  squads: 1,
  perSquad: 4,
  airSupport: true,
  airBombing: true,
  airDemo: true,
  destruction: true
});
const last = new Map();
let maxFlight = 0,
  count = 0;
for (let tick = 0; tick < 125; tick++) {
  b.step();
  const s = b.stats.airSupport;
  const before = JSON.stringify(s);
  const packet = sampleBattle(m, s);
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(packet, sampleBattle(m, s));
  maxFlight = Math.max(maxFlight, packet.flight.length);
  assert.ok(packet.flight.length <= 8 && packet.shadow.length <= 2 && packet.blast.length <= 6);
  for (let i = 0; i < s.falling.length; i++) {
    const bomb = s.falling[i],
      row = packet.flight[i],
      dir = bomb.heading > 0 ? 1 : -1;
    const prev = last.get(bomb.x);
    if (!prev) {
      const side = dir === 1 ? 0 : 1;
      const carrier = packet.flight[s.falling.length + side];
      assert.equal(carrier[0], row[0]);
      assert.equal(carrier[1], row[1]);
      assert.equal(packet.shadow[side][0], row[0]);
      assert.equal(row[0], bomb.x - dir * film.lead);
    } else {
      assert.ok(dir * (row[0] - prev[0]) > 0 && row[1] < prev[1]);
    }
    assert.ok(dir * (bomb.x - row[0]) > 0);
    assert.equal(row[2], 0);
    last.set(bomb.x, row);
    count++;
  }
}
assert.equal(last.size, 6);
assert.equal(maxFlight, 8);
assert.equal(count, 120);
assert.deepEqual(
  b.marks.filter(o => o.kind === 'scorch' && o.r === 6).map(o => [o.x, o.z, o.t]),
  [
    [148, 250, 7],
    [352, 250, 7],
    [160, 250, 7.6],
    [340, 250, 7.6],
    [172, 250, 8.2],
    [328, 250, 8.2]
  ]
);
assert.equal(b.stats.airSupport.impacts, 6);
assert.equal(b.stats.explosions, 6);
console.log(
  'A2 visual check passed. 42 sprite cells, 6 releases, 120 samples, 6 original impacts and scorches.'
);
