#!/usr/bin/env node
'use strict';
/* Spec 004 S3 (the cut-off man), FR-010 to FR-015, SC-003. This file used to pin a known gap: a squad's
   RETREAT (and REGROUP) reached every man on the tick the Squad Leader decided it, including a man no voice
   or visual link could reach. It now asserts the contract (module 18b, battle/modules/18b-personal-retreat.js):

   - the Movement Resolver, Engagement and 19b switch a man only on his own adopted retreat or regroup, on a
     squadmate he saw pulling back, or on his own cut-off checklist;
   - a heard retreat switches him at adoption, not before;
   - a seen withdrawal switches him after his recognition time;
   - the checklist (nobody in sight, nobody heard since his last look, a callout nobody answers) switches
     him with no fixed timer, runs only when he is able to look around, and ends when a squadmate is back;
   - a cut-off man falls back to the safe point he knew when he last adopted an order;
   - ?personalRetreat=0 keeps today's squad-state reads exactly (the old GAP assertions). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const H = require('./harness');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

function world(search) {
  H.resetIds();
  const r = H.bootstrap({ search: '?stressAct=0' + (search || ''), controller: true });
  const b = H.makeBattle(r, { seed: 57 });
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 120 },
    facing: 0
  });
  q.state = 'engaged';
  q.commandPhase = 'assault';
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  q.objective = { x: 0, z: 120 };
  q.home = { x: 0, z: -150 };
  q.baseHome = { x: 0, z: -150 };
  /* One man far beyond voice (45 m) and visual (90 m) range of his leader and every squadmate. */
  const far = q.members[q.members.length - 1];
  far.root.position.x = 240;
  far.root.position.z = 40;
  return {
    r,
    b,
    q,
    far,
    R: r.BattleMovementResolver,
    E: r.BattleEngagement,
    C: r.BattleCommandReception,
    PR: r.BattlePersonalRetreat,
    K: r.BattleCallouts
  };
}
function hold(w, s) {
  const here = { x: s.root.position.x, z: s.root.position.z };
  w.R.proposeCombat(s, here, w.b, 'hold', 5, {
    source: 'retreat-check',
    reason: 'holding his fire position'
  });
  return w.R.resolve(s, w.b);
}
/* A movement order from his squad to one man, through Command Reception as 15h publishes it. */
function order(w, s, action, point) {
  return w.C.publish(w.q, w.b, 'movement', [s], {
    scope: 'soldier:' + s.id,
    action: action,
    signature: action + '|' + point.x + '|' + point.z + '|' + w.b.time,
    reason: 'squad ' + action,
    spatial: true,
    reference: 'point',
    point: point,
    data: { publishKey: action + '-check', urgent: action === 'retreat', kind: action, missionVersion: 0 }
  });
}
function rec(w, s) {
  return w.C.peek(s, w.b, 'movement', 'soldier:' + s.id);
}
/* Advance the battle clock, running only the personal retreat owner for the listed men. */
function tick(w, men, seconds, dt, until) {
  const end = w.b.time + seconds;
  while (w.b.time < end - 1e-9) {
    w.b.time = +(w.b.time + (dt || 0.05)).toFixed(4);
    for (const s of men) w.PR.update(s, w.b);
    if (until && until()) return w.b.time;
  }
  return null;
}
function alone(w) {
  /* Everyone but the far man and the leader is gone; the leader stays far away and nobody can reach him. */
  w.q.members.forEach(function (m, i) {
    if (m !== w.far && i > 0) {
      m.dead = true;
    }
  });
}

test('fixture: the far man cannot be reached by any order link', () => {
  const w = world();
  assert.equal(w.C.movementEnabled(), true, 'movement adoption is on by default');
  assert.equal(w.PR.enabled(), true, 'personal retreat is on by default');
  assert.equal(w.C.canDeliverMovement(w.q, w.b, w.far), false, 'no voice, visual or relay link reaches him');
});

test('contract: the Movement Resolver keeps an unreached man on his own intent through the retreat', () => {
  const w = world();
  assert.equal(hold(w, w.far).kind, 'hold');
  w.q.state = 'retreat'; // the Squad Leader's morale decision, nothing heard by him
  assert.equal(
    w.R.resolve(w.far, w.b).kind,
    'hold',
    'he holds his fire position until something reaches him'
  );
  assert.equal(w.PR.retreating(w.far, w.b), false);
});

test('contract: Engagement does not withdraw an unreached man on the decision tick', () => {
  const w = world();
  const before = w.E.stateOf(w.far).state;
  w.q.state = 'retreat';
  w.E.updateSoldier(w.far, w.b);
  assert.notEqual(
    w.E.stateOf(w.far).state,
    'withdraw',
    'his Engagement state is his own until it reaches him'
  );
  assert.ok(before !== 'withdraw');
});

test('contract: the Movement Resolver does not regroup an unreached man on the squad phase', () => {
  const w = world();
  assert.equal(hold(w, w.far).kind, 'hold');
  w.q.commandPhase = 'regroup';
  /* A phase change still re-briefs his combat intents (the resolver signature carries commandPhase, a wider
     read than S3); he falls back on the last order he adopted, not on the regroup he never heard. */
  const pick = w.R.resolve(w.far, w.b);
  assert.notEqual(pick.kind, 'regroup', 'no regroup until a regroup order reaches him');
  assert.equal(pick.owner, 'squad-orders', 'his own last order');
});

