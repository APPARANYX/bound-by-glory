// Offline renderer fixture. Supply @napi-rs/canvas 0.1.100 via NODE_PATH.
// Set TERRAIN_SAMPLE to an output PNG path for visual inspection.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const src = fs.readFileSync(require.resolve('./terrain-art.js'), 'utf8');
const features = [
  { type: 'trench', x: 9, z: 17, x2: 57, z2: 10, w: 2.4 },
  { type: 'hedgerow', x: 22, z: 35, hw: 18, hd: 1.7, a: -0.2 },
  { type: 'crater', x: 49, z: 35, r: 5 },
  { type: 'foxhole', x: 30, z: 26, r: 2.4 },
  { type: 'wall', x: 12, z: 27, r: 3, h: 0.6 }
];
for (let i = 0; i < 9; i++)
  features.push({
    type: 'hedge',
    x: 7 + 6 * i,
    z: 49 + Math.sin(i) * 4,
    r: i % 3 === 0 ? 3 : 5,
    h: i % 3 === 0 ? 2 : 6
  });
async function test() {
  const atlas = await loadImage(require.resolve('./terrain-normandy.webp'));
  const pixels = createCanvas(1024, 1024);
  const ctx = pixels.getContext('2d');
  let requested;
  function setup(search) {
    const env = {
      location: { search },
      document: { createElement: () => createCanvas(1, 1) },
      Image: function () {
        requested = createCanvas(atlas.width, atlas.height);
        requested.getContext('2d').drawImage(atlas, 0, 0);
        requested.naturalWidth = atlas.width;
        requested.naturalHeight = atlas.height;
        return requested;
      }
    };
    vm.runInNewContext(src, env);
    return env.BraidTerrainArt;
  }
  const paint = art => {
    art.paintRegion(
      ctx,
      (x, z) => [x * 16, (64 - z) * 16],
      16,
      { x0: 0, x1: 64, z0: 0, z1: 64 },
      features,
      [],
      1024,
      1024
    );
    return pixels.toBuffer('image/png');
  };
  const baseline = paint(setup(''));
  assert.equal(requested, undefined);
  const art = setup('?terrainArt=normandy');
  assert.deepEqual(paint(art), baseline);
  const tiles = art.tiles(features, 64, []);
  const view = { x0: 0, z1: 64, w: 1024, h: 1024, ppm: 16 };
  function tiled() {
    for (let i = 0; i < 3; i++) tiles.draw(ctx, view);
    return pixels.toBuffer('image/png');
  }
  const before = tiled();
  requested.onload();
  const after = tiled();
  assert.ok(!before.equals(after), 'Cached tiles must refresh on load');
  const sample = paint(art);
  assert.ok(!baseline.equals(sample));
  assert.deepEqual(paint(art), sample);
  if (process.env.TERRAIN_SAMPLE) fs.writeFileSync(process.env.TERRAIN_SAMPLE, sample);
  console.log('Fallback, tile refresh and deterministic terrain rendering passed');
}
test().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
