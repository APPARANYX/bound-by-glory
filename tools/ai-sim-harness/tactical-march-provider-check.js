#!/usr/bin/env node
'use strict';
/* March provider (13c): the first provider on the tactical controller. It takes the squad, walks
   the brief's route legs in Meso's formation layout and holds on the last leg, asking only through
   the owner adapters. Phase E E3c removed the legacy switch, so it registers with no flags. */
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness'),
  { loadModule } = require('./module-loader');
const CONTRACT = require('../../battle/tactical-capability-contract');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  log('PASS ' + name);
}
const LEGS = [
  { x: 0, z: 40 },
  { x: 0, z: 80 }
];
function world(search, seed) {
  H.resetIds();
  const r = H.bootstrap({
      search: search || '?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new'
    }),
    systems = {};
  r.BattleTacticalCapabilityContract = CONTRACT;
  r.BattleModules.registerSystem = (id, s) => (systems[id] = s);
  loadModule(r, 'battle/movement-resolver.js');
  loadModule(r, 'battle/modules/13a-tactical-controller.js');
  loadModule(r, 'battle/modules/13b-tactical-owner-adapters.js');
  loadModule(r, 'battle/modules/13c-tactical-march-provider.js', { location: r.location });
  loadModule(r, 'battle/modules/13d-tactical-contact-skills.js');
  r.BattleCommanderAI = { policyFor: () => ({ routeArrivalRadius: 8 }) };
  const b = H.makeBattle(r, { seed: seed == null ? 57 : seed });
  b.time = 10;
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 80 },
    facing: 0
  });
  q.state = 'advance';
  q.commandPhase = 'approach';
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  q.objective = { x: 0, z: 80 };
  q._macroMission = {
    owner: 'force-command',
    intent: 'capture',
    status: 'executing',
    version: 1,
    point: { x: 0, z: 80 }
  };
  q.route = LEGS.map(p => Object.assign({}, p));
  return { r, b, q, systems, TC: r.BattleTacticalController, MP: r.BattleTacticalMarchProvider };
}
function tick(w) {
  w.TC.dispatch(w.b, w.q, 'executeMission');
  w.r.SquadAI.updateSquad(w.q, w.b);
}
function missionTick(w) {
  w.TC.dispatch(w.b, w.q, 'executeMission');
  w.TC.dispatch(w.b, w.q, 'squadCommand');
}
function record(w, s) {
  return w.r.BattleCommandReception.peek(s, w.b, 'movement', 'soldier:' + String(s.id));
}
function alive(w) {
  return w.q.members.filter(s => !s.dead && !s.isPlayer);
}
function place(s, p) {
  s.root.position.x = p.x;
  s.root.position.z = p.z;
}
function row(w) {
  return w.MP.summary(w.b).find(x => x.squad === 'us:us-0');
}
function finalLegHold(search) {
  const w = world(search);
  w.q.route = [{ x: 0, z: 30 }];
  w.q.orderAnchor = { x: 0, z: 30 };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const man = alive(w)[3],
    r = record(w, man);
  w.b.time = Math.max(...alive(w).map(s => record(w, s).adoptedAt)) + 0.01;
  tick(w);
  w.r.BattleMovementResolver.resolve(man, w.b);
  place(man, r.point);
  tick(w);
  const hold = w.TC.summary(w.b).live.find(
    a => a.actorId === String(man.id) && a.capability === 'movement.hold'
  );
  return { w, man, hold };
}

if (process.env.PRINT_SNAPSHOTS === '1') {
  for (const seed of [11, 23, 57])
    console.log(
      'flap/' + seed,
      crypto
        .createHash('sha256')
        .update(JSON.stringify(snapshot(seed), null, 2))
        .digest('hex')
    );
  process.exit(0);
}

test('a page with no flags registers the provider (Phase E E3c removed the legacy switch)', () => {
  const w = world('?stressAct=0&commandRelay=0');
  assert.equal(w.MP.on, true);
  assert.ok(w.systems['tactical-march-provider'], 'the provider system is registered');
  assert.notEqual(w.TC.requestMode(w.b, w.q, 'new', 'march').reason, 'unknown-provider');
});

test('with the flag it takes every squad at battle start through the guarded switch', () => {
  const w = world();
  assert.equal(w.MP.on, true);
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  assert.equal(w.TC.controls(w.b, w.q), true);
});

