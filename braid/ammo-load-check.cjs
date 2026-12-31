'use strict';
// ammoLoad (Ivan 2026-12-31): a man carries his weapon's basic load; a reload takes a magazine from it. Dry, he is
// passed a magazine by a squadmate near him with the same weapon, or takes a fallen comrade's. Fixed orders only.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

// A Kar98k rifleman keeps firing on a spot 50 m down an open lane, until he can't.
function run(ammoLoad, { mate = null, ticks = 4200 } = {}) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 1,
    perSquad: 8,
    duration: 2000,
    ...(ammoLoad == null ? {} : { ammoLoad })
  });
  const man = b.bodies['ge-s0-m3'];
  const place = (m, x, z) => {
    b.rt.f.x[m.idx] = m.x = x;
    b.rt.f.z[m.idx] = m.z = z;
  };
  place(man, 50, 250);
  const other = b.bodies['ge-s0-m4'];
  if (mate === 'near') place(other, 54, 250);
  else if (mate === 'fallen') place(other, 51.5, 250);
  else place(other, 150, 400);
  if (mate === 'fallen') {
    other.alive = false;
    b.rt.signal(other.idx, 'death', {});
  }
  // Everyone else out of the way and quiet.
  for (const m of Object.values(b.bodies))
    if (m !== man && m !== other) place(m, m.side ? 300 : 450, m.side ? 450 : 30);
  b.rt.intent = i =>
    i === man.idx
      ? { fire: 2, aim: Math.PI, fireX: 50, fireZ: 200, stance: 'prone', drag: -1, treat: -1 }
      : { stance: 'prone', drag: -1, treat: -1 };
  let rounds = 0;
  for (let t = 0; t < ticks; t++) {
    b.step();
    rounds += b.sounds.filter(e => e.t === b.time && e.kind === 'fire' && e.from === man.idx).length;
  }
  return { b, man, other, rounds, summary: b.summary(), flag: b.rt.flags.ammoLoad };
}

// Off (the world's default, or false): the battle without it, and he never runs out.
const omitted = run(undefined, { ticks: 1500 }),
  off = run(false, { ticks: 1500 });
assert.deepEqual(off.summary, omitted.summary, 'ammoLoad false is the battle without it');
assert.equal(off.flag, false);
assert.equal(off.summary.ammo, undefined);
assert.ok(off.rounds > 30, 'off: he fires on (' + off.rounds + ')');

// On: the 98k's five in the rifle and eighteen clips more, then dry.
const load = 5 + 18 * 5;
const offLong = run(false);
assert.ok(offLong.rounds > load + 5, 'off: past any load (' + offLong.rounds + ')');
const alone = run(true);
console.log('alone: rounds', alone.rounds, 'ammo', alone.summary.ammo);
assert.equal(alone.flag, true);
assert.equal(alone.rounds, load, 'on: he fires his load and no more');
assert.equal(alone.man.ammo, 0);
assert.equal(alone.man.spare, 0);
assert.ok(alone.summary.ammo.dry >= 1);
assert.equal(alone.summary.ammo.shared, 0);

// A squadmate 4 m off with a 98k and clips to spare passes him clips, one at a time, while he keeps two.
const near = run(true, { mate: 'near', ticks: 8000 });
console.log('near: rounds', near.rounds, 'mate left', near.other.spare, 'ammo', near.summary.ammo);
assert.ok(near.summary.ammo.shared >= 1, 'a magazine was passed');
assert.equal(near.rounds, load + near.summary.ammo.shared * 5);
assert.ok(near.other.spare < 2 * 5, 'the mate keeps passing while he has two to spare');

// A fallen comrade with a 98k beside him: he takes his load.
const fallen = run(true, { mate: 'fallen', ticks: 8000 });
console.log('fallen: rounds', fallen.rounds, 'ammo', fallen.summary.ammo);
assert.equal(fallen.summary.ammo.picked, 1);
assert.equal(fallen.rounds, 2 * load, "his own load, then all of the fallen man's");

// Deterministic.
assert.deepEqual(run(true).summary, alone.summary);

// The Lab and the game turn it on; ?ammoLoad=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).ammoLoad, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?ammoLoad=0' }).ammoLoad, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-ammo-load' }).ammoLoad, false);
console.log('ammo-load-check ok');
