'use strict';

const assert = require('node:assert/strict');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

function close(a, b, epsilon = 1e-9) {
  assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b}`);
}

// Defaults and the public effective-config surface.
{
  const { lab } = range('labMode=soldier&labRole=gunner');
  const config = lab.effectiveConfig();
  assert.equal(config.drill.targetDistanceM, 35);
  assert.equal(config.drill.soldierStart, null);
  assert.equal(config.drill.coverFeatures, null);
  assert.equal(config.tunables['take-cover.maxRange'], 50, '#879 R: take-cover searches out to 50 m');
  assert.equal(config.tunables['take-cover.searchInterval'], 0.9);
  assert.equal(config.tunables['take-cover.personalPaceFraction'], 0.58);
  assert.equal(lab.snapshot().effectiveConfig.drill.targetDistanceM, 35);
}
// ?coverSearchRange=0 restores the 26 m default, the lab's too; reset returns to it.
{
  const { lab } = range('labMode=soldier&labRole=gunner&coverSearchRange=0');
  assert.equal(lab.effectiveConfig().tunables['take-cover.maxRange'], 26);
  lab.applyTunables({ 'take-cover.maxRange': 40 });
  assert.equal(
    lab.effectiveConfig().tunables['take-cover.maxRange'],
    40,
    'an explicit tuning still overrides'
  );
}

// A 100 m wall is not discovered at the production default, and the S1-only knob finds it.
{
  const { root, sim, lab } = range('labMode=soldier&labRole=rifleman');
  const configured = lab.configure({ targetDistanceM: 120, coverOffsetM: 100 });
  assert.equal(configured.ok, true, 'drill geometry can be configured');
  assert.equal(configured.mode, 'geometry-rebuild');
  assert.equal(sim.rosterOf('ge')[0].root.position.z, 60);
  assert.equal(sim.rosterOf('us')[0].root.position.z, -60);

  const man = sim.rosterOf('us')[0];
  const threat = sim.rosterOf('ge')[0];
  const defaultCover = root.BattleEngagement.findCover(man, sim, { threat });
  assert.equal(defaultCover, null, 'the production 26 m default refuses a 100 m cover');

  const tuned = lab.applyTunables({ 'take-cover.maxRange': 120 });
  assert.equal(tuned.ok, true);
  assert.equal(tuned.effectiveConfig.tunables['take-cover.maxRange'], 120);
  const candidate = root.BattleEngagement.findCover(man, sim, {
    threat,
    maxRange: lab.effectiveConfig().tunables['take-cover.maxRange']
  });
  assert.ok(candidate, 'the S1 override makes the 100 m cover discoverable');
  assert.ok(candidate.distance > 95 && candidate.distance < 105, 'native slot distance is about 100 m');
  root.BattleCoverPositions.release(man, sim, 'tuning-check');

  lab.reset();
  lab.advance(500);
  assert.ok(
    lab.snapshot().soldier.timeline.some(row => row.reason === 'soldier-skill:take-cover'),
    'the S1 decision uses the tuned range, not only the direct cover query'
  );
}

// Numeric tuning uses actor reset, preserves tunables, and does not rebuild geometry.
{
  const { sim, lab, cover, disposed } = range('labMode=soldier&labRole=rifleman');
  const obstacles = sim.obstacles;
  const beforeDisposed = disposed();
  const tuned = lab.applyTunables(
    { 'take-cover.searchInterval': 1.5, 'take-cover.personalPaceFraction': 0.8 },
    { reset: false }
  );
  assert.equal(tuned.ok, true);
  assert.equal(sim.obstacles, obstacles, 'numeric tuning keeps the same obstacle array');
  assert.equal(disposed(), beforeDisposed, 'numeric tuning does not dispose cover meshes');
  const resetResult = lab.reset();
  assert.equal(resetResult.ok, true);
  assert.equal(lab.effectiveConfig().tunables['take-cover.searchInterval'], 1.5);
  assert.equal(lab.effectiveConfig().tunables['take-cover.personalPaceFraction'], 0.8);
  lab.advance(30);
  const first = lab.snapshot().soldier;
  lab.reset();
  lab.advance(30);
  assert.deepEqual(lab.snapshot().soldier, first, 'same-seed replay keeps the tuned timeline');
  assert.equal(sim.obstacles, obstacles);
  assert.equal(disposed(), beforeDisposed);
  assert.equal(cover.obstacles, obstacles);
}

// Geometry changes rebuild the scenario and physical cover, then replay identically.
{
  const { sim, lab, cover, disposed } = range('labMode=soldier&labRole=rifleman');
  const beforeDisposed = disposed();
  const result = lab.configure({ targetDistanceM: 120, coverOffsetM: 40 });
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'geometry-rebuild');
  assert.equal(sim.rosterOf('us')[0].root.position.z, -60);
  assert.equal(sim.rosterOf('ge')[0].root.position.z, 60);
  assert.equal(lab.effectiveConfig().drill.coverOffsetM, 40);
  assert.notEqual(sim.obstacles, cover.obstacles, 'a new obstacle array is installed');
  assert.ok(disposed() > beforeDisposed, 'the old lab cover meshes are disposed');
  const first = lab.snapshot().soldier;
  lab.reset();
  assert.deepEqual(lab.snapshot().soldier, first, 'geometry reset preserves the same-seed timeline');
}

// Drag/drop placement uses the native spawn owner and replays identically.
{
  const { sim, lab } = range('labMode=soldier&labRole=rifleman');
  const moved = lab.moveSoldierStart(20, -30);
  assert.equal(moved.ok, true);
  assert.deepEqual(lab.effectiveConfig().drill.soldierStart, { x: 20, z: -30 });
  assert.equal(sim.rosterOf('us')[0].root.position.x, 20);
  assert.equal(sim.rosterOf('us')[0].root.position.z, -30);
  lab.advance(20);
  const first = lab.snapshot().soldier;
  lab.reset();
  lab.advance(20);
  assert.deepEqual(lab.snapshot().soldier, first, 'moved spawn replays with the same seed');
}

// Editable cover features keep the default wall, become physical cover, and dispose cleanly.
{
  const { sim, lab, disposed } = range('labMode=soldier&labRole=rifleman');
  const beforeCount = sim.obstacles.length;
  const added = lab.addCoverFeature({ type: 'wall', x: -8, z: -10 });
  assert.equal(added.ok, true);
  const features = lab.effectiveConfig().drill.coverFeatures;
  assert.equal(features.length, 2, 'the default wall is preserved as the first feature');
  assert.equal(features[0].id, 'soldier-wall');
  const feature = features[1];
  assert.ok(sim.obstacles.some(o => o.id === 'lab-' + feature.id));
  assert.ok(sim.obstacles.length > beforeCount);
  const beforeDispose = disposed();
  const removed = lab.removeCoverFeature(feature.id);
  assert.equal(removed.ok, true);
  assert.ok(disposed() > beforeDispose, 'removed feature meshes are disposed');
  assert.ok(!sim.obstacles.some(o => o.id === 'lab-' + feature.id));
}

// Explicit feature layouts rebuild physical collision/LOS geometry deterministically.
{
  const { sim, lab } = range('labMode=soldier&labRole=rifleman');
  const configured = lab.configure({
    coverFeatures: [{ id: 'hedge-1', type: 'hedge', x: 0, z: -5 }]
  });
  assert.equal(configured.ok, true);
  assert.equal(configured.mode, 'geometry-rebuild');
  const obstacle = sim.obstacles.find(o => o.id === 'lab-hedge-1');
  assert.ok(obstacle, 'the feature is a physical obstacle');
  assert.equal(obstacle.type, 'hedge');
  lab.advance(20);
  const first = lab.snapshot().soldier;
  lab.reset();
  lab.advance(20);
  assert.deepEqual(lab.snapshot().soldier, first, 'feature layouts replay with the same seed');
}

// Invalid patches are atomic and never mutate the drill or its geometry.
{
  const { sim, lab } = range('labMode=soldier&labRole=rifleman');
  const obstacles = sim.obstacles;
  const tunables = lab.effectiveConfig().tunables;
  const drill = lab.effectiveConfig().drill;
  for (const patch of [
    { 'take-cover.maxRange': 999 },
    { 'take-cover.maxRange': Number.NaN },
    { 'unknown.knob': 1 }
  ]) {
    const result = lab.applyTunables(patch, { reset: false });
    assert.equal(result.ok, false);
    assert.deepEqual(lab.effectiveConfig().tunables, tunables);
  }
  assert.equal(lab.configure({ targetDistanceM: 2 }, { reset: false }).ok, false);
  assert.equal(lab.moveSoldierStart(999, 0).ok, false);
  assert.equal(
    lab.configure({ coverFeatures: [{ type: 'bunker', x: 0, z: 0 }] }, { reset: false }).ok,
    false
  );
  const manyFeatures = Array.from({ length: 21 }, (_, i) => ({ type: 'wall', x: i, z: 0 }));
  assert.equal(lab.configure({ coverFeatures: manyFeatures }, { reset: false }).ok, false);
  assert.deepEqual(lab.effectiveConfig().drill, drill);
  assert.equal(sim.obstacles, obstacles);
}

// Runtime tuning does not navigate or reload the page.
{
  const { root, lab } = range('labMode=soldier&labRole=rifleman');
  const original = root.location.search;
  let writes = 0;
  Object.defineProperty(root.location, 'search', {
    configurable: true,
    get() {
      return original;
    },
    set() {
      writes++;
    }
  });
  assert.equal(lab.applyTunables({ 'take-cover.maxRange': 80 }).ok, true);
  assert.equal(lab.configure({ targetDistanceM: 120, coverOffsetM: 30 }).ok, true);
  assert.equal(writes, 0, 'runtime configuration must not assign location.search');
}

// Rollback restores defaults and leaves only the read-only surface.
{
  const { lab } = range('labMode=soldier&skillLabTuning=0');
  assert.equal(lab.applyTunables({ 'take-cover.maxRange': 120 }).ok, false);
  assert.equal(lab.configure({ targetDistanceM: 120 }).ok, false);
  assert.equal(lab.effectiveConfig().tunables['take-cover.maxRange'], 50, 'the shipped default (#879 R)');
  assert.equal(lab.effectiveConfig().drill.targetDistanceM, 35);
  assert.ok(lab.snapshot().soldier, 'read-only snapshot remains available');
}

console.log('PASS soldier skill tuning registry, 100 m cover, fast reset, geometry rebuild and rollback');
