'use strict';

const H = require('../harness');
const { loadModule } = require('../module-loader');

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
  let disposed = 0;
  root.BattleTerrainFeatures = {
    terrainPrism: () => ({
      dispose() {
        disposed++;
      }
    })
  };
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
  for (const file of ['scenario-generator', 'movement-resolver', 'battle-sim']) {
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
  /* {controller:true}: the tactical controller and its providers (13a-13j), as the page loads them, so the lab man
     gets the live contact drills (pinned, fire, suppress, watch, march) rather than none. The fixture stands in for
     the General tick (commander-ai, every 0.45 s) by running the systems' onCommanderTick. */
  if (options.controller) {
    root.BattleTacticalCapabilityContract = require('../../../battle/tactical-capability-contract');
    for (const f of H.CONTROLLER_MODULES) loadModule(root, f, globals);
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
  if (options.controller) {
    root.BattleModules.runHook('onBattleStart', sim, {});
    sim._commandAccum = 0;
    sim._liveCommanderTick = function (dt) {
      sim._commandAccum += dt;
      while (sim._commandAccum + 1e-9 >= 0.45 && !sim.winner) {
        sim._commandAccum -= 0.45;
        root.BattleModules.runHook('onCommanderTick', sim, {});
      }
    };
  }
  sim.onFire = sim.onShot = sim.onSuppressiveShot = null;
  lab.attachBattle(sim, scene);
  return { root, sim, lab, cover, disposed: () => disposed };
}

module.exports = { range };
