const R = process.env.R || '/projects/sandbox/bound-by-glory/braid';
const W = require(R + '/world.js'), T = require(R + '/tactics.js');
for (const opts of [{}, { towardHeld: false }]) {
  const b = W.createBattle(Object.assign({ seed: 7, scenario: 'duel', duration: 600, variety: false }, opts));
  b.rt.tactics = null;
  const all = b.order.map(id => b.bodies[id]);
  all.forEach((m, k) => { m.x = 20 + (k % 10) * 6; m.z = m.side ? 480 : 20; m.previous = null; b.rt.i.move[m.idx] = 0; });
  for (let k = 0; k < 30; k++) b.step();
  const man = all.find(m => m.side === 0 && m.role === 0);
  man.x = 250; man.z = 150; b.rt.f.x[man.idx] = 250; b.rt.f.z[man.idx] = 150;
  b.rt.f.coverX[man.idx] = 250; b.rt.f.coverZ[man.idx] = 130; b.rt.f.coverSetAt[man.idx] = b.time - 5; b.rt.f.coverSince[man.idx] = b.time - 5; b.rt.i.coverKind[man.idx] = 0;
  const task = { roleCode: 2, x: 250, z: 300, boundX: 250, boundZ: 190, rush: false, dx: 0, dz: 1 };
  const c = Object.assign(T.context(b.rt, man.idx), { contact: false, task });
  T.tables[0].find(a => a.id === 'bound').run(c);
  const it = b.rt.intent(man.idx);
  console.log(JSON.stringify(opts), 'it', it.move, it.x.toFixed(1), it.z.toFixed(1));
}