test('each man is asked to his Meso formation slot around the squad anchor, through Meso publication', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  const anchor = { x: w.q.orderAnchor.x, z: w.q.orderAnchor.z };
  /* The slots are laid out in the formation the published mission state gives (phase, objective), so
     read them after the mission tick and before the squad tick that asks the men. */
  w.TC.dispatch(w.b, w.q, 'executeMission');
  const slots = w.r.BattleSquadStability.formationSlots(w.q, anchor, { x: 0, z: 1 });
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(slots.length, alive(w).length, 'every living man has a slot');
  slots.forEach(({ man, point }) => {
    const r = record(w, man);
    assert.ok(
      r && /^controller:squadCommand-/.test(r.data.publishKey),
      'a controller order, not a fireteam slot'
    );
    assert.ok(Math.hypot(r.point.x - point.x, r.point.z - point.z) < 1e-6, 'at his formation slot');
  });
  const summary = row(w);
  assert.equal(summary.controlled, true);
  assert.equal(summary.leg, 0);
  assert.equal(summary.stages['move:published'], alive(w).length, 'every man’s stage is the owner’s');
  w.b.time += 0.2;
  tick(w); // the Squad Leader's first stride (taken at once, as on any march) moves the anchor
  assert.ok(w.q.orderAnchor.z > anchor.z, 'the anchor strides toward the leg, not the leg itself');
  alive(w).forEach(s => place(s, { x: 0, z: -50 })); // not yet there: the anchor waits for the squad
  w.b.time += 0.2;
  tick(w); // asked once more at the strided anchor
  const before = alive(w).map(s => record(w, s).envelopeId);
  w.b.time += 0.2;
  tick(w);
  assert.deepEqual(
    alive(w).map(s => record(w, s).envelopeId),
    before,
    'asked once per stride: no reissue while the men process the order'
  );
});

test('an anchor stride updates the live order in place until its replacement is received', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const man = alive(w)[0];
  w.b.time += 0.2;
  tick(w);
  w.b.time += 0.2;
  tick(w);
  w.b.time += 1;
  tick(w);
  let r = record(w, man);
  w.b.time = Math.max(w.b.time, r.adoptedAt + 0.01);
  tick(w);
  const before = w.TC.summary(w.b).live.find(
    a => a.actorId === String(man.id) && a.capability === 'movement.move'
  );
  assert.ok(before, 'the man has a live move action');
  const key = man._fireteamPublishKey,
    point = { x: man._fireteamDestination.x, z: man._fireteamDestination.z },
    envelope = record(w, man).envelopeId;
  w.r.BattleSquadStability.publishAnchor(w.q, { x: 0, z: 30 });
  w.b.time += 0.2;
  tick(w);
  const mid = w.TC.summary(w.b).live.find(
    a => a.actorId === String(man.id) && a.capability === 'movement.move'
  );
  const pending = record(w, man);
  assert.equal(mid.actionId, before.actionId, 'the anchor stride keeps the same action');
  assert.equal(w.TC.summary(w.b).actions, alive(w).length, 'no replacement action is created');
  assert.equal(man._fireteamPublishKey, key, 'the order key is unchanged');
  assert.deepEqual(man._fireteamDestination, point, 'the old adopted point stays until receipt');
  assert.notEqual(pending.envelopeId, envelope, 'a replacement envelope is published');
  assert.ok(pending.adoptedAt > w.b.time, 'the replacement is still pending');
  w.b.time = pending.adoptedAt + 0.01;
  tick(w);
  const after = w.TC.summary(w.b).live.find(
    a => a.actorId === String(man.id) && a.capability === 'movement.move'
  );
  assert.notDeepEqual(man._fireteamDestination, point, 'the new point is adopted');
  assert.equal(man._fireteamPublishKey, key, 'the same key survives receipt');
  assert.equal(after.actionId, before.actionId, 'the same action survives receipt');
});

