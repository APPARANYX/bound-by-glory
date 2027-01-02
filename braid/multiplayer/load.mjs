// A single private loopback room only. This is a socket and simulation check,
// with scripted controls and synthetic voice. It cannot measure human playability.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { deliveryWindow } from './load-window.mjs';
import { fixedWindow, tickBoundary } from './tick-boundary.mjs';
import { start } from './server.mjs';
import { assignedSnapshot, decode } from './public/snapshot.mjs';

const volley = process.argv.includes('--volley');
const total = Number(process.argv[2] ?? 400),
  seconds = Number(process.argv[3] ?? 10);
assert.ok(Number.isInteger(total) && total >= 1 && total <= 400);
assert.ok(Number.isInteger(seconds) && seconds >= 2 && seconds <= 300);
const personal = process.argv.includes('--personal');
const wideControl = process.argv.includes('--wide-control');
const fixed = process.argv.includes('--fixed');
const window = fixedWindow(process.argv.slice(4), { fixed, personal, wideControl }, seconds);
const boundary = window && tickBoundary();
const mapArgs = process.argv.slice(4).filter(arg => arg.startsWith('--size='));
assert.ok(mapArgs.length <= 1, 'Choose one map size');
const size = mapArgs.length ? Number(mapArgs[0].slice(7)) : 500;
let samples,
  delivery,
  latestInputEvidence,
  draining = false;
const game = await start({
  port: 0,
  size,
  g8Visibility: personal,
  wideControl,
  measureInputs: true,
  onSample: sample => {
    latestInputEvidence = sample.inputEvidence;
    samples?.push(sample);
    boundary?.observe(sample.inputEvidence);
  }
});
const codec = game.status().snapshotVersion === 2 && assignedSnapshot([2], game.status().size);
const clients = [],
  ids = new Set(),
  sides = [0, 0];
let voices = 0,
  lost = 0,
  radioLeaks = 0,
  bytes = 0,
  controls = 0,
  seq = 0;
let clock, speak, interval;

const target = game.address.replace('http:', 'ws:') + '/battle';

