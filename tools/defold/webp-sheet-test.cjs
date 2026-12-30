// Compare every exact-size texture in a prior full export with its source.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { wholeSheet } = require('./sheet-filter.cjs');
const read = require('./read-png.cjs');
const root = path.join(__dirname, '../../braid/sprites');
const data = path.join(process.argv[2], 'data');
const terrain = fs.readdirSync(path.join(data, 'terrain')).filter(f => f.endsWith('.png'));
assert(terrain.length > 0);
const files = [
  ...terrain.map(f => 'terrain/' + f),
  ...['aircraft', 'bomb', 'jumpers', 'parachutes'].map(f => 'air-' + f + '.png')
];
async function compare() {
  let before = 0,
    after = 0;
  for (const file of files) {
    const source = path.join(root, file.replace(/^air-/, 'air/').replace(/\.png$/, '.webp'));
    const candidate = await wholeSheet(source);
    const control = fs.readFileSync(path.join(data, file));
    const a = read(control),
      b = read(candidate.bytes);
    assert.equal(a.width, b.width, file);
    assert.equal(a.height, b.height, file);
    assert(a.rgba.equals(b.rgba), file);
    before += control.length;
    after += candidate.bytes.length;
  }
  console.log(files.length, 'WebP sheets match decoded RGBA. PNG bytes', before, '->', after);
  const native = Object.keys(require.cache).some(f => f.replaceAll('\\', '/').includes('/@napi-rs/canvas/'));
  assert.equal(native, Boolean(process.env.EXPECT_NATIVE), 'unexpected WebP decoder');
}
compare().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
