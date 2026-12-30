// Test only the seven files consumed by install.cjs. A separate full build
// retains the original, meeting, detail and camp reference pictures.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const read = require('../read-png.cjs');
const [out, control] = process.argv.slice(2);
const files = [
  'field.vp',
  'layout.json',
  'works.buffer',
  'works.fp',
  'works.material',
  'works.mesh',
  'works.png'
];
assert.deepEqual(fs.readdirSync(out).sort(), files);
for (const file of files) {
  const data = fs.readFileSync(path.join(out, file));
  const old = control && fs.readFileSync(path.join(control, file));
  if (file === 'works.png') {
    const { width, height, rgba } = read(data);
    assert.equal(width, 1024);
    assert.equal(height, 1024);
    assert.equal(
      createHash('sha256').update(rgba).digest('hex'),
      '29bd2467fc55f499de3bef47180800ec0ace8e7c02c6a5c299d77798431b0f77'
    );
    if (old) assert.ok(read(old).rgba.equals(rgba), 'field atlas differs');
  } else if (old) assert.deepEqual(data, old, file);
}
console.log('Retained overlay layout, resources and atlas passed');
