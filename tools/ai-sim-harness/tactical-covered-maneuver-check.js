#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const H = require('./harness');
const { loadModule } = require('./module-loader');
const C = require('../../battle/tactical-capability-contract');
let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('PASS ' + name);
}
function world(range = 100, flags = '&commandPosture=0') {
  H.resetIds();
  const r = H.bootstrap({
    search:
      '?stressAct=0&tacticalController=new' +
      (flags.includes('commandRelay=') ? '' : '&commandRelay=0') +
      flags,
    stats: true
  });
  const systems = {};
  r.BattleModules.registerSystem = (id, s) => (systems[id] = s);
  r.BattleModules.unitsFor = b => b._roster.us.concat(b._roster.ge);
  r.BattleTacticalCapabilityContract = C;
  for (const f of [
    'battle/movement-resolver.js',
    'battle/modules/13a-tactical-controller.js',
    'battle/modules/13b-tactical-owner-adapters.js',
    'battle/modules/13c-tactical-march-provider.js',
    'battle/modules/13d-tactical-contact-skills.js',
    'battle/modules/13e-tactical-covered-maneuver.js',
    'battle/modules/46-ammunition-stoppages.js'
  ])
    loadModule(r, f, { location: r.location });
  r.BattleCommanderAI = { policyFor: () => ({ routeArrivalRadius: 8 }) };
  const b = H.makeBattle(r, { seed: 77 });
  b.time = 10;
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 300 },
    facing: 0
  });
  const ge = H.addSquad(r, b, {
    id: 'ge-0',
    faction: 'ge',
    x: 0,
    z: range,
    objective: { x: 0, z: -300 },
    facing: Math.PI
  });
  q.commandPhase = 'assault';
  q.state = 'advance';
  q._macroMission = { version: 1, owner: 'force-command', intent: 'capture', status: 'executing' };
  q.route = [{ x: 0, z: 300 }];
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  const w = {
    r,
    b,
    q,
    ge,
    target: ge.members[2],
    E: r.BattleEngagement,
    TC: r.BattleTacticalController,
    S: r.BattleTacticalContactSkills
  };
  systems['tactical-march-provider'].onBattleStart(b);
  for (const s of q.members.concat(ge.members)) r.BattleAmmunition.initialize(s);
  // Long training magazines isolate team/adoption lifecycle; separate cases revoke ammo/reload.
  q.members.forEach(s => (s.weapon.ammo = 500));
  b.onHit = () => {};
  b.random = () => 0.99;
  ge.members.forEach(s => {
    s.hp = 100000;
    s.maxHp = 100000;
  });
  w.M = r.BattleTacticalCoveredManeuver;
  w.ammoTick = () => systems['ammunition-stoppages'].onSimulationStep(b, { dt: 0.15 });
  // Controlled geometry fixture: test lifecycle and adoption independently of the real-map
  // route sampler (covered-bounds-check and hosted QA exercise the physical geometry).
  const cover = r.BattleCoverPositions;
  w.readBoundThreats = cover.boundThreats;
  cover.boundThreats = () => [{ x: 0, z: range, at: b.time, confidence: 1, source: 'seen' }];
  const origins = new Map(q.members.map(s => [s, { x: s.root.position.x, z: s.root.position.z }]));
  cover.candidates = (s, sim, threat, max) =>
    [-1, 1].map(dir => {
      const origin = origins.get(s);
      const p = { x: origin.x, z: origin.z + dir * 6 };
      const slot = { ...p, id: 'fixture:' + s.id + ':' + dir, normalX: 0, normalZ: -1 };
      return { ...p, slot, slotId: slot.id };
    });
  cover.boundRoute = () => ({ eligible: true, reason: 'fixture-covered-segment' });
  // The contact-route planner has its own deterministic geometry tests.
  // Here isolate the Meso/Engagement adoption and support-fire lifecycle
  // using a physically valid six-meter cover waypoint and live shot receipts.
  r.BattleTacticalContactRoute = {
    tuning: { maxHop: 26 },
    pick: (soldier, sim, reports, goal) => {
      const points = cover.candidates(soldier, sim, reports[0], 26);
      const current = soldier.root.position;
      const remaining = Math.hypot(current.x - goal.x, current.z - goal.z);
      const toward = points.filter(
        p =>
          Math.hypot(p.x - goal.x, p.z - goal.z) < remaining - 1 &&
          cover.boundRoute(soldier, sim, p, reports).eligible
      );
      const point = toward[0];
      return {
        point: point ? { x: point.x, z: point.z } : null,
        score: point ? Math.hypot(point.x - goal.x, point.z - goal.z) : null,
        exposure: 0,
        stats: { total: points.length, progressing: toward.length, safe: toward.length, rejected: {} }
      };
    },
    evaluate: (soldier, sim, point, reports) => cover.boundRoute(soldier, sim, point, reports)
  };
  see(w);
  return w;
}
function see(w, target = w.target) {
  w.target = target;
  w.q.members.forEach(s => {
    s.target = target;

    s.root.rotation.y = 0;
    w.r.SquadAI.rememberSeen(s, target, w.b, true, 'contact-fixture');
  });
  w.q.contact = {
    unit: target,
    x: target.root.position.x,
    z: target.root.position.z,
    at: w.b.time,
    firstHandAt: w.b.time,
    seenBy: w.q.members[2].id,
    stance: 'stand'
  };
}
function squad(w) {
  w.TC.dispatch(w.b, w.q, 'executeMission');
  w.r.SquadAI.updateSquad(w.q, w.b);
}
function micro(w) {
  w.q.members.forEach(s => {
    w.E.updateSoldier(s, w.b);
    w.r.BattleMovementResolver.resolve(s, w.b);
  });
}
function live(w, cap) {
  return (w.TC.summary(w.b).live || []).filter(a => !cap || a.capability === cap);
}
function clean(w) {
  const s = w.TC.summary(w.b);
  assert.equal(s.stats.faults, 0);
  assert.equal(s.pending, 0);
}

