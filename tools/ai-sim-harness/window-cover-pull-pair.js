#!/usr/bin/env node
'use strict';
/* TEST-ONLY diagnostic pair, never merged (#879, Kit 2026-12-15, after Ivan's local findings 7753545329): can a
   firing-window assignment pull a soldier out of a personal cover slot he already occupies, rather than route him
   through cover on his way to a window?
   One deterministic world on the real modules (Engagement and the cover owner 19, building hardpoints 20, the tactical
   controller 13a-13j with its station skill 13f, the Movement Resolver, navigation, physicality 39, tactical route 52,
   the movement integrator from battle-sim.js), no page and no assets:
     - a 12 x 12 m room at the origin with a north window (the fixture of tactical-fixture.js) and its doors;
     - a 4 m low stone wall (1.05 m) at (10, 13), east of the room, facing the enemy;
     - US squad us-0: the subject rifleman, starting in the open at (17, 8), and a sergeant (no station role);
     - German squad ge-0: one rifleman at (0, 50) who fires for real (the same seed in both arms).
   Phase 1 (both arms, identical): station assignment is withheld from everyone by wrapping the exported
   BattleTacticalPositions.canAssign, the gate 13f reads; the subject takes cover himself. T0 is the first tick at
   which, for 2 s running, his own cover is his Engagement cover target (eng.cover === eng.ownCover), the cover owner
   lists that slot as occupied by him, the 0.88 test reads cover, and the real canAssign would pass with the window a
   lawful candidate. The two arms must have the same state digest at T0.
   Phase 2, from T0 for 30 s: arm `assign` restores the real canAssign; arm `control` keeps the gate. Nothing else
   differs. Every AI tick records the station task and its status, the Movement Resolver's winning owner/kind/reason,
   pin and target, the cover target, own cover and the slot's owner status (slot release), his distance from the slot
   and the 0.88 test (physical departure), window occupancy and any return to cover.
   Usage: node tools/ai-sim-harness/window-cover-pull-pair.js setup   (phase 1 only: premises and the T0 digest)
          node tools/ai-sim-harness/window-cover-pull-pair.js run     (both phases, both arms; JSON to OUTPUT if set)
          FOLLOW_S=0.45 node tools/ai-sim-harness/window-cover-pull-pair.js smoke   (code path only, no outcome) */
const fs = require('node:fs');
const crypto = require('node:crypto');
const H = require('./harness');
const { loadModule, quietConsole } = require('./module-loader');

const START = { x: 17, z: 8 },
  HOLD_S = 2,
  SETUP_MAX_S = 60,
  FOLLOW_S = +process.env.FOLLOW_S || 30,
  USEFUL = 0.88;

function world() {
  H.resetIds();
  const r = H.bootstrap({ controller: true });
  const load = f => loadModule(r, f, { console: { ...quietConsole, error() {} }, BABYLON: r.BABYLON });
  r.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  load('battle/battle-navigation.js');
  load('battle/modules/20-building-hardpoints.js');
  load('battle/modules/39-navigation-physicality-debug.js');
  load('battle/modules/46-ammunition-stoppages.js');
  load('battle/modules/51-soldier-personal-space.js');
  load('battle/modules/52-survival-tactical-route.js');
  const room = {
    id: 'room',
    x: 0,
    z: 0,
    w: 12,
    d: 12,
    rot: 0,
    openings: [
      { id: 'rear', type: 'door', side: 'south', offset: 0, width: 2 },
      { id: 'front', type: 'door', side: 'north', offset: 3, width: 2 },
      { id: 'window', type: 'window', side: 'north', offset: 0, width: 1.25, bottom: 0.92, top: 2.08 }
    ]
  };
  const obstacles = [
    { x: 9, z: 13, y: 0, radius: 1.6, cover: 0.5, height: 1.05, type: 'wall', physicalId: 'wall-1' },
    { x: 11, z: 13, y: 0, radius: 1.6, cover: 0.5, height: 1.05, type: 'wall', physicalId: 'wall-1' }
  ];
  obstacles.__physicalFootprints = [
    { id: 'wall-1', type: 'wall', shape: 'obb', x: 10, z: 13, hx: 2, hz: 0.25, ux: 1, uz: 0, vx: 0, vz: 1 }
  ];
  obstacles.__physicalVersion = 1;
  const sim = H.makeBattle(r, { obstacles });
  const scenario = { buildings: [room] };
  sim.scene = { metadata: { battleScenario: scenario } };
  r.__battle__ = sim;
  r.BattleNavigation.installScenario(scenario);
  const us = H.addSquad(r, sim, {
      id: 'us-0',
      faction: 'us',
      x: START.x,
      z: START.z,
      objective: START,
      composition: ['rifleman', 'sergeant']
    }),
    ge = H.addSquad(r, sim, {
      id: 'ge-0',
      faction: 'ge',
      x: 0,
      z: 50,
      objective: { x: 0, z: 50 },
      composition: ['rifleman']
    });
  us.members[1].root.position.x = 13;
  us.members[1].root.position.z = 4;
  ge.members[0].root.position.x = 0;
  ge.members[0].root.position.z = 50;
  for (const s of sim._roster.us.concat(sim._roster.ge)) {
    s.destination = { x: s.root.position.x, z: s.root.position.z };
    if (r.BattleAmmunition) r.BattleAmmunition.initialize(s);
  }
  H.startBattle(r, sim);
  const P = r.BattleTacticalPositions,
    realCanAssign = P.canAssign,
    gate = { closed: true };
  P.canAssign = m => (gate.closed ? false : realCanAssign(m));
  const released = [];
  const prior = r.BattleCoverResumeObserver;
  r.BattleCoverResumeObserver = function (s, b, kind, why) {
    if (s === us.members[0]) released.push({ time: +b.time.toFixed(2), kind, why: why || null });
    if (prior) return prior.apply(this, arguments);
  };
  const stepHooks = r._harnessSystems.filter(x => x.hooks.onSimulationStep);
  return { r, sim, us, ge, s: us.members[0], P, realCanAssign, gate, released, stepHooks };
}

