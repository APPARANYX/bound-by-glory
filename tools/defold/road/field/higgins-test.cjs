// Run the campaign factory with the optional installed battle.js as input.
'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { bundle, roleBooks } = require('../../live.cjs');
const read = file => fs.readFileSync(file, 'utf8');
function raw() {
  const sheets = [],
    atlases = {};
  for (const book of roleBooks) {
    const atlas = (atlases[book] = require('../../../../braid/sprites/' + book + '/atlas.json'));
    for (const side of ['us', 'ge'])
      for (const clip of Object.values(atlas.factions[side].clips)) sheets.push({ book, file: clip.file });
  }
  return bundle({ seed: 7 }, { sheets, atlases });
}
const stock = process.argv[2] ? read(process.argv[2]) : raw();
const source = require('./build.cjs')(stock);
const factory = vm.compileFunction(
  'return ' + source.replace('tick.paint = paint;', 'tick.world=b;tick.paint = paint;')
)();
function start(higgins = true, road = 1) {
  const tick = factory(
    JSON.stringify({ road, higgins, scenario: 'mission', worldMesh: false, destruction: true })
  );
  const b = tick.world;
  const packet = o => JSON.parse(tick(JSON.stringify(o)));
  const menu = (request = {}) => packet({ field: { side: 0, ...request } });
  const select = (i, j) => {
    const group = menu().groups[i];
    assert(menu({ group: group.id, id: group.men[j].id }).ok);
    return b.bodies[group.men[j].id];
  };
  const step = (pl = {}, plus = {}) =>
    packet({ pl: { ...pl, now: b.time * 1000 }, views: 2, packet: 2, ...plus });
  return { b, packet, menu, select, step };
}
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' != ' + b);
const view = {
  cx: 250,
  cz: 330,
  s: 6,
  rot: 0,
  ax: 512,
  ay: 307,
  x0: -307,
  y0: 0,
  x1: 1331,
  y1: 1024,
  reach: 260,
  pack: true
};
const { b, packet, menu, select, step } = start();
const men = b.bodyList(0);
assert.equal(men.length, 48);
assert.equal(b.terrain.features.filter(f => f.works === 'craft').length, 9);
assert.equal(new Set(men.map(m => m.squad)).size, 6);
assert(men.every(m => b.landing.has(m) && !m.aboard));
const starting = men.map(m => [m.x, m.z]);
const player = select(0, 0);
const frame = () => packet({ peek: true, views: 2, view, sound: { at: b.time, on: true } });
const hulls = f =>
  (f.fx.boat || [])
    .filter(rec => rec[0] === 3 && rec[1] === 'higgins')
    .reduce((n, a) => n + (a.length - 2) / 96, 0);
const initial = frame();
assert.equal(hulls(initial), 6);
assert.equal(initial.road.landing, 'riding');
assert.equal(b.time, 0);
assert.equal(menu().jobs.length, 1);
assert.deepEqual(initial.fx.boatShift, [60, 60]);
assert(!initial.fx.u.some(rec => rec[1] === 'higgins'));
let end = 60,
  samples = 0;
const hp = player.hp;
for (let i = 1; i <= 148; i++) {
  const f = step(i <= 4 ? { mx: -1 } : { mz: 1 }, {
    view: { ...view, keepSame: true, keepTraces: true },
    views: 6
  });
  const [from, to] = f.fx.boatShift;
  close(from, end);
  assert(to <= from && to >= 0);
  end = to;
  if (i === 1) assert.equal(hulls(f), 6);
  if (i === 2) assert(f.fx.sm.boat && !f.fx.boat);
  // Soldier 2 stays still on deck while the player moves. Its rendered
  // position relative to the hull must be constant through all seven views.
  for (const [k, v] of f.views.entries()) {
    const z = v.m.find(row => row[0] === 2)[3];
    close(z - (from + ((to - from) * k) / 6), starting[1][1] - 60);
    samples++;
  }
  const delta = men[1].z - starting[1][1];
  for (let j = 1; j < 48; j++) {
    const m = men[j];
    close(m.x, starting[j][0]);
    close(m.z - starting[j][1], delta);
    assert.equal(m.stance, 'stand');
    assert(!m.moving);
    assert(!m.travel);
  }
  if (i === 4) assert(player.x > starting[0][0] + 0.3);
  assert(player.z >= starting[0][1] + delta - 0.900001);
  assert.equal(f.road.landing, i < 140 ? 'riding' : 'lowering');
  assert(men.every(m => b.landing.has(m)));
}
close(end, 0);
console.log('M1 · hull and passenger synchronized through', samples, 'view samples');
close(men[1].z, starting[1][1] - 60);
close(player.z, starting[0][1] - 60.9);
const waitZ = player.z;
const foot = men.map((m, i) => starting[i][1] - 60 + 3.65 - 1.68 * Math.floor((i % 8) / 2) - 7.2);
function assertClear(group, controlled, ends) {
  const clearances = group.flatMap((m, i) => (m === controlled ? [] : [ends[i] - m.z]));
  const min = Math.min(...clearances);
  console.log('M1 · minimum AI clearance beyond ramp after 5 s:', min.toFixed(2), 'm');
  assert(min > 1, 'AI still blocking the ramp');
}
for (let i = 0; i < 50; i++) {
  assert.equal(step().road.landing, 'open');
  close(player.z, waitZ);
}
assertClear(men, player, foot);
assert.deepEqual(
  men.filter(m => b.landing.has(m)).map(m => m.id),
  [player.id]
);
for (let i = 0; i < 35; i++) {
  const z = player.z;
  step({ mz: 1 });
  assert(Math.abs(player.z - z) < 0.6);
}
assert(!b.landing.has(player));
assert.equal(men.filter(m => b.landing.has(m)).length, 0);
assert.equal(b.bodies[player.id], player);
assert.equal(b.rt.player, player.idx);
assert(player.z < waitZ - 2.65);
assert(player.hp <= hp);
assert.equal(frame().road.landing, undefined);
assert.equal(hulls(frame()), 6);
assert.equal(menu().jobs.length, 1);
console.log(
  'M1 · 48 native passengers · 60 m approach · 47 AI ashore while player waits · same player walked out'
);
const next = start(),
  a = next.select(2, 7);
