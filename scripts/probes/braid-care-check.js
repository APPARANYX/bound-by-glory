#!/usr/bin/env node
/* Offline contract fixtures for BRAID casualty care and the running estimate.
 * Run: node scripts/probes/braid-care-check.js
 * World fixtures freeze cognition (rt.tactics = null) and set intents by hand,
 * so each check isolates one world rule. No browser, CI or benchmark.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
const Terrain = require(path.join(root, 'braid', 'terrain.js'));
const Tactics = require(path.join(root, 'braid', 'tactics.js'));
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
// A US squad of six (m5 is its medic) and a GE squad of six, cognition frozen,
// the Germans moved far off unless a fixture needs them.
function fixture(opts) {
  const b = W.createBattle(
    Object.assign(
      { seed: 7, scenario: 'duel', squads: 1, enemySquads: 1, perSquad: 6, duration: 600 },
      opts || {}
    )
  );
  b.rt.tactics = null;
  const us = b.order.filter(id => id.startsWith('us-')).map(id => b.bodies[id]);
  const ge = b.order.filter(id => id.startsWith('ge-')).map(id => b.bodies[id]);
  us.forEach((m, k) => place(b, m, 100 + k * 6, 100));
  ge.forEach((m, k) => place(b, m, 100 + k * 6, 400));
  return { b, us, ge };
}
function place(b, m, x, z) {
  m.x = x;
  m.z = z;
  m.previous = null;
  b.rt.f.x[m.idx] = x;
  b.rt.f.z[m.idx] = z;
  b.rt.i.move[m.idx] = 0;
  b.rt.i.fire[m.idx] = 0;
}
function steps(b, n) {
  for (let k = 0; k < n; k++) b.step();
}
// Bleed a man to the threshold so the world puts him down, then set his bleeding.
function downMan(b, m, bleed) {
  m.hp = 20.04;
  m.bleedMajor = 0.5;
  for (let k = 0; k < 10 && !m.downed; k++) b.step();
  assert.equal(m.downed, true, 'fixture could not put ' + m.id + ' down');
  m.bleedMajor = bleed;
  m.bleedMinor = 0;
}

check('the last man of a full squad is an unarmed medic', () => {
  const { us } = fixture();
  assert.equal(us[5].role, 4);
  assert.equal(us[5].ammo, 0);
  assert.ok(us.slice(0, 5).every(m => m.role !== 4 && m.ammo > 0));
});

check('medicKit: a medic carries no rifle or ammunition: 6% quicker, and 115 hp', () => {
  const plain = fixture({ variety: false }).us,
    kit = plain[5],
    noKit = fixture({ variety: false, medicKit: false }).us[5];
  assert.equal(kit.maxHp, 115);
  assert.equal(kit.hp, 115);
  assert.ok(Math.abs(kit.speedMul - 1.06) < 1e-12 && Math.abs(kit.dashMul - 1.06) < 1e-12);
  assert.ok(
    plain.slice(0, 5).every(m => m.speedMul === 1 && m.maxHp === 100),
    'the others unchanged'
  );
  assert.equal(noKit.maxHp, 100, 'medicKit:false: as tough as a rifleman');
  assert.equal(noKit.speedMul, 1);
  // With variety the medic keeps his own build and adds the lighter load to it.
  const varied = fixture().us[5],
    same = fixture({ medicKit: false }).us[5];
  assert.ok(Math.abs(varied.speedMul / same.speedMul - 1.06) < 1e-9);
});

check('a man bled to 20 hp goes down: alive, out of the fight, not a target', () => {
  const { b, us, ge } = fixture();
  const man = us[2];
  downMan(b, man, 0.01);
  assert.equal(man.alive, true);
  assert.equal(b.rt.actionName[man.idx], 'down');
  assert.equal(b.rt.i.alive[man.idx], 0);
  assert.equal(b.summary().alive.us, 5, 'a man down is not counted as fighting');
  // A German at 30 m (beyond the 25 m finish-off range) with him in view and
  // an aimed intent: no shot leaves.
  const g = ge[0];
  place(b, g, man.x, man.z + 30);
  g.heading = Math.PI;
  b.rt.i.fire[g.idx] = 1;
  b.rt.i.target[g.idx] = man.idx;
  b.rt.i.hasAim[g.idx] = 1;
  b.rt.f.aimHeading[g.idx] = Math.PI;
  const shots = b.stats.shots;
  steps(b, 5);
  assert.equal(g.visible.has(man.idx), false, 'a man down is not perceived as a target');
  assert.equal(b.stats.shots, shots);
});

// A man down at 15 m in front of a German who has nobody standing in view.
function finishFixture(opts) {
  const { b, us, ge } = fixture(opts);
  const man = us[2],
    g = ge[0];
  downMan(b, man, 0.01);
  us.forEach(m => m !== man && place(b, m, 400, 400 + m.idx)); // the rest far off
  place(b, g, man.x, man.z + 15);
  g.heading = Math.PI;
  b.rt.f.aimHeading[g.idx] = Math.PI;
  b.rt.i.hasAim[g.idx] = 1;
  steps(b, 2);
  return { b, man, g };
}

check('finishOff: a German who sees a man down within 25 m, nobody standing, shoots him', () => {
  const { b, man, g } = finishFixture();
  assert.equal(g.downSeen, man.idx, 'he sees the man lying 15 m in front of him');
  assert.equal(b.rt.downEnemy[g.idx].sub, man.idx, 'the runtime is told');
  // Tactics: with no fighter in view he takes the man down as his aimed target.
  const c = Tactics.context(b.rt, g.idx);
  c.threat = null;
  Tactics.post(c);
  assert.equal(b.rt.i.fire[g.idx], 1);
  assert.equal(b.rt.i.target[g.idx], man.idx);
  // World: the aimed shot at him leaves.
  const shots = b.stats.shots;
  b.rt.i.fire[g.idx] = 1;
  b.rt.i.target[g.idx] = man.idx;
  steps(b, 5);
  assert.ok(b.stats.shots > shots, 'a shot left');
  // A medic does not.
  const medicC = Tactics.context(b.rt, g.idx);
  medicC.threat = null;
  medicC.role = Tactics.ROLE.medic;
  Tactics.post(medicC);
  assert.equal(b.rt.i.fire[g.idx], 0, 'a medic never takes a man down as a target');
});

check('finishOff: a fighter in view comes first', () => {
  const { b, man, g } = finishFixture();
  const c = Tactics.context(b.rt, g.idx);
  c.threat = { sub: 4, src: 0, seen: c.t, x: man.x + 3, z: man.z, d: 15.3, conf: 1 };
  Tactics.post(c);
  assert.equal(b.rt.i.target[g.idx], 4, 'he shoots the man on his feet');
});

check("finishOff:false: a man down is nobody's target", () => {
  const { b, man, g } = finishFixture({ finishOff: false });
  assert.equal(g.downSeen, -1);
  const c = Tactics.context(b.rt, g.idx);
  c.threat = null;
  Tactics.post(c);
  assert.equal(b.rt.i.fire[g.idx], 0);
  const shots = b.stats.shots;
  b.rt.i.fire[g.idx] = 1;
  b.rt.i.target[g.idx] = man.idx;
  steps(b, 5);
  assert.equal(b.stats.shots, shots, 'no shot at him');
});

check('a man down and not dressed dies of his wounds, credited to the enemy', () => {
  const { b, us } = fixture();
  const man = us[1];
  man.woundSide = 1;
  downMan(b, man, 4);
  const kills = b.stats.kills.ge;
  steps(b, 120); // 20 hp at half of 4 hp/s: 10 s
  assert.equal(man.alive, false);
  assert.equal(b.stats.care.diedOfWounds.us, 1);
  assert.equal(b.stats.kills.ge, kills + 1);
});

check('a medic beside a man down dresses him in 8 s; he gets up with half his strength', () => {
  const { b, us } = fixture();
  const man = us[1],
    medic = us[5];
  downMan(b, man, 0.05);
  place(b, medic, man.x + 1.3, man.z);
  b.rt.i.treat[medic.idx] = man.idx;
  steps(b, 78);
  assert.equal(man.downed, true, 'not before 8 s');
  steps(b, 3);
  assert.equal(man.downed, false, 'dressed, he is back on his feet');
  assert.ok(man.hp >= 50, 'half his strength back: hp ' + man.hp);
  assert.equal(man.bleedMajor + man.bleedMinor, 0);
  assert.equal(b.stats.care.saved.us, 1);
  assert.equal(b.stats.care.returned.us, 1);
  assert.equal(b.rt.i.alive[man.idx], 1, 'the runtime has him fighting again');
  assert.notEqual(b.rt.actionName[man.idx], 'down');
  assert.equal(b.summary().alive.us, 6, 'counted as fighting again');
  const hp = man.hp;
  steps(b, 50);
  assert.equal(man.hp, hp, 'a dressed man no longer bleeds');
  assert.equal(man.alive, true);
});

// A man down with a throw still pending from before he fell; a medic gets him up.
function getUp(opts) {
  const { b, us } = fixture(Object.assign({ variety: false }, opts));
  const man = us[1],
    medic = us[5],
    mate = us[3];
  downMan(b, man, 0.05);
  b.rt.i.throw[man.idx] = 1;
  b.rt.f.throwX[man.idx] = man.x;
  b.rt.f.throwZ[man.idx] = man.z + 25;
  b.rt.f.throwAt[man.idx] = 0;
  b.rt.i.stance[man.idx] = 0;
  b.rt.i.dragDone[mate.idx] = man.idx;
  const n = b.rt.f.grenades[man.idx];
  place(b, medic, man.x + 1.3, man.z);
  b.rt.i.treat[medic.idx] = man.idx;
  steps(b, 81);
  assert.equal(man.downed, false, 'fixture: he is up');
  steps(b, 5);
  return { b, man, mate, n };
}

check('getUpClean: a man back on his feet acts on nothing from before he fell', () => {
  const { b, man, mate, n } = getUp();
  assert.equal(b.rt.f.grenades[man.idx], n, 'the throw pending when he fell is not thrown');
  assert.equal(man.stance, 'prone', 'he starts where he lay, lying down');
  assert.equal(b.rt.i.dragDone[mate.idx], -1, 'dragFixes: whoever dragged him may drag him again');
});

check('getUpClean:false, dragFixes:false: the old stale intents', () => {
  const { b, man, mate, n } = getUp({ getUpClean: false, dragFixes: false });
  assert.ok(b.rt.f.grenades[man.idx] < n || man.stance !== 'prone', 'the stale throw or stance acts');
  assert.equal(b.rt.i.dragDone[mate.idx], man.idx);
});

check('recover:false: a dressed man is stabilised and stays down', () => {
  const { b, us } = fixture({ recover: false });
  const man = us[1],
    medic = us[5];
  downMan(b, man, 0.05);
  const hp0 = man.hp;
  place(b, medic, man.x + 1.3, man.z);
  b.rt.i.treat[medic.idx] = man.idx;
  steps(b, 81);
  assert.equal(man.stabilized, true);
  assert.equal(man.downed, true);
  assert.ok(man.hp <= hp0, 'no strength back');
  assert.equal(b.stats.care.saved.us, 1);
  assert.equal(b.stats.care.returned.us, 0);
  assert.equal(b.rt.i.alive[man.idx], 0);
  assert.equal(b.summary().alive.us, 5);
});

check('fewWindows: farmhouses have blind gable ends and sheds no windows; off restores every wall', () => {
  const few = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60 }).terrain,
    all = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60, fewWindows: false }).terrain;
  const sills = t => t.features.filter(f => f.type === 'sill').length;
  assert.equal(sills(few), 8, 'two farmhouses x 4 windows, sheds none');
  assert.equal(sills(all), 16);
  // A gable end of the west farmhouse (x 120 +/- 11) is one solid wall.
  const gable = few.features.filter(
    f => (f.type === 'sill' || f.type === 'bwall') && Math.abs(f.x - 109) < 0.6 && Math.abs(f.z - 250) < 7
  );
  assert.equal(gable.length, 1);
  assert.equal(gable[0].type, 'bwall');
  const cs = W.createBattle({ seed: 7, scenario: 'countryside', duration: 60 }).terrain.features,
    csAll = W.createBattle({ seed: 7, scenario: 'countryside', duration: 60, fewWindows: false }).terrain
      .features;
  assert.ok(
    cs.filter(f => f.type === 'sill').length * 2 < csAll.filter(f => f.type === 'sill').length,
    'countryside: under half the windows'
  );
});

check('house cover: windows from inside at their posts, solid walls outside only', () => {
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60 }),
    t = b.terrain,
    B = t.features.find(f => f.type === 'building' && f.x === 120);
  // A man 8 m south of the farmhouse, the threat 80 m north of it.
  const man = { id: 'probe', x: 120, z: 250 - B.hd - 8, stance: 'crouch' };
  const res = t.coverInfo(man, 120, 250 + 80, 30, 0, 1, {});
  const posts = res.spots.filter(s => s.post);
  assert.ok(posts.length > 0, 'window posts offered');
  posts.forEach(s => {
    assert.ok(
      Math.abs(s.x - B.x) < B.hw && Math.abs(s.z - B.z) < B.hd,
      'a post is inside: ' + s.x + ',' + s.z
    );
    assert.equal(s.stance, 'crouch', 'ducked below the sill');
    assert.ok(s.z > B.z, 'on the wall facing the threat');
  });
  assert.ok(res.spots[0].post, 'a post that sees the threat ranks first');
  assert.ok(
    res.spots.some(s => !s.post && s.bld == null && s.z < B.z - B.hd),
    'solid house wall cover outside, on the side away from the threat'
  );
  assert.ok(
    !res.spots.some(s => s.type === 'sill' && !s.post),
    'nobody is offered a place outside under a window'
  );
  // Inside, the only places are posts: nobody is sent to stand at a blank wall.
  const inside = { id: 'probe', x: B.x, z: B.z, stance: 'crouch' };
  for (const [tx, tz] of [
    [120, 330],
    [120, 170],
    [40, 250],
    [200, 250]
  ]) {
    const r = t.coverInfo(inside, tx, tz, 30, 0, 1, {});
    const blank = r.spots.filter(s => s.bld != null && !s.post);
    assert.equal(blank.length, 0, 'a room-side spot that is not a post: ' + JSON.stringify(blank[0]));
    assert.ok(
      r.spots.every(s => s.bld != null || !(Math.abs(s.x - B.x) < B.hw && Math.abs(s.z - B.z) < B.hd)),
      'every spot inside the walls belongs to the house'
    );
  }
  const outside = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60, indoors: false }).terrain;
  const res2 = outside.coverInfo(man, 120, 250 + 80, 30, 0, 1, {});
  assert.ok(!res2.spots.some(s => s.post), 'indoors:false: no posts');
  const walls = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60, postsOnly: false }).terrain;
  assert.ok(
    walls.coverInfo(inside, 120, 330, 30, 0, 1, {}).spots.some(s => s.bld != null && !s.post),
    'postsOnly:false: the room side of a blank wall is cover again'
  );
});

check('a man fights out of a house only at a window post; ducked there he is hidden', () => {
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60 }),
    t = b.terrain,
    B = t.features.find(f => f.type === 'building' && f.x === 120),
    w = B.posts.find(p => p.kind === 'window' && p.nz < -0.5),
    out = { x: w.x, z: w.z - 40 },
    back = { x: w.x, z: w.z + 3 };
  assert.equal(b.los(w.x, w.z, out.x, out.z, 'stand', 'stand'), true, 'standing at the post he sees out');
  assert.equal(b.los(out.x, out.z, w.x, w.z, 'stand', 'stand'), true, 'and is seen');
  assert.equal(b.los(w.x, w.z, out.x, out.z, 'crouch', 'stand'), false, 'ducked below the sill: hidden');
  assert.equal(
    b.los(back.x, back.z, out.x, out.z, 'stand', 'stand'),
    false,
    '3 m back in the room: no sight out'
  );
  assert.equal(b.los(out.x, out.z, back.x, back.z, 'stand', 'stand'), false, 'nor in');
  const side = t.windowCover(w.x, w.z, out.x, out.z);
  assert.ok(side, 'a wall beside the window');
  assert.ok(
    Math.hypot(side.x - w.x, side.z - w.z) < 2.5 && t.buildingAt(side.x, side.z) === B,
    'next to it, inside'
  );
  assert.equal(b.los(side.x, side.z, out.x, out.z, 'stand', 'stand'), false, "out of the threat's sight");
  const old = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60, windowPosts: false });
  assert.equal(
    old.los(back.x, back.z, out.x, out.z, 'stand', 'stand'),
    true,
    'windowPosts:false: anywhere in the room'
  );
  assert.equal(
    old.terrain.eye(w.x, w.z, 'crouch'),
    1.05,
    'windowPosts:false: crouched he shows over the sill'
  );
});

check('selfAid: a bleeding medic is his own casualty and dresses his wound in 6 s, with 20 hp back', () => {
  const { b, us } = fixture({ variety: false });
  const medic = us[5];
  medic.hp = 70;
  medic.bleedMajor = 0.3;
  medic.woundAt = b.time;
  steps(b, 2);
  assert.equal(b.rt.i.casSub[medic.idx], medic.idx, 'he is his own casualty');
  b.rt.i.treat[medic.idx] = medic.idx;
  const hp0 = medic.hp;
  steps(b, 58);
  assert.ok(medic.bleedMajor > 0, 'not before 6 s');
  steps(b, 3);
  assert.equal(medic.bleedMajor + medic.bleedMinor, 0, 'bleeding stopped');
  assert.ok(medic.hp > hp0 + 15 && medic.hp <= 115, 'hp ' + hp0.toFixed(1) + ' -> ' + medic.hp.toFixed(1));
  assert.equal(b.stats.care.selfAid, 1);
  // Bleeding badly, he dresses himself before a man down; lightly, after him.
  const Brk = Tactics.tables[0].find(a => a.id === 'treat');
  const c = Tactics.context(b.rt, medic.idx);
  c.casualty = { sub: medic.idx, x: medic.x, z: medic.z, downed: false, hurt: false, bleed: 0.3, d: 0 };
  c.underFire = true;
  assert.equal(Brk.when(c), true, 'under fire, bleeding badly: he still dresses it');
  assert.ok(Brk.score(c) > 1.15, 'ahead of a man down');
  c.casualty.bleed = 0.08;
  assert.equal(Brk.when(c), false, 'a light wound waits for a quiet moment');
});

check('selfAid:false: a medic is never his own casualty', () => {
  const { b, us } = fixture({ variety: false, selfAid: false });
  const medic = us[5];
  medic.hp = 70;
  medic.bleedMajor = 0.3;
  steps(b, 2);
  assert.notEqual(b.rt.i.casSub[medic.idx], medic.idx);
});

check("patchUp: a man hurt but not bleeding is the medic's; his dressing gives him 20 hp", () => {
  const { b, us } = fixture({ variety: false });
  const man = us[2],
    medic = us[5];
  man.hp = 60;
  man.woundAt = b.time;
  place(b, medic, man.x + 1.3, man.z);
  steps(b, 2);
  assert.equal(b.rt.i.casSub[medic.idx], man.idx);
  assert.equal(b.rt.i.casHurt[medic.idx], 1, 'on his feet, a wound to dress, not bleeding');
  b.rt.i.treat[medic.idx] = man.idx;
  steps(b, 52);
  assert.equal(man.hp, 80, 'hp 60 -> 80');
  assert.equal(b.stats.care.patched, 1);
  steps(b, 5);
  assert.notEqual(b.rt.i.casSub[medic.idx], man.idx, 'a dressed wound is dressed once');
  // A man whose wound left him most of his strength is left alone.
  const { b: b2, us: us2 } = fixture({ variety: false });
  us2[2].hp = 85;
  us2[2].woundAt = b2.time;
  place(b2, us2[5], us2[2].x + 1.3, us2[2].z);
  steps(b2, 2);
  assert.notEqual(b2.rt.i.casSub[us2[5].idx], us2[2].idx, 'at 85 hp he is not hurt enough');
});

check('patchUp:false: only a bleeding man on his feet is dressed, and he gets nothing beyond 50 hp', () => {
  const { b, us } = fixture({ variety: false, patchUp: false });
  const man = us[2],
    medic = us[5];
  man.hp = 60;
  man.woundAt = b.time;
  place(b, medic, man.x + 1.3, man.z);
  steps(b, 2);
  assert.notEqual(b.rt.i.casSub[medic.idx], man.idx, 'hurt but not bleeding: not a casualty');
  man.bleedMajor = 0.2;
  steps(b, 2);
  assert.equal(b.rt.i.casSub[medic.idx], man.idx);
  const hp0 = man.hp;
  // Kept beside him as the treat action does (the old interval push drifts them apart).
  for (let k = 0; k < 52; k++) {
    place(b, medic, man.x + 1.3, man.z);
    b.rt.i.treat[medic.idx] = man.idx;
    b.step();
  }
  assert.equal(man.bleedMajor, 0);
  assert.ok(man.hp <= hp0, 'no hp back');
});

check(
  'patchUp keeps a still medic beside the man he dresses; patchUp:false lets the interval push part them',
  () => {
    const run = opts => {
      const { b, us } = fixture(Object.assign({ variety: false }, opts));
      const man = us[2],
        medic = us[5];
      man.hp = 60;
      man.bleedMajor = 0.2;
      man.woundAt = b.time;
      place(b, medic, man.x + 1.3, man.z);
      for (let k = 0; k < 60; k++) {
        b.rt.i.treat[medic.idx] = man.idx;
        b.step();
      }
      return { done: man.bleedMajor === 0, d: Math.hypot(medic.x - man.x, medic.z - man.z) };
    };
    const on = run(),
      off = run({ patchUp: false });
    assert.ok(on.done && on.d <= 1.6, 'dressed: ' + JSON.stringify(on));
    assert.ok(!off.done && off.d > 1.6, 'drifted apart, not dressed: ' + JSON.stringify(off));
  }
);

check('a medic too far away, or moving, does not treat', () => {
  const { b, us } = fixture();
  const man = us[1],
    medic = us[5];
  downMan(b, man, 0.05);
  place(b, medic, man.x + 3, man.z);
  b.rt.i.treat[medic.idx] = man.idx;
  steps(b, 100);
  assert.equal(man.stabilized, false);
  assert.ok(!(man.treatT > 0));
});

check('a dragged man moves only by legal steps, and never through a wall', () => {
  const { b, us } = fixture();
  const man = us[1],
    drag = us[3];
  // A concrete wall 3 m east of the line the dragger walks along.
  b.terrain.features.push({ type: 'cwall', x: 106, z: 120, hw: 0.4, hd: 12, a: 0, h: 2 });
  downMan(b, man, 0.02);
  place(b, drag, man.x, man.z + 1.2);
  b.rt.i.drag[drag.idx] = man.idx;
  b.rt.i.move[drag.idx] = 1;
  b.rt.i.moveMode[drag.idx] = 1;
  b.rt.f.intentX[drag.idx] = man.x + 12; // across the wall: he must go round
  b.rt.f.intentZ[drag.idx] = man.z + 20;
  let moved = 0;
  for (let k = 0; k < 250; k++) {
    const px = man.x,
      pz = man.z;
    b.step();
    const step = Math.hypot(man.x - px, man.z - pz);
    moved += step;
    assert.ok(step <= 0.47 + 1e-9, 'casualty step ' + step);
    assert.ok(b.terrain.free(man.x, man.z, 0.6), 'casualty inside a solid');
    assert.ok(!b.terrain.segmentBlocked(px, pz, man.x, man.z, 0), 'casualty crossed a wall');
    if (drag.dragging) assert.ok(Math.hypot(drag.x - man.x, drag.z - man.z) < 2.4);
  }
  assert.ok(moved > 3, 'he was actually dragged (' + moved.toFixed(2) + ' m)');
  assert.ok(b.stats.care.drags >= 1);
  const dragSpeed = Math.hypot(drag.x - drag.previous.x, drag.z - drag.previous.z) / b.dt;
  assert.ok(dragSpeed <= 0.9 + 1e-6, 'dragger held to 0.9 m/s');
});

check('a medic never fires', () => {
  const { b, us, ge } = fixture();
  const medic = us[5],
    g = ge[0];
  place(b, g, medic.x, medic.z + 40);
  medic.heading = 0;
  b.rt.i.fire[medic.idx] = 1;
  b.rt.i.target[medic.idx] = g.idx;
  b.rt.i.hasAim[medic.idx] = 1;
  steps(b, 30);
  assert.equal(b.stats.shots, 0);
});

// A medic 10 m from a man down, with the stress of heavy fire.
function nerve(opts) {
  const { b, us } = fixture(opts);
  const man = us[1],
    medic = us[5];
  downMan(b, man, 0.05);
  place(b, medic, man.x + 10, man.z);
  steps(b, 2);
  assert.equal(b.rt.i.casSub[medic.idx], man.idx, 'the medic knows of him');
  const c = Tactics.context(b.rt, medic.idx);
  c.stress = 0.99;
  return { c, brk: Tactics.tables[0].find(a => a.id === 'break') };
}

check('medicNerve: with a man down within 25 m a medic does not break from fear, only from his wound', () => {
  const { c, brk } = nerve();
  assert.equal(c.casualty && c.casualty.downed, true);
  assert.equal(brk.when(c), false, 'stress 0.99: he keeps going');
  c.hp = c.doctrine.breakHp - 1;
  assert.equal(brk.when(c), true, 'badly hit: he goes to ground');
  c.hp = 100;
  c.casualty.d = 30;
  assert.equal(brk.when(c), true, 'nobody down within 25 m: he breaks as before');
});

check('medicNerve:false: a medic breaks under fire near the wounded', () => {
  const { c, brk } = nerve({ medicNerve: false });
  assert.equal(brk.when(c), true);
});

// A medic 12 m from a man down who lies in the open, a German 60 m south of him.
function screenFixture(opts) {
  const { b, us, ge } = fixture(Object.assign({ variety: false }, opts));
  const man = us[1],
    medic = us[5],
    g = ge[0];
  downMan(b, man, 0.02);
  place(b, medic, man.x - 12, man.z);
  place(b, g, man.x, man.z - 60);
  steps(b, 2);
  b.rt.f.smokeAt[medic.idx] = 0; // past his first-throw delay
  b.rt.actionName[medic.idx] = 'treat';
  const c = Tactics.context(b.rt, medic.idx);
  c.contact = true;
  c.threat = { sub: g.idx, src: 0, seen: c.t, x: g.x, z: g.z, d: 61, conf: 1 };
  return { b, man, medic, g, c };
}

check("medicSmoke: a medic carries two smoke grenades and screens a man down in the enemy's sight", () => {
  const { b, man, medic, g, c } = screenFixture();
  assert.equal(b.rt.f.smokes[medic.idx], 2);
  assert.ok(b.rt.adapter.exposure(man.x, man.z, [g]) > 0, 'fixture: the man lies in the open');
  Tactics.post(c);
  assert.equal(b.rt.i.smoke[medic.idx], 1);
  assert.deepEqual(b.rt.smokeIntents[medic.idx], { screen: true });
  const sx = b.rt.f.smokeX[medic.idx],
    sz = b.rt.f.smokeZ[medic.idx];
  assert.ok(Math.abs(Math.hypot(sx - man.x, sz - man.z) - 7) < 1e-6, '7 m out from the man');
  assert.ok(sz < man.z, 'toward the enemy');
  // The world throws it even though his squad smoked 3 s ago; the squad's timing is left alone.
  const sq = b.rt.i.parent[medic.idx];
  b.rt.f.squadSmokeAt[sq] = b.time - 3;
  const squadAt = b.rt.f.squadSmokeAt[sq];
  b.step();
  assert.equal(b.stats.care.screens, 1);
  assert.equal(b.rt.f.smokes[medic.idx], 1);
  assert.equal(b.rt.f.squadSmokeAt[sq], squadAt);
  steps(b, 80);
  assert.ok(b.rt.adapter.screened(g.x, g.z, man.x, man.z), 'the cloud stands between them');
  // Screened, he no longer waits for a lull.
  const c2 = Tactics.context(b.rt, medic.idx);
  c2.contact = true;
  c2.underFire = true;
  c2.threat = c.threat;
  b.rt.actionName[medic.idx] = 'treat';
  Tactics.post(c2);
  assert.equal(b.rt.i.smoke[medic.idx], 0, 'nothing more to screen');
});

check('medicSmoke:false: a medic carries no smoke', () => {
  const { b, medic, c } = screenFixture({ medicSmoke: false });
  assert.equal(b.rt.f.smokes[medic.idx], 0);
  Tactics.post(c);
  assert.equal(b.rt.i.smoke[medic.idx], 0);
});

/* Open ground with one wall, 36 m long, the enemy 60 m north of it. The
   medic is 4 m beyond its west end, the man down 4 m beyond its east end,
   both on the enemy's side: the straight way between them is in his sight,
   a lane behind the wall is not. */
