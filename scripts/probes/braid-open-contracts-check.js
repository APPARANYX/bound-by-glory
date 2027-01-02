/* Headless regression checks for the open-contract audit. Run from repo root:
   node scripts/probes/braid-open-contracts-check.js */
'use strict';
const assert = require('node:assert/strict');
const B = require('../../braid/braid.js');
const Terrain = require('../../braid/terrain.js');

function check(name, fn) {
  fn();
  console.log('PASS', name);
}

check('mail flood respects per-step work and preserves deadline/sequence order', () => {
  const r = new B.Runtime({ config: { mailBudget: 7, thinkBudget: 5 } });
  const delivered = [];
  r.deliver = m => delivered.push(m.seq);
  for (let n = 1000; n > 0; n--) r.mailHeap.push({ at: 1, seq: n });
  for (let step = 0; step < 143; step++) {
    const before = delivered.length;
    r.step(1 + step / 10);
    assert.ok(delivered.length - before <= 7);
  }
  assert.deepEqual(
    delivered,
    Array.from({ length: 1000 }, (_, n) => n + 1)
  );
  assert.equal(r.stats.mailPops, 1000);
  assert.equal(r.stats.mailDeferredSteps, 142);
  assert.equal(r.mailHeap.a.length, 0);
});

check('stale thought entries consume budget, and valid work eventually runs', () => {
  const r = new B.Runtime({ config: { thinkBudget: 3 } });
  const i = r.spawn({ id: 'man', x: 10, z: 10 });
  r.thinkHeap = new B.Heap();
  r.f.thinkAt[i] = 2;
  for (let n = 0; n < 100; n++) r.thinkHeap.push({ at: 1, seq: n, id: i });
  r.thinkHeap.push({ at: 2, seq: 100, id: i });
  let calls = 0;
  r.think = () => calls++;
  for (let step = 0; step < 34; step++) {
    const before = r.stats.thinkPops;
    r.step(2 + step / 10);
    assert.ok(r.stats.thinkPops - before <= 3);
  }
  assert.equal(calls, 1);
  assert.equal(r.stats.thinkPops, 101);
});

check('invalid budgets fail early', () => {
  for (const value of [0, -1, Infinity, NaN, 1.5]) {
    assert.throws(() => new B.Runtime({ config: { mailBudget: value } }), RangeError);
    assert.throws(() => new B.Runtime({ config: { thinkBudget: value } }), RangeError);
  }
});

check('repaired local goal updates the matching cover claim, not the task', () => {
  const r = new B.Runtime();
  const i = r.spawn({ id: 'man', x: 10, z: 10 });
  r.tasks[i] = { x: 40, z: 40 };
  r.f.coverX[i] = 20;
  r.f.coverZ[i] = 20;
  r.f.coverSetAt[i] = 1;
  r.move(i, 20, 20, 'walk');
  assert.equal(r.reportGoal(i, 20, 20, { x: 23, z: 20 }), true);
  assert.equal(r.f.coverX[i], 23);
  assert.equal(r.f.coverZ[i], 20);
  assert.equal(r.tasks[i].x, 40);
  assert.equal(r.goalResults[i].status, 'accepted');
  r.move(i, 30, 30, 'walk');
  assert.equal(r.reportGoal(i, 20, 20, null), false);
  assert.equal(r.f.coverX[i], 23);
});

check('a rejected matching goal releases the cover claim', () => {
  const r = new B.Runtime();
  const i = r.spawn({ id: 'man', x: 10, z: 10 });
  r.f.coverX[i] = 20;
  r.f.coverZ[i] = 20;
  r.f.coverSetAt[i] = 1;
  r.move(i, 20, 20, 'walk');
  assert.equal(r.reportGoal(i, 20, 20, null), true);
  assert.equal(r.f.coverSetAt[i], 0);
  assert.equal(r.goalResults[i].status, 'rejected');
});

check('dense cover search has deterministic work limits', () => {
  const features = Array.from({ length: 900 }, (_, i) => ({
    type: 'cwall',
    x: 250 + (i % 30) * 0.1,
    z: 250 + Math.floor(i / 30) * 0.1,
    hw: 10,
    hd: 0.3,
    a: 0,
    h: 2
  }));
  const t = Terrain.create({ features });
  const body = { id: 'man', x: 225, z: 225, stance: 'stand' };
  const a = t.coverInfo(body, 290, 290, 100, 1, 0);
  const b = t.coverInfo(body, 290, 290, 100, 1, 0);
  assert.deepEqual(a, b);
  assert.ok(a.work.candidates <= 512);
  assert.ok(a.work.checks <= 64);
  assert.ok(a.work.features <= 256);
  assert.equal(a.work.truncated, true);
});

