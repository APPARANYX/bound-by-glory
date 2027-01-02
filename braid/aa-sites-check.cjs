'use strict';
// Seed 4. Check placement at setup, then drive Meeting queues separately from the timed art fixture.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const vm = require('node:vm');
const { bundle, fxAtlas } = require('../tools/defold/live.cjs');
const flags = {
  scenario: 'meeting',
  seed: 4,
  squads: 1,
  enemySquads: 1,
  perSquad: 4,
  armor: 1,
  destruction: true,
  supportPoints: true,
  respawn: true,
  airSupport: true,
  airBombing: true,
  airDrop: true,
  airStrafe: true
};
const make = (extra = {}) => createBattle({ ...flags, aaSites: true, ...extra });
const get = (w, row) => w.aaSites().find(s => s.row === row);
function apply(w, row, kind) {
  const { x, z, side } = get(w, row);
  if (['he', 'ap', 'smoke'].includes(kind)) {
    const k = w.armor.tanks.find(t => t.side !== side);
    w.armor.place(k, x, z - 10, 0);
    w.armor.send(k, kind, 0, 10);
  } else {
    w.grenades.push({
      kind,
      tx: x,
      tz: z,
      x,
      z,
      side: 1 - side,
      flightA: 0,
      flight: 0,
      fuse: 0,
      t: 0,
      on: null
    });
  }
  w.step();
  return get(w, row);
}
function request(w, kind, id, x = 250, z = 250, side = 'us') {
  return w.rt.adapter.requestAirSupport(w.rt.idOf(side + '-hq'), { kind, id, x, z, epoch: w.rt.epoch });
}
const a = createBattle(flags),
  off = make({ aaSites: false, aaDemo: true });
