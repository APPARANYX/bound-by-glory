const fs = require('node:fs');
const path = require('node:path');
const local = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
function bundle(opts, { sheets, atlases } = {}, sizes, { native = false } = {}) {
  const order = [
    'braid',
    'run-gesture',
    'tactics/core/tactics',
    'tactics/fire/tactics',
    'tactics/soldier/tactics',
    'tactics/squad/route-cover',
    'tactics/squad/mutual-support',
    'tactics/squad/tactics',
    'tactics/force/terrain-intel',
    'tactics/force/terrain-ledger',
    'tactics/force/tactics',
    'tactics/post/tactics',
    'tactics',
    'climate',
    'field-traces',
    'woodland',
    'street-life',
    'terrain-art',
    'terrain',
    'countryside',
    'weapons',
    'watercourse',
    'landscapes',
    'armor',
    'nests',
    'trucks',
    'air-support',
    'air-general',
    'air-art',
    'mortar-fx',
    'world',
    'presentation',
    'fog',
    'player-view',
    'squad-symbols',
    'ground-marks',
    'grenade-art',
    'atlas'
  ];
  /* A factory: the game starts each battle with its options (JSON) over the exported ones. The modules run
     inside it, once a battle, because climate.js reads its scenery (season, light, weather, water) from the
     page's query when it loads, as in the Lab: the battle's own query is built from its options. The UMD
     modules get a private global instead of writing into the host page. */
  return (
    '(function(json){\n' +
    'const options=Object.assign(' +
    JSON.stringify(opts) +
    ',JSON.parse(json||"{}"));\n' +
    'const globalThis={},module=undefined;\n' +
    // No fetch for the modules, as natively: atlas.js fetches each role's atlas.json in a page, and in the
    // browser build its 404 would land after the game's adopt() and take the men's sheets away.
    'const fetch=undefined;\n' +
    // The Lab's painters (terrain-art.js) paint the ground in the game: natively on canvas.js (braid_ext's
    // Canvas 2D), in the browser on its own canvas. Its Normandy art is on, as in the Lab and the export.
    'const location={search:"?"+Object.entries(Object.assign({terrainArt:"normandy",scenario:options.scenario},options.scenery||{})).map(([k,v])=>k+"="+encodeURIComponent(v)).join("&")};\n' +
    // climate.js reads that query; QuickJS has no URLSearchParams, so a reader of its own there.
    'const URLSearchParams=(typeof self!=="undefined"&&self.URLSearchParams)||class{constructor(q){this.m=new Map(String(q).replace(/^\\?/,"").split("&").filter(Boolean).map(p=>p.split("=").map(decodeURIComponent)))}get(k){return this.m.has(k)?this.m.get(k):null}has(k){return this.m.has(k)}};\n' +
    // Only a project with the QuickJS extension can use the desktop adapter.
    // Such projects can still run in a page, so retain their web path too.
    (native ? local('canvas.js') : '') +
    local('web-canvas.js') +
    // fx.js (the effects' recorder) first: where the battle runs, the Lab's modules draw onto it.
    local('fx.js') +
    '\nconst ART_SIZES=' +
    JSON.stringify(sizes || {}) +
    ';\n' +
    // The painter paints on a Canvas 2D (natively canvas.js's, in the browser its own: options.__paint, a
    // second battle of its own there); the battle runs on fx.js's art host (its sprites as names).
    '\nconst __host=' +
    (native ? 'typeof __cv!=="undefined"?createCanvasHost(__cv):' : '') +
    'options.__paint?webCanvasHost(options.__base):artCanvasHost(ART_SIZES);\n' +
    'const document=__host.document,Image=__host.Image;\n' +
    // terrain-art.js looks for climate.js as a global name (typeof BraidClimate), as in the Lab's page.
    order
      .map(
        f =>
          (f === 'climate' ? artGrades(local('../../braid/climate.js')) : local('../../braid/' + f + '.js')) +
          (f === 'climate' ? '\n;const BraidClimate=globalThis.BraidClimate;' : '')
      )
      .join('\n;\n') +
    '\n;const AIR_MANIFEST=' +
    local('../../braid/sprites/air/air.json') +
    ';\n' +
    '\n;const BraidWorld=globalThis.BraidWorld,BraidPresentation=globalThis.BraidPresentation,BraidAtlas=globalThis.BraidAtlas,BraidRunGesture=globalThis.BraidRunGesture,BraidFog=globalThis.BraidFog,BraidWeapons=globalThis.BraidWeapons,BraidFieldTraces=globalThis.BraidFieldTraces,BraidWoodland=globalThis.BraidWoodland,BraidStreetLife=globalThis.BraidStreetLife;\n' +
    // The battle's effects (fx.js) on the Lab's combat art, whose decal sheet is the fx atlas's (there at once).
    '\n;(function(Image){\n' +
    local('../../braid/combat-art.js') +
    '\n})(fxImage(FX_ATLAS.decals,1024));\nconst BraidCombatArt=globalThis.BraidCombatArt;\n' +
    (sheets
      ? 'const SHEETS=' +
        JSON.stringify(sheets.map(e => e.book + '/' + e.file)) +
        ';\n' +
        Object.entries(atlases)
          .map(([book, a]) => 'BraidAtlas.adopt(' + JSON.stringify(book) + ',' + JSON.stringify(a) + ');')
          .join('\n') +
        '\n'
      : 'const SHEETS=null;\n') +
    // The Lab's sound (audio.js) on a Web Audio of the game's (sound.js), with its own fetch for the clips.
    local('sound.js') +
    '\nconst __sound=createSoundHost(' +
    JSON.stringify(localAudio()) +
    ');\n(function(window,fetch,performance){\n' +
    local('../../braid/audio.js') +
    '\n})(__sound.window,__sound.fetch,undefined);\n' +
    local('player.js') +
    local('field-menu.js') +
    '\nconst BraidPlayerView=globalThis.BraidPlayerView;\n' +
    local('battle.js') +
    '\nreturn startBattle(options);\n})'
  );
}

