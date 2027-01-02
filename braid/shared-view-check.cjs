'use strict';
// Spec 027 T004. The mission worker adapts World at build time. Exercise
// that adapter rather than silently falling through to the Meeting map.
const assert = require('node:assert/strict');
const vm = require('node:vm'),
  fs = require('node:fs');
const root = { BraidTerrain: require('./terrain.js'), BraidNests: require('./nests.js') };
vm.runInNewContext(
  fs.readFileSync(require.resolve('../tools/defold/road/field/studio/engine.js'), 'utf8'),
  root
);
const campaign = { module: { exports: {} }, require };
vm.runInNewContext(require('../tools/defold/road/field/shared.cjs').source('world'), campaign);
const { createBattle } = campaign.module.exports;
const source = {
  format: 'braid-mission',
  version: 1,
  size: 400,
  perSquad: 4,
  seed: 3,
  objects: [
    { type: 'us', x: 55, z: 30 },
    { type: 'ge', x: 340, z: 350 },
    { type: 'objective', x: 300, z: 200 }
  ]
};
const field = { type: 'field', x: 100, z: 150, w: 35, h: 32, angle: 0, crop: 'wheat' };
const tree = { type: 'tree', x: 104, z: 150, r: 7 };
const hedge = { type: 'hedge', x: 90, z: 140, x2: 110, z2: 140, w: 3 };
const rows = { open: [], woods: [tree], wheat: [field], hedge: [hedge] };
function build(objects, enabled, extra = {}) {
  const opts = root.MissionEngine.battleOptions({ ...source, objects: source.objects.concat(objects) });
  const b = createBattle({ ...opts, g8Visibility: enabled, ...extra });
  assert.equal(b.size, 400);
  return { b, map: opts.missionMap };
}
function sample(b, side, stance, player, at = 90, downed = false) {
  const [me] = b.bodyList(side, true),
    [subject] = b.bodyList(1 - side, true);
  Object.assign(me, { x: 100, z: 150 - at, heading: 0 });
  Object.assign(subject, { x: 100, z: 150, stance, downed, moving: false });
  if (player) assert.ok(b.rt.possess(me.idx));
  const received = [],
    prior = b.rt.observe;
  b.rt.observe = function (i, e) {
    if (i === me.idx) received.push(e.visible.some(o => o.sub === subject.idx));
    return prior.apply(this, arguments);
  };
  b.step();
  b.rt.observe = prior;
  assert.deepEqual(received, [me.visible.has(subject.idx)]);
  const seen = (downed ? me.visibleDown : me.visible).has(subject.idx);
  if (b.observationAt) {
    const frame = b.observationAt(me);
    assert.equal(
      (downed ? frame.downed : frame.live).some(r => r.idx === subject.idx),
      seen
    );
  }
  if (player) b.rt.release();
  return seen;
}
for (const enabled of [undefined, false, '1']) {
  const { b } = build([field], enabled);
  assert.equal(b.rt.flags.g8Visibility, undefined);
  assert.equal(b.observationAt, undefined);
  assert.ok(sample(b, 0, 'stand', false));
}
let cases = 0;
for (const [type, objects] of Object.entries(rows)) {
  for (const side of [0, 1])
    for (const player of [false, true]) {
      const sequence = [];
      for (const stance of ['stand', 'crouch', 'prone']) {
        const { b } = build(objects, true);
        assert.equal(b.rt.flags.playerCone, false);
        assert.ok(b.rt.flags.g8Visibility);
        const point = type === 'hedge' ? 140 : 150;
        assert.equal(b.terrain.observationProfiles.at(100, point), type);
        const seen = sample(b, side, stance, player);
        assert.equal(seen, type === 'open' && stance === 'stand', [side, player, type, stance].join('/'));
        sequence.push(seen);
        cases++;
      }
      assert.ok(Number(sequence[0]) >= Number(sequence[1]) && Number(sequence[1]) >= Number(sequence[2]));
    }
}
console.log('G8a compiled mission controller, terrain, side and pose combinations passed:', cases);
for (const side of [0, 1]) {
  for (const player of [false, true]) {
    const { b, map } = build([field], true);
    assert.equal(sample(b, side, 'stand', player), false);
    map.fields[0].crop = 'green';
    map.revision = 1;
    assert.equal(sample(b, side, 'stand', player), true);
    assert.equal(sample(b, side, 'prone', player), false);
    assert.equal(sample(build([field], true).b, side, 'prone', player, 50, true), false);
    assert.equal(sample(build([], true).b, side, 'prone', player, 50, true), true);
  }
}
console.log('G8a revision, pose change, downed view and disabled controls passed');
// Regression from T001. The exact same off-centre observation is now
// independent of possession, including a conflicting legacy option.
for (const side of [0, 1])
  for (const player of [false, true]) {
    const b = require('./world.js').createBattle({
      scenario: 'meeting',
      seed: 3,
      squads: 2,
      perSquad: 3,
      g8Visibility: true,
      playerCone: true
    });
    const [m] = b.bodyList(side, true),
      [s] = b.bodyList(1 - side, true);
    Object.assign(m, { x: 60, z: 30, heading: 0 });
    Object.assign(s, { x: 80, z: 35, stance: 'stand' });
    if (player) assert.ok(b.rt.possess(m.idx));
    b.step();
    assert.ok(!m.visible.has(s.idx));
    assert.ok(!b.observationAt(m).live.some(row => row.idx === s.idx));
  }
console.log('G8a T001 edge input is equal on both built-in sides');
