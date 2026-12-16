#!/usr/bin/env node
/* playerGait checks (#905 7738715061 item 2), on fixed clocks.
 *
 * 1. The Run gesture (braid/run-gesture.js): hold runs, tap then hold within 300 ms sprints; repeat presses,
 *    late presses, long first presses, release, cancel and a new soldier all behave.
 * 2. Exhaustion, in a real battle with a played man: holding a sprint until blown settles to one gait (run) at a
 *    stable speed, instead of flipping sprint / jog every few ticks as the old Run did; he sprints again only
 *    from a fresh tap-and-hold with his breath back. The old behaviour is measured too, to show the flip.
 * 3. No input, no change: a battle with no played man is tick-identical with the gesture module loaded.
 *
 *   node scripts/probes/braid-run-gesture-check.js
 */
'use strict';
var path = require('path'),
  assert = require('node:assert/strict');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
var G = require(path.join(root, 'braid', 'run-gesture.js'));
var W = require(path.join(root, 'braid', 'world.js'));
var failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}

check('hold Run runs; release is idle', () => {
  var g = G.create();
  assert.equal(g.press(0), 'run');
  assert.equal(g.state(), 'run');
  assert.equal(g.release(1000), 'idle');
  assert.equal(g.gait(1, false), 'walk');
});
check('tap, then press and hold within 300 ms, sprints', () => {
  var g = G.create();
  g.press(0);
  g.release(120); // a tap
  assert.equal(g.press(380), 'sprint'); // 260 ms after the tap
  assert.equal(g.gait(1, false), 'sprint');
});
check('the second press 350 ms after the tap only runs', () => {
  var g = G.create();
  g.press(0);
  g.release(120);
  assert.equal(g.press(470), 'run');
});
check('a long first press (300 ms) is not a tap', () => {
  var g = G.create();
  g.press(0);
  g.release(300);
  assert.equal(g.press(400), 'run');
});
check('key repeat (press with no release) is not an edge', () => {
  var g = G.create();
  g.press(0);
  g.press(40);
  g.press(80);
  g.release(120);
  assert.equal(g.press(300), 'sprint', 'the repeats were one press, so this was a tap and a hold');
});
check('a sprint press does not arm the next one; tap tap tap does not chain', () => {
  var g = G.create();
  g.press(0);
  g.release(100); // tap
  g.press(200); // sprint press
  g.release(260); // short, but it was the sprint press
  assert.equal(g.press(400), 'run');
});
check('cancel (focus loss, pointer lock lost) clears the hold and the armed tap', () => {
  var g = G.create();
  g.press(0);
  g.release(100);
  g.cancel();
  assert.equal(g.press(200), 'run');
  g.cancel();
  assert.equal(g.state(), 'idle');
  assert.equal(g.held(), false);
});
check('a new soldier starts with a new gesture (nothing carries over)', () => {
  var a = G.create();
  a.press(0);
  a.release(100);
  var b = G.create();
  assert.equal(b.press(200), 'run');
});
check('steadying aim walks, whatever Run says', () => {
  var g = G.create();
  g.press(0);
  g.release(100);
  g.press(200);
  assert.equal(g.gait(1, true), 'walk');
});
check('blown: a held sprint settles to run, and only a fresh tap-and-hold after REARM sprints again', () => {
  var g = G.create();
  g.press(0);
  g.release(100);
  g.press(200);
  assert.equal(g.gait(0.5, false), 'sprint');
  assert.equal(g.gait(0.01, false), 'run');
  assert.equal(g.gait(0.5, false), 'run', 'still held: stays a run with his breath back');
  g.release(5000);
  g.press(5100);
  g.release(5200);
  g.press(5300); // fresh tap-and-hold
  assert.equal(g.gait(0.2, false), 'run', 'not yet rearmed');
  g.release(6000);
  g.press(6100);
  g.release(6200);
  g.press(6300);
  assert.equal(g.gait(0.4, false), 'sprint', 'rearmed');
});