test('anchor update rollback restores finish/re-ask for both off flags', () => {
  for (const flag of ['controllerAnchorUpdate=0', 'stableStandDown=0']) {
    const w = world('?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&' + flag);
    w.systems['tactical-march-provider'].onBattleStart(w.b);
    tick(w);
    const man = alive(w)[0];
    w.b.time += 0.2;
    tick(w);
    w.b.time += 0.2;
    tick(w);
    w.b.time += 1;
    tick(w);
    let r = record(w, man);
    w.b.time = Math.max(w.b.time, r.adoptedAt + 0.01);
    tick(w);
    const before = w.TC.summary(w.b).live.find(
      a => a.actorId === String(man.id) && a.capability === 'movement.move'
    );
    w.r.BattleSquadStability.publishAnchor(w.q, { x: 0, z: 30 });
    w.b.time += 0.2;
    tick(w);
    const after = w.TC.summary(w.b).live.find(
      a => a.actorId === String(man.id) && a.capability === 'movement.move'
    );
    assert.notEqual(after.actionId, before.actionId, flag + ': a new action is asked for');
    assert.equal(w.TC.summary(w.b).actions, alive(w).length, flag + ': no orphan action');
  }
});

test('the squad moves on to the next leg when its centre reaches the leg', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const first = alive(w).map(s => record(w, s).data.publishKey);
  alive(w).forEach(s => place(s, LEGS[0]));
  w.b.time += 0.5;
  tick(w);
  assert.equal(row(w).leg, 1);
  alive(w).forEach((s, i) =>
    assert.notEqual(record(w, s).data.publishKey, first[i], 'a new order for the new leg')
  );
  assert.equal(
    w.TC.summary(w.b).actions,
    alive(w).length,
    'the old leg’s orders were finished, not left beside the new'
  );
  assert.equal(w.TC.summary(w.b).pending, 0);
});

test('on the last leg a man who arrives holds there with a native resolver hold', () => {
  const w = world();
  w.q.route = [{ x: 0, z: 30 }];
  w.q.orderAnchor = { x: 0, z: 30 }; // the squad's anchor has strided to the last leg
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const man = alive(w)[3],
    r = record(w, man);
  w.b.time = Math.max(...alive(w).map(s => record(w, s).adoptedAt)) + 0.01;
  tick(w);
  w.r.BattleMovementResolver.resolve(man, w.b);
  place(man, r.point);
  tick(w);
  const p = man._movementResolver.combat;
  assert.ok(p && p.owner === 'tactical-controller' && p.kind === 'hold', 'he holds at his slot');
  assert.ok(Math.hypot(p.intentPoint.x - r.point.x, p.intentPoint.z - r.point.z) < 1e-6);
  assert.equal(row(w).stages['hold:holding'] || row(w).stages['hold:accepted'] || 0, 1);
});

test('a final-leg hold survives a bare contact flap; a contact skill still takes it', () => {
  const { w, man, hold } = finalLegHold();
  assert.ok(hold, 'the man has a live hold action');
  const proposal = man._movementResolver.combat;
  w.r.BattleTacticalContactSkills.wants = () => false;
  w.q.inContact = true;
  man.target = null;
  w.b.time += 0.15;
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  let live = (w.TC.summary(w.b).live || []).filter(a => a.actorId === String(man.id));
  assert.equal(live.length, 1, 'bare contact between mission ticks does not finish the hold');
  assert.equal(live[0].actionId, hold.actionId, 'the same hold action survives');
  assert.equal(man._movementResolver.combat, proposal, 'the same native hold proposal survives');
  w.b.time += 0.15;
  missionTick(w);
  live = (w.TC.summary(w.b).live || []).filter(a => a.actorId === String(man.id));
  assert.equal(live.length, 1, 'bare contact on a mission tick does not finish the hold');
  assert.equal(live[0].actionId, hold.actionId, 'the hold action survives the mission tick too');
  w.r.BattleTacticalContactSkills.wants = () => true;
  w.b.time += 0.15;
  missionTick(w);
  live = (w.TC.summary(w.b).live || []).filter(a => a.actorId === String(man.id));
  assert.equal(live.length, 0, 'a contact skill takes the locomotion resource');
  assert.equal(man._movementResolver.combat, null, 'the hold proposal is released');
});

