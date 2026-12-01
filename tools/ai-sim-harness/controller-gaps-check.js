#!/usr/bin/env node
'use strict';
/* Phase E controller gaps (AI_SKILLS_ROADMAP.md section 9), pinned as offline regression tests.
   Each test below is EXPECTED TO FAIL while the controller lacks the behaviour: the check prints
   "GAP <id>" and exits 0. If a gap closes, its test throws and the check exits 1, so the expectation
   cannot go stale: turn that gap into an ordinary test when it does. One test per gap.
   No browser runs here (Muse/Kit owns those), no fix, no new timers or movement writers. */
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');

const REPO = path.resolve(__dirname, '../..');
const CONTROLLER_MODULES = [
  '13a-tactical-controller',
  '13b-tactical-owner-adapters',
  '13c-tactical-march-provider',
  '13d-tactical-contact-skills',
  '13e-tactical-covered-maneuver',
  '13f-tactical-station-skill',
  '13g-tactical-contact-route',
  '13h-tactical-ambush-skill',
  '13i-tactical-flank-assault'
];

function load(r, p) {
  new Function('window', 'globalThis', 'console', 'location', fs.readFileSync(path.join(REPO, p), 'utf8'))(
    r,
    r,
    { log() {}, warn() {} },
    r.location
  );
}

/* The page's default since #785: record the module systems, load the controller and drive the page's
   battle-start and commander-tick hooks, exactly as the browser runtime does. */
function loadController(r) {
  r.BattleTacticalCapabilityContract = require('../../battle/tactical-capability-contract');
  for (const name of CONTROLLER_MODULES) load(r, 'battle/modules/' + name + '.js');
}
function startBattle(r, battle) {
  for (const s of r._gapSystems || []) if (s.hooks.onBattleStart) s.hooks.onBattleStart(battle);
}
/* The page's General tick (battle-sim.js): every 3 AI ticks. */
const COMMANDER_EVERY = 3;
function run(r, battle, seconds, onTick) {
  H.run(r, battle, seconds, () => {
    if ((battle._gapTicks = (battle._gapTicks || 0) + 1) % COMMANDER_EVERY === 0)
      for (const s of r._gapSystems || []) if (s.hooks.onCommanderTick) s.hooks.onCommanderTick(battle, {});
    if (onTick) onTick();
  });
}
function controlled(r, battle, sq) {
  return !!(r.BattleTacticalController && r.BattleTacticalController.controls(battle, sq));
}

let gaps = 0;
let closed = 0;
/* Expected-fail wrapper: a body that passes means the gap is closed, which must be a deliberate change. */
function controllerGap(id, name, fn) {
  let failure = null;
  try {
    fn();
  } catch (e) {
    failure = e;
  }
  if (!failure) {
    closed++;
    console.error('CLOSED ' + id + ': "' + name + '" now passes; make it an ordinary test');
    return;
  }
  gaps++;
  console.log('GAP ' + id + ' ' + name + ' :: ' + String(failure.message).split('\n')[0].slice(0, 200));
}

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
  const systems = (root._gapSystems = []);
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
  loadController(root);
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
  startBattle(root, battle);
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

/* ---- blocked-report fixture (the execution-contract world: sealed men, real General tick) ---- */

const MESO = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];
function blockedWorld(nBlocked) {
  H.resetIds();
  const events = [];
  const systems = {};
  const types = {};
  const r = H.bootstrap({
    modules: false,
    search: '?stressAct=0&morale=0&coa=0&fireControl=0&tacticalController=new'
  });
  r.BattleModules = {
    registerSystem(id, h) {
      systems[id] = h;
    },
    getSystem: id => systems[id],
    runHook(name, ...args) {
      for (const id in systems) if (systems[id] && systems[id][name]) systems[id][name](...args);
    },
    registerUnitType() {},
    registerObjectiveType(t, h) {
      types[t] = h;
    },
    getObjectiveType: t => types[t],
    unitsFor: b => (b._roster.us || []).concat(b._roster.ge || [])
  };
  r.BattleSim = { start() {} };
  r.BattleTelemetry = { record: (type, data) => events.push({ type: type, data: data }) };
  const pockets = [];
  const inPocket = p => pockets.find(k => Math.hypot(p.x - k.x, p.z - k.z) <= k.r);
  r.BattleNavigation = {
    invalidateNavPath(s) {
      s._navCache = null;
      s._physicalPath = null;
    },
    invalidateNavCache(s) {
      s._navCache = null;
    },
    nextWaypoint: (self, s, d) => d,
    movementClear: (a, to) => inPocket(a) === inPocket(to),
    resolveStep: () => null
  };
  load(r, 'battle/movement-resolver.js');
  loadController(r);
  load(r, 'battle/modules/52-survival-tactical-route.js');
  load(r, 'battle/modules/01-capture-zone.js');
  load(r, 'battle/modules/08-soldier-events.js');
  load(r, 'battle/modules/14-wound-model.js');
  load(r, 'battle/modules/17-soldier-mind.js');
  load(r, 'battle/commander-doctrine.js');
  load(r, 'battle/commander-routes.js');
  load(r, 'battle/commander-ai.js');
  MESO.forEach(k => {
    const f = fs.readdirSync(path.join(REPO, 'battle/modules')).find(x => x.indexOf('15' + k + '-') === 0);
    if (f) load(r, 'battle/modules/' + f);
  });
  load(r, 'battle/modules/16-squad-plan-stability.js');
  load(r, 'battle/modules/18-command-reception.js');
  load(r, 'battle/modules/18a-execution-outcome.js');
  load(r, 'battle/modules/22-commander-reconstitution.js');
  load(r, 'battle/modules/22a-commander-strategic-recovery.js');
  load(r, 'battle/objective-system.js');
  load(r, 'battle/modules/40-ai-coordination-health.js');
  const b = H.makeBattle(r, { seed: 57 });
  b._movementRoot = r;
  b.macroCommandEnabled = true;
  b.scene = { metadata: {} };
  r.BattleObjectiveSystem.attach(
    b,
    [
      { id: 'obj-a', type: 'capture-zone', x: 0, z: 150, radius: 30, value: 1 },
      { id: 'obj-b', type: 'capture-zone', x: 150, z: 20, radius: 30, value: 1 }
    ],
    {}
  );
  const w = {
    r: r,
    b: b,
    events: events,
    pockets: pockets,
    C: r.BattleCommanderAI,
    A: r.BattleAICoordinationHealth,
    Q: r.BattleSquadStability
  };
  const q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 150 } });
  q.commandRole = 'center';
  q.commandPhase = 'assault';
  q.state = 'advance';
  q.members
    .slice(0, nBlocked)
    .forEach(s => pockets.push({ x: s.root.position.x, z: s.root.position.z, r: 1.2, id: s.id }));
  let acc = 0;
  w.run = seconds =>
    H.run(r, b, seconds, () => {
      w.Q.updateCohesion(b, b.factions.us.squads[0]);
      b.factions.us.squads.concat(b.factions.ge.squads).forEach(sq => w.Q.executeMission(b, sq, null));
      acc += H.AI_TICK;
      if (acc + 1e-9 >= w.C.commandTick) {
        acc -= w.C.commandTick;
        w.A.sample(b);
        w.C.update(b, null, w.C.commandTick);
      }
    });
  return { w: w, q: q };
}