const R = { mx: 308, mz: 360, gx: 352, gz: 360, ex: 330, ez: 420 };
function routeFixture(opts) {
  const { b, us, ge } = fixture(Object.assign({ variety: false }, opts));
  b.terrain.features.push({ type: 'cwall', x: 330, z: 356, hw: 18, hd: 0.4, a: 0, h: 2 });
  const medic = us[5],
    g = ge[0];
  place(b, medic, R.mx, R.mz);
  place(b, g, R.ex, R.ez);
  medic.heading = Math.PI / 2;
  return { b, medic, g, enemy: [{ x: R.ex, z: R.ez }] };
}
// Share of a way, by length, in the enemy's sight of a crouched man.
function seenShare(b, pts) {
  let seen = 0,
    n = 0;
  for (let k = 1; k < pts.length; k++) {
    const L = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z),
      m = Math.max(1, Math.ceil(L / 0.5));
    for (let q = 0; q < m; q++) {
      const x = pts[k - 1].x + ((pts[k].x - pts[k - 1].x) * q) / m,
        z = pts[k - 1].z + ((pts[k].z - pts[k - 1].z) * q) / m;
      n++;
      if (b.los(R.ex, R.ez, x, z, 'stand', 'crouch')) seen++;
    }
  }
  return seen / n;
}
function wayLength(pts) {
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
  return L;
}

