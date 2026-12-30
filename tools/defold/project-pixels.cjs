// Static project textures. Keep the original 8×32 tip-up triangle and the
// transparent 2×2 placeholder independent of the art conversion packages.
const { png } = require('../terrain-bake/png.js');

module.exports = function writePixels(write) {
  const flash = Buffer.alloc(8 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    // Each edge spans one more column every eight rows. The original
    // antialiaser quantizes coverage in 256ths at each row's midpoint.
    const edge = Math.floor(y / 8);
    for (let x = 0; x <= edge; x++) {
      const alpha = x === edge ? (y % 8) * 32 + 16 : 255;
      // Match the premultiplied 8-bit drawing step before storing straight RGBA.
      const channel = c => Math.round(((((alpha + 1) * c) >> 8) * 255) / alpha);
      for (const column of [3 - x, 4 + x])
        flash.set([255, channel(230), channel(161), alpha], (y * 8 + column) * 4);
    }
  }
  write('flash.png', png(8, 32, flash, 4));
  write('blank.png', png(2, 2, Buffer.alloc(16), 4));
};