test('a heard retreat switches him at adoption, not before', () => {
  const w = world();
  const near = w.q.members[1];
  assert.equal(hold(w, near).kind, 'hold');
  w.q.state = 'retreat';
  order(w, near, 'retreat', { x: 0, z: -60 });
  const r0 = rec(w, near);
  assert.ok(r0 && !r0.unreachable && r0.adoptedAt > w.b.time, 'his retreat is on its way');
  assert.equal(w.PR.retreating(near, w.b), false, 'not before he has taken it in');
  assert.equal(w.R.resolve(near, w.b).kind, 'hold');
  w.b.time = r0.adoptedAt + 0.01;
  assert.equal(w.PR.retreating(near, w.b), true, 'adopted: he is retreating');
  assert.equal(w.R.resolve(near, w.b).kind, 'retreat');
  w.E.updateSoldier(near, w.b);
  assert.equal(w.E.stateOf(near).state, 'withdraw');
});

test('a heard regroup switches him at adoption', () => {
  const w = world();
  const near = w.q.members[1];
  assert.equal(hold(w, near).kind, 'hold');
  w.q.commandPhase = 'regroup';
  order(w, near, 'regroup', { x: 0, z: 0 });
  assert.notEqual(w.R.resolve(near, w.b).kind, 'regroup', 'not before adoption');
  w.b.time = rec(w, near).adoptedAt + 0.01;
  assert.equal(w.R.resolve(near, w.b).kind, 'regroup');
});

test('a squadmate seen pulling back switches him after his own recognition time', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  /* The mate is 30 m in front of the far man, inside his view cone, already withdrawing. */
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  w.far.root.rotation.y = 0;
  w.q.safePoint = { x: 10, z: -40 };
  w.PR.update(w.far, w.b);
  const v = w.PR.view(w.far, w.b);
  assert.ok(v.seen && v.seen.by === String(mate.id), 'he has seen it');
  assert.ok(v.seen.adoptAt > w.b.time + 0.2, 'taking it in costs him visual signal + attention + processing');
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'not on the tick he sees it');
  const at = tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.ok(at != null && at >= v.seen.adoptAt - 1e-9, 'he falls back once he has taken it in');
  assert.equal(w.PR.view(w.far, w.b).fallBack.cause, 'seen-withdraw');
  /* He never adopted an order, so he knows no stamped safe point: base. */
  assert.deepEqual(w.PR.fallBackPoint(w.far, w.b), { x: 0, z: -150 });
  assert.equal(w.R.resolve(w.far, w.b).kind, 'retreat');
  w.E.updateSoldier(w.far, w.b);
  assert.equal(w.E.stateOf(w.far).state, 'withdraw');
});

test('a squadmate pulling back behind him, out of his view cone, is not seen', () => {
  const w = world();
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 10; // 30 m straight behind him
  w.E.stateOf(mate).state = 'withdraw';
  w.far.root.rotation.y = 0;
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.view(w.far, w.b).seen, null);
});

