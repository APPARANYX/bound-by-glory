var W = require('../braid/world.js'), a = process.argv.slice(2);
var CASES = { 'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }, 'village-7-3v3': { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }, 'defense-7-5v5': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }, 'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }, 'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }, 'meeting-7': { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 }, 'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 } };
var b = W.createBattle(Object.assign({ duration: 600 }, CASES[a[0]])), rt = b.rt, m = b.bodies[a[1]], t0 = +a[2], t1 = +a[3];
while (b.time < t1) {
  b.step();
  if (b.time < t0 || Math.round(b.time * 10) % +(a[4] || 5)) continue;
  var it = rt.intent(m.idx), gr = rt.goalResults[m.idx], c = rt.tactics.context(rt, m.idx);
  var near = b.order.map(function (id) { return b.bodies[id]; }).filter(function (o) { return o !== m && o.alive && Math.hypot(o.x - m.x, o.z - m.z) < 2.5; }).map(function (o) { return o.id + (o.downed ? '(down)' : '') + '@' + Math.hypot(o.x - m.x, o.z - m.z).toFixed(1); });
  console.log(b.time.toFixed(1), rt.actionName[m.idx], 'pos', m.x.toFixed(2), m.z.toFixed(2), 'it', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' ' + it.mode : 'hold', 'gr', gr ? gr.status + ' ' + (gr.x != null ? gr.x.toFixed(1) + ',' + gr.z.toFixed(1) : '') : '-', 'moving', !!m.moving, 'nav', m.nav ? m.nav.pts.length + ' i' + m.nav.i + (m.nav.leg ? ' leg' : '') + (m.nav.safe ? ' safe' : '') : '-', 'corner', rt.i.cornerId[m.idx], 'near', near.join(' '), 'contact', c.contact ? 1 : 0, 'stance', m.stance, 'head', (m.heading || 0).toFixed(2), 'avoid', m.avoidSide || 0, 'pass', m.passSide || 0);
}
