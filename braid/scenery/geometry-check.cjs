// FR-008. The control is written in the existing Builder coordinates, independently
// of the manifest adapter. Sample the terrain itself with no art assets loaded.
'use strict';
const assert = require('node:assert/strict');
const terrain = require('../terrain');
const water = require('../watercourse');
const { project, manifest } = require('./manifest.cjs');
const { profiles, readGeometry, compileMission } = require('./geometry.cjs');
const legacy = [
  { type: 'house', x: 100, z: 100, w: 20, h: 12, angle: 30, roof: 'clay' },
  { type: 'tree', x: 180, z: 80, r: 5 },
  { type: 'wall', x: 200, z: 100, x2: 224, z2: 100, w: 1 },
  { type: 'hedge', x: 160, z: 180, x2: 180, z2: 180, w: 3 },
  { type: 'trench', x: 80, z: 200, x2: 100, z2: 200, w: 4 },
  { type: 'foxhole', x: 110, z: 200, r: 2 },
  { type: 'crater', x: 125, z: 200, r: 3 },
  { type: 'road', x: 120, z: 300, x2: 180, z2: 300, w: 6 },
  { type: 'wall', skin: 'sandbags', x: 80, z: 325, x2: 110, z2: 325, w: 1 },
  { type: 'field', x: 190, z: 380, w: 25, h: 40, crop: 'wheat', angle: 0 }
];
const rows = [
  ['house/clay', 100, 100, 20, 12, Math.PI / 6],
  ['tree/ash', 180, 80, 10, 10],
  ['wall', 212, 100, 24, 1],
  ['hedge', 170, 180, 20, 3],
  ['trench', 90, 200, 20, 4],
  ['foxhole', 110, 200, 4, 4],
  ['crater', 125, 200, 6, 6],
  ['road', 150, 300, 60, 6],
  ['wall/sandbags', 95, 325, 30, 1],
  ['field/wheat', 190, 380, 25, 40],
  ['flowers', 150, 150, 8, 8],
  ['bridge/stone', 250, 250, 8, 22]
].map(([key, x, z, w, h, angle = 0], i) =>
  project({ key, instance: 'p' + i, x, z, size: [w, h], angle, source: 'builder' })
);
const build = (list = rows, options = {}) =>
  readGeometry(null, list, {
    sceneGeometry: 1,
    size: 500,
    watercourse: water('crossing', [250]),
    ...options
  });
const control = terrain.create({
  ...compileMission(500, legacy),
  destruction: true,
  watercourse: water('crossing', [250])
});
const candidate = build();
const unloaded = build(rows.map(({ id, physical, variant }) => ({ id, physical, variant })));
assert.equal(readGeometry(control, []), control);
assert.equal(readGeometry(control, rows, { sceneGeometry: 0 }), control);
assert.deepEqual(candidate.features, control.features);
assert.deepEqual(candidate.roads, control.roads);
assert.deepEqual(unloaded.features, control.features);
const h = control.buildingAt(100, 100);
assert.equal(h.doors.length, 2);
const probes = [];
const add = (x, z, tx, tz) => probes.push([x, z, tx, tz]);
for (const d of h.doors) {
  assert(candidate.free(d.x, d.z, 0.2));
  assert(!candidate.segmentBlocked(d.ox, d.oz, d.ix, d.iz, 0.15));
  for (const k of [-2, -1, -0.25, 0, 0.25, 1, 2])
    add(d.x + k * (d.ix - d.x), d.z + k * (d.iz - d.z), d.ox, d.oz);
}
for (const f of control.features.filter(f => ['bwall', 'sill'].includes(f.type))) {
  assert(!candidate.free(f.x, f.z, 0.1));
  add(f.x, f.z, 100, 100);
  add(100, 100, 2 * f.x - 100, 2 * f.z - 100);
}
for (const x of [179, 179.5, 180, 180.6, 181, 184, 186]) add(x, 80, 175, 80);
for (const z of [96, 99, 99.6, 100, 100.4, 101, 104]) add(212, z, 212, 95);
for (const x of [90, 110, 125]) for (const z of [196, 198, 200, 202, 204]) add(x, z, 90, 190);
for (const x of [245, 246, 250, 254, 255])
  for (const z of [238, 239, 244, 250, 256, 261, 262]) add(x, z, x, 232);
for (const [x, z] of [
  [150, 150],
  [170, 180],
  [150, 300],
  [95, 325],
  [190, 380]
])
  add(x, z, x, z - 5);
