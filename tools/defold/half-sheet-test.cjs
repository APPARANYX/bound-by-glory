const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const half = require('./half-sheet.cjs');
const readPng = require('./read-png.cjs');
const crew = require('./road/field/crew.cjs');
const image = {
  width: 2,
  height: 2,
  rgba: Buffer.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 0, 255, 255, 255, 0])
};
assert.throws(() => half(image, [[1, 0, 2, 2]], 1, 1));
assert.throws(() => half(image, [[0, 0, 1, 2]], 1, 1));
assert.deepEqual([...readPng(half(image, [[0, 0, 2, 2]], 1, 2)).rgba], [126, 126, 0, 127, 0, 0, 0, 0]);

async function compare(dir) {
  let count = 0,
    before = 0,
    after = 0;
  await crew.pack((file, bytes) => {
    const control = fs.readFileSync(path.join(dir, file));
    const a = readPng(control),
      b = readPng(bytes);
    assert.equal(a.width, b.width);
    assert.equal(a.height, b.height);
    assert(a.rgba.equals(b.rgba), file);
    before += control.length;
    after += bytes.length;
    count++;
  });
  assert.equal(count, 4);
  assert(!Object.keys(require.cache).some(f => f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')));
  console.log(count, 'crew sheets matched. PNG bytes', before, '->', after);
}
if (require.main === module && process.argv[2])
  compare(process.argv[2]).catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
