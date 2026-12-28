'use strict';
/* The generals-outcomes probe's idle metric: whole quiet battles and quiet runs cut short by the battle's
 * first/last sample must use elapsed time, not a whole SAMPLE per quiet sample. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { idleTracker, one } = require('../../scripts/probes/braid-generals-outcomes.js');

function run(samples) {
  const idle = idleTracker();
  for (const [t, assaults] of samples) idle.sample(t, assaults);
  return idle.finish();
}

const quiet = times => times.map(t => [t, false]);
const range = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);

assert.equal(run(quiet(range(0, 600, 5))), 600, 'a quiet 600 s battle has 600 s idle, not 605 s');
assert.equal(run(quiet([0, 0.1])), 0.1, 'a battle ending before the first SAMPLE keeps its real duration');
assert.equal(
  run([
    [0, false],
    [1, true]
  ]),
  1,
  'an opening quiet run ends at the first assault sample'
);
assert.equal(
  run([[95, true], ...quiet(range(100, 120, 5))]),
  25,
  'a trailing quiet run still runs from the last assault sample to the battle end'
);

const root = path.resolve(__dirname, '..', '..');
const short = one(root, 'off', 'meeting:4:5:0:0', 0.1);
assert.equal(short.end, 0.1);
assert.deepEqual(short.lastAssault, [0.1, 0.1]);
assert.equal(short.idle, 0.1, 'the probe must not report more idle time than the battle lasted');
const empty = one(root, 'g4b', 'meeting:4:0:0:0', 60);
assert.equal(empty.end, 0.1);
assert.deepEqual(empty.lastAssault, [null, null]);
assert.equal(empty.idle, 0.1, 'a battle with no assault orders is quiet for its actual duration');

console.log('generals-outcomes probe: idle uses elapsed quiet time and never exceeds the battle');
