'use strict';
// Spec 027, T001/T002. World control at f2c25b2d. The AI receives rt.observe,
// Lab and Defold read visible for standing actors but separately query downed poses.
// Private #1399 uses visible and visibleDown. This check runs the World side only.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const setup = {
  scenario: 'meeting',
  seed: 3,
  squads: 2,
  perSquad: 3,
  care: true
};
function scene(options = {}, side = 0, pose = 'stand', down = false, player = false) {
  const world = createBattle({ ...setup, ...options });
  const { rt } = world;
  const [me, other] = world.bodyList(side, true);
  const [subject] = world.bodyList(1 - side, true);
  Object.assign(me, { x: 60, z: 30, heading: 0 });
  Object.assign(other, { x: 60, z: 30, heading: Math.PI });
  Object.assign(subject, { x: 80, z: 35, stance: pose, downed: down });
  if (player) assert.ok(rt.possess(me.idx));
  const ai = [],
    observe = rt.observe;
  rt.observe = function (i, o) {
    if (i === me.idx) ai.push(o.visible.map(r => r.sub));
    return observe.apply(this, arguments);
  };
  world.step();
  rt.observe = observe;
  assert.deepEqual(ai, [[...me.visible]]);
  return { world, me, other, subject, ai };
}
// Freeze the legacy discrepancy to distinguish a comparison from a rollout.
for (const side of [0, 1]) {
  for (const player of [false, true]) {
    const { me, subject } = scene({}, side, 'stand', false, player);
    assert.equal(me.visible.has(subject.idx), player);
    const equal = scene({ playerCone: false }, side, 'stand', false, player);
    assert.ok(!equal.me.visible.has(equal.subject.idx));
  }
}
console.log('Legacy controller difference reproduced on both sides. Equal-view control passed.');
const audit = { observerAudit: true };
function checkFrame(world, me) {
  const frame = world.observationAt(me);
  assert.equal(frame.at, world.time);
  assert.equal(frame.epoch, world.rt.epoch);
  assert.strictEqual(world.observationAt(me), frame);
  assert.ok(Object.isFrozen(frame) && Object.isFrozen(frame.observer));
  for (const [rows, indices] of [
    [frame.live, me.visible],
    [frame.downed, me.visibleDown]
  ]) {
    assert.ok(Object.isFrozen(rows));
    assert.deepEqual(
      rows.map(r => r.idx),
      [...(indices || [])]
    );
    for (const row of rows) assert.ok(Object.isFrozen(row) && Object.isFrozen(row.generation));
  }
  return frame;
}
for (const side of [0, 1])
  for (const pose of ['stand', 'crouch', 'prone'])
    for (const down of [false, true]) {
      const { world, me, other, subject } = scene(audit, side, pose, down, true);
      const frame = checkFrame(world, me);
      const rows = down ? frame.downed : frame.live;
      const known = rows.find(r => r.idx === subject.idx);
      assert.ok(known);
      assert.deepEqual([known.x, known.z], [80, 35]);
      const opposite = checkFrame(world, other);
      assert.notEqual(frame.observer, opposite.observer);
      assert.ok(![...opposite.live, ...opposite.downed].some(r => r.idx === subject.idx));
      subject.x += 9;
      assert.equal(known.x, 80);
      assert.throws(() => {
        known.x = 1;
      }, TypeError);
      assert.equal(world.observationAt({ ...me }), null);
      world.rt.release();
      assert.equal(world.observationAt(me), frame);
      world.step();
      assert.notEqual(world.observationAt(me), frame);
      assert.equal(world.observationAt(me).observer, frame.observer);
      me.downed = true;
      assert.equal(world.observationAt(me), null);
      world.rt.reset(3);
      assert.equal(world.observationAt(other), null);
    }
