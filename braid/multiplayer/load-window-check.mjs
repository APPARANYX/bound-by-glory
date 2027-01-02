// Spec 027 T013. Fixed receipts and three offline room ticks per mode. No load launch.
import assert from 'node:assert/strict';
import { deliveryWindow } from './load-window.mjs';
import { Room } from './room.mjs';
import { assignedSnapshot, decode } from './public/snapshot.mjs';

// The host advances three ticks after warm-up. A delayed warm-up frame
// must not fill a missing first slot, nor can a later tick fill the tail.
const run = deliveryWindow(10, 5);
run.receive(0, 10, 10, 150);
for (const seat of [0, 1, 2, 3]) {
  if (seat !== 1) run.receive(seat, 11, 100, 12);
  if (seat !== 2) run.receive(seat, 12, 210, 13);
}
run.close(13);
assert.equal(run.pending(), true);
for (const seat of [0, 1, 2]) run.receive(seat, 13, 350, 14);
run.receive(3, 14, 440, 99);
const summary = run.summary();
assert.equal(summary.framesExpected, 15);
assert.equal(summary.framesReceived, 9);
assert.equal(summary.missingTicks, 6);
assert.deepEqual(
  summary.byClient.map(c => c.missing),
  [0, 1, 1, 1, 3]
);
assert.deepEqual(
  summary.byClient.map(c => c.bytes),
  [39, 27, 26, 25, 0]
);
assert.deepEqual(
  summary.byClient.map(c => c.maxGapMs),
  [140, 140, 250, 110, null]
);
assert.equal(summary.frameBytesReceived, 117);
assert.equal(run.gaps.length, 5);

const clean = deliveryWindow(100, 2);
clean.receive(0, 101, 0, 10);
clean.receive(1, 101, 1, 11);
clean.receive(0, 102, 100, 20);
clean.close(102);
assert.equal(clean.pending(), true);
clean.receive(1, 102, 105, 21);
assert.equal(clean.pending(), false);
const complete = clean.summary();
assert.equal(complete.missingTicks, 0);
assert.equal(complete.framesReceived, 4);
assert.equal(complete.frameBytesReceived, 62);
clean.receive(0, 103, 200, 99);
assert.deepEqual(clean.summary(), complete);

const bad = deliveryWindow(10, 1);
bad.receive(0, 12, 10, 1);
assert.throws(() => bad.receive(0, 12, 20, 1), /order/);
assert.throws(() => bad.receive(0, 11, 30, 1), /order/);
assert.throws(() => bad.close(11), /outside/);
assert.throws(() => deliveryWindow(10, 1).close(10), /empty/);

// Match receipts with the worker's allocation units for all three codecs.
for (const options of [{}, { wideControl: true }, { g8Visibility: true }]) {
  const room = new Room({ squads: 1, seed: 7, ...options });
  const read = room.shared ? assignedSnapshot([2], room.info.size).decode : decode;
  assert.ok(room.deploy(0, 'us'));
  assert.ok(room.deploy(1, 'ge'));
  const warm = room.tick(0);
  const view = deliveryWindow(Math.round(warm.state.time * 10), 2);
  let allocated = 0;
  for (let i = 1; i <= 3; i++) {
    const step = room.tick(i * 100);
    if (i === 3) view.close(Math.round(step.state.time * 10));
    for (const { key, bytes } of step.frames) {
      allocated += bytes.byteLength;
      view.receive(key, Math.round(read(bytes).time * 10), i * 100, bytes.byteLength);
    }
  }
  const receipts = view.summary();
  assert.equal(receipts.framesExpected, 6);
  assert.equal(receipts.missingTicks, 0);
  assert.equal(receipts.frameBytesReceived, allocated);
}
console.log(
  'Private delivery window passed: warm-up, tail, gaps, silent seat, order, drain and three room modes'
);
