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
  const width = 1744,
    height = 2048,
    out = Buffer.alloc(width * height * 4);
  function place(x, y, w, rgba) {
    const row = w * 4;
    for (let i = 0; i < rgba.length; i += row) rgba.copy(out, (y++ * width + x) * 4, i, i + row);
  }
  function fill(x, y, w, h, value) {
    for (let j = 0; j < h; j++) {
      const start = ((y + j) * width + x) * 4;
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
  // Fold the four 608-wide rows into two bands below the damage charts.
  const sites = straight(await pixels('terrain/aa-sites', 608, 608));
  const stride = 608 * 152 * 4;
  for (let row = 0; row < 4; row++) {
    const band = sites.subarray(row * stride, (row + 1) * stride);
    place((row % 2) * 608, 1744 + Math.floor(row / 2) * 152, 608, band);
  }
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
  // One padded canvas bag in the unused band below the burst frames.
  const bag = require('./read-png.cjs')(require('node:fs').readFileSync(require.resolve('./satchel.png')));
  if (!bag || bag.width !== 208 || bag.height !== 128) throw Error('Invalid satchel artwork');
  fill(1032, 872, 224, 144, 0);
  place(1040, 880, 208, bag.rgba);
  // Thin smoke from the existing destruction sheet. Keep the gutter clear at all zooms.
  fill(1256, 872, 144, 144, 0);
  place(1264, 880, 128, straight(halfCell(bursts, 15)));
  // Two lit smoke volumes in the white padding beside the thin trail.
  const clouds = require('./air-blast-atlas.cjs')(true);
  // filter expects premultiplied input. Only the first two 256 px cells are populated.
  for (let p = 0; p < 1024 * 256 * 4; p += 4) {
    const a = clouds[p + 3] / 255;
    for (let k = 0; k < 3; k++) clouds[p + k] = Math.round(clouds[p + k] * a);
  }
  for (const [i, x] of [1408, 1552].entries()) {
    fill(x - 8, 872, 144, 144, 0);
    place(x, 880, 128, filter(clouds, 1024, taps(i * 256, x, 256, 128, true), taps(0, 880, 256, 128, false)));
  }
  // Reuse the empty former AA slot above the hand sheet and the tail beside the new AA rows.
  const crew = require('./read-png.cjs')(
    require('node:fs').readFileSync(require.resolve('./crew-art/crew.png'))
  );
  if (!crew || crew.width !== 528 || crew.height !== 640) throw Error('Invalid crew sheet');
  for (let y = 0; y < 336; y++) {
    const start = y * crew.width * 4;
    place(1360, 4 + y, 336, crew.rgba.subarray(start, start + 336 * 4));
  }
  place(1216, 1744, crew.width, crew.rgba.subarray(336 * crew.width * 4));
  return png(width, height, out, 4, { adaptive: true, level: 6 });
};
