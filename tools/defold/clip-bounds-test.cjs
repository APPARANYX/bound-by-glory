const assert = require('node:assert/strict');
const path = require('node:path');
const { bounds, cropSize } = require('./clip-bounds.cjs');
const { roleBooks } = require('./live.cjs');
assert.equal(cropSize(32, [null]), 4);
assert.equal(cropSize(32, [[15, 15, 17, 17]]), 6);
assert.equal(cropSize(32, [[0, 15, 1, 16]]), 32);
assert.equal(cropSize(32, [[15, 31, 16, 32]]), 32);
assert.throws(() => cropSize(32, [[0, 0, 33, 1]]));
async function check() {
  const control = require(path.resolve(process.argv[2], 'data/sheets.json')).filter(
    s => s.book !== 'traverse'
  );
  let count = 0,
    frames = 0;
  for (const book of roleBooks) {
    const dir = path.resolve(__dirname, '../../braid/sprites', book);
    const atlas = require(path.join(dir, 'atlas.json'));
    const measured = await bounds(dir);
    assert(measured, 'Need Python 3 and Pillow with WebP support');
    for (const side of ['us', 'ge'])
      for (const clip of Object.values(atlas.factions[side].clips)) {
        const sheet = control[count++];
        assert.deepEqual([sheet.book, sheet.file, sheet.frames], [book, clip.file, clip.frames]);
        const boxes = measured[clip.file];
        assert.equal(boxes.length, clip.frames);
        const crop = cropSize(clip.framePx, boxes);
        assert.equal(crop / sheet.cell, sheet.texel, clip.file);
        frames += boxes.length;
      }
  }
  assert.equal(count, control.length);
  console.log('Crop geometry matched', count, 'clips and', frames, 'frames');
}
check().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
