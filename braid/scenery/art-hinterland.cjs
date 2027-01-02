// Refresh only from the reviewed, separately pinned checkout. Store metadata, never executable code.
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
function extract(dir) {
  const root = require('./hinterland.cjs').verify(dir);
  const art = require(path.join(root, 'tools/defold/mission/scenery-library.js'));
  const out = {};
  function add(id, sheet, rect, size) {
    assert(!Object.hasOwn(out, id), id);
    out[id] = { sheet, rect, ...(size ? { size } : {}) };
  }
  const o = art.objects;
  for (const [key, [sheet, rect]] of Object.entries(art.landscapeFrames)) add(key, sheet, rect);
  for (const [name, prop] of Object.entries(art.props))
    for (const [variant, [sheet, rect, w, h]] of Object.entries(prop.variants))
      add(name + '/' + variant, sheet, rect, [w, h]);
  function group(sheet, frames) {
    for (const [name, rect] of Object.entries(frames)) add(name, 'normandy-' + sheet, rect);
  }
  group('spans', o.bridge.variants);
  group('details', o.house.detailFrames);
  group('woodland', art.woodlandFrames);
  group('crossings', o.pond.surface.crossingFrames);
  for (const [k, rect] of Object.entries(o.pond.surface.waterFrames))
    add(k, k === 'water' ? 'normandy-seasons' : 'normandy-tide', rect);
  add('setts', 'normandy-setts', o.garden.setts);
  add('lane', 'normandy-lanes', o.lane.frame);
  for (const key of ['grass', 'earth', 'wheat'])
    add(key, 'normandy-' + key, art.sheetFrames['normandy-' + key][0]);
  return out;
}
module.exports = extract;
if (require.main === module) {
  const entries = Object.entries(extract(process.argv[2]));
  console.log(
    '{\n' + entries.map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}'
  );
}
