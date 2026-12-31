// Deterministic packet and audio-graph checks. No sound device or browser is opened.
'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { routeVoice } = require('./voice.cjs');

function peer(id, team = 0, squad = 1, x = 0) {
  return {
    id,
    team,
    squad,
    x,
    z: 0,
    alive: true,
    inbox: [],
    sendVoice(frame) {
      this.inbox.push(frame);
    }
  };
}

function routeChecks() {
  const a = peer(321),
    b = peer(2, 0, 1, 500),
    c = peer(3, 0, 2, 7),
    d = peer(4, 1, 1, 28);
  const edge = peer(5, 1, 2, 35),
    down = peer(6),
    all = [a, b, c, d, edge, down];
  down.alive = false;
  const counts = () => all.map(p => p.inbox.length);
  const local = Buffer.alloc(321, 1),
    radio = Buffer.alloc(321, 2);
  for (const bad of [null, 'invalid', Buffer.alloc(320), Buffer.alloc(321, 3), Buffer.alloc(322, 2)]) {
    assert.equal(routeVoice(a, bad, all, 0), false);
  }
  assert.equal(routeVoice(a, local, all.values(), 0), true);
  assert.deepEqual(counts(), [0, 0, 1, 1, 0, 0]);
  assert.deepEqual([...c.inbox[0].subarray(0, 5)], [0x56, 1, 65, 1, 204]);
  assert.equal(d.inbox[0][4], 51);
  assert.ok(d.inbox[0].readUInt16LE(2) >= 65532);
  assert.deepEqual(c.inbox[0].subarray(5), local.subarray(1));
  routeVoice(a, radio, all, 20);
  assert.deepEqual(counts(), [0, 1, 1, 1, 0, 0]);
  assert.equal(b.inbox[0][4], 255);
  c.z = 50;
  d.alive = false;
  routeVoice(a, local, all, 40);
  a.alive = false;
  routeVoice(a, radio, all, 60);
  assert.deepEqual(counts(), [0, 1, 1, 1, 0, 0]);

  const listener = peer(0);
  const crowd = Array.from({ length: 399 }, (_, i) => peer(i + 1));
  for (const sender of crowd) routeVoice(sender, local, [listener], 0);
  assert.equal(listener.inbox.length, 3);
  for (const sender of crowd.slice(3)) routeVoice(sender, radio, [listener], 0);
  assert.equal(listener.inbox.length, 4);
  routeVoice(crowd[4], radio, [listener], 120);
  assert.equal(listener.inbox.length, 5);
  const burst = peer(22);
  for (let i = 0; i < 200; i++) routeVoice(burst, radio, [listener], 120);
  assert.equal(listener.inbox.length, 10);
  for (let ms = 121; ms <= 1120; ms++) routeVoice(burst, radio, [listener], ms);
  assert.equal(listener.inbox.length, 60);
}

// Feed the actual worklet and exercise message boundaries across a radio switch.
function worklet(rate) {
  let Capture;
  vm.runInNewContext(readFileSync(__dirname + '/public/capture.js', 'utf8'), {
    sampleRate: rate,
    Uint8Array,
    AudioWorkletProcessor: class {
      port = {};
    },
    registerProcessor(name, ctor) {
      Capture = ctor;
    }
  });
  return new Capture();
}

