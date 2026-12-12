'use strict';
/* S1b-f uses shipping skill logic and the real controller/adoption/resolver stack.
   Fixture premises (leases, prepared posts) are explicit; these are not natural battle results. */
const assert = require('node:assert/strict');
const H = require('./harness');
const { loadModule, quietConsole } = require('./module-loader');
const CONTRACT = require('../../battle/tactical-capability-contract');
let checks = 0;
function test(name, fn) {
  fn();
  checks++;
  console.log('PASS ' + name);
}
/* legacy=true: a squad the provider has not taken, so no controller holds it. */
function world(extra = '', legacy = false) {
  H.resetIds();
  const r = H.bootstrap({
    search: '?stressAct=0&commandRelay=0&commandMovement=1&scoutsForward=0' + extra
  });
  const systems = {};
  r.BattleModules.registerSystem = (id, hooks) => (systems[id] = hooks);
  r.BattleTacticalCapabilityContract = CONTRACT;
  for (const f of [
    'battle/movement-resolver.js',
    'battle/modules/13a-tactical-controller.js',
    'battle/modules/13b-tactical-owner-adapters.js',
    'battle/modules/13c-tactical-march-provider.js',
    'battle/modules/13d-tactical-contact-skills.js'
  ])
    loadModule(r, f, { console: quietConsole, location: r.location });
  r.BattleCommanderAI = { policyFor: () => ({ routeArrivalRadius: 8, cohesionRadius: 34 }) };
  const b = H.makeBattle(r, { seed: +(process.env.HARNESS_SEED || 57) });
  b.time = 10;
  const q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 300 } });
  q._macroMission = { version: 1, status: 'executing', intent: 'capture', point: { x: 0, z: 300 } };
  q.state = 'advance';
  q.commandPhase = 'approach';
  q.home = { x: 0, z: -100 };
  q.orderAnchor = q.rally = { x: 0, z: 0 };
  q.route = [{ x: 0, z: 300 }];
  if (!legacy) systems['tactical-march-provider'].onBattleStart(b);
  return {
    r,
    b,
    q,
    systems,
    Q: r.BattleSquadStability,
    TC: r.BattleTacticalController,
    MP: r.BattleTacticalMarchProvider,
    C: r.BattleCommandReception,
    L: r.BattleLeases
  };
}
function dispatch(w) {
  w.TC.dispatch(w.b, w.q, 'squadCommand');
  const summary = w.TC.summary(w.b);
  assert.equal(summary.stats.faults, 0);
  assert.equal(summary.pending, 0);
}
function live(w) {
  return (w.TC.summary(w.b).live || []).filter(a => a.capability === 'movement.move');
}
function record(w, s) {
  return w.C.peek(s, w.b, 'movement', 'soldier:' + s.id);
}
function defend(w) {
  w.q.commandPhase = 'defend';
  w.q.members.forEach((s, i) => (s._preparedDefensePost = { x: i * 2, z: 24 }));
}
function regroup(w) {
  w.q.commandPhase = 'regroup';
  return w.L.grant(w.q, 'regroup', 'squad-leader', w.b.time, Infinity, 'fixture dispersion', 'cohesion', {
    anchor: { x: 0, z: 0 },
    missionVersion: 1,
    resumePhase: 'assault',
    forward: { x: 0, z: 1 }
  });
}
function recon(w) {
  assert.equal(
    w.Q.startRecon(w.q, w.b, {
      signature: 's1-recon',
      reason: 'unknown-approach',
      from: { x: 0, z: 0 },
      goal: { x: 0, z: 300 },
      point: { x: 0, z: 60 },
      axis: { x: 0, z: 1 },
      goalDistance: 300
    }),
    true
  );
  return w.q._reconTask;
}

test('S1b: each prepared post has one controller action; repeated decisions keep its command envelope', () => {
  const w = world();
  defend(w);
  dispatch(w);
  assert.equal(live(w).length, w.q.members.length);
  const ids = live(w).map(a => a.actionId),
    envelopes = w.q.members.map(s => record(w, s).envelopeId);
  w.q.members.forEach(s => {
    assert.deepEqual(record(w, s).point, s._preparedDefensePost);
    assert.match(record(w, s).data.publishKey, /^controller:/);
  });
  w.b.time += 0.15;
  dispatch(w);
  assert.deepEqual(
    live(w).map(a => a.actionId),
    ids
  );
  assert.deepEqual(
    w.q.members.map(s => record(w, s).envelopeId),
    envelopes
  );
  assert.equal(w.MP.summary(w.b)[0].squadSkill.kind, 'defense');
});

