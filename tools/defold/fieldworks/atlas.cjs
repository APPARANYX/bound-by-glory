// The retained overlay uses the same camp, Norman terrain and village
// rectangles as the offline reference. All coordinates are atlas pixels.
const path = require('node:path');
const { pixels, straight, filter, taps, fineTaps } = require('../sheet-filter.cjs');
const { dither } = require('../haze-pixels.cjs');
const f = Math.fround;

// The odd-height strip first reduces to 607 x 42. Its last pair must
// sample within the crop, never pull a row from the neighbouring art.
function wall(data) {
  const mip = Buffer.allocUnsafe(607 * 42 * 4);
  let dst = 0;
  for (const y of fineTaps(83, 42)) {
    const dy = (y & 65535) - 32768;
    const row = (840 + (y >> 16)) * 1254;
    for (let i = 0; i < 607; i++) {
      const a = (row + 20 + i * 2) * 4,
        b = a + 1254 * 4;
      for (let k = 0; k < 4; k++) {
        const top = (data[a + k] + data[a + k + 4]) * 64;
        const bottom = (data[b + k] + data[b + k + 4]) * 64;
        mip[dst++] = (top + bottom + Math.round(((bottom - top) * dy) / 32768) + 128) >> 8;
      }
    }
  }
  // Horizontal filtering advances in atlas spans. Each vertical sample
  // is relative to the reduced strip.
  return filter(mip, 607, taps(0, 400, 607, 600, true), taps(0, 0, 42, 41, false));
}

// Bake the three-stop contact shadow on its transparent patch.
function shadow() {
  const out = new Uint8ClampedArray(152 * 152 * 4);
  const colors = [
    [29, 20, 9, 148],
    [43, 28, 12, 82],
    [58, 46, 21, 0]
  ].map(c => c.map(k => f(k / 255)));
  const stop = f(0.62),
    scale = f(1 / 76),
    ox = f(495 * scale),
    oy = f(930 * scale);
  const slopes = [0, 1].map(n =>
    colors[n].map((c, k) => f(f(colors[n + 1][k] - c) * f(1 / (n ? 1 - stop : stop))))
  );
  for (let j = 0; j < 152; j++)
    for (let i = 0; i < 152; i++) {
      const x = 419 + i,
        y = 854 + j,
        dx = f((x + 0.5) * scale - ox),
        dy = f((y + 0.5) * scale - oy);
      const r = f(Math.sqrt(f(f(dx * dx) + f(dy * dy))));
      if (r >= 1) continue;
      const n = r < stop ? 0 : 1,
        t = f(r - (n ? stop : 0));
      const color = k => f(colors[n][k] + t * slopes[n][k]);
      const a = color(3),
        noise = dither(x, y),
        d = (j * 152 + i) * 4;
      for (let k = 0; k < 3; k++) out[d + k] = f(Math.min(a, Math.max(0, f(f(color(k) * a) + noise))) * 255);
      out[d + 3] = f(a * 255);
    }
  return straight(out);
}

module.exports = async function atlas() {
  const out = Buffer.alloc(1024 * 1024 * 4);
  function place(x, y, width, rgba) {
    for (let i = 0; i < rgba.length; i += width * 4) rgba.copy(out, (y++ * 1024 + x) * 4, i, i + width * 4);
  }
  const sheet = name =>
    pixels(path.resolve(__dirname, '../../../braid/sprites/terrain', name + '.webp'), 1254, 1254);
  place(0, 0, 768, straight(await pixels(path.join(__dirname, 'camp.webp'), 768, 768)));
  const terrain = await sheet('terrain-normandy');
  for (const [x, y, w, h, left, top, width, height] of [
    [848, 940, 382, 224, 0, 784, 382, 224],
    [842, 424, 412, 406, 774, 5, 244, 240],
    [0, 835, 415, 419, 774, 255, 244, 244],
    [432, 875, 380, 358, 774, 514, 244, 239]
  ]) {
    place(
      left,
      top,
      width,
      filter(terrain, 1254, taps(x, left, w, width, true), taps(y, top, h, height, false))
    );
  }
  place(400, 800, 600, wall(await sheet('normandy-village')));
  place(419, 854, 152, shadow());
  return out;
};
