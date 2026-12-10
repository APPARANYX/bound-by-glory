#!/usr/bin/env node
'use strict';
/* Loop Watch order churn measures moved destinations, not men gaining or losing an order.
   Under the tactical controller a man without a personal target stands down on squad contact
   (13c 'unconfirmed-personal-contact'), and one man's covered bound can be the only order left.
   The squad's mean order then jumps every time the set of men holding an order changes, though
   no order moved. The old whole-population mean (and an empty set read as an infinite move)
   counted each of those handoffs as a destination change and raised order churn on a squad
   whose orders never moved. ?orderChurnSameMen=0 restores the old count. */

const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness'),
  { loadModule } = require('./module-loader');
const CONTRACT = require('../../battle/tactical-capability-contract');

function world(search) {
  H.resetIds();
  const r = H.bootstrap({ search: '?stressAct=0&commandPosture=0' + (search || '') });
  new Function(
    'window',
    'globalThis',
    'console',
    fs.readFileSync(path.join(H.REPO, 'battle/modules/32-ai-loop-watch.js'), 'utf8')
  )(r, r, { log() {}, warn() {} });
  const b = H.makeBattle(r, { seed: 505 });
  const sq = H.addSquad(r, b, {
    id: 'us-churn',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 100 },
    facing: 0
  });
  b.factions.ge.squads = [];
  sq.commandPhase = 'assault';
  r.BattleAILoopWatch.clear(b);
  return { r, b, sq };
}

/* The squad shuffles 1 m per sample (travel without progress); `orderAt(i, man, k)` sets each
   man's order (or null) for sample i. */
function run(search, orderAt, kind) {
  const w = world(search),
    men = w.sq.members;
  men.forEach((s, k) => {
    s._fireteamDestination = null;
    s.orderDestination = null;
    s.destination = null;
    s._slotX = s.root.position.x;
  });
  for (let i = 0; i < 16; i++) {
    w.b.time = 1 + i;
    men.forEach((s, k) => {
      s.root.position.x = s._slotX + (i % 2 ? 1 : 0);
      s._fireteamDestination = orderAt(i, s, k);
    });
    w.r.BattleAILoopWatch.sample(w.b);
  }
  return w.r.BattleAILoopWatch.alerts(w.b).filter(a => a.kind === (kind || 'order-churn'));
}

/* Fixed slot orders 40 m ahead; men 1.. drop their order on odd samples (contact stand-down and
   resume) while man 0 keeps a far covered-bound point. No man's order ever moves. */
const handoffs = (i, s, k) => (k === 0 ? { x: 30, z: -20 } : i % 2 ? null : { x: k * 2, z: 40 });
/* The whole squad also passes through samples with no order at all. */
const emptyGaps = (i, s, k) => (i % 3 === 0 ? null : { x: k * 2, z: 40 });
/* Real churn: every man's order flips between two points 10 m apart. */
const flipping = (i, s, k) => ({ x: k * 2 + (i % 2 ? 10 : 0), z: 40 });

assert.ok(run('&orderChurnSameMen=0', handoffs).length >= 1, 'old count: order handoffs read as churn');
assert.ok(
  run('&orderChurnSameMen=0', emptyGaps).length >= 1,
  'old count: an empty order set reads as a move'
);
assert.equal(run('', handoffs).length, 0, 'men gaining and losing an order is not order churn');
assert.equal(run('', emptyGaps).length, 0, 'samples with no order are not destination changes');

/* The handoffs are a real authority flap when the squad goes nowhere: their own kind, not hidden. */
const flap = run('', handoffs, 'order-handoff-churn');
assert.ok(flap.length >= 1, 'repeated order handoffs without progress raise order-handoff-churn');
assert.ok(flap[0].orderPopulationChanges >= 4);
assert.ok(run('', emptyGaps, 'order-handoff-churn').length >= 1);
assert.equal(
  run('&orderChurnSameMen=0', handoffs, 'order-handoff-churn').length,
  0,
  'the old count has no handoff kind'
);
/* Real moved orders raise order churn only, never both kinds for the same window. */
assert.equal(run('', flipping, 'order-handoff-churn').length, 0);

