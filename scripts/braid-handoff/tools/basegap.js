var W = require('../braid/world.js'), a = process.argv.slice(2);
var o = { scenario: a[0], seed: +a[1], duration: 600, squads: +a[2], enemySquads: +a[2] };
var last = {};
o.onShot = function (s) { last[s.idx] = b.time; };
var b = W.createBattle(o), rt = b.rt, why = {}, ticks = 0, gapTicks = 0, gapLen = [];
var gapStart = {};
while (!b.ended) {
  b.step();
  for (var sq = 0; sq < rt.n; sq++) {
    if (rt.i.kind[sq] !== 1 || !rt.i.boundState[sq]) continue;
    var team = rt.i.boundTeam[sq], kids = rt.children[sq];
    if (team < 0) continue;
    var movers = 0;
    for (var k = 0; k < kids.length; k++) { var j = kids[k], tk = rt.tasks[j]; if (rt.i.alive[j] && rt.i.team[j] === team && rt.actionName[j] === 'bound' && rt.i.move[j] && tk && tk.rush) movers++; }
    if (!movers) continue;
    ticks++;
    var base = false;
    for (k = 0; k < kids.length; k++) { j = kids[k]; if (rt.i.alive[j] && rt.i.team[j] !== team && b.time - (last[j] == null ? -1e9 : last[j]) <= 1) base = true; }
    if (base) { if (gapStart[sq] != null) { gapLen.push(b.time - gapStart[sq]); gapStart[sq] = null; } continue; }
    if (gapStart[sq] == null) gapStart[sq] = b.time;
    gapTicks++;
    for (k = 0; k < kids.length; k++) {
      j = kids[k];
      if (rt.i.team[j] === team) continue;
      var m = b.bodies[rt.ext[j]], r;
      if (!rt.i.alive[j]) r = 'down/dead';
      else {
        var c = rt.tactics.context(rt, j), it = rt.intent(j);
        r = rt.actionName[j] + ':' + (it.fire ? 'fireIntent' + it.fire + (m.reload > 0 ? ' reloading' : m.ammo <= 0 ? ' noammo' : m.cooldown > 0 ? ' cooldown' : ' (turning?)') : it.move && it.mode === 'dash' ? 'sprinting' : !c.threat ? 'noThreat' : c.threat.src !== 0 ? 'unseen conf' + (c.threat.conf > 0.45 ? '>.45' : '<.45') : 'seen-but-no-fire') + (m.role === 6 ? ' MEDIC' : '');
      }
      why[r] = (why[r] || 0) + 1;
    }
  }
}
gapLen.sort(function (x, y) { return x - y; });
console.log(a.join('-'), 'rush ticks', ticks, 'gap ticks', gapTicks, 'gaps', gapLen.length, 'median', gapLen[gapLen.length >> 1], 'p90', gapLen[Math.floor(gapLen.length * 0.9)]);
console.log(JSON.stringify(Object.entries(why).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 14)));
