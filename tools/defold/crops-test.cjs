// The moving wheat and tall grass (crops.lua, fx/crop.vp): the picture of where they grow (terrain-art.js cropMask)
// against the stalks the Lab itself strokes (drawCrops) over a whole map, and none of either on an authored map.
// LAB=view.json (what crops.lua drew: now, x, z, w, h, css, men) BASE=picture OUT=file: the Lab's stalks drawn over
// that picture, to compare with the game's own.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCanvas, loadImage, Image } = require('@napi-rs/canvas');
const { createBattle } = require('../../braid/world.js');
const { scenarios } = require('./export.cjs');

const root = path.resolve(__dirname, '../../braid');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

async function lab(scenario) {
  const T = createBattle({ ...scenarios().get(scenario), scenario, seed: 7 }).terrain,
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
    location: { search: '?terrainArt=normandy&detail=full&scenario=' + scenario },
    URLSearchParams
  };
  vm.runInNewContext(read('climate.js') + '\n;\n' + read('terrain-art.js'), context);
  for (let n = -1; n !== pending.length; ) {
    n = pending.length;
    await Promise.all(pending);
  }
  return { Art: context.BraidTerrainArt, T };
}
const px = T => 2 ** Math.ceil(Math.log2(T.size));
function mask(Art, T) {
  const c = createCanvas(px(T), px(T)),
    g = c.getContext('2d');
  Art.cropMask(g, T, px(T));
  const data = g.getImageData(0, 0, px(T), px(T)).data;
  const runs = Art.cropRuns(T, px(T));
  const raw = Buffer.alloc(data.length);
  for (let i = 0; i < runs.length; i += 2) {
    const at = runs[i],
      count = runs[i + 1];
    assert(Math.abs(count) <= 128 && count !== 0);
    for (let j = 0; j < Math.abs(count); j++) {
      const dst = 4 * ((px(T) - 1 - Math.floor(at / px(T))) * px(T) + (at % px(T)) + j);
      raw[dst + (count > 0 ? 0 : 1)] = 255;
      raw[dst + 3] = 255;
    }
  }
  assert(raw.equals(Buffer.from(data)), 'Crop rows must cover exactly the source mask');
  // Rows from the bottom, as the game's texture.
  return (x, z) => {
    const i = ((px(T) - 1 - Math.floor(z)) * px(T) + Math.floor(x)) * 4;
    return data[i + 3] < 128 ? 0 : data[i] > 128 ? 2 : 1;
  };
}
// Where drawCrops strokes its stalks: [x, z, grain?] in metres.
function stalks(Art, T, time) {
  const out = [],
    list = [];
  const g = {
    save() {},
    restore() {},
    rect() {},
    clip() {},
    arc() {},
    ellipse() {},
    fill() {},
    fillRect() {},
    beginPath: () => (list.length = 0),
    moveTo: (x, y) => list.push([x, y]),
    lineTo() {},
    stroke() {
      if (this.strokeStyle.startsWith('rgba(45,41,15')) this.last = list.slice();
      else
        for (const p of this.last.splice(0))
          out.push([p[0], T.size - p[1], this.strokeStyle !== 'rgba(196,195,106,.42)']);
    }
  };
  const view = { x0: 0, z1: T.size, w: T.size, h: T.size, ppm: 1, cropArea: 1 };
  // A picture of a px a metre, though it only draws from 6 up.
  Object.defineProperty(view, 'ppm', { get: (n => () => (n++ ? 1 : 6))(0) });
  Art.drawCrops(g, (x, z) => [x, T.size - z], view, T, [], time);
  return out;
}

(async () => {
  if (process.env.LAB) {
    const v = JSON.parse(fs.readFileSync(process.env.LAB, 'utf8')),
      { Art, T } = await lab(process.env.SCENARIO || 'meeting'),
      base = await loadImage(process.env.BASE),
      c = createCanvas(base.width, base.height),
      g = c.getContext('2d'),
      k = v.dev / v.css;
    g.drawImage(base, 0, 0);
    g.scale(k, k);
    const view = { x0: v.x - v.w / 2, z1: v.z + v.h / 2, w: v.w * v.css, h: v.h * v.css, ppm: v.css };
    const men = v.men.map(([x, z]) => ({ pose: { x, z }, made: 1 }));
    Art.drawCrops(g, (x, z) => [(x - view.x0) * v.css, (view.z1 - z) * v.css], view, T, men, v.now);
    fs.writeFileSync(process.env.OUT, c.toBuffer('image/png'));
    return;
  }
  require('./crop-buffer-test.cjs');
  for (const scenario of ['meeting', 'trench']) {
    const { Art, T } = await lab(scenario),
      at = mask(Art, T),
      drawn = stalks(Art, T, 3);
    let wrong = 0;
    for (const [x, z, grain] of drawn) if (at(x, z) !== (grain ? 2 : 1)) wrong++;
    assert.ok(drawn.length > 10000, scenario + ': the Lab strokes stalks');
    // (The mask is whole metres; a plot's last stalks may lean a few cm past it.)
    assert.ok(
      wrong < drawn.length * 0.004,
      `${scenario}: ${wrong} of ${drawn.length} stalks off the picture`
    );
    // And nothing grows in the picture where the Lab has none: every marked metre has its stalks near.
    const seen = new Set(drawn.map(([x, z]) => Math.floor(x) * 4096 + Math.floor(z)));
    let bare = 0,
      marked = 0;
    for (let x = 0; x < T.size; x++)
      for (let z = 0; z < T.size; z++)
        if (at(x, z)) {
          marked++;
          if (!seen.has(x * 4096 + z)) bare++;
        }
    assert.ok(bare < marked * 0.02, `${scenario}: ${bare} of ${marked} marked metres bare in the Lab`);
    console.log(
      `Crops: ${scenario}, ${drawn.length} of the Lab's stalks, ${wrong} off the picture; ${bare} of ${marked} m² bare`
    );
  }
  const { Art, T } = await lab('port'),
    at = mask(Art, T);
  let any = 0;
  for (let x = 0; x < T.size; x++) for (let z = 0; z < T.size; z++) any += at(x, z);
  assert.equal(any, 0);
  console.log('Crops: none on the port');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