const real = run('', flipping);
assert.ok(real.length >= 1, 'orders that really move are still order churn');
assert.ok(real[0].destinationChanges >= 4);
assert.equal(real[0].orderPopulationChanges, 0);
assert.ok(run('&orderChurnSameMen=0', flipping).length >= 1, 'old count sees the real churn too');

/* Mixed: real flips plus handoffs; the alert reports both counts, so the handoffs stay visible. */
const mixed = run('', (i, s, k) => (k > 5 && i % 4 === 1 ? null : flipping(i, s, k)));
assert.ok(mixed.length >= 1);
assert.ok(mixed[0].orderPopulationChanges >= 1, 'population changes are reported, not hidden');

/* R4 contact-flap fixture on the real 13c -> 16 -> resolver path. A transient squad-contact
   stand-down must keep the adopted order population intact: no moved-order churn and no
   handoff churn. The rollback flag must still show the old authority flap. */
function flapWorld(search) {
  H.resetIds();
  const r = H.bootstrap({
      search:
        '?stressAct=0&commandPosture=0&commandRelay=0&scoutsForward=0&tacticalController=new' + (search || '')
    }),
    systems = {};
  r.BattleTacticalCapabilityContract = CONTRACT;
  r.BattleModules.registerSystem = (id, s) => (systems[id] = s);
  for (const f of [
    'battle/movement-resolver.js',
    'battle/modules/13a-tactical-controller.js',
    'battle/modules/13b-tactical-owner-adapters.js',
    'battle/modules/13c-tactical-march-provider.js',
    'battle/modules/13d-tactical-contact-skills.js'
  ])
    loadModule(r, f, { location: r.location });
  r.BattleCommanderAI = { policyFor: () => ({ routeArrivalRadius: 8 }) };
  new Function(
    'window',
    'globalThis',
    'console',
    fs.readFileSync(path.join(H.REPO, 'battle/modules/32-ai-loop-watch.js'), 'utf8')
  )(r, r, { log() {}, warn() {} });
  const b = H.makeBattle(r, { seed: 505 });
  b.time = 10;
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 30 },
    facing: 0
  });
  b.factions.ge.squads = [];
  q.state = 'advance';
  q.commandPhase = 'approach';
  q.orderAnchor = { x: 0, z: 30 };
  q.rally = { x: 0, z: 30 };
  q.objective = { x: 0, z: 30 };
  q._macroMission = {
    owner: 'force-command',
    intent: 'capture',
    status: 'executing',
    version: 1,
    point: { x: 0, z: 30 }
  };
  q.route = [{ x: 0, z: 30 }];
  r.BattleAILoopWatch.clear(b);
  systems['tactical-march-provider'].onBattleStart(b);
  return { r, b, q, TC: r.BattleTacticalController, R: r.BattleMovementResolver };
}
function flapTick(w) {
  w.TC.dispatch(w.b, w.q, 'executeMission');
  w.TC.dispatch(w.b, w.q, 'squadCommand');
}
function runFlap(search) {
  const w = flapWorld(search),
    men = w.q.members.filter(s => !s.dead && !s.isPlayer);
  flapTick(w);
  w.b.time =
    Math.max(
      ...men.map(s => w.r.BattleCommandReception.peek(s, w.b, 'movement', 'soldier:' + s.id).adoptedAt)
    ) + 0.01;
  /* Adoption is applied by the Squad Leader's squadCommand extension (carryControllerMoves). */
  w.r.SquadAI.updateSquad(w.q, w.b);
  men.forEach(s => {
    s._slotX = s.root.position.x;
  });
  for (let i = 0; i < 24; i++) {
    w.b.time += 1;
    /* Carry/adopt through the Squad Leader extension first, then present this frame's contact
       state to the provider: the extension's own Engagement report would clear a synthetic flap.
       Two frames per phase let a re-published order actually reach adoption before the next flap. */
    w.r.SquadAI.updateSquad(w.q, w.b);
    const contact = Math.floor(i / 2) % 2 === 1;
    w.q.inContact = contact;
    men.forEach(s => {
      s.root.position.x = s._slotX + (contact ? 1 : 0);
    });
    w.TC.dispatch(w.b, w.q, 'executeMission');
    w.TC.dispatch(w.b, w.q, 'squadCommand');
    men.forEach(s => w.R.resolve(s, w.b));
    w.r.BattleAILoopWatch.sample(w.b);
  }
  return w.r.BattleAILoopWatch.alerts(w.b).filter(
    a => a.kind === 'order-churn' || a.kind === 'order-handoff-churn'
  );
}
assert.equal(runFlap('').length, 0, 'transient contact creates no order-churn or handoff alert');
assert.ok(
  runFlap('&stableStandDown=0').some(a => a.kind === 'order-handoff-churn'),
  'the rollback flag restores the old stand-down/resume authority flap'
);

