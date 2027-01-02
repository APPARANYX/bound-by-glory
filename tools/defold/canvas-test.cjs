// The ground the game paints natively (canvas.js over canvas_ext.cpp / canvas_ity, in QuickJS) against the
// same painter on @napi-rs/canvas (Skia, the browser's canvas), tile for tile.
// Usage: QJS_SRC=/path/to/quickjs-2025-09-13 (with lib/x86_64-linux/libbraidqjs.a) node canvas-test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { createCanvas, loadImage, Image } = require('@napi-rs/canvas');
const { bundle, roleBooks } = require('./live.cjs');
const { createBattle } = require('../../braid/world.js');

const { scenarios } = require('./export.cjs');
const read = f => fs.readFileSync(path.join(__dirname, '../../braid', f), 'utf8');
// battle.js paint's framing of a request, on a Node canvas.
function paintNode(Art, climate, T, q) {
  let c, xy, L, region;
  if (q.overview) {
    L = q.overview;
    c = createCanvas(Math.ceil(T.size * L), Math.ceil(T.size * L));
    xy = (x, z) => [x * L, (T.size - z) * L];
    region = { x0: 0, x1: T.size, z0: 0, z1: T.size };
  } else {
    L = q.L;
    const span = 512 / L,
      ox = q.tx * span,
      top = (q.tz + 1) * span;
    c = createCanvas(512, 512);
    xy = (x, z) => [(x - ox) * L, (top - z) * L];
    region = { x0: ox, x1: ox + span, z0: top - span, z1: top };
  }
  const g = c.getContext('2d');
  Art.paintRegion(g, xy, L, region, T.features, T.roads, c.width, c.height, q.layer, T.scenery);
  // battle.js paint: the Lab's scenery layer into the ground.
  if (q.layer === 'ground') {
    const view = { x0: region.x0, z1: region.z1, ppm: L, w: c.width, h: c.height, dpr: 1 };
    if (T.watercourse) climate.course(g, xy, view, T, 0);
    climate.district(g, xy, view, T, 0);
  }
  return c;
}

