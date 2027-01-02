// Optional Node rendering smoke. Requires Node 22.15+ and npm ci in tools/defold.
// Real client, Room, codec, terrain tiles and procedural soldier fallback. DOM,
// network and frame timing are test doubles. Device, atlas and headset QA remain separate.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { Room } from './room.mjs';

const require = createRequire(new URL('../../tools/defold/package.json', import.meta.url));
const { createCanvas } = require('@napi-rs/canvas');
const room = new Room({ squads: 2 });
const html = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');
const fields = new Map();
for (const [, id] of html.matchAll(/id="([^"]+)"/g)) {
  assert.ok(!fields.has(id), 'duplicate HTML id ' + id);
  fields.set(id, {
    style: { removeProperty() {}, setProperty() {} },
    classList: { add() {}, toggle() {}, remove() {} },
    setAttribute() {},
    setPointerCapture() {}
  });
}
function field(id) {
  assert.ok(fields.has(id), 'missing HTML id ' + id);
  return fields.get(id);
}
field('join').elements = { team: { value: 'auto' } };
field('code').value = '';
Object.assign(field('view'), { clientWidth: 1250, clientHeight: 750 });
for (const [id, w, h] of [
  ['view', 1, 1],
  ['map', 500, 500],
  ['plan', 720, 500]
]) {
  fields.set(id, Object.assign(createCanvas(w, h), field(id)));
}
field('map').hidden = true;
const listen = new EventTarget();
const outgoing = [];
let socket, draw, transmit;
class Socket {
  static OPEN = 1;
  constructor(url) {
    assert.equal(url.href, 'ws://localhost:8787/battle');
    this.readyState = Socket.OPEN;
    this.bufferedAmount = 0;
    socket = this;
  }
  send(data) {
    outgoing.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
  receive(data) {
    this.onmessage({ data: data instanceof ArrayBuffer ? data : JSON.stringify(data) });
  }
}
Object.assign(globalThis, {
  document: Object.assign(new EventTarget(), {
    getElementById: field,
    createElement: () => createCanvas(1, 1)
  }),
  window: listen,
  location: new URL('http://localhost:8787/'),
  history: { replaceState() {} },
  WebSocket: Socket,
  requestAnimationFrame(fn) {
    draw = fn;
  },
  setInterval(fn, ms) {
    if (ms < 350) transmit = fn;
  },
  async fetch(url) {
    // Atlas requests deliberately find no sheets. Exercise the fallback.
    if (url !== '/status') return { ok: false };
    return { ok: true, json: () => ({ ...room.info, ...room.status() }) };
  }
});

// The four same-origin UMD renderers must take their ES module branch here too.
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('/braid/')) return next(specifier, context);
    return {
      url: new URL('../' + specifier.slice('/braid/'.length) + '?client', import.meta.url).href,
      format: 'module',
      shortCircuit: true
    };
  }
});
await import('./public/client.js');
await new Promise(resolve => setImmediate(resolve));
assert.equal(field('joinButton').disabled, false);
await field('join').onsubmit({ preventDefault() {} });
await socket.onopen();
const request = outgoing.shift();
assert.equal(request.type, 'join');
const seat = room.deploy('client', request.team);
socket.receive({ type: 'welcome', team: seat.team, ...room.info, ...room.terrain });
socket.receive({ type: 'seat', ...seat });
function tick(now) {
  socket.receive(room.tick(now).frames[0].bytes);
  draw(performance.now());
  assert.equal(field('field').hidden, false, field('notice').textContent);
  assert.equal(field('lobby').hidden, true);
}
function key(code) {
  listen.dispatchEvent(Object.assign(new Event('keydown'), { code }));
}
tick(0);
assert.match(field('unit').textContent, /Squad 1/);
assert.equal(field('view').getContext('2d').getImageData(625, 375, 1, 1).data[3], 255);
assert.equal(field('local').disabled, true);
assert.equal(field('radio').disabled, true);
key('KeyM');
assert.equal(field('map').hidden, false);
const point = room.info.objectives[1];
assert.ok(
  field('map')
    .getContext('2d')
    .getImageData(point.x - 10, 500 - point.z - 10, 20, 20)
    .data.some((v, i) => i % 4 === 3 && v > 100)
);
field('map').onclick();
assert.equal(field('map').hidden, true);
key('KeyW');
key('ShiftLeft');
const soldier = room.seats.get('client').body;
const start = soldier.z;
for (let i = 1; i <= 4; i++) {
  transmit();
  const p = outgoing.shift();
  assert.ok(p.sprint && p.z === 1 && p.x === 0);
  assert.ok(room.input('client', p, i * 100));
  tick(i * 100);
}
assert.ok(soldier.z > start);
const pointer = { pointerId: 1, pointerType: 'mouse', clientX: 900, clientY: 375, buttons: 1 };
field('view').onpointerdown(pointer);
transmit();
const shot = outgoing.shift();
assert.ok(shot.fire && Math.abs(shot.aim - Math.PI / 2) < 1e-6);
listen.dispatchEvent(new Event('blur'));
const stop = outgoing.shift();
assert.ok(!stop.fire && !stop.sprint && !stop.x && !stop.z);

