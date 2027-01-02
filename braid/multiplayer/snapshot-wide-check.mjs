// Spec 027 T009. Exercise the actual seat codec without opening a room.
import assert from 'node:assert/strict';
import { makeEncoder, decode, negotiateSnapshot } from './public/snapshot.mjs';

const small = { minX: 0, minZ: 0, maxX: 655.35, maxZ: 655.35 };
const large = { minX: -2500, minZ: -400, maxX: 5000, maxZ: 6000 };
const v1 = negotiateSnapshot(1, [1, 2], small);
const v2 = negotiateSnapshot(2, [1, 2], large);
assert.throws(() => negotiateSnapshot(1, [1], large), /bounds/);
assert.throws(() => negotiateSnapshot(1, [1], { ...small, maxZ: 655.36 }), /bounds/);
assert.throws(() => negotiateSnapshot(2, [1], small), /version/);
assert.throws(() => negotiateSnapshot(3, [3], small), /version/);
assert.throws(() => negotiateSnapshot(2, [2], { ...large, minZ: NaN }), /bounds/);
assert.throws(() => negotiateSnapshot(2, [2], { ...large, minX: 6000 }), /bounds/);

const self = {
  idx: 0, side: 0, squad: 1, x: 0, z: 0, heading: 1, role: 3,
  stance: 'crouch', alive: true, moving: true, visible: new Set([1]),
  stamina: 0.5, hp: 50, maxHp: 100, reload: 0, ammo: 8
};
const other = { ...self, idx: 1, side: 1, squad: 2, x: 45, z: 5, stance: 'prone' };
const seat = { body: self };
const smoke = { x: 1, z: 2, r: 3 };
const world = {
  time: 3, rt: { isRemote: () => true }, grenades: [], effects: [], smokes: [smoke],
  objectives: [{ owner: 'us' }, { owner: 'ge' }, { owner: 'neutral' }]
};
const room = { world, soldiers: [self, other], seats: new Map([[0, seat]]), squads: [1, 2] };
const ordinary = makeEncoder(room);
const narrow = v1.makeEncoder(room);
const wide = v2.makeEncoder(room);
const pack = (encoder, marks) => {
  encoder.prepare([1, 1]);
  return encoder.encode(seat, marks);
};
const old = pack(ordinary);
assert.deepEqual(pack(narrow), old);
const expanded = pack(wide);
assert.deepEqual(v2.decode(expanded), { ...decode(old), marks: [] });
assert.throws(() => v1.decode(expanded), /Bad battle/);
assert.throws(() => v2.decode(old), /Bad battle/);
assert.throws(() => v2.decode(expanded.slice(0, -1)), /Bad battle/);
assert.throws(() => v2.decode(new ArrayBuffer(1)), /Bad battle/);

self.visible.clear();
const mark = { x: 1, z: 2, seenTick: 28, expiresTick: 78, id: 99, stance: 'stand' };
const close = (actual, expected) => {
  for (const axis of ['x', 'z']) assert.ok(Math.abs(actual[axis] - expected[axis]) <= 0.01);
};
const points = [0, 655.35, 655.36, 2000, 5000];
let cases = 0;
for (const [ox, oz] of [[0, 0], [-2500, -400], [-37.126, 83.004]]) {
  for (const x of points) {
    for (const z of points) {
      self.x = ox + x;
      self.z = oz + z;
      Object.assign(smoke, { x: self.x, z: self.z });
      Object.assign(mark, { x: self.x, z: self.z });
      const frame = v2.decode(pack(wide, [mark]));
      assert.equal(frame.bodies.length, 1);
      assert.equal(frame.effects.length, 1);
      assert.equal(frame.marks.length, 1);
      close(frame.bodies[0], self);
      close(frame.effects[0], smoke);
      close(frame.marks[0], mark);
      const { x: _, z: __, ...metadata } = frame.marks[0];
      assert.deepEqual(metadata, { seenTick: 28, expiresTick: 78 });
      cases++;
    }
  }
}
// A co-located effect cannot catch accidental copies of the actor's position.
smoke.x = self.x - 7;
smoke.z = self.z + 11;
mark.x = -234.56;
mark.z = 78.9;
const distinct = v2.decode(pack(wide, [mark]));
close(distinct.bodies[0], self);
close(distinct.effects[0], smoke);
close(distinct.marks[0], mark);
assert.throws(() => pack(narrow), /coordinate/);
const hidden = pack(wide, [mark]);
other.x = -150;
other.z = 300;
assert.deepEqual(pack(wide, [mark]), hidden);
assert.deepEqual(v2.decode(pack(wide)).marks, []);
const expired = hidden.slice(0);
new DataView(expired).setUint32(expired.byteLength - 4, 30, true);
assert.throws(() => v2.decode(expired), /historical/);
for (const times of [{ expiresTick: 30 }, { seenTick: 31 }, { expiresTick: 79 }])
  assert.throws(() => pack(wide, [{ ...mark, ...times }]), /historical/);
for (const invalid of [NaN, Infinity, -Infinity, 21474836.48, -21474836.49, '5']) {
  for (const row of [self, mark]) {
    const saved = row.z;
    row.z = invalid;
    assert.throws(() => pack(wide, [mark]), /coordinate/);
    if (row === self) assert.throws(() => wide.encode(seat), /not prepared/);
    row.z = saved;
  }
}
smoke.x = NaN;
assert.throws(() => pack(wide), /coordinate/);
smoke.x = self.x;
self.downed = true;
assert.deepEqual(v2.decode(pack(wide, [mark])).marks, []);
console.log('Snapshot v2 passed:', cases, 'actor/effect/mark coordinate triples, format refusal and rollback');
