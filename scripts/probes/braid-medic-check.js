#!/usr/bin/env node
/* Offline checks for the protected medic (world medicProtect, Ivan 2026-12-16).
 * Run: node scripts/probes/braid-medic-check.js
 * No browser, CI or benchmark.
 *
 * 1. Off (medicProtect:false): the medic as before, no sidearm, no protection, no adapter.spares.
 * 2. On: he carries his side's pistol holstered (the runtime sees no ammunition), and is protected.
 * 3. Recognition: spares() is false for a soldier who has never seen him, true once that soldier's own
 *    sighting has lasted his recognition delay or he has seen him before; never for his own side.
 * 4. The player's medic, placed against one enemy (everyone else far off):
 *    drawing and steadying his aim does not forfeit; nearby contact does not forfeit; a round at the enemy
 *    the enemy cannot see does not forfeit; a round at nobody, in sight of the enemy, does not forfeit;
 *    a round at the enemy in his sight does, for the rest of the battle; after it he is no longer spared.
 * 5. AI, whole battles: with protection on no soldier ever aims a round at a protected medic in range; with it
 *    off they do; on, medics are still hurt (not invulnerable), and no AI medic ever fires.
 * 6. medicRange (Ivan 2026-12-17): a medic 60 m from every man of his side is out of range and not spared; at
 *    47 m he is still out (the 45 m regain); at 40 m he is spared again; a dead body of his side counts; with
 *    medicRange:false he is spared at 60 m. AI census: medics still treat men with the range on.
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
    const note = fn();
    console.log('PASS ' + name + (note ? ' (' + note + ')' : ''));
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const steps = (b, n, each) => {
  for (let k = 0; k < n; k++) {
    if (each) each(k);
    b.step();
  }
};
const men = b => b.order.map(id => b.bodies[id]);
const small = opts =>
  W.createBattle(
    Object.assign(
      { seed: 7, scenario: 'duel', squads: 1, enemySquads: 1, perSquad: 5, duration: 600 },
      opts || {}
    )
  );
function place(b, m, x, z, heading) {
  const f = b.rt.f;
  m.x = f.x[m.idx] = f.safeX[m.idx] = x;
  m.z = f.z[m.idx] = f.safeZ[m.idx] = z;
  if (heading != null) m.heading = f.heading[m.idx] = m.aimHeading = heading;
  m.vx = m.vz = 0;
  m.previous = null;
}
// Open ground, nothing in the way for 30 m around (x, z).
function openSpot(b) {
  const T = b.terrain;
  for (let r = 0; r < 200; r += 5)
    for (let a = 0; a < 24; a++) {
      const x = 250 + Math.sin((a / 24) * 2 * Math.PI) * r,
        z = 250 + Math.cos((a / 24) * 2 * Math.PI) * r;
      let ok = true;
      for (let dz = -22; dz <= 22 && ok; dz += 2)
        for (let dx = -6; dx <= 6 && ok; dx += 2) if (!T.free(x + dx, z + dz, 1)) ok = false;
      if (ok && b.los(x, z - 16, x, z + 16, 'stand', 'stand')) return { x, z };
    }
  throw new Error('no open ground');
}
/* The player's medic (US) at (x, z - 6) facing +z, one GE rifleman at (x, z + 6) facing toward him (or away),
   every other man parked far away. */
function duelScene(enemyFacesHim, opts, gap) {
  const G = gap || 6; // half the distance between them
  // His side is parked far off here, so the range rule (checked on its own below) is off for these scenes.
  const b = small(Object.assign({ medicRange: false }, opts || {}));
  steps(b, 3);
  const all = men(b),
    med = all.find(m => m.side === 0 && m.role === 4),
    foe = all.find(m => m.side === 1 && m.role === 0);
  const s = openSpot(b);
  all.forEach((m, k) => {
    if (m === med || m === foe) return;
    place(b, m, m.side ? 470 - k : 30 + k, m.side ? 470 : 30);
  });
  assert.ok(b.rt.possess(med.idx), 'possess the medic');
  const toward = Math.atan2(0, -1); // GE man looking -z, at the medic
  place(b, med, s.x, s.z - G, 0);
  place(b, foe, s.x, s.z + G, enemyFacesHim ? toward : 0);
  const hold = { move: null, aim: 0, stance: 0, fire: 0 };
  steps(b, 2, () => {
    b.rt.playerInput(hold);
    place(b, foe, s.x, s.z + G, enemyFacesHim ? toward : 0);
  });
  return { b, med, foe, s, G };
}
// One round from the player's medic at heading `aim`, the enemy held where he is (facing as set).
function fireOnce(sc, aim, enemyFacesHim) {
  const { b, med, foe, s, G } = sc,
    toward = Math.atan2(0, -1);
  med.heading = b.rt.f.heading[med.idx] = aim;
  const before = med.sidearm.ammo;
  for (let k = 0; k < 6 && med.sidearm.ammo === before; k++) {
    place(b, foe, s.x, s.z + G, enemyFacesHim ? toward : 0);
    b.rt.playerInput({ move: null, aim, stance: 0, fire: 3 });
    b.step();
  }
  assert.ok(med.sidearm.ammo < before, 'a round was fired');
  return med.lastMedicShot;
}