soldier.downed = true;
soldier.hp = 14;
room.world.rt.signal(soldier.idx, 'incapacitated');
tick(500);
assert.equal(field('casualty').hidden, false);
field('deploy').onclick();
assert.equal(outgoing.shift().type, 'deploy');
const substitute = room.deploy('client');
assert.notEqual(substitute.id, seat.id);
socket.receive({ type: 'seat', ...substitute });
tick(600);
assert.equal(field('casualty').hidden, true);
socket.receive({ type: 'end', winner: 'us' });
assert.equal(field('field').hidden, true);
assert.equal(socket.readyState, 3);
assert.match(field('notice').textContent, /US Army wins/);
console.log(
  'Client smoke passed: lobby, Room frames, native canvas, map, movement, fire, blur, transfer and result.'
);

// T011. Reuse the real client and move to its assigned format on a new socket.
// Capture what was handed to the renderer, not internal visibility state.
const oldSocket = socket;
Object.defineProperty(performance, 'now', { value: () => 2000, configurable: true });
const scoped = new Room({ seed: 3, squads: 1, round: 7, g8Visibility: true });
await field('join').onsubmit({ preventDefault() {} });
await socket.onopen();
assert.deepEqual(outgoing.at(-1).snapshotVersions, [1, 2]);
const alpha = scoped.deploy('player', 'us'),
  beta = scoped.deploy('second', 'ge');
socket.receive({ type: 'welcome', team: alpha.team, ...scoped.info, ...scoped.terrain });
socket.receive({ type: 'seat', ...alpha });
const actor = scoped.seats.get('player').body;
const contact = scoped.seats.get('second').body;
function at(dx, dz) {
  scoped.world.rt.f.x[contact.idx] = contact.x = actor.x + dx;
  scoped.world.rt.f.z[contact.idx] = contact.z = actor.z + dz;
}
const calls = [];
const drawSprite = BraidSprites.draw;
BraidSprites.draw = (ctx, pose, ...args) => {
  calls.push({ ...pose });
  drawSprite(ctx, pose, ...args);
};
function paint(bytes, delay = 0) {
  calls.length = 0;
  if (bytes) socket.receive(bytes);
  draw(performance.now() + delay);
  assert.equal(socket.readyState, Socket.OPEN, field('notice').textContent);
  return calls.find(row => row.id === beta.id);
}
const blank = id => {
  const canvas = field(id);
  return !canvas
    .getContext('2d')
    .getImageData(0, 0, canvas.width, canvas.height)
    .data.some(x => x);
};
at(0, 9);
const startFrame = scoped.tick(0);
const visible = startFrame.frames[0].bytes;
assert.ok(paint(visible));
key('KeyM');
assert.equal(field('map').hidden, false);
at(0, 200);
const gone = scoped.tick(100);
assert.equal(paint(gone.frames[0].bytes), undefined);
assert.equal(paint(visible), undefined);
assert.equal(paint(gone.frames[1].bytes), undefined);
const pointSeen = scoped.world.observationAt(actor).marks[0];
assert.ok(pointSeen);
const mapContext = field('map').getContext('2d');
const diamond = () =>
  mapContext
    .getImageData(Math.round(pointSeen.x) - 1, 500 - Math.round(pointSeen.z) - 7, 3, 3)
    .data.some((n, i) => i % 4 === 3 && n > 160);
assert.ok(diamond());
at(12, 6);
const back = scoped.tick(200).frames[0].bytes;
const reappeared = paint(back);
assert.ok(reappeared);
assert.equal(reappeared.x, reappeared.x0);
assert.equal(reappeared.step, 0);
assert.equal(diamond(), false);
at(2, 6);
scoped.tick(300); // lost packet
const skipped = scoped.tick(400).frames[0].bytes;
assert.equal(paint(skipped).step, 0);
assert.equal(paint(null, 300), undefined);
assert.ok(blank('view') && blank('map') && field('map').hidden);
assert.equal(paint(skipped), undefined);
assert.ok(blank('view'));
const fresh = scoped.tick(500).frames[0].bytes;
const wrongRound = fresh.slice(0);
new DataView(wrongRound).setUint32(22, 6, true);
assert.equal(paint(wrongRound), undefined);
assert.ok(blank('view'));
assert.equal(paint(fresh).step, 0);
actor.downed = true;
actor.hp = 14;
scoped.world.rt.signal(actor.idx, 'incapacitated');
assert.equal(paint(scoped.tick(600).frames[0].bytes), undefined);
assert.equal(field('casualty').hidden, false);
const nextSeat = scoped.deploy('player');
socket.receive({ type: 'seat', ...nextSeat });
assert.ok(blank('view') && blank('map'));
socket.receive({ type: 'seat', ...alpha });
const late = fresh.slice(0);
new DataView(late).setUint32(1, 8, true);
oldSocket.receive(late);
assert.equal(paint(late), undefined);
assert.ok(blank('view'));
paint(scoped.tick(700).frames.find(f => f.key === 'player').bytes);
assert.ok(calls.some(row => row.id === nextSeat.id));
socket.receive({ type: 'end', winner: 'draw' });
assert.ok(blank('view') && blank('map'));
console.log('Assigned canvas passed: map, gaps, stale frames, stall, transfer, former socket and reset');
