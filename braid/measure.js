#!/usr/bin/env node
/* BRAID movement-quality probe — an experiment tool, not a test.
 *
 *   node braid/measure.js                 # this checkout
 *   node braid/measure.js /path/to/repo   # another checkout, for before/after
 *
 * Reports, per scenario and seed:
 *   stack   mean overlapping pairs (< 0.8 m apart) per 0.5 s sample, and the worst frame
 *   bounce  direction reversals per 100 moving samples (a man turning back on himself)
 *   stuck   share of 5 s windows where a man meant to move and went < 1 m
 */
'use strict';
var path = require('path');
var root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
var World = require(path.join(root, 'braid', 'world.js'));

function measure(opts) {
  var b = World.createBattle(Object.assign({ duration: 150 }, opts));
  var prev = {},
    prevDir = {},
    lastPos = {};
  var stackSum = 0,
    samples = 0,
    maxStack = 0,
    reversals = 0,
    moving = 0,
    stuck = 0,
    windows = 0,
    next = 0;
  while (!b.ended) {
    b.step();
    if (b.time < next) continue;
    next += 0.5;
    var al = b.bodyList(null, true),
      stack = 0;
    for (var i = 0; i < al.length; i++)
      for (var j = i + 1; j < al.length; j++) {
        var dx = al[i].x - al[j].x,
          dz = al[i].z - al[j].z;
        if (dx * dx + dz * dz < 0.64) stack++;
      }
    stackSum += stack;
    samples++;
    if (stack > maxStack) maxStack = stack;
    al.forEach(function (a) {
      var p = prev[a.id];
      if (p) {
        var vx = a.x - p.x,
          vz = a.z - p.z,
          sp = Math.hypot(vx, vz);
        if (sp > 0.25) {
          moving++;
          var pd = prevDir[a.id];
          if (pd && (vx * pd.x + vz * pd.z) / (sp * pd.s) < -0.3) reversals++;
          prevDir[a.id] = { x: vx, z: vz, s: sp };
        } else prevDir[a.id] = null;
      }
      prev[a.id] = { x: a.x, z: a.z };
      var it = b.rt.intent(a.idx);
      if (it.move) {
        var lp = lastPos[a.id];
        if (!lp || b.time - lp.t > 5) {
          if (lp) {
            windows++;
            if (Math.hypot(a.x - lp.x, a.z - lp.z) < 1 && Math.hypot(it.x - a.x, it.z - a.z) > 3) stuck++;
          }
          lastPos[a.id] = { x: a.x, z: a.z, t: b.time };
        }
      } else delete lastPos[a.id];
    });
  }
  var s = b.summary();
  return {
    winner: s.winner,
    alive: s.alive.us + '/' + s.alive.ge,
    stack: +(stackSum / samples).toFixed(3),
    worstStack: maxStack,
    bounce: +((100 * reversals) / Math.max(1, moving)).toFixed(2),
    stuckPct: +((100 * stuck) / Math.max(1, windows)).toFixed(1),
    grenades: s.grenades
  };
}

[
  ['meeting s7', { seed: 7 }],
  ['meeting s3', { seed: 3 }],
  ['defense', { seed: 7, scenario: 'defense' }],
  ['trench', { seed: 7, scenario: 'trench', squads: 2, enemySquads: 2, perSquad: 8 }],
  ['strongpoint', { seed: 7, scenario: 'strongpoint', squads: 3, enemySquads: 3, perSquad: 8 }]
].forEach(function (c) {
  console.log(c[0].padEnd(12), JSON.stringify(measure(c[1])));
});