check("medicRoute: the planner goes round behind cover rather than across the enemy's sight", () => {
  const { b } = routeFixture();
  assert.ok(b.los(R.ex, R.ez, 330, 360, 'stand', 'crouch'), 'fixture: the straight way is seen');
  assert.ok(!b.los(R.ex, R.ez, 330, 352, 'stand', 'crouch'), 'fixture: the lane behind the wall is not');
  const exposed = (x, z) => b.los(R.ex, R.ez, x, z, 'stand', 'crouch');
  const start = [{ x: R.mx, z: R.mz }],
    plain = start.concat(b.terrain.path(R.mx, R.mz, R.gx, R.gz, 12000)),
    safe = start.concat(b.terrain.path(R.mx, R.mz, R.gx, R.gz, 6000, { weight: 3, exposed }));
  assert.ok(seenShare(b, plain) > 0.95, 'the plain way is in sight: ' + seenShare(b, plain).toFixed(2));
  assert.ok(seenShare(b, safe) < 0.4, 'the safe way mostly is not: ' + seenShare(b, safe).toFixed(2));
  assert.ok(
    wayLength(safe) < wayLength(plain) * 1.6,
    'and not much longer: ' + wayLength(safe).toFixed(1) + ' m'
  );
});

check(
  'medicRoute: a medic asked to keep out of sight takes that way; medicRoute:false the direct one',
  () => {
    const run = opts => {
      const { b, medic, enemy } = routeFixture(opts);
      let seen = 0,
        n = 0;
      for (let k = 0; k < 400 && Math.hypot(medic.x - R.gx, medic.z - R.gz) > 1.5; k++) {
        b.rt.move(medic.idx, R.gx, R.gz, 'dash');
        b.rt.i.stance[medic.idx] = 1;
        b.rt.avoid(medic.idx, enemy);
        b.step();
        n++;
        if (b.los(R.ex, R.ez, medic.x, medic.z, 'stand', 'crouch')) seen++;
      }
      return {
        seen: seen / n,
        there: Math.hypot(medic.x - R.gx, medic.z - R.gz) <= 1.5,
        routes: b.stats.care.safeRoutes
      };
    };
    const on = run(),
      off = run({ medicRoute: false });
    assert.ok(on.there && off.there, 'both get there: ' + on.there + ' ' + off.there);
    assert.ok(on.routes >= 1 && off.routes === 0);
    assert.ok(
      on.seen < 0.4 && off.seen > 0.9,
      'in sight: ' + on.seen.toFixed(2) + ' vs ' + off.seen.toFixed(2)
    );
  }
);

