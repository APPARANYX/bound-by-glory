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

const qjs = process.env.QJS_SRC;
if (!qjs) {
  console.log('canvas-test: set QJS_SRC to a QuickJS 2025-09-13 tree with lib/x86_64-linux/libbraidqjs.a');
  process.exit(0);
}
const root = path.resolve(__dirname, '../../braid');
const opts = { scenario: 'village', seed: 7, destruction: true, trueFlight: true };
const jobs = [
  { layer: 'ground', L: 16, tx: 7, tz: 3 },
  { layer: 'over', L: 16, tx: 7, tz: 3 },
  { layer: 'ground', L: 32, tx: 16, tz: 7 },
  { layer: 'ground', overview: 2 },
  { layer: 'over', overview: 2 }
];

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
    fs.writeFileSync(path.join(tmp, 'bundle.js'), bundle(opts, { sheets, atlases }));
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
    const log = execFileSync(
      exe,
      jobs.map(j => JSON.stringify(j)),
      { cwd: tmp, encoding: 'utf8' }
    );
    // The same painter in Node, as export.cjs bakes the map.
    const b = createBattle(opts),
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
      location: { search: '?terrainArt=normandy' }
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'terrain-art.js'), 'utf8'), context);
    await Promise.all(pending);
    for (const [i, q] of jobs.entries()) {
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
      context.BraidTerrainArt.paintRegion(
        c.getContext('2d'),
        xy,
        L,
        region,
        T.features,
        T.roads,
        c.width,
        c.height,
        q.layer,
        T.scenery
      );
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
      console.log(
        JSON.stringify(q),
        'mean difference',
        mean.toFixed(2),
        'channels off by >40:',
        ((100 * far) / want.length).toFixed(3) + '%'
      );
      assert.ok(mean < 2 && far / want.length < 0.005, 'native paint differs from the browser canvas');
    }
    console.log(log.trim());
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