/* Parked authority is not a live order, but it is still authority. A man moving between a live
   order and a token-bearing transient stand-down hold that retains his adopted key must not read
   as gaining/losing an order. A token-less release hold is not authority: it means the order ended. */
function runParkedAuthority(search, mode) {
  const w = world(search),
    men = w.sq.members;
  men.forEach((s, k) => {
    s._slotX = s.root.position.x;
  });
  for (let i = 0; i < 16; i++) {
    w.b.time = 1 + i;
    men.forEach((s, k) => {
      s.root.position.x = s._slotX + (i % 2 ? 1 : 0);
      if (mode === 'release') {
        /* Order -> released hold: the key and authority are gone. */
        s._fireteamDestination = i % 2 ? null : { x: k * 2, z: 40 };
        s._fireteamPublishKey = i % 2 ? null : 'k' + k;
        s._movementResolver = i % 2 ? { stable: { reason: 'order-released' } } : null;
      } else {
        /* Transient stand-down -> resume: the adopted key is retained throughout. */
        s._fireteamDestination = mode === 'no-point' && i % 2 === 0 ? null : { x: k * 2, z: 40 };
        s._fireteamPublishKey = mode === 'pending-token' && i % 2 === 0 ? 'old-key' : 'k' + k;
        s._movementResolver = i % 2 === 0 ? { stable: { reason: 'stand-down', token: 'k' + k } } : null;
      }
    });
    w.r.BattleAILoopWatch.sample(w.b);
  }
  return w.r.BattleAILoopWatch.alerts(w.b).filter(
    a => a.kind === 'order-churn' || a.kind === 'order-handoff-churn'
  );
}
assert.ok(
  runParkedAuthority('', 'release').some(a => a.kind === 'order-handoff-churn'),
  'a released hold is a lost order'
);
assert.equal(runParkedAuthority('', 'stand-down').length, 0, 'a stand-down/resume is not a handoff');
assert.equal(
  runParkedAuthority('', 'pending-token').length,
  0,
  'a pending stand-down token still parks the live order authority'
);
assert.ok(
  runParkedAuthority('', 'no-point').some(a => a.kind === 'order-handoff-churn'),
  'a token without a live order point is not parked authority'
);

/* A destination change across a transient parked gap is still destination churn: the man came
   back to a different live order point. */
function runParkedDestination(search) {
  const w = world(search),
    men = w.sq.members;
  men.forEach((s, k) => {
    s._slotX = s.root.position.x;
  });
  for (let i = 0; i < 16; i++) {
    w.b.time = 1 + i;
    men.forEach((s, k) => {
      s.root.position.x = s._slotX + (i % 2 ? 1 : 0);
      if (i % 4 === 0) {
        s._fireteamDestination = { x: k * 2, z: 40 };
        s._fireteamPublishKey = 'k' + k;
        s._movementResolver = null;
      } else if (i % 4 === 2) {
        s._fireteamDestination = { x: k * 2 + 10, z: 50 };
        s._fireteamPublishKey = 'k' + k;
        s._movementResolver = null;
      } else {
        /* The adopted order and key remain while transient stand-down parks the man. */
        s._fireteamPublishKey = 'k' + k;
        s._movementResolver = { stable: { reason: 'stand-down', token: 'k' + k } };
      }
    });
    w.r.BattleAILoopWatch.sample(w.b);
  }
  return w.r.BattleAILoopWatch.alerts(w.b).filter(
    a => a.kind === 'order-churn' || a.kind === 'order-handoff-churn'
  );
}
assert.ok(
  runParkedDestination('').some(a => a.kind === 'order-churn'),
  'a different destination across a parked gap is still order churn'
);

console.log(
  'PASS order churn counts moved orders on the same men; repeated order handoffs raise their own kind; contact flaps keep identity'
);
