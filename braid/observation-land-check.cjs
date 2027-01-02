'use strict';
// Spec 027 T003. Exercise the real compiler and the same Terrain instance.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const terrain = require('./terrain.js');
const root = { BraidTerrain: terrain, BraidNests: require('./nests.js') };
vm.runInNewContext(
  fs.readFileSync(require.resolve('../tools/defold/road/field/studio/engine.js'), 'utf8'),
  root
);
const compile = raw => structuredClone(root.MissionEngine.compile(raw));
const enabled = map => terrain.create({ ...map, observationLand: map });
assert.ok(!('observationProfiles' in terrain.create({})));
const editor = require('../tools/defold/mission/templates.js')('bocage', 400);
const mission = require('../tools/defold/road/field/examples/m01.braid.json');
for (const raw of [mission, editor]) {
  const map = compile(JSON.parse(JSON.stringify(raw)));
  const world = enabled(map),
    view = world.observationProfiles;
  const field = map.fields.find(f => f.crop === 'wheat' && view.at(f.x, f.z) === 'wheat');
  assert.ok(field, raw.name);
  assert.equal(view.missing, 0);
  field.crop = 'plough';
  map.revision = 1;
  assert.equal(view.at(field.x, field.z), 'open');
  assert.equal(enabled(compile(raw)).observationProfiles.at(field.x, field.z), 'wheat');
}
const built = require('./world.js').createBattle({ scenario: 'countryside', seed: 3 });
const trees = built.covers.filter(o => o.type === 'hedge' && o.h >= 4);
const controls = enabled({
  size: built.size,
  features: structuredClone(built.covers),
  roads: built.terrain.roads
});
assert.ok(trees.some(f => controls.observationProfiles.at(f.x, f.z) === 'woods'));
assert.ok(
  built.covers.some(f => f.type === 'hedgerow' && controls.observationProfiles.at(f.x, f.z) === 'hedge')
);
console.log('G8a compiled mission, editor reload and built-in profiles passed');
// Hinterland parcel schema, staged data only. Adjacent polygons share the edge.
const square = x => [
  [x, 25],
  [x + 50, 25],
  [x + 50, 75],
  [x, 75]
];
const map = {
  size: 5000,
  revision: 0,
  features: [],
  parcels: [
    { kind: 'wood', points: square(1900) },
    { kind: 'wheat', points: square(1950) }
  ],
  fields: [{ type: 'field', x: 2550, z: 2300, w: 30, h: 10, angle: 90, crop: 'wheat' }]
};
const land = enabled(map),
  view = land.observationProfiles;
assert.equal(view.at(1949.99, 50), 'woods');
assert.equal(view.at(1950, 50), 'wheat');
assert.equal(view.at(2000, 50), 'open');
assert.equal(view.at(2550, 2312), 'wheat');
assert.equal(view.at(2562, 2300), 'open');
assert.equal(view.at(5000, 5000), 'open');
assert.equal(view.at(-1, 0), null);
assert.equal(view.at(NaN, 2), null);
assert.equal(view.missing, 0);
map.parcels[0].kind = 'unknown';
map.revision++;
assert.equal(view.missing, 1);
assert.equal(view.at(1905, 50), 'open');
const tree = { type: 'hedge', x: 30, z: 30, r: 0.65, canopy: 8, h: 5 };
const t = enabled({ size: 500, destruction: true, features: [tree, { ...tree, x: 80, skin: 2 }] });
assert.equal(t.observationProfiles.at(36, 30), 'woods');
assert.equal(t.observationProfiles.at(86, 30), 'open');
tree.type = 'stump';
t.damage.revision++;
assert.equal(t.observationProfiles.at(36, 30), 'open');
console.log(
  'G8a parcel fixture, seam, rotation, missing profile, damage revision and decorative exclusion passed'
);
const damaged = enabled({ fields: [{ type: 'field', crop: 'wheat' }], parcels: {}, features: [] });
assert.equal(damaged.observationProfiles.missing, 2);
assert.equal(damaged.observationProfiles.at(40, 40), 'open');
const road = enabled({
  fields: [{ type: 'field', crop: 'wheat', x: 60, z: 60, w: 50, h: 50, angle: 0 }],
  roads: [
    {
      pts: [
        [30, 60],
        [90, 60]
      ],
      w: 10
    }
  ]
});
assert.equal(road.observationProfiles.at(60, 60), 'open');
assert.equal(road.observationProfiles.at(60, 78), 'wheat');
assert.doesNotThrow(() => new vm.Script(require('../tools/defold/road/field/shared.cjs').source('terrain')));
console.log('G8a field road exclusion, malformed data fallback and campaign build adapter passed');
