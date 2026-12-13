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
const disabled = range('labMode=soldier&labRole=gunner&soldierCover=0');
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
  lab.advance(65);
  const replay = lab.snapshot();
  assert.ok(
    replay.soldier.timeline.some(row => row.contact?.source === 'seen'),
    'native visual contact'
  );
  assert.equal(sim.rosterOf('ge')[0].root.position.z, 17.5, 'target stays at its initial position');
  assert.equal(replay.targetDeaths, 0);
  lab.reset();
  assert.deepEqual(lab.snapshot().soldier, first.soldier, 'reset clears the old generation trace');
  lab.advance(65);
  assert.deepEqual(lab.snapshot().soldier, replay.soldier, 'equal fixed steps reproduce the trace');
}

const coveredTimeline = covered.lab.snapshot().soldier.timeline;
const reserve = coveredTimeline.find(row => row.cover?.status === 'reserved' && row.state === 'bound');
const arrival = coveredTimeline.find(
  row => row.cover?.status === 'occupied' && row.reason === 'reached cover'
);
const firedFromCover = coveredTimeline.find(row => row.shots > 0);
assert.ok(reserve && arrival && firedFromCover, 'reserve, physically arrive and fire from the native slot');
assert.ok(
  coveredTimeline.some(row => row.state === 'bound' && row.movement?.kind === 'cover-bound'),
  'physical movement belongs to the existing cover-bound proposal'
);
assert.equal(arrival.cover.id, reserve.cover.id, 'one cover bound reaches the original slot');
assert.ok(arrival.at > reserve.at && arrival.at < 10);
assert.ok(Math.hypot(arrival.position.x - arrival.cover.x, arrival.position.z - arrival.cover.z) <= 0.35);
assert.equal(firedFromCover.cover?.id, arrival.cover.id);
assert.ok(firedFromCover.at >= arrival.at);
assert.ok(coveredTimeline.some(row => row.posture?.phase === 'changing pose'));
assert.ok(coveredTimeline.some(row => row.posture?.phase === 'settling aim'));
assert.ok(coveredTimeline.every(row => !row.posture || row.shots === 0));
disabled.lab.advance(65);
for (const control of [open, disabled]) {
  assert.ok(
    control.lab.snapshot().soldier.timeline.every(row => !row.cover && row.state !== 'bound'),
    'the open and flag-off controls have no self-directed cover bound'
  );
}

const claimed = range('labMode=soldier&labRole=gunner&labDistance=180&labRange=0.25&labCover=original');
const claimedMan = claimed.sim.rosterOf('us')[0];
claimed.root.BattleTacticalCoveredManeuver = { summary: () => ({ pendingCover: true }) };
claimed.lab.advance(65);
assert.equal(
  claimedMan.eng.ownCover,
  undefined,
  'an open controller covered window must not be raided by self-directed cover'
);
assert.ok(
  claimed.lab.snapshot().soldier.timeline.every(row => row.reason !== 'soldier-skill:take-cover'),
  'the squad stays with the controller window, not the personal cover skill'
);

/* Spec 004 FR-003 as first written: a calm man rejects cover behind his adopted direction. #879 W1 (Ivan, 2026-12-13)
   lets him take cover up to 10 m behind him; the strict rule is ?coverOrderLine=0, so it is checked there. */
const opposed = range('labMode=soldier&labRole=rifleman&coverOrderLine=0');
const man = opposed.sim.rosterOf('us')[0];
man.orderDestination = { x: 0, z: -100 };
opposed.lab.advance(2);
assert.equal(
  man.eng.ownCover,
  undefined,
  '?coverOrderLine=0: a calm man rejects a wall behind the adopted movement direction'
);
man.suppressedUntil = opposed.sim.time + 3;
opposed.lab.advance(8);
assert.ok(man.eng.ownCover, 'the same wall is usable as an evade destination under suppression');
{
  const w1 = range('labMode=soldier&labRole=rifleman');
  const calm = w1.sim.rosterOf('us')[0];
  calm.orderDestination = { x: 0, z: -100 };
  w1.lab.advance(2);
  assert.ok(calm.eng.ownCover, 'W1: the calm man takes the wall about 3.6 m behind him');
  /* Behind him on his goal axis (toward the order destination), as takeCover's order-line test measures it. */
  const p = calm.root.position,
    g = calm.orderDestination,
    len = Math.hypot(g.x - p.x, g.z - p.z),
    c = calm.eng.ownCover,
    behind = -(((c.x - p.x) * (g.x - p.x)) / len + ((c.z - p.z) * (g.z - p.z)) / len);
  assert.ok(behind > 0 && behind <= 10, 'behind him, within the 10 m order-line tolerance (' + behind + ')');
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
  'PASS native visual contact, one cover reservation and arrival before shots, open and flag-off controls, deterministic replay and squad default'
);
