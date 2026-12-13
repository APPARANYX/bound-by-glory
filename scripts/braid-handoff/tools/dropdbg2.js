var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var CASES = { 'countryside-11': { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }, 'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }, 'defense-7-5v5': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }, 'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }, 'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }, 'countryside-7': { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 } };
var b = W.createBattle(Object.assign({ duration: 600 }, CASES[a[0]])), rt = b.rt, m = b.bodies[a[1]];
var cover = T.tables[0].find(function (x) { return x.id === 'cover'; }), orig = cover.run, osc = cover.score;
cover.score = function (c) { var s = osc.call(this, c); if (c.i === m.idx && b.time >= +a[2] && b.time <= +a[3]) console.log(b.time.toFixed(1), 'score', s.toFixed(2), 'act', rt.actionName[c.i]); return s; };
cover.run = function (c) {
  if (c.i === m.idx && b.time >= +a[2] && b.time <= +a[3]) {
    var f = rt.f, tk = c.task;
    console.log(b.time.toFixed(1), 'RUN pos', c.x.toFixed(1), c.z.toFixed(1), 'coverSet', f.coverSetAt[c.i].toFixed(1), 'since', f.coverSince[c.i].toFixed(1), 'actStart', f.actionStart[c.i].toFixed(1), 'kind', rt.i.coverKind[c.i], 'spot', f.coverX[c.i].toFixed(1), f.coverZ[c.i].toFixed(1), 'task', tk ? tk.roleCode + ' d' + (tk.dx || 0).toFixed(2) + ',' + (tk.dz || 0).toFixed(2) : '-', 'uf', !!c.underFire, 'hp', c.hp.toFixed(0), 'threat', c.threat ? c.threat.src + ' d' + c.threat.d.toFixed(0) + ' age' + (c.t - c.threat.seen).toFixed(1) : '-');
  }
  return orig.call(this, c);
};
while (b.time < +a[3]) b.step();
