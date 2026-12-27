'use strict';
// Hold an MG 42 on an open 50 m lane. Only the orders are fixed. The world handles
// sight, burst timing, ammo, hit rolls, wounds and the effects sent to both clients.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { issue } = require('./weapons.js');

function run(aiSpread, fire = 1, stance = 'stand', aim = 1, weapon) {
  const b = createBattle({ scenario: 'open-cover', seed: 7, squads: 1, perSquad: 2, aiSpread });
  const gun = b.bodies['ge-s0-m1'];
  const target = b.bodies['us-s0-m1'];
  for (const m of [gun, target]) {
    b.rt.f.x[m.idx] = m.x = 50;
    b.rt.f.z[m.idx] = m.z = m === gun ? 250 : 200;
  }
  gun.aimMul = aim;
  if (weapon) {
    gun.weapon = weapon;
    gun.ammo = weapon.magazine;
  }
  b.rt.intent = i =>
    i === gun.idx
      ? { fire, aim: Math.PI, target: target.id, fireX: 50, fireZ: 200, stance, drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  const offsets = [],
    outcomes = [];
  for (let tick = 0; tick < 50; tick++) {
    b.step();
    const shots = b.effects.filter(e => e.kind === 'shot');
    if (!shots.length) continue;
    const sounds = b.sounds.filter(e => e.t === b.time && e.from === gun.idx);
    const reports = sounds.filter(e => e.kind === 'fire');
    const impacts = sounds.filter(e => e.kind === 'impact');
    assert.equal(reports.length, shots.length);
    for (const [i, shot] of shots.entries()) {
      assert.deepEqual([reports[i].tx, reports[i].tz], [shot.tx, shot.tz], 'flyby follows shot');
      if (!shot.hit) {
        const impact = impacts.shift();
        assert.ok(impact, 'each miss has an impact');
        assert.deepEqual([impact.x, impact.z], [shot.tx, shot.tz], 'impact follows miss');
      }
      const dx = shot.tx - target.x;
      if (!aiSpread) assert.deepEqual([dx, shot.tz - target.z], [0, 0]);
      else if (fire === 1) assert.ok(shot.hit ? Math.abs(dx) <= 0.25 : Math.abs(dx) > 0.25);
      if (aiSpread && i) assert.notEqual(dx, offsets.at(-1), 'two rounds in one tick have distinct paths');
      offsets.push(dx);
      outcomes.push([tick, !!shot.hit, gun.ammo, target.hp]);
    }
    assert.equal(impacts.length, 0);
  }
  assert.ok(offsets.length > 0);
  if (!weapon) {
    assert.ok(offsets.length > 10);
    assert.ok(
      outcomes.some(([t], i) => i && outcomes[i - 1][0] === t),
      'sample a two-round tick'
    );
  }
  return { offsets, outcomes, summary: b.summary() };
}

const old = run(false),
  spread = run(true);
assert.deepEqual(spread.outcomes, old.outcomes);
assert.deepEqual(spread.summary, old.summary);
assert.deepEqual(run(true).offsets, spread.offsets);
assert.ok(spread.summary.hits > 0 && spread.summary.hits < spread.summary.shots);
assert.ok(spread.offsets.some(x => x < -0.25) && spread.offsets.some(x => x > 0.25));

// First shots draw the same random error before cadence and climb separate the two guns.
const rifle = issue(1, 0),
  smg = issue(1, 3);
const first = w => Math.abs(run(true, 2, 'stand', 1, w).offsets[0]);
const ratio = first(smg) / first(rifle);
assert.ok(
  ratio > 1 && Math.abs(ratio - smg.combatSigmaAt100 / rifle.combatSigmaAt100) < 1e-6,
  'the MP 40 and Kar98k use their own combat dispersion'
);

// Area fire samples the full group, free of the hit/miss split.
function width(stance, aim) {
  const { offsets } = run(true, 2, stance, aim);
  return offsets.reduce((sum, x) => sum + Math.abs(x), 0) / offsets.length;
}
const standing = width('stand', 1),
  braced = width('prone', 1),
  lessSkilled = width('stand', 0.7);
assert.ok(braced < standing, 'bipod narrows the group');
assert.ok(lessSkilled > standing, 'lower marksmanship widens it');

// A close miss must stay outside the silhouette too: the angular cap
// cannot be allowed to pull it back inside the 0.25 m half-width.
{
  const b = createBattle({ scenario: 'open-cover', seed: 7, squads: 1, perSquad: 2 });
  const gun = b.bodies['ge-s0-m1'],
    target = b.bodies['us-s0-m1'];
  for (const m of [gun, target]) {
    b.rt.f.x[m.idx] = m.x = 50;
    b.rt.f.z[m.idx] = m.z = m === gun ? 250 : 251;
  }
  b.rt.intent = i =>
    i === gun.idx
      ? { fire: 1, aim: 0, target: target.id, fireX: 50, fireZ: 251, stance: 'stand', drag: -1, treat: -1 }
      : { stance: 'prone', drag: -1, treat: -1 };
  let misses = 0;
  for (let tick = 0; tick < 60; tick++) {
    const before = b.effects.length;
    b.step();
    for (const shot of b.effects.slice(before)) {
      if (shot.kind !== 'shot' || shot.hit) continue;
      misses++;
      assert.ok(Math.abs(shot.tx - target.x) > 0.25, 'close miss stays off the silhouette');
    }
  }
  assert.ok(misses > 0, 'the close-range control produced misses');
}

// The separate stream is battle state: a reset must rewind it with the
// combat RNG, not carry the old battle's dispersion into the new clock.
{
  const b = createBattle({ scenario: 'open-cover', seed: 7, squads: 1, perSquad: 2 });
  const gun = b.bodies['ge-s0-m1'];
  function arm() {
    b.rt.f.x[gun.idx] = gun.x = 50;
    b.rt.f.z[gun.idx] = gun.z = 250;
    gun.heading = Math.PI;
    gun.stance = 'stand';
    gun.moving = false;
    gun.turned = 0;
    gun.armHits = 0;
    gun.aimMul = 1;
    gun.weapon = issue(1, 0);
    gun.ammo = gun.weapon.magazine;
    gun.burstRound = 0;
    gun.burstLeft = 0;
    gun.cooldown = 0;
    gun.reload = 0;
    b.rt.f.stress[gun.idx] = 0;
    b.rt.i.underFire[gun.idx] = 0;
    b.rt.intent = i =>
      i === gun.idx
        ? { fire: 1, aim: Math.PI, fireX: 50, fireZ: 200, stance: 'stand', drag: -1, treat: -1 }
        : { stance: 'stand', drag: -1, treat: -1 };
  }
  function firstOffset() {
    arm();
    for (let tick = 0; tick < 10; tick++) {
      b.step();
      const shot = b.effects.find(e => e.kind === 'shot');
      if (shot) return shot.tx - 50;
    }
    throw new Error('no shot');
  }
  const before = firstOffset();
  b.rt.reset(7);
  b.effects.length = 0;
  b.sounds.length = 0;
  assert.equal(firstOffset(), before, 'reset repeats the spread stream');
}
console.log(
  `AI spread passed with ${spread.summary.shots} shots, ${spread.summary.hits} hits, unchanged outcomes and matching audio.`,
  `Area-fire offsets averaged ${standing.toFixed(3)} m standing, ${braced.toFixed(3)} m braced and ${lessSkilled.toFixed(3)} m with lower aim.`
);