function slotOf(w, slotId) {
  if (!slotId) return null;
  return (w.r.BattleCoverPositions.snapshot(w.sim) || []).filter(q => q.id === slotId)[0] || null;
}
function digest(w) {
  const men = w.sim._roster.us
    .concat(w.sim._roster.ge)
    .map(m => [
      m.id,
      +m.root.position.x.toFixed(6),
      +m.root.position.z.toFixed(6),
      m.eng && m.eng.state,
      m.hp,
      m.dead ? 1 : 0,
      m.target ? m.target.id : null,
      (m.eng && m.eng.cover && m.eng.cover.slotId) || null,
      (m.eng && m.eng.ownCover && m.eng.ownCover.slotId) || null
    ]);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([+w.sim.time.toFixed(6), men]))
    .digest('hex');
}
function premise(w) {
  const s = w.s,
    e = s.eng || {},
    own = e.ownCover,
    slot = own && slotOf(w, own.slotId),
    p = s.root.position,
    threat = w.r.BattleTacticalRoute.knownThreat(s, w.sim),
    cands = threat ? w.P.candidates(s, w.sim, threat, false) : [];
  return {
    own: own ? own.slotId : null,
    coverIsOwn: !!(own && e.cover === own),
    slotStatus: slot ? slot.status : null,
    slotHolder: slot ? slot.soldierId : null,
    inCover: w.r.BattleObstacleField.coverPotentialAt(w.sim.obstacles, p.x, p.z) <= USEFUL,
    canAssign: !!w.realCanAssign(s),
    window: cands.length ? String(cands[0].id) : null,
    pinned: s.suppressedUntil > w.sim.time,
    target: s.target ? s.target.id : null,
    squadState: s.squad ? s.squad.state + '/' + s.squad.commandPhase : null,
    position: { x: +p.x.toFixed(2), z: +p.z.toFixed(2) },
    ok: false
  };
}
/* Phase 1: both arms identical, the gate closed, until T0. */
function setup() {
  const w = world();
  let since = null,
    t0 = null,
    last = null;
  H.run(w.r, w.sim, SETUP_MAX_S, b => {
    if (t0) return;
    for (const x of w.stepHooks) x.hooks.onSimulationStep(b, { dt: H.AI_TICK });
    const q = premise(w);
    q.ok =
      !w.s.dead &&
      q.coverIsOwn &&
      q.slotStatus === 'occupied' &&
      q.slotHolder === w.s.id &&
      q.inCover &&
      q.canAssign &&
      !!q.window;
    if (q.ok) {
      if (since == null) since = b.time;
      if (b.time - since >= HOLD_S - 1e-6) t0 = { time: +b.time.toFixed(2), premise: q, digest: digest(w) };
    } else since = null;
    last = q;
  });
  /* H.run finishes its 60 s; replay to T0 exactly in a fresh world so phase 2 starts at T0. */
  return { t0, last };
}
function toT0(t0Time) {
  const w = world();
  let at = null;
  while (w.sim.time < t0Time - 1e-6) {
    H.run(w.r, w.sim, H.AI_TICK, b => {
      for (const x of w.stepHooks) x.hooks.onSimulationStep(b, { dt: H.AI_TICK });
    });
  }
  at = { time: +w.sim.time.toFixed(2), premise: Object.assign(premise(w), { ok: true }), digest: digest(w) };
  return { w, at };
}
/* Phase 2: one arm from T0. */
function follow(arm, t0Time) {
  const { w, at } = toT0(t0Time),
    s = w.s,
    slotId = at.premise.own,
    slot = slotOf(w, slotId),
    home = { x: slot.x, z: slot.z },
    rows = [],
    ev = {};
  if (arm === 'assign') w.gate.closed = false;
  const mark = (k, v) => {
    if (ev[k] == null) ev[k] = v;
  };
  let tick = 0,
    exposed = false;
  H.run(w.r, w.sim, FOLLOW_S, b => {
    for (const x of w.stepHooks) x.hooks.onSimulationStep(b, { dt: H.AI_TICK });
    tick++;
    const e = s.eng || {},
      p = s.root.position,
      task = w.P.current(s),
      mv = (s._movementResolver && s._movementResolver.last) || {},
      q = slotOf(w, slotId),
      cover = w.r.BattleObstacleField.coverPotentialAt(b.obstacles, p.x, p.z) <= USEFUL,
      away = Math.hypot(p.x - home.x, p.z - home.z),
      t = +b.time.toFixed(2),
      at = { tick, time: t };
    const row = {
      tick,
      time: t,
      x: +p.x.toFixed(2),
      z: +p.z.toFixed(2),
      state: e.state || null,
      cover: (e.cover && e.cover.slotId) || null,
      own: (e.ownCover && e.ownCover.slotId) || null,
      slot: q ? q.status + (q.soldierId != null && q.soldierId !== s.id ? ':' + q.soldierId : '') : null,
      inCover: cover,
      awayM: +away.toFixed(2),
      task: task ? task.status + ':' + (task.station || task.stationId || task.id || '?') : null,
      occupiedAt: task && task.occupiedAt != null ? +(+task.occupiedAt).toFixed(2) : null,
      mover: [mv.owner || null, mv.kind || null, mv.reason || null].join('/'),
      pinned: s.suppressedUntil > b.time,
      target: s.target ? s.target.id : null,
      hp: s.hp,
      dead: !!s.dead
    };
    rows.push(row);
    if (task) mark('assignmentAccepted', Object.assign({ station: row.task }, at));
    if (mv.owner === 'tactical-positions')
      mark('firstStationMoveWins', Object.assign({ mover: row.mover }, at));
    if (row.cover !== slotId) mark('coverTargetCleared', at);
    if (row.own !== slotId) mark('ownCoverCleared', at);
    if (!q || q.status === 'free' || q.soldierId !== s.id)
      mark('slotFreedInRegistry', Object.assign({ slot: row.slot }, at));
    if (away >= 0.5) mark('moved0_5m', at);
    if (away >= 1.25) mark('departed1_25m', at);
    if (!cover && !exposed) {
      exposed = true;
      mark('firstExposed', Object.assign({ pinned: row.pinned, target: row.target }, at));
    }
    if (exposed && cover) mark('backInTerrainCover', Object.assign({ x: row.x, z: row.z }, at));
    if (task && task.occupiedAt != null) mark('windowOccupied', at);
    if (row.pinned) mark('firstPinnedAfterT0', at);
    if (s.dead) mark('died', at);
  });
  return {
    arm,
    t0: at,
    events: ev,
    released: w.released.filter(x => x.time >= at.time - 1e-6),
    stations: w.P.summary(w.sim),
    rows
  };
}