function tick(w) {
  w.b.time += 0.15;
  w.ammoTick();
  see(w);
  squad(w);
  micro(w);
  for (const s of w.q.members) {
    w.r.SquadAI.tickFireCooldown(s, 0.15);
    H.stepMovement(w.b, s, 0.15);
  }
}
function until(w, predicate, seconds = 20) {
  for (let i = 0; i < seconds / 0.15; i++) {
    tick(w);
    if (predicate()) return;
  }
  throw Error(
    'condition did not occur: ' + JSON.stringify(w.M.summary(w.q)) + ' ' + JSON.stringify(w.TC.summary(w.b))
  );
}
test('no-window early exits do not build unused maneuver basis; eligible updates still build it', () => {
  const w = world();
  const A = w.r.BattleAmmunition;
  const original = A.shotEvidence;
  let evidenceReads = 0;
  A.shotEvidence = function (s, sim) {
    evidenceReads++;
    return original(s, sim);
  };
  const ctx = {
    sim: w.b,
    squad: w.q,
    token: { battleId: 'fixture', generation: 1, controllerEpoch: 1, missionVersion: 1, rosterRevision: 1 },
    stage: () => null,
    request: () => ({ ok: false, reason: 'fixture-refusal' }),
    finish: () => true
  };
  w.q.inContact = false;
  for (let i = 0; i < 20; i++) w.M.update(ctx);
  assert.equal(evidenceReads, 0, 'no contact requires no per-soldier shot-evidence basis');
  assert.equal(w.M.summary(w.q).pendingCover, false);
  assert.equal(w.M.summary(w.q).reason, 'no-authorized-contact');
  w.q.inContact = true;
  const Q = w.r.BattleSquadStability;
  const succession = Q.controllerSuccession;
  Q.controllerSuccession = () => false;
  w.M.update(ctx);
  assert.ok(evidenceReads > 0, 'first eligible decision still rebuilds the authoritative basis');
  Q.controllerSuccession = succession;
  A.shotEvidence = original;
  clean(w);
});
test('recent support receipts survive reload and quiet handback while live support stays strict', () => {
  const w = world();
  const s = w.q.members[0];
  const A = w.r.BattleAmmunition;
  const original = A.shotEvidence;
  A.shotEvidence = man => (man === s ? { at: w.b.time - 1 } : original(man, w.b));
  s.reloading = true;
  s.eng.state = 'advance';
  s.target = null;
  assert.equal(w.E.supportReceipt(s, w.b, w.b.time - 3), true);
  assert.equal(w.E.supportDischarged(s, w.b, w.b.time - 3), false);
  A.shotEvidence = original;
  clean(w);
});
test('leader and machine gun require two real forward firing riflemen before a single covered relocation', () => {
  const w = world();
  const Q = w.r.BattleSquadStability;
  const A = w.r.SquadAI;
  const gunner = w.q.members.find(s => A.isMachineGun(s));
  const leader = A.leaderOf(w.q);
  const shooters = w.q.members.filter(s => s !== leader && !A.isMachineGun(s)).slice(0, 2);
  const param = { direction: 'forward', team: 'alpha', moverId: String(gunner.id), supportRelocation: true };
  w.q.inContact = true; // the native Meso gate requires active, reported squad contact
  assert.equal(Q.controllerBound.begin(w.q, w.b, param), null, 'no forward riflemen yet');
  shooters.forEach(s => (s.root.position.z += 65));
  assert.equal(Q.controllerBound.begin(w.q, w.b, param), null, 'positions alone are not shooting receipts');
  const original = w.E.supportDischarged;
  w.E.supportDischarged = (s, sim, since) => shooters.includes(s);
  const h = Q.controllerBound.begin(w.q, w.b, param);
  assert.ok(h && h.supportRelocation, 'one rear MG can relocate behind two independently firing riflemen');
  assert.equal(h.movers.length, 1);
  assert.equal(h.movers[0], gunner);
  assert.ok(h.holders.includes(leader), 'the squad leader remains available to command');
  /* #879 3e: before the lease arms nobody is spare (Kit), though the two receipts already meet its need. Armed, the
     relocation still needs both firing holders, so neither is spare; the leader's support is not needed, so he is
     (Engagement may then let him take cover near him). */
  assert.equal(h.armed, undefined, 'fixture: not armed yet');
  assert.equal(Q.controllerBound.spare(leader, w.b), false, 'before arming nobody is spare');
  assert.equal(Q.controllerBound.spare(shooters[0], w.b), false, 'before arming nobody is spare');
  assert.ok(Q.controllerBound.arm(w.q, w.b), 'the two receipts arm it');
  assert.equal(Q.controllerBound.spare(shooters[0], w.b), false, 'a supporter the lease needs is not spare');
  assert.equal(Q.controllerBound.spare(leader, w.b), true, 'a holder the support does not need is spare');
  assert.equal(Q.controllerBound.spare(gunner, w.b), false, 'the mover is not a holder');
  assert.equal(
    Q.controllerBound.begin(w.q, w.b, { ...param, moverId: String(leader.id) }),
    null,
    'one support move at a time'
  );
  assert.ok(Q.controllerBound.end(w.q, w.b, h));
  assert.equal(Q.controllerBound.spare(leader, w.b), false, 'no lease, nobody is spare');
  w.E.supportDischarged = original;
  clean(w);
});
test('new-controller formation authorizations have one movement writer; legacy stays unchanged', () => {
  const w = world();
  const s = w.q.members[4];
  const first = { x: s.root.position.x + 3, z: s.root.position.z + 5 };
  const legacy = { x: s.root.position.x - 7, z: s.root.position.z - 9 };
  w.r.BattleMovementResolver.proposeOrder(s, first, w.b, false, 'squad-stability');
  const original = { ...s.orderDestination };
  w.r.BattleMovementResolver.proposeOrder(s, legacy, w.b, false, 'squad-orders');
  assert.deepEqual(s.orderDestination, original, 'legacy squad orders cannot reverse new Meso destinations');
  assert.equal(w.TC.requestMode(w.b, w.q, 'legacy').ok, true);
  w.r.BattleMovementResolver.proposeOrder(s, legacy, w.b, false, 'squad-orders');
  assert.notDeepEqual(s.orderDestination, original, 'ordinary legacy publisher is unchanged in legacy mode');
  clean(w);
});
test('Meso publication and cleanup keep their real owner inside another module hook; real foreign writes remain visible', () => {
  const w = world(100, '&commandMovement=0&commandPosture=0');
  w.r.BattleModules.listSystems = () => [];
  loadModule(w.r, 'battle/modules/36-order-provenance.js', { location: w.r.location });
  const P = w.r.BattleOrderProvenance,
    Q = w.r.BattleSquadStability.controllerMovement,
    s = w.q.members[4];
  P.instrument(w.b);
  let order;
  P.withOwner('building-hardpoints', 'station policy calls controller cleanup', () => {
    order = Q.publish(w.q, w.b, s, { x: 20, z: 10 }, 'owner-test');
    Q.end(s, order);
  });
  const history = P.history(s, 'orderDestination', 20);
  assert.ok(history.length >= 2);
  assert.ok(
    history.every(e => e.owner === 'squad-stability'),
    'the actual Meso service owns both writes'
  );
  assert.equal(P.conflicts(w.b).length, 0, 'a call through another module is not a competing writer');
  Q.publish(w.q, w.b, s, { x: 22, z: 12 }, 'owner-test-2');
  P.withOwner('building-hardpoints', 'genuine foreign mutation', () => {
    s.orderDestination = { x: -30, z: -20 };
  });
  Q.publish(w.q, w.b, s, { x: 24, z: 14 }, 'owner-test-3');
  assert.ok(P.conflicts(w.b).length > 0, 'a genuine intervening foreign destination is still detected');
});
test('diagnostics preserve the UI contract for movers with no personal contact', () => {
  const w = world();
  const native = w.r.BattleCoverPositions.boundThreats;
  const missing = w.q.members[7];
  w.r.BattleCoverPositions.boundThreats = (man, sim) => (man === missing ? [] : native(man, sim));
  until(
    w,
    () => w.M.summary(w.q)?.diagnostic?.teams?.some(t => t.result === 'no-personal-reported-contact'),
    8
  );
  const t = w.M.summary(w.q).diagnostic.teams.find(row => row.moverId === String(missing.id));
  assert.equal(t.result, 'no-personal-reported-contact');
  assert.deepEqual(t.moverFailures, []);
  assert.deepEqual(t.routeRejections, {});
  assert.equal(t.prunedEdges, 0);
  assert.equal(t.candidates, 0);
  clean(w);
});
test('command-delivery preflight prunes disconnected movers before expensive route selection', () => {
  const w = world();
  const Q = w.r.BattleSquadStability;
  const A = w.r.SquadAI;
  const eligibleTeams = ['alpha', 'bravo', 'charlie'];
  const man = w.q.members.find(s => eligibleTeams.includes(Q.teamKeyFor(s)) && !A.isMachineGun(s));
  const CR = w.r.BattleCommandReception;
  const real = CR.canDeliverMovement;
  const asked = [];
  CR.canDeliverMovement = function (sq, sim, s) {
    asked.push(s);
    return s !== man;
  };
  squad(w);
  assert.ok(asked.includes(man), 'delivery preflight consulted authoritative command service');
  const audit = w.M.summary(w.q).diagnostic;
  assert.equal(audit.teams.find(t => t.moverId === String(man.id))?.result, 'command-link-unreachable');
  CR.canDeliverMovement = real;
  clean(w);
});
test('one or two mandatory covering shooters are not routed before candidate ranking', () => {
  for (const numberOfShooters of [1, 2, 3]) {
    const w = world();
    const A = w.r.SquadAI;
    const Q = w.r.BattleSquadStability;
    const Ammo = w.r.BattleAmmunition;
    const inMoverTeam = s => ['alpha', 'bravo', 'charlie'].includes(Q.teamKeyFor(s));
    const eligible = w.q.members.filter(s => inMoverTeam(s) && !A.isMachineGun(s));
    const shooters = new Set(eligible.slice(0, numberOfShooters).map(s => String(s.id)));
    assert.equal(shooters.size, numberOfShooters);

    const priorEvidence = Ammo.shotEvidence;
    const priorPick = w.r.BattleTacticalContactRoute.pick;
    const routed = new Set();
    Ammo.shotEvidence = function (s, sim) {
      return shooters.has(String(s.id)) ? { at: sim.time, shots: 1 } : null;
    };
    w.r.BattleTacticalContactRoute.pick = function (s) {
      routed.add(String(s.id));
      return priorPick.apply(this, arguments);
    };

    squad(w);
    const audit = w.M.summary(w.q).diagnostic;
    assert.ok(audit && audit.teams.length);
    if (numberOfShooters <= 2) {
      for (const id of shooters) {
        assert.equal(routed.has(id), false);
        const reason = audit.teams.find(row => row.moverId === id)?.result;
        assert.equal(reason, 'reserved-covering-shooter');
      }
    } else {
      const routedFiring = [...shooters].some(id => routed.has(id));
      assert.equal(routedFiring, true);
    }
    assert.ok(routed.size > 0);
    Ammo.shotEvidence = priorEvidence;
    w.r.BattleTacticalContactRoute.pick = priorPick;
    clean(w);
  }
});
test('advance waits for real discharges, personal movement adoption, physical arrival and alternates teams', () => {
  const w = world();
  squad(w);
  micro(w);
  assert.equal(w.M.summary(w.q).phase, 'support');
  assert.equal(live(w, 'combat.bound').length, 0, 'readiness is not discharge');
  until(w, () => w.M.summary(w.q).phase === 'moving');
  assert.ok(w.M.summary(w.q).supporters.length >= 1);
  const moving = live(w, 'combat.bound');
  assert.ok(moving.length >= 2, 'native orders must start concurrently');
  assert.equal(new Set(moving.map(x => x.actorId)).size, moving.length);
  until(w, () => w.M.summary(w.q).checkins >= 2);
  const arrived = w.M.summary(w.q)
    .history.filter(h => h.phase === 'checkin')
    .map(h => h.reason);
  assert.ok(new Set(arrived).size >= 2, 'different soldiers check in independently');
  clean(w);
});
test('a squad whose course of action holds starts no covered bound; ?controllerCoaGate=0 ignores it', () => {
  function reach(flags) {
    const w = world(100, '&commandPosture=0' + flags);
    w.r.BattleSquadStability.coaHolds = () => true;
    squad(w);
    micro(w);
    for (let i = 0; i < 80; i++) tick(w);
    return w;
  }
  const held = reach('');
  assert.notEqual(held.M.summary(held.q).phase, 'moving');
  assert.equal(held.M.summary(held.q).reason, 'coa-holds');
  assert.equal(live(held, 'combat.bound').length, 0);
  const open = reach('&controllerCoaGate=0');
  assert.ok(
    open.M.summary(open.q).checkins >= 1 || open.M.summary(open.q).phase === 'moving',
    'the off flag restores bounding'
  );
});
test('refusal of one personal bound preserves an already accepted peer order', () => {
  const w = world(),
    E = w.r.BattleEngagement.controllerCombat,
    native = E.bound;
  let requested = 0;
  E.bound = function () {
    requested++;
    if (requested === 2) return null;
    return native.apply(this, arguments);
  };
  until(w, () => requested >= 2 && w.M.summary(w.q)?.phase === 'moving', 40);
  assert.ok(live(w, 'combat.bound').length >= 1, 'a valid peer order must survive');
  assert.equal(w.M.summary(w.q).personalOrdersRejected, 1);
  assert.equal(w.M.summary(w.q).windowsStarted, 1);
  until(w, () => w.M.summary(w.q).checkins >= 1, 35);
  assert.ok(w.M.summary(w.q).personalOrdersAccepted >= 1);
  clean(w);
});
test('recently firing riflemen can continue covered movement while two real shooters remain', () => {
  const w = world();
  const pick = w.r.BattleTacticalContactRoute.pick;
  w.r.BattleTacticalContactRoute.pick = () => ({
    point: null,
    score: 0,
    stats: { total: 0, progressing: 0, safe: 0, rejected: {} }
  });
  const firing = () =>
    w.q.members.filter(s => {
      const shot = w.r.BattleAmmunition.shotEvidence(s, w.b);
      return shot && shot.at >= w.b.time - 3;
    });
  until(w, () => firing().length >= 7, 30);
  w.r.BattleTacticalContactRoute.pick = pick;
  // A new real shot receipt must invalidate a denied cover plan even if the
  // fireteam has not changed position. No synthetic location change required.
  until(w, () => live(w, 'combat.bound').length >= 1, 20);
  const movers = new Set(live(w, 'combat.bound').map(a => a.actorId));
  assert.ok(firing().filter(s => !movers.has(String(s.id))).length >= 2);
  assert.ok(
    live(w, 'combat.bound').some(a => firing().some(s => String(s.id) === a.actorId)),
    'a previous shooter is allowed to become the next covered mover'
  );
  clean(w);
});
test('a defensive staging arrival at B continues to its retained C through native adoption and check-in', () => {
  const w = world();
  w.q._macroMission = {
    version: 2,
    action: 'defend',
    intent: 'defend',
    status: 'executing',
    point: { x: 0, z: 0 },
    objectiveId: 'captured'
  };
  w.q.commandPhase = 'defend';
  w.r.BattleObjectiveSystem = { get: () => ({ def: { radius: 30 } }) };
  const origins = new Map(w.q.members.map(s => [s, { x: s.root.position.x, z: s.root.position.z }]));
  w.r.BattleCoverPositions.candidates = s =>
    [6, 12].map(step => {
      const origin = origins.get(s),
        p = { x: origin.x, z: origin.z + step };
      const slot = { ...p, id: 'retained:' + s.id + ':' + step, normalX: 0, normalZ: -1 };
      return { ...p, slot, slotId: slot.id };
    });
  w.r.BattleTacticalContactRoute.pickDefense = (s, sim, reports, center, radius, team, retained) => {
    const points = w.r.BattleCoverPositions.candidates(s),
      cursor = retained ? retained.cursor : 0;
    return {
      point: { x: points[cursor].x, z: points[cursor].z },
      waypoints: points,
      reused: !!retained,
      score: 1,
      exposure: 0,
      stats: { total: 2, progressing: 2, safe: 2, rejected: {} }
    };
  };
  until(w, () => w.M.summary(w.q)?.retainedRoutes.some(r => r.cursor >= 2), 60);
  const route = w.M.summary(w.q).retainedRoutes.find(r => r.cursor >= 2);
  const man = w.q.members.find(s => String(s.id) === route.moverId);
  assert.ok(
    Math.hypot(man.root.position.x - route.waypoints[1].x, man.root.position.z - route.waypoints[1].z) <=
      0.45,
    'C is physically reached, not just selected'
  );
  assert.equal(w.q._macroMission.action, 'defend');
  clean(w);
});
test('a man at a prepared defence post is never a covered mover; his squadmates still hop', () => {
  const w = world();
  w.q._macroMission = {
    version: 2,
    action: 'defend',
    intent: 'defend',
    status: 'executing',
    point: { x: 0, z: 0 },
    objectiveId: 'captured'
  };
  w.q.commandPhase = 'defend';
  w.r.BattleObjectiveSystem = { get: () => ({ def: { radius: 30 } }) };
  const posted = new Set();
  w.q.members.forEach((s, i) => {
    if (i % 2 === 0) {
      s._preparedDefensePost = { x: s.root.position.x, z: s.root.position.z };
      posted.add(String(s.id));
    }
  });
  const origins = new Map(w.q.members.map(s => [s, { x: s.root.position.x, z: s.root.position.z }]));
  w.r.BattleCoverPositions.candidates = s =>
    [6, 12].map(step => {
      const origin = origins.get(s),
        p = { x: origin.x, z: origin.z + step };
      const slot = { ...p, id: 'retained:' + s.id + ':' + step, normalX: 0, normalZ: -1 };
      return { ...p, slot, slotId: slot.id };
    });
  w.r.BattleTacticalContactRoute.pickDefense = (s, sim, reports, center, radius, team, retained) => {
    const points = w.r.BattleCoverPositions.candidates(s),
      cursor = retained ? retained.cursor : 0;
    return {
      point: { x: points[cursor].x, z: points[cursor].z },
      waypoints: points,
      reused: !!retained,
      score: 1,
      exposure: 0,
      stats: { total: 2, progressing: 2, safe: 2, rejected: {} }
    };
  };
  until(w, () => w.M.summary(w.q)?.retainedRoutes.length > 0, 60);
  const routes = w.M.summary(w.q).retainedRoutes;
  assert.ok(routes.length > 0, 'unposted men still hop');
  routes.forEach(r => assert.ok(!posted.has(String(r.moverId)), 'no posted man is moved: ' + r.moverId));
  clean(w);
});
test('one eligible native mover uses the singular Meso contract and reaches physical cover', () => {
  const w = world();
  const original = w.r.BattleTacticalContactRoute.pick;
  const one = w.q.members.find(
    s =>
      !w.r.SquadAI.isMachineGun(s) &&
      ['alpha', 'bravo', 'charlie'].includes(w.r.BattleSquadStability.teamKeyFor(s))
  );
  assert.ok(one);
  w.r.BattleTacticalContactRoute.pick = (s, ...args) =>
    s === one
      ? original(s, ...args)
      : {
          point: null,
          waypoints: [],
          score: null,
          stats: { total: 0, progressing: 0, safe: 0, rejected: { 'controlled-one-person-case': 1 } }
        };
  until(w, () => w.M.summary(w.q)?.phase === 'moving', 40);
  assert.equal(live(w, 'combat.bound').length, 1);
  assert.equal(live(w, 'combat.bound')[0].actorId, String(one.id));
  const cover = live(w, 'maneuver.cover');
  assert.equal(cover.length, 1);
  assert.equal(cover[0].stage, 'executing');
  until(w, () => w.M.summary(w.q)?.checkins >= 1, 30);
  clean(w);
});
test('new controller repositions to protect a captured objective without changing DEFEND intent', () => {
  const w = world();
  w.q._macroMission = {
    version: 2,
    action: 'defend',
    intent: 'defend',
    status: 'executing',
    point: { x: 0, z: 0 },
    objectiveId: 'captured'
  };
  w.q.commandPhase = 'defend';
  w.r.BattleObjectiveSystem = { get: () => ({ def: { radius: 30 } }) };
  w.r.BattleTacticalContactRoute.pickDefense = (soldier, sim, reports, center, radius) => {
    assert.deepEqual(center, { x: 0, z: 0 });
    assert.equal(radius, 30);
    const p = w.r.BattleCoverPositions.candidates(soldier, sim, reports[0], 26).find(
      v => v.z > soldier.root.position.z
    );
    return {
      point: p && { x: p.x, z: p.z },
      waypoints: p ? [p] : [],
      score: 1,
      exposure: 0,
      stats: { total: 2, progressing: 1, safe: 1, rejected: {} }
    };
  };
  until(w, () => w.M.summary(w.q)?.phase === 'moving', 40);
  assert.ok(live(w, 'combat.bound').length >= 1, 'defend can move under actual covering fire');
  until(w, () => w.M.summary(w.q)?.checkins >= 1, 30);
  assert.ok(w.M.summary(w.q).retainedRoutes.some(route => route.active));
  assert.equal(w.q._macroMission.action, 'defend');
  clean(w);
});
test('retreat retains a real firing holder, moves backward, selects another mover and falls back on support loss', () => {
  const w = world();
  w.q.establishment = 25; // fixed casualty ratio keeps the native morale owner in retreat
  w.q.home = { x: 0, z: -200 };
  until(w, () => w.M.summary(w.q)?.phase === 'moving');
  assert.equal(w.q.state, 'retreat');
  assert.equal(w.M.summary(w.q).direction, 'back');
  assert.ok(live(w, 'combat.bound').length >= 2, 'retreat uses individual simultaneous orders');
  const movers = live(w, 'combat.bound').map(a => w.q.members.find(s => String(s.id) === a.actorId));
  const origins = movers.map(s => s.root.position.z);
  until(w, () => w.M.summary(w.q).completed >= 1);
  assert.ok(movers.every((s, i) => s.root.position.z < origins[i]));
  assert.ok(w.M.summary(w.q).checkins >= 1);
  for (const s of w.q.members)
    if (w.r.BattleSquadStability.controllerBound.role(s, w.b) === 'cover') s.outOfAmmo = true;
  tick(w);
  assert.equal(live(w, 'combat.bound').length, 0);
  assert.equal(live(w, 'maneuver.cover').length, 0);
  assert.equal(w.q.state, 'retreat');
  /* The Squad Leader's retreat order reaches the men by Command Reception (spec 004 S3), not on this tick. */
  until(w, () => w.q.members.some(s => s._movementResolver?.last?.kind === 'retreat'), 5);
  clean(w);
});
test('a movement publication cannot execute before the mover personally adopts its envelope', () => {
  const w = world();
  until(w, () => w.M.summary(w.q)?.phase === 'moving');
  const moving = live(w, 'combat.bound');
  assert.ok(moving.some(a => a.stage === 'published'));
  for (const a of moving.filter(a => a.stage === 'published')) {
    const s = w.q.members.find(s => String(s.id) === a.actorId);
    assert.notEqual(s._movementResolver?.last?.kind, 'cover-bound');
  }
  until(w, () => live(w, 'combat.bound').some(a => a.stage === 'executing'));
  clean(w);
});
test('the probe records only the reports read by the leader when a cover window ends', () => {
  function exercise(observe, cause) {
    const w = world(),
      C = w.r.BattleCoverPositions,
      A = w.r.SquadAI,
      read = C.boundThreats,
      soldier = A.soldierContact,
      shared = A.squadContactsMap,
      calls = { threats: 0, soldier: 0, shared: 0 };
    let lapse = false,
      reading = false;
    const report = x => ({ x, z: 90, at: w.b.time, confidence: 1, unit: w.target });
    A.soldierContact = function (...args) {
      calls.soldier++;
      if (!reading) return soldier.apply(this, args);
      if (cause === 'missing') return null;
      if (cause === 'stale') return { ...report(1), at: w.b.time - 11 };
      return { ...report(1), secondary: report(2) };
    };
    A.squadContactsMap = function (...args) {
      calls.shared++;
      if (!reading) return shared.apply(this, args);
      return cause === 'overflow' ? [report(2), report(3), report(4)] : [];
    };
    C.boundThreats = function (s, sim) {
      calls.threats++;
      if (!lapse || s !== A.leaderOf(w.q)) return read(s, sim);
      reading = true;
      try {
        return w.readBoundThreats(s, sim);
      } finally {
        reading = false;
      }
    };
    let trace;
    if (observe) {
      loadModule(w.r, 'scripts/probes/covered-maneuver-observer.js');
      trace = w.r.installCoveredManeuverObserver(w.b);
    }
    until(w, () => live(w, 'combat.bound').some(a => a.stage === 'executing'));
    if (cause === 'cancel') {
      for (const s of w.q.members)
        if (w.r.BattleSquadStability.controllerBound.role(s, w.b) === 'cover') s.outOfAmmo = true;
    } else lapse = true;
    tick(w);
    clean(w);
    const end = trace?.events.find(e => e.kind === 'finish' && e.reason === 'window-ended');
    return { end, state: { calls, history: w.M.summary(w.q).history, live: live(w) } };
  }
  for (const cause of ['missing', 'stale', 'overflow', 'cancel']) {
    const { end, state } = exercise(true, cause);
    assert.deepEqual(state, exercise(false, cause).state, 'no extra contact reads or changed actions');
    const win = end.window;
    assert.equal(win.contact, true);
    assert.equal(win.leaderReports, cause === 'cancel' ? 1 : 0);
    assert.equal(win.stage, cause === 'cancel' ? 'cancelled' : 'executing');
    if (cause === 'cancel') assert.equal(win.leaderInputs, undefined);
    else {
      assert.deepEqual(
        Array.from(win.leaderInputs, p => p.x),
        { missing: [], stale: [1], overflow: [1, 2, 2, 3, 4] }[cause]
      );
      if (cause === 'stale') assert.equal(win.leaderInputs[0].age, 11);
      for (const p of win.leaderInputs)
        assert.deepEqual(Object.keys(p).sort(), ['age', 'confidence', 'x', 'z']);
    }
  }
});

