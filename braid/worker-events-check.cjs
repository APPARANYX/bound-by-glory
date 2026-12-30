'use strict';
// One structured-clone boundary, including a new ground squad with airborne steering disabled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const World = require('./world.js');
const read = file => fs.readFileSync(__dirname + '/' + file, 'utf8');
const worker = vm.createContext({ BraidWorld: World, importScripts() {}, postMessage() {} });
worker.self = worker;
vm.runInContext(read('sim-worker.js'), worker);
const lab = read('lab.js');
const page = vm.createContext({});
vm.runInContext(
  lab.slice(lab.indexOf('function setArr('), lab.indexOf("// The worker's battle A, this")),
  page
);
const opts = { scenario: 'meeting', seed: 7, squads: 1, enemySquads: 1, perSquad: 4, respawn: true };
for (let run = 0; run < 2; run++) {
  worker.onmessage({ data: { cmd: 'init', scripts: [], opts } });
  const b = worker.battle,
    mirror = World.createBattle(opts);
  const sync = () => page.simApply(mirror, structuredClone(worker.snapshot()));
  b.step();
  sync();
  assert.ok(!b.rt.steerDrop);
  b.reinforce.sides[0].due = 0.2;
  b.step();
  sync();
  assert.equal(mirror.rt.idOf('us-r1-m0'), b.rt.idOf('us-r1-m0'));
  assert.ok(mirror.rt.idOf('us-r1-m0') >= 0);
  assert.deepEqual(mirror.rt.children[0], b.rt.children[0]);
  assert.deepEqual(mirror.reinforce.sides, b.reinforce.sides);
  assert.deepEqual(mirror.order, b.order);
  const id = b.rt.idOf('us-r1-m0');
  b.rt.reparent(id, b.rt.idOf('us-s0'));
  b.reinforce.posts.push({ id: 'p', side: 0, state: 'built', x: 50, z: 50 });
  sync();
  assert.deepEqual(mirror.reinforce.posts, b.reinforce.posts);
  assert.deepEqual(mirror.rt.children[b.rt.idOf('us-s0')], b.rt.children[b.rt.idOf('us-s0')]);
  // Multiple snapshots, a skipped tick and a full ring must deliver each event once.
  let seq = b.sounds.at(-1)?.seq || 0;
  for (const kind of ['callout', 'reload', 'air']) b.sounds.push({ t: b.time, seq: ++seq, kind });
  sync();
  sync();
  assert.deepEqual(mirror.sounds, b.sounds);
  for (let n = 0; n < 805; n++) b.sounds.push({ t: b.time, seq: ++seq, kind: 'callout' });
  b.sounds.splice(0, b.sounds.length - 800);
  sync();
  assert.deepEqual(mirror.sounds, b.sounds);
}
console.log('Worker and Lab agree on ground arrivals, transfers, posts, sounds and reinitialization');
