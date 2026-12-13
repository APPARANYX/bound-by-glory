var W = require('../braid/world.js');
var b = W.createBattle({ scenario: 'countryside', seed: 1, duration: 600, squads: 5, enemySquads: 5 }), rt = b.rt;
var id = process.argv[2] || 'us-s1-m3', t1 = +(process.argv[3] || 12), t0 = +(process.argv[4] || 0);
var m = b.bodies[id];
while (b.time < t1) {
  b.step();
  if (b.time < t0 || Math.round(b.time * 10) % 5) continue;
  var it = rt.intent(m.idx), tk = rt.tasks[m.idx], sq = rt.i.parent[m.idx];
  console.log(b.time.toFixed(1), rt.actionName[m.idx], 'pos', m.x.toFixed(1), m.z.toFixed(1), 'goal', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) : 'hold', 'task', tk ? tk.roleCode + '@' + tk.x.toFixed(1) + ',' + tk.z.toFixed(1) + ' dir ' + (tk.dx != null ? tk.dx.toFixed(2) + ',' + tk.dz.toFixed(2) : '') : '-', 'sq', rt.ext[sq], rt.actionName[sq], 'contact', rt.i.contact ? rt.i.contact[m.idx] : '');
}