test('S1c: regroup retains its personal rally targets while movement is still pending', () => {
  const w = world();
  w.q.members.forEach((s, i) => {
    s.root.position.x = 50 + i;
    s.root.position.z = 20;
  });
  regroup(w);
  dispatch(w);
  const lease = w.L.get(w.q, 'regroup'),
    targets = JSON.stringify(lease.data.targets);
  assert.equal(live(w).length, w.q.members.length);
  const ids = live(w).map(a => a.actionId);
  w.q.members.forEach(s => {
    s.root.position.x -= 3;
  });
  w.b.time += 0.15;
  dispatch(w);
  assert.equal(JSON.stringify(lease.data.targets), targets);
  assert.deepEqual(
    live(w).map(a => a.actionId),
    ids
  );
  assert.ok(w.q.members.every(s => record(w, s).action === 'regroup'));
});

test('S1d: scouts move and the main body holds at its receipt position without sliding later', () => {
  const w = world(),
    task = recon(w);
  dispatch(w);
  const selected = new Set(task.scoutIds.map(String)),
    body = w.q.members.find(s => !selected.has(String(s.id))),
    id = String(body.id),
    rec = record(w, body);
  assert.equal(rec.action, 'recon-hold');
  assert.equal(rec.reference, 'none');
  assert.ok(rec.adoptedAt > w.b.time);
  for (const scout of w.q.members.filter(s => selected.has(String(s.id))))
    assert.deepEqual(record(w, scout).point, task.destinations[String(scout.id)]);
  body.root.position.z += 6;
  const receipt = { x: body.root.position.x, z: body.root.position.z };
  w.b.time = rec.adoptedAt + 0.001;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.deepEqual(task.holdPoints[id], receipt);
  assert.deepEqual(body._fireteamDestination, receipt);
  const key = body._fireteamPublishKey,
    envelope = record(w, body).envelopeId;
  body.root.position.z += 0.4;
  w.b.time += 0.15;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.deepEqual(task.holdPoints[id], receipt);
  assert.deepEqual(body._fireteamDestination, receipt);
  assert.equal(body._fireteamPublishKey, key);
  assert.equal(record(w, body).envelopeId, envelope);
});

/* ?survivalReception=0: the owned direct-commit survival exception. Under the default (S3 cleanup b2) extraction goes
   through Command Reception; retreat-reception-gap-check.js covers that. */
test('S1f: remnant extraction uses the owned survival exception and releases it at handoff', () => {
  const w = world('&survivalReception=0');
  w.q.members.slice(4).forEach(s => (s.dead = true));
  w.q.state = w.q.commandPhase = 'retreat';
  dispatch(w);
  assert.equal(live(w).length, 4);
  const alive = w.q.members.filter(s => !s.dead);
  alive.forEach(s => {
    assert.match(s._survivalMovementKey, /^controller:/);
    assert.deepEqual(w.r.BattleMovementResolver.resolve(s, w.b).point, w.r.SquadAI.extractionHome(w.q));
  });
  assert.equal(w.TC.requestMode(w.b, w.q, 'legacy').ok, true);
  assert.equal(live(w).length, 0);
  alive.forEach(s => assert.equal(s._survivalMovementKey, null));
});

/* #840 (US defense -0008/-0010/-0018): a fled man's lone squad ran one legacy Squad Leader tick before the
   General's tick handed it over; that tick published his homeward extraction through the legacy writer. The
   controller then adopted it and an emergency interrupt released it for good. */
function fledMan(extra = '') {
  const w = world(extra),
    run = w.r.BattleModules.runHook;
  /* This harness keeps registered systems local; deliver the creation hook to them as the registry would. */
  w.r.BattleModules.runHook = (name, sim, payload) => {
    run(name, sim, payload);
    Object.values(w.systems).forEach(h => typeof h[name] === 'function' && h[name](sim, payload || {}));
  };
  w.q.members.slice(4).forEach(s => (s.dead = true));
  w.q.state = w.q.commandPhase = 'retreat';
  const s = w.q.members[1];
  w.Q.detachFled(w.q, w.b, [s]);
  const lone = s.squad;
  assert.notEqual(lone, w.q);
  return { w, s, lone };
}
/* Squad Leader ticks until his extraction has reached him: under S3 cleanup (b2) he hears it from himself after his
   processing time instead of on the first tick (?survivalReception=0: the first tick). */
