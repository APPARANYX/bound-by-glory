// Offline plan and animation checks using the same assets as the Lab.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const make = require('./landscapes.js');

async function run() {
  const images = {};
  // Every Normandy sheet the art asks for by name (a new one, as the weathered signs' in #1084, must not make
  // the stub's Image fail on a sheet it was not told about).
  for (const name of fs
    .readdirSync(require('node:path').dirname(require.resolve('./sprites/terrain/normandy-details.webp')))
    .map(f => (f.match(/^normandy-(\w+)\.webp$/) || [])[1])
    .filter(Boolean)) {
    images[name] = await loadImage(require.resolve('./sprites/terrain/normandy-' + name + '.webp'));
  }
  function setup(query, reduced, missingSpans = false) {
    const env = vm.createContext({
      location: { search: '?terrainArt=normandy&' + query },
      URLSearchParams,
      matchMedia: q => ({ matches: reduced && q.includes('reduced-motion') }),
      document: { createElement: () => createCanvas(1, 1) },
      Image: function () {
        const c = createCanvas(1, 1);
        Object.defineProperty(c, 'src', {
          set(path) {
            if (missingSpans && path.includes('normandy-spans')) return;
            const src = images[path.match(/normandy-(\w+)\.webp/)[1]];
            c.width = c.naturalWidth = src.width;
            c.height = c.naturalHeight = src.height;
            c.getContext('2d').drawImage(src, 0, 0);
            c.onload();
          }
        });
        return c;
      }
    });
    vm.runInContext(fs.readFileSync(require.resolve('./climate.js'), 'utf8'), env);
    return env.BraidClimate;
  }
  // Lab reset switches maps without replacing the climate instance.
  function scene(layer, kind) {
    const map = make(kind, 7);
    const port = kind === 'port';
    const landing = kind === 'landing';
    const x0 = landing ? 210 : port ? 215 : 180;
    const z1 = landing ? 51 : port ? 72 : 260;
    const ppm = 10;
    const canvas = createCanvas(port ? 640 : 360, port ? 600 : 120);
    const ctx = canvas.getContext('2d');
    const xy = (x, z) => [(x - x0) * ppm, (z1 - z) * ppm];
    const view = { x0, z1, w: canvas.width, h: canvas.height, ppm };
    const strips = new Set();
    const draw = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image, ...args) => {
      if (image === layer.portReady() && args[0] === 33) strips.add(args[1]);
      return draw(image, ...args);
    };
    if (port || landing) layer.course(ctx, xy, view, map, 2);
    if (!landing) layer.district(ctx, xy, view, map, 2);
    const decks = port
      ? map.watercourse.piers.map(pier => {
          const [left, top] = xy(pier.x - pier.hw, pier.end);
          return Buffer.from(
            ctx.getImageData(
              Math.round(left),
              top,
              Math.round(2 * pier.hw * ppm),
              (pier.end - pier.start) * ppm
            ).data
          );
        })
      : [];
    return { pixels: Buffer.from(canvas.data()), strips, decks };
  }
  const failures = [];
  for (const [first, next] of [
    ['landing', 'station'],
    ['station', 'landing']
  ]) {
    const shared = setup('', false);
    scene(shared, first);
    const fresh = scene(setup('', false), next);
    if (!scene(shared, next).pixels.equals(fresh.pixels)) failures.push(first + ' to ' + next);
  }
  const modern = scene(setup('', false), 'port');
  const legacy = scene(setup('infrastructure=0', false), 'port');
  const missing = scene(setup('', false, true), 'port');
  if (legacy.strips.size !== 3) failures.push('port opt-out');
  if (missing.strips.size !== 3) failures.push('port missing spans');
  assert.deepEqual(failures, []);
  assert.deepEqual(legacy.strips, new Set([522, 532, 542]));
  assert.equal(modern.strips.size, 0);
  // Compare just the two decks. Disabling infrastructure also changes the sea.
  assert.equal(legacy.decks.length, 2);
  for (const [i, deck] of legacy.decks.entries()) {
    assert.ok(deck.equals(missing.decks[i]));
    assert.ok(!deck.equals(modern.decks[i]));
  }
  console.log('Both scenario orders and both port fallback paths passed');
  const canvas = createCanvas(500, 100),
    g = canvas.getContext('2d');
  const spans = [],
    draw = g.drawImage.bind(g);
  g.drawImage = (image, ...args) => {
    if (image.width === 1261) spans.push(args);
    return draw(image, ...args);
  };
  const climate = setup('', false);
  for (const kind of ['crossing', 'polders'])
    for (const seed of [1, 7, 17, 42]) {
      const map = make(kind, seed);
      spans.length = 0;
      climate.course(g, (x, z) => [x, 300 - z], { x0: 0, z1: 300, w: 500, h: 100, ppm: 1 }, map, 2);
      assert.equal(spans.length, 9);
      assert.equal(new Set(spans.map(a => a[0] + ',' + a[1])).size, 3);
      for (const [i, b] of map.watercourse.bridges.entries()) {
        const pieces = spans.slice(3 * i, 3 * i + 3);
        for (const [j, [, , , , x, y, w, h]] of pieces.entries()) {
          assert.equal(x, b.x - b.hw);
          assert.equal(w, 2 * b.hw);
          assert.ok(Math.abs(y + b.z + b.hd - (j * 2 * b.hd) / 3) < 0.001);
          assert.ok(Math.abs(h - (2 * b.hd) / 3) < 0.02);
        }
      }
    }
  const still = setup('detail=mobile', true),
    disabled = setup('infrastructure=0', false);
  for (const kind of ['landing', 'crossing']) {
    const map = make(kind, 7),
      north = kind === 'landing' ? 51 : 254;
    const view = { x0: 210, z1: north, w: 500, h: 100, ppm: 14 };
    function frame(layer, time) {
      g.clearRect(0, 0, 500, 100);
      layer.course(g, (x, z) => [(x - 210) * 14, (north - z) * 14], view, map, time);
      return Buffer.from(canvas.data());
    }
    const fixed = frame(climate, 1);
    assert.ok(fixed.equals(frame(climate, 1)));
    assert.ok(!fixed.equals(frame(climate, 3)));
    assert.ok(!fixed.equals(frame(disabled, 1)));
    assert.ok(frame(still, 1).equals(frame(still, 3)));
  }
  console.log('24 bridge footprints, ocean and river motion, pause, opt-out and reduced motion passed');
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