const qjs = process.env.QJS_SRC;
if (!qjs) {
  console.log('canvas-test: set QJS_SRC to a QuickJS 2025-09-13 tree with lib/x86_64-linux/libbraidqjs.a');
  process.exit(0);
}
const root = path.resolve(__dirname, '../../braid');
// The Lab's own looks: a Normandy village, a town (climate.js's city art), the Ardennes in winter
// (re-graded sheets) and the port (sea and quays).
const cases = [
  {
    opts: { scenario: 'village', seed: 7 },
    jobs: [
      { layer: 'ground', L: 16, tx: 7, tz: 3 },
      { layer: 'over', L: 16, tx: 7, tz: 3 },
      { layer: 'ground', L: 32, tx: 16, tz: 7 },
      { layer: 'ground', overview: 2 },
      { layer: 'over', overview: 2 }
    ]
  },
  {
    opts: { scenario: 'urban-town', seed: 3 },
    jobs: [
      { layer: 'ground', L: 8, tx: 2, tz: 2 },
      { layer: 'over', L: 8, tx: 2, tz: 2 }
    ]
  },
  {
    opts: { scenario: 'ardennes', seed: 7 },
    jobs: [
      { layer: 'ground', overview: 2 },
      { layer: 'over', L: 8, tx: 3, tz: 3 }
    ]
  },
  { opts: { scenario: 'port', seed: 7 }, jobs: [{ layer: 'ground', overview: 2 }] },
  { opts: { scenario: 'crossing', seed: 7 }, jobs: [{ layer: 'ground', L: 4, tx: 0, tz: 1 }] }
];
// CASES='[{"opts":{...},"jobs":[...]}]': others instead (to look into one).
if (process.env.CASES) cases.splice(0, cases.length, ...JSON.parse(process.env.CASES));
const query = o => '?terrainArt=normandy&scenario=' + o.scenario + '&detail=full';

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-canvas-'));
  try {
    // The game's bundle and the terrain sheets as raw RGBA (what the game hands braid_sim.image).
    const atlases = {},
      sheets = [];
    for (const book of roleBooks) {
      atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
      for (const side of ['us', 'ge'])
        for (const c of Object.values(atlases[book].factions[side].clips))
          sheets.push({ book, file: c.file });
    }
    fs.writeFileSync(
      path.join(tmp, 'bundle.js'),
      bundle({ destruction: true, trueFlight: true }, { sheets, atlases }, undefined, { native: true })
    );
    const list = [];
    for (const f of fs.readdirSync(path.join(root, 'sprites/terrain')).filter(f => f.endsWith('.webp'))) {
      const im = await loadImage(fs.readFileSync(path.join(root, 'sprites/terrain', f))),
        c = createCanvas(im.width, im.height),
        g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const name = f.replace('.webp', '');
      fs.writeFileSync(path.join(tmp, name + '.rgba'), g.getImageData(0, 0, im.width, im.height).data);
      list.push(name + ' ' + im.width + ' ' + im.height);
    }
    fs.writeFileSync(path.join(tmp, 'images.txt'), list.join('\n') + '\n');
    const exe = path.join(tmp, 'paint');
    execFileSync('g++', [
      '-std=c++17',
      '-O2',
      '-I' + qjs,
      '-I' + __dirname,
      '-I' + path.join(__dirname, 'vendor'),
      path.join(__dirname, 'check/paint-native.cpp'),
      path.join(__dirname, 'canvas_ext.cpp'),
      path.join(qjs, 'lib/x86_64-linux/libbraidqjs.a'),
      '-lpthread',
      '-lm',
      '-ldl',
      '-o',
      exe
    ]);
    for (const { opts, jobs } of cases) {
      const full = { ...scenarios().get(opts.scenario), ...opts, destruction: true, trueFlight: true },
        log = execFileSync(
          exe,
          [JSON.stringify({ ...full, scenery: { detail: 'full' } }), ...jobs.map(j => JSON.stringify(j))],
          { cwd: tmp, encoding: 'utf8' }
        );
      // The same painters in Node (as the Lab's page has them: climate.js, then terrain-art.js).
      const b = createBattle(full),
        T = b.terrain,
        pending = [];
      class LocalImage extends Image {
        set src(url) {
          const ready = this.onload;
          pending.push(
            new Promise((resolve, reject) => {
              this.onerror = reject;
              this.onload = () => {
                if (ready) ready();
                resolve();
              };
              super.src = fs.readFileSync(path.join(root, url.split('?')[0]));
            })
          );
        }
      }
      const context = {
        Image: LocalImage,
        document: { createElement: () => createCanvas(1, 1) },
        location: { search: query(opts) },
        URLSearchParams
      };
      vm.runInNewContext(read('climate.js') + '\n;\n' + read('terrain-art.js'), context);
      for (const [i, q] of jobs.entries()) {
        let c;
        // Painted again while a picture it first asked for loads (the Lab's tiles settle the same way).
        for (let n = -1; n !== pending.length; ) {
          n = pending.length;
          await Promise.all(pending);
          c = paintNode(context.BraidTerrainArt, context.BraidClimate, T, q);
          await Promise.all(pending);
        }
        const want = c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
          got = fs.readFileSync(path.join(tmp, 'out' + (i + 1) + '.rgba'));
        assert.equal(got.length, want.length, 'tile size ' + JSON.stringify(q));
        let sum = 0,
          far = 0;
        for (let k = 0; k < want.length; k++) {
          const d = Math.abs(want[k] - got[k]);
          sum += d;
          if (d > 40) far++;
        }
        const mean = sum / want.length;
        if (process.env.DUMP) {
          // DUMP=dir: both pictures as PNGs, to look at a difference.
          const g = createCanvas(c.width, c.height),
            data = g.getContext('2d').createImageData(c.width, c.height);
          data.data.set(got);
          g.getContext('2d').putImageData(data, 0, 0);
          const stem = path.join(process.env.DUMP, opts.scenario + '-' + i);
          fs.writeFileSync(stem + '-native.png', g.toBuffer('image/png'));
          fs.writeFileSync(stem + '-browser.png', c.toBuffer('image/png'));
        }
        console.log(
          opts.scenario,
          JSON.stringify(q),
          'mean difference',
          mean.toFixed(2),
          'channels off by >40:',
          ((100 * far) / want.length).toFixed(3) + '%'
        );
        // Sub-pixel edges and the foliage's fine grain differ by a few levels; anything missing or misplaced is far more.
        assert.ok(mean < 2.5 && far / want.length < 0.01, 'native paint differs from the browser canvas');
      }
      console.log(log.trim());
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
