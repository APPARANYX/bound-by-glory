// Append the four original Shingle rows and sixteen chipped concrete pieces.
// Source pixels use the retained prop scale, with the same world seeds and light.
const fs = require('node:fs');
const vm = require('node:vm');
const { createCanvas, Path2D } = require('@napi-rs/canvas');

module.exports = function demolitionAtlas() {
  const root = {};
  const document = { createElement: () => createCanvas(1, 1) };
  for (const name of ['engineers', 'field-art', 'engineer-art']) {
    const file = require.resolve('./road/field/studio/' + name + '.js');
    vm.compileFunction(fs.readFileSync(file, 'utf8'), ['globalThis', 'Path2D', 'document'])(
      root,
      Path2D,
      document
    );
  }
  const canvas = createCanvas(1024, 256);
  const g = canvas.getContext('2d');
  const lanes = root.BraidEngineers.sites(1, true).filter(s => s.skin === 'teeth');
  if (lanes.length !== 4) throw Error('Check Shingle artwork layout');
  for (const [i, site] of lanes.entries()) {
    if (site.length !== 20 || site.a !== 0 || Number(site.flag) !== i + 1)
      throw Error('Check Shingle demolition alignment');
    g.save();
    g.translate(200 + (i % 2) * 400, 64 + Math.floor(i / 2) * 128);
    g.scale(16, 16);
    root.BraidEngineerArt.draw(g, site);
    g.restore();
  }

  let seed = 873;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function polygon(points, color) {
    g.beginPath();
    for (const p of points) g.lineTo(...p);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  for (let i = 0; i < 16; i++) {
    g.save();
    g.translate(828 + (i % 4) * 56, 32 + Math.floor(i / 4) * 64);
    const rim = Array.from({ length: 8 }, (_, j) => {
      const a = ((j + rand() * 0.6) * Math.PI) / 4;
      return [Math.cos(a) * (12 + 12 * rand()), Math.sin(a) * (9 + 12 * rand())];
    });
    polygon(
      rim.map(([x, y]) => [x + 2, y + 5]),
      '#2f251f'
    );
    const cap = rim.map(([x, y]) => [x * 0.7 - 3, y * 0.72 - 4]);
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      polygon([rim[j], rim[k], cap[k], cap[j]], ['#675e50', '#797366', '#555148'][j % 3]);
    }
    polygon(cap, ['#c0b9a9', '#f1e1c1', '#aaa28d', '#d0cabd'][i % 4]);
    g.clip();
    for (let j = 0; j < 96; j++) {
      g.fillStyle = j % 3 ? '#3a2c2158' : '#fffceeac';
      g.fillRect(rand() * 36 - 18, rand() * 36 - 18, rand() * 3, rand() * 3);
    }
    g.restore();
  }
  return Buffer.from(g.getImageData(0, 0, 1024, 256).data);
};
