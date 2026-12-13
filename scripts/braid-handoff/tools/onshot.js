const W = require('../braid/world.js');
let calls = 0, nullTarget = 0;
const b = W.createBattle({ seed: 7, scenario: 'duel', duration: 600, variety: false, onShot: (s, t) => { calls++; if (!t) nullTarget++; } });
b.rt.tactics = null;
const m = b.order.map(id => b.bodies[id]).find(x => x.side === 0 && x.role === 0);
b.rt.possess(m.idx);
for (let k = 0; k < 40; k++) { m.ammo = 8; b.rt.playerInput({ aim: 0, stance: 0, fire: 3 }); b.step(); }
console.log('player rounds', b.rt.f.shotsFired[m.idx], 'onShot calls', calls, 'with no target', nullTarget);
