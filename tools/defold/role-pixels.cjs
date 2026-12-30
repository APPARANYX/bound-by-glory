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

// Filter a frame crop in isolation. Adjacent atlas cells and discarded
// borders never contribute to the quarter-size mip.
function mip({ width, rgba }, x, y, crop) {
  const stride = width * 4,
    size = crop / 2,
    data = Buffer.allocUnsafe(size * size * 4);
  let d = 0;
  for (let j = 0; j < crop; j += 2) {
    for (let i = 0; i < crop; i += 2) {
      const a = ((y + j) * width + x + i) * 4,
        b = a + stride;
      const p = rgba[a + 3],
        q = rgba[a + 7],
        r = rgba[b + 3],
        s = rgba[b + 7];
      for (let k = 0; k < 3; k++)
        data[d++] =
          (Math.floor((rgba[a + k] * p) / 255) +
            Math.floor((rgba[a + 4 + k] * q) / 255) +
            Math.floor((rgba[b + k] * r) / 255) +
            Math.floor((rgba[b + 4 + k] * s) / 255)) >>
          2;
      data[d++] = (p + q + r + s) >> 2;
    }
  }
  return data;
}

// A quarter-size cell is rounded up to an even side. When the mip
// width is twice the output width minus one texel, the reference uses
// 16-bit fractional positions in the local frame. The other reductions
// keep the four-bit atlas taps. Preserve both intermediate roundings.
function fineTaps(size, cell) {
  const step = f(1 / f(cell / size));
  const taps = new Int32Array(cell);
  for (let i = 0; i < cell; i++) taps[i] = Math.floor(f(f((i + 0.5) * step) * 65536 + 0.5)) - 32768;
  return taps;
}

function horizontal(a, b, dx) {
  return (Math.round((a * (65536 - dx) + b * dx) / 256) + 1) >> 1;
}

function quarter(image, rects, crop, cell, cols, out, w) {
  const size = crop / 2;
  const fine = size === 2 * cell - 1 ? fineTaps(size, cell) : null;
  const shift = fine ? 16 : 4,
    mask = (1 << shift) - 1;
  for (const [n, [x, y, P]] of rects.entries()) {
    const pad = (P - crop) / 2,
      data = mip(image, x + pad, y + pad, crop);
    const left = (n % cols) * cell,
      top = Math.floor(n / cols) * cell;
    const xs = fine || taps(0, left, size, cell, true),
      ys = fine || taps(0, top, size, cell, false);
    for (let j = 0; j < cell; j++) {
      let d = ((top + j) * w + left) * 4;
      const dy = ys[j] & mask,
        row = (ys[j] >> shift) * size;
      for (let i = 0; i < cell; i++) {
        const dx = xs[i] & mask;
        const a = (row + (xs[i] >> shift)) * 4,
          b = a + size * 4;
        for (let k = 0; k < 4; k++) {
          if (fine) {
            const first = horizontal(data[a + k], data[a + k + 4], dx);
            const last = horizontal(data[b + k], data[b + k + 4], dx);
            out[d++] = (first + last + Math.round(((last - first) * (dy - 32768)) / 32768) + 128) >> 8;
          } else {
            const first = data[a + k] * (16 - dx) + data[a + k + 4] * dx;
            const last = data[b + k] * (16 - dx) + data[b + k + 4] * dx;
            out[d++] = (first * (16 - dy) + last * dy) >> 8;
          }
        }
      }
    }
  }
}

function rolePixels({ width, rgba }, rects, crop, cell, cols) {
  const w = cols * cell,
    h = Math.ceil(rects.length / cols) * cell;
  const out = Buffer.alloc(w * h * 4);
  if (cell < crop / 2) {
    quarter({ width, rgba }, rects, crop, cell, cols, out, w);
    return { width: w, height: h, rgba: readback({ rgba: out }, { premultiplied: true }) };
  }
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
module.exports = { decoded, rolePixels, taps };
