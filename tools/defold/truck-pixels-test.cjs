// Control files are the unchanged packer's two outputs at each supported scale.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pack } = require('./truck-pack.cjs');
const read = require('./read-png.cjs');
async function compare(dir, save) {
  let count = 0,
    before = 0,
    after = 0;
  for (const scale of [1, 0.5, 0.25]) {
    const written = [];
    await pack((file, data) => {
      const name = path.basename(file);
      written.push(name);
      const target = path.join(dir, scale + '-' + name);
      if (save) {
        fs.writeFileSync(target, data, { flag: 'wx' });
        return;
      }
      const control = fs.readFileSync(target);
      if (name.endsWith('.json')) return assert.equal(data, control.toString());
      const a = read(control),
        b = read(data);
      assert.deepEqual([a.width, a.height], [b.width, b.height]);
      assert(a.rgba.equals(b.rgba), 'changed pixels at ' + scale);
      count += a.width * a.height;
      before += control.length;
      after += data.length;
    }, scale);
    assert.deepEqual(written, ['trucks.png', 'trucks.json']);
  }
  if (!save) {
    if (!process.env.EXPECT_NATIVE)
      assert(!Object.keys(require.cache).some(f => f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')));
    console.log(count, 'truck pixels and all manifests matched, PNG bytes', before, '->', after);
  }
}
compare(process.argv[2], process.argv[3] === '--save').catch(err => {
  console.error(err);
  process.exitCode = 1;
});