test('an unreachable personal bound is cancelled, its mover released and the squad re-decides', () => {
  const w = world();
  const published = () => live(w, 'combat.bound').some(a => a.stage === 'published');
  until(w, () => w.M.summary(w.q)?.phase === 'moving' && published());
  const action = live(w, 'combat.bound').find(a => a.stage === 'published');
  const man = w.q.members.find(s => String(s.id) === action.actorId);
  const CR = w.r.BattleCommandReception;
  const realPeek = CR.peek;
  CR.peek = function (s, sim, category, scope) {
    if (s === man && category === 'movement' && scope === 'soldier:' + String(man.id))
      return {
        data: { publishKey: 'controller:' + action.actionId },
        unreachable: true,
        adoptedAt: null
      };
    return realPeek.apply(this, arguments);
  };
  w.E.updateSoldier(man, w.b);
  assert.equal(
    live(w, 'combat.bound').find(a => a.actionId === action.actionId).stage,
    'published',
    'fresh unreachable receipts get a delivery retry window'
  );
  w.b.time += 8.1;
  w.E.updateSoldier(man, w.b);
  const refused = live(w, 'combat.bound').find(a => a.actionId === action.actionId);
  assert.equal(refused.stage, 'cancelled');
  assert.equal(refused.reason, 'bound-command-unreachable');
  tick(w);
  assert.equal(
    live(w, 'combat.bound').some(a => a.actionId === action.actionId),
    false
  );
  assert.ok(
    w.M.summary(w.q).history.some(h => h.reason.includes('bound-command-unreachable:' + action.actorId)),
    'the Squad Leader observes the exact failure and interrupts this mover'
  );
  assert.ok(w.M.summary(w.q).personalOrdersInterrupted >= 1);
  CR.peek = realPeek;
  clean(w);
});
test('an unadopted pending bound waits for planned reception, then expires if still unadopted', () => {
  const w = world();
  const published = () => live(w, 'combat.bound').some(a => a.stage === 'published');
  until(w, () => w.M.summary(w.q)?.phase === 'moving' && published());
  const action = live(w, 'combat.bound').find(a => a.stage === 'published');
  const man = w.q.members.find(s => String(s.id) === action.actorId);
  const CR = w.r.BattleCommandReception;
  const realPeek = CR.peek;
  let adoptedAt = w.b.time + 20;
  CR.peek = function (s, sim, category, scope) {
    if (s === man && category === 'movement' && scope === 'soldier:' + String(man.id))
      return {
        data: { publishKey: 'controller:' + action.actionId },
        unreachable: false,
        adoptedAt
      };
    return realPeek.apply(this, arguments);
  };
  const now = w.b.time;
  w.b.time = now + 9;
  w.E.updateSoldier(man, w.b);
  assert.equal(
    live(w, 'combat.bound').find(a => a.actionId === action.actionId).stage,
    'published',
    'a future scheduled reception must not be mistaken for a missed deadline'
  );
  adoptedAt = now + 1;
  w.E.updateSoldier(man, w.b);
  const failed = live(w, 'combat.bound').find(a => a.actionId === action.actionId);
  assert.equal(failed.stage, 'cancelled');
  assert.equal(failed.reason, 'bound-adoption-overdue');
  CR.peek = realPeek;
  clean(w);
});
/* This checks a REAL Command Reception envelope, not a stubbed peek. The link
   was available at the initial controller publication; it becomes disconnected
   before a replacement personal envelope is issued. */
