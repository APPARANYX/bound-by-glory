#!/usr/bin/env node
'use strict';
/* Spec 005 receipt-gated controller release (#863 named follow-up, Ivan's call on #885).
   The controller replaces a man's movement by finishing the old action and then requesting the
   new one (13c: slot moved, skill order changed, stage cancelled). Before this slice the finish
   ended his adopted order at once, so while the replacement was still in the air he had no order.
   Now the order he is executing lives until he hears its replacement or the release itself through
   Command Reception. ?receiptRelease=0 restores the instant release. */
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  H = require('./harness'),
  { loadModule } = require('./module-loader');
const CONTRACT = require('../../battle/tactical-capability-contract');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
const PRINT = process.env.PRINT_RECEIPT_SNAPSHOT === '1';
function test(name, fn) {
  if (PRINT) return;
  fn();
  n++;
  log('PASS ' + name);
}

/* The shipping Squad Command stack (module 16), Command Reception, the resolver and the owner
   adapters, with a provider that only records its context: each test asks and finishes by hand. */
function world(extra, seed, relay) {
  H.resetIds();
  const r = H.bootstrap({ search: '?stressAct=0' + (relay ? '' : '&commandRelay=0') + (extra || '') });
  r.BattleTacticalCapabilityContract = CONTRACT;
  loadModule(r, 'battle/movement-resolver.js');
  loadModule(r, 'battle/modules/13a-tactical-controller.js');
  loadModule(r, 'battle/modules/13b-tactical-owner-adapters.js');
  const b = H.makeBattle(r, { seed: seed == null ? 57 : seed });
  b.time = 10;
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 120 },
    facing: 0
  });
  q.state = 'advance';
  q.commandPhase = 'approach';
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  q.objective = { x: 0, z: 120 };
  q._macroMission = { owner: 'force-command', intent: 'capture', status: 'executing', version: 1 };
  const TC = r.BattleTacticalController,
    OA = r.BattleTacticalOwnerAdapters,
    log = [],
    policies = {};
  TC.points.forEach(p => (policies[p] = ctx => log.push(ctx)));
  assert.equal(
    TC.registerProvider({ id: 'owners', policies, adapters: OA.adapters, lifecycle: OA.lifecycle }).ok,
    true
  );
  assert.equal(TC.requestMode(b, q, 'new', 'owners').reason, 'switched');
  r.SquadAI.updateSquad(q, b);
  const s = q.members.find(m => m.role === 'rifleman');
  return { r, b, q, s, ctx: log[log.length - 1], CR: r.BattleCommandReception, R: r.BattleMovementResolver };
}
function record(w) {
  return w.CR.peek(w.s, w.b, 'movement', 'soldier:' + String(w.s.id));
}
/* Ask for a move and let the man hear it. */
function adoptMove(w, point) {
  const res = w.ctx.request('movement.move', w.s.id, { point });
  assert.equal(res.reason, 'owner-accepted');
  w.b.time = record(w).adoptedAt + 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  w.R.resolve(w.s, w.b);
  assert.equal(w.s._fireteamPublishKey, 'controller:' + res.actionId, 'he took the order');
  return res;
}
function row(w) {
  const st = w.s._movementResolver,
    rec = record(w);
  return {
    t: +w.b.time.toFixed(3),
    key: w.s._fireteamPublishKey || null,
    fd: w.s._fireteamDestination ? [w.s._fireteamDestination.x, w.s._fireteamDestination.z] : null,
    od: w.s.orderDestination ? [w.s.orderDestination.x, w.s.orderDestination.z] : null,
    dest: w.s.destination ? [w.s.destination.x, w.s.destination.z] : null,
    order: st && st.order ? { owner: st.order.owner, p: [st.order.point.x, st.order.point.z] } : null,
    stable: st && st.stable ? { owner: st.stable.owner, kind: st.stable.kind } : null,
    last: st && st.last ? { owner: st.last.owner, kind: st.last.kind } : null,
    pending: rec ? { key: rec.data && rec.data.publishKey, phase: rec.phase } : null
  };
}

