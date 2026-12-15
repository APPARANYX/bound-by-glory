#!/usr/bin/env node
'use strict';
/* #879 3j (?fleeToCover=0 off): a broken man first bolts into usable cover a few metres off. #955: flee was the largest
   reason men with usable cover under 5 m missed it; a broken man ran to his squad's safe point across open ground.
   Now, when he breaks, the nearest usable slot within 6 m that shelters him from his trouble and does not take him more
   than 1 m closer to it is claimed (kind 'flee'); he runs to it and goes to ground; he stays down while fire is on
   him and runs on to his refuge once he has been down 4 s with no fire on him, or after 30 s in all. One rifleman, one
   wall, base Engagement and the soldier mind (the stress-reactions fixture). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const H = require('./harness');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  log('PASS ' + name);
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* A low wall along x at z = wallZ; the rifleman at (4, -1.8); his trouble 60 m off at (0, 60); his squad's safe point
   80 m behind him. With wallZ 0 its back-face slots run beside him (cover:0:5 at (2.33, -1.8), 1.7 m off); with
   wallZ 3.6 they lie 1.8 m toward the trouble. */
function scenario(q, opts) {
  opts = opts || {};
  H.resetIds();
  const r = H.bootstrap({ search: q + '&rageLock=0&rageGuard=0&rageTrance=0' });
  r.BattleModules.unitsFor = b => (b._roster.us || []).concat(b._roster.ge || []);
  const wz = opts.wallZ == null ? 0 : opts.wallZ,
    wall = {
      id: 'w1',
      physicalId: 'w1',
      type: 'wall',
      shape: 'obb',
      x: 0,
      z: wz,
      hx: 3.5,
      hz: 0.6,
      ux: 1,
      uz: 0,
      vx: 0,
      vz: 1,
      y: 0,
      height: 1.05,
      cover: 0.5,
      radius: 0.6
    },
    obs = [wall];
  obs.__physicalFootprints = [wall];
  obs.__physicalVersion = 1;
  const b = H.makeBattle(r, { seed: 12345, obstacles: obs });
  /* Squads stand far off, so no formation destination lies on the wall's slots. */
  const us = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 40,
    z: -60,
    objective: { x: 0, z: 100 },
    facing: 0,
    seed: 12345
  });
  const ge = H.addSquad(r, b, {
    id: 'ge-0',
    faction: 'ge',
    x: 0,
    z: 400,
    objective: { x: 0, z: 0 },
    facing: Math.PI,
    seed: 12346
  });
  us.members.forEach((s, i) => {
    s.root.position.x = 40 + 2 * i;
    s.root.position.z = -60;
  });
  ge.members.forEach((s, i) => {
    s.root.position.x = 2 * i;
    s.root.position.z = 400;
  });
  b.time = 10;
  const E = r.BattleEngagement,
    M = r.BattleSoldierMind,
    S = r.SquadAI,
    C = r.BattleCoverPositions,
    s = us.members.find(m => m.role === 'rifleman');
  s.root.position.x = 4;
  s.root.position.z = -1.8;
  us.safePoint = { x: 4, z: -80 };
  const frames = [];
  function tick(sec) {
    for (let t = 0; t < sec - 1e-9; t += H.AI_TICK) {
      b.time += H.AI_TICK;
      M.tick(s, b);
      E.updateSoldier(s, b);
      H.stepMovement(b, s, H.AI_TICK);
      frames.push([
        +s.root.position.x.toFixed(4),
        +s.root.position.z.toFixed(4),
        s.eng.state,
        s.eng.fledPhase
      ]);
    }
  }
  tick(H.AI_TICK);
  M.of(s).temper = { flee: 0.9, freeze: 0, rage: 0 };
  const m = M.of(s);
  m.stress = m.pub = 0.9;
  m.at = b.time;
  const g = ge.members.find(x => x.role === 'rifleman');
  g.root.position.x = 0;
  g.root.position.z = 60;
  s.target = g;
  s.fireCooldown = 99;
  S.pin(s, b, 2);
  us.contact = { x: 0, z: 60, at: b.time, seenBy: s.id };
  tick(0.3);
  return {
    r,
    b,
    s,
    C,
    tick,
    fire: () => S.pin(s, b, 2),
    claim: () => C.current(s, b),
    hash: () => crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex')
  };
}

