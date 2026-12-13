var a = process.argv.slice(2), W = require(require('path').resolve('.') + '/braid/world.js');
var b = W.createBattle({ scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] }), rt = b.rt, start = {}, d = [];
while (!b.ended) {
  b.step();
  var rw = rt.rushWait || [];
  for (var i = 0; i < rt.n; i++) {
    var w = rt.i.kind[i] === 0 && rt.actionName[i] === 'bound' && !rt.i.move[i] && rt.tasks[i] && rt.tasks[i].rush;
    if (w && start[i] == null) start[i] = b.time;
    if (!w && start[i] != null) { d.push(b.time - start[i]); start[i] = null; }
  }
}
d.sort(function (x, y) { return x - y; });
var q = function (p) { return d.length ? d[Math.floor(d.length * p)].toFixed(1) : '-'; };
console.log(a.join('-'), 'waits', d.length, 'p25', q(0.25), 'p50', q(0.5), 'p75', q(0.75), 'p90', q(0.9), 'share<=2s', (d.filter(function (x) { return x <= 2; }).length / d.length).toFixed(2), 'share<=4s', (d.filter(function (x) { return x <= 4; }).length / d.length).toFixed(2));
