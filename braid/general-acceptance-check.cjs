'use strict';
/* G5k (specs/024-g5-acceptance): the tool that judges G5 as a whole. It may not change a battle by watching it, only the side that has
 * G5 may size its drops, and each pass mark has to fail when it should. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { judge, play, setup } = require('./general-acceptance.cjs');
const { createBattle } = require('./world.js');

// Watching changes nothing, and what steps a to i write down changes nothing either.
{
  const plain = createBattle(setup('village', 172, 'none'));
  const hash = crypto.createHash('sha256');
  let next = 0;
  while (plain.time < 60) {
    plain.step();
    if (plain.time < next) continue;
    next += 5;
    for (const id of plain.order) {
      const m = plain.bodies[id];
      hash.update([id, m.x, m.z, m.hp, m.alive, m.downed].join());
    }
  }
  const digest = hash.digest('hex').slice(0, 16);
  assert.equal(play('village', 172, 'none', 60).digest, digest);
  assert.equal(play('village', 172, 'records', 60).digest, digest);
}
// Who has it: the American side flies there within the minute, and only when the option is his.
{
  const [us, ge] = ['us', 'ge'].map(who => play('strongpoint', 172, who, 50));
  assert.deepEqual(
    us.flights.map(f => [f.side, f.squads, f.landed, f.status]),
    [['us', 2, 2, 'completed']]
  );
  assert.equal(us.untold, 0);
  assert.ok(us.came.us === ge.came.us + 16, 'sixteen men more');
  assert.deepEqual(ge.flights, []);
}
assert.throws(() => setup('meeting', 5, 'none'), /held out/);

// The marks, on battles made up for it.
const row = (seed, who, changes = {}) => ({
  map: 'meeting',
  seed,
  who,
  lead: { none: 0, both: 0, us: 200, ge: -100 }[who],
  held: { us: 600, ge: 600 },
  captures: { us: 5, ge: 5 },
  lost: { us: 50, ge: 50 },
  stall: 300,
  flipFlops: 1,
  flips: 0,
  untold: 0,
  ms: 5,
  errors: [],
  flights: who === 'none' ? [] : [{ status: 'completed', squads: 2, landed: 2, took: 30 }],
  ...changes
});
const all = change =>
  [1, 2, 3].flatMap(seed => ['none', 'both', 'us', 'ge'].map(who => row(seed, who, change?.(who, seed))));
const failed = rows =>
  Object.entries(judge(rows).marks)
    .filter(([, m]) => !m.pass)
    .map(([k]) => k);
assert.deepEqual(failed(all()), []);
assert.deepEqual(judge(all()).gain, {
  battles: 3,
  better: 6,
  worse: 0,
  same: 0,
  mean: 150,
  range: [150, 150]
});
const both = changes => who => (who === 'both' ? changes : {});
assert.deepEqual(failed(all(both({ captures: { us: 4, ge: 4 } }))), ['captures']);
assert.deepEqual(failed(all(both({ lost: { us: 60, ge: 60 } }))), ['lost']);
assert.deepEqual(failed(all(both({ stall: 400 }))), ['stall']);
assert.deepEqual(failed(all(both({ flipFlops: 2 }))), ['flipFlops'], 'three more in three battles');
assert.deepEqual(failed(all(both({ flips: 1 }))), ['flips']);
assert.deepEqual(failed(all(both({ untold: 1 }))), ['untold']);
assert.deepEqual(failed(all(both({ errors: ['x'] }))), ['errors']);
assert.deepEqual(failed(all(both({ flights: [{ status: 'completed', squads: 1, landed: 1 }] }))), [
  'flights'
]);
assert.deepEqual(failed(all(who => (who === 'us' ? { lead: -400 } : {}))), ['gain', 'noMapWorse']);
assert.deepEqual(
  failed(all((who, seed) => (who === 'us' && seed === 1 ? { lead: -900 } : {}))),
  ['gain'],
  'one bad battle in three: no gain shown, and no loss either'
);
console.log('The judge of G5 as a whole: passed.');
