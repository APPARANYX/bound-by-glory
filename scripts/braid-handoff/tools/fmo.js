// Contact-bound fire coverage for a root and off flags: node .pto/fmo.js <root> <scenario> <seed> <squads> [offFlags]
var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], duration: 600, squads: +a[3], enemySquads: +a[3] };
if (a[4]) a[4].split(',').forEach(function (k) { o[k] = false; });
var last = {};
o.onShot = function (s) { last[s.idx] = b.time; };
var b = W.createBattle(o), rt = b.rt, all = [0, 0], fire = [0, 0], call = [0, 0], cfire = [0, 0], rushT = 0, flips = 0, prevSt = {};
while (!b.ended) {
  b.step();
  for (var q2 = 0; q2 < rt.n; q2++) {
    if (rt.i.kind[q2] !== 0 || !rt.i.alive[q2]) { delete prevSt[q2]; continue; }
    var tk2 = rt.tasks[q2];
    if (rt.actionName[q2] === 'bound' && tk2 && tk2.rush) {
      rushT += 0.1;
      if (prevSt[q2] != null && prevSt[q2] !== rt.i.stance[q2]) flips++;
      prevSt[q2] = rt.i.stance[q2];
    } else delete prevSt[q2];
  }
  for (var sq = 0; sq < rt.n; sq++) {
    if (rt.i.kind[sq] !== 1 || !rt.i.boundState[sq]) continue;
    var team = rt.i.boundTeam[sq], side = rt.i.side[sq], kids = rt.children[sq], base = false;
    if (team < 0) continue;
    for (var k = 0; k < kids.length; k++) { var j = kids[k]; if (rt.i.alive[j] && rt.i.team[j] !== team && b.time - (last[j] == null ? -1e9 : last[j]) <= 1) base = true; }
    for (k = 0; k < kids.length; k++) {
      j = kids[k];
      if (!rt.i.alive[j] || rt.i.team[j] !== team || rt.actionName[j] !== 'bound' || !rt.i.move[j]) continue;
      all[side]++; if (base) fire[side]++;
      var tk = rt.tasks[j];
      if (tk && tk.rush) { call[side]++; if (base) cfire[side]++; }
    }
  }
}
var s = b.summary();
console.log(a.slice(1, 4).join('-').padEnd(16), (a[4] || 'head').padEnd(12), 'contact bound moving with base fire', [0, 1].map(function (q) { return call[q] ? (100 * cfire[q] / call[q]).toFixed(1) + '% of ' + call[q] : '-'; }).join(' | '), ' all', [0, 1].map(function (q) { return all[q] ? (100 * fire[q] / all[q]).toFixed(1) + '%' : '-'; }).join(' | '), 'kills', s.kills.us + '/' + s.kills.ge, 'rush-min', (rushT / 60).toFixed(1), 'posture/min', rushT ? (flips / (rushT / 60)).toFixed(1) : '-');
