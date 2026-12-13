// Attackers within 30 m of a believed enemy behind a wall: how often they throw, and why not.
var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], duration: 600, squads: +a[3], enemySquads: +a[3] };
if (a[4]) a[4].split(',').forEach(function (k) { o[k] = false; });
function sub(m, th) {
  var I = rt.i, f = rt.f, p = I.parent[m.idx];
  if (p >= 0) for (var q = 0, kids = rt.children[p]; q < kids.length; q++) { var j = kids[q]; if (j !== m.idx && I.alive[j] && Math.hypot(f.x[j] - th.x, f.z[j] - th.z) < 4.5) return 'squadmate by him'; }
  var land = rt.adapter.grenadeLands(m.id, th.x, th.z);
  if (!land) return 'no lob';
  if (Math.hypot(land.x - th.x, land.z - th.z) > 5) {
    var near = Math.hypot(land.x - m.x, land.z - m.z) < 3;
    if (!near) return 'lob drops short, far';
    var B = T.buildingAt(m.x, m.z), what = B ? 'in a house' : 'outside';
    var d0 = Math.hypot(th.x - m.x, th.z - m.z), ux = (th.x - m.x) / d0, uz = (th.z - m.z) / d0;
    for (var r = 0.3; r < 3; r += 0.3) { var lb = T.lobBlock(m.x + ux * r, m.z + uz * r, 2); if (lb.solid) { what += ' by ' + lb.solid.type + ' h' + (lb.solid.h || '?'); break; } }
    return 'lob stops at him, ' + what;
  }
  if (Math.hypot(land.x - m.x, land.z - m.z) < 12) return 'lands within 12 m of him';
  for (var fj = 0; fj < rt.n; fj++) if (fj !== m.idx && I.alive[fj] && I.kind[fj] === 0 && I.side[fj] === I.side[m.idx] && Math.hypot(f.x[fj] - land.x, f.z[fj] - land.z) < 9) return 'friend within 9 m of the burst';
  return 'would throw (value ' + T.grenadeValue(th.x, th.z).toFixed(2) + ')';
}
var b = W.createBattle(o), rt = b.rt, T = b.terrain, opp = {}, why = {}, thrown = 0, thrownWall = 0, steps = 0;
var g0 = b.stats.grenadesThrown;
while (!b.ended) {
  b.step();
  if (++steps % 5) continue;
  b.bodyList(null, true).forEach(function (m) {
    if (m.downed || m.role === 4 || m.side !== 0) return; // US attackers
    var c = rt.tactics.context(rt, m.idx), th = c.threat;
    if (!th || th.d > 30 || th.d <= 8) return;
    var v = T.grenadeValue(th.x, th.z);
    if (v < 0.6 || v > 0.7) return; // a wall (0.6-0.7), not a hole or a house
    var key = m.id + '@' + Math.round(th.x / 5) + ',' + Math.round(th.z / 5);
    opp[key] = 1;
    var r = rt.f.grenades[m.idx] <= 0 ? 'no grenades' : c.t < rt.f.throwAt[m.idx] ? 'own cooldown' : rt.i.parent[m.idx] >= 0 && c.t - rt.f.squadGrenadeAt[rt.i.parent[m.idx]] < 7 ? 'squad cooldown' : !(th.src === 0 || th.conf > 0.5) ? 'unsure of him' : ['break', 'fallback', 'grenade'].indexOf(rt.actionName[m.idx]) >= 0 ? 'action ' + rt.actionName[m.idx] : rt.i.throw[m.idx] ? 'throwing' : sub(m, th);
    why[r] = (why[r] || 0) + 1;
  });
}
console.log(a.slice(1, 4).join('-'), (a[4] || '').padEnd(8), 'thrown', b.stats.grenadesThrown - g0, 'wall situations', Object.keys(opp).length, 'samples by reason', JSON.stringify(why));
