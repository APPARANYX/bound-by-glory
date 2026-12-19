#!/usr/bin/env node
'use strict';
/* #879 station cover guard (?stationCoverGuard=0 off): a routine firing-window assignment does not take a man out of
   his own occupied, sheltering cover during active or recent contact; a real lull (no live target and no squad
   contact for 10 s) or a slot that no longer shields him lifts it, and men in the open are assigned as before.
   The regression is the pinned pair from #879 (claude/879-window-cover-pair at 0c75f432, run by Kit on main
   3cd05460): one deterministic world on the real modules (Engagement and the cover owner 19, building hardpoints 20,
   the tactical controller 13a-13j with its station skill 13f, the Movement Resolver, navigation, 39, 52):
     - a 12 x 12 m room at the origin with a north window and its doors;
     - a 4 m low stone wall (1.05 m) at (10, 13), east of the room, facing the enemy;
     - US squad us-0: the subject rifleman in the open at (17, 8), and a sergeant (no station role);
     - German squad ge-0: one rifleman at (0, 50) who fires for real.
   Phase 1 withholds station assignment (the exported canAssign, which 13f reads, wrapped shut) while the subject takes
   cover himself; T0 (9.45 s) is the first tick he has held his own occupied, sheltered slot for 2 s with the window
   a lawful candidate. Phase 2 opens the wrapper: on main, and with the flag off, the window takes him (Kit's run). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const H = require('./harness');
const { loadModule, quietConsole } = require('./module-loader');

const START = { x: 17, z: 8 },
  T0 = 9.45,
  FOLLOW_S = 30,
  USEFUL = 0.88;
/* Kit's run of the pinned pair on main 3cd05460 (#879, 2026-12-16): the assignment arm's events. */
const MAIN = {
  accepted: 9.9,
  slotFreed: 9.9,
  moveWins: 10.05,
  departed: 10.95,
  pinned: 11.25,
  exposed: 11.55,
  died: 15.3
};
/* sha256 (16 hex) of the per-tick state digests on main 3cd05460: the pinned pair after T0 (201 ticks), and the same
   world without phase 1 for 30 s. The flag-off arm must reproduce both. */
const MAIN_ROWS = { pair: '0a3998f87f202c8b', open: '9466338df87f229c' };
const rowsHash = r =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify(r.rows.map(x => x.digest)))
    .digest('hex')
    .slice(0, 16);

