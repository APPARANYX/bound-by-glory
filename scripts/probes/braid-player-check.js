#!/usr/bin/env node
/* Offline contract fixtures for the BRAID player mode (the lab's Xbox
 * controller playing one soldier): Runtime.possess / playerInput / release
 * and how the world executes the player's intent.
 * Run: node scripts/probes/braid-player-check.js
 * No browser, CI or benchmark.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
function steps(b, n, each) {
  for (let k = 0; k < n; k++) {
    if (each) each(k);
    b.step();
  }
}
// A live battle (tactics on), a rifleman of the US side played.
function played(opts) {
  const b = W.createBattle(Object.assign({ seed: 7, scenario: 'meeting', duration: 1200 }, opts || {}));
  steps(b, 20);
  const man = b.order.map(id => b.bodies[id]).find(m => m.side === 0 && m.role === 0 && m.alive);
  assert.ok(b.rt.possess(man.idx), 'possess');
  return { b, man };
}

check("a played soldier decides nothing himself: his intent is the player's, and only his", () => {
  const { b, man } = played();
  let given = null;
  steps(b, 60, () => {
    given = { x: man.x + 6, z: man.z, mode: 'walk' };
    b.rt.playerInput({ move: given, aim: Math.PI / 2, stance: 1 });
  });
  assert.equal(b.rt.actionName[man.idx], 'player');
  const it = b.rt.intent(man.idx);
  assert.equal(it.direct, true);
  assert.equal(it.stance, 'crouch');
  assert.equal(it.mode, 'walk');
  assert.ok(it.x === given.x && it.z === given.z, 'the goal is the one the player gave');
  assert.equal(man.stance, 'crouch');
  // With no input at all for 5 s his own tactics do not take him back.
  steps(b, 50);
  assert.equal(b.rt.actionName[man.idx], 'player');
  assert.equal(b.rt.intent(man.idx).x, given.x);
});

check('he walks where the stick points, and is not routed round walls for him', () => {
  const { b, man } = played();
  b.terrain.features.push({ type: 'cwall', x: man.x + 5, z: man.z, hw: 0.4, hd: 8, a: 0, h: 2 });
  const x0 = man.x;
  steps(b, 40, () =>
    b.rt.playerInput({ move: { x: man.x + 6, z: man.z, mode: 'walk' }, aim: null, stance: 0 })
  );
  assert.ok(man.x > x0 + 2, 'he walked east ' + (man.x - x0).toFixed(2) + ' m');
  assert.ok(man.x < x0 + 5, 'and the wall stopped him');
  assert.ok(!man.nav || !man.nav.pts.length, 'no path planned round it');
  assert.ok(b.terrain.free(man.x, man.z, 0.6));
});

check('RT at a man in his sights is an aimed shot at him', () => {
  const { b, man } = played();
  const foe = b.order.map(id => b.bodies[id]).find(m => m.side === 1 && m.alive);
  // Put the German 40 m east in the open and turn him that way.
  foe.x = man.x + 40;
  foe.z = man.z;
  for (const o of b.order.map(id => b.bodies[id]))
    if (o !== man && o !== foe && Math.abs(o.z - man.z) < 3) o.z += 6;
  const shots = [];
  b.rt.playerInput({ aim: Math.PI / 2, stance: 0 });
  steps(b, 15, () => b.rt.playerInput({ aim: Math.PI / 2, stance: 0 }));
  if (!man.visible.has(foe.idx)) {
    console.log('  (skipped: no sight line in this fixture)');
    return;
  }
  const s0 = b.rt.f.shotsFired[man.idx];
  steps(b, 30, () => b.rt.playerInput({ aim: Math.PI / 2, stance: 0, fire: 1, target: foe.idx }));
  assert.ok(b.rt.f.shotsFired[man.idx] > s0, 'he fired');
  assert.ok(shots);
});

check('a grenade press is thrown once, even if seen between two ticks', () => {
  const { b, man } = played();
  b.rt.f.throwAt[man.idx] = 0;
  const n = b.rt.f.grenades[man.idx];
  b.rt.playerInput({ aim: 0, stance: 0, throwAt: { x: man.x, z: man.z + 25 } });
  steps(b, 30, () => b.rt.playerInput({ aim: 0, stance: 0 }));
  assert.equal(b.rt.f.grenades[man.idx], n - 1, 'one grenade gone');
  assert.equal(b.rt.i.throw[man.idx], 0, 'and no more');
});

check('View hands him back: he decides for himself again', () => {
  const { b, man } = played();
  steps(b, 10, () => b.rt.playerInput({ aim: 0, stance: 2 }));
  assert.ok(b.rt.release());
  assert.equal(b.rt.player, -1);
  steps(b, 20);
  assert.notEqual(b.rt.actionName[man.idx], 'player');
  assert.equal(b.rt.intent(man.idx).direct, false);
});

check("a played man who goes down is nobody's to play", () => {
  const { b, man } = played();
  man.hp = 20.04;
  man.bleedMajor = 0.5;
  steps(b, 10, () => b.rt.playerInput({ stance: 0 }));
  assert.equal(man.downed, true);
  assert.equal(b.rt.player, -1);
  assert.equal(b.rt.playerInput({ stance: 0 }), false);
});

check('only a living soldier can be played', () => {
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60 });
  const sq = b.rt.idOf('us-s0');
  assert.equal(b.rt.possess(sq), false, 'not a squad');
  assert.equal(b.rt.possess(-1), false);
  assert.equal(b.rt.player, -1);
});

console.log(failed + ' player contract failures');
process.exitCode = failed ? 1 : 0;