test('cut-off checklist: no sight, nobody heard, callout unanswered; no fixed timer', () => {
  const w = world();
  alone(w);
  w.q.safePoint = { x: 20, z: -30 };
  /* He adopted an order earlier, while his leader was in reach: that stamps the safe point he knows. */
  const lead = w.q.members[0];
  const back = { x: w.far.root.position.x, z: w.far.root.position.z };
  w.far.root.position.x = 10;
  w.far.root.position.z = 5;
  order(w, w.far, 'formation', { x: 10, z: 5 });
  w.b.time = rec(w, w.far).adoptedAt + 0.01;
  w.PR.update(w.far, w.b);
  assert.deepEqual(w.PR.view(w.far, w.b).safePoint, { x: 20, z: -30 });
  w.q.safePoint = { x: 99, z: 99 }; // moved on since: he does not know it
  w.far.root.position.x = back.x;
  w.far.root.position.z = back.z;
  /* Without an undeliverable order he has no reason to run the checklist. */
  assert.equal(
    tick(w, [w.far], 2, 0.05, () => w.PR.fallingBack(w.far, w.b)),
    null
  );
  /* The squad moves on: an order for him that no link can deliver. */
  order(w, w.far, 'formation', { x: 0, z: 40 });
  assert.ok(rec(w, w.far).unreachable);
  const t0 = w.b.time;
  const at = tick(w, [w.far], 10, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.ok(at != null, 'he works out that he is alone');
  const v = w.PR.view(w.far, w.b);
  assert.equal(v.fallBack.cause, 'cut-off');
  assert.ok(at - t0 > 0.3, 'a look and an unanswered call take real time (' + (at - t0).toFixed(2) + ' s)');
  assert.deepEqual(v.fallBack.point, { x: 20, z: -30 }, 'to the safe point he knew, not the current one');
  assert.ok(lead && !lead.dead);
});

test('cut-off: a squadmate within voice range means he is not alone', () => {
  const w = world();
  alone(w);
  const mate = w.q.members[1];
  mate.dead = false;
  mate.root.position.x = 240;
  mate.root.position.z = 75; // 35 m: inside voice range, outside his cone is irrelevant to hearing
  order(w, w.far, 'formation', { x: 0, z: 40 });
  assert.equal(
    tick(w, [w.far], 6, 0.05, () => w.PR.fallingBack(w.far, w.b)),
    null
  );
});

test('cut-off: a man who cannot look around (pinned) does not run the checklist', () => {
  const w = world();
  alone(w);
  order(w, w.far, 'formation', { x: 0, z: 40 });
  w.E.stateOf(w.far).state = 'pinned';
  assert.equal(
    tick(w, [w.far], 6, 0.05, () => w.PR.fallingBack(w.far, w.b)),
    null
  );
  w.E.stateOf(w.far).state = 'alert';
  assert.ok(tick(w, [w.far], 6, 0.05, () => w.PR.fallingBack(w.far, w.b)) != null, 'free again, he looks');
});

test('check-in callout: a squadmate in call range answers with travel time; nobody beyond it', () => {
  const w = world();
  const a = w.q.members[1],
    c = w.q.members[2];
  a.root.position.x = 0;
  a.root.position.z = 0;
  c.root.position.x = 30;
  c.root.position.z = 0;
  w.q.members.forEach(m => {
    if (m !== a && m !== c) m.dead = true;
  });
  const msg = w.K.checkIn(w.b, a);
  assert.ok(msg);
  let ans = w.K.answer(w.b, msg.id);
  assert.equal(ans.pending, true);
  w.b.time += 3;
  ans = w.K.answer(w.b, msg.id);
  assert.equal(ans.pending, false);
  const T = w.K.tuning,
    min = T.SPEAK + 30 / T.SOUND + T.REACT;
  assert.ok(ans.answeredAt != null && ans.answeredAt >= 2 * min - 1e-9, 'heard, then answered back');
  c.root.position.x = 200;
  const lonely = w.K.checkIn(w.b, a);
  w.b.time += 3;
  ans = w.K.answer(w.b, lonely.id);
  assert.deepEqual(ans, { pending: false, answeredAt: null });
  const t = w.K.telemetry(w.b);
  assert.equal(t.sent, 0, 'a check-in is not a contact call');
});

test('FR-014: a squadmate back within voice range ends his fall-back', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), true);
  w.E.stateOf(mate).state = 'alert'; // he has stopped pulling back and is right there
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.fallingBack(w.far, w.b), false);
});

/* Kiro K1 / Kit #916 round 1 (2,752 one-tick fall-backs): one withdrawing mate in sight and another, not withdrawing,
   inside voice range. The voice-range mate ends the fall-back; the same withdrawal must not start it again
   (fails on 41dbc95: 9 starts in 8 s). */
test('a withdrawal he acted on does not send him back again after FR-014 ends it (#916)', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1],
    near = w.q.members[2];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  w.far.root.rotation.y = 0;
  /* The second mate walks up to him once the fall-back has started. */
  near.root.position.x = 600;
  near.root.position.z = 600;
  let starts = 0,
    was = false;
  const end = w.b.time + 8;
  while (w.b.time < end) {
    w.b.time = +(w.b.time + 0.05).toFixed(4);
    w.PR.update(w.far, w.b);
    const now = w.PR.fallingBack(w.far, w.b);
    if (now && !was) {
      starts++;
      near.root.position.x = 250;
      near.root.position.z = 40;
    }
    was = now;
  }
  assert.equal(starts, 1, 'one fall-back on one withdrawal, not ' + starts);
  /* He stops, then pulls back again: that is news. */
  near.root.position.x = 600;
  near.root.position.z = 600;
  w.E.stateOf(mate).state = 'alert';
  w.PR.update(w.far, w.b);
  w.E.stateOf(mate).state = 'withdraw';
  assert.ok(tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b)) != null, 'a new withdrawal counts');
});

/* Kiro K2: a mate who stops pulling back (or leaves his sight) while he is still taking it in is nothing to act on. */
test('a seen withdrawal is revalidated when he has taken it in (#916)', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  w.far.root.rotation.y = 0;
  w.PR.update(w.far, w.b);
  assert.ok(w.PR.view(w.far, w.b).seen, 'fixture: he has seen it');
  w.E.stateOf(mate).state = 'alert';
  assert.equal(
    tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b)),
    null,
    'the withdrawal ended first'
  );
});

/* Kiro K3: with no callout channel no call can go out, so nobody can answer one; the checklist still completes
   (fails on 41dbc95: the look and call cycle repeated forever). */
