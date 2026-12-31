'use strict';
// newCallouts (Ivan 2026-12-31): the men voice what the logic review's rules make happen. Presentation only.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

const NEW = [
  'outOfAmmo',
  'ammoLow',
  'ammoShare',
  'ammoReceived',
  'ammoScavenge',
  'shaken',
  'leaderDown',
  'pinned'
];
function run(newCallouts) {
  const opts = battleOptions({ scenario: 'meeting', seed: 3, search: '' });
  delete opts.newCallouts;
  const b = createBattle({ ...opts, ...(newCallouts == null ? {} : { newCallouts }), duration: 300 });
  const heard = {},
    seen = new Set();
  for (let t = 0; t < 3000; t++) {
    b.step();
    for (const e of b.sounds)
      if (e.kind === 'callout' && !seen.has(e.seq)) {
        seen.add(e.seq);
        heard[e.event] = (heard[e.event] || 0) + 1;
      }
  }
  return { heard, flag: b.rt.flags.newCallouts, summary: b.summary() };
}

const omitted = run(undefined),
  off = run(false),
  on = run(true);
console.log('off', off.heard, 'on', on.heard);
assert.equal(off.flag, false);
assert.deepEqual(off.summary, omitted.summary, 'newCallouts false is the battle without it');
assert.deepEqual(on.summary, off.summary, 'presentation only: the battle is the same');
for (const k of NEW) if (k !== 'pinned' && k !== 'leaderDown') assert.ok(!off.heard[k], 'off: no ' + k);
assert.ok(
  NEW.some(k => on.heard[k] > 0),
  'on: the new lines are said'
);
assert.equal(on.heard.medic, off.heard.medic, 'the lines there were are unchanged');
assert.ok(on.heard.shaken > 0, 'on: a man cries out when a comrade falls by him');

assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).newCallouts, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?newCallouts=0' }).newCallouts, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-new-callouts' }).newCallouts, false);
console.log('new-callouts-check ok');
