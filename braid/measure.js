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
 *   bunch2 / bunch35  same-side pairs closer than 2 m / 3.5 m, per 0.5 s sample
 *   cornerCrowd  pairs of moving same-side men within 3.5 m of each other and
 *           6 m of the same corner, per sample (going round as a cluster)
 *   shelteredPct  in-contact samples behind real cover (world metric)
 *   rests   times a man was blown and went down to get his breath back
 *   flipsPerMin  posture changes per minute of a man standing still (churn)
 *   quickFlipPct  share of those changes under 1 s after the previous one (bobbing)
 *   proneClipPct  prone samples whose drawn rifle or legs reach into a wall
 *                 (GEOM=centre for checkouts before the head-anchored sprite)
 *   corpseClip  corpses whose sprawl ends in or crosses a wall (-1: not tracked)
 *   trips   men who fell back 30 m+ toward their own side, then came forward 30 m+
 *   openUp  share of in-contact samples standing or crouching with no cover
 *   hitsPerKill  rifle hits per rifle kill
 */
'use strict';
var path = require('path');
var root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
var World = require(path.join(root, 'braid', 'world.js'));

var GEOM = process.env.GEOM || 'head';
/* Corpses whose sprawl (1.8 m along the fall, 2.5 m for blasts) ends in or
   crosses a wall. Before fall directions were checked, fallAng is unset on
   old checkouts and this reports -1. */
function corpseClip(b) {
  var n = 0,
    any = false;
  b.order.forEach(function (id) {
    var a = b.bodies[id];
    if (a.alive || a.fallAng == null) return;
    any = true;
    var r = a.downedBy === 'blast' ? 2.5 : 1.8,
      ex = a.x + Math.sin(a.fallAng) * r,
      ez = a.z + Math.cos(a.fallAng) * r;
    if (!b.terrain.free(ex, ez, 0) || b.terrain.segmentBlocked(a.x, a.z, ex, ez, 0)) n++;
  });
  return any ? n : -1;
}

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
    bunch35 = 0,
    cornerCrowd = 0,
    rests = 0,
    wasWinded = {},
    lastStance = {},
    flips = 0,
    proneN = 0,
    proneClip = 0,
    quickFlips = 0,
    lastFlipAt = {},
    stillTicks = 0,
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
      // Posture churn: stance changes of a man who is standing still.
      if (!a.moving && lastStance[a.id] && lastStance[a.id] !== a.stance) {
        flips++;
        if (b.time - (lastFlipAt[a.id] || -9) < 1) quickFlips++;
        lastFlipAt[a.id] = b.time;
      }
      if (!a.moving) stillTicks++;
      /* Prone footprint in a wall: rifle tip ahead, feet behind, as drawn.
         GEOM: 'head' = head on his position (7fec5341+1), 'centre' = the
         older sprite centred on it (rifle 1.15 m ahead, feet 0.95 m behind). */
      if (a.stance === 'prone') {
        proneN++;
        var hf = face(a),
          fx = Math.sin(hf),
          fz = Math.cos(hf),
          ah = GEOM === 'centre' ? 1.15 : 0.75,
          bh = GEOM === 'centre' ? 0.95 : 1.4,
          T = b.terrain;
        if (
          !T.free(a.x + fx * ah, a.z + fz * ah, 0) ||
          T.segmentBlocked(a.x, a.z, a.x + fx * ah, a.z + fz * ah, 0) ||
          !T.free(a.x - fx * bh, a.z - fz * bh, 0) ||
          T.segmentBlocked(a.x, a.z, a.x - fx * bh, a.z - fz * bh, 0)
        )
          proneClip++;
      }
      lastStance[a.id] = a.stance;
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
      var fwd = a.side === 0 ? a.z : (b.size || 500) - a.z,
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
      for (var w = u + 1; w < al.length; w++) {
        if (al[u].side !== al[w].side) continue;
        var pd = Math.hypot(al[u].x - al[w].x, al[u].z - al[w].z);
        if (pd < 2) bunch2++;
        if (pd < 3.5) bunch35++;
      }
    // Going round a corner as a cluster: pairs of moving men of one side,
    // both within 6 m of the same corner and within 3.5 m of each other.
    var dps = b.terrain.dangerPoints ? b.terrain.dangerPoints() : [];
    for (var q = 0; q < dps.length; q++) {
      var nearBy = al.filter(function (a) {
        return a.moving && Math.hypot(a.x - dps[q].x, a.z - dps[q].z) < 6;
      });
      for (var m1 = 0; m1 < nearBy.length; m1++)
        for (var m2 = m1 + 1; m2 < nearBy.length; m2++)
          if (
            nearBy[m1].side === nearBy[m2].side &&
            Math.hypot(nearBy[m1].x - nearBy[m2].x, nearBy[m1].z - nearBy[m2].z) < 3.5
          )
            cornerCrowd++;
    }
    al.forEach(function (a) {
      if (b.rt.i.winded && b.rt.i.winded[a.idx] && !wasWinded[a.id]) rests++;
      wasWinded[a.id] = b.rt.i.winded ? b.rt.i.winded[a.idx] : 0;
    });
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
    bunch35: +(bunch35 / samples).toFixed(2),
    cornerCrowd: +(cornerCrowd / samples).toFixed(3),
    trips: trips,
    openUpPct: +((100 * openUp) / Math.max(1, contactN)).toFixed(0),
    shelteredPct: +(100 * b.metrics().rates.shelteredInContact).toFixed(0),
    rests: rests,
    flipsPerMin: +((flips * 60) / Math.max(1, stillTicks * b.dt)).toFixed(2),
    quickFlipPct: +((100 * quickFlips) / Math.max(1, flips)).toFixed(0),
    proneClipPct: +((100 * proneClip) / Math.max(1, proneN)).toFixed(2),
    corpseClip: corpseClip(b),
    hitsPerKill: +(s.hits / Math.max(1, s.kills.us + s.kills.ge - (s.grenadeKills || 0))).toFixed(2),
    grenades: s.grenades,
    grenadeKills: s.grenadeKills,
    kills: s.kills.us + s.kills.ge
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
