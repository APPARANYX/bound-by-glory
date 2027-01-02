// Spec 027 T005 support. Isolate the first World observation so that
// later differences in controller decisions cannot change the fixture.
import assert from 'node:assert/strict';
import { Room } from './room.mjs';
import { assignedSnapshot } from './public/snapshot.mjs';
const codec = assignedSnapshot([2], 500);
const faction = ['us', 'ge'];
function place(r, m, x, z) {
  r.world.rt.f.x[m.idx] = m.x = x;
  r.world.rt.f.z[m.idx] = m.z = z;
  m.heading = 0;
  m.moving = false;
}
function compare(side, stance, [dx, dz], mask) {
  const r = new Room({ seed: 3, squads: 1, g8Visibility: true });
  const actor = r.soldiers.find(m => m.side === side),
    subject = r.soldiers.find(m => m.side !== side);
  if (mask & 1) assert.equal(r.deploy('first', faction[side]).id, actor.idx);
  if (mask & 2) assert.equal(r.deploy('second', faction[1 - side]).id, subject.idx);
  place(r, actor, 60, 30);
  place(r, subject, 60 + dx, 30 + dz);
  subject.stance = stance;
  const rt = r.world.rt,
    observe = rt.observe;
  const ai = [];
  rt.observe = function (idx, input) {
    if (idx === actor.idx) ai.push(input.visible.some(v => v.sub === subject.idx));
    return observe.apply(this, arguments);
  };
  const tick = r.tick(0);
  const frame = r.world.observationAt(actor);
  const visible = frame.live.some(m => m.idx === subject.idx);
  assert.deepEqual(ai, [visible]);
  if (mask & 1) {
    const bytes = tick.frames.find(f => f.key === 'first').bytes;
    const own = codec.decode(bytes);
    assert.equal(own.id, actor.idx);
    assert.equal(own.tick, 1);
    assert.equal(
      own.bodies.some(m => m.id === subject.idx),
      visible
    );
  }
  return visible;
}
let cases = 0;
for (const stance of ['stand', 'crouch', 'prone']) {
  for (const offset of [
    [0, 7],
    [20, 5],
    [0, 90],
    [0, 180]
  ]) {
    const base = compare(0, stance, offset, 0);
    if (offset[1] === 7) assert.ok(base);
    if (offset[1] === 5 || offset[1] === 180) assert.equal(base, false);
    for (const side of [0, 1]) {
      for (const mask of [0, 1, 2, 3]) {
        assert.equal(compare(side, stance, offset, mask), base, [side, stance, offset, mask].join('/'));
        cases++;
      }
    }
  }
}
console.log('Meeting private controller matrix passed:', cases, 'first views, AI input and assigned packets');
