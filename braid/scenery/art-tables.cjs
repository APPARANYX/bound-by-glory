'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.resolve(__dirname, '../../tools/defold');
const read = file => fs.readFileSync(path.resolve(dir, file), 'utf8');
// Read otherwise private, literal art tables. An exporter rename must be reviewed.
function table(file, name, pattern) {
  const code = read(file);
  const m = code.match(new RegExp('\\b' + name + '\\s*=\\s*(' + pattern + ')\\s*;'));
  assert(m, 'missing ' + file + ' ' + name);
  return structuredClone(vm.runInNewContext('(' + m[1] + ')'));
}
function named(file, name) {
  return table(file, name, '\\{[^}]*\\}');
}
function frames(file, name) {
  return table(file, name, '\\[[\\d.,\\s\\[\\]]+\\]');
}

// Feed M1 and M2 from the same literals. Do not execute the browser painters.
function artTables() {
  const terrain = '../../braid/terrain-art.js',
    climate = '../../braid/climate.js';
  const ground = named(terrain, 'frames'),
    rows = [];
  function add(source, sheet, values, prefix = '', start = 0) {
    for (const [k, rect] of Object.entries(values)) {
      const key = prefix + (Array.isArray(values) ? Number(k) + start : k);
      rows.push({ source: 'art.' + source, key, sheet, rect });
    }
  }
  add('regional', 'normandy-regions', frames(terrain, 'regionalFrames'), 'regional/');
  add('village', 'normandy-village', named(terrain, 'villageFrames'), 'village/');
  add('frames', 'terrain-normandy', ground);
  add('props', 'normandy-town', frames(climate, 'frames'), 'prop/');
  add('props', 'normandy-port', frames(climate, 'marine'), 'prop/', 16);
  add('street', 'normandy-life', frames('../../braid/street-life.js', 'frames'), 'street/');
  add('woodland', 'normandy-woodland', frames('../../braid/woodland.js', 'frames'), 'woodland/');
  add('cars', 'normandy-cars', frames(climate, 'carCuts'), 'car/', 1);
  add('garden', 'normandy-gardens', named(climate, 'gardenCuts'));
  return { ground, rows };
}
// Builder draws the facade-inclusive crop. Campaign roofs use a different inset.
function builderTables() {
  const file = 'mission/paint.js',
    code = read(file);
  const match = code.match(/const frame = (\{ clay: [^}]*\})\[roof\]/);
  assert(match && code.includes('frame[0], frame[1], 588, 365'), 'review Builder facades');
  const facades = structuredClone(vm.runInNewContext('(' + match[1] + ')'));
  const result = {};
  function add(key, rect, sheet = 'normandy-village') {
    result['builder/' + key] = { sheet, rect };
  }
  for (const [key, pos] of Object.entries(facades)) add(key, [...pos, 588, 365]);
  assert(
    code.includes('village, 26, 842, 430, 77') && code.includes('village, 21, 840, (1212 * k) / full, 82')
  );
  assert(code.includes('t.atlas, 859, 942, 349, 221'));
  add('steps', [26, 842, 430, 77]);
  add('wall', [21, 840, 1212, 82]);
  add('trench', [859, 942, 349, 221], 'terrain-normandy');
  assert(code.includes('x * 240 + 3, y * 240 + 3, 234, 234'));
  const cells = code.match(/const woodland = (\[[\d.,\s\[\]]+\])\.map/);
  assert(cells, 'review Builder woodland');
  JSON.parse(cells[1]).forEach(([x, y], i) =>
    add('woodland/' + i, [x * 240 + 3, y * 240 + 3, 234, 234], 'normandy-woodland')
  );
  return result;
}
module.exports = { artTables, builderTables, frames, named };
