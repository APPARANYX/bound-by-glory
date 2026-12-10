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
 *   spin    mean drawn-facing change per tick (deg) and ticks that snap > 45 deg
 *   wildShots  shots fired more than 20 deg away from where the shooter faces
 *   inWall / crossWall  bodies inside a solid, and moves that crossed one
 *   bunch2  same-side pairs closer than 2 m, per 0.5 s sample
 *   trips   men who fell back 30 m+ toward their own side, then came forward 30 m+
 *   openUp  share of in-contact samples standing or crouching with no cover
 *   hitsPerKill  rifle hits per rifle kill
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
  var spinSum = 0,
    spinN = 0,
    snaps = 0,
    shots = 0,
    wild = 0,
    inWall = 0,
    crossWall = 0,
    bunch2 = 0,
    lastFace = {},
    lastStep = {},
    legs = {},
    trips = 0,
    contactN = 0,
    openUp = 0;
  function face(a) {
    // What the sprite draws.
    return !a.moving && a.aimHeading != null ? a.aimHeading : a.heading || 0;
  }
  function adiff(x, y) {
    return Math.abs(Math.atan2(Math.sin(y - x), Math.cos(y - x)));
  }
  while (!b.ended) {
    b.step();
    var live = b.bodyList(null, true);
    live.forEach(function (a) {
      var fc = face(a);
      if (lastFace[a.id] != null) {
        var dd = adiff(lastFace[a.id], fc);
        spinSum += dd;
        spinN++;
        if (dd > Math.PI / 4) snaps++;
      }
      lastFace[a.id] = fc;
      var ls = lastStep[a.id];
      if (ls && b.terrain.segmentBlocked(ls.x, ls.z, a.x, a.z, 0)) crossWall++;
      lastStep[a.id] = { x: a.x, z: a.z };
    });
    b.effects.forEach(function (e) {
      if (e.kind !== 'shot' || e.life < 0.089 || e.seen) return;
      e.seen = true;
      shots++;
      var who = e.from ? b.bodies[e.from] : null;
      if (!who)
        live.forEach(function (a) {
          if (a.side === e.side && Math.hypot(a.x - e.x, a.z - e.z) < 0.6) who = a;
        });
      if (who && adiff(face(who), Math.atan2(e.tx - e.x, e.tz - e.z)) > 0.35) wild++;
    });
    if (b.time < next) continue;
    next += 0.5;
    var al = b.bodyList(null, true),
      stack = 0;
    al.forEach(function (a) {
      if (!b.terrain.free(a.x, a.z, 0.3)) inWall++;
      var fwd = a.side === 0 ? a.z : 500 - a.z,
        L = legs[a.id] || (legs[a.id] = { max: fwd, min: fwd, back: false });
      if (!L.back) {
        if (fwd > L.max) L.max = fwd;
        if (L.max - fwd >= 30) {
          L.back = true;
          L.min = fwd;
        }
      } else {
        if (fwd < L.min) L.min = fwd;
        if (fwd - L.min >= 30) {
          trips++;
          L.back = false;
          L.max = fwd;
        }
      }
      if (b.rt.isContact(a.idx)) {
        contactN++;
        var cs = b.rt.coverState && b.rt.coverState[a.idx];
        if (!(cs && b.time - cs.t < 2 && cs.sheltered) && a.stance !== 'prone') openUp++;
      }
    });
    for (var u = 0; u < al.length; u++)
      for (var w = u + 1; w < al.length; w++)
        if (al[u].side === al[w].side && Math.hypot(al[u].x - al[w].x, al[u].z - al[w].z) < 2) bunch2++;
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
    spinDeg: +(((spinSum / Math.max(1, spinN)) * 180) / Math.PI).toFixed(2),
    snaps45: snaps,
    wildShotPct: +((100 * wild) / Math.max(1, shots)).toFixed(1),
    inWall: inWall,
    crossWall: crossWall,
    bunch2: +(bunch2 / samples).toFixed(2),
    trips: trips,
    openUpPct: +((100 * openUp) / Math.max(1, contactN)).toFixed(0),
    hitsPerKill: +(s.hits / Math.max(1, s.kills.us + s.kills.ge - (s.grenadeKills || 0))).toFixed(2),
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
