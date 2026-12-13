var W = require('../braid/world.js');
var b = W.createBattle({ duration: 600, scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }), rt = b.rt, tracks = new Map();
while (!b.ended) {
  b.step();
  b.grenades.forEach(function (g) {
    if (g.kind === 'smoke') return;
    var tr = tracks.get(g); if (!tr) { tr = {}; tracks.set(g, tr); }
    b.bodyList(g.side, true).forEach(function (m) {
      if (m.id === g.from) return;
      var inside = Math.hypot(m.x - g.tx, m.z - g.tz) < 13;
      if (tr[m.id] == null) tr[m.id] = inside;
      else { if (!tr[m.id] && inside) { var it = rt.intent(m.idx); console.log(b.time.toFixed(1), 'INGRESS', m.id, rt.actionName[m.idx], m.downed ? 'DOWNED' : '', 'pos', m.x.toFixed(1), m.z.toFixed(1), 'burst', g.tx.toFixed(1), g.tz.toFixed(1), 'd', Math.hypot(m.x - g.tx, m.z - g.tz).toFixed(2), 'it', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' ' + it.mode : 'hold', 'dragger', m.dragging || '', 'helper', m.helper || '', 'from', g.from, 'gt', g.t.toFixed(1)); } tr[m.id] = inside; }
    });
  });
}
