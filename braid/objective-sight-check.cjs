'use strict';
/* objectiveSight: whose an objective is can be seen at any time, not only by the men beside it at the moment it falls. With none
 * of his left there the general never heard, and held it to be his for the rest of the battle. With the option a man of his who
 * comes within 12 m of its circle, or who sees an enemy in it, says whose it is, until the general knows. His word takes up to
 * 16 s to his squad leader, and nobody says it again before that. What nobody sees nobody tells him. Omission or false
 * changes nothing. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');

const IN = [250, 262, 0], // in B's circle, beside the trench in its middle
  AWAY = [40, 40, 0],
  FAR = [250, 378, 0]; // out of sight and looking away, and near enough to be told by the other one
// Open ground, and nobody shoots. An American takes B. The Germans, two of them or more, stand far off, or where `first` says, and
// from 8 s on where `later` says. When does their general hear whose B is, and how often is he told?
function told(objectiveSight, later, { first = [], until = 30 } = {}) {
  const perSquad = Math.max(2, later.length),
    b = createBattle({ scenario: 'open-cover', seed: 7, squads: 1, perSquad, objectiveSight }),
    { rt } = b,
    ge = rt.idOf('ge-hq'),
    men = b.bodyList(),
    { signal } = rt,
    news = [0, 0];
  rt.signal = function (i, type) {
    if (type === 'objective') news[rt.i.side[i]]++;
    return signal.apply(this, arguments);
  };
  const run = (until, germans) => {
    while (b.time < until && !rt.objBelief[ge]?.B) {
      men.forEach((m, k) => {
        const [x, z, heading] = k ? (k < perSquad ? AWAY : germans[k - perSquad] || FAR) : IN;
        Object.assign(m, { hp: 100, ammo: 0, grenades: 0, heading, stance: 'stand' });
        m.x = rt.f.x[m.idx] = x;
        m.z = rt.f.z[m.idx] = z;
      });
      b.step();
    }
  };
  const owner = () => b.objectives.find(o => o.id === 'B').owner;
  run(3, first);
  assert.deepEqual([owner(), news], ['neutral', [0, 0]], 'nobody’s, and nobody says so');
  run(8, first);
  assert.equal(owner(), 'us');
  if (!first.length) assert.deepEqual([rt.objBelief[ge]?.B, news[1]], [undefined, 0], 'no German was near');
  run(until, later);
  return [rt.objBelief[ge]?.B?.owner, news[1], b.time < 18];
}
const from = (d, turned = 0) => [250, 250 + d, Math.PI + turned];

// 40 m from its middle, 6 m outside the circle: he need not even look that way. He says it once, and his general knows.
for (const place of [from(40), from(40, Math.PI)]) assert.deepEqual(told(true, [place]), ['us', 1, true]);
// From 80 m he sees the American who stands in it. With his back to him he sees nobody, and from 160 m neither.
assert.deepEqual(told(true, [from(80)]), ['us', 1, true]);
for (const place of [from(80, Math.PI), from(160), FAR])
  assert.deepEqual(told(true, [place]), [undefined, 0, false]);
// One who stood beside it when it fell has said so by then.
assert.deepEqual(told(true, [], { first: [from(40)] }), ['us', 1, true]);
// One who is 184 m from the middle of his squad: his word does not get through, and he tries again every 16 s. With another one
// beside it who is nearer to them, that one says it (the first time their middle is still where they all came from).
const first = Array(5).fill([250, 490, 0]),
  far = { first, until: 47 };
assert.deepEqual(told(true, [from(-40), ...first.slice(1)], far), [undefined, 3, false]);
assert.deepEqual(told(true, [from(-40), from(40), ...first.slice(2)], far), ['us', 2, false]);
// Without the option nobody says it, however near he is.
for (const value of [false, undefined])
  for (const place of [from(40), from(80)]) assert.deepEqual(told(value, [place]), [undefined, 0, false]);
// Once the general knows, nobody says it.
{
  const b = createBattle({ scenario: 'strongpoint', seed: 4, squads: 1, objectiveSight: true });
  let news = 0;
  const { signal } = b.rt;
  b.rt.signal = function (i, type, data) {
    if (data?.seen && b.rt.i.side[i] === 1) news++;
    return signal.apply(this, arguments);
  };
  while (b.time < 20) b.step();
  assert.equal(news, 0, 'his own three, and he knows it');
}
console.log(
  'Objective sight: beside it, an enemy seen in it, nobody there, one word at a time, two who could say it, a general who knows, and the option off passed'
);
