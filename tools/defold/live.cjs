const fs = require('node:fs');
const path = require('node:path');
const local = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
function bundle(opts, { sheets, atlases } = {}, sizes) {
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
    'squad-symbols',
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
    // Shared art modules must never reach a renderer on the embedding page.
    'const BraidGL=undefined;\n' +
    // The Lab's painters (terrain-art.js) paint the ground in the game: natively on canvas.js (braid_ext's
    // Canvas 2D), in the browser on its own canvas. Its Normandy art is on, as in the Lab and the export.
    'const location={search:"?"+Object.entries(Object.assign({terrainArt:"normandy",scenario:options.scenario},options.scenery||{})).map(([k,v])=>k+"="+encodeURIComponent(v)).join("&")};\n' +
    // climate.js reads that query; QuickJS has no URLSearchParams, so a reader of its own there.
    'const URLSearchParams=(typeof self!=="undefined"&&self.URLSearchParams)||class{constructor(q){this.m=new Map(String(q).replace(/^\\?/,"").split("&").filter(Boolean).map(p=>p.split("=").map(decodeURIComponent)))}get(k){return this.m.has(k)?this.m.get(k):null}has(k){return this.m.has(k)}};\n' +
    local('canvas.js') +
    // fx.js (the effects' recorder) first: where the battle runs, the Lab's modules draw onto it.
    local('fx.js') +
    '\nconst ART_SIZES=' +
    JSON.stringify(sizes || {}) +
    ';\n' +
    // The painter paints on a Canvas 2D (natively canvas.js's, in the browser its own: options.__paint, a
    // second battle of its own there); the battle runs on fx.js's art host (its sprites as names).
    '\nconst __host=typeof __cv!=="undefined"?createCanvasHost(__cv):options.__paint?webCanvasHost(options.__base):artCanvasHost(ART_SIZES);\n' +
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
    '\n;const BraidWorld=globalThis.BraidWorld,BraidPresentation=globalThis.BraidPresentation,BraidAtlas=globalThis.BraidAtlas,BraidRunGesture=globalThis.BraidRunGesture,BraidFog=globalThis.BraidFog,BraidWeapons=globalThis.BraidWeapons,BraidFieldTraces=globalThis.BraidFieldTraces,BraidWoodland=globalThis.BraidWoodland,BraidStreetLife=globalThis.BraidStreetLife,BraidSquadSymbols=globalThis.BraidSquadSymbols;\n' +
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
    labMemory() +
    labFeel() +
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

/* lab.js fogMemory (#905 punch list 1): what the played man remembers of what he has seen (the dead and the
   men down where he saw them, how far he has made out each enemy, how he last saw one he lost) and the
   flutters of "something moved there", by the Lab's own functions and numbers, read from lab.js. Its page
   is stubbed: fps (the played man), fpsSees (his sight, from battle.js) and xy (metres stay metres). */
const MEMORY_FUNCTIONS = [
  'fogMemo',
  'remember',
  'leaveStale',
  'recallStale',
  'recall',
  'madeOut',
  'spottingHz',
  'flutter'
];
const MEMORY_NUMBERS = [
  'MEM_ALPHA',
  'IDENT_HOLD',
  'MEM_RECHECK',
  'FIRE_SHOWS',
  'MEM_MARKS',
  'STALE_MOVE',
  'FLUTTER_MIN',
  'FLUTTER_SEEN',
  'FLUTTER_MADE',
  'FLUTTER_PEAK',
  'BELIEF_LIFE',
  'GHOST_LIFE',
  'GHOST_ALPHA',
  'BELIEF_HZ',
  'BELIEF_W',
  'WARP_MAX',
  'SPOT_RINGS',
  'SPOT_BULGE',
  'SPOT_RIPPLE',
  'BLAST_T',
  'BLAST_BEND',
  'BLAST_BAND'
];
// These functions and numbers of lab.js's, as its own text; what: the Lab's feature, for the error.
function labCode(functions, numbers, what) {
  const ts = require('typescript');
  const text = fs.readFileSync(path.join(__dirname, '../../braid/lab.js'), 'utf8');
  const file = ts.createSourceFile('lab.js', text, ts.ScriptTarget.Latest, true);
  const fns = {},
    nums = {};
  (function visit(n) {
    if (ts.isFunctionDeclaration(n) && n.name && functions.includes(n.name.text))
      fns[n.name.text] = n.getText(file);
    if (ts.isVariableDeclaration(n) && numbers.includes(n.name.getText(file)) && n.initializer)
      nums[n.name.getText(file)] = n.initializer.getText(file);
    ts.forEachChild(n, visit);
  })(file);
  const missing = [...functions.filter(k => !fns[k]), ...numbers.filter(k => !nums[k])];
  if (missing.length) throw Error('lab.js ' + what + ' changed: ' + missing.join(', ') + ' not found');
  return { fns, nums };
}
/* lab.js hitFeel: feelScan, the Lab's own reading of each step's rounds (one cracking past the played man, one
   that struck him and from where). take() gives what it found since: {k: [[shake, grey] a kick...], m: [[dx, dz]
   toward a shooter who hit him...]}, null for nothing. A newly played man starts afresh: his old wounds are no
   new hit. */
function labFeel() {
  const { fns, nums } = labCode(['feelScan', 'roundNear'], ['NEAR_MISS'], 'hitFeel');
  return (
    '\nfunction createFeel(){\n' +
    'var PLAYER_CAM=true,NEAR_MISS=' +
    nums.NEAR_MISS +
    ',state={a:null},performance={now:function(){return 0;}},who=-1,kicks=[],\n' +
    'feel={b:null,seen:new WeakSet(),hitAt:null,marks:[]};\n' +
    'function feelKick(shake,grey){kicks.push([shake,grey]);}\n' +
    fns.roundNear +
    '\n' +
    fns.feelScan +
    '\nreturn {scan:function(b){state.a=b;if(b.rt.player!==who){who=b.rt.player;feel.b=null;}feelScan(b);},\n' +
    'take:function(){var m=feel.marks.map(function(k){return [k.dx,k.dz];}),k=kicks;feel.marks=[];kicks=[];\n' +
    'return k.length||m.length?{k:k,m:m}:null;}};\n}\n'
  );
}
function labMemory() {
  const { fns, nums } = labCode(MEMORY_FUNCTIONS, MEMORY_NUMBERS, 'fogMemory');
  return (
    '\nfunction createMemory(sees){\n' +
    'var fps=null,memo=null,FOG_MEMORY=true,xy=function(x,z){return [x,z];};\n' +
    'function fpsSees(x,z,stance){return sees(fps.m,x,z,stance);}\n' +
    MEMORY_NUMBERS.map(k => 'var ' + k + '=' + nums[k] + ';\n').join('') +
    MEMORY_FUNCTIONS.map(k => fns[k] + '\n').join('') +
    'return {numbers:{' +
    MEMORY_NUMBERS.join(',') +
    '},\n' +
    // The played man this tick (null: the map view), and his memory (lab.js fogMemo; null without him).
    'tick:function(b,m){fps=m?{m:m,b:b}:null;return fogMemo(b);},\n' +
    'remember:remember,recall:recall,recallStale:recallStale,madeOut:madeOut,spottingHz:spottingHz,flutter:flutter};\n}\n'
  );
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

const { createCanvas, loadImage } = require('@napi-rs/canvas');
const roleBooks = ['rifleman', 'gunner', 'scout', 'sergeant', 'medic']; // world role ids 0..4

/* Every clip of every baked role, as the Lab's atlas.js draws them (it picks the clip and frame in the
   bundle). Each sheet is cropped to the square its frames reach about their centre (the pivot the Lab
   rotates on), scaled by `scale` (0.5: the Lab's own half-size .m sheets) and written as a PNG the game
   loads when a man first needs it, as the Lab loads its sheets. */
async function pack(write, world, all, scale = 0.5) {
  const sheets = [],
    atlases = {};
  for (const book of roleBooks) {
    const dir = path.join(__dirname, '../../braid/sprites', book);
    const atlas = JSON.parse(fs.readFileSync(path.join(dir, 'atlas.json'), 'utf8'));
    if (atlas.schema !== 'braid-sprite-atlas/1' || atlas.role !== book)
      throw Error('Unsupported atlas ' + book);
    atlases[book] = atlas;
    for (const side of ['us', 'ge'])
      for (const [name, c] of Object.entries(atlas.factions[side].clips)) {
        if (!/^(us|ge)\/[\w-]+\.webp$/.test(c.file) || c.frames !== c.rects.length)
          throw Error('Bad clip ' + c.file);
        const image = await loadImage(fs.readFileSync(path.join(dir, c.file)));
        const P = c.framePx,
          canvas = createCanvas(image.width, image.height),
          g = canvas.getContext('2d');
        g.drawImage(image, 0, 0);
        const data = g.getImageData(0, 0, image.width, image.height).data;
        let reach = 0;
        for (const [x, y, w, h] of c.rects) {
          if (w !== P || h !== P || x + w > image.width || y + h > image.height)
            throw Error('Bad frame ' + c.file);
          let i0 = P,
            i1 = -1,
            j0 = P,
            j1 = -1;
          for (let j = 0; j < P; j++) {
            const row = ((y + j) * image.width + x) * 4 + 3;
            for (let i = 0; i < P; i++)
              if (data[row + i * 4] > 4) {
                if (i < i0) i0 = i;
                if (i > i1) i1 = i;
                if (j < j0) j0 = j;
                j1 = j;
              }
          }
          if (i1 >= 0)
            reach = Math.max(reach, P / 2 - i0 - 0.5, i1 + 0.5 - P / 2, P / 2 - j0 - 0.5, j1 + 0.5 - P / 2);
        }
        // Source px kept round the centre (even, a 2 px margin, never past the frame) and the cell they fill.
        const crop = Math.min(P, 2 * Math.ceil(reach) + 4),
          cell = Math.max(2, 2 * Math.ceil((crop * scale) / 2)),
          cols = Math.ceil(Math.sqrt(c.frames)),
          rows = Math.ceil(c.frames / cols);
        const out = createCanvas(cols * cell, rows * cell),
          o = out.getContext('2d');
        o.imageSmoothingQuality = 'high';
        c.rects.forEach(([x, y], k) =>
          o.drawImage(
            image,
            x + (P - crop) / 2,
            y + (P - crop) / 2,
            crop,
            crop,
            (k % cols) * cell,
            Math.floor(k / cols) * cell,
            cell,
            cell
          )
        );
        const png = 'sheets/' + book + '/' + c.file.replace(/\.webp$/, '.png');
        write('data/' + png, out.toBuffer('image/png'));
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
          name,
          side
        });
        canvas.width = canvas.height = out.width = out.height = 1;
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
  // climate.js atmosphere's haze, as it hands it to the Lab's GPU painters (its 9th argument).
  const haze = weather => {
    const c = { document: context.document, location: { search: '?terrainArt=normandy&weather=' + weather } };
    c.URLSearchParams = URLSearchParams;
    vm.runInNewContext(fs.readFileSync(path.join(root, 'climate.js'), 'utf8'), c);
    let fog = null;
    const painters = { atmosphere: (...a) => (fog = a[8]), weather() {} };
    c.BraidClimate.atmosphere({ painters }, 320, 160, 0, 1);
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
    world.terrainSheets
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
  // The muzzle flash (atlas.js flash: a #ffe6a1 spike 0.14 m wide at the muzzle, 0.42 m long), tip up.
  const flash = createCanvas(8, 32),
    g = flash.getContext('2d');
  g.fillStyle = '#ffe6a1';
  g.beginPath();
  g.moveTo(0, 32);
  g.lineTo(4, 0);
  g.lineTo(8, 32);
  g.fill();
  write('flash.png', flash.toBuffer('image/png'));
  write('blank.png', createCanvas(2, 2).toBuffer('image/png'));
  if (q) require('./quickjs.cjs').install(write, tmp, q);
}
module.exports = {
  labCode,
  fxAtlas,
  bundle,
  pack,
  install,
  roleBooks
};
