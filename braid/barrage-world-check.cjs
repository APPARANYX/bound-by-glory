'use strict';
// Force policy is tested separately. These requests exercise the full physical
// tick, with no scripted damage or substituted cover calculations.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true,
  footEta: true,
  shiftTies: true,
  etaSources: true,
  reportedPower: true,
  singleAssault: true,
  courseChoice: true,
  reactionConfidence: true,
  jointRendezvous: true,
  holderRelease: true,
  mutualSupport: true,
  selectiveCommitment: true,
  assemblyIntel: true,
  boundedProbe: true,
  openingCommitment: true,
  measuredProximity: true
};
function field(options = {}) {
  return createBattle({
    seed: 4,
    squads: 1,
    perSquad: 4,
    destruction: true,
    ...flags,
    recoveryBarrage: true,
    ...options
  });
}
function runTo(b, time) {
  while (b.time < time) assert.ok(b.step());
}
function move(b, man, x, z) {
  man.x = b.rt.f.x[man.idx] = x;
  man.z = b.rt.f.z[man.idx] = z;
  man.previous = null;
}
function request(b, tag, x, z) {
  return b.rt.adapter.requestBarrage(b.rt.idOf(tag + '-hq'), x, z);
}
const bursts = b =>
  b.sounds.filter(s => s.kind === 'explosion').map(({ t, side, x, z }) => ({ t, side, x, z }));
