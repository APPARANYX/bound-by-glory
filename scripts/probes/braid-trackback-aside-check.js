#!/usr/bin/env node
/* Paired fixture for trackBackAside (#905 7815443828, Ivan's soldier-AI audit): on the attack, seen but not
 * under fire, a man who has just made 12 m picks cover level with where he started but 12 m to one side.
 * Before the fix trackBack (undoesGround) judged only the distance from his old place, so he dashed back
 * over his own ground: the to and fro of the frozen men in the stuck audit. On: he drops where he is, as
 * trackBack does for cover straight back. Edge cases keep the old behaviour.
 *   node scripts/probes/braid-trackback-aside-check.js          (this tree)
 *   BRAID_ROOT=<tree> node scripts/probes/braid-trackback-aside-check.js
 * Cognition frozen (rt.tactics = null); the cover action run on hand-built contexts, as braid-phase2-check.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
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
const cover = Tactics.tables[0].find(a => a.id === 'cover');
const CRATER = { x: 250, z: 170 }; // the duel map's crater: the only cover near him

/* He stands at `now`, came from `from` 7 s ago (half way 3 s ago); the cover action picks a spot.
   Returns { move, x, z, dropped }: whether he moves and where to. */
function run(o) {
  const b = W.createBattle(
    Object.assign({ seed: 7, scenario: 'duel', duration: 600, variety: false }, o.opts)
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
  for (let k = 0; k < 30; k++) b.step();
  const man = all.find(m => m.side === 0 && m.role === 0);
  man.x = o.now.x;
  man.z = o.now.z;
  man.heading = 0;
  b.rt.f.x[man.idx] = o.now.x;
  b.rt.f.z[man.idx] = o.now.z;
  b.rt.trail = [];
  b.rt.trail[man.idx] = [
    { t: b.time - 7, x: o.from.x, z: o.from.z },
    { t: b.time - 3, x: (o.from.x + o.now.x) / 2, z: (o.from.z + o.now.z) / 2 }
  ];
  b.rt.f.coverSetAt[man.idx] = 0;
  b.rt.i.move[man.idx] = 0;
  const c = Object.assign(
    Tactics.context(b.rt, man.idx),
    {
      contact: true,
      underFire: false,
      // His task's line of attack is east: along it the crater is level or ahead, so the task rule never fires.
      task: { roleCode: o.task == null ? 1 : o.task, x: 400, z: o.now.z, dx: 1, dz: 0 },
      threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
      threatDist: 60
    },
    o.extra
  );
  cover.run(c);
  const i = man.idx;
  return {
    move: b.rt.i.move[i],
    x: b.rt.f.coverX[i],
    z: b.rt.f.coverZ[i],
    set: b.rt.f.coverSetAt[i] > 0
  };
}
const nearCrater = r => Math.hypot(r.x - CRATER.x, r.z - CRATER.z) < 3;
// The audit's shape: he walked 12 m north from (238, 170); the crater is level with that start, 12 m east.
const ASIDE = { from: { x: 238, z: 170 }, now: { x: 238, z: 182 } };

check('fixture: cover level with where he started, off to one side: he drops where he is', () => {
  const r = run(ASIDE);
  assert.equal(r.move, 0, 'he does not run back (move ' + r.move + ', spot ' + r.x + ',' + r.z + ')');
});
check('trackBackAside:false: he runs back to the crater, as before', () => {
  const r = run(Object.assign({ opts: { trackBackAside: false } }, ASIDE));
  assert.equal(r.move, 1, 'he runs');
  assert.ok(nearCrater(r), 'to the crater (' + r.x + ',' + r.z + ')');
});
check('trackBack:false turns this off too (trackBackAside is part of trackBack)', () => {
  assert.equal(run(Object.assign({ opts: { trackBack: false } }, ASIDE)).move, 1);
});
check('edge: under fire, any cover will do: he runs to the crater', () => {
  const r = run(Object.assign({ extra: { underFire: true } }, ASIDE));
  assert.equal(r.move, 1);
  assert.ok(nearCrater(r));
});
check('edge: badly hurt (hp 40): he runs to the crater', () => {
  assert.equal(run(Object.assign({ extra: { hp: 40 } }, ASIDE)).move, 1);
});
check('edge: withdrawing: back is the way he is going, he runs', () => {
  assert.equal(run(Object.assign({ task: Tactics.TASK.withdraw }, ASIDE)).move, 1);
});
check('edge: cover beside him (no turn back): he runs to it', () => {
  // Walked 12 m north from (238, 158) to (238, 170): the crater is 12 m due east, level with him.
  const r = run({ from: { x: 238, z: 158 }, now: { x: 238, z: 170 } });
  assert.equal(r.move, 1);
  assert.ok(nearCrater(r));
});
check('edge: cover behind but well to the side (turn under ~114 deg): he runs to it', () => {
  // Walked 8 m north from (226, 167) to (226, 175): the crater is 5 m back but 24 m east (about 102 deg).
  const r = run({ from: { x: 226, z: 167 }, now: { x: 226, z: 175 } });
  assert.equal(r.move, 1);
  assert.ok(nearCrater(r));
});
check('edge: he made under 4 m: no track to undo, he runs', () => {
  const r = run({ from: { x: 238, z: 179 }, now: { x: 238, z: 182 } });
  assert.equal(r.move, 1);
  assert.ok(nearCrater(r));
});
check('unchanged: cover straight back on his track still drops him (trackBack as before)', () => {
  assert.equal(run({ from: { x: 250, z: 166 }, now: { x: 250, z: 182 } }).move, 0);
});

console.log(failed ? failed + ' trackBackAside failures' : '0 trackBackAside failures');
process.exitCode = failed ? 1 : 0;
