// Copy each non-looping death clip's final cell from the existing cropped sheet.
// No resampling. Keep one transparent texel beside the silhouette and a whole
// empty ASTC block between adjacent cells. The source pivot stays in sheet pixels.
function finalCell(sheet, width, rgba) {
  const { frames, cols, cell } = sheet;
  const x = ((frames - 1) % cols) * cell;
  const y = Math.floor((frames - 1) / cols) * cell;
  let l = cell,
    t = cell,
    r = 0,
    b = 0;
  const offset = (i, j) => 4 * ((y + j) * width + x + i);
  for (let j = 0; j < cell; j++) {
    for (let i = 0; i < cell; i++) {
      if (!rgba[offset(i, j) + 3]) continue;
      l = Math.min(l, i);
      t = Math.min(t, j);
      r = Math.max(r, i + 1);
      b = Math.max(b, j + 1);
    }
  }
  if (!r) throw Error('Empty death pose ' + sheet.png);
  l = Math.max(0, l - 1);
  t = Math.max(0, t - 1);
  const w = Math.min(cell, r + 1) - l,
    h = Math.min(cell, b + 1) - t;
  // The ASTC encoder flips the source first. Copy whole 4x4 blocks, including
  // any adjoining pixels in a partial block. Only the original crop is drawn.
  const height = rgba.length / (4 * width);
  const dx = (x + l) % 4;
  const dy = (4 - ((height - y - t) % 4)) % 4;
  const stride = 4 * Math.ceil((dx + w) / 4);
  const lines = 4 * Math.ceil((dy + h) / 4);
  const pixels = Buffer.alloc(stride * lines * 4);
  for (let j = 0; j < lines; j++) {
    const sy = Math.max(0, Math.min(height - 1, y + t - dy + j));
    const start = (sy * width + x + l - dx) * 4;
    const end = Math.min(start + stride * 4, (sy + 1) * width * 4);
    pixels.set(rgba.subarray(start, end), j * stride * 4);
    // ASTC repeats the edge texel when the sheet ends mid-block.
    for (let i = end - start; i < stride * 4; i += 4)
      pixels.set(rgba.subarray(end - 4, end), j * stride * 4 + i);
  }
  return { sheet, l, t, w, h, pixels, dx, dy, stride, lines };
}

function packFinalCells(poses) {
  const cell = 8 + Math.max(...poses.map(p => Math.max(p.stride, p.lines)));
  const cols = Math.ceil(Math.sqrt(poses.length)),
    rows = Math.ceil(poses.length / cols);
  const width = cols * cell,
    height = rows * cell;
  if (!poses.length || Math.max(width, height) > 4096) throw Error('Invalid settled pose atlas');
  const rgba = Buffer.alloc(width * height * 4);
  poses.forEach(({ sheet, l, t, w, h, pixels, dx, dy, stride, lines }, k) => {
    const x = (k % cols) * cell + 4 + dx,
      y = Math.floor(k / cols) * cell + 4 + dy;
    for (let j = 0; j < lines; j++)
      rgba.set(pixels.subarray(j * stride * 4, (j + 1) * stride * 4), ((y - dy + j) * width + x - dx) * 4);
    sheet.rest = [x, y, l, t, w, h];
  });
  return {
    width,
    height,
    rgba,
    sheet: { png: '/data/sheets/settled.png', cols, cell, frames: poses.length, settled: true }
  };
}
module.exports = { finalCell, packFinalCells };
