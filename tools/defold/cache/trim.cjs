// Injected into the worker factory. Keep a two-pixel transparent apron for linear sampling.
// Only crop storage: never resample artwork or change the logical tile footprint.
function trimOverlay(c, q, out) {
  if (!q || !q.trim || !q.L || (q.layer !== 'tops' && q.layer !== 'over') ||
      !c.convertToBlob || c.width !== 512 || c.height !== 512) return c;
  try {
    const pixels = c.getContext('2d').getImageData(0, 0, 512, 512).data;
    let left = 512, right = -1, top = 512, bottom = -1;
    for (let y = 0; y < 512; y++) {
      const start = y * 2048 + 3;
      let x = 0;
      while (x < 512 && !pixels[start + x * 4]) x++;
      if (x === 512) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      bottom = y;
      x = 511;
      while (!pixels[start + x * 4]) x--;
      right = Math.max(right, x);
    }
    if (right < 0) {
      left = top = 0;
      right = bottom = 1;
    }
    // Even dimensions keep the pivot at a pixel boundary.
    left = Math.max(0, (left - 2) & ~1);
    top = Math.max(0, (top - 2) & ~1);
    const w = Math.min(512, (right + 4) & ~1) - left;
    const h = Math.min(512, (bottom + 4) & ~1) - top;
    if (w * h > 512 * 512 * 0.85) return c;
    const tile = new OffscreenCanvas(w, h);
    tile.getContext('2d').drawImage(c, left, top, w, h, 0, 0, w, h);
    out.trim = [left, 512 - top - h];
    return tile;
  } catch (_) {
    // Readback may be unavailable. The original painter remains authoritative.
    return c;
  }
}
module.exports = trimOverlay;
