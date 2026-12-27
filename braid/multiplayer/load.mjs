// A single private loopback room only. This is a socket and simulation check,
// with scripted controls and synthetic voice. It cannot measure human playability.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { start } from './server.mjs';
import { decode } from './public/snapshot.mjs';

const volley = process.argv.includes('--volley');
const total = Number(process.argv[2] ?? 400),
  seconds = Number(process.argv[3] ?? 10);
assert.ok(Number.isInteger(total) && total >= 1 && total <= 400);
assert.ok(Number.isInteger(seconds) && seconds >= 2 && seconds <= 300);
const game = await start({ port: 0 });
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
const times = [],
  gaps = [];
const target = game.address.replace('http:', 'ws:') + '/battle';

function connect(i) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target, { origin: game.address, handshakeTimeout: 5000 });
    const c = { ws, frames: 0, team: i % 2 };
    clients.push(c);
    ws.binaryType = 'arraybuffer';
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', team: c.team ? 'ge' : 'us' })));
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
      bytes += packet.length;
      if (packet[0] === 0x56) {
        voices++;
        if (packet[1] === 2 && (c.team !== 0 || c.seat.squad !== 1 || i === 0)) radioLeaks++;
        return;
      }
      const now = performance.now();
      c.frames++;
      if (i === 0) {
        if (c.last) gaps.push(now - c.last);
        c.last = now;
        times.push(game.status().stepMs);
      }
      // Decode every client’s own view to steer it upfield until contact.
      const frame = decode(data);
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
  const sorted = values.slice().sort((a, b) => a - b);
  return Math.round(sorted[Math.floor((sorted.length - 1) * ratio)] * 10) / 10;
}
try {
  for (let i = 0; i < total; i += 40) {
    await Promise.all(Array.from({ length: Math.min(40, total - i) }, (_, j) => connect(i + j)));
  }
  assert.equal(ids.size, total);
  assert.deepEqual(sides, [Math.ceil(total / 2), Math.floor(total / 2)]);
  await sleep(400);
  const begin = game.status().time;
  const startTime = performance.now();
  const baseline = clients.map(c => c.frames);
  bytes = voices = 0;
  times.length = gaps.length = 0;
  clock = setInterval(() => {
    seq++;
    for (const c of clients) {
      if (c.ws.readyState !== WebSocket.OPEN || !c.me?.alive || c.me.downed) continue;
      const dir = c.team ? -1 : 1;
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
  console.log('Joined', total, 'clients on seed 7. Sampling for', seconds, 'seconds');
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
  await sleep(seconds * 1000);
  const elapsed = (performance.now() - startTime) / 1000;
  const end = game.status();
  const frames = clients.map((c, i) => c.frames - baseline[i]);
  const result = {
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
    skipped: end.skipped
  };
  console.log(JSON.stringify(result, null, 2));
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
