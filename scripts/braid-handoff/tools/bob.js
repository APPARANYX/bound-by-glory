// Posture changes per minute of contact rush (bound action, rush task), per side.
var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], duration: 600, squads: +a[3], enemySquads: +a[3] };
var b = W.createBattle(o), rt = b.rt, rushT = 0, flips = 0, prev = {};
while (!b.ended) {
  b.step();
  for (var i = 0; i < rt.n; i++) {
    if (rt.i.kind[i] !== 0 || !rt.i.alive[i]) { delete prev[i]; continue; }
    var tk = rt.tasks[i];
    if (rt.actionName[i] === 'bound' && tk && tk.rush) { rushT += 0.1; if (prev[i] != null && prev[i] !== rt.i.stance[i]) flips++; prev[i] = rt.i.stance[i]; } else delete prev[i];
  }
}
console.log(a.slice(1).join('-').padEnd(18), a[0] === '.' ? 'head' : 'base', 'rush-min', (rushT / 60).toFixed(1), 'posture/min', rushT ? (flips / (rushT / 60)).toFixed(1) : '-');
