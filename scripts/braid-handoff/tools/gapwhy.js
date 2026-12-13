var W = require('../braid/world.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] };
var last = {};
o.onShot = function (s) { last[s.idx] = b.time; };
var b = W.createBattle(o), rt = b.rt, n = 0, out = {};
while (!b.ended) {
  b.step();
  for (var sq = 0; sq < rt.n; sq++) {
    if (rt.i.kind[sq] !== 1 || !rt.i.boundState[sq]) continue;
    var team = rt.i.boundTeam[sq], kids = rt.children[sq];
    if (team < 0) continue;
    var base = false, baseRt = false;
    for (var k = 0; k < kids.length; k++) { var j = kids[k]; if (rt.i.alive[j] && rt.i.team[j] !== team) { if (b.time - (last[j] == null ? -1e9 : last[j]) <= 1) base = true; if (rt.f.lastFiredAt[j] > 0 && b.time - rt.f.lastFiredAt[j] <= 2) baseRt = true; } }
    if (base) continue;
    for (k = 0; k < kids.length; k++) {
      j = kids[k]; var tk = rt.tasks[j];
      if (!rt.i.alive[j] || rt.i.team[j] !== team || rt.actionName[j] !== 'bound' || !rt.i.move[j] || !tk || !tk.rush) continue;
      var key = 'mode' + rt.i.moveMode[j] + ' baseRt2s ' + baseRt + ' smoke ' + !!(rt.smokeResults[sq] && rt.smokeResults[sq].status === 'landed') + ' thinkIn ' + (rt.f.thinkAt[j] - b.time > 0.5 ? '>0.5' : 'ok') + ' myTeam ' + rt.i.team[j] + ' tokTeam ' + team;
      out[key] = (out[key] || 0) + 1;
    }
  }
}
console.log(a.join('-'), JSON.stringify(out, null, 0));