check('care:false restores the old model: no medic, no bleeding, 20 hp is dead', () => {
  const { b, us } = fixture({ care: false });
  assert.ok(us.every(m => m.role !== 4));
  const live = W.createBattle({ seed: 3, scenario: 'meeting', duration: 300, care: false });
  while (!live.ended) live.step();
  assert.equal(live.stats.care.downed.us + live.stats.care.downed.ge, 0);
  assert.ok(live.stats.kills.us + live.stats.kills.ge > 0);
  assert.ok(
    live.bodyList(null, false).every(m => !m.downed && m.bleedMajor === 0 && m.bleedMinor === 0),
    'nobody bleeds without care'
  );
});

check('firing positions are hidden when down and see the threat when up', () => {
  const b = W.createBattle({ seed: 42, scenario: 'countryside', duration: 1 }),
    T = b.terrain;
  let n = 0,
    s = 1;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 400; k++) {
    const body = { id: 'probe', x: 100 + r() * 1000, z: 100 + r() * 1000, stance: 'crouch' };
    const a = r() * 6.283,
      tx = body.x + Math.sin(a) * (40 + r() * 60),
      tz = body.z + Math.cos(a) * (40 + r() * 60);
    const res = T.coverInfo(body, tx, tz, 25, Math.sin(a), Math.cos(a), { near: true, fire: true });
    for (const sp of res.spots) {
      n++;
      assert.equal(T.los(sp.x, sp.z, tx, tz, T.eye(sp.x, sp.z, sp.stance), 1.55), false, 'visible when down');
      assert.equal(T.los(sp.x, sp.z, tx, tz, T.eye(sp.x, sp.z, sp.fire), 1.55), true, 'blind when up');
    }
  }
  assert.ok(n > 50, 'enough positions sampled (' + n + ')');
});

check('estimate:false: no running estimate, no repositions, no culmination', () => {
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 300, estimate: false });
  while (!b.ended) b.step();
  assert.equal(b.rt.metrics.displacements + b.rt.metrics.estimateReplans + b.rt.metrics.culminations, 0);
  assert.equal(b.rt.stats.byAction.estimate || 0, 0);
});

check('the running estimate repositions a man at most once in 20 s', () => {
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 600 }),
    last = Object.create(null);
  let moves = 0;
  while (!b.ended) {
    const n0 = b.rt.traces.length;
    b.step();
    for (const tr of b.rt.traces.slice(Math.max(0, n0 - 1))) {
      if (tr._c || tr.action !== 'estimate' || !/^reposition/.test(tr.why)) continue;
      tr._c = 1;
      moves++;
      if (last[tr.id] != null)
        assert.ok(tr.t - last[tr.id] >= 20 - 1e-6, tr.id + ' repositioned twice in 20 s');
      last[tr.id] = tr.t;
    }
  }
  assert.ok(moves > 0, 'repositions happen in a real battle');
});

console.log(failed + ' care contract failures');
process.exitCode = failed ? 1 : 0;