check('off: the medic as before (no sidearm, no protection, nobody spares him)', () => {
  const b = small({ medicProtect: false });
  steps(b, 3);
  const med = men(b).filter(m => m.role === 4);
  assert.ok(med.length > 0);
  assert.ok(med.every(m => !m.sidearm && !m.protectedMedic && b.rt.f.ammo[m.idx] === 0));
  assert.equal(b.rt.adapter.spares, undefined);
});
check('on: he carries his pistol holstered (runtime ammo 0) and is protected', () => {
  const b = small();
  steps(b, 3);
  const med = men(b).filter(m => m.role === 4);
  assert.ok(
    med.every(m => m.sidearm && m.sidearm.w.kind === 'pistol' && m.protectedMedic && m.weapon === null)
  );
  assert.ok(med.every(m => b.rt.f.ammo[m.idx] === 0));
  assert.deepEqual(
    med.map(m => m.sidearm.w.model),
    med.map(m => (m.side ? 'p38' : 'm1911a1'))
  );
  return med.map(m => m.id + ' ' + m.sidearm.w.model + ' x' + m.sidearm.ammo).join(', ');
});
check('recognition: only his own made-out sighting spares him; never his own side', () => {
  const { b, med, foe } = duelScene(true);
  const s = b.rt.sight;
  const mate = men(b).find(m => m.side === 0 && m.role === 0);
  assert.equal(b.rt.adapter.spares(mate.idx, med.idx), false, 'own side');
  s[foe.idx] = { from: new Map(), last: new Map(), known: new Set() };
  assert.equal(b.rt.adapter.spares(foe.idx, med.idx), false, 'never seen');
  s[foe.idx].from.set(med.idx, b.time);
  s[foe.idx].last.set(med.idx, b.time + 0.01);
  assert.equal(b.rt.adapter.spares(foe.idx, med.idx), false, 'just glimpsed');
  s[foe.idx].last.set(med.idx, b.time + 2);
  assert.equal(b.rt.adapter.spares(foe.idx, med.idx), true, 'made out');
  s[foe.idx] = { from: new Map(), last: new Map(), known: new Set([med.idx]) };
  assert.equal(b.rt.adapter.spares(foe.idx, med.idx), true, 'seen before');
});
check('drawing and steadying his aim at a man who sees him does not forfeit', () => {
  const { b, med, foe, s } = duelScene(true);
  steps(b, 15, () => {
    place(b, foe, s.x, s.z + 6, Math.atan2(0, -1));
    b.rt.playerInput({ move: null, aim: 0, stance: 0, fire: 0, steady: true });
  });
  assert.ok(foe.visible.has(med.idx), 'the enemy sees him');
  assert.equal(med.protectedMedic, true);
});
check('nearby contact (an enemy 12 m off, seeing him) does not forfeit', () => {
  const { b, med, foe, s } = duelScene(true);
  steps(b, 30, () => {
    place(b, foe, s.x, s.z + 6, Math.atan2(0, -1));
    b.rt.playerInput({ move: null, aim: 0, stance: 0, fire: 0 });
  });
  assert.ok(foe.visible.has(med.idx));
  assert.equal(med.protectedMedic, true);
});
check('a round at the enemy that the enemy cannot see does not forfeit', () => {
  // 30 m apart, he looking away: outside the world's 12 m all-round awareness and his focus cone.
  const sc = duelScene(false, null, 15);
  const shot = fireOnce(sc, 0, false);
  assert.equal(shot.aimed, true, 'aimed at the enemy');
  assert.ok(!sc.foe.visible.has(sc.med.idx), 'the enemy does not see him');
  assert.equal(shot.seenBy, null);
  assert.equal(sc.med.protectedMedic, true);
});
check('a round at nobody, in sight of the enemy, does not forfeit', () => {
  const sc = duelScene(true);
  const shot = fireOnce(sc, Math.PI / 2, true); // square to the enemy, into empty ground
  assert.ok(sc.foe.visible.has(sc.med.idx), 'the enemy sees him');
  assert.equal(shot.aimed, false);
  assert.equal(sc.med.protectedMedic, true);
});
check('a round at the enemy in his sight forfeits, for the rest of the battle', () => {
  const sc = duelScene(true);
  const shot = fireOnce(sc, 0, true);
  assert.equal(shot.aimed, true);
  assert.equal(shot.seenBy, sc.foe.id);
  assert.equal(sc.med.protectedMedic, false);
  const at = sc.med.forfeitAt;
  steps(sc.b, 50);
  assert.equal(sc.med.protectedMedic, false);
  sc.b.rt.sight[sc.foe.idx] = { from: new Map(), last: new Map(), known: new Set([sc.med.idx]) };
  assert.equal(sc.b.rt.adapter.spares(sc.foe.idx, sc.med.idx), false, 'no longer spared');
  return 'forfeit at t=' + at.toFixed(1) + ' s, seen by ' + shot.seenBy;
});

