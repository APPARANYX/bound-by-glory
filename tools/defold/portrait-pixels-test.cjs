// Optional paired control for the real stock portraits and editor previews.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

function moduleFor(dir) {
  const src = ['whiskers', 'uniform', 'roster', 'ears', 'hair', 'face']
    .map(id =>
      fs.readFileSync(
        path.join(['face', 'whiskers'].includes(id) ? dir : __dirname, 'field-' + id + '.js'),
        'utf8'
      )
    )
    .join('\n');
  return vm.runInThisContext('(function(){' + src + '\nreturn {cleanFace,faceRenderer};})()');
}
async function run(dir) {
  const sheets = await Promise.all(
    ['faces', 'women', 'armies', 'german', 'british', 'soviet'].map(id =>
      loadImage(path.join(__dirname, 'field-' + id + '.webp'))
    )
  );
  const candidate = moduleFor(__dirname);
  const control = moduleFor(dir);
  let count = 0,
    pads = 0;
  const render = candidate.faceRenderer(sheets, () => {
    pads++;
    return createCanvas(1, 1);
  });
  const reference = control.faceRenderer(sheets, () => createCanvas(1, 1));
  for (const size of [512, 112, 320]) {
    const a = createCanvas(size, size),
      b = createCanvas(size, size);
    for (let origin = 0; origin <= 4; origin++) {
      for (let head = 0; head < 12; head++) {
        const face = {
          origin,
          uniform: origin,
          head,
          hair: (head + origin) % 6,
          tint: 3,
          skinDelta: 7,
          shape: 2,
          eyes: 3,
          chin: 80
        };
        for (const beard of head === 0 ? [0, 1, 2, 3, 4, 0] : [head % 5]) {
          const input = { ...face, beard };
          const s = candidate.cleanFace(input);
          assert.deepEqual(s, control.cleanFace(input));
          const key = JSON.stringify(s);
          render(a, s);
          reference(b, s);
          assert.equal(JSON.stringify(s), key);
          const pixels = c => Buffer.from(c.getContext('2d').getImageData(0, 0, size, size).data);
          assert(pixels(a).equals(pixels(b)), size + ' ' + key);
          count++;
        }
      }
    }
    assert.equal(pads, size === 512 ? 1 : 2);
    console.log(count, 'portrait frames matched through size', size);
  }
}
run(process.argv[2]).catch(e => {
  console.error(e);
  process.exitCode = 1;
});
