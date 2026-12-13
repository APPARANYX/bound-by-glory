var W = require('../braid/world.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2], duration: 600 };
(a[3] || '').split(',').filter(Boolean).forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), ff = 0, shots = [];
var orig = b.rt.adapter;
while (!b.ended) {
  b.step();
  var n = b.stats.friendlyKills || 0;
  if (n > ff) {
    ff = n;
    b.order.forEach(function (id) {
      var m = b.bodies[id];
      if (!m.alive && Math.abs(m.diedAt - b.time) < 0.15) console.log('t', b.time.toFixed(1), 'victim', id, 'by', m.downedBy, 'woundSide', m.woundSide, 'pos', m.x.toFixed(1), m.z.toFixed(1), 'grenades', JSON.stringify(b.grenades.map(function (g) { return { side: g.side, from: g.from, tx: +g.tx.toFixed(1), tz: +g.tz.toFixed(1), kind: g.kind, t: g.t }; })));
    });
  }
}
console.log('friendly kills', ff);
