// Spec 027 T010. Exercise the actual remote owner and seat channel.
import assert from 'node:assert/strict';
import { Room } from './room.mjs';
import { assignedSnapshot, decode } from './public/snapshot.mjs';

const codec = assignedSnapshot([1, 2], 500);
const read = (tick, key) => codec.decode(tick.frames.find(f => f.key === key).bytes);
const body = (r, key) => r.seats.get(key).body;
function place(r, m, x, z) {
  r.world.rt.f.x[m.idx] = m.x = x;
  r.world.rt.f.z[m.idx] = m.z = z;
}
function setup(on, round = 3) {
  const r = new Room({ squads: 1, seed: 3, g8Visibility: on, round });
  const a = r.deploy('a', 'us'),
    b = r.deploy('b', 'us'),
    e = r.deploy('e', 'ge');
  return { r, a, b, e };
}
assert.throws(() => assignedSnapshot([1], 500), /Incompatible/);
assert.throws(() => setup(true, 0), /round/);
const off = setup(),
  rollback = setup(false),
  invalid = setup('1');
for (let i = 0; i < 3; i++) {
  const base = off.r.tick(100 * i).frames;
  assert.deepEqual(rollback.r.tick(100 * i).frames, base);
  assert.deepEqual(invalid.r.tick(100 * i).frames, base);
  assert.throws(() => codec.decode(base[0].bytes));
}
const { r, a, b, e } = setup(true);
assert.equal(r.info.snapshotVersion, 2);
assert.equal(r.info.round, 3);
assert.notEqual(a.assignment, b.assignment);
const me = body(r, 'a'),
  other = body(r, 'b'),
  them = body(r, 'e');
place(r, other, 240, 130);
place(r, them, me.x, me.z + 7);
const first = r.tick(0);
assert.throws(() => decode(first.frames[0].bytes));
const v = read(first, 'a'),
  unseen = read(first, 'b');
assert.deepEqual([v.round, v.assignment, v.id, v.tick], [3, a.assignment, a.id, 1]);
assert.ok(v.bodies.some(x => x.id === e.id && !x.human && !x.squad));
assert.ok(!unseen.bodies.some(x => x.id === e.id));
assert.equal(unseen.marks.length, 0);
assert.equal(v.marks.length, 0);
const observed = r.world.observationAt(me).live.find(x => x.idx === e.id);
place(r, them, me.x, me.z + 200);
const lost = r.tick(100);
const frozen = read(lost, 'a');
assert.ok(!frozen.bodies.some(x => x.id === e.id));
assert.deepEqual(frozen.marks, [
  {
    x: Math.round(observed.x * 100) / 100,
    z: Math.round(observed.z * 100) / 100,
    seenTick: 1,
    expiresTick: 51
  }
]);
assert.equal(read(lost, 'b').marks.length, 0);
// Vary private data at the same tick and inject a spurious stale contact.
const before = lost.frames[0].bytes.slice(0);
place(r, them, 450, 400);
them.heading = 1.25;
them.stance = 'prone';
them.flash = 1;
me.visible.add(them.idx);
r.world.effects.push({ kind: 'explosion', x: me.x, z: me.z, actor: them.idx, r: 2 });
r.encoder.prepare(lost.state.alive);
assert.deepEqual(r.encoder.encode(r.seats.get('a')), before);
assert.deepEqual(lost.frames[0].bytes, before);
r.world.effects.pop();
me.visible.clear();
place(r, them, me.x, me.z + 6);
const again = read(r.tick(200), 'a');
assert.equal(again.marks.length, 0);
assert.ok(again.bodies.some(x => x.id === e.id));
me.downed = true;
me.hp = 14;
r.world.rt.signal(me.idx, 'incapacitated');
const down = read(r.tick(300), 'a');
assert.deepEqual(
  down.bodies.map(x => x.id),
  [me.idx]
);
assert.deepEqual([down.marks, down.effects], [[], []]);
const next = r.deploy('a', 'us');
assert.ok(next.assignment > a.assignment);
assert.notEqual(next.id, a.id);
const changed = read(r.tick(400), 'a');
assert.deepEqual([changed.assignment, changed.id], [next.assignment, next.id]);
r.leave('a');
assert.ok(!r.world.rt.isRemote(next.id));
const replacement = r.deploy('a', 'us');
assert.ok(replacement.assignment > next.assignment);
const restart = setup(true, 4);
assert.equal(read(restart.r.tick(0), 'a').round, 4);
assert.equal(r.world.rt.flags.playerCone, false);
console.log(
  'Assigned views passed: three seats, loss, fixed history, hidden edit, re-entry, transfer, reset and legacy rollback'
);

// T013. Hold the assigned header and wide coordinates constant while
// retaining the original observer. Compare actual room samples, not costs.
assert.throws(() => new Room({ g8Visibility: true, wideControl: true }), /Choose/);
const wideRoom = new Room({ seed: 3, squads: 1, round: 3, wideControl: true });
const legacy = setup(false).r;
assert.equal(wideRoom.world.observationAt, undefined);
for (const [key, side] of [
  ['a', 'us'],
  ['b', 'us'],
  ['e', 'ge']
])
  wideRoom.deploy(key, side);
for (const game of [wideRoom, legacy]) {
  const m = body(game, 'a');
  place(game, body(game, 'e'), m.x, m.z + 7);
}
for (let i = 0; i < 3; i++) {
  const v2 = wideRoom.tick(i * 100),
    v1 = legacy.tick(i * 100);
  for (const key of ['a', 'b', 'e']) {
    const { marks, round, assignment, id, tick, ...frame } = read(v2, key);
    assert.deepEqual(marks, []);
    assert.equal(tick, i + 1);
    assert.equal(round, 3);
    assert.equal(id, body(wideRoom, key).idx);
    assert.equal(assignment, wideRoom.seats.get(key).assignment);
    const base = decode(v1.frames.find(f => f.key === key).bytes);
    assert.deepEqual(frame.bodies, base.bodies);
    assert.deepEqual(frame.owners, base.owners);
  }
}
console.log('Format control passed: original observations in wide assigned frames');

for (const size of [2000, 5000]) {
  assert.throws(() => new Room({ size }), /assigned snapshot/);
  const wide = assignedSnapshot([2], size);
  for (const mode of [{ wideControl: true }, { g8Visibility: true }]) {
    const room = new Room({ size, ...mode, squads: 1, seed: 7 });
    assert.equal(room.info.size, size);
    assert.equal(room.info.scenario, 'countryside');
    assert.equal(room.info.objectives.length, 3);
    for (const key of ['us', 'ge']) room.deploy(key, key);
    for (const { key, bytes } of room.tick(0).frames) {
      const m = body(room, key);
      const frame = wide.decode(bytes);
      const pose = frame.bodies.find(p => p.id === m.idx);
      assert.ok(pose.x > 655.35);
      if (key === 'ge') assert.ok(pose.z > 655.35);
      assert.ok(Math.abs(pose.x - m.x) <= 0.01 && Math.abs(pose.z - m.z) <= 0.01);
      assert.ok(!frame.bodies.some(b => b.side !== m.side));
    }
  }
}
console.log('Countryside assignment passed: 2 km and 5 km, both controls, both sides, 1 cm tolerance');
