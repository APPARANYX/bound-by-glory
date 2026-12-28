'use strict';
// A3 deterministic world checks. Same meeting fixture throughout, no renderer needed.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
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
const off = field({ airSupport: false, airDrop: false });
runTo(off, 14);
for (const flags of [{ airSupport: false }, { airDrop: false }, { airDrop: 1 }, { airSupport: '1' }]) {
  const b = field({ ...flags, airDemo: true });
  runTo(b, 14);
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
const receipt = request(b);
assert.ok(receipt.accepted);
assert.equal(receipt.end, 12);
assert.deepEqual(request(b), receipt);
assert.equal(request(b, 'us', { id: 'again' }), null);
assert.equal(request(b, 'us', { x: 130 }), null);
assert.ok(request(b, 'ge').accepted);
assert.deepEqual(pools(b), [4, 4]);
assert.deepEqual(air(b).budget, [0, 0]);
const phases = new Set();
while (b.time < 11.9) {
  b.step();
  const state = air(b);
  for (const p of state.jumpers) {
    assert.ok(p.h >= 0 && p.h <= 1 && p.progress >= 0 && p.progress <= 1);
    if (p.phase === 'exit' && p.progress === 0) {
      const plane = state.planes.find(a => a.side === p.side);
      assert.equal(Math.abs(plane.z - p.z), 3);
      assert.ok(Math.abs(Math.abs(plane.x - p.x) - 5) < 1e-6);
    }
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
    for (const p of sites.slice(0, i)) assert.ok(Math.hypot(p.x - x, p.z - z) >= 3.8);
  });
}
runTo(b, 17);
assert.deepEqual(request(b), receipt);
assert.deepEqual(pools(b), [4, 4]);
assert.equal(b.reinforce.log.filter(e => e.at === 'airborne').length, 2);
for (const side of ['us', 'ge']) assert.ok(b.rt.orders[b.rt.idOf(side + '-r1')].issuedAt >= receipt.end);
// Configuring multiple options still buys one mission; changing kind is not a retry.
const shared = field({ airBombing: true });
request(shared);
assert.equal(request(shared, 'us', { kind: 'bomb' }), null);
assert.equal(request(shared, 'us', { kind: 'bomb', id: 'other' }), null);
assert.ok(request(shared, 'ge', { kind: 'bomb' }).accepted);
assert.equal(request(shared, 'ge'), null);
assert.deepEqual(pools(shared), [4, 8]);
// Block the entire approach or just one site after release. No partial registration.
for (const when of [0, 11.9]) {
  const blocked = field();
  request(blocked);
  runTo(blocked, when);
  const finalSite = air(blocked).jumpers.at(-1);
  const free = blocked.terrain.free;
  blocked.terrain.free = (x, z, margin) => {
    if (finalSite ? x === finalSite.x && z === finalSite.z : Math.abs(x - 120) < 35 && Math.abs(z - 250) < 35)
      return false;
    return free(x, z, margin);
  };
  runTo(blocked, 14);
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
runTo(clash, 12);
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
runTo(edge, 12);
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
runTo(last, 12.1);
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
  assert.equal(fresh.end, 32);
  late.step();
  assert.equal(terminal(late), null);
  assert.equal(air(late).impacts, 0);
  assert.equal(air(late).planes.length, 0);
  assert.equal(late.rt.n, n);
  runTo(late, 32);
  assert.equal(terminal(late).status, 'completed');
  assert.equal(air(late).impacts, kind === 'bomb' ? 3 : 0);
  assert.equal(late.rt.n, n + (kind === 'drop' ? 5 : 0));
}
console.log(
  'A3 passed: both sides, paid atomic arrival, normal orders, no early capture/fire, shared budget, occupied/blocked sites, capacity, abort, reset and strict off equivalence.'
);
