'use strict';
const assert = require('node:assert/strict');
const Air = require('./air-support');
const { createBattle } = require('./world');
const { sampleBattle } = require('./air-art');
const manifest = require('./sprites/air/air.json');
const settings = { seed: 4, squads: 1, perSquad: 4, destruction: true };
const on = { airSupport: true, airBombing: true };
const field = settings2 => createBattle({ ...settings, ...settings2 });
const runTo = (b, t) => {
  while (b.time < t && !b.ended) b.step();
};
const snapshot = b => b.stats.airSupport;
const request = (b, side, id, extras = {}) =>
  b.rt.adapter.requestAirSupport(b.rt.idOf(side + '-hq'), {
    id,
    kind: 'bomb',
    epoch: b.rt.epoch,
    x: 160,
    z: 250,
    ...extras
  });
const base = field({});
for (const options of [
  { airSupport: true },
  { airBombing: true },
  { airSupport: false, airBombing: true, airDemo: true },
  { airSupport: true, airBombing: false },
  { airSupport: 1, airBombing: true },
  { airSupport: true, airBombing: 'true' }
]) {
  const b = field(options);
  assert.equal(b.rt.adapter.requestAirSupport, undefined);
  assert.equal(b.rt.adapter.airSupportResult, undefined);
  assert.ok(!Object.hasOwn(b.stats, 'airSupport'));
  assert.ok(!Object.hasOwn(b.summary(), 'airSupport'));
  runTo(b, 12);
  runTo(base, 12);
  assert.deepEqual(b.summary(), base.summary());
  assert.deepEqual(b.metrics(), base.metrics());
}
const b = field(on);
assert.equal(b.airRequested(), false);
assert.deepEqual(snapshot(b).budget, [1, 1]);
assert.equal(request(b, 'us', 'bad', { epoch: b.rt.epoch - 1 }), null);
assert.equal(request(b, 'us', 'bad', { kind: 'drop' }), null);
assert.equal(request(b, 'us', 'bad', { kind: 'strafe' }), null);
assert.equal(request(b, 'us', 'bad id'), null);
for (const x of [NaN, Infinity, '160', -1, b.size + 1]) assert.equal(request(b, 'us', 'bad', { x }), null);
assert.equal(
  b.rt.adapter.requestAirSupport(b.rt.idOf('us-s0'), {
    id: 'bad',
    kind: 'bomb',
    epoch: b.rt.epoch,
    x: 160,
    z: 250
  }),
  null
);
assert.equal(
  b.rt.adapter.requestAirSupport(-1, { id: 'bad', kind: 'bomb', epoch: b.rt.epoch, x: 160, z: 250 }),
  null
);
assert.equal(b.airRequested(), false);
const r = request(b, 'us', 'one');
assert.ok(r.accepted);
assert.equal(b.airRequested(), true);
const mirror = field(on);
mirror.stats.airSupport = snapshot(b);
assert.equal(mirror.airRequested(), true);
mirror.rt.reset(4);
assert.equal(mirror.airRequested(), false);
assert.deepEqual(request(b, 'us', 'one'), r);
assert.equal(request(b, 'us', 'one', { x: 161 }), null);
assert.equal(request(b, 'us', 'two'), null);
assert.ok(request(b, 'ge', 'one', { x: 340 }).accepted);
assert.deepEqual(snapshot(b).budget, [0, 0]);
const copy = snapshot(b);
copy.budget[0] = 999;
assert.equal(snapshot(b).budget[0], 0);
r.accepted = false;
assert.equal(request(b, 'us', 'one').accepted, true);
const calls = [];
const original = b.terrain.impact;
b.terrain.impact = function (x, z, t, mode) {
  calls.push([x, z, t, mode]);
  return original.call(this, x, z, t, mode);
};
runTo(b, 4);
assert.equal(snapshot(b).planes.length, 2);
assert.equal(snapshot(b).impacts, 0);
let packet = sampleBattle(manifest, snapshot(b));
assert.equal(packet.shadow.length, 2);
assert.equal(packet.flight.length, 2);
assert.notEqual(packet.flight[0][6], packet.flight[1][6]); // faction art
runTo(b, 6);
assert.ok(snapshot(b).falling.length >= 2);
assert.equal(snapshot(b).impacts, 0);
runTo(b, 7);
assert.equal(snapshot(b).impacts, 2);
assert.equal(snapshot(b).blasts.length, 2);
packet = sampleBattle(manifest, snapshot(b));
assert.equal(packet.blast.length, 2);
assert.ok(packet.blast.every(r => r[3] === 60 && r[4] === 60));
runTo(b, 13);
assert.equal(snapshot(b).impacts, 6);
assert.equal(b.stats.explosions, 6);
assert.equal(calls.length, 6);
assert.ok(calls.every(c => c[3] === 'shell'));
assert.equal(b.marks.filter(m => m.kind === 'scorch' && m.r === 6).length, 6);
assert.deepEqual(sampleBattle(manifest, snapshot(b)), { shadow: [], flight: [], blast: [] });
runTo(b, 16);
assert.equal(snapshot(b).impacts, 6);
assert.equal(calls.length, 6);
const terminal = b.rt.adapter.airSupportResult(b.rt.idOf('us-hq'), 'one', b.rt.epoch);
assert.equal(terminal.status, 'completed');
terminal.status = 'invented';
assert.equal(b.rt.adapter.airSupportResult(b.rt.idOf('us-hq'), 'one', b.rt.epoch).status, 'completed');
assert.equal(b.rt.adapter.airSupportResult(b.rt.idOf('us-s0'), 'one', b.rt.epoch), null);
assert.equal(b.rt.adapter.airSupportResult(b.rt.idOf('us-hq'), 'one', b.rt.epoch - 1), null);
// Aborted sorties don't create late damage or refund a committed slot.
const short = field({ ...on, duration: 6, airDemo: true });
runTo(short, 13);
assert.ok(short.ended);
assert.deepEqual(snapshot(short).budget, [0, 0]);
assert.equal(snapshot(short).impacts, 0);
assert.equal(snapshot(short).aborted, 2);
assert.equal(
  short.rt.adapter.airSupportResult(short.rt.idOf('ge-hq'), 'preview-1', short.rt.epoch).status,
  'aborted'
);
assert.equal(request(short, 'us', 'late'), null);
// Epoch changes clear reservations, mirrors and scheduled events, without retargeting.
const reset = field(on);
request(reset, 'us', 'old');
runTo(reset, 6);
reset.rt.reset(4);
assert.deepEqual(snapshot(reset).budget, [1, 1]);
assert.equal(snapshot(reset).planes.length, 0);
assert.equal(snapshot(reset).falling.length, 0);
assert.equal(request(reset, 'us', 'old', { epoch: reset.rt.epoch - 1 }), null);
assert.ok(request(reset, 'us', 'new').accepted);
// Pure service: an epoch-reset, prior mirror, duplicate step and large time jump cannot reapply.
let now = 0,
  epoch = 1,
  end = false;
const hits = [];
const service = Air.create({
  size: 500,
  epoch: () => epoch,
  clock: () => now,
  ended: () => end,
  forceSide: f => f,
  impact: (...p) => hits.push(p)
});
const req = { id: 'x', kind: 'bomb', epoch, x: 0, z: 500 };
service.request(0, req);
now = 20;
service.step();
service.step();
assert.equal(hits.length, 3);
assert.ok(hits.every(p => p[0] >= 0 && p[0] <= 500 && p[1] === 500));
service.mirror({ time: 20, budget: [999, 999], planes: [], blasts: [], falling: [] });
assert.equal(service.snapshot().budget[0], 999);
epoch++;
now = 0;
assert.deepEqual(service.snapshot().budget, [1, 1]);
now = 20;
service.step();
assert.equal(hits.length, 3);
console.log(
  'A2: strict off equivalence, two factions, receipts/validation/budget, 6 exact world impacts, scorch/terrain owner, shared draw packets, abort and epoch reset passed.'
);
