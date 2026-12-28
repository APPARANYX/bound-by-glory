/* Standalone deterministic headless stress probe. No CI or browser.
   Run: node scripts/probes/braid-open-contracts-stress.js */
'use strict';
const assert = require('node:assert/strict');
const W = require('../../braid/world.js');
const B = require('../../braid/braid.js');

function run(spec) {
  const cfg = { mailBudget: 32, thinkBudget: 48 };
  const b = W.createBattle({ ...spec, config: cfg });
  const r = b.rt,
    a = b.bodies[b.order[0]];
  for (let n = 0; n < 1500; n++) r.send(a.idx, a.idx, 'stress-probe', { n }, 'direct');
  let peakMail = 0,
    peakThink = 0,
    peakCover = 0,
    peakChecks = 0;
  let maxMove = 0,
    inside = 0,
    crossings = 0;
  const synthetic = [];
  const deliver = r.deliver;
  r.deliver = function (m) {
    if (m.kind === 'stress-probe') synthetic.push(m.data.n);
    return deliver.call(this, m);
  };
  let ticks = 0;
  while (!b.ended && ticks < Math.round(spec.duration / b.dt)) {
    const before = { ...r.stats };
    const pos = b.order.map(id => {
      const m = b.bodies[id];
      return { x: m.x, z: m.z, alive: m.alive };
    });
    b.step();
    ticks++;
    const mail = r.stats.mailPops - before.mailPops;
    const think = r.stats.thinkPops - before.thinkPops;
    const queries = r.stats.coverQueries - before.coverQueries;
    const candidates = r.stats.coverCandidates - before.coverCandidates;
    const checks = r.stats.coverChecks - before.coverChecks;
    const features = r.stats.coverFeatures - before.coverFeatures;
    assert.ok(mail <= cfg.mailBudget);
    assert.ok(think <= cfg.thinkBudget);
    assert.ok(candidates <= queries * 512);
    assert.ok(checks <= queries * 64);
    assert.ok(features <= queries * 256);
    peakMail = Math.max(peakMail, mail);
    peakThink = Math.max(peakThink, think);
    peakCover = Math.max(peakCover, candidates);
    peakChecks = Math.max(peakChecks, checks);
    for (let j = 0; j < b.order.length; j++) {
      const m = b.bodies[b.order[j]];
      assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z));
      if (!m.alive || !pos[j].alive) continue;
      const d = B.dist(pos[j].x, pos[j].z, m.x, m.z);
      // As a share of his own top step (0.47 m, times his sprint multiplier).
      maxMove = Math.max(maxMove, d / Math.max(1, m.dashMul || 1));
      if (!b.terrain.free(m.x, m.z, 0.65)) inside++;
      // Match canStep: 0.65 endpoint margin, 0.25 segment pad. The rectangle
      // intersection uses a different geometry than endpoint distance.
      if (
        d > 1e-9 &&
        b.terrain.free(pos[j].x, pos[j].z, 0.65) &&
        b.terrain.segmentBlocked(pos[j].x, pos[j].z, m.x, m.z, 0.25)
      )
        crossings++;
    }
  }
  assert.deepEqual(
    synthetic,
    Array.from({ length: 1500 }, (_, i) => i)
  );
  assert.ok(Number.isFinite(r.stats.coverCandidates));
  return {
    scenario: spec.scenario,
    seed: spec.seed,
    agents: r.n,
    ticks,
    peakMail,
    peakThink,
    peakCover,
    peakChecks,
    mailPeak: r.stats.mailPeak,
    mailDeferredSteps: r.stats.mailDeferredSteps,
    thinkDeferredSteps: r.stats.thinkDeferredSteps,
    mailPending: r.mailHeap.a.length,
    coverTruncated: r.stats.coverTruncated,
    maxMove: +maxMove.toFixed(6),
    inside,
    crossings,
    state: JSON.stringify({
      summary: b.summary(),
      bodies: b.order.map(id => {
        const m = b.bodies[id];
        return [m.x, m.z, m.hp, m.alive, m.heading];
      })
    })
  };
}
const cases = [
  { scenario: 'trench', seed: 7, squads: 5, perSquad: 8, duration: 20 },
  { scenario: 'strongpoint', seed: 3, squads: 8, perSquad: 8, duration: 15 },
  { scenario: 'meeting', seed: 11, squads: 10, perSquad: 8, duration: 15 }
];
let failed = 0;
for (const spec of cases) {
  const result = run(spec);
  const { state, ...metrics } = result;
  console.log(JSON.stringify(metrics));
  try {
    assert.ok(metrics.maxMove <= 0.470001, 'movement displacement exceeded cap');
    assert.equal(metrics.inside, 0, 'body inside solid clearance');
    assert.equal(metrics.crossings, 0, 'body crossed solid segment pad');
    if (spec.scenario === 'trench') {
      assert.equal(run(spec).state, state, 'same seed did not replay identically');
      console.log('PASS deterministic replay');
    }
  } catch (e) {
    failed++;
    console.log('FAIL ' + spec.scenario + ': ' + e.message);
  }
}
if (failed) throw Error(failed + ' stress failures');
console.log('PASS bounded integrated stress scenarios');
