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

/* Frozen cognition on open ground: the played rifleman at (250, 150)
   facing north, a German 40 m north, everyone else far off. */
function range(opts, side = 0, role = 0) {
  const b = W.createBattle(
    Object.assign({ seed: 7, scenario: 'duel', duration: 600, variety: false }, opts || {})
  );
  b.rt.tactics = null;
  const all = b.order.map(id => b.bodies[id]);
  all.forEach((m, k) => {
    m.x = 20 + (k % 10) * 6;
    m.z = m.side ? 480 : 20;
    m.previous = null;
    b.rt.i.move[m.idx] = 0;
    b.rt.i.fire[m.idx] = 0;
  });
  const man = all.find(m => m.side === side && m.role === role),
    foe = all.find(m => m.side === 1 - side && m.role === 0);
  man.x = 250;
  man.z = 150;
  man.heading = 0;
  foe.x = 250;
  foe.z = 190;
  foe.heading = Math.PI;
  b.rt.possess(man.idx);
  return { b, man, foe };
}
// Men kept standing and unhurt every tick, so each hit is counted once (by hitAt).
function keepUp(b, m) {
  m.hp = m.maxHp || 100;
  m.bleedMinor = m.bleedMajor = 0;
  m.alive = true;
  m.downed = false;
  m.stance = 'stand';
  m.legHits = m.armHits = 0;
  b.rt.i.alive[m.idx] = 1;
}
/* Rounds RT fires in n ticks at his weapon's own rate (world weapons: the
   Garand a round each 1 / 0.95 s; weapons:false, the old rifle each 0.7 s),
   with the magazine topped up every tick as trigger() does. */
function roundsIn(man, n) {
  const per = man.weapon ? 1 / man.weapon.rof : 0.7,
    ticks = Math.ceil(per / 0.1 - 1e-9);
  return Math.ceil(n / ticks);
}
// Hold RT with the body facing `aim` for n ticks; the rounds fired and the hits on each man watched.
function trigger(b, man, foe, aim, n, steady, also) {
  const watch = [foe].concat(also || []),
    hits = watch.map(() => 0),
    s0 = b.rt.f.shotsFired[man.idx];
  for (let k = 0; k < n; k++) {
    man.ammo = 8; // a full magazine every tick: the test is the trigger, not the reload
    watch.forEach(m => keepUp(b, m));
    const at = watch.map(m => m.hitAt);
    b.rt.playerInput({ aim, stance: 0, fire: 3, steady });
    b.step();
    watch.forEach((m, j) => {
      if (m.hitAt !== at[j]) hits[j]++;
    });
  }
  return { shots: b.rt.f.shotsFired[man.idx] - s0, hits: hits[0], also: hits.slice(1) };
}

check('RT fires whenever the rifle is ready, wherever he points: no target, no facing rule', () => {
  const { b, man, foe } = range();
  // Pointing well away from the German (east): the rifle still fires, at its own rate.
  const away = trigger(b, man, foe, Math.PI / 2, 80),
    want = roundsIn(man, 80);
  assert.ok(Math.abs(away.shots - want) <= 1, "8 s at his weapon's rate, " + want + ': ' + away.shots);
  assert.equal(away.hits, 0, 'nothing on that line');
  assert.equal(b.rt.i.target[man.idx], -1, 'no target is ever picked for him');
});

check('held automatic fire sustains its configured cadence across the 100 ms simulation steps', () => {
  for (const [side, role, model, rate] of [
    [0, 1, 'm1919a6', 8],
    [0, 3, 'thompson', 700 / 60],
    [1, 1, 'mg42', 20],
    [1, 3, 'mp40', 550 / 60]
  ]) {
    const { b, man, foe } = range({}, side, role);
    assert.equal(man.weapon.model, model);
    assert.equal(man.weapon.cyclic, rate);
    man.cooldown = 0; // compare uninterrupted fire, not the pre-battle cooldown
    const n = trigger(b, man, foe, Math.PI / 2, 100).shots;
    assert.ok(Math.abs(n - rate * 10) <= 1, model + ': ' + n + ' rounds in 10 simulated seconds');
    if (rate === 20) {
      const delayed = b.sounds.find(e => e.kind === 'fire' && e.from === man.idx && e.delay > 0);
      assert.equal(delayed && delayed.delay, 0.05, 'two rounds in a tick do not share one audio onset');
    }
  }
});

check('automatic timing neither banks shots while released nor exceeds the remaining magazine', () => {
  const { b, man } = range({}, 1, 1);
  const input = fire => b.rt.playerInput({ aim: Math.PI / 2, stance: 0, fire });
  input(3);
  b.step();
  input(0);
  steps(b, 20);
  const before = b.rt.f.shotsFired[man.idx];
  input(3);
  b.step();
  assert.equal(b.rt.f.shotsFired[man.idx] - before, 1, 'release must not bank missed rounds');
  man.ammo = 1;
  b.step();
  assert.equal(b.rt.f.shotsFired[man.idx] - before, 2, 'only one round remains when two are due');
  assert.equal(man.ammo, 0);
  assert.ok(man.reload > 0);
  const empty = b.rt.f.shotsFired[man.idx];
  steps(b, 20);
  assert.equal(b.rt.f.shotsFired[man.idx], empty, 'cannot fire while reloading');
});

