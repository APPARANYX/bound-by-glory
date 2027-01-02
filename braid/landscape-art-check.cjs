// Offline Lab scenery checks. Like terrain-atlas-check.cjs, uses @napi-rs/canvas.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const landscape = require('./landscapes.js');
const Terrain = require('./terrain.js');
const read = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
async function run() {
  const damage = process.env.DAMAGE_SAMPLE;
  const images = {};
  for (const asset of [
    ...(damage ? ['normandy-damage'] : []),
    'normandy-woodland',
    'normandy-gardens',
    'normandy-cars',
    'normandy-signs',
    'normandy-spans',
    'normandy-tide',
    'normandy-freight',
    'normandy-details',
    'normandy-setts',
    'terrain-normandy',
    'normandy-grass',
    'normandy-earth',
    'normandy-village',
    'normandy-wheat',
    'normandy-seasons',
    'normandy-crossings',
    'normandy-town',
    'normandy-port',
    'normandy-blocks',
    'normandy-regions',
    'normandy-life'
  ]) {
    images[asset] = await loadImage(require.resolve('./sprites/terrain/' + asset + '.webp'));
  }
  const signs = process.env.SIGN_SAMPLE;
  const woods = process.env.WOODLAND_SAMPLE;
  const city = process.env.CITY_SAMPLE;
  const chimney = process.env.CHIMNEY_SAMPLE;
  const beach = process.env.BEACH_SAMPLE;
  const garden = process.env.GARDEN_SAMPLE;
  const route = process.env.ROUTE_SAMPLE;
  const pairs = process.env.ROUTE_COMPARE;
  const compare = process.env.TEXTURE_SAMPLE;
  const roofs = process.env.ROOF_SAMPLE;
  const life = process.env.LIFE_SAMPLE;
  const urban = process.env.URBAN_SAMPLE;
  const regions = process.env.REGION_SAMPLE;
  const season = process.env.CHECK_SEASON;
  if (season) assert.ok(['winter', 'spring', 'summer', 'autumn'].includes(season));
  const w = signs ? 820 : season ? 480 : damage || city || woods ? 640 : 1120,
    h = signs ? 340 : season ? 336 : damage || city || woods ? 448 : 768;
  const cols = damage ? 3 : 2;
  const sheet = createCanvas(w * cols, h * (season ? 2 : city ? 6 : 3));
  const drawTops = require('./roof-view.js');
  let i = 0;
  const port = process.env.PORT_SAMPLE,
    blocks = process.env.BLOCK_SAMPLE;
  let originalCity;
  const woodViews = [
    [232, 258, 26, 'light=noon&season=summer'],
    [232, 258, 26, 'light=dawn&season=autumn'],
    [232, 258, 26, 'light=noon&season=winter&detail=mobile']
  ].flatMap(([x, z, s, q]) => [0, 1].map(on => ['ardennes', x, z, s, q + '&undergrowth=' + on]));
  const cityViews = [
    [374, 359, 7.9, 'light=noon'],
    [148, 341, 48, 'light=noon'],
    [114, 399, 38, 'light=dawn&season=winter&detail=mobile'],
    [139.7, 329.3, 68, 'light=noon&weather=rain'],
    [394.49, 320.55, 48, 'light=noon'],
    [380.55, 383.21, 46, 'light=noon']
  ].flatMap(([x, z, s, q]) => [0, 1].map(on => ['metropolitan', x, z, s, q + '&cityArt=' + on]));
  const damageViews = [21, 10, 5].flatMap(s =>
    Array.from({ length: 3 }, () => ['metropolitan', 138, 274, s, 'light=noon&destruction=1'])
  );
  const signViews = [
    ['station', 308, 259, 49, 'light=noon'],
    ['station', 282, 240, 23, 'light=noon&season=winter'],
    ['port', 264, 100, 38, 'light=dawn']
  ];
  const samples = chimney
    ? [
        ['station', 70, 233, 34, 'light=dawn'],
        ['station', 70, 233, 34, 'light=sunset'],
        ['metropolitan', 312, 69, 32, 'light=noon&film=grain']
      ].flatMap(([k, x, z, s, q]) => [
        [k, x, z, s, q + '&propShadows=0'],
        [k, x, z, s, q]
      ])
    : beach
      ? [
          ['landing', 258, 55, 63, 'light=dawn'],
          ['landing', 242, 61, 46, 'light=sunset'],
          ['port', 222, 35, 34, 'light=noon']
        ].flatMap(([k, x, z, s, q]) => [
          [k, x, z, s, q + '&propShadows=0'],
          [k, x, z, s, q]
        ])
      : garden
        ? [
            ['metropolitan', 372, 372, 78, 'light=noon&film=grain'],
            ['metropolitan', 173, 332, 75, 'light=sunset&film=grain'],
            ['port', 266, 133, 68, 'season=spring&film=grain'],
            ['metropolitan', 117, 290, 70, 'light=dusk&weather=rain'],
            ['metropolitan', 195, 323, 70, 'light=noon&film=grain'],
            ['port', 230, 104, 59, 'season=winter&weather=snow&detail=mobile']
          ]
        : pairs
          ? [
              ['landing', 250, 46, 32, 'light=noon'],
              ['crossing', 250, 250, 29, 'light=noon'],
              ['station', 192, 231, 29, 'light=noon&film=grain']
            ].flatMap(([kind, x, z, s, settings]) => [
              [kind, x, z, s, settings + '&infrastructure=0'],
              [kind, x, z, s, settings]
            ])
          : route
            ? [
                ['crossing', 120, 256.57, 27, 'light=noon'],
                ['crossing', 380, 243.43, 27, 'season=autumn&light=sunset'],
                ['station', 192, 275, 31, 'light=noon'],
                ['station', 192, 248, 27, 'light=dusk&weather=rain'],
                ['station', 189, 302, 24, 'season=winter&weather=snow&detail=mobile'],
                ['port', 221, 48, 28, 'light=dawn']
              ]
            : compare
              ? [
                  ['port', 238, 48, 62, 'light=dusk'],
                  ['station', 70, 239.9, 70, 'light=noon'],
                  ['port', 242, 112, 61, 'light=noon']
                ].flatMap(([kind, x, z, s, settings]) => [
                  [kind, x, z, s, settings + '&textures=0'],
                  [kind, x, z, s, settings]
                ])
              : roofs
                ? [
                    ['station', 70, 233, 32, 'light=noon'],
                    ['port', 238, 48, 49, 'light=dusk'],
                    ['port', 242, 112, 26, 'light=noon'],
                    ['metropolitan', 312, 69, 30, 'light=noon'],
                    ['port', 294, 101, 36, 'light=noon'],
                    ['metropolitan', 374, 359, 31, 'light=noon']
                  ]
                : life
                  ? [
                      ['metropolitan', 312, 69, 55, 'light=noon'],
                      ['metropolitan', 295.4, 90, 54, 'light=dawn&film=grain'],
                      ['metropolitan', 160, 327, 49, 'season=spring'],
                      ['station', 280, 257, 52, 'light=dusk&weather=rain'],
                      ['metropolitan', 429, 210, 46, 'season=autumn&film=grain'],
                      ['metropolitan', 168, 285, 48, 'light=sunset&detail=mobile&film=grain']
                    ]
                  : urban
                    ? [
                        ['urban-village', 250, 250, 2.1, 'light=noon&film=grain'],
                        ['urban-town', 250, 250, 1.85, 'season=autumn&film=grain'],
                        ['metropolitan', 250, 250, 1.66, 'film=grain'],
                        ['metropolitan', 247, 233, 6, 'light=dusk&weather=rain'],
                        ['metropolitan', 295, 93, 15, 'light=sunset&film=grain'],
                        ['metropolitan', 133, 258, 24, 'light=noon&film=grain&detail=mobile']
                      ]
                    : regions
                      ? [
                          [
                            'ardennes',
                            138,
                            244,
                            18,
                            'season=' + (season || 'winter') + '&light=dawn&weather=snow'
                          ],
                          ['polders', 266, 258, 14, 'season=' + (season || 'spring') + '&light=sunset'],
                          ['tuscany', 266, 245, 11, 'season=' + (season || 'summer') + '&light=sunset'],
                          [
                            'desert',
                            270,
                            237,
                            13,
                            'season=' +
                              (season || 'summer') +
                              '&film=' +
                              (season === 'winter' ? 'grain' : 'period')
                          ],
                          ...(season
                            ? []
                            : [
                                ['tuscany', 280, 245, 48, 'light=noon&film=grain'],
                                ['station', 250, 247, 15, 'weather=storm&light=dusk']
                              ])
                        ]
                      : season
                        ? [
                            ['station', 308, 247, 6, 'season=' + season + '&weather=rain'],
                            ['port', 272, 141, 7, 'season=' + season + '&light=dawn'],
                            ['crossing', 255, 260, 8, 'season=' + season],
                            ['landing', 120, 66, 9, 'season=' + season]
                          ]
                        : blocks
                          ? [
                              ['station', 308, 250, 12, 'light=dusk&film=period'],
                              ['station', 56, 245, 13, 'season=autumn&light=dawn&film=grain'],
                              ['station', 292, 260, 26, 'light=night&weather=rain'],
                              ['port', 265, 98, 28, 'season=winter&light=dusk&weather=snow'],
                              ['crossing', 250, 208, 23, 'season=spring&weather=rain&detail=mobile'],
                              ['landing', 133, 77, 22, 'season=summer&light=sunset&film=period']
                            ]
                          : port
                            ? [
                                ['port', 228, 39, 18, 'light=noon'],
                                ['port', 234, 48, 17, 'light=night'],
                                ['port', 244, 108, 19, 'light=sunset'],
                                ['port', 274, 96, 21, 'light=dusk&weather=rain'],
                                ['port', 286, 144, 17, 'light=dawn'],
                                ['port', 239, 77, 52, 'season=winter&weather=snow']
                              ]
                            : woods
                              ? woodViews
                              : city
                                ? cityViews
                                : [
                                    ['crossing', 250, 250, 20, 'season=autumn&light=dawn'],
                                    ['landing', 250, 55, 18, 'light=noon'],
                                    ['station', 220, 251, 11, 'weather=rain'],
                                    ['station', 247, 249, 26, 'light=sunset'],
                                    ['crossing', 268, 270, 31, 'season=autumn&light=sunset'],
                                    ['station', 198, 276, 29, 'light=noon']
                                  ];
  for (const [kind, x, z, scale, settings] of damage ? damageViews : signs ? signViews : samples) {
    const canvas = createCanvas(w, h),
      ctx = canvas.getContext('2d');
    const xy = (a, b) => [w / 2 + (a - x) * scale, h / 2 + (z - b) * scale];
    const pending = [];
    let deliverCars, deliverSigns;
    const env = vm.createContext({
      ctx,
      xy,
      scale,
      URLSearchParams,
      location: { search: '?terrainArt=normandy&' + settings },
      document: { createElement: () => createCanvas(1, 1) },
      Image: function () {
        const image = createCanvas(1, 1);
        Object.defineProperty(image, 'src', {
          set(path) {
            const src = images[path.split('/').pop().split('.')[0]];
            assert.ok(src, path);
            const deliver = () => {
              image.width = image.naturalWidth = src.width;
              image.height = image.naturalHeight = src.height;
              image.getContext('2d').drawImage(src, 0, 0);
              image.onload();
            };
            if (city && path.includes('normandy-cars.')) deliverCars = deliver;
            else if (signs && path.includes('normandy-signs.')) deliverSigns = deliver;
            else pending.push(deliver);
          }
        });
        return image;
      }
    });
    vm.runInContext(read('climate'), env);
    vm.runInContext(read('terrain-art'), env);
    vm.runInContext(read('street-life'), env);
    vm.runInContext(read('woodland'), env);
    const roofAlpha = new WeakMap();
    const art = env.BraidTerrainArt,
      climate = env.BraidClimate;
    const floor = woods && i % 2 === 1 ? env.BraidWoodland(climate) : null;
    const dressing = env.BraidStreetLife(climate);
    const map = landscape(kind),
      terrain = Terrain.create({ ...map, destruction: !!damage });
    if (damage) {
      const h = map.features.find(f => f.type === 'building' && Math.hypot(f.x - x, f.z - z) < 1);
      const hits = [
        [140.64, 268.57],
        [140.64, 268.57],
        [134, 276],
        [134, 276],
        [138, 274]
      ];
      for (const [ax, az] of hits.slice(0, [0, 2, 5][i % 3])) terrain.impact(ax, az, 2.5);
      assert.equal(!!h.collapsed, i % 3 === 2);
    }
    const view = { x0: x - w / scale / 2, z1: z + h / scale / 2, w, h, ppm: scale };
    const bounds = { ...view, x1: x + w / scale / 2, z0: z - h / scale / 2 };
    // Limit the roof fixture to nearby buildings, including their overhang.
    if (!urban && !life)
      terrain.features = map.features.filter(
        f => Math.abs(f.x - x) < w / scale / 2 + 30 && Math.abs(f.z - z) < h / scale / 2 + 30
      );
    const trail = require('./field-traces.js')(climate.options, false);
    const walker = { id: 'sample', alive: true };
    const scene = { terrain };
    // A fixed walking path for footprints. No actor rendered.
    if (port && i === 5) {
      for (let tick = 0; tick <= 60; tick++) {
        walker.x = 234 + tick * 0.14;
        walker.z = 70 + tick * 0.22;
        scene.time = tick / 10;
        trail.sample(scene, walker);
      }
    }
    let baked;
    function paint(time) {
      ctx.clearRect(0, 0, w, h);
      const layer = name =>
        art.paintRegion(ctx, xy, scale, bounds, map.features, map.roads, w, h, name, map.scenery);
      if (baked) ctx.drawImage(baked, 0, 0);
      else layer('ground');
      if (!baked && climate.townReady()) {
        baked = createCanvas(w, h);
        baked.getContext('2d').drawImage(canvas, 0, 0);
      }
      climate.course(ctx, xy, view, map, time);
      climate.district(ctx, xy, view, map, time);
      dressing.paint(ctx, xy, view, terrain, time);
      if (floor) floor.paint(ctx, xy, view, terrain, time, trail);
      if (port) trail.paint(ctx, xy, view, time + 6);
      layer('over');
      if (damage) art.wreckage(ctx, xy, view, terrain.damage, time, false);
      art.breeze(ctx, xy, view, terrain, time);
      if (regions && i === 4) terrain.buildingAt = terrain.buildingAtPoint;
      drawTops(
        ctx,
        xy,
        scale,
        art,
        roofAlpha,
        { terrain },
        regions && i === 4 ? [{ body: { x, z } }] : [],
        time,
        view
      );
      if (damage) art.wreckage(ctx, xy, view, terrain.damage, time, true);
      climate.air(ctx, xy, view, map, time);
      climate.atmosphere(ctx, w, h, time, 1);
      climate.panes(ctx, xy, view, terrain, time);
      if (kind === 'port') climate.harborLights(ctx, xy, view, terrain, time);
      climate.finish(ctx, w, h, time, 1);
      assert.equal(ctx.globalAlpha, 1);
      return Buffer.from(canvas.data());
    }
    const fallback = paint(3);
    if (city) assert.equal(climate.carsReady(), false);
    pending.forEach(fn => fn());
    if (season) assert.equal(climate.harvest, season === 'summer' || season === 'autumn');
    assert.ok(climate.townReady());
    assert.equal(Boolean(climate.portReady()), kind === 'port' || !!map.scenery.urban);
    assert.equal(Boolean(climate.blocksReady()), kind === 'station' || !!map.scenery.urban);
    if (life) assert.ok(dressing.ready());
    if (city) {
      const enabled = i % 2 === 1;
      assert.equal(Boolean(deliverCars), enabled);
      if (enabled) {
        // Keep the car sheet unavailable until after a real fallback render.
        const revision = climate.materialRevision();
        const withoutCars = paint(3);
        assert.equal(climate.carsReady(), false);
        deliverCars();
        assert.ok(climate.materialRevision() > revision);
        if (i === 3 || i === 5) assert.ok(!paint(3).equals(withoutCars), 'late car sheet replaces fallback');
      }
      assert.equal(climate.carsReady(), enabled);
      const variants = new Set();
      for (let k = 1; k <= 4; k++) {
        const car = createCanvas(100, 225);
        const ctx = car.getContext('2d');
        assert.equal(climate.car(ctx, k, 0, 0, 100, 225), enabled);
        if (enabled) {
          assert.ok(ctx.getImageData(50, 110, 1, 1).data[3] > 245, 'opaque body');
          assert.ok(ctx.getImageData(0, 0, 1, 1).data[3] < 10, 'transparent bumper corner');
          variants.add(car.toBuffer('image/png').toString('base64'));
        }
      }
      if (enabled) assert.equal(variants.size, 4);
      const sample = createCanvas(224, 224),
        g = sample.getContext('2d');
      const building = map.features.find(f => f.type === 'building' && f.district && f.ruin);
      g.translate(112, 112);
      const calls = [];
      const draw = g.drawImage.bind(g);
      g.drawImage = (image, ...args) => {
        calls.push(image);
        return draw(image, ...args);
      };
      for (const ppm of [7.9, 4]) {
        g.globalAlpha = ppm === 4 ? 0.5 : 1;
        const alpha = g.globalAlpha;
        assert.ok(art.roof(g, building, (building.hw + 0.45) * ppm, (building.hd + 0.45) * ppm));
        assert.equal(g.globalAlpha, alpha, 'roof fade retained');
      }
      assert.equal(calls.length, enabled ? 2 : 0);
      if (enabled) {
        assert.equal(calls[0], calls[1], 'same thumbnail at both zooms');
        assert.ok(Math.max(calls[0].width, calls[0].height) <= (climate.mobile ? 80 : 136));
      }
    }
    if (compare) assert.equal(climate.materialRevision() > 0, i % 2 === 1);
    if (port && i === 0) {
      // Isolate each pier. The old crop stamped the same bollard every half-width.
      for (const pier of map.watercourse.piers) {
        const deck = createCanvas(132, 1140),
          dc = deck.getContext('2d');
        const origin = (a, b) => [66 + (a - pier.x) * 20, 10 + (pier.end - b) * 20];
        climate.district(
          dc,
          origin,
          { x0: pier.x - 3.3, z1: pier.end + 0.5, w: 132, h: 1140, ppm: 20 },
          map,
          3
        );
        const patch = y => dc.getImageData(28, y, 65, 36).data;
        const a = patch(128),
          b = patch(184);
        const variation = a.reduce((sum, v, j) => sum + Math.abs(v - b[j]), 0) / a.length;
        assert.ok(variation > 2, 'repeated pier hardware ' + variation);
        const alpha = (x, y) => dc.getImageData(x, y, 1, 1).data[3];
        for (const y of [11, 570, 1128]) {
          assert.equal(alpha(66, y), 255);
          assert.equal(alpha(4, y), 0);
          assert.equal(alpha(128, y), 0);
        }
        assert.equal(alpha(66, 5), 0);
        assert.equal(alpha(66, 1135), 0);
      }
    }
    if (signs) {
      const revision = climate.materialRevision();
      const before = paint(3);
      sheet.getContext('2d').putImageData(ctx.getImageData(0, 0, w, h), 0, i * h);
      deliverSigns();
      assert.equal(climate.materialRevision(), revision + 1);
      if (i === 0) {
        // Exercise actual map labels. A missing frame would call fillText.
        const shops = new Map();
        for (const kind of ['port', 'station', 'metropolitan'])
          for (const seed of [1, 7, 17, 42])
            for (const f of landscape(kind, seed).features) if (f.shop) shops.set(f.shop, f);
        const cells = new Set();
        const probe = createCanvas(300, 180).getContext('2d');
        probe.fillText = name => assert.fail('Unpainted shop ' + name);
        const draw = probe.drawImage.bind(probe);
        probe.drawImage = (image, x, y, ...rest) => {
          if (image.width === 1024 && image.height === 792) cells.add([x, y].join(','));
          return draw(image, x, y, ...rest);
        };
        for (const f of shops.values()) climate.frontage(probe, f, 128, 72);
        assert.equal(shops.size, 17);
        assert.equal(cells.size, shops.size);
        console.log(cells.size, 'distinct painted shop names');
      }
      const after = paint(3);
      assert.ok(!before.equals(after), 'painted signs replace fallback');
      assert.ok(after.equals(paint(3)), 'paused signage');
      sheet.getContext('2d').putImageData(ctx.getImageData(0, 0, w, h), w, i * h);
      console.log(kind, scale, 'sign replacement and paused rendering passed');
      i++;
      continue;
    }
    const clock = damage && i % 3 === 2 ? 14 : regions && i === 5 ? 3.1 : 3;
    // Settle first: a scar draws live for a frame or two, then from its baked cell (terrain-art.js bakeScars).
    if (damage) for (let k = 0; k < 8 && terrain.damage.scars.length; k++) paint(clock);
    const frame = paint(clock);
    assert.ok(!frame.equals(fallback));
    assert.ok(frame.equals(paint(clock)), 'paused');
    sheet.getContext('2d').drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h);
    if (damage) {
      if (i % 3 !== 0) assert.ok(!frame.equals(originalCity));
      originalCity = frame;
      console.log('Damage', scale, i % 3, 'paused render passed');
    } else if (woods) {
      if (!floor) originalCity = frame;
      else {
        assert.ok(floor.ready());
        assert.ok(!frame.equals(originalCity), 'woodland changes the rendered frame');
      }
      console.log(kind, settings, 'woodland preview passed');
    } else if (city) {
      // A parked car may be the only object visible. Check the actual change at the same clock.
      if (i % 2 === 0) originalCity = frame;
      else assert.ok(!originalCity.equals(frame), 'city art replaces the original frame');
      console.log(kind, settings, 'city fallback and paused rendering passed');
    } else {
      assert.ok(!frame.equals(paint(5)), 'motion');
      console.log(kind, settings, 'fallback, pause and motion passed');
    }
    i++;
    await new Promise(resolve => setImmediate(resolve));
  }
  if (
    damage ||
    signs ||
    woods ||
    city ||
    chimney ||
    beach ||
    garden ||
    route ||
    pairs ||
    compare ||
    roofs ||
    life ||
    urban ||
    regions ||
    blocks ||
    port ||
    process.env.LANDSCAPE_SAMPLE
  )
    fs.writeFileSync(
      damage ||
        signs ||
        woods ||
        city ||
        chimney ||
        beach ||
        garden ||
        route ||
        pairs ||
        compare ||
        roofs ||
        life ||
        urban ||
        regions ||
        blocks ||
        port ||
        process.env.LANDSCAPE_SAMPLE,
      sheet.toBuffer('image/png')
    );
}
run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
