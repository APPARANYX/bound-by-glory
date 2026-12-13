var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], squads: +a[3], enemySquads: +a[3], duration: 600 };
if (a[4]) a[4].split(',').forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), rt = b.rt, acts = [{}, {}], noOrder = [0, 0], fights = [0, 0];
while (!b.ended) {
  b.step();
  if (Math.round(b.time * 10) % 10) continue;
  for (var i = 0; i < rt.n; i++) {
    if (rt.i.kind[i] !== 1 || !rt.i.alive[i]) continue;
    var sd = rt.i.side[i], n = rt.actionName[i];
    acts[sd][n] = (acts[sd][n] || 0) + 1;
    if (!rt.orders[i] || !rt.orders[i].objectiveId) noOrder[sd]++;
  }
}
var s = b.summary();
console.log(a.slice(1).join('-').padEnd(22), 'us', JSON.stringify(acts[0]), 'noObj', noOrder[0], '| ge', JSON.stringify(acts[1]), 'noObj', noOrder[1], '| kills', s.kills.us + '/' + s.kills.ge, 'winner', s.winner);
