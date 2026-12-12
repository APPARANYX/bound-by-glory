#!/usr/bin/env node
'use strict';
/* Real-crew contract: transport selects the squad's existing role-specific
   FBX soldier identity, binds one presentation seat and never imports a
   replacement rig for each passenger. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const modulePath = 'battle/modules/59-strategic-truck-visual.js';
const code = fs.readFileSync(modulePath, 'utf8');
const backend = fs.readFileSync('battle/modules/53-fbx-soldier-backend.js', 'utf8');
const render = fs.readFileSync('battle/modules/52-fbx-render-lod.js', 'utf8');
const seatJson = JSON.parse(fs.readFileSync('docs/reference/german_transport-seats.json', 'utf8'));
const systems = {};
const models = {
  us: { default: 'us-paratrooper.fbx', gunner: 'us-gunner.fbx', scout: 'us-scout.fbx' },
  ge: { default: 'ge-paratrooper.fbx', engineer: 'ge-engineer.fbx', sergeant: 'ge-captain.fbx' }
};
const window = {
  location: { search: '?strategicInterception=1&motorTransport=1' },
  BattleModules: {
    registerSystem: (id, spec) => {
      systems[id] = spec;
    }
  },
  BattleFbxSoldier: { models },
  BattleFbxClipMixer: { create: () => ({ sampleLayer: () => 1 }) },
  GTLog: () => {}
};
vm.runInNewContext(fs.readFileSync('battle/core-runtime.js', 'utf8'), { window, console });
vm.runInNewContext(
  code,
  { window, console, Set, Map, WeakMap, Math, Array, Promise, isFinite },
  { filename: modulePath }
);
const api = window.BattleTransportVehicleVisual;
assert.ok(api);
assert.ok(systems['strategic-truck-visual']);
assert.equal(api.vehicleForFaction('us'), 'german_transport.fbx');
assert.equal(api.vehicleForFaction('ge'), 'german_transport.fbx');
assert.equal(api.vehicleForFaction('fr'), null);
assert.equal(api.soldierModelForFaction('us'), 'us-paratrooper.fbx');
assert.equal(api.soldierModelForFaction('ge'), 'ge-paratrooper.fbx');
assert.equal(api.soldierModelForFaction('fr'), null);
const scout = { id: 10, _fbx: { lib: { file: 'us-scout.fbx' } } };
const gunner = { id: 11, _fbx: { lib: { file: 'us-gunner.fbx' } } };
assert.equal(api.modelForSoldier(scout), 'us-scout.fbx');
assert.equal(api.modelForSoldier(gunner), 'us-gunner.fbx');
assert.equal(api.modelForSoldier({}), null);

/* #869 (Ivan's call D): the truck rests on the plane through its four wheel contacts, not on the terrain
   height at its centre. On a 10% grade along its heading the nose pitches up and both ends touch; across a
   cross-slope it rolls; on flat ground it is level. Presentation only (pure pose). */
{
  assert.equal(typeof api.groundPose, 'function', 'the four-contact ground pose is exposed');
  assert.equal(api.truckGrounding(), true, 'grounding is on by default');
  const front = 1.86,
    rear = -1.86,
    half = 0.9;
  const flat = api.groundPose(() => 3, 10, 20, 0.4, front, rear, half);
  assert.ok(Math.abs(flat.y - 3) < 1e-9 && Math.abs(flat.pitch) < 1e-9 && Math.abs(flat.roll) < 1e-9, 'level on flat ground');
  /* Heading +z (yaw 0) up a 10% grade in z. */
  const grade = (x, z) => 0.1 * z;
  const up = api.groundPose(grade, 0, 50, 0, front, rear, half);
  assert.ok(Math.abs(up.y - 5) < 1e-9, 'body height on the plane under its origin');
  assert.ok(up.pitch < -0.09 && up.pitch > -0.11, 'nose up the slope (left-handed: negative x rotation): ' + up.pitch);
  /* Each wheel contact lies on the terrain: rotate the contact offsets by the pose and compare. */
  const dz = front * Math.cos(up.pitch),
    dy = -front * Math.sin(up.pitch);
  assert.ok(Math.abs(up.y + dy - grade(0, 50 + dz)) < 0.01, 'front tyres touch the ground');
  assert.ok(Math.abs(up.y - dy - grade(0, 50 - dz)) < 0.01, 'rear tyres touch the ground');
  /* The old centre-only pose leaves the low end above the terrain: the reported float, here 0.19 m. */
  assert.ok(grade(0, 50 - 1.86) < 5 - 0.18, 'fixture: a level body at centre height floats at the rear');
  /* Cross-slope: the right side (+x for yaw 0) higher. */
  const side = api.groundPose((x, z) => 0.2 * x, 0, 0, 0, front, rear, half);
  assert.ok(side.roll > 0.19 && side.roll < 0.21, 'rolls with the cross-slope: ' + side.roll);
  assert.ok(Math.abs(side.pitch) < 1e-9);
}
const actualSeat = {
  vehicleId: 'squad/10',
  seatIndex: 2,
  seatName: 'Right 2',
  animation: 'Truck - Sitting 2.fbx',
  originalModel: 'us-gunner.fbx',
  phase: 'embarked'
};
gunner._vehiclePresentation = actualSeat;
assert.deepEqual(JSON.parse(JSON.stringify(api.seatForSoldier(gunner))), {
  vehicleId: 'squad/10',
  seatIndex: 2,
  seatName: 'Right 2',
  animation: 'Truck - Sitting 2.fbx',
  model: 'us-gunner.fbx',
  phase: 'embarked'
});
assert.equal(api.seatForSoldier(scout), null);
assert.equal(seatJson.version, 1);
assert.equal(seatJson.vehicle, 'german_transport.fbx');
assert.deepEqual(JSON.parse(JSON.stringify(api.seats())), seatJson.seats);
assert.equal(api.seats().length, 10);
assert.deepEqual(
  [...new Set(api.seats().map(s => s.clip))].sort(),
  ['Truck - Driving.fbx', 'Truck - Sitting 1.fbx', 'Truck - Sitting 2.fbx', 'Truck - Sitting 3.fbx'].sort()
);
assert.equal(api.assignmentCount({ members: [scout, gunner] }), 2);
assert.equal(api.assignmentCount({ members: [{ id: 1, dead: true }, gunner] }), 1);
const sim = {
  scene: { metadata: { battleScenario: { profile: 'strategic' } } },
  factions: { us: { squads: [] }, ge: { squads: [] } }
};
assert.ok(api.enabled(sim));
const before = JSON.stringify(sim);
systems['strategic-truck-visual'].onSimulationStep(sim, { dt: 1 });
assert.equal(JSON.stringify(sim), before, 'Missing Babylon graphics must not mutate the simulation');
assert.ok(
  !code.includes("ImportMeshAsync('', 'file:', file, scene, undefined, '.fbx')") ||
    code.match(/ImportMeshAsync/g).length === 1,
  'Only the shared truck source may be imported'
);
assert.ok(
  !code.includes('ImportAnimationsAsync'),
  'Never import Truck clips separately for each seated soldier'
);
assert.ok(!code.includes('function loadRider'), 'No mannequin or one-at-a-time per-passenger asset loader');
assert.ok(code.includes('fx._vehicleSeat = presentation'), 'Actual FBX soldier must own its seat assignment');
assert.ok(
  code.includes('soldier._vehiclePresentation = presentation'),
  'Live soldier must expose the vehicle seat, animation and identity'
);
assert.ok(code.includes('delete fx._vehicleSeat'), 'Dismount must restore on-foot pose authority');
assert.ok(code.includes('restoreTransform(fx.holder'), 'Original rig must be reparented back after dismount');
assert.ok(code.includes('seatIndex: member.index'), 'Seat association must be explicit');
assert.ok(
  code.includes("['boarding', 'embarked', 'disembarking'].indexOf(entry.phase) < 0"),
  'Only occupied seats in active transport phases may remain attached'
);
assert.ok(
  code.includes('member.index >= entry.boardedCount'),
  'Original soldiers must enter one verified seat at a time'
);
assert.ok(backend.includes('prepareVehicleClips: prepareVehicleClips'));
assert.ok(backend.includes('vehiclePoseClip: function (soldier, seatFile)'));
assert.ok(
  backend.includes('retargetClips(targetLib, clipRigs[key]'),
  'Pose clips must be retargeted to existing models using source rest frames'
);
assert.ok(
  code.includes('function wheelRoots(visual, name)'),
  'Wheel groups must be explicitly named and independently located'
);
assert.ok(
  code.includes('function attachAxlePivots(entry)'),
  'Each truck instance owns its front and rear axle pivots'
);
assert.ok(
  code.includes('node.setParent(pivot)'),
  'Wheel meshes must retain their imported world pose during pivot setup'
);
assert.ok(
  code.includes('function spinAxles(entry, transport, position)'),
  'Wheel rotation must be driven by carrier movement'
);
assert.ok(
  code.includes("transport.phase !== 'embarked'"),
  'Stationary and dismounted vehicles must not rotate their wheels'
);
assert.match(
  code,
  /traveled\)\s*\/\s*wheel\.radius/,
  'Wheel roll must use distance / tire radius, not arbitrary frame speed'
);
assert.ok(
  render.includes('fx._vehicleSeat.applyPose(fx)'),
  'On-foot animation should not overwrite seated pose'
);
window.location.search = '';
assert.equal(api.enabled(sim), true, 'truck meshes are visible by default on strategic maps');
for (const search of [
  '?strategicInterception=0',
  '?motorTransport=0',
  '?truckVisual=0'
]) {
  window.location.search = search;
  assert.equal(api.enabled(sim), false);
}
sim.scene.metadata.battleScenario.profile = 'default';
window.location.search = '?strategicInterception=1&motorTransport=1';
assert.equal(api.enabled(sim), false);
assert.ok(!/\.root\.position\.(x|y|z)\s*=/.test(code), 'Visuals must not own movement');
for (const name of [
  'german_transport.fbx',
  'Truck - Driving.fbx',
  'Truck - Sitting 1.fbx',
  'Truck - Sitting 2.fbx',
  'Truck - Sitting 3.fbx'
]) {
  const dir = name.startsWith('Truck') ? 'Assets/animations' : 'Assets/vehicles';
  assert.ok(fs.statSync(dir + '/' + name).size > 0, 'Missing scene asset ' + name);
}
console.log(
  'PASS 5km live truck crew: unchanged actor identities, original role models, per-seat presentation, shared clip prewarm, restore on dismount and simulation flag isolation'
);
