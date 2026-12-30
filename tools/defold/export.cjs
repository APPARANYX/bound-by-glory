#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseArgs } = require('node:util');
// Reading the catalogue and defaults should not load native imaging or the Lua compiler.
const raster = () => require('@napi-rs/canvas');
const daylight = require('../../braid/daylight.js');
const { createBattle } = require('../../braid/world.js');
const weapons = require('../../braid/weapons.js');
const root = path.resolve(__dirname, '../../braid');
const roles = ['rifleman', 'gunner', 'scout', 'sergeant', 'medic'];
const sides = ['us', 'ge'];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const setup = require('../../braid/battle-setup.js');

// Keep the existing API and serialized defaults. The selected menu row supplies sizes separately.
function labOptions(search = '') {
  const { seed, scenario, squads, enemySquads, perSquad, ...defaults } = setup.battleOptions({
    scenario: 'meeting',
    seed: 0,
    search
  });
  return defaults;
}

function daylightTile() {
  const { png } = require('../terrain-bake/png.js');
  const readback = require('./pixel-readback.cjs');
  const { size, rgba } = daylight().daylightPixels();
  return png(size, size, readback({ rgba }), 4);
}

/* climate.js's choices (lab.html's climate panel: life, film, season, light, weather, water; detail is the
   device's), for the game's battle menu. */
function climateChoices() {
  const page = {
    location: { search: '' },
    URLSearchParams
  };
  vm.runInNewContext(read('climate.js'), page);
  const choices = Object.assign({}, page.BraidClimate.choices);
  delete choices.detail;
  return choices;
}

// Build fresh force objects so choosing a scenario cannot mutate the shared catalogue.
function scenarios() {
  const found = new Map();
  for (const [id, { label, squads, enemySquads, perSquad }] of Object.entries(setup.scenarios)) {
    const force = { squads, enemySquads, perSquad };
    if (!Object.values(force).every(Number.isInteger)) throw Error('Unexpected scenario ' + id);
    Object.defineProperty(force, 'label', { value: label ?? id });
    found.set(id, force);
  }
  return found;
}

async function terrainPainter(source = read('terrain-art.js')) {
  const { createCanvas, Image } = raster();
  // Run the same painter with local Canvas and Image adapters. Await all six
  // sheets before painting to avoid baking browser loading placeholders.
  const pending = [];
  class LocalImage extends Image {
    set src(url) {
      const file = url.split('?')[0];
      if (!/^sprites\/terrain\/[\w-]+\.webp$/.test(file)) throw Error(url);
      const ready = this.onload;
      pending.push(
        new Promise((resolve, reject) => {
          this.onerror = reject;
          this.onload = () => {
            try {
              ready();
              resolve();
            } catch (e) {
              reject(e);
            }
          };
          super.src = fs.readFileSync(path.join(root, file));
        })
      );
    }
  }
  const context = {
    Image: LocalImage,
    document: { createElement: () => createCanvas(1, 1) },
    location: { search: '?terrainArt=normandy' }
  };
  vm.runInNewContext(source, context, { filename: 'terrain-art.js' });
  await Promise.all(pending);
  if (!context.BraidTerrainArt.furnished || pending.length < 6) throw Error('Missing terrain art');
  return context.BraidTerrainArt;
}

async function paint(battle, pixels, view) {
  const { createCanvas } = raster();
  const art = await terrainPainter();
  const { size } = battle;
  const { x0, z1, ppm, height } = view || { x0: 0, z1: size, ppm: pixels / size, height: pixels };
  const image = createCanvas(pixels, height);
  art.paintRegion(
    image.getContext('2d'),
    (x, z) => [(x - x0) * ppm, (z1 - z) * ppm],
    ppm,
    { x0, x1: view ? x0 + pixels / ppm : size, z0: view ? z1 - height / ppm : 0, z1 },
    battle.covers,
    battle.terrain.roads,
    pixels,
    height,
    undefined,
    battle.terrain.scenery
  );
  return image.toBuffer('image/png');
}