check('the played FG 42 stays in its default semi-automatic mode', () => {
  const { b, man, foe } = range({}, 1, 2);
  assert.equal(man.weapon.model, 'fg42');
  assert.equal(man.weapon.selector[0], 'semi');
  assert.equal(trigger(b, man, foe, Math.PI / 2, 100).shots, roundsIn(man, 100));
});

check('weapons:false: RT fires the old rifle, a round each 0.7 s', () => {
  const { b, man, foe } = range({ weapons: false });
  assert.equal(man.weapon, null);
  const away = trigger(b, man, foe, Math.PI / 2, 80);
  assert.ok(away.shots >= 10 && away.shots <= 12, '8 s at 0.7 s a round: ' + away.shots);
});

check('his rounds go where he points: on the German they hit him, 5 degrees off they miss', () => {
  const on = range(),
    off = range();
  const a = trigger(on.b, on.man, on.foe, 0, 200, true),
    m = trigger(off.b, off.man, off.foe, 0.09, 200, true);
  assert.ok(
    a.shots >= 14 && a.hits / a.shots >= 0.43,
    'aimed at him, steady: ' + a.hits + ' hits of ' + a.shots
  );
  assert.equal(m.hits, 0, '0.09 rad off at 40 m (3.6 m): ' + m.hits + ' hits of ' + m.shots);
});

check('steadying (LT) tightens the group', () => {
  const s = range(),
    h = range();
  const st = trigger(s.b, s.man, s.foe, 0, 300, true),
    hip = trigger(h.b, h.man, h.foe, 0, 300, false);
  assert.ok(st.hits > hip.hits, 'steady ' + st.hits + ' vs hip ' + hip.hits);
});

check('a wall in front stops his rounds; a friend on the line is hit, not skipped', () => {
  const w = range();
  w.b.terrain.features.push({ type: 'cwall', x: 250, z: 170, hw: 6, hd: 0.4, a: 0, h: 2.5 });
  assert.equal(trigger(w.b, w.man, w.foe, 0, 150, true).hits, 0, 'behind a wall');
  const f = range(),
    mate = f.b.order.map(id => f.b.bodies[id]).find(o => o.side === 0 && o !== f.man && o.role === 0);
  mate.x = 250;
  mate.z = 170;
  const r = trigger(f.b, f.man, f.foe, 0, 150, true, [mate]);
  assert.ok(r.also[0] >= 5, 'the man in front of him was hit ' + r.also[0] + ' times');
  assert.equal(r.hits, 0, 'and he shielded the German');
});

check('rounds cracking past pin the enemy', () => {
  const { b, man, foe } = range();
  const st0 = b.rt.f.stress[foe.idx];
  trigger(b, man, foe, 0.05, 40, true); // 2 m to his side at 40 m
  assert.ok(
    b.rt.f.stress[foe.idx] > st0,
    'stress ' + st0.toFixed(2) + ' -> ' + b.rt.f.stress[foe.idx].toFixed(2)
  );
});

check('a sprinting player does not fire (the rule every man keeps)', () => {
  const { b, man, foe } = range();
  const s0 = b.rt.f.shotsFired[man.idx];
  for (let k = 0; k < 40; k++) {
    man.ammo = 8;
    b.rt.playerInput({ move: { x: man.x + 6, z: man.z, mode: 'dash' }, aim: 0, stance: 0, fire: 3 });
    b.step();
  }
  assert.equal(b.rt.f.shotsFired[man.idx] - s0, 0, 'no round while sprinting');
  for (let k = 0; k < 20; k++) {
    man.ammo = 8;
    b.rt.playerInput({ move: { x: man.x + 6, z: man.z, mode: 'walk' }, aim: 0, stance: 0, fire: 3 });
    b.step();
  }
  assert.ok(b.rt.f.shotsFired[man.idx] - s0 > 0, 'walking he fires');
  assert.ok(foe);
});

check('his round does not cross a room and leave by the far window (throughHouse)', () => {
  // The meeting farmhouse at (120, 250): windows face each other across it on x = 113.65.
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 600, variety: false });
  b.rt.tactics = null;
  const T = b.terrain,
    B = T.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
    x = 113.65,
    all = b.order.map(id => b.bodies[id]);
  all.forEach((m, k) => {
    m.x = 300 + (k % 10) * 6;
    m.z = m.side ? 480 : 20;
    m.previous = null;
    b.rt.i.move[m.idx] = 0;
    b.rt.i.fire[m.idx] = 0;
  });
  const man = all.find(m => m.side === 0 && m.role === 0),
    foe = all.find(m => m.side === 1 && m.role === 0);
  man.x = x;
  man.z = B.z - B.hd - 10;
  man.heading = 0;
  foe.x = x;
  foe.z = B.z + B.hd + 10;
  assert.ok(T.los(x, man.z, x, foe.z, 1.65, 1.65), 'fixture: the windows line up');
  assert.equal(
    b.los(x, man.z, x, foe.z, 'stand', 'stand'),
    false,
    'fixture: the world says no sight through the room'
  );
  b.rt.possess(man.idx);
  const r = trigger(b, man, foe, 0, 200, true);
  assert.ok(r.shots >= roundsIn(man, 200) - 1, 'he fired: ' + r.shots);
  assert.equal(r.hits, 0, 'no hit through the house');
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