test('?stableStandDown=0 restores the old hold finish on a bare contact flap', () => {
  for (const viaMissionTick of [false, true]) {
    const { w, man, hold } = finalLegHold(
      '?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&stableStandDown=0'
    );
    assert.ok(hold, 'the man has a live hold action');
    w.r.BattleTacticalContactSkills.wants = () => false;
    w.q.inContact = true;
    man.target = null;
    w.b.time += 0.15;
    if (viaMissionTick) missionTick(w);
    else w.TC.dispatch(w.b, w.q, 'squadCommand');
    const live = (w.TC.summary(w.b).live || []).filter(a => a.actorId === String(man.id));
    assert.equal(live.length, 0, 'rollback finishes the hold as before');
  }
});

test('an owner-ended hold is cleaned up even during bare contact', () => {
  for (const viaMissionTick of [false, true]) {
    const { w, man, hold } = finalLegHold();
    assert.ok(hold, 'the man has a live hold action');
    w.r.BattleMovementResolver.clearCombat(man);
    w.r.BattleTacticalContactSkills.wants = () => false;
    w.q.inContact = true;
    man.target = null;
    w.b.time += 0.15;
    if (viaMissionTick) missionTick(w);
    else w.TC.dispatch(w.b, w.q, 'squadCommand');
    const live = (w.TC.summary(w.b).live || []).filter(a => a.actorId === String(man.id));
    assert.equal(live.length, 0, 'the stale hold action is finished, not kept');
  }
});

test('a refusal is listed while it lasts and asked again once it clears, with no retry of accepted orders', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  const man = alive(w)[2];
  man._survivalMovementKey = 'survival';
  tick(w);
  assert.equal(row(w).stopped['refused:owner-rejected'], 1);
  const accepted = w.TC.summary(w.b).actions;
  w.b.time += 0.2;
  tick(w);
  assert.equal(w.TC.summary(w.b).actions, accepted, 'still refused: nothing new accepted');
  const rejected = w.TC.summary(w.b).stats.rejected['owner-rejected'] || 0;
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  assert.equal(
    w.TC.summary(w.b).stats.rejected['owner-rejected'] || 0,
    rejected,
    'squad ticks between mission ticks do not re-ask'
  );
  man._survivalMovementKey = null;
  w.b.time += 0.2;
  tick(w);
  assert.equal(w.TC.summary(w.b).actions, accepted + 1, 'asked again once the owner can take it');
  assert.deepEqual(row(w).stopped, {});
  assert.ok(/^controller:/.test(record(w, man).data.publishKey));
});

test('a hold the owner ended is listed with its reason and not asked for again on that leg', () => {
  const w = world();
  w.q.route = [{ x: 0, z: 30 }];
  w.q.orderAnchor = { x: 0, z: 30 }; // the squad's anchor has strided to the last leg
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const man = alive(w)[3],
    r = record(w, man);
  w.b.time = Math.max(...alive(w).map(s => record(w, s).adoptedAt)) + 0.01;
  tick(w);
  w.r.BattleMovementResolver.resolve(man, w.b);
  place(man, r.point);
  tick(w);
  assert.equal(man._movementResolver.combat.owner, 'tactical-controller');
  w.q.commandPhase = 'assault';
  w.r.BattleMovementResolver.resolve(man, w.b);
  tick(w);
  assert.equal(row(w).stopped['owner:replaced'], 1, 'the resolver ended it; the reason is listed');
  const live = w.TC.summary(w.b).live.filter(a => a.actorId === String(man.id));
  assert.equal(live.length, 0, 'not asked for again: reissuing is not recovery');
});

/* The S1 rollback cases (?controllerRetreatSkill=0, ?controllerRegroup=0, ?controllerDefensivePosts=0) and
   ?controllerPhaseBand=0 were deleted with those flags in Phase E E1. */
