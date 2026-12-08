'use strict';

const assert = require('node:assert/strict');
const H = require('./harness');
const { loadModule } = require('./module-loader');

function range(query) {
  const search = '?skillsLab=1&' + query;
  const root = H.bootstrap({ search });
  Object.assign(root, { SKILLS_LAB: true, PHASE_C_COMBAT_LAB: true, BATTLE_PREVIEW: true });
  const nodes = new Map();
  const document = {
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement() {
      return {
        appendChild() {},
        addEventListener() {},
        setAttribute() {},
        querySelector(id) {
          if (!nodes.has(id)) nodes.set(id, document.createElement());
          return nodes.get(id);
        }
      };
    }
  };
  const systems = [];
  Object.assign(root.BattleModules, {
    addUnit() {},
    registerSystem(id, api) {
      systems.push(api);
    },
    runHook(name, ...args) {
      systems.forEach(system => system[name]?.(...args));
    }
  });
  root.BattleSoldierModel = {
    createSoldier() {
      return {
        root: {
          position: H.vec(0, 0, 0),
          rotation: { y: 0 },
          getChildMeshes: () => [],
          dispose() {}
        },
        weaponSocket: {}
      };
    },
    animateWalk() {}
  };
  root.BattleAudioBackend = { Sound: class {} };
  root.BattleTerrainFeatures = { terrainPrism: () => ({}) };
  root.BABYLON.Color3.FromHexString = () => new root.BABYLON.Color3(0, 0, 0);
  const globals = {
    BABYLON: root.BABYLON,
    BattleSoldierModel: root.BattleSoldierModel,
    SquadAI: root.SquadAI,
    location: root.location,
    document,
    setInterval() {}
  };
  for (const file of ['scenario-generator', 'battle-sim', 'skills-lab']) {
    loadModule(root, 'battle/' + file + '.js', globals);
  }
  const scenario = root.BattleScenarioGenerator.activate('soldier-lab-004'),
    lab = root.BattleSkillsLab,
    scene = { metadata: { battleScenario: scenario }, onBeforeRenderObservable: { add() {} } },
    cover = lab.scatterCover(scene, root.BattleSim.heightAt);
  // Omit Babylon presentation while stepping native simulation and observing its real shot callbacks.
  nodes.get('#skillTrace').onclick();
  nodes.get('#skillRoutesToggle').onclick();
  const sim = root.BattleSim.start(scene, { obstacles: cover.obstacles });
  sim.onFire = sim.onShot = sim.onSuppressiveShot = null;
  lab.attachBattle(sim, scene);
  return { root, sim, lab, cover };
}

const covered = range('labMode=soldier&labRole=gunner&labDistance=180&labRange=0.25&labCover=original');
const open = range('labMode=soldier&labRole=gunner&labDrill=open-ground');
for (const { sim, lab } of [covered, open]) {
  const first = lab.snapshot();
  assert.equal(first.units.length, 1);
  assert.equal(first.targetCount, 1);
  assert.equal(first.rangeScale, 1);
  assert.equal(first.rangeDistanceM, 35);
  assert.equal(first.soldier.role, 'gunner');
  assert.ok(first.soldier.skills.includes('go-prone'));
  assert.deepEqual(first.soldier.current.position, { x: 0, z: -17.5 });
  assert.equal(first.soldier.current.contact, null);
  assert.equal(sim.rosterOf('ge')[0].root.position.z, 17.5);
  lab.advance(30);
  const replay = lab.snapshot();
  assert.ok(
    replay.soldier.timeline.some(row => row.contact?.source === 'seen'),
    'native visual contact'
  );
  assert.equal(sim.rosterOf('ge')[0].root.position.z, 17.5, 'target stays at its initial position');
  assert.equal(replay.targetDeaths, 0);
  lab.reset();
  assert.deepEqual(lab.snapshot().soldier, first.soldier, 'reset clears the old generation trace');
  lab.advance(30);
  assert.deepEqual(lab.snapshot().soldier, replay.soldier, 'equal fixed steps reproduce the trace');
}

assert.equal(covered.cover.physicalFootprints.length, 1);
assert.equal(open.cover.physicalFootprints.length, 0);
for (const { sim, root, cover } of [covered, open]) {
  const candidate = root.BattleEngagement.findCover(sim.rosterOf('us')[0], sim, {
    threat: sim.rosterOf('ge')[0]
  });
  assert.equal(!!candidate, !!cover.obstacles.length, 'only the wall admits a native cover candidate');
  if (candidate) assert.ok(candidate.distance < 9, 'cover is within the near-cover fixture range');
}

const squad = range('labRole=gunner');
assert.equal(squad.lab.snapshot().units.length, 20);
assert.equal(squad.lab.snapshot().targetCount, 10);
assert.equal(squad.lab.snapshot().soldier, undefined);
console.log(
  'PASS one-soldier spawn, native visual contact, physical cover control, deterministic replay and squad default'
);
