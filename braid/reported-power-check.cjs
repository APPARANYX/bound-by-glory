'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true,
  footEta: true,
  shiftTies: true,
  etaSources: true,
  reportedPower: true
};
const options = { scenario: 'meeting', seed: 4, squads: 5, enemySquads: 5, ...flags };
for (const key of Object.keys(flags))
  assert.equal(createBattle({ ...options, [key]: false }).rt.flags.reportedPower, undefined, key);

function stage({ patch = {}, protect = false, hidden = false, released = false, enabled = true } = {}) {
  const b = createBattle({ ...options, reportedPower: enabled });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    old = rt.plans[h];
  const read = () => b.tactics.brief(rt, h).reportedPower;
  if (enabled) {
    assert.equal(read().known, 0);
    assert.equal(read().denominator, null);
  } else assert.equal(read(), undefined);
  rt.t = 40;
  const [a, c, riding, guard] = rt.children[h].filter(j => j !== old.reserve);
  old.lastKid = a;
  old.garrison[guard] = 'A';
  old.reserveOut = released;
  if (protect)
    old.g2 = {
      [a]: {
        course: 'defendObserve',
        axis: 'B',
        at: 30,
        until: 90,
        x: 250,
        z: 250,
        r: 25,
        lookX: 160,
        lookZ: 250
      }
    };
  for (const j of rt.children[h])
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: 39,
        order: 'B',
        assignedAt: 1,
        posture: 'assault',
        x: 250,
        z: 250,
        strength: j === a ? 0.5 : 1,
        size: j === c ? 6 : 8,
        stress: 0,
        transit: j === riding ? 0.5 : 0,
        ...(j === a ? patch : {})
      }
    });
  if (hidden) {
    rt.f.strength[a] = 0.01;
    rt.f.x[a] += 123;
    rt.f.x[rt.idOf('ge-s0')] -= 123;
    rt.orders[a] = { objectiveId: 'C', posture: 'defend' };
    for (const j of rt.children[a]) rt.f.z[j] += 120;
  }
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  assert.notEqual(rt.plans[h], old);
  const snapshot = read();
  if (enabled) {
    assert.equal(snapshot, rt.plans[h].reportedPower);
    assert.equal(snapshot.at, 40);
    assert.equal(snapshot.side, 'us');
    assert.equal(snapshot.rows.length, 5);
    assert.equal(new Set(snapshot.rows.map(r => r.source)).size, 5);
    const row = j => snapshot.rows.find(r => r.source === rt.ext[j]);
    assert.equal(row(guard).excluded, 'garrison');
    assert.equal(row(riding).excluded, 'riding');
    assert.equal(row(old.reserve).excluded, released ? null : 'reserve');
    assert.equal(row(c).power, 6);
    assert.equal(row(c).observedAt, 39);
    assert.equal(row(c).receivedAt, 40);
    assert.equal(row(c).epoch, 1);
    assert.throws(() => {
      row(c).power = 7;
    }, TypeError);
    assert.throws(() => snapshot.rows.pop(), TypeError);
    rt.reports[h][rt.ext[c]].size = 99;
    assert.equal(read().rows.find(r => r.source === rt.ext[c]).size, 6);
  } else assert.equal(snapshot, undefined);
  const { considered, focus, effort } = rt.plans[h];
  rt.reset(4);
  assert.equal(rt.plans.length, 0);
  Tactics.prepare(rt);
  if (enabled) assert.equal(read().known, 0);
  return { snapshot, considered, focus, effort };
}
const normal = stage();
assert.equal(normal.snapshot.denominator, 10);
assert.equal(normal.snapshot.known, 10);
assert.deepEqual(stage({ hidden: true }), normal);
assert.deepEqual(stage({ enabled: false }), { ...normal, snapshot: undefined });
assert.equal(stage({ released: true }).snapshot.denominator, 18);
assert.equal(stage({ patch: { strength: 0 } }).snapshot.denominator, 6);
assert.equal(stage({ patch: { sentAt: 10 } }).snapshot.denominator, 10);
const contact = stage({ patch: { contact: { x: 160, z: 250, conf: 1, observedAt: 38 } } });
assert.equal(contact.snapshot.denominator, 10);
assert.ok(contact.snapshot.rows.some(r => r.contact === true));
for (const patch of [
  { size: undefined },
  { size: 0 },
  { size: 1.5 },
  { strength: NaN },
  { strength: 2 },
  { transit: undefined },
  { transit: -1 },
  { sentAt: 9 },
  { sentAt: 41 }
]) {
  const { snapshot } = stage({ patch });
  assert.equal(snapshot.known, 6);
  assert.equal(snapshot.denominator, null);
}
const protectedPlan = stage({ protect: true }).snapshot;
assert.equal(protectedPlan.denominator, 10);
assert.ok(protectedPlan.rows.some(r => r.protected && r.power === 4 && !r.excluded));
console.log(
  'G4a reported power, exclusions, protection, clocks, incomplete counts, hidden swaps, rollback and reset passed'
);
