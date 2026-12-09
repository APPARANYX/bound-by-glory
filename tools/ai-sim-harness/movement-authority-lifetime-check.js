#!/usr/bin/env node
'use strict';
/* R5 regression: a persistent resolver order belongs to the phase/plan that created it.
   It is rejected before its signature can be re-stamped, and controller release/replacement
   keys are symmetric, so a released order cannot keep driving a soldier.
   ?orderLifetime=0 restores the pre-R5 behavior and is pinned by the snapshot cases. */
const assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  H = require('./harness'),
  { loadModule } = require('./module-loader');

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('PASS ' + name);
}

/* Resolver-only world: no Meso stack, so the persistent order and its signature are exact. */
function resolverWorld(search, seed) {
  H.resetIds();
  const r = H.bootstrap({ modules: false, search: search || '' });
  r.BattleModules = { registerSystem() {}, unitsFor: b => b._roster.us.concat(b._roster.ge) };
  loadModule(r, 'battle/movement-resolver.js', { location: r.location });
  const b = H.makeBattle(r, { seed: seed == null ? 11 : seed }),
    q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 100 } }),
    s = q.members[0];
  q.commandPhase = 'approach';
  return { r, b, q, s, M: r.BattleMovementResolver };
}

/* Full Command Reception + Squad Leader world for the controller's personal movement keys. */
function movementWorld(search, seed) {
  H.resetIds();
  const r = H.bootstrap({
    search: '?stressAct=0&commandRelay=0&tacticalController=new' + (search || ''),
    controller: true
  });
  const b = H.makeBattle(r, { seed: seed == null ? 57 : seed });
  b.time = 10;
  const q = H.addSquad(r, b, {
      id: 'us-0',
      faction: 'us',
      x: 0,
      z: 0,
      objective: { x: 0, z: 80 },
      facing: 0
    }),
    s = q.members[0];
  q.state = 'advance';
  q.commandPhase = 'approach';
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  return { r, b, q, s, M: r.BattleSquadStability.controllerMovement, R: r.BattleMovementResolver };
}
function adopt(w, point, key) {
  w.M.publish(w.q, w.b, w.s, point, key);
  const rec = w.r.BattleCommandReception.peek(w.s, w.b, 'movement', 'soldier:' + w.s.id);
  w.b.time = rec.adoptedAt + 0.001;
  const current = w.M.publish(w.q, w.b, w.s, point, key);
  w.R.resolve(w.s, w.b);
  return current;
}
function movementRow(w) {
  const st = w.s._movementResolver;
  return {
    key: w.s._fireteamPublishKey || null,
    envelope: w.s._fireteamAdoptedEnvelope || null,
    fireteamDestination: w.s._fireteamDestination
      ? { x: w.s._fireteamDestination.x, z: w.s._fireteamDestination.z }
      : null,
    orderDestination: w.s.orderDestination ? { x: w.s.orderDestination.x, z: w.s.orderDestination.z } : null,
    destination: w.s.destination ? { x: w.s.destination.x, z: w.s.destination.z } : null,
    order: st && st.order ? { signature: st.order.signature, point: st.order.point } : null,
    last: st && st.last ? { owner: st.last.owner, kind: st.last.kind, point: st.last.point } : null
  };
}

if (process.env.PRINT_SNAPSHOTS === '1') {
  for (const seed of [11, 23, 57])
    for (const kind of ['stale', 'release', 'arrival'])
      console.log(
        kind + '/' + seed,
        crypto
          .createHash('sha256')
          .update(JSON.stringify(snapshot(seed, kind), null, 2))
          .digest('hex')
      );
  process.exit(0);
}

/* --- T025: persistent-order validity and no signature re-stamping --- */

test('a persistent order whose phase/plan signature changed is rejected, not re-stamped', () => {
  const w = resolverWorld();
  w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  const order = w.s._movementResolver.order,
    oldSignature = order.signature;
  assert.ok(order, 'the order was published');
  assert.deepEqual(w.s.destination, { x: 10, z: 10 });

  /* A new tactical plan exists and has published its own destination field, but no new
     persistent proposal has been made yet. The old order must not win under the new plan. */
  w.q._engagementPlan = { serial: 1 };
  w.s.orderDestination = { x: 30, z: 30 };
  w.b.time = 10; // past the destination commit window from the first resolve
  w.M.resolve(w.s, w.b);

  assert.equal(w.s._movementResolver.order, null, 'invalid persistent order is rejected');
  assert.equal(order.signature, oldSignature, 'the rejected order was not re-stamped as current');
  assert.deepEqual(w.s.destination, { x: 30, z: 30 }, 'the old point does not survive the plan change');
});