/* The soldier foley's manifest categories (braid/audio.js footsteps and foley; Assets/audio/manifest.json), for
   sound.js to add where the site's manifest has none yet. */
function localAudio() {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '../../Assets/audio/manifest.json'), 'utf8'));
  return { footsteps: m.categories.footsteps || {}, foley: m.categories.foley || {} };
}

/* climate.js's graded sheets (seasonalProps, foliage), where the battle runs on fx.js's art host: a name and
   its grade (fx.js artGraded), which the painter makes with the same functions (battle.js paint q.art). Each
   hook goes after the function's own early returns, so what it hands back unchanged stays the sheet. */
function artGrades(text) {
  const hooks = [
    [
      "  function seasonalProps(image, marine) {\n    if (season === 'summer') return image;\n",
      "    if (image && image.__art) return artGraded(image, 'seasonal', [marine]);\n"
    ],
    [
      "    if (!tree && !roof && water !== 'inland') textures[4] = image;\n    if (season === 'summer') return image;\n",
      "    if (image && image.__art) return artGraded(image, 'foliage', [tree, roof]);\n"
    ]
  ];
  for (const [at, hook] of hooks) {
    if (text.split(at).length !== 2) throw Error('climate.js changed: no single place for the art hook');
    text = text.replace(at, at + hook);
  }
  return text;
}

// The battle factory and offline simulation checks need no native raster library.
const raster = () => require('@napi-rs/canvas');
const roleBooks = ['rifleman', 'gunner', 'scout', 'sergeant', 'medic']; // world role ids 0..4

const { cropSize } = require('./clip-bounds.cjs');
const { decoded, rolePixels } = require('./role-pixels.cjs');

// Node-only hosts use the original alpha scan until their WebP decoder is available.
function legacyBounds(image, clip) {
  const canvas = raster().createCanvas(image.width, image.height);
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, image.width, image.height).data;
  canvas.width = canvas.height = 1;
  return clip.rects.map(([x, y, w, h]) => {
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let j = 0; j < h; j++) {
      const row = ((y + j) * image.width + x) * 4 + 3;
      for (let i = 0; i < w; i++)
        if (data[row + i * 4] > 4) {
          if (i < x0) x0 = i;
          if (i >= x1) x1 = i + 1;
          if (j < y0) y0 = j;
          y1 = j + 1;
        }
    }
    return x1 ? [x0, y0, x1, y1] : null;
  });
}

function legacySheet(image, rects, size, crop, cell, cols) {
  const rows = Math.ceil(rects.length / cols);
  const out = raster().createCanvas(cols * cell, rows * cell),
    o = out.getContext('2d');
  o.imageSmoothingQuality = 'high';
  rects.forEach(([x, y], k) =>
    o.drawImage(
      image,
      x + (size - crop) / 2,
      y + (size - crop) / 2,
      crop,
      crop,
      (k % cols) * cell,
      Math.floor(k / cols) * cell,
      cell,
      cell
    )
  );
  const bytes = out.toBuffer('image/png');
  out.width = out.height = 1;
  return bytes;
}

/* Every clip of every baked role, as the Lab's atlas.js draws them (it picks the clip and frame in the
   bundle). Each sheet is cropped to the square its frames reach about their centre (the pivot the Lab
   rotates on), scaled by `scale` (0.5: the Lab's own half-size .m sheets) and written as a PNG the game
   loads when a man first needs it, as the Lab loads its sheets. */
