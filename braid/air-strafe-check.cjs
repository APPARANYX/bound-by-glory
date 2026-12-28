'use strict';
// Single-seed world checks. The air service never edits a soldier's intent.
// The last fixtures hold bodies still so that the existing cover and wound owners
// resolve actual rounds on known lines, independently of the general.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const { TRACKS } = require('./braid');
const { create } = require('./air-support');
const { sampleBattle } = require('./air-art');
const manifest = require('./sprites/air/air.json');
const on = { airSupport: true, airStrafe: true };
const field = opts =>
  createBattle({ scenario: 'open-cover', seed: 4, squads: 1, perSquad: 4, destruction: true, ...opts });
const advance = (b, t) => {
  while (b.time < t && !b.ended) b.step();
};
const request = (b, side, extras = {}) =>
  b.rt.adapter.requestAirSupport(b.rt.idOf(side + '-hq'), {
    epoch: b.rt.epoch,
    kind: 'strafe',
    id: 'pass',
    x: side === 'us' ? 100 : 400,
    z: 250,
    ...extras
  });
const result = (b, side) => b.rt.adapter.airSupportResult(b.rt.idOf(side + '-hq'), 'pass', b.rt.epoch);

const control = field({});
advance(control, 13);
for (const flags of [
  { airStrafe: true },
  { ...on, airSupport: false },
  { ...on, airStrafe: 1 },
  { ...on, airStrafe: false }
]) {
  const off = field({ ...flags, airDemo: true });
  assert.equal(off.rt.adapter.requestAirSupport, undefined);
  assert.equal(off.stats.airSupport, undefined);
  advance(off, 13);
  assert.deepEqual(off.summary(), control.summary());
  assert.deepEqual(off.metrics(), control.metrics());
}

const mixed = field({ ...on, airBombing: true });
assert.equal(request(mixed, 'us', { x: -1 }), null);
assert.equal(request(mixed, 'us', { z: Infinity }), null);
assert.equal(request(mixed, 'us', { epoch: 0 }), null);
assert.equal(request(mixed, 'us', { kind: 'drop' }), null);
const receipt = request(mixed, 'us');
assert.equal(receipt.kind, 'strafe');
assert.deepEqual(request(mixed, 'us'), receipt);
assert.equal(request(mixed, 'us', { kind: 'bomb' }), null);
assert.equal(request(mixed, 'us', { kind: 'bomb', id: 'extra' }), null);
assert.equal(request(mixed, 'ge', { kind: 'bomb' }).kind, 'bomb');
assert.equal(request(mixed, 'ge'), null);
advance(mixed, 13);
assert.equal(mixed.stats.airSupport.impacts, 3);
assert.equal(mixed.stats.airSupport.strafeRounds, 15);
assert.equal(mixed.stats.explosions, 3);
// The shared mission clock must preserve the bomber's cues without giving them to the fighter.
const bombCues = mixed.sounds.filter(e => ['bomberPass', 'bombDrop', 'bombExplosion'].includes(e.air));
assert.ok(bombCues.every(e => e.side === 1));
assert.deepEqual(
  bombCues.map(e => e.air),
  ['bomberPass', 'bombDrop', 'bombDrop', 'bombDrop', 'bombExplosion', 'bombExplosion', 'bombExplosion']
);
assert.deepEqual(mixed.stats.airSupport.budget, [0, 0]);
assert.deepEqual(Object.keys(result(mixed, 'us')).sort(), ['epoch', 'id', 'status', 'time']);
assert.equal(result(mixed, 'us').status, 'completed');

