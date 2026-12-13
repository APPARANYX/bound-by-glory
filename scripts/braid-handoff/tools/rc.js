'use strict';
const path = require('path');
const root = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..');
const W = require(path.join(root, 'braid', 'world.js'));
const Tactics = require(path.join(root, 'braid', 'tactics.js'));
const action = id => Tactics.tables[0].find(a => a.id === id);
function field(opts) {
  const b = W.createBattle(Object.assign({ seed: 7, scenario: 'duel', duration: 600, variety: false }, opts));
  b.rt.tactics = null;
  const all = b.order.map(id => b.bodies[id]);
  all.forEach((m, k) => {
    m.x = 20 + (k % 10) * 6;
    m.z = m.side ? 480 : 20;
    m.previous = null;
    b.rt.i.move[m.idx] = 0;
    b.rt.i.fire[m.idx] = 0;
  });
  for (let k = 0; k < 30; k++) b.step();
  const man = all.find(m => m.side === 0 && m.role === 0);
  return { b, man };
}
for (const [x, z] of [
  [238, 170],
  [245, 170],
  [246, 170],
  [250, 176]
]) {
  for (const extra of [{}, { underFire: true }, { seen: true }]) {
    for (const opts of [{}, { remoteCover: false }]) {
      const { b, man } = field(opts);
      man.x = x;
      man.z = z;
      man.heading = 0;
      b.rt.f.x[man.idx] = x;
      b.rt.f.z[man.idx] = z;
      const c = Object.assign(Tactics.context(b.rt, man.idx), {
        contact: true,
        underFire: !!extra.underFire,
        task: { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 },
        threat: extra.seen
          ? { sub: -2, src: 0, x: 250, z: 230, d: 60, conf: 0.9, seen: b.time }
          : { sub: -2, src: 2, x: 250, z: 300, d: 130, conf: 0.6, seen: b.time }
      });
      const s = action('cover').score(c);
      console.log(x, z, JSON.stringify(extra), JSON.stringify(opts), s.toFixed(3), JSON.stringify(c._pick || null));
    }
  }
}
