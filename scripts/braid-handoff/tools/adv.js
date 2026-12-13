var W = require('../braid/world.js'), a = process.argv.slice(2);
var CASES = { 'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }, 'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 } };
var b = W.createBattle(Object.assign({ duration: 600 }, CASES[a[0]])), rt = b.rt, m = b.bodies[a[1]], i = m.idx, sq = rt.i.parent[i];
while (b.time < +a[3]) {
  b.step();
  if (b.time < +a[2] || Math.round(b.time * 10) % 5) continue;
  var it = rt.intent(i), tk = rt.tasks[i];
  var cx = 0, cz = 0, kids = rt.children[sq].filter(function (j) { return rt.i.alive[j]; });
  kids.forEach(function (j) { cx += rt.f.x[j] / kids.length; cz += rt.f.z[j] / kids.length; });
  console.log(b.time.toFixed(1), rt.actionName[i], 'pos', m.x.toFixed(0), m.z.toFixed(0), 'it', it.move ? it.x.toFixed(0) + ',' + it.z.toFixed(0) + ' ' + it.mode : 'hold', 'task', tk ? tk.roleCode + (tk.boundX != null ? ' b' + tk.boundX.toFixed(0) + ',' + tk.boundZ.toFixed(0) : '') + ' d' + (tk.dx || 0).toFixed(2) + ',' + (tk.dz || 0).toFixed(2) : '-', 'sqCentre', cx.toFixed(0), cz.toFixed(0), 'sqAct', rt.actionName[sq], 'team', rt.i.team[i], 'tokTeam', rt.i.boundTeam[sq]);
}
