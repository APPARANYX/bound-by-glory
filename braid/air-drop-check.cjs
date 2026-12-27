'use strict';
// A3 deterministic world checks. Controlled seed 4 fixtures, no renderer needed.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const live = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '..', 'tools', 'defold', 'live.script'),
  'utf8'
);
const drop = live.match(/if drop_enabled\(\) then([\s\S]*?)\bend/);
assert.ok(
  drop && /opts\.airDrop = true/.test(drop[1]) && /opts\.respawn = true/.test(drop[1]),
  'the Defold drop preview must enable the reinforcement pool it spends'
);
const field = (opts = {}) =>
  createBattle({ seed: 4, squads: 1, perSquad: 4, respawn: true, airSupport: true, airDrop: true, ...opts });
const runTo = (b, t) => {
  while (b.time < t && !b.ended) b.step();
};
const hq = (b, side) => b.rt.idOf(side + '-hq');
const request = (b, side = 'us', extras = {}) =>
  b.rt.adapter.requestAirSupport(hq(b, side), {
    id: 'lift',
    epoch: b.rt.epoch,
    kind: 'drop',
    x: side === 'us' ? 120 : 380,
    z: 250,
    ...extras
  });
const terminal = (b, side = 'us') => b.rt.adapter.airSupportResult(hq(b, side), 'lift', b.rt.epoch);
const air = b => b.stats.airSupport;
const pools = b => b.reinforce.sides.map(s => s.pool);
// All times below are world seconds from the initial request. For the standard
// drop the first jumper is airborne for 33.3 seconds after the 4.8-second exit.
const contact = 38.1,
  lastPose = 38.6,
  joined = 38.7,
  clear = 41.9;
const off = field({ airSupport: false, airDrop: false });
runTo(off, clear);
for (const flags of [{ airSupport: false }, { airDrop: false }, { airDrop: 1 }, { airSupport: '1' }]) {
  const b = field({ ...flags, airDemo: true });
  runTo(b, clear);
  assert.equal(b.rt.adapter.requestAirSupport, undefined);
  assert.deepEqual(b.summary(), off.summary());
  assert.deepEqual(b.metrics(), off.metrics());
  assert.deepEqual(b.rt.rng, off.rt.rng);
}
assert.equal(field({ respawn: false }).rt.adapter.requestAirSupport, undefined);
assert.equal(request(field({ respawn: false, airBombing: true })), null);
assert.equal(request(field({ perSquad: 17 })), null);
const b = field(),
  n = b.rt.n;
for (const invalid of [{ epoch: 0 }, { x: -1 }, { z: b.size + 1 }, { kind: 'bomb' }, { kind: 'strafe' }])
  assert.equal(request(b, 'us', invalid), null);
