'use strict';

const assert = require('node:assert/strict');
const H = require('./harness');
const { loadModule } = require('./module-loader');

function range(query, options) {
  options = options || {};
  const search =
    '?skillsLab=1&' + query + (options.defender ? '&defender=' + encodeURIComponent(options.defender) : '');
  const root = H.bootstrap({ search });
  Object.assign(root, { SKILLS_LAB: true, PHASE_C_COMBAT_LAB: true, BATTLE_PREVIEW: true });
  const nodes = new Map();
  const document = {
    head: { appendChild() {} },
    body: { appendChild() {} },
    getElementById() {
      return null;
    },
    querySelector() {
      return null;
    },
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
  if (options.defender) {
    root.BATTLE_DEFENDER = options.defender;
    loadModule(root, 'battle/modules/00-battle-sides.js', globals);
    loadModule(root, 'battle/modules/00-defense-plan.js', globals);
    loadModule(root, 'battle/modules/21-defender-engineers.js', globals);
  }
  for (const file of ['scenario-generator', 'battle-sim']) {
    loadModule(root, 'battle/' + file + '.js', globals);
  }
  if (options.defender) {
    // Commander starts modules inside BattleSim.start; macro relief settles terrain afterward.
    const baseStart = root.BattleSim.start;
    root.BattleSim.start = function (scene, opts) {
      const sim = baseStart(scene, opts);
      const scenario = scene.metadata && scene.metadata.battleScenario;
      root.BattleModules.runHook('onBattleStart', sim, { town: scenario });
      return sim;
    };
    root.BattleModules.registerSystem('test-commander-lifecycle', {
      afterBattleRosterReset(sim) {
        root.BattleModules.runHook('onBattleRestart', sim, {});
      }
    });
    loadModule(root, 'battle/modules/46-macro-relief.js', globals);
  }
  loadModule(root, 'battle/skills-lab.js', globals);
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

function defenseLayout(sim) {
  return (sim.obstacles || [])
    .filter(o => o.defenseWork)
    .map(o => [o.defenseWork, o.workType, o.x, o.y, o.z, o.height])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || a[2] - b[2] || a[4] - b[4]);
}

for (const drill of ['own-cover', 'open-ground']) {
  const prepared = range(`labMode=soldier&labRole=gunner&labDrill=${drill}`, { defender: 'ge' });
  const target = prepared.sim.rosterOf('ge')[0];
  const us = prepared.sim.rosterOf('us')[0];
  assert.equal(prepared.sim._sides.defender, 'ge', 'the lab keeps the requested prepared defender');
  assert.equal(prepared.sim._sides.meeting, false);
  assert.ok(prepared.sim._defensePlans.ge.works.length > 0, 'prepared works remain available');
  assert.ok(defenseLayout(prepared.sim).length > 0);
  assert.equal(target.root.position.x, 0);
  assert.equal(target.root.position.z, 17.5, 'GE prepared defense must not move the 35 m target');
  assert.equal(
    Math.hypot(us.root.position.x - target.root.position.x, us.root.position.z - target.root.position.z),
    35
  );
  assert.equal(
    prepared.root.BattleDefenseWorks.garrisons(prepared.sim, prepared.sim.factions.ge.squads[0]),
    false,
    'the fixed training target is not a garrison unit'
  );
  const initialLayout = defenseLayout(prepared.sim);
  prepared.lab.advance(60);
  const first = prepared.lab.snapshot();
  const firstLayout = defenseLayout(prepared.sim);
  assert.deepEqual(firstLayout, initialLayout, 'stepping does not move prepared works');
  assert.equal(first.targetDeaths, 0);
  prepared.lab.reset();
  assert.equal(prepared.sim.rosterOf('ge')[0].root.position.z, 17.5);
  assert.deepEqual(defenseLayout(prepared.sim), firstLayout, 'reset rebuilds identical defense works');
  prepared.lab.advance(60);
  const replay = prepared.lab.snapshot();
  assert.deepEqual(defenseLayout(prepared.sim), firstLayout, 'replay keeps the same defense works');
  assert.equal(replay.shots, first.shots, 'reset reproduces the same shot count');
  assert.deepEqual(replay.soldier, first.soldier, 'reset reproduces the full soldier timeline');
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
