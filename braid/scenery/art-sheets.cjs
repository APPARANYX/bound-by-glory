'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { artTables, builderTables, named } = require('./art-tables.cjs');
const truck = require('../sprites/trucks/trucks.json');
const extras = require('./art-hinterland.json');
const defold = '../../tools/defold/';

function file(sheet) {
  if (sheet === 'camp') return path.resolve(__dirname, defold, 'fieldworks/camp.webp');
  const folder = sheet === 'trucks' ? 'trucks' : 'terrain';
  return path.resolve(__dirname, '../sprites', folder, sheet + '.webp');
}

// This is build input. The data sent to a reader never needs Node or a WebP decoder.
function artwork() {
  const frames = Object.create(null);
  for (const { key, sheet, rect } of artTables().rows) frames[key] = { sheet, rect };
  for (const [key, frame] of Object.entries(extras)) frames['land/' + key] = structuredClone(frame);
  Object.assign(frames, builderTables());
  const packed = named('fieldworks/build.cjs', 'frames');
  for (const [key, part] of Object.entries({
    rubble: 'wall',
    crater: 'crater',
    pit: 'foxhole',
    'village/limestone': 'cwall',
    'land/tent': 'tent',
    'land/bay': 'bay',
    'land/radio': 'radio',
    'land/stores': 'stores'
  }))
    frames[key].packed = { sheet: 'works', rect: packed[part] };
  for (const key of ['rear wheels', 'front wheels', 'us body', 'ge body']) {
    const { centre, size, rects } = truck.frames[key];
    const packed = rects.map(r => r.map(v => Math.round(v / 2)));
    frames[key] = {
      sheet: 'trucks',
      rect: rects[0],
      sequence: rects,
      centre,
      size,
      packed: { sheet: 'trucks-half', rect: packed[0], sequence: packed }
    };
  }
  const sheets = { works: [1024, 1024], 'trucks-half': [truck.width / 2, truck.height / 2] };
  const hash = createHash('sha256');
  for (const sheet of [...new Set(Object.values(frames).map(f => f.sheet))].sort()) {
    const bytes = fs.readFileSync(file(sheet));
    hash.update(sheet).update(bytes);
    // Static WebP headers. Full decoder verification runs independently below.
    const format = bytes.toString('ascii', 12, 16);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', sheet);
    if (format === 'VP8X') sheets[sheet] = [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
    else if (format === 'VP8L') {
      const bits = bytes.readUInt32LE(21);
      sheets[sheet] = [1 + (bits & 16383), 1 + ((bits >>> 14) & 16383)];
    } else {
      assert.equal(format, 'VP8 ', sheet);
      sheets[sheet] = [bytes.readUInt16LE(26) & 16383, bytes.readUInt16LE(28) & 16383];
    }
  }
  return { frames, sheets, assetRevision: hash.digest('hex') };
}

async function checkSheets({ frames, sheets }, dir) {
  const { straightSheet } = require('../../tools/defold/sheet-filter.cjs');
  for (const [key, size] of Object.entries(sheets)) {
    if (key === 'works' || key === 'trucks-half') continue;
    const { width, height } = await straightSheet(file(key));
    assert.deepEqual([width, height], size, key);
  }
  if (dir) {
    assert.deepEqual(require('./art-hinterland.cjs')(dir), extras);
    const art = require(path.resolve(dir, 'tools/defold/mission/scenery-library.js'));
    for (const [sheet, rects] of Object.entries(art.sheetFrames)) {
      assert.deepEqual(sheets[sheet], art.sheetSizes[sheet], sheet);
      for (const rect of rects)
        assert(
          Object.values(frames).some(f => f.sheet === sheet && String(f.rect) === String(rect)),
          sheet + rect
        );
    }
  }
  const rgba = await require('../../tools/defold/fieldworks/atlas.cjs')();
  assert.equal(rgba.length, sheets.works[0] * sheets.works[1] * 4);
  // Same reviewed pixel baseline as fieldworks/atlas-test.cjs.
  assert.equal(
    createHash('sha256').update(rgba).digest('hex'),
    '29bd2467fc55f499de3bef47180800ec0ace8e7c02c6a5c299d77798431b0f77'
  );
  let png;
  const data = await require('../../tools/defold/truck-pack.cjs').pack((key, bytes) => {
    if (key === 'data/trucks.png') png = bytes;
  }, 0.5);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], sheets['trucks-half']);
  for (const [key, f] of Object.entries(frames))
    if (f.sheet === 'trucks') {
      const { centre, size, rects } = data.frames[key];
      assert.deepEqual({ centre, size, rects }, { centre: f.centre, size: f.size, rects: f.packed.sequence });
    }
  console.log(
    Object.keys(frames).length,
    'frame keys,',
    Object.keys(sheets).length - 2,
    'decoded sheets, works atlas and half-scale truck export'
  );
}
module.exports = { artwork, checkSheets };
