const W = require('../braid/world.js');
for (const sc of ['meeting', 'village', 'defense']) {
  const b = W.createBattle({ seed: 7, scenario: sc, duration: 10, variety: false });
  const T = b.terrain;
  for (const B of T.features.filter(f => f.type === 'building')) {
    const ws = (B.posts || []).filter(p => p.kind === 'window');
    for (const s of ws) for (const n of ws) {
      if (s === n) continue;
      if (s.nz < -0.5 && n.nz > 0.5 && Math.abs(s.x - n.x) < 0.4) {
        const x = (s.x + n.x) / 2, z0 = B.z - B.hd - 10, z1 = B.z + B.hd + 10;
        console.log(sc, 'bld', B.x, B.z, 'x', x.toFixed(2), 'terrainLOS', T.los(x, z0, x, z1, 1.65, 1.65), 'worldLOS', b.los(x, z0, x, z1, 'stand', 'stand'));
      }
      if (s.nx < -0.5 && n.nx > 0.5 && Math.abs(s.z - n.z) < 0.4) {
        const z = (s.z + n.z) / 2, x0 = B.x - B.hw - 10, x1 = B.x + B.hw + 10;
        console.log(sc, 'bld', B.x, B.z, 'z', z.toFixed(2), 'terrainLOS', T.los(x0, z, x1, z, 1.65, 1.65), 'worldLOS', b.los(x0, z, x1, z, 'stand', 'stand'));
      }
    }
  }
}
