// Spec 024 M5. Test-only source adapters. The reference scene is a 500 m
// window, not a new playable format or a change to any saved file.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const pin = require('../../../braid/scenery/hinterland-pin.json');
const live = require('../live.cjs');
const stock = live.bundle(require('../export.cjs').labOptions());
const campaign = require('../road/field/build.cjs')(stock);
const clone = value => JSON.parse(JSON.stringify(value));

// Read the actual assembled factories before they start a battle or bind a DOM.
function factory(script, boundary, result) {
  assert.equal(script.split(boundary).length, 2, 'ambiguous package boundary ' + boundary);
  return vm.runInNewContext(script.replace(boundary, 'return globalThis.' + result + ';\n' + boundary), {
    URLSearchParams
  })('{}');
}
const road = factory(campaign, 'const authored=options.road', 'MissionEngine');
let builder;
require('./export.cjs')((path, page) => {
  assert.equal(path, 'bundle/web/mission-builder.html');
  assert(page.includes(JSON.stringify(require('./crossings.json'))), 'missing shipped v2 save');
  const js = page.split('<script>')[1].split('</script>')[0];
  const parts = js.split("(() => { 'use strict';");
  assert.equal(parts.length, 2, 'Builder entry');
  const context = { window: {} };
  vm.runInNewContext(parts[0], context);
  builder = context.MissionEngine;
});
assert(builder && road && !stock.includes('const roadChapter='), 'package boundary');
for (let chapter = 1; chapter <= 6; chapter++) {
  const mission = require('../road/field/examples/m0' + chapter + '.braid.json');
  assert(campaign.includes(JSON.stringify(mission)), 'missing chapter ' + chapter);
  const stored = clone(road.sanitize(mission));
  assert.deepEqual(clone(builder.sanitize(stored)), stored, 'Builder failed to reopen chapter ' + chapter);
}
const crossing = require('./crossings.json');
const saved = clone(builder.sanitize(crossing));
assert.deepEqual(clone(road.sanitize(saved)), saved, 'campaign v2 round trip');
assert(saved.plan && saved.version === 2 && saved.objects.length === crossing.objects.length);

const mission = {
  format: 'braid-mission',
  version: 1,
  chapter: 2,
  seed: 107,
  name: 'Courtyard',
  size: 500,
  objects: [
    { type: 'field', x: 200, z: 200, w: 24, h: 18, crop: 'wheat' },
    { type: 'tree', x: 200, z: 200, r: 5 },
    { type: 'house', x: 100, z: 100, w: 20, h: 12, angle: 30, roof: 'clay' },
    { type: 'wall', x: 86, z: 88, x2: 114, z2: 88, w: 1 },
    { type: 'trench', x: 80, z: 200, x2: 100, z2: 200, w: 4 }
  ]
};
// Carrier geometry comes from the source, never from the image rectangles.
// The bridge, fence, parked truck, water and flowers are test overlays for
// formats that do not yet expose these entries in their authored palette.
const overlay = [
  ['rail', 'fence', 200, 197, 14, 1],
  ['van', 'truck/allies', 130, 110, 4, 8],
  ['bloom', 'flowers', 115, 110, 2, 2],
  ['water', 'river', 250, 250, 500, 18],
  ['span', 'bridge/stone', 250, 250, 8, 22]
];
function placement([instance, key, x, z, w, h, angle = 0], source = 'world') {
  return { instance, key, x, z, size: [w, h], angle, source };
}
function authored(engine, source) {
  const raw = clone(mission);
  if (source === 'builder') {
    delete raw.chapter;
    raw.version = 2;
    raw.plan = {};
  }
  const before = clone(raw);
  const draft = clone(engine.sanitize(raw));
  assert.deepEqual(clone(engine.sanitize(clone(draft))), draft, source + ' draft drift');
  assert.deepEqual(raw, before);
  const ids = ['crop', 'oak', 'home', 'court', 'bed'];
  const result = draft.objects.map((o, i) => {
    const angle = o.angle ? (o.angle * Math.PI) / 180 : 0;
    const variant = o.roof || o.crop;
    const key = variant ? o.type + '/' + variant : o.type;
    if (o.x2 !== undefined) {
      const dx = o.x2 - o.x,
        dz = o.z2 - o.z;
      return [ids[i], key, o.x + dx / 2, o.z + dz / 2, Math.hypot(dx, dz), o.w, Math.atan2(dz, dx)];
    }
    return [ids[i], key, o.x, o.z, o.w ?? 2 * o.r, o.h ?? 2 * o.r, angle];
  });
  return {
    rows: [...result, ...overlay].map(row => placement(row, source)),
    compiled: clone(engine.compile(draft))
  };
}

