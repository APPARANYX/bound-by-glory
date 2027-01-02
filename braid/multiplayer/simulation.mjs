import { parentPort, workerData } from 'node:worker_threads';
import { Room } from './room.mjs';
import { inputEvidence } from './input-evidence.mjs';

let room, timer, next, inputs;
let round = 0;
function reset() {
  clearTimeout(timer);
  room = new Room({ ...workerData, round: ++round });
  inputs = workerData.measureInputs ? inputEvidence(round) : undefined;
  parentPort.postMessage({ type: 'ready', info: room.info, terrain: room.terrain, state: room.status() });
}
function advance() {
  const start = performance.now();
  const tick = room.tick(start, inputs?.record);
  const elapsed = performance.now() - start;
  // Local harness only. Keep per-client data and memory off the wire.
  let sample;
  if (workerData.measuring) {
    const memory = process.memoryUsage();
    const evidenceStart = performance.now();
    const evidence = inputs?.finish(Math.round(tick.state.time * 10));
    const evidenceMs = performance.now() - evidenceStart;
    sample = {
      elapsed,
      heapUsed: memory.heapUsed,
      arrayBuffers: memory.arrayBuffers,
      frames: tick.frames.length,
      allocatedBytes: tick.frames.reduce((sum, f) => sum + f.bytes.byteLength, 0),
      ...(evidence ? { inputEvidence: evidence, inputEvidenceMs: evidenceMs } : {})
    };
  }
  parentPort.postMessage(
    { type: 'tick', ...tick, elapsed, sample },
    tick.frames.map(f => f.bytes)
  );
  if (tick.state.ended) return;
  // Keep up to two ticks of clock debt after an expensive frame. Yield for
  // controls and leave requests between steps, even while catching up.
  next = Math.max(next + 100, performance.now() - 200);
  timer = setTimeout(advance, Math.max(0, next - performance.now()));
}

parentPort.on('message', msg => {
  const { key, type } = msg;
  if (type === 'leave') {
    room.leave(key);
    if (!room.seats.size && (room.shared || room.world.time > 0)) reset();
    else if (!room.seats.size) clearTimeout(timer);
  } else if (type === 'inputs') {
    for (const [key, p, at] of msg.batch) room.input(key, p, at);
  } else if (type === 'join' || type === 'deploy') {
    const seat = type === 'deploy' && !room.seats.has(key) ? null : room.deploy(key, msg.team, msg.squad);
    parentPort.postMessage({ type, key, seat });
    if (seat && type === 'join' && room.seats.size === 1) {
      next = performance.now() + 100;
      timer = setTimeout(advance, 100);
    }
  }
});
reset();
