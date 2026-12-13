const W = require('../braid/world.js');
const b = W.createBattle({ seed: 7, scenario: 'duel', duration: 600, variety: false });
b.rt.tactics = null;
const all = b.order.map(id => b.bodies[id]);
all.forEach((m, k) => { m.x = 20 + k * 6; m.z = 480; m.previous = null; b.rt.i.move[m.idx] = 0; });
const m = all[0]; m.x = 250; m.z = 250; m.heading = 2.2; b.rt.possess(m.idx);
for (const [label, ang] of [['forward', 2.2], ['strafe right', 2.2 + Math.PI / 2]]) {
  const x0 = m.x, z0 = m.z;
  for (let k = 0; k < 20; k++) { b.rt.playerInput({ move: { x: m.x + Math.sin(ang) * 6, z: m.z + Math.cos(ang) * 6, mode: 'walk' }, aim: 2.2, stance: 0 }); b.step(); }
  console.log(label, 'wanted', ang.toFixed(2), 'went', Math.atan2(m.x - x0, m.z - z0).toFixed(2), 'moved', Math.hypot(m.x - x0, m.z - z0).toFixed(2), 'heading', m.heading.toFixed(2));
}
