var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var b = W.createBattle({ duration: 600, scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2] }), rt = b.rt, m = b.bodies[a[3]];
var cover = T.tables[0].find(function (x) { return x.id === 'cover'; }), orig = cover.run;
cover.run = function (c) {
  if (c.i === m.idx && b.time >= +a[4] && b.time <= +a[5]) {
    var f = rt.f, tk = c.task;
    console.log(b.time.toFixed(1), 'pos', c.x.toFixed(1), c.z.toFixed(1), 'coverSet', f.coverSetAt[c.i].toFixed(1), 'kind', rt.i.coverKind[c.i], 'spot', f.coverX[c.i].toFixed(1), f.coverZ[c.i].toFixed(1), 'task', tk ? tk.roleCode + ' d' + (tk.dx || 0).toFixed(2) + ',' + (tk.dz || 0).toFixed(2) : '-', 'uf', !!c.underFire, 'hp', c.hp.toFixed(0), 'prevAct', rt.actionName[c.i], 'threat', c.threat ? c.threat.src + ' d' + c.threat.d.toFixed(0) : '-');
  }
  return orig.call(this, c);
};
while (b.time < +a[5]) b.step();