async function audioChecks() {
  const { createVoice } = await import('./public/voice.js');
  global.window = new EventTarget();
  global.document = new EventTarget();
  const played = [],
    sent = [],
    tracks = [];
  class AudioNode {
    frequency = {};
    connect(node) {
      this.target = node;
    }
    disconnect() {}
    start(time) {
      played.push(this);
    }
    stop() {
      this.stopped = true;
    }
  }
  global.AudioContext = class {
    currentTime = 1;
    state = 'running';
    audioWorklet = { addModule: async url => assert.equal(url, '/capture.js') };
    createBuffer() {
      const samples = new Float32Array(320);
      return { getChannelData: () => samples };
    }
    createDynamicsCompressor() {
      return new AudioNode();
    }
    createBiquadFilter() {
      return new AudioNode();
    }
    createMediaStreamSource() {
      return new AudioNode();
    }
    createBufferSource() {
      return new AudioNode();
    }
    close() {
      this.state = 'closed';
    }
  };
  let processor, queued;
  global.AudioWorkletNode = class extends AudioNode {
    constructor() {
      super();
      processor = worklet(44100);
      this.port = { postMessage: data => processor.port.onmessage({ data }), close() {} };
      processor.port.postMessage = data => {
        queued = () => this.port.onmessage?.({ data });
        queued();
      };
    }
  };
  const openMic = () => {
    const track = new AudioNode();
    tracks.push(track);
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  };
  const mediaDevices = { getUserMedia: async () => openMic() };
  Object.defineProperty(global, 'navigator', { value: { mediaDevices }, configurable: true });
  let state;
  const voice = createVoice({
    send: bytes => sent.push(bytes),
    onStatus: status => {
      state = status;
    }
  });
  const feed = (n, v) => processor.process([[new Float32Array(n).fill(v)]]);
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code }));
  await voice.listen();
  voice.setAlive(true);
  key('keydown', 'KeyV');
  assert.equal(tracks.length, 0);
  mediaDevices.getUserMedia = async () => {
    throw new Error('denied');
  };
  await voice.toggleMic();
  assert.equal(state.mic, false);
  assert.ok(state.error);
  mediaDevices.getUserMedia = async () => openMic();
  await voice.toggleMic();
  assert.equal(state.mic, true);
  assert.equal(state.error, '');
  assert.equal(tracks[0].enabled, false);
  feed(882, 1);
  assert.equal(sent.length, 0);
  key('keydown', 'KeyV');
  feed(882, 0.25);
  assert.equal(sent[0][0], 1);
  feed(441, 0.25);
  key('keydown', 'KeyB');
  queued(); // stale local packet must not cross the switch
  key('keyup', 'KeyV');
  feed(441, -0.5);
  assert.equal(sent.length, 1);
  feed(441, -0.5);
  key('keyup', 'KeyB');
  queued();
  assert.equal(sent.length, 2);
  assert.equal(sent[1][0], 2);
  assert.ok(sent[1].subarray(1).every(value => value === sent[1][1]));
  assert.equal(tracks[0].enabled, false);

  const a = peer(12),
    b = peer(15, 0, 1, 7);
  sent.forEach(packet => routeVoice(a, packet, [b]));
  b.inbox.forEach(packet => voice.receive(packet));
  assert.equal(played.length, 2);
  assert.ok(Math.abs(played[0].buffer.getChannelData()[0] - 0.2) < 0.01);
  assert.ok(Math.abs(played[1].buffer.getChannelData()[0] + 0.5) < 0.02);
  assert.equal(played[1].target.type, 'highpass');
  voice.toggleMute();
  voice.receive(b.inbox[0]);
  assert.equal(played.length, 2);
  assert.ok(played.every(sound => sound.stopped));
  voice.ptt('radio');
  window.dispatchEvent(new Event('blur'));
  assert.equal(tracks[0].enabled, false);
  voice.ptt('radio');
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(tracks[0].enabled, false);
  document.hidden = false;
  voice.ptt('local');
  voice.setAlive(false);
  assert.equal(tracks[0].enabled, false);
  feed(882, 1);
  assert.equal(sent.length, 2);
  await voice.toggleMic();
  assert.equal(tracks[0].stopped, true);

  // Closing while a permission prompt is pending cannot leave an open microphone.
  mediaDevices.getUserMedia = async () => {
    voice.close();
    return openMic();
  };
  await voice.toggleMic();
  assert.equal(tracks[1].stopped, true);
}

routeChecks();
audioChecks().then(() =>
  console.log('Voice checks passed: routes, limits, PTT, capture, decode and teardown')
);
