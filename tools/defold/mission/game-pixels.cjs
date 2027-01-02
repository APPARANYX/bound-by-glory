// Use the shipped paint worker and unchanged WebPs. Only substitute the host
// services. Compare lossless encodings in the same process, never across OSes.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { createCanvas, loadImage, DOMMatrix, Path2D } = require('@napi-rs/canvas');

function OffscreenCanvas(w, h) {
  const canvas = createCanvas(w, h);
  canvas.convertToBlob = undefined;
  return canvas;
}
function host(errors) {
  return {
    URLSearchParams,
    async fetch(url) {
      const file = path.basename(url.pathname);
      const dir =
        file.startsWith('shore-') || file === 'higgins.webp'
          ? '../road/field/units'
          : '../../../braid/sprites/terrain';
      const local = path.resolve(__dirname, dir, file);
      if (!fs.existsSync(local)) errors.push(file);
      return { ok: true, blob: () => fs.readFileSync(local) };
    },
    async createImageBitmap(bytes) {
      const image = await loadImage(bytes);
      image.close = () => {};
      return image;
    }
  };
}

module.exports = async function render(source, options) {
  const errors = [];
  const self = host(errors);
  const messages = [];
  const make = vm.compileFunction('return ' + source, [
    'self',
    'OffscreenCanvas',
    'DOMMatrix',
    'Path2D',
    'console'
  ])(self, OffscreenCanvas, DOMMatrix, Path2D, {
    warn: s => errors.push(s),
    log: (...args) => messages.push(args)
  });
  const tick = make(JSON.stringify({ ...options, __paint: true, __base: 'https://local.invalid/' }));
  async function request(q) {
    for (let n = 0; n < 300; n++) {
      const response = JSON.parse(tick.paint(JSON.stringify(q)));
      assert.deepEqual(errors, []);
      if (response.url) {
        const png = Buffer.from(response.url.split(',')[1], 'base64');
        assert(png.length > 1000, 'empty ' + JSON.stringify(q));
        return createHash('sha256').update(png).digest('hex');
      }
      assert(response.need);
      await new Promise(done => setTimeout(done, 15));
    }
    throw Error('No paint reply for ' + JSON.stringify(q));
  }
  const images = [];
  for (const layer of ['ground', 'over', 'tops'])
    images.push(await request({ overview: 1.024, px: 512, layer }));
  images.push(await request({ L: 8, tx: 3, tz: 3, layer: 'ground' }));
  const receipt = messages.find(([name, role]) => name === 'BRAID U1' && role === 'paint');
  if (options.sharedGameView === '1') assert.equal(JSON.parse(receipt[2]).mode, 'shared');
  else assert(!receipt);
  return images;
};

// Use identical bitmap decode and premultiplication on both sides of the
// comparison. Drawing a native Image directly can resample WebPs differently.
module.exports.workerImage = function () {
  const source = fs.readFileSync(path.join(__dirname, '../web-canvas.js'), 'utf8');
  return vm.compileFunction(source + '\nreturn workerCanvasHost("https://local.invalid/").Image;', [
    'self',
    'OffscreenCanvas'
  ])(host([]), OffscreenCanvas);
};
