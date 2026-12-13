var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var b = W.createBattle({ duration: 600, scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }), rt = b.rt, m = b.bodies[a[0]];
var bound = T.tables[0].find(function (x) { return x.id === 'bound'; }), orig = bound.run;
bound.run = function (c) {
  var f = rt.f, before = [f.coverX[c.i], f.coverZ[c.i], f.coverSetAt[c.i], rt.i.coverKind[c.i]];
  orig.call(this, c);
  if (c.i === m.idx && b.time >= +a[1] && b.time <= +a[2]) {
    var it = rt.intent(c.i), tk = c.task;
    console.log(b.time.toFixed(1), 'pos', c.x.toFixed(1), c.z.toFixed(1), 'task b', tk.boundX && tk.boundX.toFixed(0), tk.boundZ && tk.boundZ.toFixed(0), 'rush', tk.rush, 'held before', before[0].toFixed(1) + ',' + before[1].toFixed(1) + ' set' + before[2].toFixed(1) + ' k' + before[3], 'after', f.coverX[c.i].toFixed(1) + ',' + f.coverZ[c.i].toFixed(1) + ' set' + f.coverSetAt[c.i].toFixed(1), 'it', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' ' + it.mode : 'hold');
  }
};
while (b.time < +a[2]) b.step();
