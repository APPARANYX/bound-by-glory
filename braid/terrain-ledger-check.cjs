'use strict';
const assert = require('node:assert/strict');
const { view } = require('./tactics/force/terrain-ledger.js');
const base = Object.freeze({ last: Object.freeze({ B: Object.freeze({ power: 5 }), C: {} }) });
const on = { axisLedger: true, terrainIntel: true };
const scope = { side: 'us', axis: 'B', direction: 'out', mobility: 'foot' };
const trip = {
  ...scope,
  approach: 'west',
  kind: 'traversed',
  complete: true,
  source: 'patrol',
  observation: 'a',
  observedAt: 5,
  receivedAt: 7
};
const position = { side: 'us', observedAt: 6, receivedAt: 8, x: 1, z: 2 };
const input = {
  ...scope,
  position,
  approaches: [{ approach: 'west', origin: { x: 0, z: 2, radius: 2 }, reports: [trip] }]
};
const poison = new Proxy(
  {},
  {
    get() {
      throw Error('unexpected read');
    }
  }
);
for (const f of [{}, { axisLedger: true }, { ...on, terrainIntel: false }, { terrainIntel: true }])
  assert.equal(view(f, base, 10, poison), base);
const run = (patch = {}, t = 10) => view(on, base, t, { ...input, ...patch });
const good = run();
assert.equal(good.last.C, base.last.C);
assert.equal(good.last.B.power, 5);
assert.equal(good.last.B.terrain[0].fromReportedPosition, 'reported-passable');
assert.equal(base.last.B.terrain, undefined);
assert.deepEqual(run({ terrain: poison, enemy: poison, soldiers: poison }), good);
for (const p of [null, { ...position, x: 3 }, { ...position, side: 'ge' }, { ...position, receivedAt: 11 }])
  assert.equal(run({ position: p }).last.B.terrain[0].fromReportedPosition, 'unknown');
assert.equal(run({}, 36).last.B.terrain[0].assessment.access, 'unknown');
assert.equal(run({}, 37).last.B.terrain[0].originAge, null);
assert.throws(() => run({ approaches: Array(4) }), RangeError);
const reset = { last: {} };
assert.equal(view(on, reset, 0, input), reset);
assert.deepEqual(run({ approaches: [] }).last.B.terrain, []);
assert.deepEqual(run(), good);
console.log('Ledger identity, position, age, hidden swaps, reset and repeat passed');