function connect(i) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target, { origin: game.address, handshakeTimeout: 5000 });
    const c = { ws, team: i % 2 };
    clients.push(c);
    ws.binaryType = 'arraybuffer';
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'join', snapshotVersions: [1, 2], team: c.team ? 'ge' : 'us' }))
    );
    ws.on('error', reject);
    ws.on('close', () => {
      lost++;
      reject(new Error('Socket closed before deployment'));
    });
    ws.on('message', (data, binary) => {
      if (!binary) {
        const m = JSON.parse(data);
        if (m.type === 'error') reject(new Error(m.message));
        if (m.type === 'seat') {
          ids.add(m.id);
          sides[m.team]++;
          c.seat = m;
          resolve();
        }
        return;
      }
      const packet = new Uint8Array(data);
      if (!draining) bytes += packet.length;
      if (packet[0] === 0x56) {
        if (draining) return;
        voices++;
        if (packet[1] === 2 && (c.team !== 0 || c.seat.squad !== 1 || i === 0)) radioLeaks++;
        return;
      }
      const now = performance.now();
      // Decode every client’s own view to steer it upfield until contact.
      const frame = codec ? codec.decode(data) : decode(data);
      if (codec) {
        assert.equal(frame.round, c.seat.round);
        assert.equal(frame.assignment, c.seat.assignment);
        assert.equal(frame.id, c.seat.id);
      }
      const tick = Math.round(frame.time * 10);
      if (c.tick !== undefined) assert.ok(tick > c.tick);
      c.tick = tick;
      delivery?.receive(i, tick, now, packet.length);
      if (draining) return;
      const me = frame.bodies.find(m => m.id === c.seat.id);
      assert.ok(me);
      c.start ??= me;
      if (Math.abs(me.z - c.start.z) > 0.5) c.moved = true;
      if (me.flash) c.fired = true;
      c.me = me;
      c.enemy = frame.bodies.find(m => m.side !== c.team && !m.downed);
    });
  });
}
function percentile(values, ratio) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return Math.round(sorted[Math.floor((sorted.length - 1) * ratio)] * 10) / 10;
}
try {
  for (let i = 0; i < total; i += 40) {
    await Promise.all(Array.from({ length: Math.min(40, total - i) }, (_, j) => connect(i + j)));
  }
  assert.equal(ids.size, total);
  assert.deepEqual(sides, [Math.ceil(total / 2), Math.floor(total / 2)]);
  if (window) {
    const start = await boundary.wait(window.warmupTicks, Math.max(30000, window.warmupTicks * 1000));
    assert.equal(latestInputEvidence?.round, start.round);
    assert.equal(latestInputEvidence?.tick, start.tick);
    assert.equal(Math.round(game.status().time * 10), start.tick);
    assert.ok(
      clients.every(c => c.me),
      'Not all seats received a view before the warm-up boundary'
    );
  } else await sleep(400);
  const begin = game.status().time;
  const inputPrefix = latestInputEvidence ?? null;
  const startTime = performance.now();
  delivery = deliveryWindow(Math.round(begin * 10), total);
  bytes = voices = 0;
  const skipped = game.status().skipped;
  samples = [];
  clock = setInterval(() => {
    seq++;
    for (const c of clients) {
      if (c.ws.readyState !== WebSocket.OPEN || !c.me?.alive || c.me.downed) continue;
      const dir = c.team ? -1 : 1;
      // Fixed requests ignore new information. Network scheduling and
      // the actual acceptance tick still need independent verification.
      if (fixed) {
        c.ws.send(JSON.stringify({ type: 'input', seq, x: 0, z: dir, aim: c.team ? Math.PI : 0, stance: 0 }));
        controls++;
        continue;
      }
      const aim = c.enemy ? Math.atan2(c.enemy.x - c.me.x, c.enemy.z - c.me.z) : c.team ? Math.PI : 0;
      const fire = !!c.enemy || (volley && seq % 50 < 5);
      c.ws.send(
        JSON.stringify({
          type: 'input',
          seq,
          x: 0,
          z: c.enemy ? 0 : dir,
          aim,
          stance: 0,
          fire,
          steady: !!c.enemy,
          sprint: !fire
        })
      );
      controls++;
    }
  }, 80);
  const radio = Buffer.alloc(321, 0xff),
    local = Buffer.alloc(321, 0xff);
  radio[0] = 2;
  local[0] = 1;
  speak = setInterval(() => {
    for (let i = 0; i < total; i += 32) {
      const ws = clients[i].ws;
      if (ws.readyState === WebSocket.OPEN) ws.send(i === 0 ? radio : local);
    }
  }, 20);
  console.log(
    'Joined',
    total,
    'clients on seed 7. Sampling for',
    window ? window.requestedTicks + ' host ticks' : seconds + ' seconds'
  );
  interval = setInterval(
    () =>
      console.log(
        'Live',
        game.status().time,
        's, fighting',
        game.status().alive,
        'step',
        game.status().stepMs,
        'ms'
      ),
    15000
  );
  if (window) {
    const target = window.warmupTicks + window.requestedTicks;
    const finish = await boundary.wait(target, Math.max(30000, seconds * 2000));
    assert.equal(latestInputEvidence?.round, finish.round);
    assert.equal(latestInputEvidence?.tick, target);
    assert.equal(Math.round(game.status().time * 10), target);
  } else await sleep(seconds * 1000);
  const elapsed = (performance.now() - startTime) / 1000;
  const end = game.status();
  // Freeze host and wall-clock counters before draining the last socket writes.
  // Any later tick belongs to the next window, even if a seat missed the last one.
  const measured = samples;
  samples = undefined;
  draining = true;
  clearInterval(clock);
  clearInterval(speak);
  clearInterval(interval);
  delivery.close(Math.round(end.time * 10));
  const drainStart = performance.now();
  const drainLimitMs = 1000;
  while (delivery.pending() && performance.now() - drainStart < drainLimitMs) await sleep(5);
  const drainMs = performance.now() - drainStart;
  const { gaps } = delivery;
  const delivered = delivery.summary();
  const frames = delivered.byClient.map(c => c.frames);
  const times = measured.map(sample => sample.elapsed);
  const peak = key => measured.reduce((n, s) => Math.max(n, s[key]), 0);
  const sum = key => measured.reduce((n, s) => n + s[key], 0);
  const result = {
    mode: personal ? 'personal' : wideControl ? 'wide control' : 'legacy',
    fixed,
    sizeMetres: end.size,
    seed: end.seed,
    simulationSamples: measured.length,
    ...(window ? { windowMode: 'fixed-ticks', ...window } : {}),
    inputEvidence: {
      before: inputPrefix,
      after: measured.at(-1)?.inputEvidence ?? null,
      // One entry per measured host tick. Only compare paired runs with
      // matching windows and history digests, and review the actual setup.
      selected: measured.reduce((n, sample) => n + (sample.inputEvidence?.selected ?? 0), 0),
      digestP95Ms: percentile(
        measured.map(sample => sample.inputEvidenceMs),
        0.95
      )
    },
    gapSamples: gaps.length,
    framesAllocated: sum('frames'),
    frameBytesAllocated: sum('allocatedBytes'),
    ...delivered,
    drainLimitMs,
    drainMs,
    workerHeapPeak: peak('heapUsed'),
    workerBuffersPeak: peak('arrayBuffers'),
    workerHeapEnd: measured.at(-1)?.heapUsed,
    workerBuffersEnd: measured.at(-1)?.arrayBuffers,
    clientMaxGapP95Ms: percentile(
      delivered.byClient.map(c => c.maxGapMs).filter(ms => ms !== null),
      0.95
    ),
    volley,
    clients: ids.size,
    bySide: sides,
    aiSeats: 400 - total,
    seconds: +elapsed.toFixed(2),
    simSeconds: +(end.time - begin).toFixed(1),
    stepsPerSecond: +(((end.time - begin) * 10) / elapsed).toFixed(2),
    minFrames: Math.min(...frames),
    maxFrames: Math.max(...frames),
    stepP95Ms: percentile(times, 0.95),
    gapP95Ms: percentile(gaps, 0.95),
    gapMaxMs: percentile(gaps, 1),
    controls,
    moved: clients.filter(c => c.moved).length,
    fired: clients.filter(c => c.fired).length,
    fighting: end.alive,
    downstreamMbps: +((8 * bytes) / elapsed / 1e6).toFixed(2),
    syntheticTalkers: Math.ceil(total / 32),
    deliveredVoiceFrames: voices,
    radioLeaks,
    lost,
    skipped: end.skipped - skipped
  };
  console.log(JSON.stringify(result, null, 2));
  assert.ok(measured.length && gaps.length);
  assert.equal(result.simulationSamples, delivered.lastTick - delivered.firstTick + 1);
  if (window) {
    assert.equal(delivered.firstTick, window.warmupTicks + 1);
    assert.equal(delivered.lastTick, window.warmupTicks + window.requestedTicks);
    assert.equal(result.simulationSamples, window.requestedTicks);
  }
  assert.equal(result.inputEvidence.before?.tick ?? 0, delivered.firstTick - 1);
  assert.equal(result.inputEvidence.after?.tick, delivered.lastTick);
  assert.ok(measured.every(s => s.inputEvidence?.round === result.inputEvidence.after.round));
  if (inputPrefix) assert.equal(inputPrefix.round, result.inputEvidence.after.round);
  assert.equal(result.framesAllocated, result.framesExpected);
  assert.equal(result.missingTicks, 0);
  assert.equal(result.frameBytesReceived, result.frameBytesAllocated);
  assert.equal(result.skipped, 0);
  assert.equal(lost, 0);
  assert.equal(radioLeaks, 0);
  assert.ok(result.minFrames > 0 && result.moved > 0);
  if (total >= 3) assert.ok(voices > 0);
} finally {
  clearInterval(clock);
  clearInterval(speak);
  clearInterval(interval);
  for (const c of clients) c.ws.terminate();
  await game.close();
}
