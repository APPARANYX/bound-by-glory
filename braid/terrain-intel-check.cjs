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
  assert.equal(read(rows, 100).access, 'unknown');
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
const foot = { terrainIntel: true, footExposure: true },
  footScope = { ...scope, mobility: 'foot' },
  observed = {
    ...trip,
    travelSeconds: 2,
    exposedSeconds: 1,
    cover: 'partial',
    reference: { x: 1, z: 2, observedAt: 8 }
  },
  other = {
    ...observed,
    source: 's2',
    observation: 'two',
    reference: { x: 3, z: 4, observedAt: 7 }
  },
  both = assess(foot, 12, footScope, [observed, other]);
assert.equal(both.access, 'reported-passable');
assert.equal(both.cover, 'partial');
assert.equal(both.exposedSeconds, 1);
assert.equal(
  assess(foot, 12, footScope, [observed, { ...other, cover: 'none', exposedSeconds: 2 }]).access,
  'unknown'
);
// A shelter sample can expire before the trip. It cannot erase another
// soldier's fresh reading, or flip the crossing back and forth as it ages.
const footRead = (rows, t) => assess(foot, t, footScope, rows);
const noShelter = { ...both, cover: null, exposedSeconds: null };
delete noShelter.reference;
const equalTime = { ...other, reference: { ...other.reference, observedAt: 8 } };
for (const reverse of [false, true]) {
  const pair = (a, b) => (reverse ? [b, a] : [a, b]);
  const rows = pair(observed, other);
  for (const t of [12, 37, 37.01, 38])
    assert.deepEqual(footRead(rows, t), footRead([observed], t), 'fresh reference at ' + t);
  for (const t of [38.01, 40]) assert.deepEqual(footRead(rows, t), noShelter);
  assert.deepEqual(footRead(rows, 40.01), unknown);
  assert.deepEqual(footRead(pair(observed, equalTime), 12), footRead([observed], 12));
  const relayCopy = { ...observed, receivedAt: 14, reference: { ...observed.reference, observedAt: 7 } };
  assert.deepEqual(footRead(pair(observed, relayCopy), 37.01), noShelter);
  assert.deepEqual(footRead(pair(observed, { ...other, kind: 'blocked' }), 37.01), unknown);
  assert.deepEqual(footRead(pair(observed, { ...other, travelSeconds: 3 }), 37.01), unknown);
  const dispute = { ...other, cover: 'none', exposedSeconds: 2 };
  const missing = { ...other, source: 's3', reference: null };
  assert.deepEqual(footRead(pair(observed, missing), 12), footRead([observed], 12));
  for (const index of [0, 1, 2]) {
    const three = pair(observed, dispute);
    three.splice(index, 0, missing);
    assert.deepEqual(footRead(three, 12), unknown);
  }
}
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

const { explain } = require('./tactics/force/terrain-intel.js');
const trace = (rows, t = 40) => explain(on, t, scope, rows);
assert.equal(explain({}, 1, poison, poison), undefined);
for (const rows of [
  [trip, relay],
  [relay, trip]
]) {
  const { evidence } = trace(rows);
  assert.equal(evidence.length, 1);
  assert.deepEqual(evidence[0], {
    source: 's0',
    observation: 'one',
    reading: 'complete',
    observedAt: 10,
    receivedAt: 12,
    age: 30,
    expiresAt: 40,
    expired: false,
    facts: { travelSeconds: 24, exposedSeconds: 6, cover: 'partial' }
  });
}
assert.equal(trace([trip, { ...trip, complete: false }]).reason, 'contradiction');
assert.equal(trace([closure, trip], 41).reason, 'closure');
assert.equal(trace([closure, trip], 41.01).reason, 'expired');
assert.equal(trace([relay], 41).evidence[0].expired, true);
const future = {
  receivedAt: 55,
  get side() {
    throw Error('read before delivery');
  }
};
assert.deepEqual(trace([future, { ...trip, mobility: 'armor' }]).evidence, [
  { reading: 'undelivered' },
  { reading: 'wrong-class' }
]);
assert.equal(trace([{ ...trip, complete: false }]).evidence[0].reading, 'incomplete');
for (const a of [trip, closure, crossing]) {
  const [b, c] = [trip, closure, crossing].filter(x => x !== a);
  for (const rows of [
    [a, b, c],
    [a, c, b]
  ]) {
    assert.equal(trace(rows).reason, 'complete');
    assert.equal(trace(rows, 43).reason, 'expired');
  }
}
console.log('Evidence contract passed, including six delivery permutations');