test('cut-off under ?callouts=0: no call can be answered, so he is on his own (#916)', () => {
  const w = world('&callouts=0');
  alone(w);
  order(w, w.far, 'formation', { x: 0, z: 40 });
  assert.ok(rec(w, w.far).unreachable, 'fixture: an order he could not hear');
  const at = tick(w, [w.far], 10, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.ok(at != null, 'he works out that he is alone');
  assert.equal(w.PR.view(w.far, w.b).fallBack.cause, 'cut-off');
});

/* Kiro K5: the unreached man keeps his controller tasking on the squad's decision tick (fails on 41dbc95: Engagement
   refused every controller task for the whole squad). */
test('the unreached man keeps controller tasking through the retreat (#916)', () => {
  for (const q of ['', '&personalRetreat=0']) {
    const w = world(q),
      real = w.r.BattleTacticalController;
    w.r.BattleTacticalController = Object.assign(Object.create(real || null), { controls: () => true });
    w.q.state = 'retreat';
    const task = w.E.controllerCombat.start(w.far, w.b, 'watch');
    if (q) assert.equal(task, null, '?personalRetreat=0: the squad state refuses him a task');
    else assert.ok(task, 'he has not heard the retreat: he takes controller tasks');
  }
});
/* Kiro K5: in his own cover in the skills lab (his squad is just him), the squad state turning to retreat does not drop
   his cover claim while he has heard nothing (fails on 41dbc95: 19's coverLive dropped it on the decision tick). */
test('the unreached man keeps his cover claim through the retreat (#916)', () => {
  const { range } = require('./fixtures/soldier-skills-lab-fixture');
  for (const q of ['', '&personalRetreat=0']) {
    const w = range('labMode=soldier&labRole=sergeant' + q),
      man = w.sim.rosterOf('us')[0];
    w.lab.advance(30);
    assert.ok(w.root.BattleCoverPositions.current(man, w.sim), 'fixture: he holds a cover claim');
    man.squad.state = 'retreat';
    const kept = !!w.root.BattleCoverPositions.current(man, w.sim);
    if (q) assert.equal(kept, false, '?personalRetreat=0: the squad state drops his cover');
    else assert.equal(kept, true, 'he keeps his cover until the retreat reaches him');
  }
});
/* Kiro K6: under personal retreat a retreat on an unchanged key and point carries a different delivery signature, so
   Command Reception does not return the old formation envelope; off, the signature is the old one. */
test('a state-only retreat with an unchanged point is a new delivery (#916)', () => {
  const p = { x: 3, z: 7 };
  for (const q of ['', '&personalRetreat=0']) {
    const w = world(q),
      Q = w.r.BattleSquadStability,
      a = Q.deliverySignature('fireteam:a', p, 'formation', false),
      b = Q.deliverySignature('fireteam:a', p, 'retreat', true);
    if (q) assert.equal(a, b, '?personalRetreat=0: the old signature, action-blind');
    else assert.notEqual(a, b, 'the retreat is a new delivery');
  }
  /* And Command Reception does give him a new envelope for a new signature on the same key. */
  const w = world(),
    s = w.q.members[1],
    Q = w.r.BattleSquadStability;
  const env = (action, urgent) =>
    w.C.publish(w.q, w.b, 'movement', [s], {
      scope: 'soldier:' + s.id,
      action: action,
      signature: Q.deliverySignature('fireteam:a', p, action, urgent),
      reason: 'check',
      spatial: true,
      reference: 'point',
      point: p,
      data: { publishKey: 'fireteam:a', urgent: urgent, kind: action, missionVersion: 0 }
    });
  const first = env('formation', false);
  w.b.time = rec(w, s).adoptedAt + 0.01;
  w.q.state = 'retreat';
  const second = env('retreat', true);
  assert.notEqual(second && second.id, first && first.id, 'a new envelope');
  w.b.time = rec(w, s).adoptedAt + 0.01;
  assert.equal(w.PR.retreating(s, w.b), true, 'and he hears the retreat');
});

/* Q1/Q2 (Ivan, #916 round 2): the cut-off check starts when his squad is in retreat and he has not heard it,
   without an undeliverable order; and a seen withdrawal outside a squad retreat is not his to act on. */
test('cut-off in a squad retreat needs no undeliverable order (#916 Q1)', () => {
  for (const q of ['', '&personalRetreat=0']) {
    const w = world(q);
    alone(w);
    w.q.state = 'retreat';
    w.b.time += 3;
    w.PR.update(w.far, w.b);
    assert.ok(!(w.PR.view(w.far, w.b) || {}).fallBack, 'fixture: no order ever failed, so nothing yet');
    const at = tick(w, [w.far], 12, 0.05, () => w.PR.fallingBack(w.far, w.b));
    if (q) assert.equal(at, null, '?personalRetreat=0: the squad-state read does not notice');
    else assert.ok(at != null, 'he works out that he is alone');
  }
});
test('a seen withdrawal sends him back only while his squad is in retreat (#916 Q2)', () => {
  for (const q of ['advance', 'retreat']) {
    const w = world();
    const mate = w.q.members[1];
    mate.root.position.x = 240;
    mate.root.position.z = 70;
    w.E.stateOf(mate).state = 'withdraw';
    w.far.root.rotation.y = 0;
    w.q.state = q;
    const at = tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
    if (q === 'advance') assert.equal(at, null, 'the squad is still advancing: not his call');
    else assert.ok(at != null, 'in the retreat, he takes it in');
  }
});

/* R1' (a), Ivan, #916 round 3: the squad's own retreat movement on him (16's survival publication, e.g. remnant
   extraction, which bypasses Command Reception) is the retreat reaching him. The resolver already walks him home on it,
   so Engagement withdraws him and he reads as retreating (fails on 0614e7b: he walked home in a fight stance and
   never entered withdraw; 92/124 never withdrew offline). */
test('a squad survival movement on him counts as the retreat reaching him (#916 R1a)', () => {
  const w = world();
  w.q.state = 'retreat';
  assert.equal(w.PR.retreating(w.far, w.b), false, 'fixture: he has heard nothing');
  w.far._survivalMovementKey = 'controller:squadCommand-7';
  assert.equal(w.PR.retreating(w.far, w.b), true, 'the squad retreat movement reaches him');
  w.E.updateSoldier(w.far, w.b);
  assert.equal(w.E.stateOf(w.far).state, 'withdraw', 'Engagement withdraws him');
  /* Not in a squad retreat, a survival key alone is not a retreat (his own fall-back is read separately). */
  w.q.state = 'engaged';
  assert.equal(w.PR.retreating(w.far, w.b), false);
});

/* S3 cleanup (b2, Ivan #863 B1a-B4, ?survivalReception=0): a remnant of the leader, one man beside him and one far
   man no link reaches, extracting home under the controller. */
function remnant(search) {
  const w = world(search);
  H.startBattle(w.r, w.b);
  w.near = w.q.members[1];
  w.q.members.forEach((m, i) => {
    if (i > 1 && m !== w.far) m.dead = true;
  });
  w.near.root.position.x = 5;
  w.near.root.position.z = 5;
  w.far.root.position.x = 240;
  w.far.root.position.z = 40;
  w.q.safePoint = { x: 30, z: 20 }; // a field safe point, short of base
  w.q.state = w.q.commandPhase = 'retreat';
  w.home = w.r.SquadAI.extractionHome(w.q);
  return w;
}
/* Squad Leader every 0.15 s, the personal retreat owner every 0.05 s; the first time each man is sent home. */
function extract(w, seconds) {
  const t0 = w.b.time,
    first = {};
  for (let i = 0; w.b.time < t0 + seconds - 1e-9; i++) {
    w.b.time = +(w.b.time + 0.05).toFixed(3);
    if (i % 3 === 0) w.r.SquadAI.updateSquad(w.q, w.b);
    for (const s of [w.near, w.far]) {
      w.PR.update(s, w.b);
      const r = w.R.resolve(s, w.b);
      if (r && r.kind === 'retreat' && first[s.id] == null) first[s.id] = +(w.b.time - t0).toFixed(2);
    }
  }
  return first;
}
test('b2: a reachable remnant man hears the extraction before he goes; off, he goes on the first tick', () => {
  const on = remnant(''),
    t = extract(on, 20);
  assert.equal(on.r.SquadAI.isExtractionToHome(on.q), true, 'fixture: the remnant is extracting');
  assert.ok(t[on.near.id] > 0.5, 'he goes once he has heard it (' + t[on.near.id] + ' s)');
  assert.equal(rec(on, on.near).action, 'retreat', 'through Command Reception, as a retreat');
  assert.equal(on.near._survivalMovementKey, null, 'no direct survival commit');
  assert.equal(on.PR.retreating(on.near, on.b), true);
  const off = remnant('&survivalReception=0'),
    u = extract(off, 2);
  assert.ok(u[off.near.id] <= 0.06, '?survivalReception=0: the direct commit sends him at once');
  assert.match(String(off.near._survivalMovementKey), /^controller:/);
});
test('b2 B1a: the unreachable remnant man works out he is alone and falls back to the extraction home', () => {
  const w = remnant('');
  /* The side's front-line rear is the extraction home here, not the squad's base. */
  w.q._frontLineRear = { x: 10, z: -120 };
  w.home = w.r.SquadAI.extractionHome(w.q);
  assert.notDeepEqual(w.home, w.q.baseHome, 'fixture: extraction home is not the base');
  const t = extract(w, 20);
  assert.ok(rec(w, w.far).unreachable, 'fixture: no link reaches him');
  const v = w.PR.view(w.far, w.b);
  assert.equal(v.fallBack && v.fallBack.cause, 'cut-off', 'his own checklist, not the decision tick');
  assert.ok(t[w.far.id] > 0.3, 'after a look and an unanswered call (' + t[w.far.id] + ' s)');
  assert.deepEqual(v.fallBack.point, w.home, 'to the extraction home, not the field safe point');
});
test('b2 B3: a fall-back that has arrived ends, and the survival key clears', () => {
  const w = remnant('');
  extract(w, 3);
  assert.equal(w.PR.fallingBack(w.far, w.b), true, 'fixture: falling back');
  assert.equal(w.far._survivalMovementKey, 'personal-fall-back');
  w.far.root.position.x = w.home.x + 1;
  w.far.root.position.z = w.home.z + 1;
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'arrived');
  assert.equal(w.PR.telemetry(w.b)['ended:arrived'], 1);
  assert.equal(w.far._survivalMovementKey, null, 'he waits for orders');
});
/* Kiro #917: arrival must be a stable state. On 11dfde8 a lone survivor placed at the extraction home started a cut-off
   fall-back 27 times in 20 s, ending each one on arrival. Here: a lone remnant man (1) at the home, and (2) far out,
   who falls back once and arrives; then 30 s more of ticks. At most one fall-back each, and he waits there. */
