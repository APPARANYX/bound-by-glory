const fs = require('node:fs');
const path = require('node:path');
const local = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
function bundle(opts) {
  const order = [
    'braid',
    'tactics/core/tactics',
    'tactics/fire/tactics',
    'tactics/soldier/tactics',
    'tactics/squad/tactics',
    'tactics/force/tactics',
    'tactics/post/tactics',
    'tactics',
    'terrain-art',
    'terrain',
    'countryside',
    'weapons',
    'watercourse',
    'landscapes',
    'world'
  ];
  // Give the UMD modules a private global instead of writing into the host page.
  return (
    '(function(globalThis,module){\n' +
    order.map((f) => local('../../braid/' + f + '.js')).join('\n;\n') +
    '\n;const BraidWorld=globalThis.BraidWorld;\n' +
    local('battle.js') +
    '\nreturn startBattle(' +
    JSON.stringify(opts) +
    ');\n})({},undefined)'
  );
}

const { createCanvas, loadImage } = require('@napi-rs/canvas');
const names = [
  'idle',
  'walk',
  'run',
  'crouch-idle',
  'crouch-walk',
  'prone-idle',
  'prone-crawl',
  'fire',
  'reload',
  'death-back'
];
// One texture per role/side. 16x16 cells hold 240 frames, no per-frame loads.
// Fit every pose to the same physical window, including the larger death sheets.
async function pack(write, world, all) {
  const frames = {},
    actors = [];
  for (const role of world.roles)
    for (const side of world.sides) {
      const id = role + '_' + side + '_idle',
        file = 'sprites/' + id;
      const canvas = createCanvas(1024, 1024),
        ctx = canvas.getContext('2d');
      const animations = [];
      const clips = (frames[id] = {});
      let offset = 0;
      for (const name of names) {
        const e = all.find((x) => x.role === role && x.side === side && x.name === name);
        if (!e || offset + e.clip.frames > 256) throw Error('Unsupported live atlas ' + id + ' ' + name);
        const c = e.clip;
        const sheet = await loadImage(
          fs.readFileSync(path.join(__dirname, '../../braid/sprites', role, c.file))
        );
        const start = offset + 1;
        for (const [x, y, w, h] of c.rects) {
          const n = (64 * w) / 384,
            pad = (64 - n) / 2;
          if (x + w > sheet.width || y + h > sheet.height || w > 384) throw Error(c.file);
          ctx.drawImage(
            sheet,
            x,
            y,
            w,
            h,
            (offset % 16) * 64 + pad,
            Math.floor(offset / 16) * 64 + pad,
            n,
            n
          );
          offset++;
        }
        clips[name] = { duration: c.duration, stride: c.strideM, frames: c.frames, start };
        animations.push(`animations { id: "${name}" start_tile: ${start} end_tile: ${offset}
 playback: PLAYBACK_${c.loop ? 'LOOP' : 'ONCE'}_FORWARD fps: ${e.fps} }`);
        actors.push({ ...e, exportPxPerMetre: e.pxPerMetre / 6, resource: '/' + file + '.sprite' });
      }
      write(file + '.png', canvas.toBuffer('image/png'));
      write(
        file + '.tilesource',
        `image: "/${file}.png"
tile_width: 64
tile_height: 64
tile_margin: 0
tile_spacing: 0
${animations.join('\n')}
`
      );
      write(
        file + '.sprite',
        `default_animation: "idle"
material: "/builtins/materials/sprite.material"
textures { sampler: "texture_sampler" texture: "/${file}.tilesource" }
`
      );
    }
  write('data/poses.json', JSON.stringify(frames));
  return actors;
}

function install(write, tmp, world, q) {
  write(
    'data/battle.js',
    bundle({
      ...world.force,
      scenario: world.scenario,
      seed: world.seed,
      destruction: true,
      trueFlight: true
    })
  );
  for (const f of ['state.lua', 'hud.gui', 'hud.gui_script']) write(f, local(f));
  if (!q) return;
  if (fs.readFileSync(path.join(q, 'VERSION'), 'utf8').trim() !== '2025-09-13')
    throw Error('Expected QuickJS 2025-09-13');
  fs.mkdirSync(path.join(tmp, 'braidsim/src'), { recursive: true });
  write('braidsim/ext.manifest', 'name: BraidSim\n');
  write('braidsim/src/braid_ext.cpp', local('braid_ext.cpp'));
  write('braidsim/LICENSE', fs.readFileSync(path.join(q, 'LICENSE')));
  for (const f of [
    'quickjs.c',
    'quickjs.h',
    'quickjs-atom.h',
    'quickjs-opcode.h',
    'dtoa.c',
    'dtoa.h',
    'libregexp.c',
    'libregexp.h',
    'libregexp-opcode.h',
    'libunicode.c',
    'libunicode.h',
    'libunicode-table.h',
    'cutils.c',
    'cutils.h',
    'list.h'
  ]) {
    const pre = f.endsWith('.c')
      ? '#ifndef _GNU_SOURCE\n#define _GNU_SOURCE\n#endif\n#define CONFIG_VERSION "2025-09-13"\n'
      : '';
    write('braidsim/src/' + f, pre + fs.readFileSync(path.join(q, f), 'utf8'));
  }
}
module.exports = { bundle, pack, install, names };