/* Gap blocked-report (roadmap s9): with most of the squad physically blocked, the Squad Leader never
   files the execution-blocked report and the General is never told. */
controllerGap('blocked-report', 'a mostly blocked squad is reported to the General', () => {
  const { w, q } = blockedWorld(6);
  w.run(3);
  assert.ok(q._macroMission && q._macroMission.intent === 'capture', 'the General briefed a capture');
  w.run(57);
  const heard = w.events.filter(
    e =>
      e.type === 'decision-macro-replan' && e.data.reason === 'execution-blocked' && e.data.squad === 'us-0'
  );
  assert.equal(
    heard.length,
    1,
    'the General was told once about the blocked squad (heard=' + heard.length + ')'
  );
});

/* ---- screen-on-post fixture (real Squad Leader stack, transport dismount at the screen leg) ---- */

function screenWorld() {
  H.resetIds();
  const events = [];
  const r = H.bootstrap({ modules: false, search: '?scoutsForward=0&tacticalController=new' });
  r.BattleModules = {
    registerSystem() {},
    unitsFor: b => (b._roster.us || []).concat(b._roster.ge || []),
    runHook() {}
  };
  r.BattleTelemetry = { record: (type, data) => events.push({ type: type, data: data }) };
  load(r, 'battle/movement-resolver.js');
  const { loadSquadCommandStack } = require('./squad-command-stack');
  loadSquadCommandStack(load, r);
  r.BattleTacticalController = { controls: () => true, dispatch: () => true };
  const b = H.makeBattle(r, { seed: 57 });
  const q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 300, z: 0 } });
  q.commandRole = 'recon';
  q.commandPhase = 'assault';
  q.state = 'advance';
  return { r: r, b: b, q: q, events: events };
}

/* Gap screen-on-post (roadmap s9): a controlled forward screen reaches its post but never stamps
   _missionExecution.screenOnPostAt, which 59b needs before it can emit any screen report. */
controllerGap('screen-on-post', 'a controlled forward screen is stamped on post', () => {
  const { r, b, q } = screenWorld();
  const Q = r.BattleSquadStability;
  b.time = 0.45;
  Q.executeMission(b, q, null);
  q._macroMission = {
    version: 1,
    owner: 'force-command',
    intent: 'screen',
    action: 'screen',
    status: 'executing',
    objectiveId: null,
    point: { x: 300, z: 0 },
    route: [{ x: 100, z: 0 }],
    role: 'recon',
    issuedAt: b.time,
    acceptedAt: b.time,
    screen: { orderedAt: b.time, securedObjectiveId: 'a', standoffMetres: 25 }
  };
  q.route = null;
  q._missionExecution = null;
  q.members.forEach(s => {
    s.root.position = { x: 280, z: 0 };
  });
  q._transport = {
    phase: 'dismounted',
    endReason: 'arrival',
    missionVersion: 1,
    vehicleId: 'truck-1',
    travelled: 900
  };
  b.time += 0.45;
  Q.executeMission(b, q, null);
  assert.equal(q.routeIndex, 1, 'the truck arrival was adopted');
  for (let i = 0; i < 4; i++) {
    b.time += 0.45;
    Q.executeMission(b, q, null);
  }
  assert.ok(
    q._missionExecution && q._missionExecution.screenOnPostAt != null,
    'the screen is stamped on post (screenOnPostAt=' + q._missionExecution.screenOnPostAt + ')'
  );
});

console.log('\n' + gaps + ' known controller gaps pinned' + (closed ? ', ' + closed + ' CLOSED' : ''));
process.exit(closed ? 1 : 0);
