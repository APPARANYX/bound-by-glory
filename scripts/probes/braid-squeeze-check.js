#!/usr/bin/env node
/* cornerSqueeze (world.js): a man going through a door or round a corner of
   his planned way passes a comrade standing still there; hard separation
   still keeps them apart. Off (cornerSqueeze:false) the standing man's
   spacing push turned him back off the corner, into the wall, every step.

   Seen on PR #905 (strongpoint-7-3v3 with panic, 212-237 s): us-s2-m3
   shuffled 25 s at the west end of the hedgerow while us-s2-m0 stood in
   the 1 m gap he had to pass.

   node scripts/probes/braid-squeeze-check.js */
'use strict';
var assert = require('node:assert/strict');
var path = require('path');
var W = require(path.resolve(__dirname, '..', '..', 'braid', 'world.js'));

var failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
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
/* Cognition frozen; everyone set far off but a man (us[0]) standing at
   `stand`, if given, and a man (us[1]) sent from `from` to `to`. The
   seconds until `through` holds for him, or null within `secs`. */
function pass(o) {
  var b = W.createBattle({
    seed: o.seed,
    scenario: 'strongpoint',
    squads: 1,
    enemySquads: 1,
    perSquad: 6,
    duration: 600,
    cornerSqueeze: o.flag
  });
  b.rt.tactics = null;
  var us = b.order.filter(id => id.startsWith('us-')).map(id => b.bodies[id]),
    ge = b.order.filter(id => id.startsWith('ge-')).map(id => b.bodies[id]);
  us.forEach((m, k) => place(b, m, 30 + k * 6, 30));
  ge.forEach((m, k) => place(b, m, 30 + k * 6, 560));
  if (o.stand) place(b, us[0], o.stand[0], o.stand[1]);
  var man = us[1];
  place(b, man, o.from[0], o.from[1]);
  b.rt.move(man.idx, o.to[0], o.to[1], 'walk');
  var t0 = b.time,
    track = [];
  for (var k = 0; k < (o.secs || 20) * 10; k++) {
    b.step();
    track.push([man.x, man.z]);
    if (o.through(man)) return { t: +(b.time - t0).toFixed(1), track: track, stand: us[0] };
  }
  return { t: null, track: track, stand: us[0] };
}
// strongpoint seed 7: a hedgerow x 330-410, z 158.3-161.7. He goes round its west end.
var HEDGE = {
  seed: 7,
  stand: [330.0, 157.1],
  from: [324, 159.7],
  to: [334.4, 157.3],
  through: m => m.x > 331.5 && m.z < 158.3
};
// strongpoint seed 5: a house x 109-131, z 243-257, its north door at x 120.
var DOOR = {
  seed: 5,
  stand: [120, 255.6],
  from: [116, 252],
  to: [112, 263],
  through: m => m.z > 258.5
};

check('hedge end: he gets round a comrade standing at it within 6 s', () => {
  var r = pass(Object.assign({ flag: true }, HEDGE));
  assert.ok(r.t !== null && r.t <= 6, 'round in ' + r.t + ' s');
  var s = r.stand;
  for (var k = 0; k < r.track.length; k++)
    assert.ok(Math.hypot(r.track[k][0] - s.x, r.track[k][1] - s.z) > 0.5, 'hard separation kept');
});
check('cornerSqueeze:false: he shuffles at the hedge end for 20 s (old)', () => {
  var r = pass(Object.assign({ flag: false }, HEDGE));
  assert.equal(r.t, null);
  var last = r.track.slice(-80),
    xs = last.map(p => p[0]);
  assert.ok(Math.max.apply(null, xs) - Math.min.apply(null, xs) < 0.5, 'still at the end');
});
check('door: he leaves past a comrade standing 1 m inside it within 6 s', () => {
  var r = pass(Object.assign({ flag: true }, DOOR));
  assert.ok(r.t !== null && r.t <= 6, 'out in ' + r.t + ' s');
});
check('away from a door or corner a standing comrade still keeps his interval (flag on = off)', () => {
  // Open ground south of the strongpoint house: a straight walk past a man standing 1.5 m off it.
  var open = { seed: 5, stand: [140, 222], from: [130, 223.5], to: [150, 223.5], through: m => m.x > 149 };
  var on = pass(Object.assign({ flag: true }, open)),
    off = pass(Object.assign({ flag: false }, open));
  assert.ok(on.t !== null, 'he gets there');
  assert.deepEqual(on.track, off.track);
});

console.log(failed + ' squeeze contract failures');
process.exitCode = failed ? 1 : 0;