const A = { x: 8, z: 30 },
  B = { x: -10, z: 45 };

test('finish then re-ask: the man keeps the old order until he receives the replacement', () => {
  const w = world(),
    a = adoptMove(w, A),
    keyA = 'controller:' + a.actionId,
    orderA = w.s._movementResolver.order;
  /* 13c's supersede: finish the old action, then request the new one in the same tick. */
  assert.equal(w.ctx.finish(a.actionId, 'superseded'), true);
  const b = w.ctx.request('movement.move', w.s.id, { point: B }),
    keyB = 'controller:' + b.actionId,
    rec = record(w);
  assert.equal(rec.data.publishKey, keyB, 'the replacement is the pending envelope; no release went over it');
  assert.ok(rec.adoptedAt > w.b.time, 'he has not heard it yet');

  w.b.time += 0.15;
  w.r.SquadAI.updateSquad(w.q, w.b);
  w.R.resolve(w.s, w.b);
  assert.equal(w.s._fireteamPublishKey, keyA, 'his adopted order outlives its action until receipt');
  assert.deepEqual(w.s._fireteamDestination, A);
  assert.equal(w.s._movementResolver.order, orderA, 'the old resolver order keeps driving');
  assert.notEqual(w.s._movementResolver.last.kind, 'hold', 'he is not parked in the gap');

  w.b.time = rec.adoptedAt + 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  w.R.resolve(w.s, w.b);
  assert.equal(w.s._fireteamPublishKey, keyB, 'receipt hands him the replacement');
  assert.deepEqual(w.s._fireteamDestination, B);
  assert.notEqual(w.s._movementResolver.order, orderA);
});

test('a bare release is heard through Command Reception before the order ends', () => {
  const w = world(),
    a = adoptMove(w, A),
    keyA = 'controller:' + a.actionId;
  w.ctx.finish(a.actionId, 'done');
  const rec = record(w);
  assert.equal(rec.data.publishKey, 'release:' + keyA);
  assert.equal(rec.data.release, true);
  w.b.time += 0.05;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.s._fireteamPublishKey, keyA, 'still his order while the release is in the air');
  w.b.time = rec.adoptedAt + 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.s._fireteamPublishKey, null, 'heard: the order ends');
  assert.equal(w.s._fireteamDestination, null);
  assert.equal(w.s._movementResolver.order, null);
});

test('a replacement asked while the release is in the air supersedes it and ends the old order on receipt', () => {
  const w = world(),
    a = adoptMove(w, A),
    keyA = 'controller:' + a.actionId;
  w.ctx.finish(a.actionId, 'done');
  w.b.time += 0.05;
  const b = w.ctx.request('movement.move', w.s.id, { point: B }),
    rec = record(w);
  assert.equal(
    rec.data.publishKey,
    'controller:' + b.actionId,
    'the newer order replaces the pending release'
  );
  w.b.time = rec.adoptedAt - 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.s._fireteamPublishKey, keyA);
  w.b.time = rec.adoptedAt + 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.s._fireteamPublishKey, 'controller:' + b.actionId);
  assert.deepEqual(w.s._fireteamDestination, B);
});

test('a man who can no longer hear the squad is released at once, not held by an envelope', () => {
  for (const lose of ['player', 'dead', 'squad']) {
    const w = world(),
      a = adoptMove(w, A);
    w.ctx.finish(a.actionId, 'done');
    if (lose === 'player') w.s.isPlayer = true;
    else if (lose === 'dead') w.s.dead = true;
    else w.s.squad = null;
    w.b.time += 0.05;
    w.r.SquadAI.updateSquad(w.q, w.b);
    assert.equal(w.s._fireteamPublishKey, null, lose + ': released on the next Squad Command tick');
  }
});

/* #902 Kit MIXED investigation: the release was published once. A man out of every voice and visual link
   when it went out got an unreachable record that nothing presented again, so he kept driving the ended
   order for the rest of the battle even after he came back into reach. Fails on 61d07652. */