test('b2 B3: after arriving he waits for orders; the cut-off cycle does not restart (#917)', () => {
  for (const atHome of [true, false]) {
    const w = remnant('');
    w.q.members.forEach(m => {
      if (m !== w.far) m.dead = true;
    });
    if (atHome) {
      w.far.root.position.x = w.home.x;
      w.far.root.position.z = w.home.z;
    }
    let arrived = false;
    for (let i = 0; i < 800; i++) {
      w.b.time = +(w.b.time + 0.05).toFixed(3);
      w.PR.update(w.far, w.b);
      /* Once he falls back, put him at the point a few seconds later, as his walk would. */
      if (!arrived && w.PR.fallingBack(w.far, w.b) && w.b.time > 5) {
        const p = w.PR.fallBackPoint(w.far, w.b);
        w.far.root.position.x = p.x + 0.5;
        w.far.root.position.z = p.z;
        arrived = true;
      }
    }
    const t = w.PR.telemetry(w.b);
    const starts = (t['cut-off'] || 0) + (t['seen-withdraw'] || 0);
    if (atHome)
      assert.equal(starts, 0, 'already at the extraction home: no fall-back (' + JSON.stringify(t) + ')');
    else assert.equal(starts, 1, 'one fall-back, then he waits (' + JSON.stringify(t) + ')');
    assert.equal(w.PR.fallingBack(w.far, w.b), false, 'he is not falling back at the end');
    assert.ok(w.PR.view(w.far, w.b).arrived, 'he waits where he arrived');
    assert.equal(w.far._survivalMovementKey || null, null, 'no survival key while he waits');
  }
});
test('b2: the remnant with an unreachable man still gets home and reaches at-base (reconstitution can follow)', () => {
  const w = remnant('');
  w.q.inContact = false;
  let atBase = null;
  H.run(w.r, w.b, 300, b => {
    if (atBase == null && w.q._assembly && w.q._assembly.phase === 'at-base') atBase = b.time;
  });
  assert.ok(atBase != null, 'the squad reaches at-base');
  assert.ok(
    Math.hypot(w.far.root.position.x - w.home.x, w.far.root.position.z - w.home.z) <= 20,
    'the far man is home'
  );
});
/* ?survivalReception=0 equals main 8a9130fd on this remnant extraction (positions, Engagement state and order key of
   every man, squad state and assembly phase, each second for 120 s). Produced from an 8a9130fd worktree. */