test('transient contact stands the march down without releasing its adopted identity', () => {
  const w = world();
  w.q.route = [{ x: 0, z: 30 }];
  w.q.orderAnchor = { x: 0, z: 30 };
  w.q.rally = { x: 0, z: 30 };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const men = alive(w);
  w.b.time = Math.max(...men.map(s => record(w, s).adoptedAt)) + 0.01;
  tick(w);
  const man = men[0],
    firstEnvelope = record(w, man).envelopeId,
    firstKey = man._fireteamPublishKey,
    firstPoint = { x: man._fireteamDestination.x, z: man._fireteamDestination.z };
  assert.equal(w.TC.summary(w.b).actions, men.length);
  assert.ok(firstKey, 'the order was adopted before the flap');

  w.q.inContact = true;
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  assert.equal(
    w.TC.summary(w.b).actions,
    men.length,
    'stand-down parks the actions, it does not release them'
  );
  assert.equal(record(w, man).envelopeId, firstEnvelope, 'no new route publication in contact');
  assert.equal(man._fireteamPublishKey, firstKey, 'the adopted key survives');
  assert.deepEqual(man._fireteamDestination, firstPoint, 'the adopted point survives');
  w.r.BattleMovementResolver.resolve(man, w.b);
  assert.equal(man._movementResolver.last.owner, 'squad-stability', 'no squad-orders fallback');
  assert.equal(man._movementResolver.stable.owner, 'squad-stability', 'one explicit stand-down authority');

  for (let i = 0; i < 8; i++) {
    w.b.time += 0.15;
    w.TC.dispatch(w.b, w.q, 'squadCommand');
  }
  assert.equal(w.TC.summary(w.b).actions, men.length, 'no march/contact-order ping-pong');
  assert.equal(record(w, man).envelopeId, firstEnvelope);
  assert.equal(man._fireteamPublishKey, firstKey);
  assert.deepEqual(man._fireteamDestination, firstPoint);

  w.q.inContact = false;
  w.b.time += 0.15;
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  assert.equal(w.TC.summary(w.b).actions, men.length);
  assert.equal(record(w, man).envelopeId, firstEnvelope, 'resume reuses the same publication');
  assert.equal(man._fireteamPublishKey, firstKey);
  assert.equal(man._movementResolver.stable, null, 'the stand-down authority is released');
  w.b.time += 0.3;
  tick(w);
  assert.equal(w.TC.summary(w.b).actions, men.length, 'no replacement action is created on resume');
});

test('a contact skill that wants the man takes him over instead of latching movement', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const men = alive(w),
    man = men[0];
  assert.equal(w.TC.summary(w.b).actions, men.length);
  w.q.inContact = true;
  men.forEach(s => (s.target = null));
  w.r.BattleTacticalContactSkills.wants = () => true;
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  assert.equal(w.TC.summary(w.b).actions, 0, 'the contact role takes the locomotion resource');
  assert.equal(
    !(man._movementResolver && man._movementResolver.stable),
    true,
    'no movement latch blocks the skill'
  );
});

test('rollback keeps the old contact reason order', () => {
  for (const flag of ['0', 'off', 'false']) {
    const w = world(
      '?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&stableStandDown=' + flag
    );
    w.systems['tactical-march-provider'].onBattleStart(w.b);
    tick(w);
    const men = alive(w);
    w.q.inContact = true;
    men.forEach(s => (s.target = null));
    let calls = 0;
    w.r.BattleTacticalContactSkills.wants = () => {
      calls++;
      return true;
    };
    w.TC.dispatch(w.b, w.q, 'squadCommand');
    assert.equal(calls, 0, flag + ': rollback does not consult contact-skill priority');
    assert.equal(w.TC.summary(w.b).actions, 0, flag + ': rollback releases the march action');
  }
});

test('?stableStandDown=0/off/false restores the old finish and re-publish on contact', () => {
  for (const flag of ['0', 'off', 'false']) {
    const w = world(
      '?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&stableStandDown=' + flag
    );
    w.systems['tactical-march-provider'].onBattleStart(w.b);
    tick(w);
    const men = alive(w),
      man = men[0];
    assert.equal(w.TC.summary(w.b).actions, men.length);
    w.q.inContact = true;
    w.TC.dispatch(w.b, w.q, 'squadCommand');
    assert.equal(w.TC.summary(w.b).actions, 0, flag + ': rollback releases every march action');
    assert.equal(man._fireteamPublishKey == null, true, flag + ': rollback clears the adopted key');
    w.r.BattleMovementResolver.resolve(man, w.b);
    assert.equal(
      man._movementResolver.last.owner,
      'squad-orders',
      flag + ': rollback restores the synthesized fallback'
    );
    assert.equal(man._movementResolver.stable == null, true, flag + ': no stable hold survives rollback');
    assert.equal(w.r.BattleSquadStability.controllerMovement.current(man, null), false);
  }
});

