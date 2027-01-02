// Spec 027 T001: freeze the #1399 private-room wire control. Stage World
// observations, not sight calculations. No socket, browser or live battle.
import assert from 'node:assert/strict';
import { makeEncoder, decode } from './public/snapshot.mjs';

function actor(idx, side, x, z) {
  return {
    idx, side, x, z, squad: side, role: 1, stance: 'stand', heading: 0,
    alive: true, downed: false, visible: new Set(), visibleDown: new Set(),
    ammo: 5, reload: 0, stamina: 1, hp: 90, maxHp: 100
  };
}

function fixture(soldiers) {
  const remote = new Set([0]);
  const world = {
    time: 1.2,
    rt: { isRemote: i => remote.has(i) },
    objectives: Array.from({ length: 3 }, () => ({ owner: 'neutral' })),
    grenades: [], smokes: [], effects: []
  };
  const seats = new Map(soldiers.filter(b => b.side === 0).map(b => [b.idx, { body: b }]));
  const room = { soldiers, world, seats, squads: soldiers.map(b => b.side + 1) };
  const encoder = makeEncoder(room);
  return {
    world, remote,
    prepare: () => encoder.prepare([0, 1].map(side =>
      soldiers.filter(b => b.side === side && b.alive && !b.downed).length
    )),
    frame: i => encoder.encode(seats.get(i))
  };
}

const a = actor(0, 0, 10, 20);
const b = actor(1, 0, 11, 21);
const standing = actor(2, 1, 30, 40);
const down = actor(3, 1, 31, 41);
down.downed = true;
a.visible.add(2);
a.visibleDown.add(3);
const pair = fixture([a, b, standing, down]);
pair.prepare();
const first = pair.frame(0);
const blind = pair.frame(1);
const ids = bytes => decode(bytes).bodies.map(row => row.id);
assert.deepEqual(ids(first), [0, 1, 2, 3]);
assert.deepEqual(ids(blind), [0, 1]);
assert.equal(decode(first).bodies[3].downed, true);
assert.equal(
  Buffer.from(first).toString('hex'),
  '530c000000020002010000000500ff5a640400000000e803d007000002110101' +
  '004c04340800000201010200b80ba00f000003010003001c0c04100000030300'
);

// Neither a change of opponent controller nor a private squad number
// belongs in an opponent row. Keep public totals and the tick fixed.
pair.remote.add(2);
pair.remote.add(3);
pair.prepare();
assert.deepEqual(pair.frame(0), first);
for (const row of decode(first).bodies.slice(2)) {
  assert.equal(row.squad, 0);
  assert.equal(row.human, false);
}
standing.x += 3;
down.z += 4;
down.stance = 'prone';
pair.prepare();
assert.notDeepEqual(pair.frame(0), first);
assert.deepEqual(pair.frame(1), blind);
a.visible.clear();
a.visibleDown.clear();
pair.prepare();
assert.deepEqual(pair.frame(0), blind);
assert.deepEqual(ids(first), [0, 1, 2, 3]); // Workspace reuse cannot rewrite a sent frame.
a.visible.add(2);
a.visibleDown.add(3);
a.downed = true;
pair.prepare();
assert.deepEqual(ids(pair.frame(0)), [0]);

// Deliberately reproduce the legacy unsigned-centimetre limit. These are
// historical readings, NOT acceptable results for the large-map format.
const legacy = [
  [0, 0], [655.35, 655.35], [655.36, 0], [2000, 33.92], [5000, 412.48], [-0.01, 655.35]
];
const self = actor(0, 0, 0, 0);
const single = fixture([self]);
for (const [x, expectedX] of legacy) {
  for (const [z, expectedZ] of legacy) {
    self.x = x;
    self.z = z;
    single.world.smokes = [{ x, z, r: 2 }];
    single.prepare();
    const { bodies, effects } = decode(single.frame(0));
    assert.equal(bodies.length, 1);
    assert.equal(effects.length, 1);
    assert.equal(effects[0].kind, 'smoke');
    for (const row of [bodies[0], effects[0]]) {
      assert.deepEqual([row.x, row.z], [expectedX, expectedZ], 'legacy at ' + x + ',' + z);
    }
  }
}
console.log('Private control passed: two seats, loss, downed observer, 36 legacy coordinate pairs (wrap reproduced)');
