// Spec 027. Local transport integration only. No hosted or load result.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { start } from './server.mjs';
import { assignedSnapshot } from './public/snapshot.mjs';

async function waitFor(ready) {
  const limit = performance.now() + 5000;
  while (!ready()) {
    if (performance.now() > limit) throw Error('Timed out waiting for a room update');
    await sleep(10);
  }
}
const samples = [];
const game = await start({
  port: 0,
  seed: 3,
  squads: 1,
  g8Visibility: true,
  measureInputs: true,
  onSample: s => samples.push(s)
});
const sockets = [];
async function connect(team, snapshotVersions, host = game) {
  const wsUrl = host.address.replace(/^http/, 'ws') + '/battle';
  const ws = new WebSocket(wsUrl, { origin: host.address });
  sockets.push(ws);
  ws.binaryType = 'arraybuffer';
  const log = { ws, frames: [] };
  ws.on('message', (data, binary) => {
    if (!binary) {
      const message = JSON.parse(data);
      log[message.type] = message;
    } else log.frames.push(assignedSnapshot([2], log.welcome.size).decode(data));
  });
  await once(ws, 'open');
  ws.send(JSON.stringify({ type: 'join', team, snapshotVersions, g8Visibility: false }));
  await waitFor(() => log.error || log.frames.length);
  return log;
}
try {
  for (const versions of [undefined, [1], []]) {
    const old = await connect('us', versions);
    assert.match(old.error.message, /Incompatible/);
    assert.equal(old.seat, undefined);
    assert.equal(old.frames.length, 0);
  }
  const a = await connect('us', [2]),
    b = await connect('ge', [1, 2]);
  await waitFor(() => b.frames.length >= 2);
  assert.notEqual(a.seat.assignment, b.seat.assignment);
  for (const peer of [a, b]) {
    assert.equal(peer.welcome.snapshotVersion, 2);
    let tick = 0;
    for (const frame of peer.frames) {
      assert.equal(frame.round, peer.welcome.round);
      assert.equal(frame.assignment, peer.seat.assignment);
      assert.equal(frame.id, peer.seat.id);
      assert.equal(frame.inputEvidence, undefined);
      assert.ok(frame.tick > tick);
      tick = frame.tick;
    }
    peer.ws.close();
  }
  await waitFor(() => game.status().round > a.welcome.round);
  const c = await connect('us', [2]);
  assert.ok(c.seat.round > a.seat.round);
  assert.equal(c.frames[0].tick, 1);
  assert.deepEqual(c.frames[0].marks, []);
  assert.ok(samples.some(s => s.frames === 2 && s.allocatedBytes > 0 && s.heapUsed > 0 && s.elapsed >= 0));
  assert.equal(game.status().heapUsed, undefined);
  assert.equal(game.status().inputEvidence, undefined);
  assert.equal((await (await fetch(game.address + '/status')).json()).inputEvidence, undefined);
  assert.equal(c.welcome.inputEvidence, undefined);
  const firstRound = samples.filter(s => s.inputEvidence?.round === a.welcome.round);
  const secondRound = samples.filter(s => s.inputEvidence?.round === c.welcome.round);
  assert.ok(firstRound.length && secondRound.length);
  for (const round of [firstRound, secondRound]) {
    assert.equal(round[0].inputEvidence.tick, 1);
    for (const [i, sample] of round.entries()) {
      assert.equal(sample.inputEvidence.tick, i + 1);
      assert.equal(sample.inputEvidence.selected, 0);
      assert.match(sample.inputEvidence.historySha256, /^[a-f0-9]{64}$/);
      assert.ok(sample.inputEvidenceMs >= 0);
    }
  }
  assert.notEqual(firstRound[0].inputEvidence.historySha256, secondRound[0].inputEvidence.historySha256);
  console.log('Local selected-input evidence stayed private and restarted with the round');
  console.log(
    'Private sockets passed: incompatible clients declined, two independent assignments and clean reconnect'
  );
} finally {
  for (const ws of sockets) ws.terminate();
  await game.close();
}

await assert.rejects(start({ port: 0, wideControl: true }), /local diagnostic/);
await assert.rejects(start({ port: 0, measureInputs: true }), /local diagnostic/);
await assert.rejects(
  start({
    port: 0,
    measureInputs: true,
    onSample() {},
    origin: 'https://example.invalid',
    code: 'test-code-only'
  }),
  /local diagnostic/
);
await assert.rejects(
  start({ port: 0, g8Visibility: true, wideControl: true, onSample() {} }),
  /local diagnostic/
);
await assert.rejects(start({ port: 0, size: 5000 }), /assigned snapshot/);
await assert.rejects(start({ port: 0, size: 1234, g8Visibility: true }), /metres/);
for (const size of [2000, 5000]) {
  const large = await start({ port: 0, size, squads: 1, g8Visibility: true });
  try {
    const status = large.status();
    assert.equal(status.size, size);
    assert.equal(status.scenario, 'countryside');
    assert.equal(status.snapshotVersion, 2);
    const peer = await connect('ge', [2], large);
    assert.equal(peer.welcome.size, size);
    assert.equal(peer.welcome.objectives.length, 3);
    const self = peer.frames[0].bodies.find(m => m.id === peer.seat.id);
    assert.ok(self.x > 655.35 && self.z > 655.35 && self.x <= size && self.z <= size);
    console.log('Assigned WebSocket welcome and first pose passed at', size, 'm');
  } finally {
    await large.close();
  }
}
