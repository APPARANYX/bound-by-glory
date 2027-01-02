// Synthetic host ticks and snapshot receipts only; no room load is launched.
import assert from 'node:assert/strict';
import { fixedWindow, tickBoundary } from './tick-boundary.mjs';
import { deliveryWindow } from './load-window.mjs';
import { inputEvidence } from './input-evidence.mjs';
import { Room } from './room.mjs';

const flags = { fixed: true, personal: true, wideControl: false };
assert.equal(fixedWindow([], flags, 90), null);
assert.deepEqual(fixedWindow(['--warmup-ticks=40'], flags, 90), {
  warmupTicks: 40,
  requestedTicks: 900
});
assert.deepEqual(fixedWindow(['--warmup-ticks=2'], { ...flags, personal: false, wideControl: true }, 2), {
  warmupTicks: 2,
  requestedTicks: 20
});
for (const args of [
  ['--warmup-ticks'],
  ['--warmup-ticks=0'],
  ['--warmup-ticks=1'],
  ['--warmup-ticks=601'],
  ['--warmup-ticks=1.5'],
  ['--warmup-ticks=NaN'],
  ['--warmup-ticks=40', '--warmup-ticks=40']
])
  assert.throws(() => fixedWindow(args, flags, 90), /warm-up|warmup/i);
for (const options of [
  { ...flags, fixed: false },
  { ...flags, wideControl: true },
  { ...flags, personal: false }
])
  assert.throws(() => fixedWindow(['--warmup-ticks=40'], options, 90), /assigned mode/);

const edge = tickBoundary();
const begin = edge.wait(3, 1000);
edge.observe({ round: 1, tick: 1 });
edge.observe({ round: 1, tick: 2 });
edge.observe({ round: 1, tick: 3 });
assert.deepEqual(await begin, { round: 1, tick: 3 });
// A join finishing exactly on the boundary may also request it.
assert.deepEqual(await edge.wait(3, 1000), { round: 1, tick: 3 });
const delivery = deliveryWindow(3, 2);
delivery.receive(0, 3, 1, 99); // late warm-up
const end = edge.wait(5, 1000);
edge.observe({ round: 1, tick: 4 });
delivery.receive(0, 4, 100, 11);
delivery.receive(1, 4, 101, 12);
edge.observe({ round: 1, tick: 5 });
const finish = await end;
assert.deepEqual(finish, { round: 1, tick: 5 });
delivery.close(finish.tick);
delivery.receive(0, 5, 200, 13);
delivery.receive(0, 6, 300, 99); // post-window
assert.equal(delivery.pending(), true);
delivery.receive(1, 5, 301, 14);
assert.equal(delivery.pending(), false);
const summary = delivery.summary();
assert.equal(summary.firstTick, 4);
assert.equal(summary.lastTick, 5);
assert.equal(summary.framesExpected, 4);
assert.equal(summary.missingTicks, 0);
assert.equal(summary.frameBytesReceived, 50);
await assert.rejects(edge.wait(4, 1000), /missed/i);
await assert.rejects(edge.wait(6, 1000), /missed/i);

for (const broken of [
  [{ round: 1, tick: 2 }],
  [
    { round: 1, tick: 1 },
    { round: 2, tick: 2 }
  ],
  [
    { round: 1, tick: 1 },
    { round: 1, tick: 1 }
  ],
  [
    { round: 1, tick: 1 },
    { round: 1, tick: 3 }
  ],
  [{ round: undefined, tick: 1 }],
  [null]
]) {
  const tracker = tickBoundary();
  const result = tracker.wait(3, 1000);
  for (const sample of broken) tracker.observe(sample);
  await assert.rejects(result, /non-contiguous/i);
  await assert.rejects(tracker.wait(4, 1000), /non-contiguous/i);
}
const idle = tickBoundary();
await assert.rejects(idle.wait(1, 1), /timed out/i);
idle.observe({ round: 1, tick: 1 });
await assert.rejects(idle.wait(1, 1000), /timed out/i);
const pending = tickBoundary();
await assert.rejects(pending.wait(0, 1000), /invalid/i);
const waiting = pending.wait(1, 1000);
await assert.rejects(pending.wait(2, 1000), /pending/i);
pending.observe({ round: 1, tick: 1 });
await waiting;
// Real room samples, without sockets or a timed load: each mode must select
// the same host edges and count only frames from the measured interval.
const results = [];
for (const options of [{ wideControl: true }, { g8Visibility: true }]) {
  const room = new Room({ squads: 1, seed: 7, ...options });
  const history = inputEvidence(1);
  const tracker = tickBoundary();
  assert.ok(room.deploy(0, 'us'));
  assert.ok(room.deploy(1, 'ge'));
  function sample(tick) {
    const frame = room.tick(tick * 100, history.record);
    const digest = history.finish(Math.round(frame.state.time * 10));
    tracker.observe(digest);
    return { frame, digest };
  }
  const warm = tracker.wait(2, 1000);
  sample(1);
  const prefix = sample(2).digest;
  const first = await warm;
  assert.equal(first.tick, prefix.tick);
  const receipts = deliveryWindow(first.tick, 2);
  const finish = tracker.wait(5, 1000);
  let bytes = 0,
    last;
  for (let tick = 3; tick <= 5; tick++) {
    const { frame, digest } = sample(tick);
    last = digest;
    if (tick === 5) receipts.close((await finish).tick);
    for (const { key, bytes: packet } of frame.frames) {
      receipts.receive(key, tick, tick * 100, packet.byteLength);
      bytes += packet.byteLength;
    }
  }
  const row = receipts.summary();
  assert.equal(row.firstTick, 3);
  assert.equal(row.lastTick, 5);
  assert.equal(row.framesExpected, 6);
  assert.equal(row.missingTicks, 0);
  assert.equal(row.frameBytesReceived, bytes);
  results.push({ prefix, last });
}
assert.deepEqual(...results);
console.log(
  'Fixed host window passed: options, exact edges, drain, missed/malformed/gapped ticks, round, timeout and two offline room modes'
);
