'use strict';
// Observer-only controlled calibration. Never imported by the decision layer.
// One row per mission epoch / bound, including attempts that never moved.
const assert = require('node:assert/strict');
const { assess } = require('./tactics/force/terrain-intel.js');
const { review } = require('./tactics/squad/route-cover.js');

function sheltered(m) {
  return (
    m.moving === false &&
    Number.isFinite(m.x) &&
    Number.isFinite(m.z) &&
    m.cover?.x === m.x &&
    m.cover?.z === m.z &&
    m.cover?.protected === true
  );
}

function count(rows) {
  const totals = {
    attempts: rows.length,
    observable: 0,
    compliant: 0,
    holds: 0,
    noCoverHolds: 0,
    noCover: 0,
    crossingsWithoutCover: 0,
    unresolved: 0,
    independent: 0,
    outcomes: {}
  };
  const ids = new Set();
  for (const r of rows) {
    assert.ok(r.id && !ids.has(r.id), 'missing or duplicate bound');
    ids.add(r.id);
    totals.outcomes[r.outcome] = (totals.outcomes[r.outcome] || 0) + 1;
    if (r.coverAvailable === false) totals.noCover++;
    if (r.cause === 'independent') {
      totals.independent++;
      continue;
    }
    if (r.cause !== 'ordered') {
      totals.unresolved++;
      continue;
    }
    if (r.moved === false && r.outcome === 'observe') {
      totals.holds++;
      if (r.coverAvailable === false) totals.noCoverHolds++;
      continue;
    }
    if (r.moved === true && r.coverAvailable === false) totals.crossingsWithoutCover++;
    if (
      r.moved !== true ||
      !r.continuous ||
      !r.frames?.length ||
      !r.movers?.length ||
      !r.support?.length ||
      !r.frames.some(f => f.movers.some(m => m.moving === true))
    ) {
      totals.unresolved++;
      continue;
    }
    totals.observable++;
    if (new Set([...r.movers, ...r.support]).size !== r.movers.length + r.support.length) continue;
    const same = (team, expected) =>
      team.length === expected.length && expected.every(id => team.some(m => m.id === id));
    const legal = r.frames.every(
      f =>
        same(f.support, r.support) &&
        same(f.movers, r.movers) &&
        f.support.every(sheltered) &&
        f.mission === 'pull-back-observe' &&
        f.action === 'observe' &&
        f.movers.every(m => m.task === 'withdraw') &&
        f.support.every(m => m.task === 'hold') &&
        f.supported === true
    );
    const end = r.frames.at(-1);
    if (legal && r.coverAvailable === true && r.outcome === 'arrived' && end.movers.every(sheltered))
      totals.compliant++;
  }
  totals.share = totals.observable ? totals.compliant / totals.observable : null;
  return totals;
}
module.exports = { count };