for (const options of [
  { recoveryBarrage: false },
  { recoveryBarrage: undefined },
  { measuredProximity: false },
  { boundedProbe: false }
]) {
  const b = field(options);
  assert.ok(!b.rt.flags.recoveryBarrage);
  assert.equal(b.rt.adapter.requestBarrage, undefined);
  assert.ok(!Object.hasOwn(b.stats, 'barrages') && !Object.hasOwn(b.summary(), 'barrages'));
}
const empty = field();
const call = empty.rt.adapter.requestBarrage;
assert.equal(call(empty.rt.idOf('us-s0'), 40, 200), null);
for (const bad of [NaN, Infinity, '40', null, -1, empty.size + 1]) {
  assert.equal(request(empty, 'us', bad, 200), null);
  assert.equal(request(empty, 'us', 40, bad), null);
}
assert.deepEqual(empty.stats.barrages, []);
assert.equal(request(empty, 'us', 40, 200), 9.5);
assert.equal(request(empty, 'us', 100, 200), null);
runTo(empty, 4.9);
assert.equal(empty.stats.explosions, 0);
runTo(empty, 10);
const shots = bursts(empty);
assert.deepEqual(
  shots.map(e => e.t),
  [5, 6.5, 8, 9.5]
);
for (const e of shots) assert.ok(Math.hypot(e.x - 40, e.z - 200) <= 9);
assert.equal(new Set(shots.map(e => e.x)).size, 4);
assert.equal(request(empty, 'us', 40, 200), null);
assert.deepEqual(empty.summary().barrages, [
  {
    side: 0,
    at: 0,
    end: 9.5,
    x: 40,
    z: 200,
    impacts: 4,
    offMap: 0,
    hits: 0,
    kills: 0,
    friendlyHits: 0,
    friendlyKills: 0
  }
]);
assert.equal(empty.marks.filter(m => m.kind === 'scorch').length, 4);
assert.ok(empty.effects.some(e => e.kind === 'explosion'));
assert.equal(empty.stats.grenadesThrown, 0);
{
  const mirror = field();
  Object.assign(mirror.stats, structuredClone(empty.stats));
  assert.deepEqual(mirror.stats.barrages, empty.stats.barrages);
  mirror.rt.reset(4);
  assert.deepEqual(mirror.stats.barrages, []);
}
{
  const b = field();
  assert.equal(request(b, 'ge', 400, 200), 9.5);
  assert.equal(request(b, 'us', 40, 200), 9.5);
  runTo(b, 10);
  assert.deepEqual(
    bursts(b).filter(s => !s.side),
    shots
  );
  assert.equal(bursts(b).filter(s => s.side).length, 4);
  assert.equal(request(b, 'ge', 40, 200), null);
}
{
  const b = field();
  assert.equal(request(b, 'us', 40, 200), 9.5);
  runTo(b, 4.9);
  // A friendly and an enemy step into the same burst after the request.
  // Both die, only the hostile casualty is credited, and the rest land.
  const [, friend, wounded, edge] = b.bodyList(0, true);
  const enemy = b.bodyList(1, true)[1];
  move(b, friend, shots[0].x, shots[0].z);
  move(b, enemy, shots[0].x, shots[0].z);
  wounded.downed = true;
  move(b, wounded, shots[0].x + 7, shots[0].z);
  move(b, edge, shots[0].x + 16.25, shots[0].z);
  const hp = wounded.hp;
  b.step();
  assert.equal(friend.alive, false);
  assert.equal(enemy.alive, false);
  assert.ok(wounded.hp < hp);
  assert.equal(b.rt.i.underFire[edge.idx], 1);
  assert.equal(b.stats.barrages[0].friendlyHits, 2);
  assert.equal(b.stats.barrages[0].friendlyKills, 1);
  assert.equal(b.stats.friendlyKills, 1);
  assert.equal(b.stats.barrages[0].kills, 1);
  assert.equal(b.stats.kills.us, 1);
  assert.equal(b.stats.kills.ge, 0);
  runTo(b, 10);
  assert.deepEqual(bursts(b), shots);
  assert.equal(request(b, 'us', 40, 200), null);
}
{
  const b = field({ scenario: 'bocage', armor: 1, respawn: true });
  const nest = b.nests.guns.find(g => g.side === 0);
  request(b, 'us', nest.x - (shots[0].x - 40), nest.z - (shots[0].z - 200));
  runTo(b, 5);
  assert.equal(nest.wreck, true);
}
{
  // The world uses the actual positions at impact. The casualty and the
  // soldier suppressed at the edge of the burst follow the usual rules.
  const b = field(),
    [, target, edge] = b.bodyList(1, true);
  assert.equal(request(b, 'us', 40, 200), 9.5);
  runTo(b, 4.9);
  move(b, target, shots[0].x, shots[0].z);
  move(b, edge, shots[0].x + 16.25, shots[0].z);
  const hp = edge.hp;
  b.step();
  assert.equal(target.alive, false);
  assert.equal(edge.hp, hp);
  assert.equal(b.rt.i.underFire[edge.idx], 1);
  assert.equal(b.rt.f.lastShotAt[edge.idx], 5);
  assert.equal(b.stats.kills.us, 1);
  assert.equal(b.stats.barrages[0].kills, 1);
  assert.equal(b.stats.grenadeKills, 0);
}
{
  // Use the observed first shell offset to place the blast on a wall's near
  // face. Read protection before breach and verify a real hole afterwards.
  const b = field();
  const wall = b.terrain.features.find(f => f.type === 'cwall' && f.hw > 6 && !(f.a % Math.PI));
  const { x, z } = wall;
  request(b, 'us', x - (shots[0].x - 40), z - wall.hd - (shots[0].z - 200));
  runTo(b, 4.9);
  const [behind, open] = b.bodyList(1, true);
  behind.maxHp = behind.hp = open.maxHp = open.hp = 1000;
  move(b, behind, x, z + 2.2);
  move(b, open, x, z - 3.3);
  const blocked = () => b.terrain.segmentBlocked(x, z - 4, x, z + 4, 0.3);
  assert.ok(blocked());
  b.step();
  assert.ok(behind.hp > open.hp && behind.hp < 1000);
  assert.equal(b.stats.barrages[0].hits, 2);
  assert.equal(b.stats.grenadeHits, 0);
  assert.ok(!blocked());
}
{
  const b = field();
  assert.equal(request(b, 'us', 40, 200), 9.5);
  b.rt.reset(4);
  assert.deepEqual(b.stats.barrages, []);
  runTo(b, 10);
  assert.equal(b.stats.explosions, 0);
  assert.equal(request(b, 'us', 40, 200), 19.5);
  runTo(b, 20);
  assert.deepEqual(
    bursts(b).map(e => ({ ...e, t: e.t - 10 })),
    shots
  );
}
console.log(
  'Recovery barrage world passed flags, bounds, delay, replay, misses, both sides, friendly fire, casualties, cover, breach and reset.'
);