console.log('G8a direct and downed snapshots, controller handoff, tick, generation and epoch passed');
function capture(options) {
  const world = createBattle({ ...setup, ...options });
  const { rt } = world;
  const trace = [],
    orders = [],
    send = rt.send;
  if (options.observerAudit) assert.equal(world.observationAt(world.bodyList(0, true)[0]), null);
  else assert.ok(!('observationAt' in world));
  rt.send = function (from, to, kind, data) {
    if (kind === 'directive') orders.push(JSON.stringify([rt.t, from, to, data]));
    return send.apply(this, arguments);
  };
  for (let i = 0; i < 20; i++) {
    world.step();
    for (const m of world.bodyList(null, true)) {
      if (options.observerAudit && !m.downed) checkFrame(world, m);
      trace.push([m.idx, m.x, m.z, m.stance, [...(m.visible || [])], [...(m.visibleDown || [])]]);
    }
  }
  assert.ok(orders.length);
  return {
    trace,
    orders,
    summary: world.summary(),
    rng: rt.rng.s,
    radio: rt.radioRng.s
  };
}
const control = capture({});
assert.deepEqual(capture({ observerAudit: false }), control);
assert.deepEqual(capture(audit), control);
console.log('G8a comparison leaves poses, contacts, directives, summary and both random streams unchanged');

// Preserve a real solid-boundary control separately from vegetation profiles.
for (const side of [0, 1]) {
  const b = createBattle({ ...setup, ...audit });
  const m = b.bodyList(side, true)[0],
    subject = b.bodyList(1 - side, true)[0];
  Object.assign(m, { x: 60, z: 240, heading: 0 });
  Object.assign(subject, { x: 60, z: 260, stance: 'stand' });
  b.step();
  assert.ok(!checkFrame(b, m).live.some(row => row.idx === subject.idx));
  assert.ok(!m.visible.has(subject.idx));
}
console.log('G8a existing hedge boundary preserved on both sides');

// T006. Move the undisclosed actor between two different places. A historical
// record may contain just the earlier point and its simulation-time bounds.
function loss(x, down) {
  const f = scene(audit, 0, 'stand', false, true);
  const { world, me, subject } = f;
  assert.deepEqual(world.observationAt(me).marks, []);
  Object.assign(subject, { x, z: 460, downed: down });
  world.step();
  const frame = world.observationAt(me);
  assert.deepEqual(frame.marks, [{ x: 80, z: 35, observedAt: 0.1, expiresAt: 5.1 }]);
  assert.ok(Object.isFrozen(frame.marks) && Object.isFrozen(frame.marks[0]));
  assert.equal(world.observationAt(me), frame);
  assert.deepEqual(frame.live, []);
  return f;
}
const gone = loss(425, false),
  changed = loss(465, true);
const marks = f => f.world.observationAt(f.me).marks;
assert.deepEqual(marks(gone), marks(changed));
for (let i = 0; i < 48; i++) gone.world.step();
assert.equal(gone.world.time, 5);
assert.equal(marks(gone).length, 1);
gone.world.step();
assert.equal(gone.world.time, 5.1);
assert.deepEqual(marks(gone), []);
const relay = loss(420, false);
for (let i = 0; i < 19; i++) relay.world.step();
const runtime = relay.world.rt;
runtime.upsertTrack(relay.me.idx, relay.subject.idx, 440, 480, 0, 0, 0.9, require('./braid.js').SRC.told);
relay.world.step();
assert.deepEqual(marks(relay), []);
const lost = loss(415, false);
const { TRACKS, SRC } = require('./braid.js');
const tracks = lost.world.rt.tr;
const slot = tracks.sub.indexOf(lost.subject.idx, lost.me.idx * TRACKS);
assert.ok(slot >= 0 && slot < (lost.me.idx + 1) * TRACKS && tracks.src[slot] === SRC.seen);
tracks.conf[slot] = 0;
lost.world.step();
assert.deepEqual(marks(lost), []);
const again = loss(400, false);
Object.assign(again.subject, { x: again.me.x + 2, z: again.me.z + 2 });
again.world.step();
assert.deepEqual(marks(again), []);
assert.ok(again.world.observationAt(again.me).live.some(r => r.idx === again.subject.idx));
console.log(
  'G8a loss, hidden change, exact five-second expiry, relay, early memory loss and re-entry passed'
);
const downOnly = scene(audit, 1, 'prone', true, true);
Object.assign(downOnly.subject, { x: 430, z: 445 });
downOnly.world.step();
assert.deepEqual(marks(downOnly), []);
const unheard = loss(455, false);
const otherFrame = unheard.world.observationAt(unheard.other);
assert.deepEqual(otherFrame.marks, []);
const before = marks(unheard);
unheard.world.rt.release();
assert.strictEqual(marks(unheard), before);
unheard.world.rt.reset(3);
assert.equal(unheard.world.observationAt(unheard.me), null);
console.log('G8a no borrowed, downed-only or previous-round history passed');
