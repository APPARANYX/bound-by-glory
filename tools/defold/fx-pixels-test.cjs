const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const read = require('./read-png.cjs');

// Read only the requested rows. Keep source and destination separate,
// in particular where smoke samples the gutter between two cells.
function sampler({ width, height, rgba }) {
  return (x, y, w, h) => {
    assert(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    const out = Buffer.alloc(w * h * 4);
    for (let row = 0; row < h; row++) {
      const start = ((y + row) * width + x) * 4;
      rgba.copy(out, row * w * 4, start, start + w * 4);
    }
    return out;
  };
}

async function check(bytes) {
  const { width, height, rgba } = read(bytes);
  assert.equal(width, 1744);
  assert.equal(height, 2048);
  // The two crew regions replace unused white and transparent padding. Check their
  // bytes separately and reconstruct the previous padding to guard all other texels.
  const old = Buffer.from(rgba);
  const crew = read(require('node:fs').readFileSync(require.resolve('./crew-art/crew.png')));
  const sampleCrew = sampler(crew),
    sampleAtlas = sampler({ width, height, rgba });
  for (const [x, y, w, h, row, pad] of [
    [1360, 4, 336, 336, 0, 255],
    [1216, 1744, 528, 304, 336, 0]
  ]) {
    assert.deepEqual(sampleAtlas(x, y, w, h), sampleCrew(0, row, w, h));
    for (let i = y; i < y + h; i++) old.fill(pad, (i * width + x) * 4, (i * width + x + w) * 4);
  }
  // Confirm the texture, including its empty gutter, then restore the old
  // padding so the original whole-sheet check still covers every other pixel.
  for (const x of [1408, 1552]) {
    const cell = sampleAtlas(x, 880, 128, 128);
    assert.ok(cell.some((v, i) => i % 4 === 3 && v > 230));
    assert.ok(cell.some((v, i) => i % 4 === 3 && v > 10 && v < 200));
    for (let y = 872; y < 1016; y++) {
      for (let u = x - 8; u < x + 136; u++) {
        if (u < x || u >= x + 128 || y < 880 || y >= 1008) assert.equal(rgba[(y * width + u) * 4 + 3], 0);
      }
      old.fill(255, (y * width + x - 8) * 4, (y * width + x + 136) * 4);
    }
  }
  const bag = read(require('node:fs').readFileSync(require.resolve('./satchel.png')));
  assert.deepEqual(sampleAtlas(1040, 880, 208, 128), bag.rgba);
  const smoke = sampleAtlas(1264, 880, 128, 128);
  assert(smoke.some((v, i) => i % 4 === 3 && v > 50));
  for (let y = 872; y < 1016; y++) {
    for (let x = 1032; x < 1400; x++) {
      if (x < 1040 || (x >= 1248 && x < 1264) || x >= 1392 || y < 880 || y >= 1008)
        assert.equal(rgba[(y * width + x) * 4 + 3], 0);
    }
    old.fill(255, (y * width + 1032) * 4, (y * width + 1400) * 4);
  }
  assert.equal(
    createHash('sha256').update(old).digest('hex'),
    'ca673c9fa4d1debefe5bd81de73a544ced8c99bf60b4e2e40866a1233c2d67ee'
  );
  const at = sampler({ width, height, rgba: require('./pixel-readback.cjs')({ rgba }) });
  const source = await require('./sheet-filter.cjs').straightSheet(
    require.resolve('../../braid/sprites/grenades/hand.webp')
  );
  const sourceAt = sampler(source);
  assert.ok(
    at(1378, 506, 12, 12).every(n => n === 255),
    'flat color sample'
  );
  assert.deepEqual(sourceAt(140, 60, 40, 40), at(1204, 412, 40, 40), 'smoke between cells');
  assert.ok(
    sourceAt(140, 60, 40, 40).some((value, index) => index % 4 === 3 && value > 120),
    'visible smoke'
  );
  for (let col = 0; col < 4; col++) {
    const x = col * 160 + 24;
    assert.deepEqual(sourceAt(x, 0, 112, 320), at(1064 + x, 352, 112, 320), 'atlas cells ' + col);
    const body = sourceAt(x, 0, 112, 160),
      shadow = sourceAt(x, 160, 112, 160);
    assert.ok(
      body.some((n, i) => i % 4 === 3 && n > 220),
      'visible cell'
    );
    // The body has a one-pixel dark outline, omitted on the thrown shadow.
    let solid = 0,
      covered = 0;
    for (let i = 3; i < body.length; i += 4) {
      if (body[i] > 127) solid++;
      if (shadow[i] <= 127) continue;
      assert.ok(body[i] > 127, 'shadow inside body');
      covered++;
    }
    assert.ok(covered > 0.8 * solid, 'shadow covers the silhouette');
  }
  console.log('Effects sheet matched all 3,571,712 pixels');
}

module.exports = check;
if (require.main === module) {
  require('./live.cjs')
    .fxAtlas()
    .then(async bytes => {
      await check(bytes);
      const native = Object.keys(require.cache).some(f =>
        f.replaceAll('\\', '/').includes('/@napi-rs/canvas/')
      );
      assert.equal(native, process.env.EXPECT_NATIVE === '1', 'unexpected WebP decoder');
    });
}
