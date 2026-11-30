#!/usr/bin/env node
'use strict';
/* Controlled march and the structure security chain (13c/15j/15l, `?controllerStructure=0` the control), on
   the real chain (15n) and shipping Navigation: the march waits at a building leg until the chain accepts
   the crossing, the chain sees the leg the provider is on (Squad Leader execution publishes it into
   routeIndex), a wait says why and ends at the stall-replan budget, and the gates agree. */
const assert = require('node:assert/strict');
const H = require('./harness');
const CONTRACT = require('../../battle/tactical-capability-contract');
const { loadModule, quietConsole } = require('./module-loader');
const { loadSquadCommandStack } = require('./squad-command-stack');
/* Entry gate on, structure orders off: the case where the wait must still be able to end. The chain is on
   by default under the controller, so these fixtures opt out of the default and name each link they use. */
const CHAIN =
  '&controllerStructureChain=0&localPlan=1&localTasks=1&localStructures=1&localEntry=1&localEntryGate=1';
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function world(extra, chain, controller) {
  H.resetIds();
  const r = H.bootstrap({
      modules: false,
      search:
        '?coa=0&fireControl=0&slStress=0&scoutsForward=0&stressAct=0&commandMovement=0&commandRelay=0&tacticalController=' +
        (controller || 'new') +
        (chain || CHAIN) +
        (extra || '')
    }),
    systems = {};
  r.BattleTacticalCapabilityContract = CONTRACT;
  r.BattleModules = {
    registerSystem: (id, s) => (systems[id] = s),
    unitsFor: b => b._roster.us.concat(b._roster.ge)
  };
  r.BattleTelemetry = { record() {} };
  r.BattleCommanderDoctrine = {
    policyFor: () => ({ cohesionRadius: 34, captainlessCohesion: 26, routeArrivalRadius: 8 })
  };
  r.BattleCommanderAI = {
    strategicStallReplan: 120,
    policyFor: () => ({ routeArrivalRadius: 8 }),
    acceptMission(b, q) {
      q._macroMission.status = 'executing';
    }
  };
  const load = f => loadModule(r, f, { console: quietConsole, location: r.location });
  load('battle/movement-resolver.js');
  load('battle/objective-system.js');
  loadSquadCommandStack((root, f) => load(f), r);
  load('battle/modules/13a-tactical-controller.js');
  load('battle/modules/13b-tactical-owner-adapters.js');
  load('battle/modules/13c-tactical-march-provider.js');
  load('battle/modules/13d-tactical-contact-skills.js');
  load('battle/modules/46-ammunition-stoppages.js');
  load('battle/modules/08-soldier-events.js');
  load('battle/modules/17-soldier-mind.js');
  loadModule(r, 'battle/battle-navigation.js', { console: quietConsole, location: r.location });
  const b = H.makeBattle(r),
    q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 400 } });
  const house = {
    id: 'farmhouse',
    x: 0,
    z: 200,
    w: 16,
    d: 14,
    rot: 0.4,
    openings: [{ id: 'farm-door', type: 'door', side: 'south', offset: 0, width: 2 }]
  };
  const scenario = { buildings: [house], roads: [] };
  b.scene = { metadata: { battleScenario: scenario } };
  r.BattleNavigation.installScenario(scenario);
  q.members.forEach(s => r.BattleAmmunition.initialize(s, b));
  const route = [
    { x: 0, z: 0 },
    { x: 0, z: 200 },
    { x: 0, z: 300 }
  ];
  q._macroMission = {
    version: 1,
    status: 'issued',
    intent: 'capture',
    action: 'assault',
    point: { x: 0, z: 400 },
    route: route.map(p => Object.assign({}, p)),
    objectiveId: 'a'
  };
  b._objectiveById = { a: { id: 'a', def: { radius: 30 }, handler: {}, state: { owner: 'us' } } };
  b._movementRoot = r;
  b.time = 1;
  if (systems['tactical-march-provider']) systems['tactical-march-provider'].onBattleStart(b);
  const S = r.BattleSquadStability;
  S.executeMission(b, q, null);
  return { r, b, q, S, P: S.localPlan, TC: r.BattleTacticalController, MP: r.BattleTacticalMarchProvider };
}
function approach(w) {
  const p = w.r.BattleNavigation.doorPortals[0],
    leader = w.r.SquadAI.leaderOf(w.q);
  w.q.members.forEach(s => {
    s.root.position.x = 0;
    s.root.position.z = 196;
  });
  leader.root.position.x = p.outside.x;
  leader.root.position.z = p.outside.z;
  return { p, leader };
}
function row(w) {
  return w.MP.summary(w.b).find(x => x.squad === 'us:us-0');
}
function step(w) {
  w.b.time += 0.45;
  w.P.update(w.b, w.q);
  w.S.executeMission(w.b, w.q, null);
}
function stepFor(w, seconds) {
  for (let t = 0; t < seconds; t += 0.45) step(w);
}

