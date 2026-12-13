var W = require('../braid/world.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2], duration: 600 };
(a[4] || '').split(',').filter(Boolean).forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), rt = b.rt, seen = new Set(), V = a[3];
while (b.time < 254.2) {
  b.step();
  b.grenades.forEach(function (g) {
    if (seen.has(g) || g.kind === 'smoke' || g.side !== 0 || b.time < 240) return;
    seen.add(g);
    var th = b.bodies[g.from], v = b.bodies[V], c = rt.tactics.context(rt, th.idx);
    console.log('t', b.time.toFixed(1), 'from', g.from, rt.actionName[th.idx], 'at', th.x.toFixed(1), th.z.toFixed(1), 'aim', g.tx.toFixed(1), g.tz.toFixed(1), 'impact', g.ix.toFixed(1), g.iz.toFixed(1), 'victim at', v.x.toFixed(1), v.z.toFixed(1), 'd(victim,land)', Math.hypot(v.x - g.tx, v.z - g.tz).toFixed(1), 'threat', c.threat ? JSON.stringify({ src: c.threat.src, conf: +c.threat.conf.toFixed(2), d: +c.threat.d.toFixed(1), x: +c.threat.x.toFixed(1), z: +c.threat.z.toFixed(1) }) : '-', 'victim action', rt.actionName[v.idx], v.downed ? 'DOWN' : '');
  });
}
var v = b.bodies[V];
console.log('end', b.time.toFixed(1), 'victim', v.alive, v.x.toFixed(1), v.z.toFixed(1));
