// Reproduce 8-bit premultiplied drawing followed by straight RGBA readback.
// Screenshots and historical color thresholds use this convention. Atlas
// packing must instead use the original, unmodified PNG bytes.
const f = Math.fround;
const unit = f(1 / 255);
const tables = new Map();
function table(round) {
  const values = new Uint8ClampedArray(256 * 256);
  for (let alpha = 1; alpha <= 255; alpha++) {
    const inverse = f(1 / f(alpha * unit));
    for (let c = 0; c < 256; c++) {
      const stored = round ? round((c * alpha) / 255) : c;
      // Round each operation to float32, then ties to even on byte storage.
      values[alpha * 256 + c] = f(f(f(stored * unit) * inverse) * 255);
    }
  }
  return values;
}

module.exports = function readback({ rgba, opaque }, { webp = false, premultiplied = false } = {}) {
  if (opaque) return rgba;
  // The WebP decoder truncates on premultiplication. PNG rounds instead.
  const round = premultiplied ? null : webp ? Math.floor : Math.round;
  if (!tables.has(round)) tables.set(round, table(round));
  const channel = tables.get(round);
  const out = Buffer.from(rgba);
  for (let i = 0; i < out.length; i += 4) {
    const offset = out[i + 3] * 256;
    if (offset === 255 * 256) continue;
    for (let k = i; k < i + 3; k++) out[k] = channel[offset + out[k]];
  }
  return out;
};