test('the whole building-clearance chain is on by default under the controller', () => {
  const P = world('', '&none=1').P;
  for (const k of ['on', 'tasksOn', 'structuresOn', 'entryOn', 'entryGateOn', 'surveyOn', 'watchOn'])
    assert.equal(P[k], true, k);
  assert.equal(P.structureOrdersOn, true);
});
test('?controllerStructureChain=0 restores opt-in; ?localX=0 turns one link off', () => {
  assert.equal(world('&controllerStructureChain=0', '&none=1').P.on, false);
  const P = world('&localWatch=0', '&none=1').P;
  assert.equal(P.surveyOn, true);
  assert.equal(P.watchOn, false);
  assert.equal(P.structureOrdersOn, false, 'links after it depend on it');
});
test('legacy play keeps the chain opt-in, as on main', () => {
  assert.equal(world('', '&none=1', 'legacy').P.on, false);
});

test('the chain sees the provider’s leg: Squad Leader execution publishes it into routeIndex', () => {
  const w = world();
  assert.equal(w.TC.controls(w.b, w.q), true);
  approach(w);
  step(w);
  step(w);
  assert.equal(row(w).leg, 1);
  assert.equal(w.q.routeIndex, 1, 'routeIndex follows the leg the provider is on');
  assert.equal(w.P.entryRequired(w.b, w.q, w.q.route[1]), true);
});

test('the march waits at the doorway leg, says why, and goes on once the chain accepts the crossing', () => {
  const w = world(),
    g = approach(w);
  stepFor(w, 3);
  assert.equal(row(w).leg, 1, 'exterior proximity does not advance a building-bound leg');
  assert.equal(row(w).entryWait, 'entry-pending');
  g.leader.root.position.x = g.p.inside.x;
  g.leader.root.position.z = g.p.inside.z;
  w.b.time += 0.45;
  w.P.update(w.b, w.q);
  assert.equal(w.P.entrySatisfied(w.b, w.q, w.q.route[1]), true, 'the real chain accepted the entry');
  w.S.executeMission(w.b, w.q, null);
  assert.equal(row(w).leg, 2, 'accepted: on to the next leg');
  assert.equal(row(w).entryWait, null);
  assert.equal(w.q.routeIndex, 2);
});

test('a wait is bounded by the General’s stall-replan budget and then reports a timeout', () => {
  const w = world();
  approach(w);
  stepFor(w, 100);
  assert.equal(row(w).leg, 1);
  assert.equal(row(w).entryWait, 'entry-pending');
  stepFor(w, 30);
  assert.equal(row(w).leg, 2, 'past the budget the march moves on');
  assert.equal(row(w).entryTimedOut, 1, 'and the summary says which leg it left without acceptance');
});

for (const off of [false, true])
  test(
    'leaving an accepted building leg notes the handback while routeIndex is still that leg' +
      (off ? ' (?controllerHandbackNote=0: only after the write, where it can never match)' : ''),
    () => {
      const w = world(off ? '&controllerHandbackNote=0' : ''),
        g = approach(w),
        notes = [];
      /* The chain's own acceptance is keyed on routeIndex; record which leg each note sees. */
      w.P.noteStructureHandback = (sim, sq, target) => notes.push({ leg: +sq.routeIndex, target });
      stepFor(w, 1);
      g.leader.root.position.x = g.p.inside.x;
      g.leader.root.position.z = g.p.inside.z;
      for (let i = 0; i < 6 && row(w).leg === 1; i++) step(w);
      assert.equal(row(w).leg, 2, 'the chain accepted the entry and the march went on');
      assert.equal(w.q.routeIndex, 2);
      const onLeg = notes.filter(x => x.leg === 1 && x.target === w.q.route[1]);
      assert.equal(onLeg.length, off ? 0 : 1);
    }
  );

test('?controllerStructure=0 is the old march: no wait, no routeIndex publication', () => {
  const w = world('&controllerStructure=0');
  approach(w);
  stepFor(w, 3);
  assert.equal(row(w).leg, 2);
  assert.equal(row(w).entryWait, null);
});

test('with the entry gate on and structure orders off the chain still updates, so the wait can end', () => {
  const w = world();
  assert.equal(w.P.structureOrdersOn, false);
  assert.equal(w.P.entryGateOn, true);
  approach(w);
  stepFor(w, 1);
  assert.ok(w.q._localTask, 'the chain ran for the controlled squad');
});

test('after a firefight on the building leg the lease is re-granted through the same path, not left to time out', () => {
  const w = world(
    '',
    CHAIN + '&localSurvey=1&localWatch=1&localContactResume=1&localContinuity=1&localStructureOrders=1'
  );
  approach(w);
  stepFor(w, 1);
  const L = w.r.BattleLeases;
  assert.ok(L.get(w.q, 'route-transition'), 'the leg has its lease');
  w.q.inContact = true;
  step(w);
  assert.equal(L.get(w.q, 'route-transition'), null, 'contact ends it, as for a legacy squad');
  assert.ok(w.q._missionExecution.contactRouteResume, 'and records the resume');
  step(w);
  assert.equal(L.get(w.q, 'route-transition'), null, 'no lease while the firefight lasts');
  w.q.inContact = false;
  step(w);
  const lease = L.get(w.q, 'route-transition');
  assert.ok(lease && /after contact/.test(lease.reason || lease.why || JSON.stringify(lease)), 'resumed');
  assert.equal(lease.data.leg, 1);
  assert.equal(w.q._missionExecution.contactRouteResume, null);
});