const mode = process.argv[2] || 'setup';
const s = setup();
if (!s.t0) {
  console.log(
    JSON.stringify(
      { mode, error: 'premise never established within ' + SETUP_MAX_S + ' s', last: s.last },
      null,
      1
    )
  );
  process.exit(1);
}
const a = toT0(s.t0.time).at,
  b = toT0(s.t0.time).at;
const report = {
  mode,
  t0: s.t0,
  replay: {
    assign: a.digest,
    control: b.digest,
    sameAsSetup: a.digest === s.t0.digest && b.digest === s.t0.digest
  },
  assets: 'none: node harness, no page, no audio, no models, no telemetry (BattleSoldierModel stubbed)'
};
if (!report.replay.sameAsSetup) {
  console.log(JSON.stringify(report, null, 1));
  console.error('the two arms do not reach the same state at T0');
  process.exit(1);
}
/* `smoke`: both arms for one General tick, printing only that the code ran (row counts), no outcome. */
if (mode === 'smoke') {
  const n = ['assign', 'control'].map(k => follow(k, s.t0.time).rows.length);
  console.log('smoke ok: rows ' + n.join(' / '));
} else if (mode === 'run') {
  report.arms = { assign: follow('assign', s.t0.time), control: follow('control', s.t0.time) };
  const text = JSON.stringify(report, null, 1);
  if (process.env.OUTPUT) fs.writeFileSync(process.env.OUTPUT, text + '\n');
  for (const k of ['assign', 'control']) {
    const x = report.arms[k];
    console.log(`\n== ${k}: T0 ${x.t0.time} s, slot ${x.t0.premise.own}`);
    console.log('events ' + JSON.stringify(x.events));
    console.log('released ' + JSON.stringify(x.released));
    console.log(
      'stations ' +
        JSON.stringify({
          created: x.stations.assignmentsCreated,
          occupied: x.stations.assignmentsOccupied,
          releaseReasons: x.stations.releaseReasons
        })
    );
  }
} else if (mode === 'setup') console.log(JSON.stringify(report, null, 1));