test('a valid persistent order keeps its publish-time signature and point', () => {
  const w = resolverWorld();
  w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  const order = w.s._movementResolver.order,
    signature = order.signature;
  w.M.resolve(w.s, w.b);
  assert.equal(w.s._movementResolver.order, order);
  assert.equal(order.signature, signature);
  assert.deepEqual(w.s.destination, { x: 10, z: 10 });
});

test('?orderLifetime=0 keeps the legacy re-stamp and stale selection', () => {
  const w = resolverWorld('?orderLifetime=0');
  w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  const order = w.s._movementResolver.order,
    oldSignature = order.signature;
  w.q._engagementPlan = { serial: 1 };
  w.s.orderDestination = { x: 30, z: 30 };
  w.M.resolve(w.s, w.b);
  assert.equal(w.s._movementResolver.order, order);
  assert.notEqual(order.signature, oldSignature, 'the rollback flag restores signature re-stamping');
  assert.deepEqual(w.s.destination, { x: 10, z: 10 });
});

/* --- T025: pending/adopted release and replacement keys --- */

test('ending a pending replacement retires the superseded adopted order and its resolver order', () => {
  const w = movementWorld();
  adopt(w, { x: 5, z: 5 }, 'k1');
  assert.equal(w.s._fireteamPublishKey, 'controller:k1');
  const B = w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
  assert.equal(w.M.current(w.s, B), true, 'the replacement is current while pending');
  assert.equal(w.s._fireteamPublishKey, 'controller:k1', 'the adopted order survives while B is pending');

  w.M.end(w.s, B);
  assert.equal(w.M.current(w.s, B), false);
  assert.equal(w.s._fireteamPublishKey, null, 'no stale adopted key survives the release');
  assert.equal(w.s._fireteamDestination, null);
  assert.equal(w.s._fireteamAdoptedEnvelope, null);
  assert.equal(w.s._movementResolver.order, null, 'the superseded resolver order is retired too');
});

test('releasing the superseded order clears its adopted key but not the live replacement', () => {
  const w = movementWorld();
  const A = adopt(w, { x: 5, z: 5 }, 'k1'),
    B = w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
  assert.equal(w.M.current(w.s, B), true);

  w.M.end(w.s, A);
  assert.equal(w.M.current(w.s, B), true, 'the replacement stays live');
  assert.equal(w.s._fireteamPublishKey, null, 'the released old key is cleared');
  assert.equal(w.s._fireteamDestination, null);
  assert.equal(w.s._fireteamAdoptedEnvelope, null);
  assert.equal(w.s._movementResolver.order, null);
});

test('releasing an old order after its replacement was adopted does not clear the new key', () => {
  const w = movementWorld();
  const A = adopt(w, { x: 5, z: 5 }, 'k1');
  w.b.time = 22;
  const B = adopt(w, { x: 20, z: 20 }, 'k2');
  assert.equal(w.s._fireteamPublishKey, 'controller:k2');

  w.M.end(w.s, A);
  assert.equal(w.M.current(w.s, B), true);
  assert.equal(w.s._fireteamPublishKey, 'controller:k2');
  assert.deepEqual(w.s._fireteamDestination, { x: 20, z: 20 });
  assert.ok(w.s._movementResolver.order, 'the adopted replacement keeps its resolver order');
});

test('?orderLifetime=0 keeps a released replacement from clearing the old adopted key', () => {
  const w = movementWorld('&orderLifetime=0');
  adopt(w, { x: 5, z: 5 }, 'k1');
  const B = w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
  w.M.end(w.s, B);
  assert.equal(w.s._fireteamPublishKey, 'controller:k1');
  assert.deepEqual(w.s._fireteamDestination, { x: 5, z: 5 });
  assert.ok(w.s._movementResolver.order, 'legacy keeps the old resolver order driving');
});

test('?orderLifetime=off and false are full rollbacks, not half rollbacks', () => {
  for (const flag of ['off', 'false']) {
    const w = resolverWorld('?orderLifetime=' + flag);
    w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
    w.M.resolve(w.s, w.b);
    const order = w.s._movementResolver.order,
      oldSignature = order.signature;
    w.q._engagementPlan = { serial: 1 };
    w.M.resolve(w.s, w.b);
    assert.equal(w.s._movementResolver.order, order, flag + ' keeps stale selection');
    assert.notEqual(order.signature, oldSignature, flag + ' keeps signature re-stamping');

    const m = movementWorld('&orderLifetime=' + flag);
    adopt(m, { x: 5, z: 5 }, 'k1');
    const B = m.M.publish(m.q, m.b, m.s, { x: 20, z: 20 }, 'k2');
    m.M.end(m.s, B);
    assert.equal(m.s._fireteamPublishKey, 'controller:k1', flag + ' keeps legacy release');
  }
});

