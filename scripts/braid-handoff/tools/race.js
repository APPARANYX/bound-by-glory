var W = require('../braid/world.js'), a = process.argv.slice(2);
var o = { scenario: 'meeting', seed: +a[0], squads: 5, enemySquads: 5, duration: 200 };
(a[1] || '').split(',').filter(Boolean).forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), first = { 0: null, 1: null }, n = { 0: 0, 1: 0 }, dist0 = { 0: 0, 1: 0 };
var B = { x: 250, z: 250, r: 34 };
while (!b.ended && b.time < 150) {
  b.step();
  b.order.forEach(function (id) { var m = b.bodies[id]; if (m.alive && !m.downed && first[m.side] == null && Math.hypot(m.x - B.x, m.z - B.z) < B.r) first[m.side] = +b.time.toFixed(1); });
  if (Math.abs(b.time - 60) < 0.05) b.order.forEach(function (id) { var m = b.bodies[id]; if (m.alive) { n[m.side]++; dist0[m.side] += Math.hypot(m.x - B.x, m.z - B.z); } });
}
console.log('seed', a[0], (a[1] || 'on').padEnd(9), 'first in B: us', first[0], 'ge', first[1], '| mean dist to B at 60 s: us', (dist0[0] / n[0]).toFixed(0), 'ge', (dist0[1] / n[1]).toFixed(0));
