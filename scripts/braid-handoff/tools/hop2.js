const W = require('../braid/world.js'), T = require('../braid/tactics.js');
for (const o of [{}, { hopTest: false }, { hopTest: false, towardHeld: false }]) {
const b = W.createBattle(Object.assign({ seed: 7, scenario: 'duel', duration: 600, variety: false }, o));
b.rt.tactics = null;
const all = b.order.map(id => b.bodies[id]);
all.forEach((m, k) => { m.x = 20 + (k % 10) * 6; m.z = m.side ? 480 : 20; m.previous = null; b.rt.i.move[m.idx] = 0; });
for (let k = 0; k < 30; k++) b.step();
const man = all.find(m => m.side === 0 && m.role === 0);
man.x = 245; man.z = 175; b.rt.f.x[man.idx] = 245; b.rt.f.z[man.idx] = 175;
const sq = b.rt.i.parent[man.idx];
b.rt.children[sq].forEach(j => { if (b.rt.i.team[j] !== b.rt.i.team[man.idx]) b.rt.f.lastFiredAt[j] = b.time - 0.2; });
const task = { roleCode: 2, x: 215, z: 20, boundX: 215, boundZ: 100, rush: true, dx: 0, dz: -1 };
const c = Object.assign(T.context(b.rt, man.idx), { contact: true, task, threat: { sub: -2, src: 0, x: 250, z: 300, d: 125, conf: 1, seen: b.time } });
console.log(JSON.stringify(o), 'spots', JSON.stringify(T.coverFor(c).spots.slice(0,4).map(s => [s.x.toFixed(1), s.z.toFixed(1), s.type])));
T.tables[0].find(a => a.id === 'bound').run(c);
const it = b.rt.intent(man.idx); console.log('  it', it.move, it.x.toFixed(1), it.z.toFixed(1), it.mode);
}
