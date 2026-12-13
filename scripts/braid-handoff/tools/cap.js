var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], squads: 5, enemySquads: 5, duration: 600 };
(a[2] || '').split(',').filter(Boolean).forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), rt = b.rt, firstContact = {};
while (!b.ended) {
  b.step();
  for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 1 && rt.i.alive[i]) { var c = rt.reports; }
}
var s = b.summary();
var out = [];
for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 2 && rt.plans && rt.plans[i]) { var br = T.brief(rt, i); out.push(br.side + ':' + br.history.map(function (h) { return h.t + ' ' + h.why + '>' + h.id; }).join('; ')); }
console.log(a.join('-'), 'kills', s.kills.us + '/' + s.kills.ge, 'caps', JSON.stringify(s.captures.map(function (c) { return c.t + c.id + c.owner; })), 'deaths by 120s?');
out.forEach(function (l) { console.log('   ', l.slice(0, 400)); });
