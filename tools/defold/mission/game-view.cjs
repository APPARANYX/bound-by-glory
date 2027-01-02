// U1. Compile the M2 subset once per export. Only data and selectView
// enter the worker. Keep generators, physical carriers and draw order intact.
'use strict';
const assert = require('node:assert/strict');
const { manifest, project } = require('../../../braid/scenery/manifest.cjs');
const { artTables } = require('../../../braid/scenery/art-tables.cjs');

// module, private table, atlas, slot prefix, optional first numeric slot
const slots = [
  ['terrain-art', 'frames', 'terrain-normandy', ''],
  ['terrain-art', 'regionalFrames', 'normandy-regions', 'regional/', 0],
  ['terrain-art', 'villageFrames', 'normandy-village', 'village/'],
  ['climate', 'frames', 'normandy-town', 'prop/', 0],
  ['climate', 'marine', 'normandy-port', 'prop/', 16],
  ['climate', 'carCuts', 'normandy-cars', 'car/', 1],
  ['climate', 'gardenCuts', 'normandy-gardens', ''],
  ['street-life', 'frames', 'normandy-life', 'street/', 0],
  ['woodland', 'frames', 'normandy-woodland', 'woodland/', 0]
];

function compile() {
  const tables = {},
    rows = artTables().rows;
  let count = 0;
  for (const [file, name, sheet, prefix, start] of slots) {
    const table = (tables[file + '.' + name] = start === undefined ? {} : []);
    for (const row of rows.filter(r => r.sheet === sheet)) {
      const key = row.key,
        alias = manifest.aliases[key],
        frame = manifest.frames[key];
      assert(alias && manifest.definitions[alias.id].frames.includes(key), key + ' ownership');
      assert.equal(frame.sheet, sheet, key + ' sheet');
      assert(key.startsWith(prefix), key);
      const slot = key.slice(prefix.length);
      if (start === undefined) table[slot] = frame.rect;
      else {
        assert.equal(Number(slot), table.length + start, key + ' order');
        table.push(frame.rect);
      }
      count++;
    }
  }
  assert.equal(count, rows.length, 'unrouted game atlas');
  // Named campaign overrides. Use the existing mission geometry and scale.
  const variants = {};
  for (const [kind, names] of Object.entries({
    house: ['clay', 'slate', 'tin'],
    tree: ['spruce', 'ash', 'oak'],
    field: ['wheat', 'green', 'plough']
  })) {
    for (const name of names) {
      const key = kind + '/' + name;
      const row = project({ key, instance: key, x: 0, z: 0, size: [1, 1] });
      assert.equal(row.id, kind);
      assert.equal(row.variant, name);
      if (kind !== 'field')
        assert(
          row.parts.some(p => p.frame === (kind === 'tree' ? name : 'village/' + name)),
          key
        );
      variants[key] = row.variant;
    }
  }
  // Campaign-specific wall skins keep their original procedural owners.
  for (const [key, alias] of Object.entries(manifest.aliases)) {
    if (!key.startsWith('works/') && key !== 'house/pillbox') continue;
    const name = key.split('/')[1];
    assert.equal(alias.id, name, key);
    variants['works/' + name] = alias.id;
  }
  return { tables, variants, count, revision: manifest.content };
}

// Serialized verbatim. Check every slot before selecting any shared table,
// including lazy street-life frames. A mismatch keeps the whole prior view.
function selectView(request, original, shared, paint, expected) {
  const enabled = request === '1' || request === 1;
  const compare = enabled || request === 'shadow';
  let mismatch = '';
  if (compare) {
    for (const key of Object.keys(original)) {
      if (JSON.stringify(original[key]) !== JSON.stringify(shared.tables[key])) {
        mismatch = key;
        break;
      }
    }
    for (const key of expected) {
      if (key.split('/')[1] !== shared.variants[key]) mismatch = key;
    }
  }
  const active = enabled && !mismatch;
  const status = {
    mode: active ? 'shared' : compare && !mismatch ? 'shadow' : 'legacy',
    mismatch,
    revision: shared.revision,
    frames: compare ? shared.count : 0
  };
  if (compare && typeof console !== 'undefined' && console.log)
    console.log('BRAID U1', paint ? 'paint' : 'battle', JSON.stringify(status));
  return {
    status,
    tables: active ? shared.tables : original,
    variant(kind, name) {
      if (!active || !name) return name;
      const value = shared.variants[kind + '/' + name];
      if (!value) throw Error('Unknown game variant ' + kind + '/' + name);
      return value;
    }
  };
}
const data = compile();
const expected = Object.keys(data.variants);
function assemble(modules) {
  const originals = [];
  for (const [file, name] of slots) {
    const key = JSON.stringify(file + '.' + name);
    const match = new RegExp('((?:var|const) ' + name + ' = )(\\[[\\s\\d.,\\[\\]]+\\]|\\{[^}]*\\});', 'g');
    const hits = [...modules[file].matchAll(match)];
    assert.equal(hits.length, 1, 'review game table ' + key);
    originals.push(key + ':' + hits[0][2]);
    modules[file] = modules[file].replace(match, '$1gameView.tables[' + key + '];');
  }
  return (
    '\nconst gameView=(' +
    selectView.toString() +
    ')(options.sharedGameView,{' +
    originals.join(',') +
    '},' +
    JSON.stringify(data) +
    ',options.__paint,' +
    JSON.stringify(expected) +
    ');\n'
  );
}
module.exports = { assemble, selectView, data, expected };
