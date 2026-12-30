// Decode a role in atlas order. Drain one frame sheet at a time so a role
// with hundreds of clips cannot retain all its source pixels at once.
const path = require('node:path');
const { spawn } = require('node:child_process');

const readback = require('./pixel-readback.cjs');

async function* decoded(dir, clips) {
  const child = spawn('python3', [path.join(__dirname, 'clip-bounds.py'), dir, '--pixels'], {
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const done = new Promise(resolve => {
    child.on('error', resolve);
    child.on('close', resolve);
  });
  const stream = child.stdout[Symbol.asyncIterator]();
  let buffer = Buffer.alloc(0);
  async function read(size) {
    const bytes = Buffer.allocUnsafe(size);
    let pos = 0;
    while (pos < size) {
      if (!buffer.length) {
        const chunk = await stream.next();
        if (chunk.done) {
          if (!pos) return null;
          throw Error('Truncated role data');
        }
        buffer = chunk.value;
      }
      const n = buffer.copy(bytes, pos, 0, Math.min(buffer.length, size - pos));
      buffer = buffer.subarray(n);
      pos += n;
    }
    return bytes;
  }
  try {
    for (const [index, clip] of clips.entries()) {
      const next = await read(4);
      if (!next) {
        const code = await done;
        if (!index && (code === 78 || code?.code === 'ENOENT')) {
          for (const clip of clips) yield { clip };
          return;
        }
        throw Error('Missing role data for ' + clip.file + ' (' + code + ')');
      }
      const size = next.readUInt32LE();
      if (!size || size > 1048576) throw Error('Bad role header');
      const header = await read(size);
      if (!header) throw Error('Missing role header');
      const { file, width, height, boxes } = JSON.parse(header);
      if (
        file !== clip.file ||
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width <= 0 ||
        height <= 0 ||
        width * height > 33554432
      )
        throw Error('Bad role image ' + file);
      const rgba = await read(width * height * 4);
      if (!rgba) throw Error('Missing role pixels ' + file);
      yield { clip, boxes, image: { width, height, rgba } };
    }
    if (buffer.length || !(await stream.next()).done || (await done) !== 0)
      throw Error('Unexpected role output');
  } finally {
    if (child.exitCode === null) child.kill();
  }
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

function rolePixels({ width, rgba }, rects, crop, cell, cols) {
  const w = cols * cell,
    h = Math.ceil(rects.length / cols) * cell;
  const out = Buffer.alloc(w * h * 4);
  for (const [n, [x, y, size]] of rects.entries()) {
    const pad = (size - crop) / 2;
    const left = (n % cols) * cell,
      top = Math.floor(n / cols) * cell;
    const xs = taps(x + pad, left, crop, cell, true);
    const ys = taps(y + pad, top, crop, cell, false);
    for (let j = 0; j < cell; j++) {
      let dst = ((top + j) * w + left) * 4;
      const row = (ys[j] >> 4) * width;
      const dy = ys[j] & 15;
      for (let i = 0; i < cell; i++, dst += 4) {
        const dx = xs[i] & 15;
        const a = (row + (xs[i] >> 4)) * 4,
          b = dy ? a + width * 4 : a;
        const right = dx ? 4 : 0;
        const p = rgba[a + 3],
          q = rgba[a + right + 3],
          r = rgba[b + 3],
          s = rgba[b + right + 3];
        const tl = (16 - dx) * (16 - dy),
          tr = dx * (16 - dy),
          bl = (16 - dx) * dy,
          br = dx * dy;
        const alpha = (tl * p + tr * q + bl * r + br * s) >> 8;
        if (!alpha) continue;
        out[dst + 3] = alpha;
        for (let k = 0; k < 3; k++) {
          out[dst + k] =
            (tl * Math.floor((rgba[a + k] * p) / 255) +
              tr * Math.floor((rgba[a + k + right] * q) / 255) +
              bl * Math.floor((rgba[b + k] * r) / 255) +
              br * Math.floor((rgba[b + k + right] * s) / 255)) >>
            8;
        }
      }
    }
  }
  return { width: w, height: h, rgba: readback({ rgba: out }, { premultiplied: true }) };
}
module.exports = { decoded, rolePixels };
