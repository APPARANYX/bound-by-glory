// Pack the fixed Defold effects sheet in straight RGBA.
const path = require('node:path');
const { pixels: decode, straight, filter, taps } = require('./sheet-filter.cjs');
const readback = require('./pixel-readback.cjs');
const haze = require('./haze-pixels.cjs');
const { png } = require('../terrain-bake/png.js');

function pixels(name, width, height) {
  return decode(path.join(__dirname, '../../braid/sprites', name + '.webp'), width, height);
}

// Isolate one 256-square source cell before the 96-square filter so that
// partial coverage never leaks in from the next sprite.
function halfCell(data, cell) {
  const out = Buffer.allocUnsafe(128 * 128 * 4);
  const start = (Math.floor(cell / 8) * 256 * 2048 + (cell % 8) * 256) * 4;
  let dst = 0;
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const a = start + (y * 2048 + x) * 4,
        b = a + 2048 * 4;
      for (let k = 0; k < 4; k++)
        out[dst++] = (data[a + k] + data[a + k + 4] + data[b + k] + data[b + k + 4]) >> 2;
    }
  }
  return out;
}

module.exports = async function atlas(settings) {
  const side = 1744,
    out = Buffer.alloc(side * side * 4);
  function place(x, y, width, rgba) {
    const row = width * 4;
    for (let i = 0; i < rgba.length; i += row) rgba.copy(out, (y++ * side + x) * 4, i, i + row);
  }
  function fill(x, y, w, h, value) {
    for (let j = 0; j < h; j++) {
      const start = ((y + j) * side + x) * 4;
      out.fill(value, start, start + w * 4);
    }
  }
  place(0, 0, 1024, straight(await pixels('terrain/combat-decals', 1024, 1024)));
  const damage = straight(await pixels('terrain/normandy-damage', 720, 720));
  place(0, 1024, 720, damage);
  const winter = new Uint8ClampedArray(damage);
  settings('clear').seasonalPixels(winter, 720, false);
  place(720, 1024, 720, readback({ rgba: winter }));
  fill(1024, 0, 720, 1024, 255);
  place(1024, 0, 320, haze(settings('mist')));
  place(1024, 160, 320, haze(settings('storm')));
  place(1360, 4, 336, straight(await pixels('terrain/aa-sites', 336, 336)));
  // Eight-pixel bleed and a white sample inside the central gutter.
  fill(1056, 344, 656, 336, 0);
  place(1064, 352, 640, straight(await pixels('grenades/hand', 640, 320)));
  fill(1368, 496, 32, 32, 255);
  const bursts = await pixels('destruction/destruction', 2048, 2048);
  place(
    1024,
    720,
    576,
    filter(bursts, 2048, taps(0, 1024, 1024, 576, true), taps(256, 720, 256, 144, false))
  );
  for (let i = 0; i < 18; i++) {
    const x = 1448 + (i % 3) * 96,
      y = 1032 + Math.floor(i / 3) * 96;
    place(
      x,
      y,
      96,
      filter(halfCell(bursts, 30 + i), 128, taps(0, x, 128, 96, true), taps(0, y, 128, 96, false))
    );
  }
  return png(side, side, out, 4, { adaptive: true, level: 6 });
};
