'use strict';
const assert = require('node:assert/strict');
const { assess } = require('./tactics/force/terrain-intel.js');
const on = { terrainIntel: true };
const scope = Object.freeze({ side: 'us', axis: 'B', approach: 'west', direction: 'in', mobility: 'foot' });
const trip = Object.freeze({
  ...scope,
  source: 's0',
  observation: 'one',
  kind: 'traversed',
  complete: true,
  observedAt: 10,
  receivedAt: 12,
  cover: 'partial',
  travelSeconds: 24,
  exposedSeconds: 6
});
const closure = Object.freeze({
  ...scope,
  source: 's1',
  observation: 'two',
  kind: 'blocked',
  observedAt: 11,
  receivedAt: 13
});
const read = (rows, t = 40, q = scope) => assess(on, t, q, Object.freeze(rows));
const poison = new Proxy(
  {},
  {
    get() {
      throw Error('read disabled input');
    }
  }
);
for (const flag of [undefined, false, 1, 'true'])
  assert.equal(assess({ terrainIntel: flag }, 40, poison, poison), undefined);
const yes = {
  access: 'reported-passable',
  cover: 'partial',
  travelSeconds: 24,
  exposedSeconds: 6,
  observedAt: 10
};
const unknown = {
  access: 'unknown',
  cover: null,
  travelSeconds: null,
  exposedSeconds: null,
  observedAt: null
};
assert.deepEqual(read([trip]), yes);
assert.deepEqual(read([]), unknown);
const relay = { ...trip, receivedAt: 40 };
assert.deepEqual(read([trip, relay]), yes);
assert.deepEqual(read([relay], 40.001), unknown);
assert.deepEqual(read([trip, { ...relay, observedAt: 39 }]), unknown);
for (const patch of [
  { complete: false },
  { kind: 'map' },
  { observedAt: null },
  { observedAt: 13 },
  { receivedAt: 41 },
  { source: '' },
  { observation: '' }
]) {
  assert.deepEqual(read([{ ...trip, ...patch }]), unknown);
}
for (const [key, value] of Object.entries({
  side: 'ge',
  axis: 'A',
  approach: 'east',
  direction: 'out',
  mobility: 'truck'
})) {
  assert.deepEqual(read([trip], 40, { ...scope, [key]: value }), unknown);
}
for (const rows of [
  [trip, closure],
  [closure, trip],
  [closure, relay, trip]
]) {
  assert.equal(read(rows).access, 'blocked');
  assert.equal(read(rows, 100).access, 'blocked');
}
const crossing = { ...trip, observation: 'three', observedAt: 12, receivedAt: 14 };
assert.equal(read([crossing, closure]).access, 'reported-passable');
assert.deepEqual(read([closure, crossing], 43), unknown);
assert.equal(read([closure, { ...crossing, mobility: 'truck' }]).access, 'blocked');
assert.equal(read([closure, { ...crossing, receivedAt: 45 }]).access, 'blocked');
assert.equal(read([closure, { ...crossing, observedAt: 11 }]).access, 'unknown');
assert.equal(read([closure, { ...crossing, complete: false }]).access, 'blocked');
assert.deepEqual(read([trip, { ...trip, observation: 'four', cover: 'none' }]), unknown);
assert.deepEqual(read([{ ...trip, travelSeconds: 4 }]), { ...yes, travelSeconds: 4, exposedSeconds: null });
const guarded = new Proxy(trip, {
  get(o, k) {
    assert.ok(Object.hasOwn(o, k), 'unreported field ' + String(k));
    return o[k];
  }
});
assert.deepEqual(read([guarded]), yes);
assert.deepEqual(read([{ ...trip, elevation: 999, enemy: true, terrain: [1] }]), yes);
assert.deepEqual(read([]), unknown);
console.log('G3 terrain report boundary passed');

// The Lab script loader and Node must see the same read-only capability.
const lab = {};
require('node:vm').runInNewContext(
  require('node:fs').readFileSync(require.resolve('./tactics/force/terrain-intel.js'), 'utf8'),
  lab
);
assert.deepEqual(JSON.parse(JSON.stringify(lab.BraidTerrainIntel.assess(on, 40, scope, [trip]))), yes);
assert.deepEqual(read(null), unknown);
for (const mobility of ['foot', 'truck', 'armor']) {
  const query = { ...scope, mobility };
  const report = { ...trip, mobility };
  assert.deepEqual(read([report], 40, query), yes);
  assert.deepEqual(read([{ ...report, approach: 'east' }], 40, query), unknown);
  assert.deepEqual(read([{ ...report, enemy: false, terrain: [] }], 40, query), yes);
}
