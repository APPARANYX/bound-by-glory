'use strict';
// areaFire (Ivan 2026-12-31): a round into a beaten zone can strike a man it actually passes, at a height he shows.
// An MG 42 lays fire on a spot 50 m down an open lane; only the orders are fixed, the world does the rest.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function run(areaFire, stance = 'stand', side = 0, ticks = 400) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 1,
    perSquad: 2,
    ...(areaFire == null ? {} : { areaFire })
  });
  const gun = b.bodies['ge-s0-m1'];
  const man = b.bodies['us-s0-m1'];
  for (const m of [gun, man]) {
    b.rt.f.x[m.idx] = m.x = m === man ? 50 + side : 50;
    b.rt.f.z[m.idx] = m.z = m === gun ? 250 : 200;
  }
  // Fire on the believed spot (no seen target): the beaten zone at 50 m.
  b.rt.intent = i =>
    i === gun.idx
      ? { fire: 2, aim: Math.PI, fireX: 50, fireZ: 200, stance: 'prone', drag: -1, treat: -1 }
      : { stance, drag: -1, treat: -1 };
  let hits = 0,
    shots = 0;
  for (let t = 0; t < ticks; t++) {
    man.hp = 100; // keep him up and in place: count every round that strikes him
    man.bleed = 0;
    man.wounds = [];
    man.downed = false;
    man.alive = true;
    b.rt.i.alive[man.idx] = 1;
    const was = b.stats.areaHits || 0;
    b.step();
    hits += (b.stats.areaHits || 0) - was;
    shots += b.sounds.filter(e => e.t === b.time && e.kind === 'fire' && e.from === gun.idx).length;
  }
  return { hits, shots, summary: b.summary(), flag: b.rt.flags.areaFire };
}

// Off (the world's default, or false) changes nothing and never strikes him.
const omitted = run(undefined),
  off = run(false);
assert.deepEqual(off.summary, omitted.summary, 'areaFire false is the battle without it');
assert.equal(off.hits, 0, 'off: a round into the beaten zone only frightens');
assert.equal(off.flag, false);

// On: standing in the zone on the line he is struck now and then; crouched less, flat less again (the aimed round's odds).
const stand = run(true, 'stand'),
  crouch = run(true, 'crouch'),
  prone = run(true, 'prone');
console.log(
  'rounds',
  stand.shots,
  'struck standing',
  stand.hits,
  'crouched',
  crouch.hits,
  'prone',
  prone.hits
);
assert.equal(stand.flag, true);
assert.ok(stand.shots > 50, 'the gun fired');
assert.ok(stand.hits > 0, 'on: a standing man on the line is struck');
assert.ok(stand.hits < stand.shots * 0.5, 'most rounds still miss him');
assert.ok(crouch.hits < stand.hits, 'crouched he shows less');
assert.ok(prone.hits < crouch.hits, 'flat on the ground less again');
assert.ok(prone.hits <= stand.hits * 0.7, 'flat, he is struck far less');

// Three metres off the line no round passes within a man's half width of him at 50 m.
const aside = run(true, 'stand', 3);
assert.equal(aside.hits, 0, 'a man off the line is frightened, never struck');

// Same seed, same rounds: deterministic.
assert.deepEqual(run(true, 'stand').summary, stand.summary);

// The Lab and the game turn it on; ?areaFire=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).areaFire, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?areaFire=0' }).areaFire, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-area-fire' }).areaFire, false);
console.log('area-fire-check ok');
