const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = require('./read-png.cjs');
const { pack } = require('./live.cjs');

// The formation export reduces whole grids. The two adjoining cells
// must stay independent even after two in-place reductions.
const { reduceSheet } = require('./sheet-filter.cjs');
const grid = Buffer.from(
  Array.from({ length: 8 * 4 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 17 + 3 * i * i) % 256))
);
assert.throws(() => reduceSheet(grid, 8, 4, 0.75), /Invalid grid/);
assert.throws(() => reduceSheet(grid, 4, 4, 0.5), /Invalid grid/);
assert.throws(() => reduceSheet(grid, 8, 4, 0.125), /Invalid grid/);
assert.equal(reduceSheet(grid, 8, 4, 1), grid);
assert.deepEqual([...reduceSheet(grid, 8, 4, 0.25)], [126, 134, 116, 255, 78, 134, 132, 255]);

// Synthetic control rendered by the locked reader. Repack three columns as
// two, covering fractional taps, long scanlines and full-size edge reads.
const { rolePixels } = require('./role-pixels.cjs');
const { createHash } = require('node:crypto');
const width = 912,
  height = 608;
const rgba = Buffer.alloc(width * height * 4);
for (let i = 0; i < rgba.length; i++) rgba[i] = i % 4 === 3 ? 255 : (i * 79 + (i >> 8)) % 256;
const rects = Array.from({ length: 6 }, (_, i) => [(i % 3) * 304, Math.floor(i / 3) * 304, 304, 304]);
for (const [crop, cell, hash] of [
  // Quarter-size controls cover the frame-local fine sampler, the
  // atlas sampler and an exact 4:1 reduction.
  [270, 68, '069b5990a21ed729d050dad293765d55a2e135dd41d686bf916c94d1e6b9e9b9'],
  [150, 38, '2dfa751942a58a1c38f368987ad519ead2f8e518b3b4d5fba342eee74f94a8ad'],
  [154, 40, '07ed47db1b92f2a81818446d150208fcf71970f54e849a852c286283f9aafafb'],
  [304, 76, '9ea03ad1dd2a30ddbe2d390eae3a07b4cde8a677acf1916ebc24eb7a4da567cf'],
  [270, 136, 'd39bdb76b1a5582d3e88f46f0764eec8872ac778361af7c222d240db8560f99f'],
  [154, 78, 'b04c908a0e3eab6a24be1e48a168fb2ba008822367212d01169c4c3f134c6ad9'],
  [304, 304, 'b9b7b92d88a92a79e4e943b5b57324ade1381e74c35d7386c7e8f8f09431d563']
]) {
  const output = rolePixels({ width, height, rgba }, rects, crop, cell, 2);
  assert.equal(createHash('sha256').update(output.rgba).digest('hex'), hash);
}
console.log('Role sampling matched fractional, long and full-size cells');

async function compare(control) {
  let count = 0,
    before = 0,
    after = 0,
    pixels = 0;
  const start = Date.now();
  const { sheets } = await pack(
    (file, bytes) => {
      const old = fs.readFileSync(path.join(control, file));
      if (file.endsWith('.json')) return assert.equal(bytes, old.toString(), file);
      const a = read(bytes),
        b = read(old);
      assert.equal(a.width, b.width, file);
      assert.equal(a.height, b.height, file);
      assert(a.rgba.equals(b.rgba), file);
      before += old.length;
      after += bytes.length;
      pixels += a.width * a.height;
      count++;
    },
    null,
    null,
    Number(process.argv[3] || 0.5)
  );
  assert.equal(count, sheets.length + 4);
  if (!process.env.EXPECT_NATIVE)
    assert(!Object.keys(require.cache).some(f => f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')));
  console.log(
    count,
    'decoded sheets match',
    pixels,
    'pixels, PNG bytes',
    before,
    '->',
    after,
    Date.now() - start,
    'ms including comparison'
  );
}
if (require.main === module && process.argv[2])
  compare(process.argv[2]).catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
