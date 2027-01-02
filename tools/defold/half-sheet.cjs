// Pack centred 2:1 WebP cells. The decoder premultiplies by truncating
// before filtering. Convert back to straight RGBA only after reduction.
const { png } = require('../terrain-bake/png.js');
const readback = require('./pixel-readback.cjs');
const stored = new Uint8Array(65536);
for (let alpha = 1; alpha <= 255; alpha++)
  for (let c = 0; c < 256; c++) stored[(alpha << 8) + c] = (c * alpha) / 255;

module.exports = function halfSheet({ width, height, rgba, premultiplied }, frames, cell, cols) {
  const w = cols * cell;
  const h = Math.ceil(frames.length / cols) * cell;
  const out = Buffer.alloc(w * h * 4);
  for (const [k, [x, y, sw, sh]] of frames.entries()) {
    const left = (k % cols) * cell + (2 * cell - sw) / 4;
    const top = Math.floor(k / cols) * cell + (2 * cell - sh) / 4;
    if (
      ![x, y, left, top].every(Number.isInteger) ||
      x < 0 ||
      y < 0 ||
      x + sw > width ||
      y + sh > height ||
      sw <= 0 ||
      sh <= 0 ||
      sw > 2 * cell ||
      sh > 2 * cell
    )
      throw Error('Invalid half-size frame ' + k);
    for (let j = 0; j < sh; j += 2) {
      let src = ((y + j) * width + x) * 4;
      let dst = ((top + j / 2) * w + left) * 4;
      for (let i = 0; i < sw; i += 2, src += 8, dst += 4) {
        const row = src + width * 4;
        const a = rgba[src + 3],
          b = rgba[src + 7],
          c = rgba[row + 3],
          d = rgba[row + 7];
        const alpha = (a + b + c + d) >> 2;
        if (!alpha) continue;
        out[dst + 3] = alpha;
        for (let n = 0; n < 3; n++) {
          out[dst + n] = premultiplied
            ? (rgba[src + n] + rgba[src + 4 + n] + rgba[row + n] + rgba[row + 4 + n]) >> 2
            : (stored[(a << 8) + rgba[src + n]] +
                stored[(b << 8) + rgba[src + 4 + n]] +
                stored[(c << 8) + rgba[row + n]] +
                stored[(d << 8) + rgba[row + 4 + n]]) >>
              2;
        }
      }
    }
  }
  return png(w, h, readback({ rgba: out, opaque: false }, { premultiplied: true }), 4);
};
