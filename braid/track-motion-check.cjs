'use strict';
// trackMotion (Ivan 2026-12-31, logic review item 10): a seen enemy's track carries the way he is moving.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function run(trackMotion) {
  const opts = battleOptions({ scenario: 'meeting', seed: 3, search: '' });
  delete opts.trackMotion;
  const b = createBattle({ ...opts, ...(trackMotion == null ? {} : { trackMotion }), duration: 200 });
  const tr = b.rt.tr;
  let seen = 0,
    moving = 0,
    contacts = 0,
    movingContacts = 0;
  const send = b.rt.send;
  b.rt.send = function (from, to, type, data) {
    if (type === 'contact' && data && data.sub >= 0) {
      contacts++;
      if (Math.hypot(data.vx || 0, data.vz || 0) > 0.2) movingContacts++;
    }
    return send.apply(this, arguments);
  };
  for (let t = 0; t < 1500; t++) {
    b.step();
    if (t % 50) continue;
    for (let j = 0; j < tr.sub.length; j++) {
      if (tr.sub[j] < 0 || tr.conf[j] <= 0 || tr.src[j] !== 0 || b.rt.t - tr.seen[j] > 0.5) continue;
      seen++;
      if (Math.hypot(tr.vx[j], tr.vz[j]) > 0.2) moving++;
    }
  }
  return { seen, moving, contacts, movingContacts, flag: b.rt.flags.trackMotion, summary: b.summary() };
}

const omitted = run(undefined),
  off = run(false);
assert.deepEqual(off.summary, omitted.summary, 'trackMotion false is the battle without it');
assert.equal(off.flag, false);
const on = run(true);
console.log('off', { ...off, summary: undefined }, 'on', { ...on, summary: undefined });
assert.ok(off.seen > 0 && on.seen > 0, 'enemies are seen');
assert.equal(off.moving, 0, 'off: every seen track stands still');
assert.equal(off.movingContacts, 0);
assert.ok(on.moving > 0, 'on: men seen moving are tracked moving');
assert.ok(on.movingContacts > 0, 'on: contact reports say which way he was going');

// The Lab and the game turn it on; ?trackMotion=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).trackMotion, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?trackMotion=0' }).trackMotion, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-track-motion' }).trackMotion, false);
console.log('track-motion-check ok');