function publishedBoundWithLostLink() {
  const w = world(100, '&commandRelay=1&commandPosture=0&squadRelay=0');
  const published = () => live(w, 'combat.bound').some(a => a.stage === 'published');
  until(w, () => w.M.summary(w.q)?.phase === 'moving' && published());
  const leader = w.r.SquadAI.leaderOf(w.q);
  const action = live(w, 'combat.bound').find(
    a => a.stage === 'published' && a.actorId !== String(leader.id)
  );
  assert.ok(action, 'an independent published personal mover is available');
  const man = w.q.members.find(s => String(s.id) === action.actorId);
  const beforeX = leader.root.position.x;
  leader.root.position.x += 220;
  const CR = w.r.BattleCommandReception;
  assert.equal(CR.canDeliverMovement(w.q, w.b, man), false, 'link is now physically unreachable');
  const meta = {
    scope: 'soldier:' + String(man.id),
    action: 'controller',
    signature: 'fixture:post-publication-link-loss:' + action.actionId,
    reference: 'point',
    point: { x: man.root.position.x, z: man.root.position.z + 6 },
    data: { publishKey: 'controller:' + action.actionId }
  };
  CR.publish(w.q, w.b, 'movement', [man], meta);
  const rec = CR.peek(man, w.b, 'movement', meta.scope);
  assert.equal(rec.unreachable, true, 'real transport rejected the envelope');
  assert.equal(rec.data.publishKey, meta.data.publishKey);
  return { w, action, man, leader, CR, meta, beforeX };
}
test('real undeliverable bound waits for retry before terminal cancellation and releases its cover claim', () => {
  const { w, action, man, CR } = publishedBoundWithLostLink();
  const before = JSON.stringify(man._movementProgress?.failures || {});
  w.E.updateSoldier(man, w.b);
  assert.equal(
    live(w, 'combat.bound').find(a => a.actionId === action.actionId).stage,
    'published',
    'a temporary unreachable receipt gets the original delivery grace'
  );
  w.b.time += 8.1;
  w.E.updateSoldier(man, w.b);
  const stage = live(w, 'combat.bound').find(a => a.actionId === action.actionId);
  assert.equal(stage.stage, 'cancelled');
  assert.equal(stage.reason, 'bound-command-unreachable');
  assert.equal(
    JSON.stringify(man._movementProgress?.failures || {}),
    before,
    'lost radio/visual contact must not poison pathfinding memory'
  );
  w.b.time += 0.3;
  w.E.updateSoldier(man, w.b);
  assert.equal(man._movementResolver?.combat?.kind, 'hold', 'native hold remains owned until cleanup');
  tick(w);
  assert.equal(
    live(w, 'combat.bound').some(a => a.actionId === action.actionId),
    false
  );
  assert.equal(w.r.BattleCoverPositions.current(man, w.b), null, 'failed actor released cover');
  assert.ok(w.M.summary(w.q).history.some(h => h.reason.includes('bound-command-unreachable')));
  assert.ok(CR.telemetry(w.b).unreachable >= 1);
  clean(w);
});
test('real Command Reception retry preserves a still-pending bound inside delivery grace', () => {
  const { w, action, man, leader, CR, meta, beforeX } = publishedBoundWithLostLink();
  w.b.time += 3;
  w.E.updateSoldier(man, w.b);
  assert.equal(
    live(w, 'combat.bound').find(a => a.actionId === action.actionId).stage,
    'published',
    'the still-unreachable receipt is pending, not terminal, during delivery grace'
  );
  leader.root.position.x = beforeX;
  CR.publish(w.q, w.b, 'movement', [man], meta);
  const rec = CR.peek(man, w.b, 'movement', meta.scope);
  assert.equal(rec.unreachable, false, 'native retry found the returning link');
  assert.ok(rec.adoptedAt > w.b.time, 'receipt gets a fresh actual adoption clock');
  w.E.updateSoldier(man, w.b);
  const current = live(w, 'combat.bound').find(a => a.actionId === action.actionId);
  assert.equal(current.stage, 'published', 'recovered command stays live until its adoption');
  assert.equal(CR.telemetry(w.b).recovered >= 1, true);
  clean(w);
});
test('physically adopted personal bound is never cancelled by the publication deadline', () => {
  const w = world();
  until(w, () => live(w, 'combat.bound').some(a => a.stage === 'executing'));
  const action = live(w, 'combat.bound').find(a => a.stage === 'executing');
  const man = w.q.members.find(s => String(s.id) === action.actorId);
  const at = w.b.time;
  w.b.time += 30;
  w.E.updateSoldier(man, w.b);
  const stage = live(w, 'combat.bound').find(a => a.actionId === action.actionId);
  assert.ok(['executing', 'arrived'].includes(stage.stage), 'adopted B-to-C movement has no time limit');
  w.b.time = at;
  clean(w);
});
test('covering is event-driven: multiple personal moves and no lease expiry while moving', () => {
  const w = world();
  until(w, () => w.M.summary(w.q)?.phase === 'moving');
  const moves = live(w, 'combat.bound');
  assert.ok(moves.length >= 2, 'two or more personal movement orders must execute under one covered window');
  assert.equal(
    new Set(moves.map(a => a.actorId)).size,
    moves.length,
    'each soldier owns an independent native movement task'
  );
  const lease = w.r.BattleLeases.get(w.q, 'bound');
  assert.equal(lease.until, Infinity, 'a native new-controller bound is event-driven, never timed');
  const at = w.b.time;
  w.b.time += 180;
  assert.equal(
    w.r.BattleSquadStability.controllerBound.current(w.q, w.b)?.lease,
    lease,
    'movement owner must survive elapsed clock time without renewing covering shots'
  );
  w.b.time = at;
  until(w, () => w.M.summary(w.q).checkins >= 1);
  assert.ok(
    w.M.summary(w.q).history.some(
      h => h.phase === 'checkin' && h.reason.startsWith('squad-leader-confirmed-physical-arrival:')
    )
  );
  clean(w);
});
test('no covering discharge cannot authorize any movement, regardless of elapsed time', () => {
  const w = world();
  w.q.members.forEach(s => w.r.SquadAI.setFireCooldown(s, 100));
  squad(w);
  micro(w);
  for (let i = 0; i < 16; i++) tick(w);
  assert.equal(live(w, 'combat.bound').length, 0);
  assert.equal(w.M.summary(w.q).phase, 'support');
  assert.equal(w.r.BattleLeases.get(w.q, 'bound').until, Infinity);
  clean(w);
});
test('unsafe geometry, wrong direction, missing reports and non-assault phase cannot begin a window', () => {
  for (const reason of ['geometry', 'direction', 'reports', 'phase']) {
    const w = world();
    if (reason === 'geometry') w.r.BattleCoverPositions.boundRoute = () => ({ eligible: false });
    if (reason === 'direction') w.r.BattleTacticalMarchProvider.target = () => ({ x: 0, z: -300 });
    if (reason === 'reports') w.r.BattleCoverPositions.boundThreats = () => [];
    if (reason === 'phase') w.q.commandPhase = 'defend';
    // Direction test has only forward slots, so the target behind cannot borrow them.
    if (reason === 'direction') {
      const choices = w.r.BattleCoverPositions.candidates;
      w.r.BattleCoverPositions.candidates = (...args) =>
        choices(...args).filter(p => p.z > args[0].root.position.z);
    }
    squad(w);
    micro(w);
    assert.equal(live(w, 'maneuver.cover').length, 0, reason);
    clean(w);
  }
});
test('mission supersession, actor death, player takeover, controller switch and restart release the episode', () => {
  for (const reason of ['mission', 'death', 'player', 'switch', 'restart']) {
    const w = world();
    until(w, () => w.M.summary(w.q)?.phase === 'moving');
    const actor = w.q.members.find(s => String(s.id) === live(w, 'combat.bound')[0].actorId);
    if (reason === 'mission') {
      w.q._macroMission = { version: 2, status: 'executing' };
      w.q.commandPhase = 'defend';
      squad(w);
    }
    if (reason === 'death') {
      actor.dead = true;
      squad(w);
    }
    if (reason === 'player') {
      actor.isPlayer = true;
      squad(w);
    }
    if (reason === 'switch') assert.equal(w.TC.requestMode(w.b, w.q, 'legacy').ok, true);
    if (reason === 'restart') w.TC.beforeRestart(w.b);
    assert.equal(live(w, 'combat.bound').length, 0, reason);
    assert.equal(live(w, 'maneuver.cover').length, 0, reason);
    assert.equal(w.r.BattleCoverPositions.current(actor, w.b), null, reason);
    clean(w);
  }
});
test('small extraction remnants never acquire covering authority', () => {
  const w = world();
  w.q.members.slice(3).forEach(s => (s.dead = true));
  squad(w);
  micro(w);
  assert.equal(w.q.state, 'retreat');
  assert.equal(live(w, 'maneuver.cover').length, 0);
  clean(w);
});
test('discharge evidence does not survive ammunition reset, weapon change or another battle', () => {
  const w = world();
  until(w, () => w.M.summary(w.q)?.phase === 'moving');
  const s = w.q.members.find(s => w.r.BattleAmmunition.shotEvidence(s, w.b));
  assert.ok(s);
  assert.equal(w.r.BattleAmmunition.shotEvidence(s, {}), null);
  const weapon = s.weapon;
  s.weapon = { ...weapon };
  assert.equal(w.r.BattleAmmunition.shotEvidence(s, w.b), null);
  s.weapon = weapon;
  w.r.BattleAmmunition.initialize(s, w.b);
  assert.equal(w.r.BattleAmmunition.shotEvidence(s, w.b), null);
});
test('a squad in contact whose every team has no hop hops, or reports a stall; it never stands silent', () => {
  // Seen on a real meeting seed (controller on, ge-2, 170-300 s, enemy 165-170 m): every team returned
  // no-connected-progress-route, 13c stood down for unconfirmed contact, 13d held fire at 0 of 7 ready,
  // and nobody moved the squad or said so. One owner must act or report.
  const w = world(150);
  w.r.BattleTacticalContactRoute.pick = () => ({
    point: null,
    score: null,
    exposure: 0,
    stats: { total: 0, progressing: 0, safe: 0, rejected: { 'no-connected-progress-route': 1 } }
  });
  for (let i = 0; i < 45 / 0.15; i++) tick(w);
  const m = w.M.summary(w.q);
  const hopped = m.windowsCompleted > 0 || live(w, 'combat.bound').length > 0;
  const stalled = !!(m.stall && isFinite(m.stall.since) && m.stall.reason);
  assert.ok(
    hopped || stalled,
    'no hop and no stall report after 45 s in contact: ' +
      JSON.stringify({ phase: m.phase, reason: m.reason })
  );
  clean(w);
});
test('a stalled no-hop squad searches again once a route exists, without its basis changing', () => {
  const w = world(150),
    real = w.r.BattleTacticalContactRoute.pick;
  w.r.BattleTacticalContactRoute.pick = () => ({
    point: null,
    score: null,
    exposure: 0,
    stats: { total: 0, progressing: 0, safe: 0, rejected: { 'no-connected-progress-route': 1 } }
  });
  for (let i = 0; i < 8 / 0.15; i++) tick(w);
  assert.ok(w.M.summary(w.q).stall, 'the refusal is reported as a stall');
  w.r.BattleTacticalContactRoute.pick = real;
  for (let i = 0; i < 20 / 0.15; i++) tick(w);
  const m = w.M.summary(w.q);
  assert.ok(
    m.windowsStarted > 0 || m.stall === null,
    'the retry found the route: ' + JSON.stringify(m.stall)
  );
  clean(w);
});
function stalledSearches(flags) {
  // A stalled squad whose men drift a metre each tick (the rounded positions in its basis change every
  // tick) and whose reported enemy stays put. Counts route plans over three bound cycles.
  const w = world(150, '&commandPosture=0' + flags);
  let plans = 0;
  w.r.BattleTacticalContactRoute.pick = () => {
    plans++;
    return {
      point: null,
      score: null,
      exposure: 0,
      stats: { total: 0, progressing: 0, safe: 0, rejected: { 'no-connected-progress-route': 1 } }
    };
  };
  const drifter = w.q.members[3];
  for (let i = 0; i < 21 / 0.15; i++) {
    drifter.root.position.x += i % 2 ? -1.2 : 1.2;
    tick(w);
  }
  const m = w.M.summary(w.q);
  assert.ok(m.stall, 'the refusal is reported as a stall');
  return { w, plans, m };
}
test('a stalled squad searches again once per bound cycle, not on every metre of drift (?controllerStallPace=0)', () => {
  const paced = stalledSearches(''),
    old = stalledSearches('&controllerStallPace=0'),
    men = paced.w.q.members.length;
  // 21 s is three 7 s cycles: one search per cycle plus the first, each planning at most every man.
  assert.ok(paced.plans <= 5 * men, 'paced plans ' + paced.plans + ' for ' + men + ' men');
  assert.ok(old.plans > 4 * paced.plans, 'old plans ' + old.plans + ' vs paced ' + paced.plans);
  clean(paced.w);
});
test('a stalled squad searches at once when a new contact is reported, inside the same bound cycle', () => {
  const w = world(150);
  let plans = 0;
  w.r.BattleTacticalContactRoute.pick = () => {
    plans++;
    return {
      point: null,
      score: null,
      exposure: 0,
      stats: { total: 0, progressing: 0, safe: 0, rejected: {} }
    };
  };
  w.b.time = 14.05; // the start of a 7 s bound cycle
  const drifter = w.q.members[3];
  let i = 0;
  while (!(w.M.summary(w.q) || {}).stall && i++ < 40) tick(w);
  assert.ok((w.M.summary(w.q) || {}).stall, 'the refusal is reported as a stall');
  const stalledAt = plans;
  for (let k = 0; k < 8; k++) {
    drifter.root.position.x += k % 2 ? -1.2 : 1.2;
    tick(w);
  }
  assert.equal(plans, stalledAt, 'drift alone waits for the next cycle');
  const one = w.r.BattleCoverPositions.boundThreats;
  w.r.BattleCoverPositions.boundThreats = (s, sim) =>
    one(s, sim).concat([{ x: 40, z: 150, at: w.b.time, confidence: 1, source: 'seen' }]);
  tick(w);
  assert.ok(Math.floor(w.b.time / 7) === 2, 'still inside the same cycle');
  assert.ok(plans > stalledAt, 'a second reported contact searched again at once');
  clean(w);
});
test('a stalled squad in retreat is never paced: drift searches again at once', () => {
  const w = world(150);
  let plans = 0;
  w.r.BattleTacticalContactRoute.pick = () => {
    plans++;
    return {
      point: null,
      score: null,
      exposure: 0,
      stats: { total: 0, progressing: 0, safe: 0, rejected: {} }
    };
  };
  w.b.time = 14.05;
  w.q.state = 'retreat';
  w.q.commandPhase = 'retreat';
  w.r.SquadAI.isExtractionToHome = () => false;
  const drifter = w.q.members[3];
  let i = 0;
  while (!(w.M.summary(w.q) || {}).stall && i++ < 40) {
    w.q.state = 'retreat';
    w.q.commandPhase = 'retreat';
    tick(w);
  }
  assert.ok((w.M.summary(w.q) || {}).stall, 'the rearward refusal is reported as a stall');
  const stalledAt = plans;
  for (let k = 0; k < 4; k++) {
    drifter.root.position.x += k % 2 ? -1.2 : 1.2;
    w.q.state = 'retreat';
    w.q.commandPhase = 'retreat';
    tick(w);
  }
  assert.ok(Math.floor(w.b.time / 7) === 2, 'still inside the same cycle');
  assert.ok(plans > stalledAt, 'a retreating squad searched again on drift');
});
test('a covered retreat and the Squad Leader retreat orders never move a man together (#705)', () => {
  const w = world();
  w.q.establishment = 25; // fixed casualty ratio keeps the native morale owner in retreat
  w.q.home = { x: 0, z: -200 };
  const L = w.r.BattleLeases,
    Q = w.r.BattleSquadStability;
  let boundTicks = 0,
    gapTicks = 0,
    moverChecks = 0;
  for (let i = 0; i < 40 / 0.15; i++) {
    tick(w);
    if (w.q.state !== 'retreat') continue;
    if (L.get(w.q, 'bound')) {
      boundTicks++;
      for (const s of w.q.members) {
        if (s.dead || !Q.controllerBound.role(s, w.b)) continue;
        moverChecks++;
        const g = w.r.BattleMovementResolver.resolve(s, w.b);
        assert.notEqual(g && g.kind, 'retreat', 'a bound man is not also walked by the squad retreat order');
      }
    } else if (Object.keys(w.q._fireteamOrders || {}).length) gapTicks++;
  }
  assert.ok(boundTicks > 0 && moverChecks > 0, 'the covered retreat ran');
  assert.ok(gapTicks > 0, 'between hops the Squad Leader retreat orders carry the squad');
  clean(w);
});
console.log(count + ' tactical covered maneuver checks passed');
