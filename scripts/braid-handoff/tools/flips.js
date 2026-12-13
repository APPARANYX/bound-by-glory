var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var b = W.createBattle({ scenario: a[1], seed: +a[2], duration: 600, squads: +a[3], enemySquads: +a[3] }), rt = b.rt, prev = {}, pm = {}, out = {};
while (!b.ended) {
  b.step();
  for (var i = 0; i < rt.n; i++) {
    if (rt.i.kind[i] !== 0 || !rt.i.alive[i]) { delete prev[i]; continue; }
    var tk = rt.tasks[i];
    if (rt.actionName[i] === 'bound' && tk && tk.rush) {
      if (prev[i] != null && prev[i] !== rt.i.stance[i]) {
        var cs = rt.coverState && rt.coverState[i];
        var k = prev[i] + '>' + rt.i.stance[i] + ' ' + (pm[i] ? 'was-moving' : 'was-still') + '>' + (rt.i.move[i] ? 'moving' : 'still') + ' uf' + rt.i.underFire[i] + (cs && cs.sheltered ? ' sheltered' : '') + ' want' + rt.i.desiredStance[i];
        out[k] = (out[k] || 0) + 1;
      }
      prev[i] = rt.i.stance[i]; pm[i] = rt.i.move[i];
    } else delete prev[i];
  }
}
console.log(a.slice(1).join('-'), JSON.stringify(Object.entries(out).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 12)));
