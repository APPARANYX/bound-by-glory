'use strict';
// Reproduce the offline #1418 input from a separate checkout. Never fetch or execute
// the moving PR branch in CI. Refresh pins and the fixture together after review.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const pin = require('./hinterland-pin.json');

function verify(dir) {
  const root = path.resolve(dir);
  for (const [file, hash] of Object.entries(pin.files)) {
    const bytes = fs.readFileSync(path.join(root, file));
    const actual = createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex');
    assert.equal(actual, hash, '#1418 source differs at ' + file);
  }
  return root;
}
function collect(dir) {
  const root = verify(dir);
  const folder = path.join(root, 'tools/defold/mission');
  const H = require(path.join(folder, 'hinterland.js'));
  const art = require(path.join(folder, 'scenery-library.js'));
  const paint = require(path.join(folder, 'hinterland-paint.js'));
  const counts = {};
  function add(group, key, n = 1) {
    if (n === 0) return;
    const bucket = (counts['hinterland.' + group] ??= {});
    bucket[key] = (bucket[key] ?? 0) + n;
  }
  assert(
    fs
      .readFileSync(path.join(folder, 'editor.js'), 'utf8')
      .includes('terrainTypes = BraidScenery.missionTypes')
  );
  const labels = new Set();
  for (const [key, item] of Object.entries(art.objects)) {
    assert(!labels.has(item.label), 'duplicate picker ' + item.label);
    labels.add(item.label);
    add('library', key);
    for (const variant of Object.keys(item.variants || {})) add('variants', key + '/' + variant);
  }
  for (const key of art.missionTypes) add('builder', key);
  for (const key of Object.keys(art.landscapeFrames)) add('parts', key);
  for (const [key, frames] of Object.entries(art.sheetFrames)) {
    const [width, height] = art.sheetSizes[key];
    assert(art.validSheet(key, { width, height }), key);
    add('sheets', 'sheet/' + key, frames.length);
  }
  for (const key of Object.keys(art.game.truck.parts)) add('parts', 'truck/' + key);
  add('parts', 'trench/stamp', art.game.stamps.length);
  add('parts', 'trench/bay', art.game.bays.length);
  const emit = fs.readFileSync(path.join(folder, 'export.cjs'), 'utf8');
  for (const key of [
    'hinterland-game.js',
    'hinterland.js',
    'hinterland-paint.js',
    'scenery-library.js',
    'hinterland-preview.js',
    'hinterland.html'
  ]) {
    assert(emit.includes(key), 'missing authoring export ' + key);
    add('export', 'package/' + key);
  }
  const fixtures = [];
  const versions = new Set();
  function inspect(m) {
    if (!versions.has(m.version)) {
      const snapshot = H.snapshot(m);
      assert.deepEqual(H.snapshot(H.restore(JSON.parse(JSON.stringify(snapshot)))), snapshot);
      versions.add(m.version);
    }
    const group = 'v' + m.version;
    const count = (key, n) => add(group, key, n);
    for (const [key, list] of Object.entries(m)) {
      if (!Array.isArray(list)) continue;
      switch (key) {
        case 'settlements':
        case 'farms':
          for (const s of list) {
            count('site/' + s.kind);
            count('tree', s.orchard.length);
            if (s.local?.length) count('road');
            for (const b of s.buildings) {
              count('house/' + b.roof);
              if (b.role) count('role/' + b.role);
            }
          }
          break;
        case 'blocks':
          for (const b of list) {
            count('block/' + b.kind);
            if (b.kind !== 'housing') continue;
            const plan = paint.urbanBlock(b);
            count('road', plan.streets.length);
            for (const parcel of plan.parcels) {
              count('house', parcel.roofs.length);
              count('lane', parcel.lanes.length);
              if (parcel.yard.length) {
                count(b.seed % 2 ? 'cart' : 'crates');
                count('tree', parcel.yard.length - 1);
              }
            }
          }
          break;
        case 'camps':
          for (const c of list) {
            if (c.trenches) count('trench');
            if (c.defenses) count('defenses');
            if (c.base) {
              count('base');
              count('truck/' + c.side, art.game.truck.poses[c.side].length);
            }
          }
          break;
        case 'coast':
          count('coast', list.length ? 1 : 0);
          break;
        case 'hedges':
          for (const h of list) count(h.kind ?? (m.version < 4 ? 'hedge' : 'unknown-boundary'));
          break;
        case 'parcels':
          for (const p of list) count('parcel/' + p.kind);
          break;
        case 'waterways':
          for (const w of list) count(w.kind);
          break;
        case 'bridges':
          for (const b of list) count('bridge/' + b.kind);
          break;
        default: {
          const type = {
            roads: 'road',
            markers: 'landscape-marker',
            ponds: 'pond',
            lanes: 'lane',
            spawns: 'spawn',
            docks: 'dock',
            scars: 'crater'
          }[key];
          assert(type, 'unclassified landscape collection ' + key);
          count(type, list.length);
        }
      }
    }
    if (m.version >= 4) {
      const layout = paint.scenery(m);
      count('ditch', layout.ditches.length);
      for (const p of layout.props) count(p.kind + '/' + p.variant);
    }
    const o = m.options;
    fixtures.push(
      [
        m.version,
        m.seed,
        m.size,
        o?.layout || 'country',
        o?.bases,
        o?.region,
        o?.season,
        o?.light,
        o?.weather
      ].join('/')
    );
  }
  for (const version of [1, 2, 3]) inspect(H.generate(107, version));
  // Each size and layout gets every seed. Rotate the other options.
  for (const [i, layout] of H.choices.layout.entries()) {
    for (const [k, size] of H.choices.size.entries())
      for (const [j, seed] of [0, 107, 4294967295].entries()) {
        const side = ['off', 'allies', 'axis', 'both'][(i + j + k) % 4];
        inspect(
          H.create(seed, {
            layout,
            size,
            bases: side,
            trenches: side,
            defenses: side,
            region: H.choices.region[(i + k) % 5],
            season: j === 0 ? 'winter' : 'summer',
            light: j === 2 ? 'night' : 'noon',
            weather: j === 1 ? 'rain' : 'clear'
          })
        );
      }
  }
  assert.deepEqual([...versions].sort(), [1, 2, 3, 4, 5]);
  return {
    revision: pin.revision,
    columns: 'version/seed/size/layout/groups/region/season/light/weather',
    fixtures,
    counts
  };
}
module.exports = collect;
module.exports.verify = verify;
if (require.main === module) console.log(JSON.stringify(collect(process.argv[2]), null, 2));
