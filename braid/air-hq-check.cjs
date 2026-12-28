'use strict';
// A5 integration fixtures. Meeting 4 only, using the real receiver and force table.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const decision = require('./tactics.js').tables[2][0];
const flags = {
  scenario: 'meeting',
  seed: 4,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  axisLedger: true,
  ownForceReports: true,
  evidenceAge: true,
  airSupport: true,
  airGeneral: true,
  airBombing: true,
  airStrafe: true,
  airBearing: true,
  airBattery: true
};
function battle(changes = {}) {
  const b = createBattle({ ...flags, ...changes });
  while (b.time < 20 && !b.ended) b.step();
  assert.equal(b.rt.t, 20);
  return b;
}
function reports(rt, side, mode = 'pair') {
  const h = rt.idOf(side + '-hq');
  const goal = rt.objectives.get('B');
  rt.plans[h].focus = goal.id;
  const drop = mode === 'drop';
  (rt.objBelief[h] ??= {})[goal.id] = { owner: drop ? side : null, t: rt.t };
  for (const [n, from] of rt.children[h].entries()) {
    const x = drop || mode === 'near' ? goal.x : goal.x - 120;
    rt.deliver({
      kind: 'sitrep',
      from,
      to: h,
      data: {
        x,
        z: goal.z,
        size: 4,
        strength: 0.75,
        transit: 0,
        posture: drop ? 'defend' : 'assault',
        sentAt: rt.t - 1,
        assignedAt: 1,
        order: goal.id,
        contact: drop
          ? null
          : {
              x: goal.x + (mode === 'bomb' ? (n ? 50 : -50) : 20 * n),
              z: goal.z + 10 * n,
              conf: 0.8,
              observedAt: mode === 'old' ? 1 : rt.t - 2
            }
      }
    });
  }
  return h;
}
const control = battle({ airGeneral: false });
const omitted = battle({ airGeneral: undefined });
assert.deepEqual(control.summary(), omitted.summary());
for (const option of ['airGeneral', 'ownForceReports', 'evidenceAge', 'axisLedger', 'airSupport']) {
  const b = createBattle({ ...flags, [option]: false });
  assert.equal(b.rt.adapter.considerAir, undefined);
}
assert.equal(createBattle({ ...flags, airDemo: true }).rt.adapter.considerAir, undefined);
const both = battle();
for (const side of ['us', 'ge']) {
  const { rt } = both;
  const h = reports(rt, side, 'old'),
    ledger = rt.ledgers[h];
  assert.equal(rt.adapter.considerAir(h), false);
  reports(rt, side, 'near');
  assert.equal(rt.adapter.considerAir(h), false);
  reports(rt, side);
  assert.equal(
    rt.adapter.requestAirSupport(h, { kind: 'bomb', id: 'fake', epoch: rt.epoch, x: 250, z: 250 }),
    null
  );
  assert.equal(ledger.air, undefined);
  decision.run({ rt, i: h, t: rt.t });
  const m = ledger.air;
  assert.equal(m?.status, 'scheduled');
  assert.equal(m.kind, 'strafe');
  assert.equal(m.side, side);
  assert.ok(Number.isFinite(m.bearing));
  assert.equal(m.source, side + '-s0');
  rt.plans[h] = { ...rt.plans[h], focus: 'A' };
  assert.equal(rt.adapter.considerAir(h), true);
  assert.equal(ledger.air, m);
  assert.deepEqual(both.stats.airSupport.budget, side === 'us' ? [0, 1] : [0, 0]);
}
const paid = battle({ respawn: true, airDrop: true, airBombing: false, airStrafe: false });
{
  const { rt } = paid,
    h = reports(rt, 'us', 'drop'),
    pool = paid.reinforce.sides[0],
    start = pool.pool;
  pool.due = 21;
  assert.equal(rt.adapter.considerAir(h), false);
  pool.due = null;
  assert.equal(rt.adapter.considerAir(h), true);
  assert.equal(rt.ledgers[h].air.kind, 'drop');
  assert.equal(rt.adapter.considerAir(h), true);
  assert.equal(pool.pool, start - 4);
  rt.reset(4);
  assert.equal(pool.pool, start);
  assert.deepEqual(paid.stats.airSupport.budget, [1, 1]);
}
const dependencies =
  'defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage';