test('ending a stood-down pending action clears its stable hold', () => {
  const w = world(),
    man = alive(w)[0],
    Q = w.r.BattleSquadStability,
    order = Q.controllerMovement.publish(w.q, w.b, man, { x: 0, z: 30 }, 'k');
  assert.equal(Q.controllerMovement.standDown(man, 'k', 'test'), true);
  assert.ok(man._movementResolver.stable, 'stand-down parked the pending order');
  Q.controllerMovement.end(man, order);
  assert.equal(man._movementResolver.stable, null, 'the hold ends with its action');
  w.r.BattleMovementResolver.resolve(man, w.b);
  assert.notEqual(man._movementResolver.last.kind, 'hold', 'the man is not held after release');
});

test('a squad holding a defensive phase is marched when it is given a new brief', () => {
  const w = world();
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  w.q.commandPhase = 'defend'; // a garrison: the controller runs no phase transitions of its own
  w.q.state = 'advance';
  w.r.BattleSquadStability.executeMission(w.b, w.q, null); // the squad accepts its new brief
  assert.equal(w.q.commandPhase, 'approach', 'the brief ends the defensive phase through its owner');
  w.q.route = LEGS.map(p => Object.assign({}, p)); // the test brief carries no waypoints of its own
  w.b.time += 0.5;
  tick(w);
  assert.equal(w.TC.summary(w.b).actions, alive(w).length, 'and the men are given march orders');
  assert.notEqual(row(w).idle, 'yield:defense');
});

test('a leg that ends inside a building waits for the structure chain to accept the entry, as Squad Leader execution does', () => {
  const w = world();
  let required = true,
    accepted = false;
  w.r.BattleSquadStability.localPlan = {
    entryRequired: () => required,
    entrySatisfied: () => accepted
  };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  alive(w).forEach(s => place(s, LEGS[0]));
  w.b.time += 0.5;
  tick(w);
  assert.equal(row(w).leg, 0, 'at the doorway leg without the chain accepting: no new leg');
  accepted = true;
  w.b.time += 0.5;
  tick(w);
  assert.equal(row(w).leg, 1, 'the chain accepted the entry: on to the next leg');
  required = false;
  accepted = false;
});

test('a crossing the chain accepted is the leg reached, even with the squad centre outside the walls', () => {
  const w = world();
  w.r.BattleSquadStability.localPlan = { entryRequired: () => true, entrySatisfied: () => true };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  alive(w).forEach(s => place(s, { x: 0, z: 10 })); // 30 m short of the leg
  w.b.time += 0.5;
  tick(w);
  assert.equal(row(w).leg, 1);
});

test('a clearing order keeps the march going in a quiet contact; ?controllerClear=0 stands down as before', () => {
  [
    ['', true],
    ['&controllerClear=0', false]
  ].forEach(([extra, marches]) => {
    const w = world('?stressAct=0&commandRelay=0&tacticalController=new' + extra);
    w.systems['tactical-march-provider'].onBattleStart(w.b);
    tick(w);
    w.q.inContact = true;
    w.q.clearContact = { x: LEGS[0].x, z: LEGS[0].z, seen: w.b.time, since: w.b.time };
    alive(w).forEach(s => (s.target = null));
    const man = alive(w)[0];
    w.TC.dispatch(w.b, w.q, 'squadCommand');
    assert.equal(w.TC.summary(w.b).actions > 0, true, 'the action is parked, not released');
    if (marches)
      assert.ok(
        !(man._movementResolver && man._movementResolver.stable),
        extra ? '' : 'clearing order: the march continues'
      );
    else
      assert.ok(
        man._movementResolver && man._movementResolver.stable,
        'contact without a personal target stands down'
      );
  });
});

test('?controllerStructure=0 marches past a gated leg as before', () => {
  const w = world('?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&controllerStructure=0');
  w.r.BattleSquadStability.localPlan = { entryRequired: () => true, entrySatisfied: () => false };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  alive(w).forEach(s => place(s, LEGS[0]));
  w.b.time += 0.5;
  tick(w);
  assert.equal(row(w).leg, 1);
});

test('with the flag but no contract, the provider says so and legacy keeps the squad', () => {
  const w = world(),
    warnings = [],
    warn = console.warn;
  delete w.r.BattleTacticalCapabilityContract;
  console.warn = m => warnings.push(String(m));
  try {
    w.systems['tactical-march-provider'].onBattleStart(w.b);
  } finally {
    console.warn = warn;
  }
  assert.equal(w.TC.controls(w.b, w.q), false);
  assert.ok(warnings.some(m => /capability contract is not loaded/.test(m)));
});

