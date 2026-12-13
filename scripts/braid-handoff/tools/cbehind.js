var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2], duration: 600 };
var cover = T.tables[0].find(function (x) { return x.id === 'cover'; }), orig = cover.run, stats = [];
var b = W.createBattle(o), rt = b.rt, prevAct = {};
cover.run = function (c) {
  orig.call(this, c);
  var I = rt.i;
  if (prevAct[c.i] === 'cover' || !I.move[c.i] || !c.task) return;
  var d = { x: c.task.dx || 0, z: c.task.dz || 0 }, l = Math.hypot(d.x, d.z) || 1;
  var ahead = ((rt.f.intentX[c.i] - c.x) * d.x + (rt.f.intentZ[c.i] - c.z) * d.z) / l;
  var th = c.threat;
  stats.push({ behind: ahead < -3, uf: !!c.underFire, src: th ? th.src : -1, d: th ? th.d : -1, age: th ? c.t - th.seen : -1, role: c.task.roleCode, dist: Math.hypot(rt.f.intentX[c.i] - c.x, rt.f.intentZ[c.i] - c.z) });
};
while (!b.ended) { for (var i = 0; i < rt.n; i++) prevAct[i] = rt.actionName[i]; b.step(); }
cover.run = orig;
console.log(JSON.stringify(stats));
