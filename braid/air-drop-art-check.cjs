'use strict';
const assert = require('node:assert/strict');
const manifest = require('./sprites/air/air.json');
const { sampleBattle, sampleDrop } = require('./air-art');
const empty = { planes: [], falling: [], blasts: [] };
assert.deepEqual(sampleBattle(manifest, empty), { shadow: [], flight: [], blast: [] });
const planes = [0, 1].map(side => ({
  side,
  kind: 'drop',
  x: 100,
  z: 200,
  heading: 0,
  altitude: 1,
  alpha: 1
}));
const packet = sampleBattle(manifest, { ...empty, planes });
for (const [i, plane] of planes.entries()) {
  assert.equal(packet.flight[i][0], plane.x);
  assert.equal(packet.shadow[i][0], plane.x);
}
assert.deepEqual(
  packet.flight.map(p => p.slice(6)),
  ['us-c47', 'ge-ju52'].map(key => manifest.aircraft[key].rect)
);
assert.deepEqual(
  packet.shadow.map(p => p.slice(6)),
  packet.flight.map(p => p.slice(6))
);
for (const [side, name] of ['us', 'ge'].entries()) {
  for (const [phase, clip] of Object.entries(manifest.drop[name].clips)) {
    for (let i = 0; i < clip.length; ++i) {
      const progress = (i + 0.5) / clip.length;
      const h = phase === 'touchdown' ? 0 : 0.85;
      const row = { x: 22, z: 50, heading: 0.8, side, phase, progress, h };
      const before = JSON.stringify(row);
      const p = sampleBattle(manifest, { ...empty, jumpers: [row] });
      const layers = sampleDrop(manifest, name, phase, progress, h);
      for (const key of ['soldier', 'straps', 'canopy']) {
        const art = layers[key];
        if (!art) {
          assert.equal(p[key]?.length || 0, 0);
          continue;
        }
        const span = manifest.coordinateSystem[key === 'soldier' ? 'bodyModelSpan' : 'canopyModelSpan'];
        assert.deepEqual(p[key][0], [
          22,
          50 + 12 * h,
          0.8,
          span,
          span,
          key === 'canopy' && h > 0.5 ? 0.5 : 1,
          ...art.rect
        ]);
      }
      if (layers.canopy) {
        assert.equal(p.chuteShadow[0][1], 50);
        assert.deepEqual(p.chuteShadow[0].slice(6), p.canopy[0].slice(6));
      }
      assert.equal(JSON.stringify(row), before);
    }
  }
}
const occluded = { side: 1, x: 51, z: 40, h: 0.1, heading: 0, phase: 'descent', progress: 0.1 };
const clear = { ...occluded, x: 12 };
const high = { ...occluded, x: 78, h: 0.8 };
const fog = sampleBattle(manifest, { ...empty, jumpers: [occluded, clear, high] }, x => x < 50);
for (const layer of ['soldier', 'straps', 'canopy'])
  assert.deepEqual(
    fog[layer].map(r => r[0]),
    [12, 78]
  );
assert.deepEqual(
  fog.chuteShadow.map(r => r[0]),
  [12]
);
console.log(
  'A3: transports, full clip sequences, shadows, alpha, pose scale and shared draw packets passed.'
);
