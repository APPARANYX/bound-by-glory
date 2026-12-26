'use strict';
// Isolate HQ. No simulation steps between the hidden swap and the force decision.
// --ledger requires a real axis ledger. Run on the ledger owner's tree before promotion.
const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
const ledger = process.argv.includes('--ledger');
function decision(change, reports, options = {}) {
  const { rt } = createBattle({
    scenario: 'meeting',
    seed: 7,
    evidenceAge: ledger,
    axisLedger: ledger,
    defendObserve: ledger,
    pullBackObserve: ledger,
    config: options
  });
  const hq = rt.ext.indexOf('us-hq');
  const [a, b] = rt.children[hq];
  const soldier = rt.children[a][0];
  rt.t = 12;
  rt.plans[hq] = null;
  if (reports)
    for (const j of rt.children[hq]) {
      rt.deliver({
        from: j,
        to: hq,
        kind: 'sitrep',
        data: {
          sentAt: 10,
          assignedAt: 1,
          order: 'B',
          posture: 'assault',
          strength: 0.75,
          stress: 0.1,
          x: 100 + j,
          z: 80
        }
      });
    }
  if (change === 'inbox') rt.orders[a] = { objectiveId: 'C', posture: 'defend' };
  if (change === 'enemy') {
    for (let j = 0; j < rt.n; j++)
      if (rt.i.side[j] !== rt.i.side[hq]) {
        rt.f.x[j] += 500;
        rt.f.z[j] -= 300;
        rt.i.alive[j] = 0;
      }
    for (const o of rt.objectives.values()) o.owner = 'ge';
  }
  if (change === 'terrain') {
    const deny = () => {
      throw new Error('private terrain read');
    };
    for (const key of ['terrain', 'world']) Object.defineProperty(rt, key, { get: deny });
    for (const key of ['cover', 'corner', 'wayAhead', 'houseAt', 'inTrench', 'postAt'])
      rt.adapter[key] = deny;
  }
  if (change === 'men') for (const m of rt.children[a]) rt.f.x[m] += 500;
  if (change === 'positions') for (const j of rt.children[hq]) rt.f.z[j] += 500;
  if (change === 'casualty') {
    rt.f.hp[soldier] = 0;
    rt.i.alive[soldier] = 0;
  }
  if (change === 'strength') rt.f.strength[a] = 0.05;
  if (change === 'transfer') rt.reparent(soldier, b);
  if (change === 'reported') rt.reports[hq][rt.ext[a]].x += 400;
  const inputs = JSON.stringify(rt.reports[hq]);
  const orders = [];
  const send = rt.send.bind(rt);
  const seq = rt.seq;
  rt.send = (from, to, kind, data, channel) => {
    if (from === hq && kind === 'directive') orders.push({ to, data });
    send(from, to, kind, data, channel);
  };
  Tactics.prepare(rt);
  Tactics.tables[KIND.FORCE][0].run({ rt, i: hq, t: rt.t });
  assert.equal(JSON.stringify(rt.reports[hq]), inputs);
  const scores = rt.plans[hq].considered;
  assert.ok(scores.length && orders.length);
  assert.equal(rt.seq - seq, orders.length);
  assert.ok(rt._orderKeys);
  if (options.ownForceReports && !ledger) {
    const origins = orders.filter(o => o.data.objectiveId);
    assert.ok(origins.length);
    for (const { to, data } of origins) {
      const r = rt.reports[hq]?.[rt.ext[to]];
      assert.equal(data.fromX, r ? r.x : rt.f.safeX[hq]);
      assert.equal(data.fromZ, r ? r.z : rt.f.safeZ[hq]);
    }
  }
  const book = rt.ledgers?.[hq];
  if (ledger && reports)
    assert.ok(book?.sq?.[rt.ext[a]]?.length && book.hist[rt.ext[a]].length, 'ledger evidence required');
  return { inputs, scores, orders, book };
}
const failures = [];
for (const reports of [false, true]) {
  const options = { ownForceReports: true };
  const base = decision('', reports, options);
  for (const change of [
    'men',
    'positions',
    'strength',
    'casualty',
    'transfer',
    'enemy',
    'terrain',
    ...(ledger ? ['inbox'] : [])
  ]) {
    const other = decision(change, reports, options);
    assert.equal(base.inputs, other.inputs);
    for (const key of ['scores', 'orders', 'book'])
      if (!isDeepStrictEqual(base[key], other[key])) failures.push({ reports, change, key });
    assert.deepEqual(decision(change, reports), decision(change, reports, { ownForceReports: false }));
  }
  if (reports) assert.notDeepEqual(base.scores, decision('reported', true, options).scores);
}
assert.deepEqual(failures, []);
console.log('own force OK', ledger ? 'with ledger' : 'shared decisions only');