// 5. Whole battles: the AI's aimed rounds at medics.
function battleRun(opts) {
  const out = {
    atProtected: 0,
    atOutOfRange: 0,
    atMedics: 0,
    medicHurt: 0,
    medicShots: 0,
    treated: 0,
    outs: 0
  };
  const seeds = [7, 11];
  for (const seed of seeds) {
    const b = W.createBattle(
      Object.assign(
        {
          seed,
          scenario: 'meeting',
          duration: 300,
          onShot: (sh, target) => {
            if (sh.role === 4) out.medicShots++;
            if (target && target.role === 4) {
              out.atMedics++;
              if (target.protectedMedic && !target.medicOut) out.atProtected++;
              else if (target.protectedMedic) out.atOutOfRange++;
            }
          }
        },
        opts
      )
    );
    while (!b.ended && b.time < 300) b.step();
    for (const m of men(b)) if (m.role === 4 && (m.hp < m.maxHp || !m.alive || m.downed)) out.medicHurt++;
    const care = b.summary().care;
    out.treated += care.treated;
    out.outs += care.medicOutOfRange || 0;
  }
  return out;
}
const ON = battleRun({}),
  OFF = battleRun({ medicProtect: false }),
  NEAR = battleRun({ medicRange: false });
check('AI, 2 battles x 300 s: no aimed round at a protected medic in range with protection on', () => {
  assert.equal(ON.atProtected, 0);
  return JSON.stringify(ON);
});
check('AI, same battles with protection off: medics are shot at', () => {
  assert.ok(OFF.atMedics > 0);
  return JSON.stringify(OFF);
});
check('on: medics are still hurt (not invulnerable) and no AI medic fires', () => {
  assert.ok(ON.medicHurt > 0, 'some medic hurt');
  assert.equal(ON.medicShots, 0);
});

check('medicRange: medics still treat men with the range on (vs medicRange:false)', () => {
  assert.ok(ON.treated > 0, 'some men treated');
  assert.equal(NEAR.outs, 0);
  return 'on ' + JSON.stringify(ON) + ' / range off ' + JSON.stringify(NEAR);
});

// 6. medicRange: the range rule, one medic, one enemy who has made him out, one man of his side at a set distance.
function rangeScene(opts) {
  const b = small(opts);
  steps(b, 3);
  const all = men(b),
    med = all.find(m => m.side === 0 && m.role === 4),
    mate = all.find(m => m.side === 0 && m.role === 0),
    foe = all.find(m => m.side === 1 && m.role === 0);
  const s = openSpot(b);
  all.forEach((m, k) => {
    if (m === med || m === mate || m === foe) return;
    place(b, m, m.side ? 470 - k : 30 + k, m.side ? 470 : 30);
  });
  place(b, med, s.x, s.z, 0);
  place(b, foe, s.x, s.z + 12, Math.atan2(0, -1));
  // One tick with his mate at distance d (the range is measured in step), the enemy knowing him.
  const at = d => {
    place(b, mate, s.x, s.z - d, 0);
    place(b, med, s.x, s.z, 0);
    place(b, foe, s.x, s.z + 12, Math.atan2(0, -1));
    b.step();
    b.rt.sight[foe.idx] = { from: new Map(), last: new Map(), known: new Set([med.idx]) };
    return b.rt.adapter.spares(foe.idx, med.idx);
  };
  return { b, med, mate, foe, at };
}
check('medicRange: out past 50 m, still out at 47 m, spared again at 40 m', () => {
  const sc = rangeScene();
  assert.equal(sc.at(30), true, 'in range at 30 m');
  assert.equal(sc.at(60), false, 'not spared at 60 m');
  assert.equal(sc.med.medicOut, true);
  assert.equal(sc.at(47), false, 'still out at 47 m (regain at 45 m)');
  assert.equal(sc.at(40), true, 'spared again at 40 m');
  assert.equal(sc.med.medicOut, false);
  assert.equal(sc.med.protectedMedic, true, 'not a forfeit: protection comes back');
  return 'allyDist ' + sc.med.allyDist.toFixed(1) + ' m';
});
check('medicRange: a dead man of his side counts as his side', () => {
  const sc = rangeScene();
  sc.mate.alive = false;
  sc.b.rt.i.alive[sc.mate.idx] = 0;
  assert.equal(sc.at(30), true, 'within 30 m of the body');
  assert.equal(sc.at(60), false);
});
check('medicRange:false: spared at 60 m (protection as medicProtect alone)', () => {
  const sc = rangeScene({ medicRange: false });
  assert.equal(sc.at(60), true);
  assert.equal(sc.med.allyDist, undefined);
});

console.log(failed + ' medic failures');
process.exitCode = failed ? 1 : 0;