test('a broken man bolts to the slot beside him and goes to ground there (fails on main: he runs past it)', () => {
  const w = scenario('?stressAct=flee');
  assert.equal(w.s.eng.state, 'flee');
  assert.equal(w.s.eng.fledPhase, 'cover', 'cover first');
  assert.equal(w.s.eng.fleeCover.slotId, 'cover:0:5', 'the nearest sheltering slot, 1.7 m off');
  assert.equal(w.claim().kind, 'flee', 'claimed for his flee');
  for (let k = 0; k < 6; k++) {
    w.fire();
    w.tick(1);
  }
  assert.ok(dist(w.s.root.position, w.s.eng.fleeCover) <= 0.55, 'he is at the slot');
  assert.ok(w.s.eng.fleeCoverAt != null, 'arrived');
  assert.equal(w.s.prone, true, 'down');
  assert.ok(
    w.r.BattleObstacleField.coverPotentialAt(w.b.obstacles, w.s.root.position.x, w.s.root.position.z) <= 0.88
  );
  assert.equal(w.claim().kind, 'flee', 'the claim holds while he lies there');
});

test('under fire he stays down; in a lull after 4 s down he runs on to his refuge and lets the slot go', () => {
  const w = scenario('?stressAct=flee');
  for (let k = 0; k < 12; k++) {
    w.fire();
    w.tick(1);
  }
  assert.equal(w.s.eng.fledPhase, 'cover', 'still down after 12 s under fire');
  w.tick(6);
  assert.equal(w.s.eng.fledPhase, 'run', 'the lull sends him on');
  assert.equal(w.s.eng.fleeCover, null);
  assert.equal(w.claim(), null, 'the slot is free again');
  assert.ok(w.s.eng.refuge && dist(w.s.eng.refuge, { x: 4, z: -80 }) < 5, 'toward his refuge');
  w.tick(4);
  assert.ok(w.s.root.position.z < -5, 'running');
});

/* Kiro on 6851b694: tries the cover leg used must not carry into the refuge leg, or one no-headway interval on the
   way to the refuge would end the run short of it. */
test('the refuge leg starts with its own tries: a stalled moment on the way does not stop him short', () => {
  const w = scenario('?stressAct=flee');
  for (let k = 0; k < 5; k++) {
    w.fire();
    w.tick(1);
  }
  assert.ok(w.s.eng.fleeCoverAt != null, 'fixture: down at the slot');
  w.s.eng.refugeTries = 3; // as a cover leg that was stuck a while leaves it
  w.tick(5);
  assert.equal(w.s.eng.fledPhase, 'run', 'the lull sends him on');
  assert.equal(w.s.eng.refugeTries || 0, 0, 'with fresh tries');
  /* One no-headway interval (FLEE_REPICK, 4 s): held where he is, he must still be running, not waiting. */
  for (let t = 0; t < 4.5; t += H.AI_TICK) {
    const at = { x: w.s.root.position.x, z: w.s.root.position.z };
    w.tick(H.AI_TICK);
    w.s.root.position.x = at.x;
    w.s.root.position.z = at.z;
  }
  assert.equal(w.s.eng.fledPhase, 'run', 'still on his way');
  assert.notEqual(w.s.eng.refugeHere, true);
});

test('after 30 s down he runs on even under fire', () => {
  const w = scenario('?stressAct=flee');
  for (let k = 0; k < 40 && w.s.eng.fledPhase === 'cover'; k++) {
    w.fire();
    w.tick(1);
  }
  assert.equal(w.s.eng.fledPhase, 'run');
});

test('a slot toward the trouble is not taken: he runs as before', () => {
  const w = scenario('?stressAct=flee', { wallZ: 3.6 });
  assert.ok(
    w.C.candidates(w.s, w.b, { x: 0, z: 60 }, 6).length > 0,
    'fixture: there are candidates, all 1.8 m toward the trouble'
  );
  assert.equal(w.s.eng.fledPhase, 'run');
  assert.equal(w.s.eng.fleeCover || null, null);
});

test('?fleeToCover=0: he runs straight to his refuge', () => {
  const w = scenario('?stressAct=flee&fleeToCover=0');
  assert.equal(w.s.eng.fledPhase, 'run');
  assert.equal(w.claim(), null);
});

/* Same-seed: under ?fleeToCover=0 the staged run hashes as on main 0f712606 (also 67494d00), where the flag does not exist. Produced
   from 67494d00 and 0f712606 worktrees; never regenerate it from a newer head. */
test('same-seed equivalence: ?fleeToCover=0 is main 0f712606', () => {
  const w = scenario('?stressAct=flee&fleeToCover=0');
  for (let k = 0; k < 12; k++) {
    w.fire();
    w.tick(1);
  }
  w.tick(8);
  const h = w.hash();
  if (process.env.PRINT_FLEE_COVER_SNAPSHOT) log('SNAPSHOT ' + h);
  else assert.equal(h, '0ff178819ff72f0aa97dd05c90ff561401d583e544ae77de9bcce7c2fb20d5ef');
});

log('flee-to-cover-check: ' + n + ' passed');