for (const off of [false, true])
  test('structure orders use ' + (off ? 'the rollback publisher' : 'controller actions'), () => {
    const w = world(
        off ? '&controllerStructureClearing=0' : '',
        CHAIN + '&localSurvey=1&localWatch=1&localContactResume=1&localContinuity=1&localStructureOrders=1'
      ),
      g = approach(w);
    stepFor(w, 1);
    g.leader.root.position.x = g.p.inside.x;
    g.leader.root.position.z = g.p.inside.z;
    for (let i = 0; i < 4; i++) {
      step(w);
      w.r.SquadAI.updateSquad(w.q, w.b);
    }
    const orders = w.P.currentStructureOrders(w.b, w.q);
    assert.ok(orders && orders.orders.length > 0, 'the chain issued structure orders');
    assert.equal(w.r.BattleSquadStability.retainedSkill(w.q, w.b), 'structure');
    assert.equal(row(w).idle, off ? 'yield:structure' : 'skill:structure');
    assert.equal(row(w).squadSkill.actions, off ? 0 : orders.orders.length);
    assert.deepEqual(row(w).stages, {}, 'the provider holds no movement action for any man');
    orders.orders.forEach(o => {
      const man = w.q.members.find(s => String(s.id) === o.soldierId);
      if (off) assert.equal(man._fireteamPublishKey, o.key);
      else {
        assert.match(man._fireteamPublishKey, /^controller:/);
        assert.equal(w.S.controllerMovement.nativeCurrent(man, 'structure', o.key), true);
      }
      assert.ok(
        w.P.structureSoldierOrder(man, w.b),
        'the native observation effector recognizes the adopted action'
      );
    });
  });

for (const off of [false, true])
  test(
    'a structure order re-keyed at the same point ' +
      (off ? 'is asked for again (?controllerSkillRenew=0)' : 'keeps its adopted action'),
    () => {
      const w = world(
          off ? '&controllerSkillRenew=0' : '',
          CHAIN + '&localSurvey=1&localWatch=1&localContactResume=1&localContinuity=1&localStructureOrders=1'
        ),
        g = approach(w);
      stepFor(w, 1);
      g.leader.root.position.x = g.p.inside.x;
      g.leader.root.position.z = g.p.inside.z;
      for (let i = 0; i < 4; i++) {
        step(w);
        w.r.SquadAI.updateSquad(w.q, w.b);
      }
      const first = w.P.currentStructureOrders(w.b, w.q).orders,
        men = first.map(o => w.q.members.find(s => String(s.id) === o.soldierId)),
        before = men.map(s => s._fireteamPublishKey);
      before.forEach(k => assert.match(k, /^controller:/));
      /* The same map installed again: a new Navigation version re-keys every order (as a stage or sector
         change does), and the men whose post did not move are the ones that must keep their action. */
      w.r.BattleNavigation.installScenario(w.b.scene.metadata.battleScenario);
      step(w);
      w.r.SquadAI.updateSquad(w.q, w.b);
      const next = w.P.currentStructureOrders(w.b, w.q).orders;
      let kept = 0;
      men.forEach((s, i) => {
        const was = first[i],
          o = next.find(x => x.soldierId === String(s.id));
        if (!o || Math.hypot(o.point.x - was.point.x, o.point.z - was.point.z) > 1e-6) return;
        assert.notEqual(o.key, was.key, 're-keyed at the same point');
        kept++;
        if (off) assert.notEqual(s._fireteamPublishKey, before[i], 'a second action and a second adoption');
        else {
          assert.equal(s._fireteamPublishKey, before[i], 'the same adopted controller action');
          assert.equal(
            w.S.controllerMovement.nativeCurrent(s, 'structure', o.key),
            true,
            'under the new key'
          );
        }
      });
      assert.ok(kept >= 2, 'men whose post stayed put: ' + kept);
    }
  );

test('a wait that was left starts afresh when the squad is back on the leg', () => {
  const w = world();
  approach(w);
  stepFor(w, 100);
  assert.equal(row(w).entryWait, 'entry-pending');
  w.q.members.forEach(s => (s.root.position.z = 120)); // away from the leg
  stepFor(w, 1);
  assert.equal(row(w).entryWait, null);
  approach(w);
  stepFor(w, 30); // 130 s since the first wait began, but only 30 s of this one
  assert.equal(row(w).leg, 1);
  assert.equal(row(w).entryWait, 'entry-pending');
});

console.log(n + ' controller structure checks passed');
