/* The troop trucks (braid/sprites/trucks: trucks.webp and trucks.json, made by tools/sprite-baker/truck.mjs from main's
   truck and the seated takes), packed for trucks.lua: data/trucks.png at the game's sprite scale, and data/trucks.json,
   with the benches' seats from braid/trucks.js (the rules' own numbers, so the men sit where the battle put them).
   Everything stays in metres from the truck's middle, x right and y forward; only the frames' rects are px. */
const fs = require('node:fs');
const path = require('node:path');
const { png } = require('../terrain-bake/png.js');
const readback = require('./pixel-readback.cjs');
const Trucks = require('../../braid/trucks.js');
const { weather } = require('./truck-weather.cjs');
const dir = path.resolve(__dirname, '../../braid/sprites/trucks');

async function sourcePixels() {
  const file = path.join(dir, 'trucks.webp');
  const raw = require('./webp-sheet.cjs').decode(file);
  if (raw) {
    const bytes = readback(raw, { webp: true });
    return {
      width: raw.width,
      height: raw.height,
      pixels: new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.length)
    };
  }
  // Preserve the locked decoder on hosts without Pillow WebP.
  const { createCanvas, loadImage } = require('@napi-rs/canvas');
  const image = await loadImage(fs.readFileSync(file));
  const { width, height } = image;
  const g = createCanvas(width, height).getContext('2d');
  g.drawImage(image, 0, 0);
  return { width, height, pixels: g.getImageData(0, 0, width, height).data };
}

// Wear and dust are authored in straight RGBA. Store once, then truncate
// each 2-by-2 average in premultiplied space, including the second mip.
function encode({ width, height, pixels }, scale) {
  if (
    ![1, 0.5, 0.25].includes(scale) ||
    !Number.isInteger(width * scale) ||
    !Number.isInteger(height * scale)
  )
    throw Error('Invalid truck sheet scale');
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha !== 255) for (let k = i; k < i + 3; k++) pixels[k] = Math.round((pixels[k] * alpha) / 255);
  }
  for (let level = 1; level > scale; level /= 2) {
    let dst = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const a = (y * width + x) * 4,
          b = a + width * 4;
        for (let k = 0; k < 4; k++)
          pixels[dst++] = (pixels[a + k] + pixels[a + k + 4] + pixels[b + k] + pixels[b + k + 4]) >> 2;
      }
    }
    pixels = pixels.subarray(0, dst);
    width /= 2;
    height /= 2;
  }
  return png(width, height, readback({ rgba: pixels }, { premultiplied: true }), 4, {
    adaptive: true,
    level: 8
  });
}

async function pack(write, scale = 0.5) {
  const art = JSON.parse(fs.readFileSync(path.join(dir, 'trucks.json'), 'utf8'));
  const sheet = await sourcePixels();
  if (sheet.width !== art.width || sheet.height !== art.height) throw Error('Truck sheet dimensions changed');
  weather(sheet, art.frames);
  const frames = {};
  for (const [name, f] of Object.entries(art.frames))
    frames[name] = {
      centre: f.centre,
      size: f.size,
      rects: f.rects.map(r => r.map(v => Math.round(v * scale)))
    };
  write('data/trucks.png', encode(sheet, scale));
  const data = {
    png: '/data/trucks.png',
    length: art.length,
    axles: art.axles,
    // right, forward (m from its middle) and facing (radians clockwise from its own heading)
    seats: Trucks.SEATS.map(s => s.map(v => Math.round(v * 1000) / 1000)),
    frames
  };
  write('data/trucks.json', JSON.stringify(data));
  return data;
}
module.exports = { pack, sourcePixels };
