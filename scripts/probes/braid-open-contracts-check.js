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
  assert.deepEqual(delivered, Array.from({ length: 1000 }, (_, n) => n + 1));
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
  r.f.coverX[i] = 20; r.f.coverZ[i] = 20; r.f.coverSetAt[i] = 1;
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
  r.f.coverX[i] = 20; r.f.coverZ[i] = 20; r.f.coverSetAt[i] = 1;
  r.move(i, 20, 20, 'walk');
  assert.equal(r.reportGoal(i, 20, 20, null), true);
  assert.equal(r.f.coverSetAt[i], 0);
  assert.equal(r.goalResults[i].status, 'rejected');
});

check('dense cover search has deterministic work limits', () => {
  const features = Array.from({ length: 900 }, (_, i) => ({
    type: 'cwall', x: 250 + (i % 30) * 0.1, z: 250 + Math.floor(i / 30) * 0.1,
    hw: 10, hd: 0.3, a: 0, h: 2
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

console.log('All open-contract regression checks passed');
