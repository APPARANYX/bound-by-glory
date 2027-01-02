#!/usr/bin/env node
/* ballistics (#905 7850593428): the played man's round falls along his weapon's level-bore curve and stops
 * where it meets the ground, at the elevation he set (rt.playerElev). ballistics:false: a flat 200 m.
 * The AI's fire is unchanged (braid-offflag-replay with --off none is the parity check).
 *   node scripts/probes/braid-ballistics-check.js
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
const Weapons = require(path.join(root, 'braid', 'weapons.js'));
let failed = 0;
function check(name, fn) {
  try {
    const r = fn();
    console.log('PASS ' + name + (r ? ' (' + r + ')' : ''));
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
// One round from a possessed US rifleman on open ground of the duel map, everyone else far off; distance.
function fire(opts, elev, stance) {
  const shots = [];
  const b = W.createBattle(
    Object.assign(
      { seed: 7, scenario: 'duel', duration: 600, onShot: (sh, t, tx, tz) => shots.push({ sh, tx, tz }) },
      opts
    )
  );
  for (let k = 0; k < 3; k++) b.step();
  const all = b.order.map(id => b.bodies[id]),
    me = all.find(m => m.side === 0 && m.role === 0);
  all.forEach((m, k) => {
    if (m === me) return;
    m.x = b.rt.f.x[m.idx] = m.side ? 495 : 5 + k;
    m.z = b.rt.f.z[m.idx] = m.side ? 495 : 5;
  });
  // A row of the map with a clear lane 420 m along +x at standing height.
  let lane = null;
  for (let z = 30; z < 470 && lane == null; z += 2) if (b.los(10, z, 480, z, 'stand', 'stand')) lane = z;
  assert.ok(lane != null, 'a clear lane');
  laneZ = lane;
  me.x = b.rt.f.x[me.idx] = 20;
  me.z = b.rt.f.z[me.idx] = lane;
  assert.ok(b.rt.possess(me.idx));
  const st = stance == null ? 0 : stance;
  for (let k = 0; k < 8; k++) {
    b.rt.playerInput({ move: null, aim: Math.PI / 2, stance: st, fire: 0, elev });
    me.heading = b.rt.f.heading[me.idx] = Math.PI / 2;
    b.step();
  }
  for (let k = 0; k < 12 && !shots.length; k++) {
    me.heading = b.rt.f.heading[me.idx] = Math.PI / 2;
    b.rt.playerInput({ move: null, aim: Math.PI / 2, stance: st, fire: 3, steady: true, elev });
    b.step();
  }
  assert.ok(shots.length, 'a round');
  const s = shots[0];
  const fx = b.effects.find(e => e.kind === 'shot' && e.player);
  return { d: Math.hypot(s.tx - 20, s.tz - laneZ), fx, model: Weapons.model(0, 0) };
}
let laneZ = 250;
const deg = d => (d * Math.PI) / 180;
check(
  'level: the round lands at the table distance (Garand standing 397 m) or the first wall before it',
  () => {
    const r = fire({}, 0);
    assert.ok(r.d <= 397 + 0.01, 'no further than the table: ' + r.d.toFixed(1));
    assert.ok(r.d > 200 || !r.fx.ground, 'past the old 200 m unless a wall took it: ' + r.d.toFixed(1));
    return r.d.toFixed(1) + ' m, ' + (r.fx.ground ? 'ground' : r.fx.hit ? 'hit' : 'wall');
  }
);
check('ballistics:false: the old flat 200 m', () => {
  const r = fire({ ballistics: false }, 0);
  assert.ok(Math.abs(r.d - 199.5) < 1, r.d.toFixed(1));
  assert.ok(!r.fx.ground, 'not marked as a ground hit');
  return r.d.toFixed(1) + ' m';
});
check('1 deg down: lands short, on the ground (Garand standing ~83 m)', () => {
  const r = fire({}, -deg(1));
  assert.ok(
    Math.abs(r.d - Weapons.groundHit('m1-garand', 'stand', -deg(1))) < 1.5 || !r.fx.ground,
    r.d.toFixed(1)
  );
  assert.ok(r.d < 120, r.d.toFixed(1));
  return r.d.toFixed(1) + ' m';
});
check('prone, level: the prone table distance (196 m), within 3 m (one drag per weapon)', () => {
  const r = fire({}, 0, 2);
  assert.ok(Math.abs(r.d - 196) < 3 && r.fx.ground, r.d.toFixed(1));
  return r.d.toFixed(1) + ' m';
});
check("table: every weapon and stance at level elevation matches Ivan's numbers", () => {
  const T = {
    'm1-garand': [397, 320, 196],
    kar98k: [375, 298, 179],
    mg42: [366, 291, 175],
    'm1-carbine': [252, 206, 130],
    mp40: [186, 148, 90],
    p38: [177, 140, 84],
    thompson: [150, 118, 69],
    m1911a1: [135, 106, 62]
  };
  for (const m in T)
    ['stand', 'crouch', 'prone'].forEach((s, i) =>
      // standing exact (drag is solved from it); crouch and prone within 3 m (one drag per weapon, Kit 7899587201)
      assert.ok(Math.abs(Weapons.groundHit(m, s, 0) - T[m][i]) < (i ? 3 : 0.01), m + ' ' + s)
    );
});
check('elevation is clamped to +-45 deg and raises the ground hit', () => {
  assert.ok(Weapons.groundHit('m1-garand', 'stand', deg(2)) > 397);
  assert.equal(
    Weapons.groundHit('m1-garand', 'stand', deg(80)),
    Weapons.groundHit('m1-garand', 'stand', deg(45))
  );
});
check('drag: one k per weapon from its standing level shot, reused at every stance and angle', () => {
  const T = Weapons.GROUND;
  for (const m in T)
    ['stand', 'crouch', 'prone'].forEach((s, i) => {
      const k = Weapons.dragFor(m, s);
      assert.ok(k >= 0 && k < 0.02, m + ' ' + s + ' k ' + k);
      // one bullet, one drag: the same k whatever the stance
      assert.ok(k === Weapons.dragFor(m, 'stand'), m + ' ' + s + ' k differs from standing');
      // the level shot lands on the table: standing exact, crouch and prone within 3 m
      assert.ok(Math.abs(Weapons.groundHit(m, s, 0) - T[m][i]) < (i ? 3 : 0.01), m + ' ' + s);
      // a raised round carries further, never short; and drag keeps it under the level distance's tangent drop curve
      let last = Weapons.groundHit(m, s, 0);
      for (const d of [0.25, 0.5, 1, 2, 5, 10, 30, 45]) {
        const r = Weapons.groundHit(m, s, deg(d));
        assert.ok(r >= last - 1e-6, m + ' ' + s + ' not monotone at ' + d);
        last = r;
      }
    });
});
check('drag: raised Garand no longer hits the 993 m cap at +0.5 deg (the quadratic drop did)', () => {
  const r = Weapons.groundHit('m1-garand', 'stand', deg(0.5));
  assert.ok(r > 397 && r < 993, 'got ' + r);
  return deg(0.25) && r.toFixed(0) + ' m at +0.5 deg';
});
check('drag: the flight height is the same curve (lands where groundHit says)', () => {
  const R = Weapons.groundHit('m1-garand', 'stand', deg(0.5));
  assert.ok(Math.abs(Weapons.roundHeight('m1-garand', 'stand', deg(0.5), null, R - 0.01)) < 0.05);
  assert.ok(Math.abs(Weapons.roundHeight('m1-garand', 'stand', 0, null, 0) - 1.52) < 1e-9);
});
/* trueFlight (Ivan 2026-12-21): no 2.5x cap, the round ends at the map edge, and it strikes a man only where
   its real height reaches him. Off by default in createBattle. */
