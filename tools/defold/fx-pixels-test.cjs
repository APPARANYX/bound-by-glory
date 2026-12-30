const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const read = require('./read-png.cjs');

function check(bytes) {
  const { width, height, rgba } = read(bytes);
  assert.equal(width, 1744);
  assert.equal(height, 1744);
  // Decoded R4p control, including the alpha gutters and every filtered cell.
  assert.equal(
    createHash('sha256').update(rgba).digest('hex'),
    '002d94b896de0d2478859837260fb6c204418b5b4cdaa9665d548d5749635773'
  );
  console.log('Effects sheet matched all 3,041,536 pixels');
}

module.exports = check;
if (require.main === module) {
  require('./live.cjs')
    .fxAtlas()
    .then(bytes => {
      check(bytes);
      const native = Object.keys(require.cache).some(f =>
        f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')
      );
      assert.equal(native, process.env.EXPECT_NATIVE === '1', 'unexpected WebP decoder');
    });
}