// Map features use half extents, canopy radius and trench half-width.
function existing() {
  const boundary = 'const b = BraidWorld.createBattle(options);';
  const terrain = factory(stock, boundary, 'BraidTerrain');
  const legacy = terrain.create({
    size: 500,
    features: [
      { type: 'hedge', x: 200, z: 200, r: 0.65, h: 5, canopy: 5 },
      { type: 'cwall', x: 100, z: 88, hw: 14, hd: 0.5, a: 0, h: 1.35 },
      { type: 'trench', x: 80, z: 200, x2: 100, z2: 200, w: 2, depth: 1.5 }
    ]
  });
  const [tree, wall, bed] = legacy.features;
  const room = terrain
    .building({ x: 100, z: 100, w: 20, d: 12, a: Math.PI / 6, doors: ['front', 'back'] })
    .find(f => f.type === 'building');
  const inputs = [
    ['crop', 'parcel/wheat', 200, 200, 24, 18],
    ['oak', 'terrain/' + tree.type, tree.x, tree.z, 2 * tree.canopy, 2 * tree.canopy],
    ['home', 'terrain/' + room.type, room.x, room.z, 2 * room.hw, 2 * room.hd, room.a],
    ['court', 'terrain/' + wall.type, wall.x, wall.z, 2 * wall.hw, 2 * wall.hd, wall.a],
    ['bed', 'terrain/' + bed.type, (bed.x + bed.x2) / 2, bed.z, bed.x2 - bed.x, bed.w * 2],
    ...overlay
  ];
  return { rows: inputs.map(row => placement(row)) };
}

function landscape(file) {
  const saves = require('./scene-legacy.json');
  assert.deepEqual(
    saves.map(s => s.version),
    [1, 2, 3, 4, 5]
  );
  assert(file, 'Pass the #1418 tools/defold/mission/hinterland.js file at ' + pin.revision);
  const src = fs.readFileSync(file);
  const blob = createHash('sha1')
    .update('blob ' + src.length + '\0')
    .update(src)
    .digest('hex');
  assert.equal(blob, pin.files['tools/defold/mission/hinterland.js'], 'Hinterland reader provenance');
  const context = {};
  vm.runInNewContext(src.toString(), context);
  const H = context.BraidHinterland;
  let map;
  for (const save of saves) {
    map = H.restore(clone(save));
    assert.deepEqual(clone(H.snapshot(map)), save, 'landscape v' + save.version);
  }
  assert.throws(() => H.restore({ ...saves[4], version: 6 }), /version/);
  assert.equal(map.coordinates, 'north-west-positive-down');
  // Exercise a real generated bridge too, independently of the shared sample.
  const span = map.bridges[0];
  const { project } = require('../../../braid/scenery/manifest.cjs');
  const { physical } = project({
    key: 'bridge/' + span.kind,
    instance: span.id,
    x: span.x,
    y: span.y,
    height: map.size,
    space: 'northwest',
    source: 'landscape',
    size: [span.length, span.width],
    angle: span.angle
  });
  assert.equal(physical.z, map.size - span.y);
  assert.equal(physical.angle, -span.angle);
  assert.deepEqual(physical.size, [span.length, span.width]);
  const rows = [
    ['crop', 'parcel/wheat', 200, 800, 24, 18],
    ['oak', 'oak', 200, 800, 10, 10],
    ['home', 'house/clay', 100, 900, 20, 12, -Math.PI / 6],
    ['court', 'wall', 100, 912, 28, 1],
    ['bed', 'trench/stamp', 90, 800, 20, 4],
    ['rail', 'fence', 200, 803, 14, 1],
    ['van', 'truck/allies', 130, 890, 4, 8],
    ['bloom', 'flowers', 115, 890, 2, 2],
    ['water', 'river', 250, 750, 500, 18],
    ['span', 'bridge/stone', 250, 750, 8, 22]
  ].map(([instance, key, x, y, w, h, angle = 0]) => ({
    instance,
    key,
    source: 'landscape',
    space: 'northwest',
    height: map.size,
    x,
    y,
    angle,
    size: [w, h]
  }));
  return { rows };
}
module.exports = file => ({
  maps: existing(),
  campaign: authored(road, 'world'),
  builder: authored(builder, 'builder'),
  hinterland: landscape(file)
});
