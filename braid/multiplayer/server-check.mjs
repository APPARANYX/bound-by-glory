import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';
import { start } from './server.mjs';
import { decode } from './public/snapshot.mjs';

// Supply a test certificate with a 127.0.0.1 SAN to also run the network checks over TLS.
const tls = process.env.TEST_CERT
  ? { cert: readFileSync(process.env.TEST_CERT), key: readFileSync(process.env.TEST_KEY) }
  : undefined;
const code = randomBytes(18).toString('base64url');
await assert.rejects(start({ host: '0.0.0.0', port: 0 }), /BRAID_ORIGIN/);
await assert.rejects(start({ origin: 'http://example.org', code, port: 0 }), /HTTPS/);
await assert.rejects(start({ host: '0.0.0.0', origin: 'https://example.org', code, port: 0 }), /TLS/);
const game = await start({ port: 0, code, tls, squads: 2, duration: 4 });
const address = game.address;
const url = address.replace(/^http/, 'ws') + '/battle';
const sockets = [];
const options = { origin: address, ca: tls?.cert };
async function waitFor(check, label) {
  const deadline = performance.now() + 5000;
  while (!check()) {
    if (performance.now() > deadline) throw new Error('Timeout: ' + label);
    await sleep(10);
  }
}
async function open(team, token = code, squad) {
  const ws = new WebSocket(url, options);
  sockets.push(ws);
  const peer = { ws, audio: [], messages: [], frames: [] };
  ws.binaryType = 'arraybuffer';
  ws.on('message', (buf, binary) => {
    if (!binary) peer.messages.push(JSON.parse(buf));
    else if (new Uint8Array(buf)[0] === 0x56) peer.audio.push(new Uint8Array(buf));
    else peer.frames.push(decode(buf));
  });
  await once(ws, 'open');
  ws.send(JSON.stringify({ type: 'join', team, code: token, squad }));
  await waitFor(() => peer.messages.some(m => ['seat', 'error'].includes(m.type)), 'join');
  return peer;
}

try {
  if (!tls) {
    const status = await (await fetch(address + '/status')).json();
    assert.equal(status.locked, true);
    assert.equal(status.capacity, 32);
    assert.ok(!JSON.stringify(status).includes(code));
    for (const file of [
      '/',
      '/client.js',
      '/style.css',
      '/voice.js',
      '/capture.js',
      '/snapshot.mjs',
      '/braid/terrain.js',
      '/braid/terrain-art.js',
      '/braid/sprites.js',
      '/braid/atlas.js',
      '/sprites/rifleman/atlas.json',
      '/sprites/rifleman/us/aim.webp?v=2',
      '/sprites/terrain/terrain-normandy.webp'
    ]) {
      const res = await fetch(address + file);
      assert.equal(res.status, 200, file);
      await res.arrayBuffer();
    }
    for (const file of ['/.env', '/server.mjs', '/braid/world.js', '/sprites/%2e%2e%2f.env']) {
      assert.equal((await fetch(address + file)).status, 404);
    }
  }
  const foreign = new WebSocket(url, { ...options, origin: 'https://another.example' });
  const [err] = await once(foreign, 'error');
  assert.match(err.message, /403/);
  const bad = await open('us', 'incorrect');
  assert.equal(bad.messages[0].type, 'error');
  assert.equal(game.status().players, 0);
  const invalid = await open('us', code, 3);
  assert.equal(invalid.messages[0].type, 'error');
  const a = await open('us'),
    b = await open('us'),
    enemy = await open('ge');
  assert.equal(a.messages[0].type, 'welcome');
  const seat = a.messages[1];
  const other = await open('us', code, 2);
  assert.equal(other.messages[1].squad, 2);
  await waitFor(() => other.frames.length > 0, 'second squad');
  assert.equal(seat.team, 0);
  assert.equal(seat.squad, b.messages[1].squad);
  assert.notEqual(seat.id, b.messages[1].id);
  assert.equal(enemy.messages[1].team, 1);
  await waitFor(() => enemy.frames.length && b.frames.length && a.frames.length, 'first tick');
  const own = f => f.bodies.find(m => m.id === seat.id);
  const before = own(a.frames.at(-1));
  assert.ok(!a.frames.at(-1).bodies.some(m => m.side === 1));
  const input = { type: 'input', seq: 1, x: 0, z: 1, aim: 0, stance: 1, steady: true };
  a.ws.send(JSON.stringify(input));
  const frame = Buffer.alloc(321, 0xff);
  for (const mode of [1, 2]) {
    frame[0] = mode;
    a.ws.send(Buffer.from(frame));
  }
  await waitFor(() => b.audio.length === 2 && own(a.frames.at(-1)).z > before.z, 'speech and movement');
  assert.deepEqual(
    b.audio.map(v => v[1]),
    [1, 2]
  );
  assert.equal(b.audio[1][4], 255);
  assert.ok(b.audio[0][4] < 255 && b.audio[0][4] > 0);
  assert.equal(enemy.audio.length + a.audio.length, 0);
  assert.equal(other.audio.length, 0);
  other.ws.close();
  assert.equal(own(a.frames.at(-1)).stance, 'crouch');
  await waitFor(() => own(b.frames.at(-1))?.z > before.z, 'ally sees movement');
  const closed = once(a.ws, 'close');
  a.ws.send(JSON.stringify({ ...input, seq: 2, hp: 9999 }));
  assert.equal((await closed)[0], 1008);
  await waitFor(() => game.status().players === 2, 'release');
  const replacement = await open('us');
  assert.equal(replacement.messages[1].id, seat.id);
  await waitFor(() => replacement.messages.some(m => m.type === 'end'), 'winner');
  await waitFor(() => game.status().players === 0 && game.status().time === 0, 'round reset');
  console.log(
    'BRAID',
    tls ? 'HTTPS/WSS' : 'HTTP/WS',
    'passed admission, two-way player state, voice, release and new round'
  );
} finally {
  for (const ws of sockets) ws.terminate();
  await game.close();
}
