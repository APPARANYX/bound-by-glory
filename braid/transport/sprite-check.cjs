// Exercise the built page's decoder and the actual game atlas manifests without a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'transport-sprites-'));
try {
  const file = path.join(tmp, 'demo.html');
  cp.execFileSync(process.execPath, [path.join(__dirname, 'build.cjs'), file]);
  const js = fs.readFileSync(file, 'utf8').split('<script>')[1].split('</script>')[0];
  new (require('node:vm').Script)(js);
  const { assets, clips, packSoldier } = Function(
    js.split('const el=id=>')[0] + ';return {assets,clips,packSoldier}'
  )();
  assert.deepEqual(clips.roles, [
    'sergeant',
    'gunner',
    'scout',
    'rifleman',
    'rifleman',
    'rifleman',
    'rifleman',
    'medic'
  ]);
  assert.equal(Object.keys(clips.sheets).length, 40);
  assert(assets.higgins && !assets.men);
  let frames = 0,
    bytes = 0;
  for (const [key, book] of Object.entries(clips.sheets)) {
    const [role, action] = key.split('/');
    const src = require('../sprites/' + role + '/atlas.json').factions.us.clips[action];
    const data = Buffer.from(assets[key].split(',')[1], 'base64');
    assert(data.equals(fs.readFileSync(path.join(__dirname, '../sprites', role, src.file))));
    assert.deepEqual(src.rects, book.rects);
    assert.deepEqual(src.root ?? null, book.root ?? null);
    const sheet = packSoldier({}, book, {
      getContext() {
        return {
          drawImage(img, x, y, w, h, dx, dy, dw, dh) {
            assert(w === dw && h === dh);
            frames++;
          }
        };
      }
    });
    bytes += sheet.width * sheet.height * 4;
  }
  assert.equal(frames, 960);
  console.log('Verified 40 live US sprite sheets and', frames, 'frames. Packed bytes', bytes);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