async function pack(write, world, all, scale = 0.5) {
  const encode = require('../terrain-bake/png.js').png;
  const sheets = [],
    atlases = {};
  for (const book of roleBooks) {
    const dir = path.join(__dirname, '../../braid/sprites', book);
    const atlas = JSON.parse(fs.readFileSync(path.join(dir, 'atlas.json'), 'utf8'));
    if (atlas.schema !== 'braid-sprite-atlas/1' || atlas.role !== book)
      throw Error('Unsupported atlas ' + book);
    atlases[book] = atlas;
    const clips = ['us', 'ge'].flatMap(side =>
      Object.entries(atlas.factions[side].clips).map(([name, clip]) => ({ ...clip, name, side }))
    );
    for (const c of clips)
      if (!/^(us|ge)\/[\w-]+\.webp$/.test(c.file) || c.frames !== c.rects.length)
        throw Error('Bad clip ' + c.file);
    // Quarter-size requires another mip level, with different filtering.
    const inputs = scale === 0.25 ? clips.map(clip => ({ clip })) : decoded(dir, clips);
    for await (const { clip: c, boxes: measured, image: source } of inputs) {
      const image = source || (await raster().loadImage(fs.readFileSync(path.join(dir, c.file))));
      const P = c.framePx;
      for (const [x, y, w, h] of c.rects)
        if (w !== P || h !== P || x < 0 || y < 0 || x + w > image.width || y + h > image.height)
          throw Error('Bad frame ' + c.file);
      const boxes = measured || legacyBounds(image, c);
      if (boxes.length !== c.frames) throw Error('Missing crop measurements for ' + c.file);
      const crop = cropSize(P, boxes),
        cell = Math.max(2, 2 * Math.ceil((crop * scale) / 2)),
        cols = Math.ceil(Math.sqrt(c.frames));
      const png = 'sheets/' + book + '/' + c.file.replace(/\.webp$/, '.png');
      if (source) {
        const { width, height, rgba } = rolePixels(image, c.rects, crop, cell, cols);
        write('data/' + png, encode(width, height, rgba, 4, { level: 5 }));
      } else {
        write('data/' + png, legacySheet(image, c.rects, P, crop, cell, cols));
      }
      // texel: source px per texel; the Lab's own frame is P source px across.
      sheets.push({
        book,
        file: c.file,
        png: '/data/' + png,
        frames: c.frames,
        cell,
        cols,
        texel: crop / cell,
        px: atlas.pxPerMetre,
        name: c.name,
        side: c.side
      });
    }
  }
  // Campaign poses follow the complete stock list so the preload table and
  // every shared animation keep their existing indices, including KTX2.
  const crew = require('./road/field/crew.cjs');
  await crew.pack(write);
  write(
    'data/sheets.json',
    JSON.stringify(sheets.concat(crew.sheets).map(({ name, side, ...rest }) => rest))
  );
  // The likely ones, soonest needed first (sheets-ahead.cjs), by their number in sheets.json.
  const at = new Map(sheets.map((e, i) => [e.book + '/' + e.file, i + 1]));
  const ahead = JSON.parse(local('sheets-ahead.json')).map(k => at.get(k));
  write('data/ahead.json', JSON.stringify(ahead.filter(Boolean)));
  return { sheets, atlases };
}

/* The fx atlas (fx.js FX_ATLAS, 1744 square): combat-art.js's decals (1024 square) top left, terrain-art.js's
   damage fragments (720 square) under them and beside those the same regraded for winter by climate.js's own
   seasonalProps (as terrain-art.js does in the Ardennes), climate.js's hazes (its atmosphere's own, for mist
   and for its other weathers: 320 x 160 each, top right), hand grenades and their shadows, frag bursts,
   debris and the white sample for flat colour. */
