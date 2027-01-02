/* Minimal PNG writer (RGB8 / RGBA8). No dependencies. */
const zlib = require('zlib');
const T = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(b) {
  let c = -1;
  for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const l = Buffer.alloc(4);
  l.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(td));
  return Buffer.concat([l, td, c]);
}
function png(w, h, px, ch, { average = false, adaptive = false, level = 9 } = {}) {
  ch = ch || 3;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = ch === 4 ? 6 : 2;
  const stride = w * ch,
    raw = Buffer.alloc((stride + 1) * h);
  if (!adaptive && !average)
    for (let y = 0; y < h; y++) {
      raw[y * (stride + 1)] = 0;
      Buffer.from(px.buffer, px.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
    }
  // For mixed sheets (opaque panels beside small translucent sprites)
  // choose the least absolute signed residual per row. Keep only one row
  // of each candidate. Predict from unfiltered bytes, including at x=0.
  if (adaptive) {
    const rows = Array.from({ length: 5 }, () => Buffer.allocUnsafe(stride));
    for (let y = 0; y < h; y++) {
      const scores = [0, 0, 0, 0, 0];
      for (let x = 0; x < stride; x++) {
        const i = y * stride + x;
        const a = x >= ch ? px[i - ch] : 0,
          b = y ? px[i - stride] : 0,
          c = y && x >= ch ? px[i - stride - ch] : 0;
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c);
        const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        rows[0][x] = px[i];
        rows[1][x] = px[i] - a;
        rows[2][x] = px[i] - b;
        rows[3][x] = px[i] - ((a + b) >> 1);
        rows[4][x] = px[i] - paeth;
        for (let k = 0; k < 5; k++) {
          const byte = rows[k][x];
          scores[k] += Math.min(byte, 256 - byte);
        }
      }
      const best = scores.indexOf(Math.min(...scores));
      const row = y * (stride + 1);
      raw[row] = best;
      rows[best].copy(raw, row + 1);
    }
  }
  // Opt in for large RGBA atlases. PNG filter 3 predicts each byte from
  // the original left and upper samples. Keep unfiltered output by default.
  else if (average) {
    for (let y = 0; y < h; y++) {
      const row = y * (stride + 1);
      raw[row] = 3;
      for (let x = 0; x < stride; x++) {
        const i = y * stride + x;
        const left = x >= ch ? px[i - ch] : 0;
        const up = y ? px[i - stride] : 0;
        raw[row + 1 + x] = px[i] - ((left + up) >> 1);
      }
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
module.exports = { png };
