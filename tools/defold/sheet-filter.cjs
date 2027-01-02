// Shared WebP input and fixed-point sampling for the offline packers.
const fs = require('node:fs');
const { decode } = require('./webp-sheet.cjs');
const readback = require('./pixel-readback.cjs');

// Exact-size sheets and truck weathering take straight RGBA. Undo
// premultiplication exactly once, including on Node-only hosts.
async function straightSheet(file) {
  const image = decode(file) || (await nativePixels(file));
  const rgba = image.premultiplied ? straight(image.rgba) : readback(image, { webp: true });
  return { width: image.width, height: image.height, rgba };
}

async function wholeSheet(file) {
  const { width, height, rgba } = await straightSheet(file);
  const { png } = require('../terrain-bake/png.js');
  return { width, height, bytes: png(width, height, rgba, 4, { average: true }) };
}

async function pixels(file, width, height, source = decode(file)) {
  if (source) {
    if (source.width !== width || source.height !== height) throw Error('Unexpected size for ' + file);
    const data = source.rgba;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 255) continue;
      for (let k = 0; k < 3; k++) data[i + k] = Math.floor((data[i + k] * a) / 255);
    }
    return data;
  }
  const fallback = await nativePixels(file);
  if (fallback.width !== width || fallback.height !== height) throw Error('Unexpected size for ' + file);
  return fallback.rgba;
}

// Node-only hosts use one native surface for WebP decoding. Keep the
// original stored bytes for the shared crop and packing code.
async function nativePixels(file) {
  const { loadImage, createCanvas } = require('@napi-rs/canvas');
  const image = await loadImage(fs.readFileSync(file));
  const { width, height } = image;
  const c = createCanvas(width, height);
  c.getContext('2d').drawImage(image, 0, 0);
  const rgba = Buffer.from(c.data());
  c.width = c.height = 1;
  return { width, height, rgba, premultiplied: true };
}

const straight = rgba => readback({ rgba }, { premultiplied: true });

function filter(data, stride, xs, ys) {
  const rgba = Buffer.allocUnsafe(xs.length * ys.length * 4);
  let dst = 0;
  for (const y of ys) {
    const dy = y & 15,
      row = (y >> 4) * stride;
    for (const x of xs) {
      const dx = x & 15,
        a = (row + (x >> 4)) * 4,
        b = a + stride * 4;
      for (let k = 0; k < 4; k++) {
        const top = data[a + k] * (16 - dx) + data[a + 4 + k] * dx;
        const bottom = data[b + k] * (16 - dx) + data[b + 4 + k] * dx;
        rgba[dst++] = (top * (16 - dy) + bottom * dy) >> 8;
      }
    }
  }
  return straight(rgba);
}

// The reference filter uses four fractional bits. Invert the float32 crop
// transform in destination space before advancing along each scanline.
const f = Math.fround;
function taps(src, dest, crop, cell, horizontal) {
  const scale = f(cell / crop),
    step = f(1 / scale);
  const offset = f(-f(dest - f(src * scale)) * step);
  const at = i => f(f((dest + i + 0.5) * step) + offset) - 0.5;
  const result = new Int32Array(cell);
  for (let i = 0; i < cell; i++) {
    // The original horizontal filter starts a new 127-pixel span with
    // a fresh float32 origin. Vertical positions are mapped row by row.
    const first = i - (i % 127);
    const p = horizontal ? at(first) + (i - first) * step : at(i);
    result[i] = Math.floor(p * 16);
  }
  return result;
}

function fineTaps(size, cell) {
  const step = f(1 / f(cell / size));
  const taps = new Int32Array(cell);
  for (let i = 0; i < cell; i++) taps[i] = Math.floor(f(f((i + 0.5) * step) * 65536 + 0.5)) - 32768;
  return taps;
}

// Reduce the whole premultiplied sheet in place. Frame boundaries must
// be integral at every level. Keep the truncation after each step.
function reduceSheet(pixels, width, height, scale) {
  if (
    pixels.length !== width * height * 4 ||
    !Number.isInteger(width * scale) ||
    !Number.isInteger(height * scale) ||
    !(scale > 0 && scale <= 1 && Number.isInteger(Math.log2(scale)))
  )
    throw Error('Invalid grid reduction');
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
  return pixels;
}

module.exports = {
  nativePixels,
  straightSheet,
  wholeSheet,
  pixels,
  straight,
  reduceSheet,
  filter,
  taps,
  fineTaps
};