async function fxAtlas() {
  const { createCanvas, loadImage } = raster();
  const vm = require('node:vm');
  const root = path.join(__dirname, '../../braid');
  const decals = await loadImage(fs.readFileSync(path.join(root, 'sprites/terrain/combat-decals.webp')));
  const damage = await loadImage(fs.readFileSync(path.join(root, 'sprites/terrain/normandy-damage.webp')));
  if (decals.width !== 1024 || damage.width !== 720) throw Error('Unexpected combat or damage sheet size');
  const context = {
    Image: class {},
    document: { createElement: () => createCanvas(1, 1) },
    location: { search: '?terrainArt=normandy&season=winter' },
    URLSearchParams
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'climate.js'), 'utf8'), context);
  // Bake the same cached haze used by climate.js without starting a renderer.
  const haze = weather => {
    const c = { document: context.document, location: { search: '?terrainArt=normandy&weather=' + weather } };
    c.URLSearchParams = URLSearchParams;
    vm.runInNewContext(fs.readFileSync(path.join(root, 'climate.js'), 'utf8'), c);
    const fog = c.BraidClimate.prepareHaze();
    if (!fog || fog.width !== 320 || fog.height !== 160) throw Error('Unexpected climate.js haze');
    return fog;
  };
  const atlas = createCanvas(1744, 1744),
    g = atlas.getContext('2d');
  g.drawImage(decals, 0, 0);
  g.drawImage(damage, 0, 1024);
  g.drawImage(context.BraidClimate.seasonalProps(damage, false), 720, 1024);
  g.fillStyle = '#fff';
  g.fillRect(1024, 0, 720, 1024);
  g.clearRect(1024, 0, 320, 320);
  g.drawImage(haze('mist'), 1024, 0);
  g.drawImage(haze('storm'), 1024, 160);
  // Four rows by four stages in the unused corner right of the haze, above the hand art.
  const aa = await loadImage(fs.readFileSync(path.join(root, 'sprites/terrain/aa-sites.webp')));
  if (aa.width !== 336 || aa.height !== 336) throw Error('Unexpected AA sheet size');
  g.clearRect(1360, 4, 336, 336);
  g.drawImage(aa, 1360, 4);
  // Pack the four hand grenades between the haze and frag bursts. Preserve the white sample
  // at (1384, 512) inside the 24 px transparent gutters between the two middle columns.
  const grenades = await loadImage(fs.readFileSync(path.join(root, 'sprites/grenades/hand.webp')));
  if (grenades.width !== 640 || grenades.height !== 320) throw Error('Unexpected grenade sheet size');
  g.clearRect(1056, 344, 656, 336); // 8 px bleed for rounded UVs and linear filtering
  g.drawImage(grenades, 1064, 352);
  g.fillRect(1368, 496, 32, 32);
  const bursts = await loadImage(fs.readFileSync(path.join(root, 'sprites/destruction/destruction.webp')));
  // Four 144 px frag cells in the unused gap below the haze, away from the white sample.
  g.clearRect(1024, 720, 576, 144);
  g.drawImage(bursts, 0, 256, 1024, 256, 1024, 720, 576, 144);
  // Bottom-right strip beyond both damage charts. Cells 30..47 include shrapnel and aftermath.
  for (let i = 0; i < 18; i++) {
    const k = 30 + i;
    g.drawImage(
      bursts,
      (k % 8) * 256,
      Math.floor(k / 8) * 256,
      256,
      256,
      1448 + (i % 3) * 96,
      1032 + Math.floor(i / 3) * 96,
      96,
      96
    );
  }
  return atlas.toBuffer('image/png');
}

function install(write, tmp, world, q, packed) {
  const source = bundle(
    { ...world.labOptions, ...world.force, scenario: world.scenario, seed: world.seed },
    packed,
    world.terrainSheets,
    { native: Boolean(q) }
  );
  write('data/battle.js', source);
  write('data/road-battle.js', require('./road/field/build.cjs')(source));
  write(
    'bundle/web/sprites/terrain/higgins.webp',
    fs.readFileSync(path.join(__dirname, 'road/field/units/higgins.webp'))
  );
  for (const chapter of [1, 2]) {
    const name = 'shore-' + chapter + '.webp';
    write(
      'bundle/web/sprites/terrain/' + name,
      fs.readFileSync(path.join(__dirname, 'road/field/units', name))
    );
  }
  for (const f of [
    'state.lua',
    'field.lua',
    'actors.lua',
    'tanks.lua',
    'destruction.lua',
    'tank_crew.lua',
    'tank_range.lua',
    'tank_battle.lua',
    'nests.lua',
    'trucks.lua',
    'tank_sound.lua',
    'truck_sound.lua',
    'vehicle_sound.lua',
    'ground.lua',
    'fx.lua',
    'air.lua',
    'water.lua',
    'crops.lua',
    'listen.lua',
    'perf.lua',
    'clock.lua',
    'fogmesh.lua',
    'fogpu.lua',
    'hud.gui',
    'hud.gui_script'
  ])
    write(f, local(f));
  // The HUD's one line (lab.js playerHud: 600 weight ui-monospace, with ♥ and ◉), as a distance field font.
  write('fonts/hud.ttf', fs.readFileSync(path.join(__dirname, 'vendor', 'DejaVuSansMono-Bold.ttf')));
  write(
    'fonts/hud.font',
    'font: "/fonts/hud.ttf"\nmaterial: "/builtins/fonts/font-df.material"\nsize: 28\n' +
      'output_format: TYPE_DISTANCE_FIELD\nextra_characters: "\u2665\u25c9\u00b7\u00b0"\n'
  );
  require('./project-pixels.cjs')(write);
  if (q) require('./quickjs.cjs').install(write, tmp, q);
}
module.exports = {
  fxAtlas,
  bundle,
  pack,
  install,
  roleBooks
};