test('b2: ?survivalReception=0 remnant extraction equals main 8a9130fd', () => {
  function snapshot(search) {
    H.resetIds();
    const r = H.bootstrap({ search: '?stressAct=0' + search, controller: true });
    const b = H.makeBattle(r, { seed: 57 });
    const q = H.addSquad(r, b, {
      id: 'us-0',
      faction: 'us',
      x: 0,
      z: 0,
      objective: { x: 0, z: 120 },
      facing: 0
    });
    Object.assign(q, { home: { x: 0, z: -150 }, baseHome: { x: 0, z: -150 } });
    H.startBattle(r, b);
    const far = q.members[q.members.length - 1];
    q.members.forEach((m, i) => {
      if (i > 1 && m !== far) m.dead = true;
    });
    far.root.position.x = 240;
    far.root.position.z = 40;
    q.safePoint = { x: 30, z: 20 };
    q.state = q.commandPhase = 'retreat';
    const frames = [];
    let next = 0;
    H.run(r, b, 120, () => {
      if (b.time + 1e-9 < next) return;
      next += 1;
      frames.push([
        q.state,
        q._assembly && q._assembly.phase,
        q.members.map(s => [
          s.dead ? 1 : 0,
          +s.root.position.x.toFixed(3),
          +s.root.position.z.toFixed(3),
          s.eng && s.eng.state,
          s._fireteamPublishKey || null
        ])
      ]);
    });
    return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
  }
  const main = '713d5dc9b9e18eb6c3fdbe9b0deec4c0100a7294b4e53292d49b223c2c994b26';
  assert.equal(snapshot('&survivalReception=0'), main, '?survivalReception=0 equals main');
  assert.equal(snapshot('&personalRetreat=0'), main, '?personalRetreat=0 equals main');
  assert.notEqual(snapshot(''), main, 'the default arm differs');
});

test('FR-013: the fall-back goes through 16 as his own survival movement to the known point', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.far._survivalMovementKey, 'personal-fall-back');
  assert.deepEqual(
    { x: w.far._fireteamDestination.x, z: w.far._fireteamDestination.z },
    w.PR.fallBackPoint(w.far, w.b)
  );
  const pick = w.R.resolve(w.far, w.b);
  assert.equal(pick.kind, 'retreat');
  assert.deepEqual({ x: pick.point.x, z: pick.point.z }, w.PR.fallBackPoint(w.far, w.b));
});

test('one movement owner: a squad retreat movement on him blocks and ends his own fall-back (#916)', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.E.stateOf(mate).state = 'withdraw';
  w.far._survivalMovementKey = 'controller:squadCommand-9'; // 16 already walks him back on the squad's retreat
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'no fall-back over a squad survival movement');
  w.far._survivalMovementKey = null;
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), true);
  w.far._survivalMovementKey = 'controller:squadCommand-12'; // the squad's retreat reaches him mid fall-back
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'his fall-back yields to it');
  assert.equal(w.PR.telemetry(w.b)['ended:squad retreat movement'], 1);
});