for (const altitudeFt of [299, 1001, NaN, Infinity, '600', null]) {
  assert.equal(request(b, 'us', { altitudeFt }), null);
}
assert.deepEqual(air(b).budget, [1, 1]);
const receipt = request(b);
assert.ok(receipt.accepted);
assert.equal(receipt.end, joined);
assert.deepEqual(request(b, 'us', { altitudeFt: 600 }), receipt);
// Even altitudes rounding to the same tick are different requests.
assert.equal(request(b, 'us', { altitudeFt: 599 }), null);
assert.deepEqual(request(b), receipt);
assert.equal(request(b, 'us', { id: 'again' }), null);
assert.equal(request(b, 'us', { x: 130 }), null);
assert.ok(request(b, 'ge').accepted);
assert.deepEqual(pools(b), [4, 4]);
assert.deepEqual(air(b).budget, [0, 0]);
// The aircraft timing stays fixed. Only the suspended part of the flight
// lengthens with height. Exercise both bounds and a non-default high drop.
for (const [altitudeFt, seconds, touch, end] of [
  [300, 16.7, 21.5, 22.1],
  [800, 44.4, 49.2, 49.8],
  [1000, 55.6, 60.4, 61]
]) {
  const flight = field({ perSquad: 1 });
  const r = request(flight, 'us', { altitudeFt, x: 160 });
  assert.equal(r.end, end);
  assert.deepEqual(request(flight, 'us', { altitudeFt, x: 160 }), r);
  assert.equal(request(flight, 'us', { x: 160 }), null);
  runTo(flight, 4.8);
  assert.equal(air(flight).jumpers[0].age, 0);
  runTo(flight, 6.8);
  assert.equal(air(flight).jumpers[0].phase, 'descent');
  runTo(flight, +(touch - 0.1).toFixed(1));
  assert.equal(air(flight).jumpers[0].phase, 'descent');
  flight.step();
  const first = air(flight).jumpers[0];
  assert.equal(first.age, seconds);
  assert.equal(first.phase, 'touchdown');
  assert.equal(terminal(flight), null);
  runTo(flight, end);
  assert.equal(terminal(flight).status, 'completed');
  assert.equal(terminal(flight).time, end);
}
const phases = new Set();
// Aim both drops directly at the two farmhouses. Track each final approach.
assert.ok(b.terrain.buildingAt(120, 250) && b.terrain.buildingAt(380, 250));
let onApproach;
while (b.time < lastPose) {
  b.step();
  const state = air(b);
  if (b.time === 28) onApproach = state.jumpers;
  if (b.time === 38) assert.ok(state.jumpers.every(j => j.phase === 'descent' && j.h > 0));
  if (b.time === contact) {
    assert.equal(state.jumpers[0].age, 33.3);
    assert.ok(state.jumpers.every(j => j.phase === 'touchdown' && j.h === 0));
  }
  if (b.time === 12) {
    assert.equal(state.planes.length, 0);
    assert.equal(state.jumpers.length, 8);
    assert.ok(state.jumpers.every(j => j.phase === 'descent' && j.h > 0.5));
  }
  for (const p of state.jumpers) {
    if (p.age < 2) {
      const plane = state.planes.find(a => a.side === p.side);
      const dir = p.side ? -1 : 1;
      assert.equal(p.doorX, plane.x - 5 * dir);
      assert.equal(p.doorZ, plane.z + (p.side ? 1.15 : 0.62) * dir);
      // Once he moves aft of the cabin, the port tail must not hide his harness.
      if (p.age === 0.4) {
        assert.ok((p.z - plane.z) * dir > (p.side ? 6.4 : 5.2));
        assert.equal(p.phase, 'deploy');
        assert.equal(p.h, 1);
        assert.ok((p.doorX - p.x) * dir > 2 && (p.doorX - p.x) * dir < 6);
      }
    }
    if (p.age === 2) {
      assert.equal(p.phase, 'descent');
      assert.ok(Math.abs(p.h - 0.89) <= Number.EPSILON);
      assert.equal(p.doorX, undefined);
    }
    assert.ok(p.h >= 0 && p.h <= 1 && p.progress >= 0 && p.progress <= 1);
    if (p.phase === 'exit' && p.progress === 0) {
      const plane = state.planes.find(a => a.side === p.side);
      assert.equal(p.x, p.doorX);
      assert.equal(p.z, p.doorZ);
      assert.ok(Math.abs(Math.abs(plane.x - p.x) - 5) < 1e-6);
    }
    if (p.h <= 0.25) assert.ok(!b.terrain.buildingAt(p.x, p.z));
    phases.add(p.phase);
  }
  assert.equal(b.rt.n, n);
  assert.equal(b.order.length, 8);
  assert.equal(b.stats.shots, 0);
  assert.equal(state.impacts, 0);
  assert.equal(terminal(b), null);
  for (const o of b.objectives) assert.deepEqual(o.progress, { us: 0, ge: 0 });
}
assert.deepEqual([...phases], ['exit', 'deploy', 'descent', 'touchdown']);
const intended = air(b).jumpers;
assert.equal(intended.length, 8);
assert.ok(intended.every(j => j.phase === 'touchdown' && j.h === 0));
assert.ok(onApproach.some((p, i) => Math.hypot(p.x - intended[i].x, p.z - intended[i].z) > 0.5));
air(b).jumpers[0].x = -900;
assert.deepEqual(air(b).jumpers, intended);
b.step();
assert.equal(b.rt.n, n + 10);
assert.equal(air(b).jumpers.length, 0);
assert.ok(b.objectives[0].progress.us > 0 && b.objectives[2].progress.ge > 0);
for (const side of ['us', 'ge']) {
  const sq = side + '-r1',
    index = b.rt.idOf(sq);
  assert.equal(b.rt.i.parent[index], hq(b, side));
  assert.equal(b.rt.children[index].length, 4);
  assert.equal(terminal(b, side).status, 'completed');
  const sites = intended.filter(j => j.side === b.rt.i.side[index]);
  sites.forEach(({ x, z }, i) => {
    const man = b.bodies[sq + '-m' + i];
    assert.deepEqual([man.x, man.z], [x, z]);
    assert.equal(b.rt.i.parent[man.idx], index);
    assert.ok(b.terrain.free(x, z, 0.65));
    assert.ok(!b.terrain.buildingAt(x, z) && !b.terrain.featureAt(x, z));
    assert.ok(Math.abs(x - (side === 'us' ? 120 : 380)) >= 12.5 || Math.abs(z - 250) >= 8.5);
    for (const p of sites.slice(0, i)) assert.ok(Math.hypot(p.x - x, p.z - z) >= 3.8);
  });
}
runTo(b, joined + 5);
assert.deepEqual(request(b), receipt);
assert.deepEqual(pools(b), [4, 4]);
assert.equal(b.reinforce.log.filter(e => e.at === 'airborne').length, 2);
for (const side of ['us', 'ge']) assert.ok(b.rt.orders[b.rt.idOf(side + '-r1')].issuedAt >= receipt.end);
// Prefer dry, even ground. An ordinary infantryman could enter the holes and
// trenches or walk onto a bridge, but a descending jumper should steer clear.
for (const [x, z, scenario, expected] of [
  [140, 250, 'meeting', 'crater'],
  [200, 250, 'meeting', 'foxhole'],
  [250, 250, 'meeting', 'trench'],
  [250, 250, 'polders', 'deck'],
  [250, 250, 'crossing', 'ford'],
  [250, 50, 'landing', 'surf']
]) {
  const f = field({ perSquad: 1, scenario });
  const ground = (x, z) => f.terrain.featureAt(x, z)?.type || f.terrain.watercourse?.surface(x, z) || 'land';
  assert.equal(ground(x, z), expected);
  // Use the low pass on the beach before the ground patrol crosses the drop zone.
  const r = request(f, 'us', { x, z, altitudeFt: scenario === 'landing' ? 300 : 600 });
  assert.ok(r);
  runTo(f, r.end);
  assert.equal(terminal(f).status, 'completed');
  const m = f.bodies['us-r1-m0'];
  assert.ok(['land', 'sand'].includes(ground(m.x, m.z)));
  assert.ok(Math.hypot(m.x - x, m.z - z) <= 12.001);
}
// On the standard beach drop, the moving infantryman crosses the original
// approach. Successive corrections can carry the landing beyond the initial
// search radius. Check the whole path, the final spacing and the exact handoff.
{
  const f = field({ perSquad: 1, scenario: 'landing' });
  const patrol = f.fightingList(0)[0];
  request(f, 'us', { x: 250, z: 50 });
  runTo(f, 8.5);
  let previous = air(f).jumpers[0];
  while (f.time < lastPose) {
    f.step();
    const j = air(f).jumpers[0];
    assert.ok(Math.hypot(j.x - previous.x, j.z - previous.z) <= 0.2);
    previous = j;
  }
  f.step();
  const m = f.bodies['us-r1-m0'];
  assert.deepEqual([m.x, m.z], [previous.x, previous.z]);
  assert.ok(Math.hypot(m.x - patrol.x, m.z - patrol.z) >= 3.8);
  assert.ok(['land', 'sand'].includes(f.terrain.watercourse.surface(m.x, m.z)));
}
// A free center is insufficient if the jumper would be trapped behind walls.
{
  const pocket = field({ perSquad: 1 });
  const blocked = pocket.terrain.segmentBlocked;
  pocket.terrain.segmentBlocked = (x, z, ...rest) => (x === 160 && z === 250) || blocked(x, z, ...rest);
  request(pocket, 'us', { x: 160 });
  runTo(pocket, joined);
  const m = pocket.bodies['us-r1-m0'];
  assert.equal(Math.hypot(m.x - 160, m.z - 250), 1);
}
// A newly opened shell hole forces just one jumper to turn. His position on
// the correction tick must agree with the original descent, even on a reread.
{
  const normal = field(),
    changed = field();
  for (const f of [normal, changed]) {
    request(f, 'us', { x: 160 });
    runTo(f, 8.9);
  }
  changed.terrain.features.push({ type: 'crater', x: 157, z: 250, r: 1.7, depth: 0.7 });
  let previous;
  while (normal.time < lastPose) {
    normal.step();
    changed.step();
    const original = air(normal).jumpers,
      moved = air(changed).jumpers;
    assert.equal(moved.length, 4);
    if (!previous) assert.deepEqual(moved, original);
    else assert.ok(Math.hypot(moved[1].x - previous.x, moved[1].z - previous.z) < 0.6);
    assert.deepEqual(air(changed).jumpers, moved);
    for (const i of [0, 2, 3]) assert.deepEqual(moved[i], original[i]);
    previous = moved[1];
  }
  assert.ok(Math.hypot(previous.x - 157, previous.z - 250) > 3.2);
  changed.step();
  const m = changed.bodies['us-r1-m1'];
  assert.deepEqual([m.x, m.z], [previous.x, previous.z]);
  assert.deepEqual(pools(changed), [4, 8]);
  assert.equal(changed.reinforce.log.filter(e => e.at === 'airborne').length, 1);
}
// One player seat, never a second actor. Touchdown releases only empty fabric.
for (const opts of [
  {},
  { airDropPlayer: 1 },
  { airDropPlayer: '1' },
  { airDropPlayer: true, respawn: false }
])
  assert.equal(field(opts).rt.steerDrop, undefined);
{
  const f = field({ airDropPlayer: true }),
    base = field();
  for (const w of [f, base]) {
    request(w, 'us', { x: 160 });
    runTo(w, 4.7);
  }
  assert.equal(f.rt.steerDrop(0, 1), false);
  assert.equal(air(f).playerDrop, undefined);
  f.step();
  base.step();
  assert.equal(air(f).playerDrop.phase, 'exit');
  assert.equal(f.rt.steerDrop(NaN, 1), false);
  assert.equal(f.rt.steerDrop(0, 3), true);
  while (f.time < lastPose) {
    f.step();
    base.step();
    const s = air(f);
    assert.equal(f.rt.n, n);
    assert.equal(f.rt.player, -1);
    assert.equal(f.rt.playerInput({ fire: 3 }), false);
    assert.equal(f.stats.shots, 0);
    assert.equal(s.playerDrop.x, s.jumpers[0].x);
    assert.equal(s.playerDrop.z, s.jumpers[0].z);
    assert.deepEqual(s.jumpers.slice(1), air(base).jumpers.slice(1));
  }
  const j = air(f).playerDrop;
  assert.ok(j.z - air(base).jumpers[0].z > 29 && j.z < 281);
  f.step();
  const id = f.rt.ext[f.rt.player],
    m = f.bodies[id];
  assert.equal(id, 'us-r1-m0');
  assert.equal(air(f).landedPlayer, id);
  assert.deepEqual([m.x, m.z], [j.x, j.z]);
  assert.equal(f.rt.steerDrop(1, 0), false);
  assert.equal(air(f).playerDrop, undefined);
  assert.equal(air(f).silks.length, 4);
  assert.deepEqual(air(f).jumpers, []);
  f.rt.playerInput({ move: { x: m.x, z: m.z + 6, mode: 'walk' }, aim: 0, fire: 0, stance: 0 });
  runTo(f, 40.3);
  assert.ok(m.z > j.z);
  assert.equal(air(f).silks[0].z, j.z);
  assert.equal(air(f).silks[0].progress, 0.5);
  runTo(f, clear);
  assert.equal(air(f).silks, undefined);
  assert.equal(f.rt.ext[f.rt.player], id);
  assert.equal(f.rt.steerDrop(0, 0, true), true);
  assert.equal(f.rt.player, -1);
  assert.equal(air(f).landedPlayer, undefined);
  assert.equal(f.reinforce.log.filter(e => e.at === 'airborne').length, 1);
}
// Holding toward the farmhouse cannot force a rooftop spawn.
{
  const f = field({ airDropPlayer: true });
  request(f);
  runTo(f, 4.8);
  f.rt.steerDrop(1, 0);
  runTo(f, joined);
  const m = f.bodies[air(f).landedPlayer];
  assert.ok(m.x < 108 && f.terrain.free(m.x, m.z, 1.6) && !f.terrain.buildingAt(m.x, m.z));
}
// Existing and newly selected ground players keep control. A rejected,
// cancelled or relinquished seat cannot reappear as an automatic takeover.
for (const mode of ['occupied', 'switch', 'leave', 'lost', 'enemy', 'reset']) {
  const f = field({ airDropPlayer: true });
  const original = f.fightingList(0)[0].idx;
  if (mode === 'occupied') assert.ok(f.rt.possess(original));
  request(f, mode === 'enemy' ? 'ge' : 'us', { x: 160 });
  runTo(f, 6);
  if (mode === 'leave') assert.ok(f.rt.steerDrop(0, 0, true));
  if (mode === 'switch') assert.ok(f.rt.possess(original));
  if (mode === 'lost') f.terrain.free = () => false;
  if (mode === 'reset') f.rt.reset(4);
  runTo(f, joined);
  assert.equal(f.rt.player, mode === 'occupied' || mode === 'switch' ? original : -1);
  assert.equal(air(f).playerDrop, undefined);
  assert.equal(air(f).landedPlayer, undefined);
  if (mode === 'lost' || mode === 'reset') {
    assert.equal(air(f).silks, undefined);
    assert.deepEqual(pools(f), [8, 8]);
  }
}
// Configuring multiple options still buys one mission; changing kind is not a retry.
const shared = field({ airBombing: true });
request(shared);
assert.equal(request(shared, 'us', { kind: 'bomb' }), null);
assert.equal(request(shared, 'us', { kind: 'bomb', id: 'other' }), null);
assert.ok(request(shared, 'ge', { kind: 'bomb' }).accepted);
assert.equal(request(shared, 'ge'), null);
assert.deepEqual(pools(shared), [4, 8]);
// Block the whole approach, the final flare or a site during canopy collapse.
// No partial registration, audible landing or last-frame teleport.
for (const when of [0, 38, lastPose]) {
  const blocked = field();
  request(blocked);
  runTo(blocked, when);
  const finalSite = when ? intended.filter(p => p.side === 0).at(-1) : null;
  const free = blocked.terrain.free;
  blocked.terrain.free = (x, z, margin) => {
    if (finalSite ? x === finalSite.x && z === finalSite.z : Math.abs(x - 120) < 35 && Math.abs(z - 250) < 35)
      return false;
    return free(x, z, margin);
  };
  runTo(blocked, when === 38 ? contact : clear);
  assert.equal(terminal(blocked).status, 'aborted');
  assert.ok(!blocked.sounds.some(e => e.air === 'touchdown'));
  assert.equal(blocked.rt.n, n);
  assert.deepEqual(pools(blocked), [8, 8]);
  assert.deepEqual(air(blocked).budget, [0, 1]);
  assert.equal(request(blocked, 'us', { id: 'retry' }), null);
}
// Two transports cannot deposit two squads onto the same ground.
const clash = field();
request(clash, 'us', { x: 160 });
request(clash, 'ge', { x: 160 });
runTo(clash, joined);
assert.equal(clash.rt.n, n + 5);
assert.equal(air(clash).aborted, 1);
assert.equal(
  pools(clash).reduce((a, b) => a + b),
  12
);
const short = field({ duration: 7, airDemo: true });
runTo(short, 14);
assert.equal(air(short).aborted, 2);
assert.deepEqual(pools(short), [8, 8]);
assert.equal(short.rt.n, n);
const reset = field();
request(reset);
runTo(reset, 8);
reset.rt.reset(4);
assert.deepEqual(pools(reset), [8, 8]); // before any tick or read of the service
assert.equal(terminal(reset), null);
assert.deepEqual(air(reset).budget, [1, 1]);
assert.deepEqual(pools(reset), [8, 8]);
assert.ok(request(reset).accepted);
assert.deepEqual(pools(reset), [4, 8]);
// Neither the map boundary nor the income cap may mint extra men.
const edge = field({ perSquad: 8 });
request(edge, 'us', { x: 0, z: 0 });
runTo(edge, joined);
assert.equal(terminal(edge).status, 'completed');
const edgeMen = edge.fightingList(0).filter(m => m.squad === 'us-r1');
assert.equal(edgeMen.length, 8);
assert.ok(edgeMen.every(m => edge.terrain.free(m.x, m.z, 0.65)));
const income = field({ duration: 7 });
income.step();
income.reinforce.sides[0].pool = 16;
income.reinforce.nextIncome = 1;
income.objectives[0].owner = 'us';
request(income);
runTo(income, 2);
assert.deepEqual(pools(income), [12, 8]);
runTo(income, 7);
assert.deepEqual(pools(income), [16, 8]);
// The last paid squad can arrive even after the side loses its last ground man.
// A simultaneous regular respawn cannot consume its five reserved runtime slots.
const last = field();
last.step();
last.rt.cap = last.rt.n + 5;
last.reinforce.sides[0].pool = 3;
assert.equal(request(last), null);
last.reinforce.sides[0].pool = 4;
assert.ok(request(last).accepted);
assert.equal(request(last, 'ge'), null);
last.reinforce.sides[1].due = 1;
for (const man of last.fightingList(0)) {
  man.alive = false;
  last.rt.i.alive[man.idx] = 0;
}
runTo(last, 38.8);
assert.ok(!last.ended);
assert.equal(terminal(last).status, 'completed');
assert.equal(last.fightingList(0).length, 4);
assert.deepEqual(pools(last), [0, 8]);
assert.equal(last.rt.n, last.rt.cap);
// A reset clears the runtime clock only. A new mission must not consume the previous
// epoch's elapsed time and instantly arrive on its first new world tick.
for (const kind of ['drop', 'bomb']) {
  const late = field({ airBombing: true });
  runTo(late, 20);
  late.rt.reset(4);
  const fresh = request(late, 'us', { kind });
  assert.equal(fresh.launch, 22);
  assert.equal(fresh.end, kind === 'drop' ? 58.7 : 32);
  late.step();
  assert.equal(terminal(late), null);
  assert.equal(air(late).impacts, 0);
  assert.equal(air(late).planes.length, 0);
  assert.equal(late.rt.n, n);
  runTo(late, fresh.end);
  assert.equal(terminal(late).status, 'completed');
  assert.equal(air(late).impacts, kind === 'bomb' ? 3 : 0);
  assert.equal(late.rt.n, n + (kind === 'drop' ? 5 : 0));
}
console.log(
  'A3 passed: altitude timing, both sides, dry open ground, walk-out, in-flight corrections, steering, player handoff, wind cleanup, paid atomic arrival, normal orders, no early capture/fire, shared budget, occupied/blocked sites, capacity, abort, reset and strict off equivalence.'
);
