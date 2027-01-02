// Exercise the actual trace history against a visible plant, with fixed render times.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const make = require('./landscapes.js');
const Terrain = require('./terrain.js');
const traces = require('./field-traces.js');
async function run() {
  const sheet = await loadImage(require.resolve('./sprites/terrain/normandy-woodland.webp'));
  let deliver;
  const env = vm.createContext({
    document: { createElement: () => createCanvas(1, 1) },
    Image: function () {
      const image = createCanvas(720, 720);
      Object.defineProperty(image, 'src', {
        set(path) {
          assert.equal(path, 'sprites/terrain/normandy-woodland.webp?v=1');
          image.naturalWidth = sheet.width;
          image.naturalHeight = sheet.height;
          image.getContext('2d').drawImage(sheet, 0, 0);
          deliver = () => image.onload();
        }
      });
      return image;
    }
  });
  vm.runInContext(fs.readFileSync(require.resolve('./woodland.js'), 'utf8'), env);
  const options = { season: 'spring', weather: 'clear', light: 'noon' };
  const floor = env.BraidWoodland({ options });
  const map = Terrain.create(make('ardennes'));
  map.free(232, 258, 0.38); // Build the terrain spatial index before comparing feature data.
  const original = JSON.stringify(map.features);
  const canvas = createCanvas(640, 448),
    g = canvas.getContext('2d');
  const view = { x0: 220, z1: 267, w: 640, h: 448, ppm: 26 };
  const xy = (x, z) => [(x - view.x0) * 26, (view.z1 - z) * 26];
  const history = traces(options, false);
  const blank = Buffer.from(canvas.data());
  function frame(t, renderer = floor, terrain = map, trail = history) {
    g.clearRect(0, 0, 640, 448);
    renderer.paint(g, xy, view, terrain, t, trail);
    return Buffer.from(canvas.data());
  }
  assert.deepEqual(frame(0), blank);
  deliver();
  assert.ok(floor.ready());
  let plant;
  const draw = g.drawImage.bind(g);
  g.drawImage = (image, ...args) => {
    if (!plant && args.length === 8 && args[1] < 10) {
      const { e, f } = g.getTransform();
      if (e > 40 && e < 600 && f > 40 && f < 408) plant = { x: view.x0 + e / 26, z: view.z1 - f / 26 };
    }
    return draw(image, ...args);
  };
  const before = frame(1);
  assert.ok(plant);
  assert.deepEqual(frame(1), before);
  assert.ok(!frame(2).equals(before));
  assert.deepEqual(frame(1, floor, Terrain.create(make('ardennes'))), before);
  assert.equal(JSON.stringify(map.features), original);
  for (const blocked of [
    { onRoad: () => true },
    { free: () => false },
    { watercourse: { surface: () => 'deep' } },
    { scenery: { urban: true } },
    { scenery: { region: 'desert' } }
  ])
    assert.deepEqual(frame(1, floor, { ...map, ...blocked }), blank);
  const viewer = { id: 'viewer', alive: true, x: plant.x - 0.38, z: plant.z + 0.115 };
  const hidden = { ...viewer, id: 'hidden' };
  const battle = { time: 0, terrain: map, order: ['viewer', 'hidden'], bodies: { viewer, hidden } };
  history.sample(battle, viewer);
  hidden.x += 0.4;
  battle.time = 0.5;
  history.sample(battle, viewer);
  assert.deepEqual(frame(1), before, 'unobserved walker');
  viewer.x += 0.4;
  battle.time = 1;
  history.sample(battle, viewer);
  assert.ok(!frame(1).equals(before), 'plant folds');
  assert.deepEqual(frame(5), frame(5, floor, map, null), 'plant recovers');
  const still = env.BraidWoodland({ options, still: true, mobile: true });
  deliver();
  assert.deepEqual(frame(1, still), frame(5, still));
  view.ppm = 9;
  assert.deepEqual(frame(1, still), blank);
  console.log(
    'Woodland fallback, seed, exclusions, wind, viewer isolation, bending, recovery and mobile cutoff passed'
  );
}
run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