test('a depth-2 replacement chain retires the applied ancestor without retaining history', () => {
  const w = movementWorld(),
    A = adopt(w, { x: 5, z: 5 }, 'k1');
  w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
  const C = w.M.publish(w.q, w.b, w.s, { x: 30, z: 30 }, 'k3');
  assert.equal(w.M.current(w.s, C), true);
  assert.equal(C.supersedes, A, 'the live order links only the still-applied predecessor');
  assert.equal(A.supersedes, null, 'the applied predecessor does not retain older orders');

  w.M.end(w.s, C);
  assert.equal(w.s._fireteamPublishKey, null, 'releasing depth 2 still retires the applied ancestor');
  assert.equal(w.s._fireteamDestination, null);
  assert.equal(w.s._movementResolver.order, null);
});

test('a live owner re-carry re-signs a stale order the resolver rejected', () => {
  const w = movementWorld(),
    point = { x: 5, z: 5 };
  adopt(w, point, 'k1');
  w.q._engagementPlan = { serial: 1 };
  w.R.resolve(w.s, w.b);
  assert.equal(w.s._movementResolver.order, null, 'the plan change rejected the persistent order');

  w.M.publish(w.q, w.b, w.s, point, 'k1');
  assert.ok(w.s._movementResolver.order, 'dedupe does not hide the rejected order');
  assert.equal(
    w.s._movementResolver.order.signature,
    w.R.signature(w.s),
    'the re-carried order is signed with the current plan'
  );
});

/* --- T028: off-flag equivalence snapshots against pristine fba67dea --- */

function snapshot(seed, kind) {
  if (kind === 'stale') {
    const w = resolverWorld('&orderLifetime=0', seed),
      frames = [];
    w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
    w.M.resolve(w.s, w.b);
    frames.push({ step: 'adopted', row: movementRow(w), signature: w.s._movementResolver.order.signature });
    w.q._engagementPlan = { serial: 1 };
    w.s.orderDestination = { x: 30, z: 30 };
    w.M.resolve(w.s, w.b);
    frames.push({
      step: 'plan-change',
      row: movementRow(w),
      signature: w.s._movementResolver.order && w.s._movementResolver.order.signature
    });
    return frames;
  }
  const w = movementWorld('&orderLifetime=0', seed),
    frames = [];
  adopt(w, { x: 5, z: 5 }, 'k1');
  frames.push({ step: 'adopted', row: movementRow(w) });
  if (kind === 'release') {
    const B = w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
    frames.push({ step: 'replacement-pending', row: movementRow(w), current: w.M.current(w.s, B) });
    w.M.end(w.s, B);
    w.R.resolve(w.s, w.b);
    frames.push({ step: 'released', row: movementRow(w), current: w.M.current(w.s, B) });
    return frames;
  }
  /* Arrival must not acknowledge an unadopted replacement. */
  w.s.root.position.x = 5;
  w.s.root.position.z = 5;
  w.R.resolve(w.s, w.b);
  const B = w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2'),
    rec = w.r.BattleCommandReception.peek(w.s, w.b, 'movement', 'soldier:' + w.s.id);
  frames.push({ step: 'arrived-before-replacement', row: movementRow(w), pending: rec.phase });
  w.b.time = rec.adoptedAt + 0.001;
  w.M.publish(w.q, w.b, w.s, { x: 20, z: 20 }, 'k2');
  w.R.resolve(w.s, w.b);
  frames.push({ step: 'replacement-adopted', row: movementRow(w), current: w.M.current(w.s, B) });
  return frames;
}

test('?orderLifetime=0 matches pristine main snapshots', () => {
  const expected = {
    stale: '4044a5d5090dc3fce7c9f9316767ae190de6310dbcc57a5b266d912784b3600b',
    release: '6d8522692b9a40a5d242eb0e2d77beffea52a28a7eb4b807202e344a13fef1b4',
    arrival: 'dc786ea70dfc379dae540a8dba068b0094492060efee2563a356b77cb0f141ff'
  };
  for (const seed of [11, 23, 57])
    for (const kind of ['stale', 'release', 'arrival']) {
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify(snapshot(seed, kind), null, 2))
        .digest('hex');
      assert.equal(hash, expected[kind], seed + ' ' + kind + ' diverged from pristine main');
    }
});

console.log('movement-authority-lifetime: ' + count + ' checks passed');