test('the Squad Leader does not carry his earlier controller order over his fall-back (#916, mini-meeting 002)', () => {
  const w = world();
  const Q = w.r.BattleSquadStability;
  w.q.safePoint = { x: 0, z: -40 };
  /* He hears and adopts a controller move beside his leader, then is far out on it. */
  w.far.root.position.x = 3;
  w.far.root.position.z = 3;
  const P = { x: 240, z: 40 };
  Q.controllerMovement.publish(w.q, w.b, w.far, P, 'move-1');
  w.b.time = rec(w, w.far).adoptedAt + 0.05;
  Q.controllerMovement.publish(w.q, w.b, w.far, P, 'move-1');
  assert.equal(w.far._fireteamPublishKey, 'controller:move-1', 'fixture: adopted');
  w.PR.update(w.far, w.b);
  w.far.root.position.x = 240;
  w.far.root.position.z = 40;
  w.far.root.rotation.y = 0;
  const mate = w.q.members[1];
  /* He is out of every link: an order addressed to him comes back unreachable, so his cut-off check runs. */
  order(w, w.far, 'formation', { x: 240, z: 40 });
  assert.ok(rec(w, w.far).unreachable, 'fixture: the order cannot reach him');
  tick(w, [w.far], 12, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.view(w.far, w.b).fallBack.cause, 'cut-off', 'fixture: he found himself alone');
  assert.equal(w.far._fireteamPublishKey, 'personal-fall-back', 'fixture: falling back');
  /* The Squad Leader's tick carries his stored controller order (as the controller's squads get each tick). */
  w.r.BattleTacticalController = {
    dispatch: (b, q, kind) => kind === 'squadCommand' && q === w.q,
    controls: (b, q) => q === w.q
  };
  w.r.SquadAI.updateSquad(w.q, w.b);
  assert.equal(w.far._fireteamPublishKey, 'personal-fall-back', 'his fall-back holds');
  assert.deepEqual({ x: w.far.orderDestination.x, z: w.far.orderDestination.z }, { x: 0, z: -40 });
  /* He rejoins: back within voice range of his mates, his fall-back ends (FR-014). */
  w.far.root.position.x = 10;
  w.far.root.position.z = 5;
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'back with his squad, the fall-back ends');
});

test('an order he adopts outranks a withdrawal he already knew of; a later one still counts (#916)', () => {
  const w = world();
  w.q.state = 'retreat';
  const mate = w.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w.far.root.rotation.y = 0;
  w.E.stateOf(mate).state = 'withdraw';
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), true, 'fixture: falls back on the mate he saw');
  w.q.state = 'engaged';
  /* An order reaches him (his adopted view moves on), with the same mate still in sight pulling back. */
  const real = w.C.adoptedView;
  w.C.adoptedView = (s, b, kind, scope) =>
    s === w.far && scope === 'soldier:' + w.far.id
      ? { envelopeId: 'env-new', point: { x: 240, z: 60 } }
      : real(s, b, kind, scope);
  w.PR.update(w.far, w.b);
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'the adopted order ends it');
  tick(w, [w.far], 5, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), false, 'the withdrawal he knew of does not send him back again');
  /* The mate stops, then pulls back again later, in a squad retreat: that is news, and he takes it in. */
  w.q.state = 'retreat';
  w.E.stateOf(mate).state = 'alert';
  w.PR.update(w.far, w.b);
  w.E.stateOf(mate).state = 'withdraw';
  tick(w, [w.far], 3, 0.05, () => w.PR.fallingBack(w.far, w.b));
  assert.equal(w.PR.fallingBack(w.far, w.b), true, 'a withdrawal after the order still counts');
});

/* #916 first-contact CI: a man's fall-back and 16's squad retreat publication wrote orderDestination in turn
   (module 36 writer-ping-pong). Same fight as T024 with module 36 tracing: seeds 2 and 9 raised it. */
function conflicts(seed) {
  H.resetIds();
  const fs = require('node:fs'),
    path = require('node:path');
  const r = H.bootstrap({ search: '?strategicInterception=0', controller: true });
  new Function(
    'window',
    'globalThis',
    'console',
    fs.readFileSync(path.join(H.REPO, 'battle/modules/36-order-provenance.js'), 'utf8')
  )(r, r, { log() {}, warn() {} });
  const b = H.makeBattle(r, { seed });
  H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 140 }, facing: 0, seed });
  H.addSquad(r, b, {
    id: 'ge-0',
    faction: 'ge',
    x: 6,
    z: 120,
    objective: { x: 0, z: 0 },
    facing: Math.PI,
    seed: seed + 1
  });
  r.__battle__ = b;
  r.BattleOrderProvenance.instrument(b);
  H.startBattle(r, b);
  H.run(r, b, 120, () => {});
  return {
    list: r.BattleOrderProvenance.conflicts(b),
    tel: r.BattlePersonalRetreat.telemetry(b),
    events: r.BattleOrderProvenance.events(b)
  };
}
/* #916 first-contact (mini-meeting-676-002, half): 18b decides inside Engagement's per-soldier update, so his
   fall-back's destination writes were attributed to Engagement, and fall-back then the next controller order read
   as A > B > A writer ping-pong. The publication is 16's and is attributed to it (fails on 7948689). */
