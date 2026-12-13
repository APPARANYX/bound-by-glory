var W = require('../braid/world.js');
var a = process.argv.slice(2);
var b = W.createBattle({ scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] }), rt = b.rt;
var m = b.bodies[a[3]], t0 = +a[4], t1 = +a[5];
while (b.time < t1) {
  b.step();
  if (b.time < t0 || Math.round(b.time * 10) % 5) continue;
  var it = rt.intent(m.idx), tk = rt.tasks[m.idx];
  var c = rt.tactics.context(rt, m.idx);
  console.log(b.time.toFixed(1), (rt.actionName[m.idx] + '      ').slice(0, 8), 'pos', m.x.toFixed(1), m.z.toFixed(1), 'goal', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' ' + it.mode : 'hold        ', 'contact', c.contact ? 1 : 0, 'threat', c.threat ? (c.threat.src + ' d' + c.threat.d.toFixed(0) + ' age' + (c.t - c.threat.seen).toFixed(1)) : '-', 'uf', rt.i.underFire[m.idx], 'inTask', c.inTask ? 1 : 0, 'task', tk ? tk.roleCode + '@' + tk.x.toFixed(0) + ',' + tk.z.toFixed(0) : '-');
}
