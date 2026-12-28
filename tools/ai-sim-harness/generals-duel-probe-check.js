'use strict';
/* The generals-duel probe: each side has its own general from the first plan on, neither has anything of the other's, and a
 * general against himself is the ordinary battle. */
const assert = require('node:assert/strict');
const { duel, one } = require('../../scripts/probes/braid-generals-duel.js');

const name = 'meeting:4:5:0:0';
const plan = (b, id) => {
  const { rt } = b,
    P = rt.plans[rt.idOf(id)];
  return [P.id, P.focus, P.reserve, ...P.effort].map(j => rt.ext[j] || j);
};
const own = arm => duel(name, [arm, arm], { split: false });
const g4a = own('g4a'),
  g4b = own('g4b');
assert.notDeepEqual(plan(g4a, 'us-hq'), plan(g4b, 'us-hq'), 'the two plan differently to begin with');
for (const [us, ge] of [
  ['g4a', 'g4b'],
  ['g4b', 'g4a']
]) {
  const b = duel(name, [us, ge]),
    { rt } = b;
  assert.deepEqual(plan(b, 'us-hq'), plan(us === 'g4a' ? g4a : g4b, 'us-hq'));
  assert.deepEqual(plan(b, 'ge-hq'), plan(ge === 'g4a' ? g4a : g4b, 'ge-hq'));
  // Only the general with the option uses it, and everybody under him.
  const seen = { us: new Set(), ge: new Set() },
    { trace } = rt;
  rt.trace = function (i) {
    seen[rt.i.side[i] ? 'ge' : 'us'].add(!!rt.flags.coordinatedAssault);
    return trace.apply(this, arguments);
  };
  while (b.time < 20) b.step();
  assert.deepEqual([[...seen.us], [...seen.ge]], [[us === 'g4b'], [ge === 'g4b']]);
  assert.deepEqual(
    ['us-hq', 'ge-hq'].map(id => !!rt.plans[rt.idOf(id)].wave),
    [us === 'g4b', ge === 'g4b']
  );
}
for (const arm of ['g4a', 'g4b']) {
  const pair = [duel(name, [arm, arm]), own(arm)];
  for (const b of pair) while (b.time < 60) b.step();
  const [a, b] = pair.map(q => q.bodyList().map(m => [m.id, m.x, m.z, m.hp, m.ammo]));
  assert.deepEqual(a, b, arm + ' against himself');
}
assert.throws(() => one('meeting:5:5:0:0', ['g4b', 'g4a']), /held-out/);
assert.throws(() => one(name, ['off', 'g4a']), /accepted stack/);
console.log(
  'generals-duel probe: own first plans, own options, a general against himself and the refusals passed'
);