function untilHeard(w, s, lone, done) {
  w.r.SquadAI.updateSquad(lone, w.b);
  for (let i = 0; i < 40 && !done(); i++) {
    w.b.time += 0.15;
    w.r.SquadAI.updateSquad(lone, w.b);
  }
}
test("a fled man's lone squad is the controller's from creation; its extraction carries a controller key", () => {
  const { w, s, lone } = fledMan();
  assert.equal(w.TC.controls(w.b, lone), true);
  const home = w.r.SquadAI.extractionHome(lone);
  untilHeard(w, s, lone, () => !!s._fireteamDestination && s._fireteamDestination.x === home.x);
  assert.match(String(s._fireteamPublishKey), /^controller:/);
  assert.deepEqual(s._fireteamDestination, w.r.SquadAI.extractionHome(lone));
});
test('controllerTakeNew=0 restores the wait for the General tick (no order before it since Phase E E1)', () => {
  const { w, s, lone } = fledMan('&controllerTakeNew=0');
  assert.equal(w.TC.controls(w.b, lone), false);
  const before = s._fireteamPublishKey;
  w.r.SquadAI.updateSquad(lone, w.b);
  assert.equal(s._fireteamPublishKey, before, 'no Squad Leader extraction for a squad nobody has taken');
});
test('an interrupted retreat order is asked for again, so the man keeps his homeward destination', () => {
  for (const q of ['&survivalReception=0', '']) {
    const { w, s, lone } = fledMan(q);
    const home = w.r.SquadAI.extractionHome(lone),
      atHome = () => !!s._fireteamDestination && s._fireteamDestination.x === home.x;
    untilHeard(w, s, lone, atHome);
    w.TC.interrupt(w.b, lone, s.id, 'soldier-reaction:cower');
    /* Off: the survival order ends at its owner at once. Default (b2): it is an ordinary adopted order, so the ended
       controller order stays his until he hears its release or replacement (receipt-gated release, R5b). */
    if (q) assert.equal(s._fireteamDestination, null, 'the interrupt ends the controller order at its owner');
    else assert.deepEqual(s._fireteamDestination, home, 'he keeps going home until he hears the release');
    w.b.time += 0.15;
    untilHeard(w, s, lone, atHome);
    assert.deepEqual(s._fireteamDestination, home);
    assert.match(String(s._fireteamPublishKey), /^controller:/);
    assert.deepEqual(s.orderDestination, home);
  }
});
/* With the direct-commit survival path (?survivalReception=0), as the rollback it restores was written against. */
test('controllerRetreatReask=0 restores the old stop after an interrupt', () => {
  const { w, s, lone } = fledMan('&controllerRetreatReask=0&survivalReception=0');
  w.r.SquadAI.updateSquad(lone, w.b);
  w.TC.interrupt(w.b, lone, s.id, 'soldier-reaction:cower');
  for (let i = 0; i < 3; i++) {
    w.b.time += 0.15;
    w.r.SquadAI.updateSquad(lone, w.b);
  }
  assert.equal(s._fireteamDestination, null);
});

test('skill movement rejects an unplanned point or wrong skill instead of granting urgent authority', () => {
  const w = world();
  defend(w);
  dispatch(w);
  const s = w.q.members[0],
    M = w.Q.controllerMovement;
  assert.equal(M.publish(w.q, w.b, s, { x: 999, z: 999 }, 'forged', 'defense'), null);
  assert.equal(M.publish(w.q, w.b, s, s._preparedDefensePost, 'forged', 'retreat'), null);
  w.b.time += 1;
  assert.equal(M.publish(w.q, w.b, s, s._preparedDefensePost, 'stale-plan', 'defense'), null);
});

test('emergency interruption cannot resurrect a cancelled post on the same intent', () => {
  const w = world();
  defend(w);
  dispatch(w);
  const s = w.q.members[0];
  w.TC.interrupt(w.b, w.q, s.id, 'urgent-cover');
  for (let i = 0; i < 3; i++) {
    w.b.time += 0.15;
    dispatch(w);
  }
  assert.equal(
    live(w).some(a => a.actorId === String(s.id)),
    false
  );
  s._preparedDefensePost = { x: 1, z: 25 };
  w.b.time += 0.15;
  dispatch(w);
  assert.equal(
    live(w).some(a => a.actorId === String(s.id)),
    true,
    'a changed owner intent can be selected'
  );
});

test('a refused skill move stays refused until its survival owner releases the man', () => {
  const w = world();
  defend(w);
  const s = w.q.members[2];
  s._survivalMovementKey = 'fixture-survival-owner';
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(
    live(w).some(a => a.actorId === String(s.id)),
    false
  );
  assert.equal(record(w, s), null, 'no retained fireteam publication after refusal');
  assert.equal(s._survivalMovementKey, 'fixture-survival-owner');
  s._survivalMovementKey = null;
  w.b.time += 0.15;
  dispatch(w);
  assert.equal(
    live(w).some(a => a.actorId === String(s.id)),
    true
  );
});

test('death, possession and mission supersession cancel the old tuple; restart leaves no actions', () => {
  const w = world();
  defend(w);
  dispatch(w);
  const ids = live(w).map(a => a.actionId);
  w.q.members[w.q.members.length - 1].dead = true;
  w.q.members[1].isPlayer = true;
  w.q._macroMission = { ...w.q._macroMission, version: 2 };
  w.b.time += 0.15;
  dispatch(w);
  assert.equal(live(w).length, w.q.members.length - 2);
  assert.ok(live(w).every(a => !ids.includes(a.actionId)));
  w.TC.beforeRestart(w.b);
  assert.equal(w.TC.summary(w.b).actions, 0);
  w.q.members.filter(s => !s.dead).forEach(s => assert.equal(w.Q.controllerMovement.current(s, null), false));
});

/* The S1 rollback flags and the legacy (uncontrolled) post publisher were deleted in Phase E E1. */
console.log(checks + ' tactical squad skill checks passed');
