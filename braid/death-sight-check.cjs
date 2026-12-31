'use strict';
// deathSight (Ivan 2026-12-31, logic review item 11): an enemy knows a man fell only if he saw it happen.
// An MG 42 puts a US rifleman out; German men are placed around him, facing toward or away.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function fall(deathSight) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(deathSight == null ? {} : { deathSight })
  });
  const put = (m, x, z, heading) => {
    b.rt.f.x[m.idx] = m.x = x;
    b.rt.f.z[m.idx] = m.z = z;
    if (heading != null) m.heading = heading;
  };
  for (const m of Object.values(b.bodies)) put(m, m.side ? 400 : 30, m.side ? 450 : 30, 0);
  const victim = b.bodies['us-s0-m3'],
    gun = b.bodies['ge-s0-m1'];
  put(victim, 100, 200, Math.PI / 2);
  put(gun, 160, 200, -Math.PI / 2);
  victim.hp = 1;
  const men = {
    facing: b.bodies['ge-s0-m2'], // 50 m, facing him
    turned: b.bodies['ge-s1-m1'], // 40 m, back turned
    close: b.bodies['ge-s1-m2'] // 8 m, back turned: close enough to know
  };
  put(men.facing, 100, 250, Math.PI);
  put(men.turned, 100, 240, 0);
  put(men.close, 92, 200, -Math.PI / 2);
  b.rt.intent = i =>
    i === gun.idx
      ? { fire: 1, target: victim.id, aim: -Math.PI / 2, stance: 'prone', drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  const told = new Set();
  const signal = b.rt.signal;
  b.rt.signal = function (id, type, data) {
    if (type === 'down' && data && data.sub === victim.idx)
      told.add(typeof id === 'number' ? id : this.idOf(id));
    return signal.apply(this, arguments);
  };
  for (let t = 0; t < 600 && victim.alive && !victim.downed; t++) b.step();
  assert.ok(!victim.alive || victim.downed, 'the gun put him out');
  const knows = { gun: told.has(gun.idx) };
  for (const k in men) knows[k] = told.has(men[k].idx);
  return { knows, flag: b.rt.flags.deathSight, summary: b.summary() };
}

const omitted = fall(undefined),
  off = fall(false);
assert.deepEqual(off.summary, omitted.summary, 'deathSight false is the battle without it');
assert.equal(off.flag, false);
console.log('off', off.knows);
assert.deepEqual(
  off.knows,
  { gun: true, facing: true, turned: true, close: true },
  'off: every man with a line knows'
);

const on = fall(true);
console.log('on', on.knows);
assert.equal(on.flag, true);
assert.deepEqual(
  on.knows,
  { gun: true, facing: true, turned: false, close: true },
  'on: only those who saw it'
);

// The Lab and the game turn it on; ?deathSight=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).deathSight, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?deathSight=0' }).deathSight, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-death-sight' }).deathSight, false);
console.log('death-sight-check ok');
