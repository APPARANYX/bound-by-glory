var W = require('../braid/world.js'), a = process.argv.slice(2);
var b = W.createBattle({ scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] }), rt = b.rt;
var orig = rt.adapter.shieldedFrom, n = { yes: 0, no: 0 }, dists = [];
rt.adapter.shieldedFrom = function (id, tx, tz) {
  var r = orig(id, tx, tz); n[r ? 'yes' : 'no']++;
  var m = b.bodies[id]; if (!r) dists.push(Math.round(Math.hypot(m.x - tx, m.z - tz)));
  return r;
};
var g0 = 0;
while (!b.ended) b.step();
console.log(a.join('-'), JSON.stringify(n), 'thrown', b.stats.grenadesThrown);