test('his fall-back is written as Squad Command, its one publisher (#916)', () => {
  const c = conflicts(2);
  assert.ok((c.tel['seen-withdraw'] || 0) > 0, 'fixture: seed 2 reaches a fall-back');
  const fb = c.events.filter(
    e =>
      (e.field === 'orderDestination' || e.field === '_fireteamDestination') && /fall-back/.test(e.site || '')
  );
  const engagement = c.events.filter(
    e =>
      (e.field === 'orderDestination' || e.field === '_fireteamDestination') &&
      e.owner === 'engagement' &&
      /updateSoldier/.test(e.site || '')
  );
  assert.deepEqual(
    engagement.map(e => e.field + '@' + e.time),
    [],
    'no destination write is attributed to Engagement'
  );
  assert.ok(fb.length > 0, 'his fall-back writes his destination');
  assert.ok(
    fb.every(e => e.owner === 'squad-stability'),
    'owner ' + [...new Set(fb.map(e => e.owner))]
  );
});
test('no writer conflict between his fall-back and the squad retreat in a fight (#916)', () => {
  let fellBack = 0;
  for (const seed of [2, 9]) {
    const c = conflicts(seed);
    assert.deepEqual(
      c.list.map(x => x.kind + ' ' + x.field + ' ' + x.owners.join('>')),
      [],
      'seed ' + seed
    );
    fellBack += c.tel['seen-withdraw'] || 0;
  }
  assert.ok(fellBack > 0, 'the fights still reach a fall-back');
});

test('?personalRetreat=0 keeps the squad-state reads (the old behavior)', () => {
  const w = world('&personalRetreat=0');
  assert.equal(w.PR.enabled(), false);
  assert.equal(hold(w, w.far).kind, 'hold');
  w.q.state = 'retreat';
  assert.equal(w.R.resolve(w.far, w.b).kind, 'retreat', 'resolver reads the squad state');
  const w2 = world('&personalRetreat=0');
  w2.q.state = 'retreat';
  w2.E.updateSoldier(w2.far, w2.b);
  assert.equal(w2.E.stateOf(w2.far).state, 'withdraw', 'Engagement reads the squad state');
  const w3 = world('&personalRetreat=0');
  assert.equal(hold(w3, w3.far).kind, 'hold');
  w3.q.commandPhase = 'regroup';
  assert.equal(w3.R.resolve(w3.far, w3.b).kind, 'regroup', 'resolver reads the squad phase');
  const mate = w3.q.members[1];
  mate.root.position.x = 240;
  mate.root.position.z = 70;
  w3.E.stateOf(mate).state = 'withdraw';
  tick(w3, [w3.far], 3);
  assert.equal(w3.PR.view(w3.far, w3.b), null, 'the owner records nothing');
});

/* T024: a same-seed meeting fight, both squads controlled, 150 s, sampled every second. Seeds 23 and 57 retreat
   (162 and 292 squad-retreat ticks). The hashes were taken on main 9eba5a58; PRINT_PERSONAL_RETREAT_SNAPSHOT=1
   prints this tree's. The default (flag on) differs on both, which shows the fight reaches the readers. */
function fight(search, seed) {
  H.resetIds();
  const r = H.bootstrap({ search: search, controller: true });
  const b = H.makeBattle(r, { seed });
  const us = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 140 },
    facing: 0,
    seed
  });
  const ge = H.addSquad(r, b, {
    id: 'ge-0',
    faction: 'ge',
    x: 6,
    z: 120,
    objective: { x: 0, z: 0 },
    facing: Math.PI,
    seed: seed + 1
  });
  H.startBattle(r, b);
  const frames = [];
  let next = 0;
  H.run(r, b, 150, () => {
    if (b.time + 1e-9 < next) return;
    next += 1;
    frames.push(
      [us, ge].map(q => [
        q.state,
        q.commandPhase,
        q.members.map(s => [
          s.dead ? 1 : 0,
          +s.root.position.x.toFixed(3),
          +s.root.position.z.toFixed(3),
          s.eng && s.eng.state
        ])
      ])
    );
  });
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
test('?personalRetreat=0 fights equal main 9eba5a58 on the same seeds (T024)', () => {
  const expected = {
    23: '6c8bd917558a8126b126de66e258347dfe7e406833b5521a5d114072938f101f',
    57: '0e250d57d91caa28b5e55b6568364c536009ab8595d4b3403dd11aac275090dd'
  };
  for (const seed of [23, 57]) {
    const off = fight('?strategicInterception=0&personalRetreat=0', seed);
    if (process.env.PRINT_PERSONAL_RETREAT_SNAPSHOT) log('seed ' + seed + ' off ' + off);
    assert.equal(off, expected[seed], 'seed ' + seed + ' off equals main');
  }
  /* The feature acts: on fights where a fall-back happens (seeds 2 and 9, as in the writer-conflict sweep) the default
     arm differs from the off arm. Seeds 23 and 57 now match main on the sampled state too: since round 3 a squad
     survival movement counts as the retreat reaching him, so his sampled state there is the old one. */
  for (const seed of [2, 9])
    assert.notEqual(
      fight('?strategicInterception=0', seed),
      fight('?strategicInterception=0&personalRetreat=0', seed),
      'seed ' + seed + ': the default arm differs from the off arm'
    );
});

console.log('retreat-reception-gap-check: ' + n + ' passed (personal retreat contract)');
