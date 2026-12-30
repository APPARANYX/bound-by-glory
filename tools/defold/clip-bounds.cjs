// Query one role per process. Only the alpha plane determines the centred
// crop. Empty frames retain their index but do not expand the sheet.
const { execFile } = require('node:child_process');
const path = require('node:path');
const run = require('node:util').promisify(execFile);
async function bounds(dir) {
  try {
    const { stdout } = await run('python3', [path.join(__dirname, 'clip-bounds.py'), dir], {
      maxBuffer: 16 * 1024 * 1024
    });
    return JSON.parse(stdout);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 78) return null;
    throw error;
  }
}
function cropSize(size, boxes) {
  let reach = 0;
  for (const box of boxes) {
    if (!box) continue;
    const [x0, y0, x1, y1] = box;
    if (!(x0 >= 0 && y0 >= 0 && x0 < x1 && y0 < y1 && x1 <= size && y1 <= size))
      throw Error('Invalid crop bounds');
    // Exclusive right and bottom. Measure to pixel centres, leaving two source pixels per side.
    reach = Math.max(
      reach,
      size / 2 - x0 - 0.5,
      x1 - 0.5 - size / 2,
      size / 2 - y0 - 0.5,
      y1 - 0.5 - size / 2
    );
  }
  return Math.min(size, 2 * Math.ceil(reach) + 4);
}
module.exports = { bounds, cropSize };
