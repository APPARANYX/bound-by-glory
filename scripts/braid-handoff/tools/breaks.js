var W = require('../braid/world.js'), a = process.argv.slice(2);
var b = W.createBattle({ scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2], duration: 600 }), rt = b.rt, st = {}, d = [], after = {};
while (!b.ended) {
  b.step();
  for (var i = 0; i < rt.n; i++) {
    if (rt.i.kind[i] !== 0) continue;
    var br = rt.actionName[i] === 'break';
    if (br && st[i] == null) st[i] = b.time;
    if (!br && st[i] != null) { d.push({ len: b.time - st[i], next: rt.actionName[i] }); st[i] = null; }
  }
}
d.sort(function (x, y) { return x.len - y.len; });
var q = function (p) { return d.length ? d[Math.floor(d.length * p)].len.toFixed(1) : '-'; }, nx = {};
d.forEach(function (x) { nx[x.next] = (nx[x.next] || 0) + 1; });
console.log(a.join('-'), 'breaks', d.length, 'p25', q(0.25), 'p50', q(0.5), 'p75', q(0.75), 'p90', q(0.9), 'then', JSON.stringify(nx));
