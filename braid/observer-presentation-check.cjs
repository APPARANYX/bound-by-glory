'use strict';
// Spec 027 T007. Run the actual World, Lab memory/worker adapters and the
// generated Defold JS in Node. No browser, renderer or GPU evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const World = require('./world.js');
const Player = require('./player-view.js');
const WorkerView = require('./worker-view.js');
const opts = {
  scenario: 'meeting',
  seed: 3,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  destruction: true,
  g8Visibility: true
};
function stage(b) {
  const [me, other] = b.bodyList(0, true),
    [rival] = b.bodyList(1, true);
  assert.ok(b.rt.possess(me.idx));
  Object.assign(me, { x: 60, z: 30, heading: 0 });
  Object.assign(other, { x: 390, z: 45, heading: 0 });
  Object.assign(rival, { x: 60, z: 55, stance: 'stand' });
  return { me, other, rival };
}
const view = Player.createObserverView(),
  memory = Player.createMemory(
    () => false,
    (x, z) => [x, z]
  );
const b = World.createBattle(opts),
  { me, other, rival } = stage(b);
const ctx = { battle: b, self: {} };
vm.runInNewContext(fs.readFileSync(require.resolve('./sim-worker.js'), 'utf8'), ctx);
ctx.battle = b;
const client = World.createBattle(opts),
  clientView = Player.createObserverView();
function tick() {
  b.step();
  const v = view(b, me);
  const snap = structuredClone(ctx.snapshot());
  WorkerView.simApply(client, snap);
  const copy = clientView(client, client.bodies[me.id]);
  assert.deepEqual(copy.marks, v.marks);
  assert.equal(copy.allows(client.bodies[rival.id]), v.allows(rival));
  return v;
}
let v = tick();
assert.ok(v.allows(rival));
assert.equal(v.sample(rival, 0), 1);
assert.equal(view(b, me), v);
v = tick();
assert.equal(v.sample(rival, 0.25), 0.25);
let memo = memory.tick(b, me);
memory.remember(b, memo, rival);
const pos = [v.frame.live[0].x, v.frame.live[0].z];
Object.assign(rival, { x: 410, z: 450, downed: true });
v = tick();
memory.recall(b, memo, rival, []);
assert.equal(memo.last[rival.id], undefined);
assert.ok(!v.allows(rival));
assert.equal(v.marks.length, 1);
assert.equal(v.marks[0].length, 3);
assert.deepEqual(v.marks[0].slice(0, 2), pos);
assert.deepEqual(view(b, other).marks, []);
Object.assign(rival, { x: 60, z: 55, downed: false });
v = tick();
assert.equal(v.sample(rival, 0), 1);
assert.deepEqual(v.marks, []);
assert.equal(view(b, null), null);
console.log('G8a observer, cache, Lab worker transfer, gaps and handoff passed');

const { bundle, roleBooks } = require('../tools/defold/live.cjs');
const sheets = [],
  atlases = {};
for (const book of roleBooks) {
  const atlas = (atlases[book] = require('./sprites/' + book + '/atlas.json'));
  for (const side of ['us', 'ge'])
    for (const clip of Object.values(atlas.factions[side].clips))
      sheets.push({ book, file: clip.file, clip });
}
// Expose the World only in this test closure for deterministic fixture setup.
const source = bundle(opts, { sheets, atlases });
const injection = 'const b = BraidWorld.createBattle(options);';
assert.equal(source.split(injection).length, 2);
const game = {};
const next = vm.runInNewContext(source.replace(injection, injection + ' thisFixture(b);'), {
  thisFixture: world => (game.b = world)
})('{}');
const frame = (input = {}) => JSON.parse(next(JSON.stringify({ packet: 2, views: 6, fog: 0, ...input })));
const actor = stage(game.b),
  index = game.b.order.indexOf(actor.rival.id);
const map = () => frame({ field: { side: 0 } }).contacts.filter(t => t.source === 'historical');
let packet = frame();
assert.ok(packet.men[index]);
assert.deepEqual(map(), []);
Object.assign(actor.rival, { x: 415, z: 425 });
packet = frame();
assert.equal(packet.men[index], false);
assert.equal(packet.views.length, 7);
for (const moment of packet.views)
  assert.ok(!moment.m.some(r => r[0] === index + 1 || r[0] === 100000 + index + 1));
const frozen = map();
assert.equal(frozen.length, 1);
assert.deepEqual(Object.keys(frozen[0]).sort(), ['age', 'source', 'x', 'z']);
Object.assign(actor.rival, { x: 445, z: 450, downed: true });
assert.deepEqual(map(), frozen);
assert.equal(frame({ packet: 1 }).men[index], false);
const later = map();
assert.equal(later[0].x, frozen[0].x);
assert.equal(later[0].z, frozen[0].z);
assert.ok(later[0].age > frozen[0].age);
Object.assign(actor.rival, { x: 60, z: 55, downed: false });
assert.ok(frame().men[index]);
assert.deepEqual(map(), []);
console.log('G8a Defold bundle, seven moments, both packets, paused chart, hidden move and re-entry passed');