// On a field with all three types enabled, the two sides can choose different missions.
// A retry cannot change kind, and only the transport may consume reinforcement manpower.
{
  const b = field({ ...on, scenario: 'meeting', respawn: true, airDrop: true, airBombing: true });
  assert.ok(request(b, 'us', { kind: 'drop', x: 160 }).accepted);
  assert.ok(request(b, 'ge', { x: 340 }).accepted);
  for (const side of ['us', 'ge']) {
    for (const kind of ['bomb', 'drop', 'strafe'])
      assert.equal(request(b, side, { kind, id: 'duplicate' }), null);
  }
  advance(b, 8);
  const pass = sampleBattle(manifest, b.stats.airSupport);
  assert.equal(pass.soldier.length, 4);
  assert.deepEqual(
    pass.flight.map(row => row.slice(6)),
    [manifest.aircraft['us-c47'].rect, manifest.aircraft['ge-fw190'].rect]
  );
  advance(b, 14);
  assert.equal(b.stats.airSupport.strafeRounds, 15);
  assert.equal(b.stats.airSupport.impacts, 0);
  assert.equal(b.reinforce.log.filter(r => r.at === 'airborne').length, 0);
  assert.equal(result(b, 'us'), null);
  assert.equal(b.stats.airSupport.jumpers.length, 4);
  advance(b, 38.6);
  assert.equal(result(b, 'us'), null);
  assert.equal(b.stats.airSupport.jumpers.length, 4);
  advance(b, 38.7);
  assert.equal(b.reinforce.log.filter(r => r.at === 'airborne').length, 1);
  assert.deepEqual(
    b.reinforce.sides.map(s => s.pool),
    [4, 8]
  );
  assert.deepEqual(b.stats.airSupport.budget, [0, 0]);
  assert.equal(result(b, 'us').status, 'completed');
  assert.equal(result(b, 'ge').status, 'completed');
}

// The explicit demo delivers the faction-specific planes and three bursts of five per side.
const demo = field({ ...on, airDemo: true });
const initialRoster = demo.order.slice();
assert.equal(request(demo, 'ge', { kind: 'bomb' }), null);
const events = [[], []];
while (demo.time < 13 && !demo.ended) {
  demo.step();
  const state = demo.stats.airSupport;
  for (const shot of demo.effects.filter(e => e.air)) {
    const plane = state.planes.find(p => p.side === shot.side);
    assert.equal(plane.kind, 'strafe');
    assert.ok(Math.abs(shot.x - plane.x) < 1e-6);
    assert.ok(Math.abs(shot.z - plane.z - 12 * plane.altitude) < 0.81);
    assert.ok(Math.abs(shot.tx - shot.x) <= 20);
    assert.equal(shot.kind, 'shot');
    assert.equal(demo.bodies[shot.from], undefined);
    assert.ok(!shot.player);
    events[shot.side].push(demo.time);
  }
  if (demo.time === 5) {
    const f = sampleBattle(manifest, state);
    assert.equal(f.flight.length, 2);
    assert.equal(f.shadow.length, 2);
    assert.deepEqual(f.flight[0].slice(6), manifest.aircraft['us-p47'].rect);
    assert.deepEqual(f.flight[1].slice(6), manifest.aircraft['ge-fw190'].rect);
    assert.equal(f.blast.length, 0);
  }
}
for (const times of events)
  assert.deepEqual(times, [4.6, 4.7, 4.8, 4.9, 5, 5.4, 5.5, 5.6, 5.7, 5.8, 6.2, 6.3, 6.4, 6.5, 6.6]);
assert.equal(demo.stats.airSupport.strafeRounds, 30);
assert.equal(demo.stats.airSupport.planes.length, 0);
assert.equal(demo.stats.weapons['air-mg'].shots, 30);
assert.equal(demo.stats.explosions, 0);
assert.deepEqual(demo.order, initialRoster);

const abort = field({ ...on, duration: 5 });
request(abort, 'us');
advance(abort, 13);
assert.equal(abort.stats.airSupport.strafeRounds, 5);
assert.equal(result(abort, 'us').status, 'aborted');
assert.deepEqual(abort.stats.airSupport.budget, [0, 1]);
assert.equal(abort.stats.airSupport.planes.length, 0);
const reset = field(on);
request(reset, 'ge');
advance(reset, 4);
reset.rt.reset(4);
assert.deepEqual(reset.stats.airSupport.budget, [1, 1]);
assert.equal(result(reset, 'ge'), null);
assert.equal(reset.stats.airSupport.planes.length, 0);

