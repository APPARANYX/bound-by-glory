'use strict';
// G9 restart contract on the real Twin Valleys setup. No time trial or hidden seed set.
const assert = require('node:assert/strict');
const { battleOptions } = require('./battle-setup.js');
const { createBattle } = require('./world.js');

const chain = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs'];
const search = '?' + chain.map(name => 'strongpoint' + name + '=1').join('&') +
  '&g5Opportunity=1&airRecon=1&airResponse=1&vehicleDemand=1&supportBudget=1';
const setup = battleOptions({ scenario: 'twin-valleys', seed: 4, search });
const small = { squads: 2, enemySquads: 2, perSquad: 4, armor: 0, trucks: 0, aaSites: false };
const make = (options = setup) => createBattle({ ...options, ...small }).rt;

// A missing prerequisite must not become enabled just because the caller asked
// for all later options. The original menu defaults must remain opt-in.
// Recon has separate prerequisites and must remain usable without the G5 chain.
for (const [options, recon] of [
  [battleOptions({ scenario: 'twin-valleys', seed: 4 }), false],
  [{ ...setup, strongpointLinks: false }, true],
  [{ ...setup, supportPoints: false }, false]
]) {
  const rt = make(options);
  assert.ok(!rt.flags.g5Opportunity);
  assert.equal(rt.adapter.opportunityAccount, undefined);
  assert.equal(Boolean(rt.flags.airRecon), recon);
}
const rt = make();
for (const flag of ['strongpointCosts', 'g5Opportunity', 'airRecon', 'evidenceAge'])
  assert.equal(rt.flags[flag], true, flag);
const sides = ['us', 'ge'].map(side => {
  const hq = rt.idOf(side + '-hq');
  const squad = rt.idOf(side + '-s0');
  assert.equal(rt.i.parent[squad], hq);
  assert.equal(rt.adapter.opportunityAccount(squad), null);
  return { side, hq, squad };
});
const start = { US: { owner: 'us', t: 0 }, GE: { owner: 'ge', t: 0 } };
const priors = hq => assert.deepEqual({ ...rt.objBelief[hq] }, start);
for (const { hq } of sides) priors(hq);

for (let round = 0; round < 2; round++) {
  const epoch = rt.epoch;
  rt.t = 51;
  for (const [i, { side, hq, squad }] of sides.entries()) {
    // Change a public prior, deliver a fresh village observation at the
    // inclusive age limit, then leave another report on the radio.
    const base = side === 'us' ? 'GE' : 'US';
    const village = i ? 'F' : 'A';
    const deliver = (id, owner, observedAt) =>
      rt.deliver({ from: squad, to: hq, kind: 'objective', data: { id, owner, observedAt } });
    deliver(base, side, 50);
    assert.equal(rt.objBelief[hq][base].owner, side);
    deliver(village, side, 20.999);
    assert.equal(rt.objBelief[hq][village], undefined);
    deliver(village, side, 21);
    assert.deepEqual(rt.objBelief[hq][village], { owner: side, t: 21 });
    assert.equal(rt.objBelief[sides[1 - i].hq][village], undefined);
    rt.send(squad, hq, 'objective', { id: 'C', owner: side, observedAt: 51 }, 'radio');
  }
  for (const { hq } of sides)
    assert.ok(rt.mailHeap.a.some(m => m.to === hq && m.kind === 'objective' && m.data.id === 'C' && m.at > rt.t));
  rt.reset(4);
  assert.equal(rt.epoch, epoch + 1);
  assert.equal(rt.t, 0);
  assert.equal(rt.mailHeap.a.length, 0);
  for (const { hq } of sides) {
    priors(hq);
    assert.equal(rt.adapter.reconReport(hq), null);
    assert.ok(!rt.plans[hq] && !rt.reports[hq] && !rt.ledgers?.[hq]);
  }
}
console.log('Twin Valleys: option prerequisites, both HQs, 30 s freshness, radio queue and two resets passed');