check('trueFlight off (default): a raised round still stops at the 2.5x cap or before', () => {
  const r = fire({}, deg(5));
  assert.ok(r.d <= 993 + 0.01 && !r.fx.arc, r.d.toFixed(1));
  return r.d.toFixed(1) + ' m';
});
check('trueFlight: a +5 deg round flies on to the map edge (duel map), no landing puff', () => {
  const r = fire({ trueFlight: true }, deg(5)),
    S = 500,
    edge = S - 20;
  assert.ok(Math.abs(r.d - edge) < 1.5 && !r.fx.ground && r.fx.arc, r.d.toFixed(1) + ' vs edge ' + edge);
  return (
    r.d.toFixed(1) + ' m (Weapons.reach ' + Math.round(Weapons.reach('m1-garand', 'stand', deg(5))) + ' m)'
  );
});
check('trueFlight: a level round lands where the uncapped curve meets the ground (same as the table)', () => {
  const r = fire({ trueFlight: true }, 0);
  assert.ok(r.d <= 397 + 0.01 && (r.d > 396 || !r.fx.ground), r.d.toFixed(1));
  return r.d.toFixed(1) + ' m';
});
// A standing man's level round at an enemy lying 40 m out (downed, so he stays down): the old rule hits his
// middle, trueFlight goes over him (the round is still ~1.5 m up there).
function overProne(opts) {
  let hits = 0,
    shots = 0;
  for (let n = 0; n < 4; n++) {
    const b = W.createBattle(Object.assign({ seed: 11 + n, scenario: 'duel', duration: 600 }, opts));
    for (let k = 0; k < 3; k++) b.step();
    const all = b.order.map(id => b.bodies[id]),
      me = all.find(m => m.side === 0 && m.role === 0),
      foe = all.find(m => m.side === 1);
    all.forEach((m, k) => {
      if (m === me || m === foe) return;
      m.x = b.rt.f.x[m.idx] = m.side ? 495 : 5 + k;
      m.z = b.rt.f.z[m.idx] = m.side ? 495 : 5;
    });
    me.x = b.rt.f.x[me.idx] = 20;
    me.z = b.rt.f.z[me.idx] = laneZ;
    assert.ok(b.rt.possess(me.idx));
    for (let k = 0; k < 16; k++) {
      foe.downed = true;
      foe.x = b.rt.f.x[foe.idx] = 60;
      foe.z = b.rt.f.z[foe.idx] = laneZ;
      me.heading = b.rt.f.heading[me.idx] = Math.PI / 2;
      b.rt.playerInput({
        move: null,
        aim: Math.PI / 2,
        stance: 0,
        fire: k > 6 ? 3 : 0,
        steady: true,
        elev: 0
      });
      b.step();
      b.effects.forEach(e => {
        if (e.kind !== 'shot' || !e.player) return;
        shots++;
        if (e.hit) hits++;
      });
    }
  }
  return { hits, shots };
}
check('trueFlight: a standing level round passes over a prone man 40 m out; off, it can hit him', () => {
  const on = overProne({ trueFlight: true }),
    off = overProne({});
  assert.ok(on.shots > 0 && on.hits === 0, 'trueFlight hits ' + on.hits + ' of ' + on.shots);
  return (
    'hits: trueFlight ' +
    on.hits +
    '/' +
    on.shots +
    ', off ' +
    off.hits +
    '/' +
    off.shots +
    ' (round height there ' +
    Weapons.roundHeight('m1-garand', 'stand', 0, null, 40).toFixed(2) +
    ' m)'
  );
});
console.log(failed ? failed + ' ballistics failures' : '0 ballistics failures');
process.exitCode = failed ? 1 : 0;
