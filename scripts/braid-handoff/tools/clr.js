var W = require('../braid/world.js'), a = process.argv.slice(2);
var b = W.createBattle({ duration: 600, scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2] }), rt = b.rt, m = b.bodies[a[3]], i = m.idx;
var T = require('../braid/tactics.js'), clear = T.tables[0].find(function (x) { return x.id === 'clear'; });
while (b.time < +a[5]) {
  b.step();
  if (b.time < +a[4]) continue;
  var it = rt.intent(i), tk = rt.tasks[i], B = rt.adapter.building && tk && tk.bld != null ? rt.adapter.building(tk.bld) : null;
  console.log(b.time.toFixed(1), rt.actionName[i], 'pos', m.x.toFixed(1), m.z.toFixed(1), 'it', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' ' + it.mode : 'hold', 'bld', tk && tk.bld, B ? 'B@' + B.x + ',' + B.z : '', 'stage', rt.f.clearStage ? rt.f.clearStage[i] : '-', 'cover', rt.f.coverX[i].toFixed(1) + ',' + rt.f.coverZ[i].toFixed(1), 'kind', rt.i.coverKind[i], 'corner', rt.i.cornerId[i], 'inside', B ? (Math.abs(m.x - B.x) < B.hw && Math.abs(m.z - B.z) < B.hd) : '-', 'route', m.rs ? m.rs.stage + ' ' + m.rs.out : '-');
}
