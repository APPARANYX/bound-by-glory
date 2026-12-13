const W = require('../braid/world.js');
const b = W.createBattle({ seed: 3, scenario: 'meeting', duration: 1200 });
let found = 0, n = 0, wrong = 0;
for (let t = 0; t < 6000; t++) {
  b.step();
  if (t % 50) continue;
  for (const id of b.order) {
    const m = b.bodies[id];
    if (!m.alive || m.downed || m.side) continue;
    for (const ob of b.objectives) {
      n++;
      for (let oi = m.idx, h = 0; oi >= 0 && h < 4; oi = b.rt.i.parent[oi], h++) {
        const e = b.rt.objBelief[oi] && b.rt.objBelief[oi][ob.id];
        if (e) { found++; if (e.owner !== ob.owner) wrong++; break; }
      }
    }
  }
}
console.log('checks', n, 'with a belief', found, 'belief differs from truth (stale or wrong)', wrong);