assert.equal(off.aaSites, undefined);
for (let i = 0; i < 10; i++) {
  a.step();
  off.step();
}
assert.deepEqual(a.summary(), off.summary());
assert.deepEqual(a.stats, off.stats);
assert.deepEqual(
  make()
    .aaSites()
    .map(s => s.row),
  [0, 1, 2, 3]
);
// The objective is off centre on Port and the countryside is larger than Meeting.
// Check the rotated 10-by-10 sprite, including the opposite deployment.
for (const scenario of ['meeting', 'port', 'countryside']) {
  for (const swap of [false, true]) {
    const map = make({ scenario, swap });
    const sites = map.aaSites();
    assert.deepEqual(
      sites.map(s => s.row),
      [0, 1, 2, 3],
      scenario
    );
    for (const site of sites) {
      assert.equal(site.side, site.row < 2 ? 1 : 0);
      const home = map.rt.snapshot(site.side ? 'ge-hq' : 'us-hq').z;
      const direction = Math.sign(home - map.size / 2);
      const extent = 5 * (Math.abs(Math.sin(site.angle)) + Math.abs(Math.cos(site.angle)));
      assert((site.z - map.size / 2) * direction - extent > map.size * 0.075, scenario + ' row ' + site.row);
      assert((Math.round(site.z / 10) * 10 - map.size / 2) * direction - 8 >= map.size * 0.075);
    }
  }
}
for (let row = 0; row < 4; row++) {
  for (const seq of [
    ['satchel'],
    ['ap', 'he'],
    ['grenade', 'grenade', 'grenade'],
    ['he', 'grenade', 'grenade']
  ]) {
    const w = make(),
      start = get(w, row);
    let hp = 6;
    for (const kind of seq) {
      const s = apply(w, row, kind);
      hp = Math.max(0, hp - { satchel: 6, ap: 3, he: 3, grenade: 2 }[kind]);
      assert.equal(s.hp, hp, row + ' ' + kind);
      assert.equal(s.angle, start.angle);
      assert.equal(s.stage, hp >= 3 ? 1 : hp ? 2 : 3);
    }
    assert.equal(get(w, row).hp, 0);
    assert.equal(apply(w, row, 'grenade').hp, 0);
    assert.equal(w.aaSites().filter(s => s.hp === 6).length, 3);
  }
}
const w = make();
assert.equal(apply(w, 0, 'smoke').hp, 6);
const before = JSON.stringify(w.stats.supportPoints);
for (const kind of ['bomb', 'strafe', 'drop']) assert.equal(request(w, kind, kind), null);
const first = get(w, 0);
assert.equal(request(w, 'bomb', 'edge', first.x - first.radius, first.z), null);
assert.equal(JSON.stringify(w.stats.supportPoints), before);
const accepted = request(w, 'bomb', 'outside', first.x - first.radius - 1, first.z);
assert(accepted);
assert.deepEqual(request(w, 'bomb', 'outside', first.x - first.radius - 1, first.z), accepted);
assert(request(make(), 'bomb', 'friendly', first.x, first.z + 50, 'ge'));
assert.equal(request(make(), 'bomb', 'enemy', 250, 250, 'ge'), null);
const zone = make();
function confirm(row) {
  const s = get(zone, row),
    man = zone.fightingList(0)[0];
  for (let i = 0; i < 12 && !get(zone, row).cleared; i++) {
    man.x = s.x;
    man.z = s.z - 3;
    zone.step();
  }
  assert(get(zone, row).cleared);
}
apply(zone, 0, 'satchel');
assert.equal(get(zone, 0).cleared, false);
assert.equal(request(zone, 'bomb', 'west', first.x - 50, first.z), null);
confirm(0);
assert.equal(request(zone, 'drop', 'overlap'), null);
apply(zone, 1, 'satchel');
assert.equal(request(zone, 'drop', 'delay'), null);
confirm(1);
assert(request(zone, 'drop', 'released'));
assert.equal(zone.stats.supportPoints[0].points, 55);
console.log(
  'Meeting 4 passed all 16 World damage sequences, smoke, persistence, delayed clearance, overlap, receipts, drop debit and rollback.'
);
const view = {
  cx: 250,
  cz: 250,
  s: 3,
  rot: 0,
  ax: 512,
  ay: 512,
  x0: 0,
  y0: 0,
  x1: 1024,
  y1: 1024,
  reach: 400,
  pack: true
};
const game = vm.runInNewContext(bundle({ ...flags, aaSites: true, aaDemo: true }))('{}');
const phases = [
  [0, 0, 0, 0],
  [3, 1, 1, 1],
  [3, 3, 2, 2],
  [3, 3, 3, 3]
];
let frames = 0;
for (let i = 0; i <= 101; i++) {
  const packet = JSON.parse(game(JSON.stringify({ packet: 2, view })));
  const stage = [0, 41, 71, 101].indexOf(i);
  if (stage < 0) continue;
  const rec = packet.fx.u.find(r => r[0] === 0);
  for (const [row, c] of phases[stage].entries()) {
    const p = 1 + row * 48;
    assert(Math.abs(rec[p + 2] - (((row % 2) * 4 + c) * 152) / 1744) < 0.0006);
    assert(Math.abs(rec[p + 3] - (1 - (1744 + 152 * Math.floor(row / 2)) / 2048)) < 0.0006);
  }
  frames++;
}
assert.equal(frames, 4);
console.log('Defold bundle sent all four expected stage sequences.');
fxAtlas()
  .then(async bytes => {
    const { createCanvas, loadImage } = require('../tools/defold/node_modules/@napi-rs/canvas');
    const g = createCanvas(1744, 2048).getContext('2d');
    const atlas = await loadImage(bytes);
    assert.deepEqual([atlas.width, atlas.height], [1744, 2048]);
    g.drawImage(atlas, 0, 0);
    const source = createCanvas(608, 608).getContext('2d');
    source.drawImage(await loadImage(require.resolve('./sprites/terrain/aa-sites.webp')), 0, 0);
    const cells = new Set();
    for (let i = 0; i < 16; i++) {
      const pixels = g.getImageData(152 * (i % 8), 1744 + 152 * Math.floor(i / 8), 152, 152).data;
      assert(pixels[3] < 10 && pixels[(76 * 152 + 76) * 4 + 3] > 200);
      const original = source.getImageData(152 * (i % 4), 152 * Math.floor(i / 4), 152, 152).data;
      assert.deepEqual(pixels, original, 'frame ' + i + ' survives packing in order');
      cells.add(Buffer.from(pixels).toString('base64'));
    }
    assert.equal(cells.size, 16);
    console.log('Defold FX atlas has 16 distinct transparent cells.');
  })
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
