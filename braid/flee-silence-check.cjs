'use strict';
// fleeSilence (Ivan 2026-12-31, logic review item 7): a man who has broken or panics calls nothing up to his squad.
// A whole battle; every message a man sends is caught with the action he is in at the time.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function run(fleeSilence) {
  const b = createBattle({
    ...battleOptions({ scenario: 'meeting', seed: 3, search: '' }),
    fleeSilence,
    duration: 420
  });
  const rt = b.rt,
    sent = { fleeing: 0, other: 0 };
  const send = rt.send;
  rt.send = function (from, to, type) {
    if (type === 'contact' && rt.i.kind[from] === 0) {
      const a = rt.actionName[from];
      if (a === 'break' || a === 'panic') sent.fleeing++;
      else sent.other++;
    }
    return send.apply(this, arguments);
  };
  let fled = 0;
  for (let t = 0; t < 420 * 10 && !b.done; t++) {
    b.step();
    for (const m of Object.values(b.bodies))
      if (m.alive && !m.downed && (rt.actionName[m.idx] === 'break' || rt.actionName[m.idx] === 'panic'))
        fled++;
  }
  return { sent, fled, flag: !!rt.flags.fleeSilence, summary: b.summary() };
}

const off = run(false),
  on = run(true);
console.log('off', off.sent, 'fleeing ticks', off.fled, '| on', on.sent, 'fleeing ticks', on.fled);
assert.equal(off.flag, false);
assert.equal(on.flag, true);
assert.ok(off.fled > 0 && on.fled > 0, 'men break or panic in this battle');
assert.ok(off.sent.fleeing > 0, 'off: fleeing men still send contact reports');
assert.equal(on.sent.fleeing, 0, 'on: a man who has broken or panics reports nothing');
assert.ok(on.sent.other > 0, 'on: everyone else still reports');

// Off is the battle without it (the world's default).
assert.equal(
  createBattle({ scenario: 'meeting', seed: 3 }).rt.flags.fleeSilence,
  undefined,
  'off by default'
);
const bare = battleOptions({ scenario: 'meeting', seed: 3, search: '' });
delete bare.fleeSilence;
const omitted = createBattle({ ...bare, duration: 120 }),
  offShort = createBattle({ ...bare, fleeSilence: false, duration: 120 });
for (let t = 0; t < 1200; t++) {
  omitted.step();
  offShort.step();
}
assert.deepEqual(offShort.summary(), omitted.summary());

// The Lab and the game turn it on; ?fleeSilence=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).fleeSilence, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?fleeSilence=0' }).fleeSilence, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-flee-silence' }).fleeSilence, false);
console.log('flee-silence-check ok');
