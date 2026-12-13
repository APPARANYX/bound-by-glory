var W = require('../braid/world.js');
var a = process.argv.slice(2), o = { scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] };
(a[6] || '').split(',').filter(Boolean).forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), rt = b.rt, m = b.bodies[a[3]], i = m.idx;
while (b.time < +a[5]) {
  b.step();
  if (b.time < +a[4] || Math.round(b.time * 10) % 5) continue;
  var it = rt.intent(i), id = rt.i.cornerId[i], q = id >= 0 && rt.cornerQ ? rt.cornerQ[rt.i.side[i] + ':' + id] : null;
  console.log(b.time.toFixed(1), rt.actionName[i], 'pos', m.x.toFixed(1), m.z.toFixed(1), 'goal', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) : 'hold', 'corner', id, id >= 0 ? rt.f.cornerX[i].toFixed(1) + ',' + rt.f.cornerZ[i].toFixed(1) + ' stop ' + rt.f.coverX[i].toFixed(1) + ',' + rt.f.coverZ[i].toFixed(1) + ' dc ' + Math.hypot(m.x - rt.f.cornerX[i], m.z - rt.f.cornerZ[i]).toFixed(1) : '', 'q', q ? q.map(function (e) { return rt.ext[e.i] + (e.head >= 0 ? '*' : ''); }).join(' ') : '-');
}