const T = require('../../braid/tactics.js');
const W = require('../../braid/world.js');

check('smoke results are request-scoped, delayed and cannot be downgraded', () => {
  const r = new B.Runtime();
  const p = r.spawn({ id: 'sq', kind: B.KIND.SQUAD });
  const q = r.spawn({ id: 'other', kind: B.KIND.SQUAD });
  const i = r.spawn({ id: 'man', parent: 'sq' });
  r.t = 101;
  r.smokePending[p] = 100;
  const landed = { request: 100, status: 'landed', readyAt: 105 };
  r.deliver({ from: i, to: p, kind: 'smoke-result', data: { ...landed, request: 99 } });
  assert.equal(r.smokeResults[p], undefined);
  r.send(i, p, 'smoke-result', landed, 'voice');
  assert.equal(r.smokeResults[p], undefined);
  r.step(102);
  assert.equal(r.smokeResults[p].status, 'landed');
  r.deliver({ from: i, to: p, kind: 'smoke-result', data: { request: 100, status: 'rejected' } });
  assert.equal(r.smokeResults[p].status, 'landed');
  r.reparent(i, q);
  r.smokePending[p] = 103;
  r.smokeResults[p] = null;
  r.deliver({ from: i, to: p, kind: 'smoke-result', data: { ...landed, request: 103 } });
  assert.equal(r.smokeResults[p], null);
});

check('advancing task publication waits for readiness or an explicit timeout', () => {
  const r = new B.Runtime();
  const p = r.spawn({ id: 'sq', kind: B.KIND.SQUAD, x: 20, z: 20 });
  const i = r.spawn({ id: 'man', parent: 'sq', x: 20, z: 20 });
  r.orders[p] = { x: 100, z: 100, r: 20, dx: 1, dz: 0 };
  const run = T.tables[B.KIND.SQUAD].find(x => x.id === 'advance').run;
  const latest = () =>
    r.mailHeap.a.filter(m => m.to === i && m.kind === 'directive').sort((a, b) => b.seq - a.seq)[0].data
      .roleCode;
  r.t = 101;
  r.smokePending[p] = 100;
  r.f.smokeWant[p] = 100;
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.support);
  r.deliver({ from: i, to: p, kind: 'smoke-result', data: { request: 100, status: 'landed', readyAt: 105 } });
  r.t = 104;
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.support);
  r.t = 105;
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.advance);
  assert.equal(r.smokePending[p], null);
  r.t = 201;
  r.smokePending[p] = 200;
  r.f.smokeWant[p] = 200;
  r.smokeResults[p] = null;
  r.deliver({
    from: i,
    to: p,
    kind: 'smoke-result',
    data: { request: 200, status: 'rejected', reason: 'not-available' }
  });
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.support);
  r.t = 220;
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.support);
  assert.equal(r.smokePending[p], null);
  assert.equal(r.smokeResults[p].status, 'timeout');
  assert.equal(r.smokeResults[p].reason, 'not-available');
  r.t = 221;
  run(T.context(r, p));
  assert.equal(latest(), T.TASK.advance);
});

function frozenBattle(perSquad = 1) {
  const b = W.createBattle({ seed: 7, scenario: 'duel', squads: 1, enemySquads: 1, perSquad });
  b.rt.tactics = null;
  b.terrain.features.splice(0);
  for (const [n, m] of b.order.map(id => b.bodies[id]).entries()) {
    m.x = n < perSquad ? 20 : 450;
    m.z = n < perSquad ? 20 + n * 5 : 450 + (n - perSquad) * 5;
    b.rt.i.move[m.idx] = b.rt.i.fire[m.idx] = 0;
  }
  b.step();
  return b;
}