function sample(t, [x, z, a, b]) {
  return [
    t.free(x, z, 0.1),
    t.segmentBlocked(a, b, x, z, 0.1),
    t.moveCost(x, z),
    t.buildingAt(x, z)?.type,
    t.featureAt(x, z)?.type,
    t.watercourse.surface(x, z),
    ...['prone', 'crouch', 'stand'].flatMap(stance => {
      const eye = t.eye(x, z, stance);
      return [eye, t.los(a, b, x, z, 1.55, eye), t.protectedAt(x, z, stance, a, b)];
    })
  ];
}
function compare() {
  for (const p of probes)
    for (const other of [candidate, unloaded])
      assert.deepEqual(sample(other, p), sample(control, p), p.join(','));
}
compare();
assert(!candidate.free(180, 80, 0.1) && candidate.free(184, 80, 0.1));
assert(candidate.free(150, 150, 0.1));
assert.equal(candidate.moveCost(250, 250), 1.1);
assert.equal(candidate.watercourse.surface(255, 250), 'ford');
assert.equal(candidate.moveCost(255, 250), 0.49);
assert(!candidate.free(212, 100, 0.1));
for (const t of [control, candidate, unloaded]) t.impact(212, 100, 1, 'shell');
assert(candidate.free(212, 100, 0.1) && !candidate.free(203, 100, 0.1));
compare();
for (const t of [control, candidate, unloaded]) t.impact(180, 80, 2, 'shell');
assert(candidate.free(180, 80, 0.1));
compare();
assert(!build().free(180, 80, 0.1), 'damage leaked across revisions');
for (const d of Object.values(manifest.definitions)) assert.equal(profiles[d.id].profile, d.profile);
const bad = (i, changes) => ({ ...rows[i], physical: { ...rows[i].physical, ...changes } });
assert.throws(() => build([bad(1, { profile: 'flowers' })]), /profile/);
assert.throws(() => build([bad(0, { size: undefined })]), /size/);
assert.throws(() => build([bad(11, { x: 251 })]), /deck/);
assert.throws(() => build([...rows, rows[0]]), /duplicate/);
assert.throws(() => build([{ id: 'unknown', physical: {} }]), /unknown/);
assert.throws(
  () => build([project({ key: 'truck/allies', instance: 'other', x: 50, z: 50, size: [6, 3] })]),
  /source/
);
assert.throws(() => build([bad(1, { angle: NaN })]), /transform/);
// A stateful object binds the source generator's actual terrain rows. An
// extent or position change needs a new binding, even if art is identical.
const bench = project({ instance: 'seat', key: 'bench', x: 42, z: 24, angle: 0.3, size: [2.2, 0.64] });
const feature = { type: 'cwall', x: 42, z: 24, hw: 1.1, hd: 0.32, h: 0.85, a: 0.3, bench: true };
const source = { physical: structuredClone(bench.physical), features: [feature] };
const bindings = new Map([['seat', source]]);
const mixed = build([rows[1], bench, rows[0]], { bindings });
assert.deepEqual(
  mixed.features.slice(0, 3).map(f => f.type),
  ['hedge', 'cwall', 'floor']
);
const seats = build([bench], { bindings });
assert(!seats.free(42, 24, 0.1));
seats.impact(42, 24, 1, 'shell');
assert(seats.free(42, 24, 0.1));
assert.equal(feature.type, 'cwall');
assert(!('_bi' in feature), 'source mutated');
assert.throws(() => build([{ ...bench, physical: { ...bench.physical, x: 44 } }], { bindings }), /stale/);
assert.throws(
  () => build([bench], { bindings: new Map([['seat', { ...source, features: [feature, feature] }]]) }),
  /duplicate/
);
assert.throws(
  () => build([bench], { bindings: new Map([['seat', { ...source, features: [{ ...feature, hw: NaN }] }]]) }),
  /extent/
);
// A cropped canopy or unloaded texture must never define the trunk.
assert.deepEqual(
  build([{ ...rows[1], parts: [] }]).features,
  build([project({ key: 'tree/oak', instance: 'oak', x: 180, z: 80, size: [10, 10] })]).features
);
const vertical = build([
  project({ key: 'wall', instance: 'vertical', x: 100, z: 140, size: [10, 1], angle: Math.PI / 2 })
]);
assert(!vertical.free(100, 144, 0.1) && vertical.free(104, 140, 0.1));
const empty = Object.values(manifest.definitions)
  .filter(d => d.kind === 'decorative')
  .map(d => project({ key: d.id, instance: d.id, x: 90, z: 95, size: [2, 2] }));
assert.equal(build(empty).features.length, 0);
console.log(
  'M4:',
  Object.keys(profiles).length,
  'definitions,',
  probes.length,
  'probes x 3 states x 2 projections, cover, sight, movement, rollback and invalid inputs passed'
);
