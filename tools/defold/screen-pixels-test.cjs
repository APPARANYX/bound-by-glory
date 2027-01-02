const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { png } = require('../terrain-bake/png.js');
const { diff } = require('./screen-parity.cjs');

const { crc32, deflateSync } = require('node:zlib');
const readPng = require('./read-png.cjs');

// Independently filtered two-pixel rows. The second pixel of the final row
// uses the upper-left sample, so confusing Paeth with Up or Sub must fail.
function filters() {
  const src = png(2, 5, Buffer.alloc(30));
  const chunk = payload => {
    const out = Buffer.alloc(12 + payload.length);
    out.writeUInt32BE(payload.length);
    out.write('IDAT', 4);
    payload.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4);
    return out;
  };
  const compressed = deflateSync(
    Buffer.from([
      0, 1, 2, 3, 4, 5, 6, 1, 5, 6, 7, 255, 255, 255, 2, 2, 2, 2, 6, 6, 6, 3, 7, 7, 8, 10, 10, 10, 4, 248,
      248, 248, 3, 3, 3
    ])
  );
  const image = Buffer.concat([
    src.subarray(0, 33),
    chunk(compressed.subarray(0, 4)),
    chunk(compressed.subarray(4)),
    src.subarray(-12)
  ]);
  const decoded = readPng(image);
  assert.deepEqual(
    [...decoded.rgba],
    [
      1, 2, 3, 255, 4, 5, 6, 255, 5, 6, 7, 255, 4, 5, 6, 255, 7, 8, 9, 255, 10, 11, 12, 255, 10, 11, 12, 255,
      20, 21, 22, 255, 2, 3, 4, 255, 13, 14, 15, 255
    ]
  );
  assert.throws(() => readPng(image.subarray(0, -1)), /Incomplete/);
  image[41] ^= 1;
  assert.throws(() => readPng(image), /Damaged/);
  const alpha = Buffer.from([100, 10, 50, 6]);
  const translucent = readPng(png(1, 1, alpha, 4));
  assert.equal(translucent.opaque, false);
  assert.deepEqual(translucent.rgba, alpha);
}
async function test() {
  filters();
  const readback = require('./pixel-readback.cjs');
  const ramp = Buffer.alloc(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) ramp.set([i % 256, 255 - (i % 256), (i * 29) % 256, i >> 8], i * 4);
  const samples = readPng(png(256, 256, ramp, 4));
  // R4g locked native reader, every channel/alpha combination.
  const digest = require('node:crypto').createHash('sha256').update(readback(samples)).digest('hex');
  assert.equal(digest, '7dee246921131214a971fdbf028ba88984b17b68ddd281fd955bc8c6cc016984');
  assert.deepEqual(samples.rgba, ramp);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-pixels-'));
  try {
    const write = (name, bytes) => {
      const file = path.join(dir, name + '.png');
      fs.writeFileSync(file, bytes);
      return file;
    };
    const transparent = write('transparent', png(1, 1, Buffer.from([255, 87, 55, 0]), 4));
    const clear = write('clear', png(1, 1, Buffer.alloc(4), 4));
    assert.equal((await diff(transparent, clear)).differing, 0);
    const a = write('a', png(3, 2, Buffer.alloc(18)));
    const pixels = Buffer.from([0, 8, 9, 32, 33, 0].flatMap(x => [0, x, 0, 255]));
    const b = write('b', png(3, 2, pixels, 4));
    const mark = path.join(dir, 'diff.png');
    assert.deepEqual(await diff(a, b, mark), {
      sameSize: true,
      pixels: 6,
      differing: 4,
      over8: 3,
      over32: 1,
      max: 33,
      mean: 82 / 6,
      bbox: [0, 0, 2, 1]
    });
    assert.equal((await diff(mark, mark)).differing, 0);
    const small = write('small', png(1, 1, Buffer.alloc(3)));
    assert.deepEqual(await diff(a, small), { sameSize: false, a: [3, 2], b: [1, 1] });
    console.log('Screenshot counts, bounds, thresholds and size checks passed.');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
test().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
