// Claim-cause census (#905 7701847565): every change of a man's live cover claim (the spot moves more than 0.5 m
// while his claim is under 10.5 s old), classified by what the tick before showed within 3.8 m of the old spot, in
// this order: claim (another man's live claim), standing (a still enemy, or a still comrade with no live claim),
// passer (a still comrade with a live claim of his own), expired (claim 9.9 s or older), other (his own re-choice).
//
//   BRAID_ROOT=<tree> [WEAPONS=0] [NK=.. SEED=..] node nudge.js claim-cause.js <case> [seed]
'use strict';
var path = require('path');
var W = require(path.join(process.env.BRAID_ROOT, 'braid', 'world.js'));
var CASES = {
  'countryside-1': { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 },
  'countryside-7': { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 },
  'countryside-11': { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 },
  'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 },
  'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 },
  'meeting-7': { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 },
  'defense-7-5v5': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 },
  'village-7-3v3': { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 },
  'strongpoint-7-3v3': { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 },
  'trench-7-2v2': { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 },
  'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 },
  'open-cover-7-1v1': { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 },
  'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }
};
var label = process.argv[2],
  seed = process.argv[3];
var o = Object.assign({ duration: 600 }, CASES[label]);
if (seed) o.seed = +seed;
if (process.env.WEAPONS === '0') o.weapons = false;
var b = W.createBattle(o),
  rt = b.rt,
  f = rt.f,
  R2 = 3.8 * 3.8;
var men = b.order.map(id => b.bodies[id]);
var c = { passer: 0, standing: 0, claim: 0, expired: 0, other: 0 },
  brk = { passer: 0, standing: 0, claim: 0, expired: 0, other: 0 };
for (var tick = 0; tick < 6000; tick++) {
  var pre = [];
  men.forEach(m => {
    var i = m.idx;
    if (!m.alive || m.downed || !(f.coverSetAt[i] > 0)) return;
    var age = b.time - f.coverSetAt[i];
    if (age >= 10.5) return;
    var X = f.coverX[i],
      Z = f.coverZ[i],
      passer = false,
      standing = false,
      other = false;
    men.forEach(n => {
      if (n === m || !n.alive || n.downed) return;
      var j = n.idx,
        live = f.coverSetAt[j] > 0 && b.time - f.coverSetAt[j] < 10;
      if (live && (f.coverX[j] - X) ** 2 + (f.coverZ[j] - Z) ** 2 < R2) other = true;
      if (!n.moving && (n.x - X) ** 2 + (n.z - Z) ** 2 < R2) {
        if (live && n.side === m.side) passer = true;
        else standing = true;
      }
    });
    pre.push({
      m: m,
      X: X,
      Z: Z,
      cause: other ? 'claim' : standing ? 'standing' : passer ? 'passer' : age >= 9.9 ? 'expired' : 'other',
      act: rt.actionName[i]
    });
  });
  b.step();
  pre.forEach(p => {
    var i = p.m.idx;
    if (!p.m.alive || p.m.downed) return;
    if (Math.hypot(f.coverX[i] - p.X, f.coverZ[i] - p.Z) > 0.5) {
      c[p.cause]++;
      if (p.act === 'break') brk[p.cause]++;
    }
  });
}
console.log(JSON.stringify({ label: label + (seed ? '-s' + seed : ''), causes: c, breakCauses: brk }));
