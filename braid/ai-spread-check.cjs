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
console.log(
  `AI spread passed with ${spread.summary.shots} shots, ${spread.summary.hits} hits, unchanged outcomes and matching audio.`,
  `Area-fire offsets averaged ${standing.toFixed(3)} m standing, ${braced.toFixed(3)} m braced and ${lessSkilled.toFixed(3)} m with lower aim.`
);
