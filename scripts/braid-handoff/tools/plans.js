var W = require('../braid/world.js'), T = require('../braid/tactics.js'), a = process.argv.slice(2);
var b = W.createBattle({ scenario: a[0], seed: +a[1], squads: +a[2], enemySquads: +a[2], duration: 600 }), rt = b.rt;
while (!b.ended) b.step();
var out = [];
for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 2) { var br = T.brief(rt, i); out.push(br.side + ' rev ' + br.rev + ' new ' + br.history.filter(function (h) { return !h.kept; }).length + ' reserve ' + (br.reserveWhy ? br.reserveWhy.t + ' ' + br.reserveWhy.why : br.reserve ? 'held' : 'none') + ' plans ' + br.history.filter(function (h) { return !h.kept; }).map(function (h) { return h.t + ':' + h.id; }).join(',')); }
console.log(a.join('-').padEnd(16), out.join(' | '));