/* us-defend #793 seed -0011: a defending squad whose centre hovered at the commit edge flipped
   assault/defend for 0.45 s. Inside the objective's own radius a squad already in its inside phase keeps it. */
function edgeOfObjective(search) {
  const w = world(search);
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  w.q._macroMission = Object.assign(w.q._macroMission, {
    intent: 'defend',
    objectiveId: 'a',
    point: { x: 0, z: 80 }
  });
  w.q.routeIndex = LEGS.length - 1;
  alive(w).forEach(s => place(s, { x: 0, z: 80 }));
  w.b.time += 0.5;
  tick(w);
  assert.equal(w.q.commandPhase, 'defend', 'inside the commit radius the squad defends');
  alive(w).forEach(s => place(s, { x: 0, z: 80 - 27 })); // 0.9 of the 30 m default radius
  w.b.time += 0.5;
  tick(w);
  return w.q.commandPhase;
}
test('a defending squad at the commit edge keeps its phase inside the objective radius', () => {
  assert.equal(edgeOfObjective(), 'defend');
});

function snapshot(seed) {
  /* The pristine arm predates receipt-gated release too, so its own flag is off here; R4's
     ?stableStandDown=0 alone is pinned against the R4 head in controller-receipt-release-check.js. */
  const w = world(
    '?stressAct=0&commandRelay=0&scoutsForward=0&tacticalController=new&stableStandDown=0&receiptRelease=0',
    seed
  );
  w.q.route = [{ x: 0, z: 30 }];
  w.q.orderAnchor = { x: 0, z: 30 };
  w.q.rally = { x: 0, z: 30 };
  w.systems['tactical-march-provider'].onBattleStart(w.b);
  tick(w);
  const men = alive(w);
  w.b.time = Math.max(...men.map(s => record(w, s).adoptedAt)) + 0.01;
  tick(w);
  const frames = [];
  for (let i = 0; i < 8; i++) {
    w.b.time += 0.15;
    w.q.inContact = i % 2 === 1;
    w.TC.dispatch(w.b, w.q, 'squadCommand');
    men.forEach(s => w.r.BattleMovementResolver.resolve(s, w.b));
    frames.push({
      i,
      actions: w.TC.summary(w.b).actions,
      men: men.map(s => {
        const st = s._movementResolver;
        return {
          id: s.id,
          x: +s.root.position.x.toFixed(3),
          z: +s.root.position.z.toFixed(3),
          dest: s.destination ? [s.destination.x, s.destination.z] : null,
          key: s._fireteamPublishKey || null,
          fd: s._fireteamDestination ? [s._fireteamDestination.x, s._fireteamDestination.z] : null,
          order: st && st.order ? { sig: st.order.signature, p: [st.order.point.x, st.order.point.z] } : null,
          stable:
            st && st.stable
              ? { owner: st.stable.owner, kind: st.stable.kind, p: [st.stable.point.x, st.stable.point.z] }
              : null,
          last: st && st.last ? { owner: st.last.owner, kind: st.last.kind } : null
        };
      })
    });
  }
  return frames;
}

test('?stableStandDown=0 matches pristine main snapshots', () => {
  const expected = { flap: '0e0e8347942af95823b30cd8f4901f397085f38ea2f0723f719f426e84966d0d' };
  for (const seed of [11, 23, 57]) {
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(snapshot(seed), null, 2))
      .digest('hex');
    assert.equal(hash, expected.flap, seed + ' contact-flap diverged from pristine main');
  }
});

test('static: the provider adds no timer, RNG draw, movement writer or squad/soldier field', () => {
  const src = fs.readFileSync(path.join(H.REPO, 'battle/modules/13c-tactical-march-provider.js'), 'utf8');
  assert.doesNotMatch(src, /setTimeout|setInterval|requestAnimationFrame|Math\.random|\.random\(/);
  assert.doesNotMatch(src, /\.destination\s*=(?!=)|proposeOrder|proposeCombat|publishPersonalMovement/);
  assert.doesNotMatch(src, /\b(sq|s|squad|soldier|man|q|m)\.[A-Za-z_$]+\s*=[^=]/);
});

log(n + ' march provider checks passed');