const before = a.x;
for (let i = 0; i < 20; i++) next.step({ mx: -1 });
assert(a.x > before && a.x <= before + 0.361);
const x = a.x,
  z = a.z - next.b.bodyList(0)[0].z;
const other = next.select(5, 6);
const backStart = other.z - next.b.bodyList(0)[0].z;
for (let i = 0; i < 20; i++) next.step({ mz: -1 });
close(a.x, x);
close(a.z - next.b.bodyList(0)[0].z, z);
assert.equal(a.stance, 'stand');
close(other.z - next.b.bodyList(0)[0].z - backStart, 1.46);
assert.equal(next.b.rt.player, other.idx);
assert.equal(next.packet({ peek: true, views: 2, view, sound: { at: 4, on: true } }).sound.beach, 4);
assert.equal(next.packet({ peek: true, views: 2, view, sound: { at: 4, on: false } }).sound.beach, undefined);
const old = start(false);
assert(!old.b.landing && old.b.bodyList(0)[0].z < 310);
assert.equal(old.b.terrain.features.filter(f => f.works === 'craft').length, 15);
assert.equal(hulls(old.packet({ peek: true, views: 2, view })), 0);
assert(!start(true, 2).b.landing);
console.log('M1 · restart, rails, soldier transfer, sound flag, dry control and M2 isolation passed');
// A player can occupy a front file while everyone else goes around him.
const blocked = start(),
  front = blocked.select(3, 1);
const railX = front.x;
const hurt = blocked.b.bodyList(0)[2];
hurt.hp -= 1;
const woundedHp = hurt.hp;
for (let i = 0; i < 210; i++) blocked.step();
close(front.x, railX);
assertClear(blocked.b.bodyList(0).slice(0, 8), front, foot);
assert.deepEqual(
  blocked.b
    .bodyList(0)
    .filter(m => blocked.b.landing.has(m))
    .map(m => m.id),
  [front.id]
);
assert.equal(hurt.hp, woundedHp);
assert.equal(hurt, blocked.b.bodyList(0)[2]);
console.log('M1 · occupied front file clears and a passenger keeps their HP');

// Exercise actual page synthesis, including pause, duplicate frames, reset
// and the ramp transient. No browser or speakers are required.
function checkAudio() {
  const blocks = [],
    active = new Set();
  class AudioContext {
    state = 'running';
    destination = {};
    currentTime = 0;
    createBuffer(n, count, hz) {
      assert.equal(n, 2);
      assert.equal(hz, 24000);
      const channels = Array.from({ length: n }, () => new Float32Array(count));
      return { getChannelData: i => channels[i] };
    }
    createBufferSource() {
      return {
        connect() {},
        disconnect() {},
        start() {
          blocks.push(this.buffer);
          active.add(this);
        },
        stop() {
          active.delete(this);
        }
      };
    }
  }
  const window = { AudioContext, addEventListener() {} };
  const init = vm.runInNewContext(read(require.resolve('../../page-sound.js')), { window });
  assert.equal(init(true, false), 'ready');
  const audio = window.__braidSound;
  for (let i = 1; i <= 177; i++) {
    audio.beach(i / 10);
    audio.beach(i / 10);
  }
  assert.equal(blocks.length, 177);
  const peak = i => Math.max(...blocks[i].getChannelData(0).map(Math.abs));
  assert(peak(149) > peak(136));
  assert(blocks.every((_, i) => peak(i) > 0 && peak(i) < 1));
  audio.stop();
  assert.equal(active.size, 0);
  audio.beach(0.1);
  assert.deepEqual(blocks[177].getChannelData(0), blocks[0].getChannelData(0));
  console.log('M1 · 177 stereo buffers · ramp transient, duplicate frames and audio reset passed');
}
checkAudio();
