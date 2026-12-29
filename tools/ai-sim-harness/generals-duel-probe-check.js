'use strict';
/* The generals-duel probe: each side has its own general from the first plan on, neither has anything of the other's, and a
 * general against himself is the ordinary battle, also where the battle has more options than he. */
const assert = require('node:assert/strict');
const { duel, one } = require('../../scripts/probes/braid-generals-duel.js');

const name = 'meeting:4:5:0:0';
const plan = (b, id) => {
  const { rt } = b,
    P = rt.plans[rt.idOf(id)];
  return [P.id, P.focus, P.reserve, ...P.effort].map(j => rt.ext[j] || j);
};
const own = arm => duel(name, [arm, arm], { split: false });
const first = Object.fromEntries(['off', 'g4a', 'g4b'].map(arm => [arm, own(arm)]));
assert.notDeepEqual(
  plan(first.g4a, 'us-hq'),
  plan(first.g4b, 'us-hq'),
  'the two plan differently to begin with'
);
for (const [us, ge] of [
  ['g4a', 'g4b'],
  ['g4b', 'g4a'],
  ['off', 'g4b'],
  ['g4b', 'off']
]) {
  const b = duel(name, [us, ge]),
    { rt } = b;
  assert.deepEqual(plan(b, 'us-hq'), plan(first[us], 'us-hq'));
  assert.deepEqual(plan(b, 'ge-hq'), plan(first[ge], 'ge-hq'));
  // Only the general with the option uses it, and everybody under him. The same goes for the picture of the reports.
  const seen = { us: new Set(), ge: new Set() },
    { trace } = rt;
  rt.trace = function (i) {
    seen[rt.i.side[i] ? 'ge' : 'us'].add(`${!!rt.flags.coordinatedAssault} ${!!rt.cfg.ownForceReports}`);
    return trace.apply(this, arguments);
  };
  while (b.time < 20) b.step();
  assert.deepEqual(
    [[...seen.us], [...seen.ge]],
    [us, ge].map(arm => [`${arm === 'g4b'} ${arm !== 'off'}`])
  );
  assert.deepEqual(
    ['us-hq', 'ge-hq'].map(id => !!rt.plans[rt.idOf(id)].wave),
    [us === 'g4b', ge === 'g4b']
  );
}
for (const arm of ['off', 'g4a', 'g4b']) {
  const pair = [duel(name, [arm, arm], { also: 'g4b' }), own(arm)];
  for (const b of pair) while (b.time < 60) b.step();
  const [a, b] = pair.map(q => q.bodyList().map(m => [m.id, m.x, m.z, m.hp, m.ammo]));
  assert.deepEqual(a, b, arm + ' against himself');
}
// objectiveSight: whose an objective is, seen later than the moment it fell, is news only to the general with that option.
{
  const b = duel(name, ['g4b', 'g4b+objectiveSight']),
    { rt } = b,
    { send } = rt,
    told = [0, 0];
  rt.send = function (from, to, kind) {
    if (kind === 'objective') told[rt.i.side[from]]++;
    return send.apply(this, arguments);
  };
  const tell = more => {
    for (const side of [0, 1])
      rt.signal(b.bodyList(side)[0].id, 'objective', { id: 'A', owner: 'us', ...more });
    return [...told];
  };
  assert.deepEqual(tell({ seen: true }), [0, 1]);
  assert.deepEqual(tell({}), [1, 2]);
}
assert.throws(() => one('meeting:5:5:0:0', ['g4b', 'g4a']), /held-out/);
console.log(
  'generals-duel probe: own first plans, own options, own news, a general against himself and the refusals passed'
);
