// Isolate prop and chimney shadows from the live camera and sprites.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');
const read = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
const document = { createElement: () => createCanvas(1, 1) };
for (const light of ['dawn', 'noon', 'sunset', 'dusk', 'night']) {
  const env = vm.createContext({
    document,
    URLSearchParams,
    location: { search: '?terrainArt=normandy&light=' + light }
  });
  vm.runInContext(read('climate'), env);
  const climate = env.BraidClimate;
  const [dx, dy] = climate.cast;
  const samples = [];
  // Use a blank roof to measure the shadow independently of the roof material.
  climate.townRoof = () => true;
  climate.frontage = () => {};
  climate.detail = () => true;
  climate.townReady = () => true;
  climate.prop = g => {
    if (g.canvas.width !== 480) {
      g.beginPath();
      g.arc(0, 0, 0.45, 0, 2 * Math.PI);
      g.fill();
    }
    return true;
  };
  vm.runInContext(read('terrain-art'), env);
  const art = env.BraidTerrainArt;
  for (const a of [0, 0.8, -1.42]) {
    for (const alpha of [1, 0.5]) {
      const g = createCanvas(480, 480).getContext('2d');
      g.translate(240, 240);
      g.rotate(-a);
      g.globalAlpha = alpha;
      const gradient = g.createLinearGradient.bind(g);
      g.createLinearGradient = (x, y, u, v) => {
        const m = g.getTransform();
        const X = m.a * (u - x) + m.c * (v - y),
          Y = m.b * (u - x) + m.d * (v - y);
        assert.ok(Math.abs(X * dy - Y * dx) < 0.001 && X * dx + Y * dy > 0);
        samples.push([X, Y]);
        return gradient(x, y, u, v);
      };
      assert.ok(art.roof(g, { hw: 7, hd: 6, a }, 140, 120));
      const pixels = g.canvas.data();
      let peak = 0;
      for (let i = 3; i < pixels.length; i += 4) peak = Math.max(peak, pixels[i]);
      assert.ok(Math.abs(peak - 168 * alpha) < 3, light + ' inherited opacity ' + peak);
    }
  }
  assert.equal(samples.length, 6);
  const g = createCanvas(480, 480).getContext('2d');
  const rect = { type: 'cwall', x: 10, z: 10, skin: 9, hw: 1.5, hd: 1.5, h: 1, a: -0.5 };
  function paint() {
    g.clearRect(0, 0, 480, 480);
    art.paintRegion(g, () => [240, 240], 30, { x0: 0, x1: 20, z0: 0, z1: 20 }, [rect], [], 480, 480, 'over');
    return Buffer.from(g.canvas.data());
  }
  const first = paint();
  assert.ok(first.equals(paint()));
  function alpha(x, y) {
    return g.getImageData(Math.round(240 + x * 30), Math.round(240 + y * 30), 1, 1).data[3];
  }
  assert.ok(alpha(dx * 0.63, dy * 0.63) > 60);
  assert.equal(alpha(0, -1.2), 0, light + ' transparent prop corner');
}
console.log('Five sun directions, 30 roof rotations/fades and cached silhouette coverage passed');
