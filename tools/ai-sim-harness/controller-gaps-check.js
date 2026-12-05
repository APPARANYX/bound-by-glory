#!/usr/bin/env node
'use strict';
/* Phase E controller gaps (AI_SKILLS_ROADMAP.md section 9), pinned as offline regression tests.
   Each test below is a strict, fixed-seed form of a run.js per-seed gap (H.controllerGap): it prints
   "GAP <id>" while the controller lacks the behaviour and fails the check once it is met, so the mark
   cannot go stale. Adapted from #845; its blocked-report and screen-on-post tests were dropped
   (screen-on-post is pinned in check-macro-mission-command.cjs; blocked-report is narrowed in
   execution-contract-check.js since Phase E E2).
   No browser runs here (Muse/Kit owns those), no fix, no new timers or movement writers. */
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');

const REPO = path.resolve(__dirname, '../..');
function load(r, p) {
  new Function('window', 'globalThis', 'console', 'location', fs.readFileSync(path.join(REPO, p), 'utf8'))(
    r,
    r,
    { log() {}, warn() {} },
    r.location
  );
}
function controlled(r, battle, sq) {
  return !!(r.BattleTacticalController && r.BattleTacticalController.controls(battle, sq));
}
let gaps = 0;
const controllerGap = (id, name, fn) => H.controllerGap(id, name, fn) && gaps++;
const run = H.run;

function cover(x, z, type) {
  const spec = {
    rock: { radius: 1.3, cover: 0.55, height: 0.85 },
    hedge: { radius: 3.4, cover: 0.62, height: 1.5 },
    wall: { radius: 1.6, cover: 0.5, height: 1.05 }
  }[type || 'rock'];
  return {
    x: x,
    z: z,
    y: 0,
    radius: spec.radius,
    cover: spec.cover,
    height: spec.height,
    type: type || 'rock'
  };
}

/* Two lone squads facing each other, both taken by the march provider with a capture brief, as in run.js.
   Uses the page's own battle-start and General-tick hooks; the controller is loaded the way the page does. */
function duel(opts) {
  opts = opts || {};
  const seed = opts.seed == null ? 12345 : opts.seed;
  H.resetIds();
  const root = H.bootstrap({
    modules: false,
    search:
      '?morale=0&coa=0&stressAct=0&fireControl=0&stanceVis=0&slStress=0&soldierBeliefs=0' +
      '&incomingFireReveal=0&leaderlessIntent=0&pinBridge=0&tacticalController=new'
  });
  const systems = (root._harnessSystems = []);
  root.BattleModules = {
    registerSystem(id, hooks) {
      systems.push({ id: id, hooks: hooks || {} });
    },
    registerUnitType() {},
    registerObjectiveType() {},
    runHook() {},
    unitsFor: b => (b._roster.us || []).concat(b._roster.ge || [])
  };
  const { loadSquadCommandStack } = require('./squad-command-stack');
  loadSquadCommandStack(load, root);
  load(root, 'battle/modules/14-wound-model.js');
  load(root, 'battle/scenario-generator.js');
  load(root, 'battle/modules/23-grenades.js');
  load(root, 'battle/modules/08-soldier-events.js');
  load(root, 'battle/modules/17-soldier-mind.js');
  load(root, 'battle/modules/18-command-reception.js');
  load(root, 'battle/modules/18a-execution-outcome.js');
  load(root, 'battle/modules/09-tactical-callouts.js');
  H.loadController(root, { resolver: false });
  const battle = H.makeBattle(root, { obstacles: opts.obstacles || [], seed: seed });
  const gap = opts.gap == null ? 70 : opts.gap;
  const us = H.addSquad(root, battle, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: -gap / 2,
    objective: { x: 0, z: gap / 2 },
    facing: 0,
    seed: seed
  });
  const ge = H.addSquad(root, battle, {
    id: 'ge-0',
    faction: 'ge',
    x: 0,
    z: gap / 2,
    objective: { x: 0, z: -gap / 2 },
    facing: Math.PI,
    seed: seed + 1
  });
  [us, ge].forEach(sq => {
    const point = { x: sq.objective.x, z: sq.objective.z };
    sq._macroMission = {
      owner: 'force-command',
      intent: 'capture',
      status: 'executing',
      version: 1,
      point: point
    };
    sq.route = [point];
    sq.routeIndex = 0;
  });
  H.startBattle(root, battle);
  assert.ok(controlled(root, battle, us) && controlled(root, battle, ge), 'both squads are controlled');
  return { root: root, battle: battle, us: us, ge: ge };
}

/* Gap nearby-cover (roadmap s9): Engagement's cover seek is skipped for controlled squads, so men under
   fire stay in the open beside usable cover. */
controllerGap('nearby-cover', 'men under fire step into nearby cover', () => {
  const obstacles = [];
  for (let x = -14; x <= 14; x += 7) obstacles.push(cover(x, -24, 'hedge'));
  const { root, battle, us } = duel({ gap: 70, obstacles: obstacles });
  let underFire = 0;
  run(root, battle, 20, () => {
    us.members.forEach(s => {
      if (s.dead) return;
      if (s.suppressedUntil > battle.time) underFire++;
      const q = root.BattleObstacleField.coverPotentialAt(
        battle.obstacles,
        s.root.position.x,
        s.root.position.z
      );
      if (q <= root.BattleEngagement.tuning.USEFUL_COVER) s._reachedCover = true;
    });
  });
  const reached = us.members.filter(s => s._reachedCover).length;
  assert.ok(underFire > 0, 'the squad was actually under fire');
  assert.ok(reached >= 2, 'at least two men reached useful cover (reached=' + reached + ')');
});

/* Gap alert-hold (roadmap s9): after the last visible enemy dies the man goes straight back to the march
   instead of holding the sector for ALERT_HOLD. The seed-dependent form is in run.js; this one is fixed. */
controllerGap('alert-hold', 'a man whose target died watches the sector before marching on', () => {
  /* Seed 1 is the deterministic case (the seed-dependent form is in run.js). */
  const { root, battle, us, ge } = duel({ gap: 60, seed: 1 });
  run(root, battle, 3);
  const man = us.members.find(s => s.role === 'rifleman' && !s.dead);
  assert.ok(man && man.target, 'the rifleman had a target');
  ge.members.forEach(s => battle.killSoldier(s));
  run(root, battle, 1.5);
  assert.equal(
    root.BattleEngagement.stateOf(man).state,
    'alert',
    'he holds the sector instead of marching on (state=' + root.BattleEngagement.stateOf(man).state + ')'
  );
});

/* Gap bound-hesitation (roadmap s9): a stressed man waited before an ordered bound (module 17's `hesitate` lever).
   Its only reader, 19b orderedBound, was dead after E1 (only legacy squads ordered bounds), and Phase E E3b deleted
   both the bound and the lever. Reference: tag baseline/pre-phase-e, 19b orderedBound and 17 hesitation. The gap
   closes when module 17 offers the lever again and a controller bound start reads it. */
controllerGap('bound-hesitation', 'a stressed man hesitates before the controller bound', () => {
  const dir = path.join(REPO, 'battle/modules');
  const mind = fs.readFileSync(path.join(dir, '17-soldier-mind.js'), 'utf8');
  assert.match(mind, /var LEVERS = \[[^\]]*'hesitate'/, 'module 17 offers the hesitate lever');
  const readers = fs
    .readdirSync(dir)
    .filter(f => /^13[a-z]-.*\.js$/.test(f))
    .filter(f => /\.hesitation\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(readers.length > 0, 'a controller module reads the hesitate lever');
});

console.log('\n' + gaps + ' known controller gaps pinned');
