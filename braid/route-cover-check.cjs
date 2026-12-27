'use strict';
const assert = require('node:assert/strict');
const { review } = require('./tactics/squad/route-cover.js');
const man = (id, x) => ({ id, x, z: 1, available: true, moving: false, destination: { x, z: 10 } });
const local = {
  now: 10,
  phase: 'start',
  track: true,
  threat: 'north',
  movers: [man(0, 0), man(1, 4)],
  support: [man(2, 2)],
  proofAt: (id, x, z, threat) => ({ x, z, threat, t: 9, sheltered: true }),
  coveredLeg: (id, x, z, dx, dz, threat) => {
    assert.deepEqual([x, z, dx, dz, threat], [id * 4, 1, id * 4, 10, 'north']);
    return { complete: true, supported: true, coveredEnd: true };
  }
};
const check = patch => review({ routeCover: true }, { ...local, ...patch });
for (const flag of [undefined, false, 1])
  assert.equal(
    review(
      { routeCover: flag },
      new Proxy(
        {},
        {
          get() {
            throw Error('disabled read');
          }
        }
      )
    ),
    undefined
  );
const faults = [
  { track: false },
  { timeout: true },
  { abort: true },
  { support: [] },
  { movers: [] },
  { support: [man(0, 0)] },
  { support: [{ ...man(2, 2), moving: true }] },
  { proofAt: () => null },
  { coveredLeg: () => null },
  { coveredLeg: () => ({ complete: false, supported: true, coveredEnd: true }) },
  { coveredLeg: () => ({ complete: true, supported: false, coveredEnd: true }) },
  { coveredLeg: () => ({ complete: true, supported: true, coveredEnd: false }) },
  { movers: [man(0, 0), man(1, 0)] },
  { phase: 'end', proofAt: (id, x, z, t) => ({ ...local.proofAt(id, x, z, t), x: 2 }) },
  { phase: 'end', proofAt: (id, x, z, t) => ({ ...local.proofAt(id, x, z, t), sheltered: id !== 1 }) },
  { proofAt: (...args) => ({ ...local.proofAt(...args), t: 8 }) },
  { phase: 'moving', movers: [man(0, 0), { ...man(1, 4), available: false }] }
];
for (const patch of faults) assert.equal(check(patch).procedure, 'defendObserve');
for (const phase of ['start', 'moving']) assert.equal(check({ phase }).procedure, 'supported-bound');
assert.equal(check({ phase: 'end' }).procedure, 'covered-end');
console.log(faults.length, 'vetoes, 2 supported transitions, 1 covered end');