/* A played man on open ground, driven tick by tick as mobile.js does, Run pressed on a fixed clock. */
function drive(useGesture, seconds) {
  var b = W.createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 1,
    enemySquads: 1,
    duration: 600,
    variety: false
  });
  b.rt.tactics = null;
  for (var k = 0; k < 5; k++) b.step();
  var id = b.order.find(x => b.bodies[x].side === 0 && b.bodies[x].alive),
    m = b.bodies[id];
  b.rt.possess(m.idx);
  var g = G.create(),
    held = false,
    log = [];
  for (var t = 0; t < seconds * 10; t++) {
    var ms = t * 100;
    // Tap at 0-100 ms, then hold from 200 ms to the end: a sprint gesture.
    var down = ms < 100 || ms >= 200;
    var mode;
    if (useGesture) {
      if (down && !held) g.press(ms);
      else if (!down && held) g.release(ms);
      held = down;
      var gait = g.gait(m.stamina, false);
      mode = gait === 'sprint' ? 'dash' : gait === 'run' ? 'walk' : 'slow';
    } else mode = down ? 'dash' : 'walk'; // the old Run
    b.rt.playerInput({
      move: { x: m.x + 40, z: m.z, mode: mode },
      aim: null,
      stance: 0,
      fire: 0,
      treat: -1,
      drag: -1
    });
    var x0 = m.x,
      z0 = m.z;
    b.step();
    log.push({ t: ms, v: Math.hypot(m.x - x0, m.z - z0) / 0.1, gait: m.gait, st: m.stamina });
  }
  return log;
}
function flips(log, from) {
  var n = 0;
  for (var i = from + 1; i < log.length; i++) if (log[i].gait !== log[i - 1].gait) n++;
  return n;
}
check('exhaustion: the old Run flips gait at the edge of breath; playerGait settles to one gait', () => {
  var oldLog = drive(false, 20),
    newLog = drive(true, 20);
  var blownAt = newLog.findIndex(r => r.gait === 'run' && r.t > 300);
  assert.ok(blownAt > 0, 'he is blown within 20 s');
  var oldFlips = flips(oldLog, blownAt),
    newFlips = flips(newLog, blownAt);
  console.log(
    '  sprint lasted ' +
      (blownAt / 10).toFixed(1) +
      ' s; after it, gait changes: old Run ' +
      oldFlips +
      ', playerGait ' +
      newFlips
  );
  assert.ok(oldFlips >= 4, 'the old Run flips sprint / blown repeatedly (the bug)');
  assert.equal(newFlips, 0, 'playerGait holds one gait after exhaustion');
  var after = newLog.slice(blownAt + 3).map(r => r.v);
  var spread = Math.max.apply(null, after) - Math.min.apply(null, after);
  assert.ok(spread < 0.5, 'a stable pace after exhaustion (spread ' + spread.toFixed(2) + ' m/s)');
  assert.ok(newLog[newLog.length - 1].st > newLog[blownAt].st, 'he gets his breath back running');
});
check('walk, run and sprint keep their paces (1.5, 2.8, 4.7 m/s on open ground)', () => {
  var got = {};
  ['slow', 'walk', 'dash'].forEach(mode => {
    var b = W.createBattle({
      scenario: 'open-cover',
      seed: 7,
      squads: 1,
      enemySquads: 1,
      duration: 600,
      variety: false
    });
    b.rt.tactics = null;
    for (var k = 0; k < 5; k++) b.step();
    var id = b.order.find(x => b.bodies[x].side === 0 && b.bodies[x].alive),
      m = b.bodies[id],
      v = [];
    b.rt.possess(m.idx);
    for (var t = 0; t < 12; t++) {
      b.rt.playerInput({
        move: { x: m.x + 40, z: m.z, mode: mode },
        aim: null,
        stance: 0,
        fire: 0,
        treat: -1,
        drag: -1
      });
      var x0 = m.x,
        z0 = m.z;
      b.step();
      if (t > 5) v.push(Math.hypot(m.x - x0, m.z - z0) / 0.1);
    }
    got[mode] = Math.max.apply(null, v);
  });
  console.log(
    '  top speed: walk ' +
      got.slow.toFixed(2) +
      ', run ' +
      got.walk.toFixed(2) +
      ', sprint ' +
      got.dash.toFixed(2)
  );
  assert.ok(got.slow <= 1.5 + 1e-6 && got.slow > 1.2);
  assert.ok(got.walk <= 2.8 + 1e-6 && got.walk > 2.4);
  assert.ok(got.dash <= 4.7 + 1e-6 && got.dash > 4.2);
});
check('no played man: battles are unaffected (only the player asks for slow)', () => {
  var a = W.createBattle({ scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, duration: 600 }),
    ticks = 0,
    slow = 0;
  for (; ticks < 1200; ticks++) {
    a.step();
    for (var i = 0; i < a.rt.n; i++) if (a.rt.i.moveMode[i] === 3) slow++;
    a.order.forEach(id => {
      if (a.bodies[id].gait) slow++;
    });
  }
  assert.equal(slow, 0);
});

console.log(failures + ' run-gesture failures');
process.exitCode = failures ? 1 : 0;
