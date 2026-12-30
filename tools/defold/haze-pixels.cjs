// Bake the two 320 x 160 weather patches, in the same order as the shared
// cloud pattern. Keep premultiplied bytes between clouds, including the
// reference's 8 x 8 ordered dithering of colour (never alpha).
const readback = require('./pixel-readback.cjs');
const f = Math.fround;
const tint = hex => [1, 3, 5, 7].map(i => f(parseInt(hex.slice(i, i + 2), 16) / 255));
function dither(x, y) {
  const q = x ^ y;
  const rank = (q & 1) * 32 + (x & 1) * 16 + (q & 2) * 4 + (x & 2) * 2 + (q & 4) / 2 + (x & 4) / 4;
  return f(((rank - 31.5) / 64) * f(1 / 255));
}

module.exports = function hazePixels(climate) {
  const rgba = new Uint8ClampedArray(320 * 160 * 4);
  climate.hazeClouds((x, y, radius, center, edge) => {
    const start = tint(center),
      delta = tint(edge).map((n, k) => f(n - start[k]));
    const scale = f(1 / radius);
    const ox = f(f(x) * scale),
      oy = f(f(y) * scale);
    for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(160, y + radius); j++) {
      const dy = f((j + 0.5) * scale - oy);
      for (let i = Math.max(0, Math.floor(x - radius)); i < Math.min(320, x + radius); i++) {
        const dx = f((i + 0.5) * scale - ox);
        const t = f(Math.sqrt(f(f(dx * dx) + f(dy * dy))));
        if (t >= 1) continue;
        const a = f(start[3] + delta[3] * t);
        const inverse = f(1 - a),
          noise = dither(i, j);
        const at = (j * 320 + i) * 4;
        for (let k = 0; k < 4; k++) {
          let src = a;
          if (k !== 3) {
            const color = f(start[k] + delta[k] * t);
            src = Math.max(0, Math.min(a, f(f(color * a) + noise)));
          }
          const dst = f(rgba[at + k] / 255);
          rgba[at + k] = f(f(src + f(dst * inverse)) * 255);
        }
      }
    }
  });
  return readback({ rgba }, { premultiplied: true });
};
module.exports.dither = dither;