test('a release he was out of reach of is presented again and heard once he is back in reach', () => {
  const w = world('', 57, true),
    a = adoptMove(w, A),
    keyA = 'controller:' + a.actionId,
    home = { x: w.s.root.position.x, z: w.s.root.position.z };
  w.s.root.position.x = 400;
  w.s.root.position.z = 400;
  w.ctx.finish(a.actionId, 'done');
  assert.equal(record(w).unreachable, true, 'fixture: the release found no link');
  w.b.time += 0.45;
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.s._fireteamPublishKey, keyA, 'out of reach he keeps the order he last heard');
  w.s.root.position.x = home.x;
  w.s.root.position.z = home.z;
  for (let i = 0; i < 20 && w.s._fireteamPublishKey; i++) {
    w.b.time += 0.45;
    w.r.SquadAI.updateSquad(w.q, w.b);
    w.R.resolve(w.s, w.b);
  }
  assert.equal(record(w).data.publishKey, 'release:' + keyA);
  assert.equal(record(w).phase, 'adopted', 'back in reach he hears the release');
  assert.equal(w.s._fireteamPublishKey, null, 'and the ended order ends');
  assert.equal(w.s._fireteamDestination, null);
});

test('?receiptRelease=0/off/false restores the instant release', () => {
  for (const flag of ['0', 'off', 'false']) {
    const w = world('&receiptRelease=' + flag),
      a = adoptMove(w, A);
    w.ctx.finish(a.actionId, 'superseded');
    assert.equal(w.s._fireteamPublishKey, null, flag + ': the old order ends at finish');
    assert.equal(w.s._fireteamDestination, null);
    w.ctx.request('movement.move', w.s.id, { point: B });
    assert.equal(w.s._fireteamPublishKey, null, flag + ': nothing drives until the replacement is heard');
  }
});

/* Off-flag equivalence. The same finish-then-re-ask sequence, frame by frame. With
   ?receiptRelease=0 it must equal the R4 head this slice is built on (a91da309); with every Spec 005
   movement flag off it must equal the spec baseline fba67dea. Neither file has this flag, so
   PRINT_RECEIPT_SNAPSHOT=1 prints the hashes on any checkout. */
function snapshot(seed, extra) {
  const w = world(extra, seed),
    frames = [],
    a = adoptMove(w, A);
  frames.push(row(w));
  w.ctx.finish(a.actionId, 'superseded');
  w.ctx.request('movement.move', w.s.id, { point: B });
  frames.push(row(w));
  const due = record(w).adoptedAt;
  for (let i = 0; i < 6; i++) {
    w.b.time += 0.15;
    w.r.SquadAI.updateSquad(w.q, w.b);
    w.R.resolve(w.s, w.b);
    frames.push(row(w));
  }
  w.b.time = Math.max(w.b.time, due) + 0.01;
  w.r.SquadAI.updateSquad(w.q, w.b);
  w.R.resolve(w.s, w.b);
  frames.push(row(w));
  return frames;
}
const ARMS = {
  r4: '&receiptRelease=0',
  baseline: '&receiptRelease=0&stableStandDown=0&controllerAnchorUpdate=0'
};
function hash(seed, arm) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(snapshot(seed, ARMS[arm]), null, 2))
    .digest('hex');
}
if (PRINT) {
  for (const arm of Object.keys(ARMS))
    for (const seed of [11, 23, 57]) log(arm + '/' + seed, hash(seed, arm));
  process.exit(0);
}
test('?receiptRelease=0 matches the R4 head and, with R4 off too, the spec baseline (same seeds)', () => {
  const expected = {
    r4: '29da8418ea72d09c59f48bd2a1484bc7bfb560ef81ed20cd5b3cd3d52b13ec34',
    baseline: '05627418434864abeebce17ca1f332fcfba0c92aec424cf2d70636a75e0475c4'
  };
  for (const arm of Object.keys(ARMS))
    for (const seed of [11, 23, 57])
      assert.equal(hash(seed, arm), expected[arm], arm + '/' + seed + ' diverged');
});

log('controller-receipt-release: ' + n + ' checks passed');
