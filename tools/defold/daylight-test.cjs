const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { daylightTile } = require('./export.cjs');
const readPng = require('./read-png.cjs');

const bytes = daylightTile();
const { width, height, rgba } = readPng(bytes);
assert.deepEqual([width, height], [512, 512]);
// All decoded channels from the integrated R7b sun.png, especially low-alpha edges.
assert.equal(
  createHash('sha256').update(rgba).digest('hex'),
  'c0400726bbe7f4cf7171b0db9d1421cd04700d68aca363a993e48f81d9165049'
);
assert(bytes.equals(daylightTile()));
assert(!Object.keys(require.cache).some(f => f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')));
console.log('Daylight matches the 512×512 control without native drawing');
