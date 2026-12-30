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
  const images = {};
  for (const name of [
    'normandy-details',
    'normandy-setts',
    'terrain-normandy',
    'normandy-regions',
    'normandy-grass',
    'normandy-earth',
    'normandy-village',
    'normandy-wheat',
    'normandy-seasons'
  ])
    images[name + '.webp'] = await loadImage(require.resolve('./sprites/terrain/' + name + '.webp'));
  const pixels = createCanvas(1024, 1024);
  const ctx = pixels.getContext('2d');
  const requested = {};
  let current;
  const climateSrc = fs.readFileSync(require.resolve('./climate.js'), 'utf8');
  function setup(search) {
    const env = {
      location: { search },
      document: { createElement: () => createCanvas(1, 1) },
      Image: function () {
        const image = createCanvas(1, 1);
        image.naturalWidth = 0;
        Object.defineProperty(image, 'src', {
          set(url) {
            assert.match(url, /^sprites\/terrain\/[a-z-]+\.webp\?v=\d+$/);
            const name = url.split('/').pop().split('?')[0];
            const decoded = images[name];
            requested[name] = () => {
              image.naturalWidth = image.width = decoded.width;
              image.naturalHeight = image.height = decoded.height;
              image.getContext('2d').drawImage(decoded, 0, 0);
              image.onload();
            };
          }
        });
        return image;
      }
    };
    env.URLSearchParams = URLSearchParams;
    vm.createContext(env);
    vm.runInContext(climateSrc, env);
    current = env.BraidClimate;
    vm.runInContext(src, env);
    return env.BraidTerrainArt;
  }
  const paint = (art, roads = []) => {
    art.paintRegion(
      ctx,
      (x, z) => [x * 16, (64 - z) * 16],
      16,
      { x0: 0, x1: 64, z0: 0, z1: 64 },
      features,
      roads,
      1024,
      1024
    );
    return pixels.toBuffer('image/png');
  };
  const baseline = paint(setup(''));
  assert.deepEqual(Object.keys(requested), []);
  const old = setup('?terrainArt=normandy&groundArt=0&villageArt=0&crops=0');
  assert.deepEqual(Object.keys(requested), ['terrain-normandy.webp']);
  requested['terrain-normandy.webp']();
  const original = paint(old);
  const art = setup('?terrainArt=normandy');
  assert.ok(paint(art).equals(baseline), 'baseline');
  const tiles = art.tiles(features, 64, []);
  const view = { x0: 0, z1: 64, w: 1024, h: 1024, ppm: 16 };
  function tiled() {
    for (let i = 0; i < 3; i++) tiles.draw(ctx, view);
    return pixels.toBuffer('image/png');
  }
  const before = tiled();
  requested['terrain-normandy.webp']();
  assert.ok(paint(art).equals(original), 'original');
  const atlasTiles = tiled();
  requested['normandy-earth.webp']();
  assert.ok(paint(art).equals(original), 'original');
  requested['normandy-grass.webp']();
  const after = tiled();
  assert.ok(!atlasTiles.equals(after));
  assert.ok(!before.equals(after), 'Cached tiles must refresh on load');
  const sample = paint(art);
  assert.ok(!baseline.equals(sample));
  assert.ok(paint(art).equals(sample));
  assert.ok(!original.equals(sample));
  const roads = [
    {
      pts: [
        [0, 28],
        [19, 23],
        [39, 22],
        [64, 28]
      ],
      w: 3.6
    }
  ];
  const roadSample = paint(art, roads);
  const overview = createCanvas(600, 600);
  art
    .tiles(features, 1200, roads)
    .draw(overview.getContext('2d'), { x0: 0, z1: 1200, w: 600, h: 600, ppm: 0.5 });
  assert.equal(overview.getContext('2d').getImageData(300, 300, 1, 1).data[3], 255);
  if (process.env.OVERVIEW) fs.writeFileSync(process.env.OVERVIEW, overview.toBuffer('image/png'));
  assert.ok(!roadSample.equals(sample));
  if (process.env.ROAD_SAMPLE) fs.writeFileSync(process.env.ROAD_SAMPLE, roadSample);
  // Check a strip straddling the x=32 m tile edge against the same pixels of the full map.
  function strip(left, width) {
    const c = createCanvas(width, 512);
    art.paintRegion(
      c.getContext('2d'),
      (x, z) => [x * 16 - left, (64 - z) * 16],
      16,
      { x0: left / 16, x1: (left + width) / 16, z0: 32, z1: 64 },
      [],
      [],
      width,
      512,
      'ground'
    );
    return c;
  }
  const wide = strip(0, 1024),
    right = strip(512, 512);
  const a = wide.getContext('2d').getImageData(512, 0, 32, 512).data;
  const b = right.getContext('2d').getImageData(0, 0, 32, 512).data;
  const error = a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
  console.log('Mean tile edge error', error);
  assert.ok(error < 1);
  if (process.env.TERRAIN_SAMPLE) fs.writeFileSync(process.env.TERRAIN_SAMPLE, sample);
  // Exercise the actual dynamic Lab roof pass, including a rotated footprint.
  const terrainLib = require('./terrain.js');
  const lots = [
    { x: 18, z: 46, w: 18, d: 12, a: 0.13 },
    { x: 54, z: 46, w: 12, d: 17, a: -0.12 },
    { x: 18, z: 14, w: 18, d: 12, a: -0.14 },
    { x: 47, z: 15, w: 11, d: 8, a: 0.12, kind: 'shed' }
  ];
  const villageFeatures = lots.flatMap(lot => terrainLib.building(lot));
  for (const [x, z, hw, a, h] of [
    [13, 35, 8, 0.13, 1.25],
    [28, 37, 4, 0.13, 1.25],
    [45, 25, 9, 0.1, 1],
    [9, 24, 5, -0.14, 1],
    [26, 22, 6, -0.14, 1.2]
  ])
    villageFeatures.push({ type: 'cwall', kind: 'stone', hw, hd: 0.4, x, z, a, h });
  for (const [x, z, r] of [
    [6, 49, 4],
    [10, 57, 4],
    [16, 58, 3],
    [32, 48, 4],
    [36, 42, 3],
    [42, 39, 3],
    [58, 8, 4],
    [56, 13, 3],
    [5, 12, 3],
    [34, 8, 4],
    [38, 11, 3],
    [37, 17, 2]
  ])
    villageFeatures.push({ type: 'hedge', x, z, r, h: r === 3 ? 2 : 6 });
  villageFeatures.push({ type: 'wall', h: 0.6, x: 24, z: 6, r: 2 }, { type: 'crater', x: 38, z: 55, r: 3 });
  const terrain = terrainLib.create({ features: villageFeatures, size: 64 });
  const lab = fs.readFileSync(require.resolve('./lab.js'), 'utf8');
  const xy = (x, z) => [x * 16, (64 - z) * 16];
  const env = vm.createContext({ ctx, xy, scale: 16, BraidTerrainArt: art });
  const drawTops = require('./roof-view.js');
  const roofAlpha = new WeakMap();
  function scene(occupied, renderer = art) {
    renderer.paintRegion(
      ctx,
      xy,
      16,
      { x0: 0, x1: 64, z0: 0, z1: 64 },
      villageFeatures,
      [
        {
          pts: [
            [0, 28],
            [23, 30],
            [39, 32],
            [64, 33]
          ],
          w: 5
        }
      ],
      1024,
      1024
    );
    drawTops(ctx, xy, 16, env.BraidTerrainArt, roofAlpha, { terrain }, occupied ? [{ body: lots[0] }] : []);
    assert.equal(ctx.globalAlpha, 1);
    return pixels.toBuffer('image/png');
  }
  const previous = scene(false);
  requested['normandy-village.webp']();
  const village = scene(false);
  assert.ok(!village.equals(previous));
  assert.deepEqual(scene(false), village);
  if (process.env.VILLAGE_SAMPLE) fs.writeFileSync(process.env.VILLAGE_SAMPLE, village);
  // Render the Lab's lighting over the same static village for every sample.
  const lightStart = lab.indexOf('const { cloudTile, makeDaylight } = BraidDaylight(');
  const lightEnd = lab.indexOf('var FOG_LAYERS =', lightStart);
  assert.ok(lightStart >= 0 && lightEnd > lightStart, 'Missing Lab daylight adapter');
  const lighting = lab.slice(lightStart, lightEnd);
  const base = await loadImage(village);
  function lit(search) {
    const state = vm.createContext({
      ctx,
      xy,
      scale: 16,
      MAP: 64,
      BraidDaylight: require('./daylight.js'),
      location: { search },
      document: { createElement: () => createCanvas(1, 1) }
    });
    vm.runInContext(lighting, state);
    return state;
  }
  function render(env, time) {
    ctx.drawImage(base, 0, 0);
    env.drawDaylight(time);
    return pixels.toBuffer('image/png');
  }
  const day = lit('?terrainArt=normandy');
  const off = render(lit(''), 0);
  assert.deepEqual(render(lit('?terrainArt=normandy&daylight=0'), 0), off);
  const start = render(day, 0),
    pattern = day.sunlight;
  assert.ok(!start.equals(off));
  assert.deepEqual(render(day, 0), start);
  const later = render(day, 18);
  assert.ok(!later.equals(start));
  assert.equal(day.sunlight, pattern);
  assert.equal(ctx.globalAlpha, 1);
  // A 90 degree camera rotation must carry the same light with the map.
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 1024, 1024);
  day.drawDaylight(6);
  const normal = ctx.getImageData(0, 0, 1024, 1024).data;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.save();
  ctx.translate(1024, 0);
  ctx.rotate(Math.PI / 2);
  day.drawDaylight(6);
  ctx.restore();
  const rotated = ctx.getImageData(0, 0, 1024, 1024).data;
  let maxError = 0;
  for (let y = 12; y < 1024; y += 25)
    for (let x = 12; x < 1024; x += 25)
      maxError = Math.max(
        maxError,
        Math.abs(normal[(y * 1024 + x) * 4] - rotated[(x * 1024 + 1023 - y) * 4])
      );
  console.log('Maximum rotation error', maxError);
  assert.ok(maxError <= 2);
  if (process.env.DAYLIGHT_SAMPLE) {
    fs.writeFileSync(process.env.DAYLIGHT_SAMPLE + '-0.png', start);
    fs.writeFileSync(process.env.DAYLIGHT_SAMPLE + '-18.png', later);
  }
  if (process.env.DAYLIGHT_FRAMES) {
    for (let i = 0; i < 432; i++) {
      ctx.drawImage(base, 0, 0);
      day.drawDaylight(i / 24);
      fs.writeFileSync(process.env.DAYLIGHT_FRAMES + '/' + i + '.jpg', pixels.toBuffer('image/jpeg', 94));
    }
  }
  const home = terrain.buildingAt(18, 46);
  assert.ok(!scene(true).equals(village));
  assert.equal(roofAlpha.get(home).value, 0.925);
  assert.equal(roofAlpha.get(terrain.buildingAt(54, 46)).value, 1);
  scene(false);
  assert.ok(roofAlpha.get(home).value > 0.925);
  // A camera straddling the wheat edge. Use the real sprite stride cycle.
  const spriteEnv = vm.createContext({ document: { createElement: () => createCanvas(1, 1) } });
  vm.runInContext(fs.readFileSync(require.resolve('./sprites.js'), 'utf8'), spriteEnv);
  const fieldFeatures = [
    { type: 'hedge', x: 87, z: 58, r: 3.4, h: 5 },
    { type: 'hedge', x: 90, z: 55, r: 2.2, h: 2 }
  ];
  const fieldRoads = [
    {
      pts: [
        [84, 26],
        [91, 66]
      ],
      w: 2.6
    }
  ];
  const field = { features: fieldFeatures, roads: fieldRoads };
  const fieldView = { x0: 60, z1: 62, w: 1024, h: 1024, ppm: 32 };
  const point = (x, z) => [(x - 60) * 32, (62 - z) * 32];
  const fieldBase = createCanvas(1024, 1024);
  function paintField() {
    art.paintRegion(
      fieldBase.getContext('2d'),
      point,
      32,
      { x0: 60, x1: 92, z0: 30, z1: 62 },
      fieldFeatures,
      fieldRoads,
      1024,
      1024
    );
    return fieldBase.toBuffer('image/png');
  }
  const without = paintField();
  requested['normandy-wheat.webp']();
  const planted = paintField();
  assert.ok(!planted.equals(without));
  assert.deepEqual(paintField(), planted);
  const verge = fieldBase.getContext('2d').getImageData(22 * 32, 0, 4 * 32, 1024).data;
  let petals = 0;
  for (let i = 0; i < verge.length; i += 4)
    if (verge[i] > 180 && verge[i + 1] < 90 && verge[i + 2] < 70) petals++;
  assert.ok(petals > 10, 'Poppies missing from the grass verge');
  console.log('Red petal pixels on verge', petals);
  const light = lit('?terrainArt=normandy');
  Object.assign(light, { MAP: 130, scale: 32, xy: point });
  function fieldFrame(t, visibility, figures) {
    ctx.drawImage(fieldBase, 0, 0);
    const people = [0, 1, 2].map(i => {
      const travel = t * 1.7;
      const pose = {
        x: 66 + travel * 0.91 - i * 2.2,
        z: 41 + travel * 0.415 + i * 3.2,
        heading: Math.atan2(0.91, 0.415),
        side: 0,
        role: 0,
        moving: true,
        travel: travel + i * 0.72,
        stance: 'stand'
      };
      return { pose, made: visibility };
    });
    art.drawCrops(ctx, point, fieldView, field, visibility < 0 ? [] : people, t);
    if (figures)
      for (const { pose } of people) {
        const [x, y] = point(pose.x, pose.z);
        spriteEnv.BraidSprites.draw(ctx, pose, x, y, 32, false, t);
      }
    if (figures) light.drawDaylight(t);
  }
  function cropPixels(t, visibility) {
    fieldFrame(t, visibility, false);
    return pixels.toBuffer('image/png');
  }
  const empty = cropPixels(3, -1);
  const stillAir = setup('?terrainArt=normandy&fieldDust=0');
  requested['terrain-normandy.webp']();
  requested['normandy-wheat.webp']();
  function dustDifference(t, ppm) {
    const camera = { ...fieldView, ppm };
    const render = a => {
      ctx.drawImage(fieldBase, 0, 0);
      a.drawCrops(ctx, point, camera, field, [], t);
      assert.equal(ctx.globalAlpha, 1);
      return ctx.getImageData(0, 0, 1024, 1024).data;
    };
    const off = render(stillAir),
      on = render(art);
    return Buffer.from(on.map((v, i) => Math.abs(v - off[i])));
  }
  const dust = dustDifference(3, 32);
  assert.ok(dust.some(Boolean));
  assert.ok(dust.equals(dustDifference(3, 32)));
  assert.ok(!dust.equals(dustDifference(4, 32)));
  assert.ok(!dustDifference(3, 12).some(Boolean));
  console.log('Field dust toggle, pause, drift and zoom cutoff passed');
  assert.deepEqual(cropPixels(3, 0), empty);
  assert.deepEqual(cropPixels(3, 0.5), empty);
  assert.ok(!cropPixels(3, 1).equals(empty));
  assert.deepEqual(cropPixels(3, -1), empty);
  assert.ok(!cropPixels(4, -1).equals(empty));
  fieldFrame(4, 1, true);
  if (process.env.FIELD_SAMPLE) fs.writeFileSync(process.env.FIELD_SAMPLE, pixels.toBuffer('image/png'));
  if (process.env.FIELD_FRAMES)
    for (let i = 0; i < 288; i++) {
      fieldFrame(i / 24, 1, true);
      fs.writeFileSync(process.env.FIELD_FRAMES + '/' + i + '.jpg', pixels.toBuffer('image/jpeg', 94));
    }
  console.log('Field texture, wind, recovery and hidden-pose isolation passed');
  const noDebris = setup('?terrainArt=normandy&debris=0');
  for (const file of Object.keys(requested)) requested[file]();
  function ruin(renderer) {
    const site = [
      { type: 'wall', h: 0.6, x: 8, z: 8, r: 2.25 },
      { type: 'hedge', h: 2, x: 1, z: 14, r: 3 },
      { type: 'crater', x: 15, z: 3, r: 2 }
    ];
    renderer.paintRegion(
      ctx,
      (x, z) => [x * 64, (16 - z) * 64],
      64,
      { x0: 0, x1: 16, z0: 0, z1: 16 },
      site,
      [],
      1024,
      1024
    );
    return pixels.toBuffer('image/png');
  }
  const scatter = ruin(art);
  assert.ok(!scatter.equals(ruin(noDebris)));
  assert.deepEqual(ruin(art), scatter);
  if (process.env.DEBRIS_SAMPLE) fs.writeFileSync(process.env.DEBRIS_SAMPLE, scatter);
  const seasons = new Set();
  const preview = createCanvas(2048, 2304);
  const sheet = preview.getContext('2d');
  let index = 0;
  for (const [season, light, weather, water] of [
    ['spring', 'dawn', 'mist', 'river'],
    ['summer', 'noon', 'clear', 'ocean'],
    ['autumn', 'sunset', 'clear', 'inland'],
    ['winter', 'dusk', 'snow', 'river'],
    ['autumn', 'night', 'rain', 'inland'],
    ['summer', 'dusk', 'storm', 'ocean']
  ]) {
    for (const key of Object.keys(requested)) delete requested[key];
    const search =
      '?terrainArt=normandy&season=' + season + '&light=' + light + '&weather=' + weather + '&water=' + water;
    const renderer = setup(search);
    const climate = current;
    for (const file of Object.keys(requested)) requested[file]();
    env.BraidTerrainArt = renderer;
    scene(false, renderer);
    const background = createCanvas(1024, 1024);
    background.getContext('2d').drawImage(pixels, 0, 0);
    seasons.add(background.toDataURL('image/jpeg', 0.4));
    if (process.env.SCENERY_DIR)
      fs.writeFileSync(process.env.SCENERY_DIR + '/' + index + '.jpg', background.toBuffer('image/jpeg', 94));
    const edge = water === 'inland' ? 0 : 264;
    function frame(time) {
      ctx.clearRect(0, 0, 1024, 1024);
      ctx.drawImage(background, 0, edge);
      const north = (x, z) => [x * 16, (64 - z) * 16 + edge];
      const before = ctx.getImageData(0, edge, 1024, 4).data;
      climate.shore(ctx, north, { x0: 0, z1: 64 + edge / 16, ppm: 16, w: 1024 }, 64, time);
      const after = ctx.getImageData(0, edge, 1024, 4).data;
      assert.ok(before.every((v, i) => v === after[i]));
      climate.atmosphere(ctx, 1024, 768, time, 1);
      assert.equal(ctx.globalAlpha, 1);
      return pixels.toBuffer('image/png');
    }
    const a = frame(5);
    assert.ok(frame(5).equals(a), 'same clock gives identical scenery');
    sheet.drawImage(pixels, 0, 0, 1024, 768, (index % 2) * 1024, Math.floor(index / 2) * 768, 1024, 768);
    if (water !== 'inland' || weather === 'rain') assert.ok(!frame(7).equals(a));
    index++;
  }
  assert.ok(seasons.size >= 4);
  if (process.env.SCENERY_SAMPLE) fs.writeFileSync(process.env.SCENERY_SAMPLE, preview.toBuffer('image/png'));
  console.log('Seasonal village, water boundary, weather motion and paused repeats passed');
  console.log('Debris toggle and repeat passed');
  console.log('Village textures, roof fade, neighbouring roof and restoration passed');
  console.log('Fallback, tile refresh and deterministic terrain rendering passed');
}
test().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