const guns = battle({ ...Object.fromEntries(dependencies.split(' ').map(k => [k, true])), airStrafe: false });
{
  const { rt } = guns,
    h = reports(rt, 'us'),
    ledger = rt.ledgers[h];
  assert.equal(rt.flags.recoveryBarrage, true);
  ledger.barrage = { end: 18 };
  assert.equal(rt.adapter.considerAir(h), false);
  assert.equal(ledger.air, undefined);
  ledger.barrage.observedAt = 19;
  assert.equal(rt.adapter.considerAir(h), true);
  assert.equal(ledger.air.kind, 'bomb');
  assert.equal(rt.adapter.requestBarrage(h, 250, 250), null);
  const other = reports(rt, 'ge');
  assert.ok(rt.adapter.requestBarrage(other, 250, 250));
  assert.equal(rt.adapter.considerAir(other), false);
  assert.equal(rt.ledgers[other].air, undefined);
}
console.log(
  'A5 Meeting 4: both force tables, controls, replan, finite receipts, paid drop/reset and mutual exclusion passed.'
);

// All three types available at once. Each case starts with an unused slot.
// A holder requesting a replacement needs a defensive plan with no outstanding advance.
for (const airBattery of [true, false])
  for (const kind of ['strafe', 'bomb', 'drop'])
    for (const side of ['us', 'ge']) {
      const game = battle({ airDrop: true, respawn: true, airBattery });
      const { rt } = game;
      const h = reports(rt, side, kind);
      if (kind === 'drop')
        for (const id of rt.objectives.keys()) rt.objBelief[h][id] = { owner: side, t: rt.t };
      decision.run({ rt, i: h, t: rt.t });
      const m = rt.ledgers[h].air;
      assert.equal(m?.kind, kind, side);
      assert.equal(m.status, 'scheduled');
      assert.equal(game.stats.airSupport.budget[side === 'us' ? 0 : 1], 0);
      while (!game.ended && game.time < m.end + 1) game.step();
      assert.equal(rt.adapter.airSupportResult(h, m.id, m.epoch)?.status, 'completed');
    }
console.log(
  'Meeting 4: both HQs completed each of the three available mission types with both fighter profiles.'
);

// With points the same reporting and receipt paths permit overlap, never a replay of one report.
{
  const game = battle({ supportPoints: true, airDrop: true, respawn: true });
  const { rt } = game;
  const h = reports(rt, 'us', 'strafe');
  const consider = () => rt.adapter.considerAir(h);
  const ledger = rt.ledgers[h];
  assert.equal(consider(), true);
  const first = ledger.air;
  assert.equal(first.kind, 'strafe');
  assert.equal(consider(), true);
  assert.equal(ledger.air, first);
  while (game.time < 23) game.step();
  reports(rt, 'us', 'bomb');
  assert.equal(consider(), true);
  const second = ledger.air;
  assert.equal(second.kind, 'bomb');
  assert.notEqual(first.id, second.id);
  assert.equal(ledger.airByKind.strafe, first);
  assert.equal(ledger.airByKind.bomb, second);
  while (game.time < 25.5) game.step();
  assert.equal(game.stats.airSupport.planes.filter(p => p.side === 0).length, 2);
  assert.deepEqual(game.stats.supportPoints[0].purchases, { strafe: 1, bomb: 1 });
  while (game.time < 36) game.step();
  consider();
  for (const m of [first, second]) assert.equal(m.status, 'completed');
  reports(rt, 'us', 'strafe');
  consider();
  // The t=34 report observes the first completion (32), but predates the second (35).
  assert.ok(first.observedAt);
  assert.equal(second.observedAt, undefined);
  while (!game.ended && game.time < 38) game.step();
  reports(rt, 'us', 'strafe');
  consider();
  assert.ok(second.observedAt);
  while (!game.ended && game.time < 203) game.step();
  assert.equal(game.time, 203);
  reports(rt, 'us', 'strafe');
  consider();
  assert.notEqual(ledger.airByKind.strafe.id, first.id);
  assert.equal(game.stats.supportPoints[0].purchases.strafe, 2);
  console.log('Paid HQ overlap, independent receipts, report replay and renewed order passed.');
}