check('world goal repair reports actual destination and rejects an impossible point', () => {
  const b = frozenBattle(),
    r = b.rt,
    a = b.bodies[b.order[0]];
  b.terrain.features.push({ type: 'cwall', x: 35, z: 20, hw: 2, hd: 2, a: 0, h: 2 });
  r.f.coverSetAt[a.idx] = b.time;
  r.f.coverX[a.idx] = 35;
  r.f.coverZ[a.idx] = 20;
  r.move(a.idx, 35, 20, 'walk');
  b.step();
  const accepted = r.goalResults[a.idx];
  assert.equal(accepted.status, 'accepted');
  assert.ok(b.terrain.free(accepted.x, accepted.z, 0.65));
  assert.equal(r.f.coverX[a.idx], accepted.x);
  assert.equal(r.f.coverZ[a.idx], accepted.z);
  for (let n = 0; n < 150 && B.dist(a.x, a.z, accepted.x, accepted.z) > 1.3; n++) b.step();
  assert.ok(B.dist(a.x, a.z, accepted.x, accepted.z) <= 1.3);
  b.terrain.features.push({ type: 'cwall', x: 100, z: 100, hw: 15, hd: 15, a: 0, h: 2 });
  r.f.coverSetAt[a.idx] = b.time;
  r.f.coverX[a.idx] = 100;
  r.f.coverZ[a.idx] = 100;
  r.move(a.idx, 100, 100, 'walk');
  b.step();
  assert.equal(r.goalResults[a.idx].status, 'rejected');
  assert.equal(r.f.coverSetAt[a.idx], 0);
});

check('duplicate world smoke requests execute once and report actual landing', () => {
  const b = frozenBattle(2),
    r = b.rt;
  const actors = b.order.slice(0, 2).map(id => b.bodies[id]);
  const p = r.i.parent[actors[0].idx],
    req = b.time;
  r.f.x[p] = 20;
  r.f.z[p] = 20;
  r.smokePending[p] = req;
  r.f.smokeWant[p] = req;
  for (const a of actors) {
    r.f.smokes[a.idx] = 1;
    r.f.smokeAt[a.idx] = 0;
    r.deliver({
      from: p,
      to: a.idx,
      kind: 'directive',
      data: {
        roleCode: T.TASK.support,
        smokeReq: req,
        smokeX: 40,
        smokeZ: 20,
        issuedAt: req
      }
    });
    T.post(T.context(r, a.idx));
    assert.equal(r.intent(a.idx).smokeRequest.request, req);
  }
  b.step();
  assert.equal(b.stats.smokes, 1);
  assert.equal(r.smokeResults[p], undefined);
  for (let n = 0; n < 45; n++) b.step();
  assert.equal(b.stats.smokes, 1);
  assert.equal(r.smokeResults[p].status, 'landed');
  assert.equal(r.smokeResults[p].request, req);
  assert.ok(Number.isFinite(r.smokeResults[p].readyAt));
  assert.equal(
    actors.reduce((sum, a) => sum + r.f.smokes[a.idx], 0),
    1
  );

  const a = actors[0],
    next = b.time;
  r.smokePending[p] = next;
  r.smokeResults[p] = null;
  r.f.smokes[a.idx] = 1;
  r.f.smokeAt[a.idx] = 0;
  r.deliver({
    from: p,
    to: a.idx,
    kind: 'directive',
    data: {
      roleCode: T.TASK.support,
      smokeReq: next,
      smokeX: 400,
      smokeZ: 400,
      issuedAt: next
    }
  });
  r.i.smoke[a.idx] = 1;
  r.smokeIntents[a.idx] = { request: next, parent: p };
  r.f.smokeX[a.idx] = 400;
  r.f.smokeZ[a.idx] = 400;
  b.step();
  for (let n = 0; n < 15; n++) b.step();
  assert.equal(b.stats.smokes, 1);
  assert.equal(r.f.smokes[a.idx], 1);
  assert.equal(r.smokeResults[p].status, 'rejected');
  assert.equal(r.smokeResults[p].reason, 'out-of-range');
});

check('unreachable path never teleports or crosses a solid barrier', () => {
  const b = frozenBattle(),
    r = b.rt,
    a = b.bodies[b.order[0]];
  b.terrain.features.push({ type: 'cwall', x: 250, z: 250, hw: 4, hd: 260, a: 0, h: 2 });
  a.x = 235;
  a.z = 250;
  r.move(a.idx, 265, 250, 'dash');
  for (let n = 0; n < 100; n++) {
    const x = a.x,
      z = a.z;
    b.step();
    assert.ok(a.x < 246);
    assert.ok(b.terrain.free(a.x, a.z, 0.65));
    assert.ok(B.dist(x, z, a.x, a.z) <= 0.47 * Math.max(1, a.dashMul || 1) + 1e-8);
  }
});

console.log('All open-contract regression checks passed');
