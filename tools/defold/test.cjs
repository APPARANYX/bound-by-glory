const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readPng = require('./read-png.cjs');
require('./daylight-test.cjs');
require('./haze-pixels-test.cjs');
require('./role-pixels-test.cjs');
const { convert, catalogue, scenarios } = require('./export.cjs');
const { createBattle } = require('../../braid/world.js');
const { compile } = require('./weapons.cjs');
const parity = require('./parity.cjs');

async function test() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-defold-test-'));
  const out = path.join(dir, 'project');
  const read = (file) => fs.readFileSync(path.join(out, file), 'utf8');
  try {
    assert.throws(() => compile('var bad = true;'), /factory/);
    await assert.rejects(convert({ out, scenario: 'missing' }), /Invalid/);
    await assert.rejects(convert({ out, seed: 2 ** 32 }), /Invalid/);
    await assert.rejects(convert({ out, clips: 'unknown' }), /Unknown/);
    await assert.rejects(convert({ out, compact: true, pixels: 2048 }), /compact/);
    assert.deepEqual(fs.readdirSync(dir), []);
    const all = catalogue();
    assert.equal(new Set(all.map((e) => e.id)).size, all.length);
    console.log(scenarios().size, 'Lab scenarios,', all.length, 'unique animation grids');
    const result = await convert({ out, clips: 'idle,walk,reload', compact: true });
    console.log(result);
    await assert.rejects(convert({ out }), /new --out/);
    const world = JSON.parse(read('data/world.json'));
    const source = createBattle({ scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5, perSquad: 8 });
    assert.deepEqual(world.features, JSON.parse(JSON.stringify(source.covers)));
    assert.deepEqual(world.objectives, source.objectives);
    assert.deepEqual(
      world.soldiers.map((m) => [m.id, m.role, m.side, m.x, m.z, m.heading]),
      source.bodyList().map((m) => [m.id, m.role, m.side, m.x, m.z, m.heading])
    );
    assert.equal((read('main.collection').match(/children: "man/g) || []).length, 80);
    assert.equal(readPng(fs.readFileSync(path.join(out, 'terrain.png'))).width, 1024);
    const clips = JSON.parse(read('data/clips.json'));
    assert.equal(clips.length, 30);
    let frames = 0;
    for (const e of clips) {
      const base = 'sprites/' + e.id;
      const image = readPng(fs.readFileSync(path.join(out, base + '.png')));
      assert.ok(image.width <= 1024 && image.height <= 1024);
      const tile = read(base + '.tilesource');
      assert.ok(tile.includes('end_tile: ' + e.clip.frames));
      assert.ok(tile.includes(e.clip.loop ? 'PLAYBACK_LOOP_FORWARD' : 'PLAYBACK_ONCE_FORWARD'));
      const rate = Number(read(base + '.sprite').match(/playback_rate: (.+)/)[1]);
      assert.ok(Math.abs(e.clip.frames / (e.fps * rate) - e.clip.duration) < 1e-8);
      for (const [x, y] of e.clip.rects) {
        // Check the exact exported cell. A neighbouring frame must not bleed into an empty one.
        const n = e.exportFramePx;
        const left = (x * n) / e.clip.framePx;
        const top = (y * n) / e.clip.framePx;
        assert.ok([left, top, n].every(Number.isInteger) && n > 0, e.id);
        assert.ok(left >= 0 && top >= 0 && left + n <= image.width && top + n <= image.height, e.id);
        let visible = false;
        for (let row = top; !visible && row < top + n; row++) {
          const start = 4 * (row * image.width + left) + 3;
          for (let i = start; i < start + 4 * n; i += 4) {
            if (image.rgba[i]) {
              visible = true;
              break;
            }
          }
        }
        assert.ok(visible, e.id + ' empty frame at ' + left + ',' + top);
        frames++;
      }
    }
    console.log('Checked', frames, 'exported animation cells');
    parity(read('weapons.lua'));
    const { execFileSync } = require('node:child_process');
    const overlay = path.join(dir, 'overlay');
    execFileSync(process.execPath, [require.resolve('./fieldworks/build.cjs'), overlay, '--overlay', '--retained-only']);
    execFileSync(process.execPath, [require.resolve('./fieldworks/atlas-test.cjs'), overlay], { stdio: 'inherit' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
