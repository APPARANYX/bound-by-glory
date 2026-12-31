'use strict';
// lossShock (Ivan 2026-12-31): a man who sees a comrade fall near him, or hears him cry out, is shaken.
// An MG 42 kills one man of a US squad; the men around him are placed, with fixed orders.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function fall(lossShock) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(lossShock == null ? {} : { lossShock })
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
  victim.hp = 1; // the first round that strikes him puts him out
  const men = {
    near: b.bodies['us-s0-m1'], // his squad, 5 m, facing him
    far: b.bodies['us-s0-m2'], // his squad, 20 m, facing him
    other: b.bodies['us-s1-m1'], // another squad, 5 m, facing him
    behind: b.bodies['us-s1-m2'], // another squad, 25 m, back turned: neither sees nor hears him
    away: b.bodies['us-s0-m0'] // his squad, 40 m: too far
  };
  put(men.near, 100, 205, Math.PI);
  put(men.far, 100, 220, Math.PI);
  put(men.other, 95, 200, Math.PI / 2);
  put(men.behind, 100, 175, Math.PI);
  put(men.away, 100, 240, Math.PI);
  b.rt.intent = i =>
    i === gun.idx
      ? { fire: 1, target: victim.id, aim: -Math.PI / 2, stance: 'prone', drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  const was = {};
  for (let t = 0; t < 600 && victim.alive && !victim.downed; t++) {
    for (const k in men) was[k] = b.rt.f.stress[men[k].idx];
    b.step();
  }
  assert.ok(!victim.alive || victim.downed, 'the gun put him out');
  const rise = {};
  for (const k in men) rise[k] = (b.rt.f.stress[men[k].idx] - was[k]) * (b.rt.f.nerve[men[k].idx] || 1);
  return { rise, flag: b.rt.flags.lossShock, count: b.stats.lossShock || 0, summary: b.summary() };
}

// Off (the world's default, or false): the battle without it; nobody is shaken by his fall.
const omitted = fall(undefined),
  off = fall(false);
assert.deepEqual(off.summary, omitted.summary, 'lossShock false is the battle without it');
assert.equal(off.flag, false);
assert.equal(off.count, 0);
for (const k in off.rise) assert.ok(off.rise[k] < 0.01, 'off: ' + k + ' not shaken');

// On: his own squad close by most, 20 m less, another squad close by half; out of sight and earshot, or past
// 30 m, nothing.
const on = fall(true);
console.log('stress rise', on.rise);
assert.equal(on.flag, true);
assert.ok(Math.abs(on.rise.near - 0.15) < 0.01, 'his squad, 5 m: the full 0.15');
assert.ok(Math.abs(on.rise.far - 0.075) < 0.01, 'his squad, 20 m: half');
assert.ok(Math.abs(on.rise.other - 0.075) < 0.01, 'another squad, 5 m: half');
assert.ok(on.rise.behind < 0.01, 'back turned, 25 m: not shaken');
assert.ok(on.rise.away < 0.01, '40 m: not shaken');
assert.equal(on.count, 3);

// Deterministic.
assert.deepEqual(fall(true).rise, on.rise);

// The Lab and the game turn it on; ?lossShock=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).lossShock, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?lossShock=0' }).lossShock, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-loss-shock' }).lossShock, false);
console.log('loss-shock-check ok');