// Clock skips, duplicate steps and map boundaries.
let now = 0;
const fired = [];
const service = create({
  size: 500,
  epoch: () => 1,
  clock: () => now,
  ended: () => false,
  forceSide: s => s,
  bombing: false,
  strafe: (...args) => fired.push(args)
});
for (const side of [0, 1]) {
  const req = { id: 'edge', kind: 'strafe', x: side * 500, z: side * 500, epoch: 1 };
  assert.equal(service.request(side, { ...req, kind: 'bomb' }), null);
  assert.ok(service.request(side, req).accepted);
}
now = 20;
service.step();
service.step();
assert.equal(fired.length, 30);
assert.ok(
  fired.every(
    ([x, z, side, dir], i) =>
      x >= 0 && x <= 500 && z >= 0 && z <= 500 && side === i % 2 && dir === (side ? -1 : 1)
  )
);

function fixture(id, x, z) {
  const b = field({ ...on, trueFlight: true });
  const m = b.bodies[id];
  b.rt.intent = () => ({ stance: 'stand', drag: -1, treat: -1 });
  b.rt.f.x[m.idx] = m.x = x;
  b.rt.f.z[m.idx] = m.z = z;
  const ammo = m.ammo;
  const signal = b.rt.signal;
  let suppressed = 0;
  b.rt.signal = function (id, type, data) {
    if (id === m.idx && (type === 'suppressed' || type === 'hit')) {
      assert.equal(data.x, undefined, 'air fire cannot identify a ground shooter');
      assert.equal(data.z, undefined);
      if (type === 'suppressed') suppressed++;
    }
    return signal.call(this, id, type, data);
  };
  assert.ok(request(b, 'us').accepted);
  const shots = [];
  while (b.time < 7 && !b.ended) {
    b.step();
    for (const shot of b.effects.filter(e => e.air)) shots.push(shot);
    if (b.time === 4.6) {
      const base = m.idx * TRACKS;
      assert.ok(!b.rt.tr.sub.slice(base, base + TRACKS).includes(-2), 'no phantom heard contact');
    }
  }
  assert.equal(m.ammo, ammo);
  return { b, m, shots, suppressed };
}
// A shot crossing the soldier's x/z at height 5.7 is well over his head.
{
  const { b, m, suppressed } = fixture('ge-s0-m1', 61, 250);
  assert.equal(suppressed, 0);
  assert.equal(b.rt.bestTrack(m.idx), null);
}
for (const side of ['us', 'ge']) {
  const { b, m, shots } = fixture(side + '-s0-m1', 78, 249.2);
  assert.ok(shots[0].hit);
  assert.equal(shots[0].tx, 78);
  assert.ok(m.hp < 100);
  assert.ok(b.stats.weapons['air-mg'].hits > 0);
  if (!m.alive) assert.equal(side === 'us' ? b.stats.friendlyKills : b.stats.kills.us, 1);
}
// Near misses use the existing suppression signal without dealing damage.
{
  const { m, suppressed } = fixture('ge-s0-m1', 78, 252.1);
  assert.equal(m.hp, 100);
  assert.ok(suppressed > 0);
}
// Existing house wall at x=109 stops the last burst before the soldier inside.
{
  const { m, shots } = fixture('ge-s0-m1', 114, 250);
  assert.equal(m.hp, 100);
  assert.ok(shots.slice(-5).every(e => !e.hit && !e.ground && e.tx < 109));
  assert.ok(shots.some(e => e.ground));
}
// Both cases cross the tank silhouette from above. Only the lower ray meets its hull.
for (const x of [64, 76]) {
  const b = field({ ...on, armor: 1 });
  b.rt.intent = () => ({ stance: 'stand', drag: -1, treat: -1 });
  assert.ok(request(b, 'us').accepted);
  advance(b, 4.5);
  const tank = b.armor.tanks.at(-1);
  b.armor.place(tank, x, 249.2, 0);
  const before = tank.firedOnAt;
  assert.equal(b.terrain.los(60, 249.2, 80, 249.2, 6, 0), x === 64);
  b.step();
  const shot = b.effects.find(e => e.air);
  if (x === 64) {
    assert.equal(tank.firedOnAt, before);
    assert.equal(shot.tx, 80);
    assert.ok(shot.ground);
  } else {
    assert.ok(!shot.ground && shot.tx > 73 && shot.tx < 76);
  }
}
// The kit's 3 s animation clock delivers every round exactly once.
{
  const b = field({ ...on, airDemo: true, airBattery: true });
  const stations = [Array(8).fill(0), Array(6).fill(0)];
  const tracers = [0, 0, 0],
    marks = [[], []];
  while (b.time < 12 && !b.ended) {
    b.step();
    for (const shot of b.effects.filter(e => e.air)) {
      const { gun, side, cannon, tracer } = shot;
      const plane = b.stats.airSupport.planes.find(p => p.side === side);
      const pair = Math.floor(gun / 2);
      const px = (side ? [14, 44, 118] : [96, 109, 122, 135])[pair];
      const py = (side ? [91, 131, 149] : [146, 150, 154, 158])[pair];
      const dir = side ? -1 : 1;
      assert.ok(Math.abs(shot.z - plane.z - 6 + (dir * (gun % 2 ? 1 : -1) * px * 18) / 528) < 1e-6);
      assert.ok(Math.abs(shot.x - plane.x - (dir * (264 - py) * 18) / 528) < 1e-6);
      assert.equal(cannon, side === 1 && gun >= 2);
      stations[side][gun]++;
      if (tracer) tracers[side + Number(cannon)]++;
      marks[side].push(shot.tx);
    }
  }
  assert.deepEqual(stations, [Array(8).fill(40), [40, 40, 36, 36, 36, 36]]);
  assert.deepEqual(tracers, [64, 16, 48]);
  for (const xs of marks) assert.ok(Math.max(...xs) - Math.min(...xs) > 90);
  assert.equal(b.stats.airSupport.strafeRounds, 544);
  for (const [model, count] of Object.entries({ anM2: 320, mg131: 80, mg151: 144 }))
    assert.equal(b.stats.weapons['air-' + model].shots, count);
}
{
  const b = field({ ...on, airBattery: true, duration: 5 });
  assert.deepEqual(request(b, 'us'), request(b, 'us'));
  advance(b, 12);
  assert.equal(result(b, 'us').status, 'aborted');
  assert.ok(b.stats.airSupport.strafeRounds > 0 && b.stats.airSupport.strafeRounds < 320);
  b.rt.reset(4);
  assert.equal(b.stats.airSupport.strafeRounds, 0);
}
{
  let clock = 0;
  const rounds = [];
  const edge = create({
    size: 500,
    epoch: () => 1,
    clock: () => clock,
    ended: () => false,
    forceSide: s => s,
    battery: true,
    strafe: (x, z) => rounds.push([x, z])
  });
  for (const side of [0, 1]) {
    const r = { kind: 'strafe', epoch: 1, id: 'edge', x: side * 500, z: side * 500 };
    assert.ok(edge.request(side, r).accepted);
  }
  clock = 20;
  edge.step();
  edge.step();
  assert.equal(rounds.length, 544);
  assert.ok(rounds.flat().every(v => v >= 0 && v <= 500));
}
for (const wall of [true, false]) {
  const b = field({ ...on, airBattery: true });
  if (wall) {
    const los = b.terrain.los;
    b.terrain.los = function (...args) {
      if (args[4] === 6 && args[0] > 256 && args[2] < 256) return false;
      return los.apply(this, args);
    };
  }
  b.rt.intent = () => ({ stance: 'stand', drag: -1, treat: -1 });
  assert.ok(request(b, 'ge', { x: 250 }).accepted);
  // Outside the direct fire strip, close enough for a shell fragment.
  const m = b.bodies['us-s0-m1'];
  b.rt.f.x[m.idx] = m.x = 253.23;
  b.rt.f.z[m.idx] = m.z = 253.9;
  let direct = false;
  while (b.time < 7.3 && !b.ended) {
    b.step();
    direct ||= b.effects.some(e => e.air && e.hit && Math.abs(e.tz - m.z) < 0.31);
  }
  assert.ok(!direct);
  assert.equal(m.hp < 100, !wall, 'only an unobstructed shell fragments near the soldier');
}
console.log('A4.1 passed, 544 rounds across 14 stations, 128 tracers, cannon fragments and reset.');
console.log(
  'A4 passed: 2 fighters, 30 finite rounds, shared budget, wall stops, ground misses, both friendly and enemy wounds, abort/reset, strict off controls.'
);