function world(search, opts) {
  opts = opts || {};
  H.resetIds();
  /* The subject is pinned in the open in phase 1. The pinned crawl (#879, pinned-crawl-check.js) would carry him to
     another slot before T0, so this world keeps the pin as main 3cd05460 played it: ?pinnedCrawl=0 in every arm. */
  search = (search || '?').replace(/^\?/, '?pinnedCrawl=0&').replace(/&$/, '');
  const r = H.bootstrap({ controller: true, search });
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
  const start = opts.start || START;
  const us = H.addSquad(r, sim, {
      id: 'us-0',
      faction: 'us',
      x: start.x,
      z: start.z,
      objective: start,
      composition: opts.composition || ['rifleman', 'sergeant']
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
    gate = { closed: opts.gate !== false };
  P.canAssign = (m, b) => (gate.closed ? false : realCanAssign(m, b));
  const stepHooks = r._harnessSystems.filter(x => x.hooks.onSimulationStep);
  return { r, sim, us, ge, s: us.members[0], enemy: ge.members[0], P, gate, stepHooks };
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
function step(w, onTick) {
  H.run(w.r, w.sim, H.AI_TICK, b => {
    for (const x of w.stepHooks) x.hooks.onSimulationStep(b, { dt: H.AI_TICK });
    if (onTick) onTick(b);
  });
}
/* Run to `until`, opening the gate at T0 when `open`; `stage(w, t)` may move the enemy (test staging). Returns the
   per-tick rows and first-event times. */
function play(search, opts) {
  opts = opts || {};
  const w = world(search, opts),
    s = w.s,
    until = opts.until || T0 + FOLLOW_S,
    rows = [],
    ev = {};
  let slotId = null,
    home = null,
    exposed = false;
  const mark = (k, v) => {
    if (ev[k] == null) ev[k] = v;
  };
  while (w.sim.time < until - 1e-6) {
    step(w, b => {
      const t = +b.time.toFixed(2);
      if (opts.gate !== false && t >= T0 - 1e-6 && opts.open !== false) w.gate.closed = false;
      if (opts.stage) opts.stage(w, t);
      if (t < T0 - 1e-6 && opts.gate !== false) return;
      if (slotId == null && s.eng && s.eng.ownCover) {
        slotId = s.eng.ownCover.slotId;
        home = { x: s.eng.ownCover.x, z: s.eng.ownCover.z };
      }
      const task = w.P.current(s),
        mv = (s._movementResolver && s._movementResolver.last) || {},
        p = s.root.position,
        cover = w.r.BattleObstacleField.coverPotentialAt(b.obstacles, p.x, p.z) <= USEFUL,
        e = s.eng || {};
      rows.push({
        t,
        digest: digest(w),
        task: task ? task.status : null,
        cover: (e.cover && e.cover.slotId) || null,
        own: (e.ownCover && e.ownCover.slotId) || null
      });
      if (task) mark('accepted', t);
      if (task && task.occupiedAt != null) mark('occupied', t);
      if (slotId && (e.cover && e.cover.slotId) !== slotId) mark('slotFreed', t);
      if (mv.owner === 'tactical-positions') mark('moveWins', t);
      if (home && Math.hypot(p.x - home.x, p.z - home.z) >= 1.25) mark('departed', t);
      if (s.suppressedUntil > b.time) mark('pinned', t);
      if (!cover && !exposed) {
        exposed = true;
        mark('exposed', t);
      }
      if (s.dead) mark('died', t);
    });
  }
  return { w, rows, ev, slotId, summary: w.P.summary(w.sim) };
}
module.exports = { world, play, step, digest, T0, MAIN };
if (require.main !== module) return;

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
const OFF = '?stationCoverGuard=0';

test('flag off: the pinned pair reproduces main, the window takes him from his wall (Kit 3cd05460)', () => {
  const r = play(OFF);
  assert.equal(r.slotId, 'cover:0:3');
  for (const k of Object.keys(MAIN)) assert.equal(r.ev[k], MAIN[k], k + ': ' + JSON.stringify(r.ev));
  assert.equal(rowsHash(r), MAIN_ROWS.pair, 'tick for tick the battle main plays');
  assert.equal(
    rowsHash(play(OFF, { gate: false, until: 30 })),
    MAIN_ROWS.open,
    'and the open-start world too'
  );
});

test('guard on: no window assignment from his sheltered slot while contact is live; the slot stays his', () => {
  const g = play(''),
    control = play('', { open: false });
  const lifted = g.rows.findIndex(x => x.own !== 'cover:0:3' || x.cover !== 'cover:0:3');
  assert.ok(lifted > 20, 'he holds his own slot for a while after T0: ' + lifted);
  for (let i = 0; i < lifted; i++) {
    assert.equal(g.rows[i].task, null, 'no station task at ' + g.rows[i].t);
    assert.equal(
      g.rows[i].digest,
      control.rows[i].digest,
      'the same battle as the gated control at ' + g.rows[i].t
    );
  }
  assert.equal(
    g.ev.accepted == null || g.ev.accepted >= g.rows[lifted].t,
    true,
    'not assigned while he holds it'
  );
  assert.ok(g.summary.coverGuard && g.summary.coverGuard.holds >= 1, 'the guard counted its hold');
  assert.equal(g.ev.departed == null || g.ev.departed > g.rows[lifted].t, true, 'no departure while held');
});

/* At T0 the guard holds him (live target); the world is then frozen and only the clock and his target change, so the
   case tests the lull rule itself. (Played on, Engagement drops idle own cover 4.5 s after he loses sight, ALERT_HOLD,
   before any 10 s lull; the rule matters where he keeps his cover longer, as inside an adopted order area.) */
test('a real lull lifts it: no live target and no squad contact for 10 s (a window then still needs a fresh threat)', () => {
  const w = world('');
  while (w.sim.time < T0 - 1e-6) step(w);
  w.gate.closed = false;
  const { sim, s, P } = w,
    seen = sim.time,
    hp = w.r._harnessSystems.find(x => x.id === 'building-hardpoints');
  assert.equal(P.canAssign(s, sim), false, 'held at T0 with a live target');
  s.target = null;
  s.squad.contact.at = seen;
  sim.time = seen + 9.9;
  assert.equal(P.canAssign(s, sim), false, 'still held 9.9 s after his target and the squad contact');
  sim.time = seen + 10.05;
  assert.equal(P.canAssign(s, sim), true, 'lifted after 10 s with neither');
  assert.equal(P.summary(sim).coverGuard.liftedLull, 1);
  s.target = w.enemy;
  sim.time = seen + 10.05;
  assert.equal(P.canAssign(s, sim), false, 'a live target again: held again');
  s.target = null;
  s.squad.contact.at = sim.time - 3;
  sim.time += 0.3;
  assert.equal(P.canAssign(s, sim), false, 'a squad contact 3 s old: still contact');
  s.squad.contact.at = sim.time - 11;
  sim.time += 10.1;
  assert.equal(P.canAssign(s, sim), true);
  /* The station skill aims a window only at a known threat, which (module 52 THREAT_AGE) is no older than 10 s: after
     a real lull it has none, so no window is offered to him, as to any man without a threat on main. */
  assert.equal(w.r.BattleTacticalRoute.knownThreat(s, sim), null);
  hp.hooks.onCommanderTick(sim, {});
  assert.equal(P.current(s), null, 'no window without a known threat');
});

/* Five seconds after T0 the German is set down at (25, 28), north-east: the wall no longer lies between the slot and
   him (BattleCoverPositions.shields false) while the window still faces him. He is pinned there every tick. */
test('loss of shelter lifts it: the window is assigned at the first General tick after the slot stops shielding', () => {
  const MOVE = T0 + 5,
    stage = (w, t) => {
      if (t < MOVE - 1e-6) return;
      w.enemy.root.position.x = 25;
      w.enemy.root.position.z = 28;
      w.enemy.destination = { x: 25, z: 28 };
    };
  const g = play('', { stage }),
    off = play(OFF, { stage });
  assert.equal(off.ev.accepted, MAIN.accepted, 'flag off: taken at 9.90, before the move');
  assert.ok(
    g.ev.accepted > MOVE - 1e-6 && g.ev.accepted <= MOVE + 0.45 + 1e-6,
    'guard on: assigned within one General tick of the move: ' + g.ev.accepted
  );
  assert.ok(
    g.rows.filter(x => x.t < MOVE - 1e-6).every(x => x.task === null && x.own === 'cover:0:3'),
    'held until the move'
  );
  assert.equal(g.summary.coverGuard.liftedShelterLost, 1);
  assert.equal(g.ev.slotFreed, g.ev.accepted, 'the slot goes with the assignment, as on main');
});

/* Without phase 1 he is offered the window at the first General tick it is lawful, still in the open (he binds to
   the wall only at 3.15 s): the guard has nothing to hold, and the battle is the flag-off battle tick for tick. */
test('a man in the open is assigned exactly as before, and the station path after it is unchanged', () => {
  const g = play('', { gate: false, until: 30 }),
    off = play(OFF, { gate: false, until: 30 });
  assert.ok(g.ev.accepted != null && g.ev.accepted < 3.15, 'assigned from the open at ' + g.ev.accepted);
  assert.deepEqual(g.ev, off.ev);
  assert.deepEqual(
    g.rows.map(x => x.digest),
    off.rows.map(x => x.digest),
    'the same battle with the guard on and off'
  );
  assert.equal((g.summary.coverGuard || { holds: 0 }).holds, 0);
});

console.log('station-cover-guard-check: ' + n + ' passed');
