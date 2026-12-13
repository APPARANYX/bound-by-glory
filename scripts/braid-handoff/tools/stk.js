var W = require('../braid/world.js'), off = (process.argv[2] || '').split(',').filter(Boolean);
var o = JSON.parse(process.env.CASE || '{"seed":7,"scenario":"trench","squads":2,"enemySquads":2,"perSquad":8,"duration":150}');
off.forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), rt = b.rt, n = 0;
while (!b.ended) {
  b.step();
  if (Math.round(b.time * 10) % 5) continue;
  var al = b.order.map(function (id) { return b.bodies[id]; }).filter(function (a) { return a.alive; });
  for (var i = 0; i < al.length; i++) for (var j = i + 1; j < al.length; j++) {
    var d = Math.hypot(al[i].x - al[j].x, al[i].z - al[j].z);
    if (d < 0.8) { n++; console.log(b.time.toFixed(1), al[i].id, rt.actionName[al[i].idx], al[i].downed ? 'down' : '', al[j].id, rt.actionName[al[j].idx], al[j].downed ? 'down' : '', d.toFixed(2), al[i].x.toFixed(1), al[i].z.toFixed(1)); }
  }
}
console.log('pairs', n);