if (require.main === module) {
  const flags = { terrainIntel: true, routeCover: true };
  let denied = 0,
    positive = 0;
  for (const side of ['us', 'ge'])
    for (const mobility of ['foot', 'truck', 'armor'])
      for (const direction of ['in', 'out']) {
        const q = { side, mobility, direction, axis: 'B', approach: 'west' };
        const trip = {
          ...q,
          kind: 'traversed',
          complete: true,
          source: 'a',
          observation: '1',
          observedAt: 10,
          receivedAt: 11
        };
        const block = {
          ...q,
          source: 'b',
          observation: '2',
          kind: 'blocked',
          observedAt: 12,
          receivedAt: 13
        };
        const read = reports => assess(flags, 41, q, reports);
        const fresh = { ...trip, observedAt: 12, receivedAt: 13 };
        for (const reports of [
          [block, { ...trip, observedAt: 11 }],
          [{ ...fresh, complete: false }],
          [{ ...trip, receivedAt: 41 }],
          [fresh, block],
          [{ ...fresh, mobility: mobility === 'truck' ? 'foot' : 'truck' }],
          [{ ...fresh, receivedAt: 42 }]
        ]) {
          assert.notEqual(read(reports).access, 'reported-passable');
          denied++;
        }
        const open = { ...fresh, observedAt: 14, receivedAt: 15 };
        assert.equal(read([block, open]).access, 'reported-passable');
        assert.deepEqual(
          read([block, open]),
          read([block, { ...open, enemy: 1, terrain: [], elevation: 500 }])
        );
        positive++;
      }

  const man = (id, x, z, moving = false) => ({
    id,
    x,
    z,
    moving,
    available: true,
    cover: { x, z, protected: !moving }
  });
  const mover = { ...man(1, 0, 0), destination: { x: 0, z: 5 } };
  const guard = man(2, 4, 0);
  const frame = (m, g = guard) => ({
    mission: 'pull-back-observe',
    action: 'observe',
    movers: [{ ...m, task: 'withdraw' }],
    support: [{ ...g, task: 'hold' }],
    supported: true
  });
  const moving = frame(man(1, 0, 2, true)),
    end = frame(man(1, 0, 5));
  const attempt = (id, available) => {
    const decision = review(flags, {
      phase: 'start',
      track: true,
      threat: 'north',
      now: 2,
      movers: [mover],
      support: [guard],
      proofAt: (id, x, z, threat) => ({ x, z, t: 2, threat, sheltered: true }),
      coveredLeg: () => ({ complete: true, supported: true, coveredEnd: available })
    });
    const moved = decision.procedure === 'supported-bound';
    return {
      id,
      movers: [1],
      support: [2],
      cause: 'ordered',
      continuous: true,
      coverAvailable: available,
      moved,
      outcome: moved ? 'arrived' : 'observe',
      frames: moved ? [moving, end] : []
    };
  };
  const ok = attempt('ok', true),
    hold = attempt('hold', false);
  const controlled = count([ok, hold]);
  assert.deepEqual(controlled, {
    attempts: 2,
    observable: 1,
    compliant: 1,
    holds: 1,
    noCoverHolds: 1,
    noCover: 1,
    crossingsWithoutCover: 0,
    unresolved: 0,
    independent: 0,
    outcomes: { arrived: 1, observe: 1 },
    share: 1
  });
  assert.equal(count([hold]).share, null);
  assert.throws(() => count([ok, ok]));
  // Do not infer procedure or endpoint cover from a bound-done trace.
  for (const patch of [
    ...['advance', 'clear', 'investigate'].map(action => ({ action })),
    { mission: 'defend-in-place' },
    { movers: [{ ...moving.movers[0], task: 'hold' }] },
    { support: [{ ...moving.support[0], task: 'withdraw' }] }
  ]) {
    const result = count([{ ...ok, frames: [{ ...moving, ...patch }, end] }]);
    assert.equal(result.observable, 1);
    assert.equal(result.compliant, 0);
  }
  const bad = count([
    { ...ok, id: 'bare', frames: [moving, frame({ ...man(1, 0, 5), x: 1 })] },
    { ...ok, id: 'moving-support', frames: [frame(man(1, 0, 2, true), man(2, 4, 0, true)), end] },
    { ...ok, id: 'cross', coverAvailable: false },
    { ...ok, id: 'timeout', outcome: 'timeout' },
    { ...ok, id: 'lost', outcome: 'death', frames: [moving] },
    { ...ok, id: 'stop', outcome: 'censored', continuous: false },
    { ...ok, id: 'escape', cause: 'independent', outcome: 'death' },
    { ...ok, id: 'dropout', cause: null, outcome: 'unknown' }
  ]);
  assert.equal(bad.observable, 5);
  assert.equal(bad.compliant, 0);
  assert.equal(bad.crossingsWithoutCover, 1);
  assert.equal(bad.outcomes.death, 2);
  assert.equal(bad.unresolved, 2);
  assert.equal(bad.independent, 1);
  console.log(JSON.stringify({ denied, positive, controlled, plantedFaults: bad, battleOutcomes: null }));
}
