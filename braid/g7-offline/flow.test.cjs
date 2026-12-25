'use strict';
const assert = require('node:assert/strict');
const { replay } = require('./flow.cjs');
const ctx = { side: 0, battle: 'A', now: 35 };
const report = { side: 0, battle: 'A', at: 35, received: 35, enabled: true,
  size: 2, pool: 3, through: 5, held: ['hill'], events: [
    { seq: 1, kind: 'post', id: 'P', area: 'east', at: 1 },
    { seq: 2, kind: 'pending', id: 'R', at: 5 },
    { seq: 3, kind: 'income', id: 't20', held: ['hill'], at: 20 },
    { seq: 4, kind: 'lost', id: 'P', at: 35 },
    { seq: 5, kind: 'arrival', id: 'R', squad: 'S', epoch: 'E', area: 'HQ', post: null, at: 35 }
  ] };
const run = (r = report) => replay(ctx, r);
const result = run();
assert.equal(result.free, 3);
assert.equal(result.arrivals[0].area, 'HQ');
assert.deepEqual(result.protectedIds, ['hill']);
assert.deepEqual(run(), result);
const pending = { ...report, through: 3, events: report.events.slice(0, 3), pool: 5 };
assert.equal(run(pending).free, 3);
assert.equal(run(pending).arrivals.length, 0);
const replace = (i, patch, r = report) => ({ ...r,
  events: r.events.map((e, j) => i === j ? { ...e, ...patch } : e) });
assert.equal(run(replace(4, { kind: 'cancel' }, { ...report, pool: 5 })).free, 5);
const capped = replace(2, { held: ['a','b','c','d','e'] }, { ...pending, pool: 8 });
assert.equal(run(capped).wasted, 1);
assert.deepEqual(run(capped).protectedIds, []);
const delivery = replace(4, { post: 'P', area: 'east' }, replace(3, { kind: 'failed' }));
assert.equal(run(delivery).posts.P.coolUntil, 95);
assert.equal(run(delivery).failures.length, 1);
for (const bad of [replace(4, { post: 'P', area: 'east' }), replace(2, { held: ['x','x'] }),
  replace(4, { seq: 4 }), replace(4, { id: 'other' }), replace(1, { at: 6 }),
  { ...report, side: 1 }, { ...report, pool: 4 }, { ...report, through: 6 }]) {
  assert.equal(run(bad), null);
}
assert.equal(run({ ...report, enabled: false }).arrivals.length, 0);
console.log('RF replay OK: pending, cap, cancel, lost post, delivery, repeat, disabled, 8 vetoes');