async function wholeSheet(file) {
  const converted = require('./webp-sheet.cjs')(file);
  if (converted) return converted;
  // Keep older Node-only build hosts usable until WebP support is universal.
  const { createCanvas, loadImage } = raster();
  const image = await loadImage(fs.readFileSync(file));
  const canvas = createCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  const bytes = canvas.toBuffer('image/png');
  canvas.width = canvas.height = 1;
  return { width: image.width, height: image.height, bytes };
}

/* The pictures the game's painter can load (terrain-art.js's and climate.js's Normandy sheets: any
   scenario, season or weather may want any of them), as PNGs the game decodes and hands to its Canvas 2D
   when the painter first asks for one (live mode paints the ground in the game, as the Lab does), and as
   the Lab's own files for the HTML5 build, whose browser canvas loads them from the page. Returns their
   names. */
async function terrainSheets(write) {
  const files = new Set();
  for (const source of ['terrain-art.js', 'climate.js', 'woodland.js', 'street-life.js']) {
    const text = read(source);
    for (const m of text.matchAll(/'sprites\/terrain\/([\w-]+)\.webp/g)) files.add(m[1]);
    for (const m of text.matchAll(/loadSheet\('([\w-]+)'/g)) files.add('normandy-' + m[1]);
  }
  const names = {};
  for (const name of [...files].sort()) {
    const file = 'sprites/terrain/' + name + '.webp';
    if (!fs.existsSync(path.join(root, file))) throw Error('Missing terrain sheet ' + file);
    const image = await wholeSheet(path.join(root, file));
    write('data/terrain/' + name + '.png', image.bytes);
    write('bundle/web/' + file, fs.readFileSync(path.join(root, file)));
    names[name] = [image.width, image.height];
  }
  return names;
}

function catalogue() {
  const entries = [];
  for (const role of roles) {
    const atlas = JSON.parse(read('sprites/' + role + '/atlas.json'));
    if (atlas.schema !== 'braid-sprite-atlas/1' || atlas.role !== role || !(atlas.pxPerMetre > 0))
      throw Error('Unsupported atlas ' + role);
    for (const side of sides) {
      for (const [name, c] of Object.entries(atlas.factions[side].clips)) {
        const id = role + '_' + side + '_' + name;
        if (
          !/^[\w-]+$/.test(name) ||
          !/^(us|ge)\/[\w-]+\.webp$/.test(c.file) ||
          !c.file.startsWith(side + '/') ||
          !(c.duration > 0) ||
          !Number.isInteger(c.frames) ||
          c.frames < 1 ||
          c.frames !== c.rects.length ||
          !(c.framePx > 0)
        )
          throw Error('Bad clip ' + id);
        const cols = 1 + Math.max(...c.rects.map(r => r[0])) / c.framePx;
        if (
          c.rects.some(
            ([x, y, w, h], i) =>
              w !== c.framePx || h !== w || x !== (i % cols) * w || y !== Math.floor(i / cols) * h
          )
        )
          throw Error('Unsupported grid ' + id);
        entries.push({
          id,
          role,
          side,
          name,
          pxPerMetre: atlas.pxPerMetre,
          clip: c,
          fps: Math.max(1, Math.round(c.frames / c.duration))
        });
      }
    }
  }
  return entries;
}

async function sheet(entry, write, compact, source) {
  const { pixels, straight, reduceSheet } = require('./sheet-filter.cjs');
  const { png } = require('../terrain-bake/png.js');
  const { role, id, name, clip: c, fps } = entry;
  const file = path.join(root, 'sprites', role, c.file);
  const original = c.framePx,
    base = 'sprites/' + id;
  const width = Math.max(...c.rects.map(r => r[0])) + original,
    height = Math.max(...c.rects.map(r => r[1])) + original;
  const rgba = await pixels(file, width, height, source);
  // Scale by a power of two to keep frame boundaries integral. The
  // source clip metadata (muzzle, offsets and stride) stays in source units.
  let divisor = 1;
  while (compact && Math.max(width, height) / divisor > 1024) divisor *= 2;
  const n = original / divisor;
  if (!Number.isInteger(n)) throw Error('Cannot downsample ' + id);
  entry.exportFramePx = n;
  entry.exportPxPerMetre = entry.pxPerMetre / divisor;
  const reduced = reduceSheet(rgba, width, height, 1 / divisor);
  write(base + '.png', png(width / divisor, height / divisor, straight(reduced), 4, { level: 5 }));
  write(
    base + '.tilesource',
    `image: "/${base}.png"
tile_width: ${n}
tile_height: ${n}
tile_margin: 0
tile_spacing: 0
animations {
  id: "${name}"
  start_tile: 1
  end_tile: ${c.frames}
  playback: PLAYBACK_${c.loop ? 'LOOP' : 'ONCE'}_FORWARD
  fps: ${fps}
}
`
  );
  entry.playbackRate = c.frames / (fps * c.duration);
  entry.resource = '/' + base + '.sprite';
  write(
    base + '.sprite',
    `default_animation: "${name}"
material: "/builtins/materials/sprite.material"
textures { sampler: "texture_sampler" texture: "/${base}.tilesource" }
playback_rate: ${entry.playbackRate}
`
  );
}

// For a complete catalogue, use the live packer's streaming decoder
// once per role. Small selections only open the requested sheets.
async function formationSheets(selected, write, compact, all) {
  if (!all) {
    for (const entry of selected) await sheet(entry, write, compact);
    return;
  }
  const { decoded } = require('./role-pixels.cjs');
  for (const role of roles) {
    const entries = selected.filter(e => e.role === role);
    const clips = entries.map(e => e.clip);
    let i = 0;
    for await (const { image } of decoded(path.join(root, 'sprites', role), clips)) {
      await sheet(entries[i++], write, compact, image);
    }
  }
}

async function convert({
  out,
  scenario = 'meeting',
  seed = 7,
  pixels = 1024,
  clips = 'idle',
  live = false,
  quickjs,
  compact = false,
  spriteScale = 0.5
}) {
  const force = scenarios().get(scenario);
  if (!force || !Number.isInteger(seed) || seed !== (seed | 0) || ![512, 1024, 2048, 4096].includes(pixels))
    throw Error('Invalid scenario, signed 32-bit seed or texture size');
  if (compact && pixels > 1024) throw Error('--compact requires --pixels 512 or 1024');
  if (!out || fs.existsSync(out)) throw Error('Specify a new --out directory');
  const all = catalogue();
  const wanted = new Set(['idle', ...clips.split(',')]);
  if (clips !== 'all')
    for (const name of wanted) if (!all.some(e => e.name === name)) throw Error('Unknown animation ' + name);
  if (quickjs && !live) throw Error('Use --quickjs with --live');
  if (live && clips !== 'idle') throw Error('Live mode exports every clip (the Lab picks them in the game)');
  if (![0.25, 0.5, 1].includes(spriteScale)) throw Error('--sprite-scale is 0.25, 0.5 or 1');
  let selected = all.filter(e => clips === 'all' || wanted.has(e.name));
  // Live: the Lab's own battle options, with destruction on (the game paints ruins; ?destruction=1 in the Lab).
  const lab = live ? { ...labOptions(), destruction: true, trueFlight: true } : {};
  const battle = createBattle({ ...lab, ...force, scenario, seed, destruction: live, trueFlight: live });
  const soldiers = battle
    .bodyList()
    .map(({ id, side, role, x, z, heading, stance, hp, ammo, squad, weapon, sidearm, traits }) => ({
      id,
      side,
      role,
      x,
      z,
      heading,
      stance,
      hp,
      ammo,
      squad,
      weapon,
      sidearm,
      traits
    }));
  const world = {
    schema: 'braid-defold/1',
    scenario,
    seed,
    force,
    size: battle.size,
    pixels,
    roles,
    sides,
    soldiers,
    objectives: battle.objectives,
    features: battle.covers,
    roads: battle.terrain.roads,
    // Preserve the catalogue order in the game menu.
    scenarios: [...scenarios()].map(([id, f]) => ({ id, label: f.label, force: f })),
    climate: climateChoices(),
    labOptions: lab
  };
  const parent = path.dirname(path.resolve(out));
  fs.mkdirSync(parent, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(parent, '.braid-'));
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
    fs.writeFileSync(path.join(tmp, file), data);
  };
  try {
    for (const dir of ['sprites', 'data']) fs.mkdirSync(path.join(tmp, dir));
    const { compile } = require('./weapons.cjs');
    write('weapons.lua', compile());
    write('data/world.json', JSON.stringify(world));
    write('data/weapons.json', JSON.stringify(weapons));
    write('terrain.png', await paint(battle, pixels));
    if (live) {
      world.terrainSheets = await terrainSheets(write);
      write('data/world.json', JSON.stringify(world));
      const runtime = require('./live.cjs');
      const packed = await runtime.pack(write, world, all, spriteScale);
      runtime.install(write, tmp, world, quickjs, packed);
      write('data/fx.png', await runtime.fxAtlas());
      // Export optional textures separately; the native client uploads only on opt-in.
      for (const name of ['aircraft', 'bomb', 'jumpers', 'parachutes']) {
        const art = await wholeSheet(path.join(root, 'sprites/air', name + '.webp'));
        write('data/air-' + name + '.png', art.bytes);
      }
      write('data/sun.png', daylightTile());
      await require('./tank-pack.cjs').pack(write, spriteScale);
      await require('./truck-pack.cjs').pack(write, spriteScale);
      // The web player is an isolated function evaluated by listen.lua. Bind the
      // same local sound generator as the Lab, without shipping any recordings.
      const mixer = fs.readFileSync(path.join(__dirname, 'page-sound.js'), 'utf8').trim().replace(/;$/, '');
      const synth = require('../../braid/mortar-fx.js').synth;
      write('data/page-sound.js', `(function(filter,limit){return (${mixer})(filter,limit,${synth});})`);
      write('data/page-paint.js', fs.readFileSync(path.join(__dirname, 'page-paint.js')));
      selected = packed.sheets;
    } else {
      await formationSheets(selected, write, compact, clips === 'all');
      write('data/clips.json', JSON.stringify(selected));
    }
    require('./project.cjs')(write, world, selected, live);
    fs.renameSync(tmp, out);
    return {
      scenario,
      seed,
      soldiers: soldiers.length,
      features: world.features.length,
      animations: selected.length,
      frames: selected.reduce((n, e) => n + (e.clip ? e.clip.frames : e.frames), 0),
      out
    };
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
}

if (require.main === module) {
  const { values: v } = parseArgs({
    options: {
      out: { type: 'string' },
      scenario: { type: 'string' },
      seed: { type: 'string' },
      pixels: { type: 'string' },
      clips: { type: 'string' },
      live: { type: 'boolean' },
      quickjs: { type: 'string' },
      compact: { type: 'boolean' },
      'sprite-scale': { type: 'string' },
      help: { type: 'boolean' }
    }
  });
  if (v.help)
    console.log(`node export.cjs --out NEW_DIR [--scenario meeting] [--seed 7]
  [--pixels 512|1024|2048|4096] [--clips idle,walk,reload|all]
--live exports a playable HTML5 project. Add --quickjs DIR for desktop Defold.
Use the unpacked QuickJS 2025-09-13-2 directory and Zig 0.13.0 on PATH (or set ZIG).
Builds C archives for both Mac architectures and Linux x64. To reuse known builds,
place libbraidqjs.a in DIR/lib/{arm64-osx,x86_64-osx,x86_64-linux} for each target.
Live controls: Tab possess/cycle, M observe, WASD move, mouse aim/fire, G grenade, H help.
--compact limits textures to 1024 for the headless engine. Default keeps original frames.
Scenarios: ${[...scenarios().keys()].join(', ')}
Idle is always included. Additional clips export where present. Use a full WebP checkout.
Open game.project in Defold. Arrow keys pan, W/S zoom, Space resets.
The scene shows the initial formation. Extra clips are editor resources.
To check the converted code, run npm test. Set LUA to a LuaJIT executable for native checks.`);
  else
    convert({
      ...v,
      seed: Number(v.seed ?? 7),
      pixels: Number(v.pixels ?? 1024),
      spriteScale: Number(v['sprite-scale'] ?? 0.5)
    })
      .then(console.log)
      .catch(e => {
        console.error(e);
        process.exitCode = 1;
      });
}
module.exports = {
  terrainPainter,
  paint,
  daylightTile,
  labOptions,
  convert,
  catalogue,
  scenarios
};
