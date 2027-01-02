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

// Native authoring coordinates differ from the simulation's [x,z] pairs.
const native = {
  format: 'braid-landscape',
  coordinates: 'north-west-positive-down',
  size: 2000,
  parcels: [{ kind: 'wheat', points: square(1200) }],
  hedges: [
    {
      kind: 'hedge',
      width: 4,
      points: [
        [1210, 30],
        [1210, 70]
      ]
    },
    {
      kind: 'fence',
      width: 4,
      points: [
        [1220, 30],
        [1220, 70]
      ]
    }
  ],
  roads: [
    {
      width: 6,
      points: [
        [1200, 40],
        [1250, 40]
      ]
    }
  ],
  lanes: [
    {
      width: 4,
      points: [
        [1200, 65],
        [1250, 65]
      ]
    }
  ]
};
const rawView = () => terrain.create({ size: native.size, observationLand: native }).observationProfiles;
const generated = rawView();
assert.equal(generated.at(1220, 1950), 'wheat');
assert.equal(generated.at(1220, 50), 'open');
assert.equal(generated.at(1210, 1950), 'hedge');
assert.equal(generated.at(1210, 1960), 'open');
assert.equal(generated.at(1240, 1935), 'open');
assert.equal(generated.missing, 0);
native.coordinates = 'unsupported';
native.revision = 1;
assert.ok(generated.missing > 0);
assert.equal(generated.at(1220, 1950), 'open');
console.log('G8a north-west origin, world control, hedge, road and lane passed');

const rootIndex = process.argv.indexOf('--hinterland');
if (rootIndex >= 0) {
  const pinned = require('./scenery/hinterland.cjs').verify(process.argv[rootIndex + 1]);
  const H = require(require('node:path').join(pinned, 'tools/defold/mission/hinterland.js'));
  for (const size of [2000, 5000]) {
    const source = H.create(107, { layout: 'country', size });
    const profiles = terrain.create({ size, observationLand: source }).observationProfiles;
    assert.equal(profiles.missing, 0);
    if (size === 2000) {
      assert.equal(profiles.at(675.09, 1730.04), 'wheat');
      assert.equal(profiles.at(116.09, 1987.89), 'hedge');
    }
    const [x, y] = source.roads[0].points[1];
    assert.equal(profiles.at(x, size - y), 'open');
    console.log('Pinned #1418 country', size, source.parcels.length, 'parcels');
  }
}
