// Synthetic evidence only: test arithmetic and failure visibility, never physical readiness.
'use strict';
const assert = require('node:assert/strict');
const { audit, lockOf } = require('./g8-offline/load-evidence.cjs');

const build = 'a'.repeat(40),
  setup = 'b'.repeat(64);
const cases = [];
for (const sizeMetres of [2000, 5000]) {
  for (const scene of ['sparse', 'clustered']) {
    for (const clients of [4, 400]) {
      for (const repeat of [1, 2, 3])
        cases.push({
          id: 'r' + cases.length,
          sizeMetres,
          scene,
          clients,
          repeat,
          seed: 7,
          warmupTicks: 8,
          setup
        });
    }
  }
}
const manifest = { version: 1, build, cases };
const bytes = m => Buffer.from(JSON.stringify(m));
function arm(c, mode, ticks = 900) {
  const seconds = Math.max(90, ticks / 10),
    firstTick = c.warmupTicks + 1,
    lastTick = firstTick + ticks - 1;
  const byClient = Array.from({ length: c.clients }, () => ({
    frames: ticks,
    missing: 0,
    bytes: ticks * (mode === 'personal' ? 50 : 100),
    maxGapMs: 120
  }));
  const frames = ticks * c.clients,
    total = byClient.reduce((n, s) => n + s.bytes, 0);
  const point = (tick, char) => ({
    version: 1,
    round: 1,
    tick,
    seats: c.clients,
    selected: c.clients,
    historySha256: char.repeat(64)
  });
  return {
    recording: c.id + '/' + mode,
    build,
    setup,
    exitCode: 0,
    result: {
      mode,
      fixed: true,
      windowMode: 'fixed-ticks',
      warmupTicks: c.warmupTicks,
      requestedTicks: ticks,
      sizeMetres: c.sizeMetres,
      clients: c.clients,
      aiSeats: 400 - c.clients,
      bySide: [c.clients / 2, c.clients / 2],
      seed: c.seed,
      firstTick,
      lastTick,
      simulationSamples: ticks,
      framesExpected: frames,
      framesAllocated: frames,
      framesReceived: frames,
      frameBytesAllocated: total,
      frameBytesReceived: total,
      missingTicks: 0,
      gapSamples: (ticks - 1) * c.clients,
      byClient,
      lost: 0,
      skipped: 0,
      radioLeaks: 0,
      seconds,
      simSeconds: ticks / 10,
      stepsPerSecond: +(ticks / seconds).toFixed(2),
      stepP95Ms: 20,
      gapP95Ms: 110,
      gapMaxMs: 120,
      workerHeapPeak: 200,
      workerHeapEnd: 100,
      workerBuffersPeak: 80,
      workerBuffersEnd: 40,
      inputEvidence: {
        before: point(firstTick - 1, 'c'),
        after: point(lastTick, 'd'),
        selected: frames,
        digestP95Ms: 0.5
      }
    }
  };
}
function run(change, m = manifest) {
  const lock = lockOf(bytes(m)),
    input = {
      build,
      manifestSha256: lock,
      records: m.cases.map(c => ({
        id: c.id,
        control: arm(c, 'wide control'),
        personal: arm(c, 'personal')
      }))
    };
  change?.(input, input.records[0], input.records[1]);
  return audit(bytes(m), lock, () => input);
}
const full = run(input => input.records.reverse());
assert.equal(full.minimumPairs, 24);
assert.equal(full.recordedRows, 24);
assert.equal(full.recordedArms, 48);
assert.equal(full.decision, 'HOLD');
assert.ok(full.cells.every(c => c.planned === 3 && c.withinNumericBudgets === 3));
assert.ok(full.results.every(r => r.state === 'within-numeric-budgets'));
assert.equal(full.results[0].frameBytes.personal, full.results[0].frameBytes.control / 2);
assert.equal(full.pendingIndependentEvidence.length, 5);
assert.equal(full.results[0].numeric[0].workerHeapPeak, 200);
assert.equal(full.results[0].recordings.personal, 'r0/personal');

const absent = run(input => {
  input.records = [];
});
assert.equal(absent.recordedRows, 0);
assert.ok(absent.cells.every(c => c.missing === 3));
const shortPlan = run(null, { ...manifest, cases: cases.slice(0, 2) });
assert.equal(
  shortPlan.cells.reduce((n, c) => n + c.unplannedMinimum, 0),
  22
);
assert.equal(shortPlan.decision, 'HOLD');
const state = (change, expected, reason) => {
  const r = run(change).results[0];
  assert.equal(r.state, expected, JSON.stringify(r));
  if (reason)
    assert.ok(
      r.reasons.some(x => x.includes(reason)),
      r.reasons.join(', ')
    );
};
state(input => input.records.shift(), 'missing');
state((_, r) => delete r.personal, 'missing');
state(
  (_, r) => {
    r.control.exitCode = 1;
    delete r.control.result;
    delete r.personal;
  },
  'failed',
  'exit 1'
);
state((_, r) => delete r.personal.result, 'incomplete');
state((_, r) => (r.control.result.mode = 'legacy'), 'unmatched', 'arguments');
state((_, r) => (r.personal.build = 'c'.repeat(40)), 'unmatched', 'setup');
state((_, r) => (r.personal.setup = 'c'.repeat(64)), 'unmatched');
state((_, r) => (r.personal.result.clients = 400), 'unmatched');
state((_, r) => (r.personal.result.bySide = [4, 0]), 'unmatched');
state((_, r) => r.personal.result.firstTick++, 'unmatched', 'tick window');
// A wall-time result might coincidentally have the intended boundaries.
state(
  (_, r) => {
    delete r.personal.result.windowMode;
    delete r.personal.result.warmupTicks;
    delete r.personal.result.requestedTicks;
  },
  'incomplete',
  'fixed-window'
);
state((_, r) => (r.personal.result.windowMode = 'wall-time'), 'unmatched', 'fixed-window');
state((_, r) => delete r.personal.result.requestedTicks, 'incomplete', 'fixed-window');
state((_, r) => (r.personal.result.warmupTicks = 9), 'unmatched', 'fixed-window');
state((_, r) => (r.personal.result.requestedTicks = 910), 'unmatched', 'fixed-window');
for (const [ticks, expected] of [
  [890, 'unmatched'],
  [901, 'unmatched'],
  [910, 'within-numeric-budgets'],
  [3000, 'within-numeric-budgets'],
  [3010, 'unmatched']
]) {
  state(
    (_, r) => {
      r.control = arm(cases[0], 'wide control', ticks);
      r.personal = arm(cases[0], 'personal', ticks);
    },
    expected
  );
}
state((_, r) => (r.personal.result.seconds = 89.99), 'incomplete', '90 seconds');
state((_, r) => r.personal.result.framesExpected--, 'incomplete', 'totals');
state((_, r) => r.personal.result.byClient[0].bytes--, 'incomplete', 'per-seat totals');
state((_, r) => r.personal.result.byClient[0].missing++, 'incomplete', 'per-seat measurement');
state((_, r) => delete r.personal.result.inputEvidence, 'incomplete', 'selected-input');
state(
  (_, r) => (r.personal.result.inputEvidence.before.historySha256 = 'a'.repeat(64)),
  'unmatched',
  'histories'
);
state((_, r) => (r.personal.result.inputEvidence.after.historySha256 = 'b'.repeat(64)), 'unmatched');
state((_, r) => r.personal.result.inputEvidence.selected--, 'unmatched');
state(
  (_, r) =>
    (r.personal.result.inputEvidence.selected = r.personal.result.inputEvidence.after.selected - 1),
  'incomplete',
  'selected-input'
);
state(
  (_, r) =>
    (r.personal.result.inputEvidence.after.historySha256 =
      r.personal.result.inputEvidence.before.historySha256),
  'incomplete',
  'selected-input'
);
state(
  (_, r) => {
    r.personal.result.gapP95Ms = r.personal.result.gapMaxMs = 251;
    r.personal.result.byClient[0].maxGapMs = 251;
  },
  'failed',
  'budget'
);
state((_, r) => (r.personal.result.gapMaxMs = 121), 'incomplete', 'totals');
state(
  (_, r) => {
    const a = r.personal.result;
    a.seconds = 100;
    a.stepsPerSecond = 9;
  },
  'failed',
  'budget'
);
state((_, r) => (r.personal.result.stepP95Ms = 21.01), 'failed', '5%');
state((_, r) => (r.personal.result.stepP95Ms = 21), 'within-numeric-budgets');
state((_, r) => (r.personal.result.lost = 1), 'failed');
state((_, r) => (r.personal.result.skipped = 1), 'failed');
state((_, r) => (r.personal.result.radioLeaks = 1), 'failed');
state(
  (_, r) => {
    const a = r.personal.result;
    a.byClient[0].frames--;
    a.byClient[0].missing++;
    a.byClient[0].bytes -= 50;
    a.missingTicks++;
    a.framesReceived--;
    a.frameBytesReceived -= 50;
    a.gapSamples--;
    delete a.inputEvidence;
    delete a.windowMode;
  },
  'failed',
  'frames missing'
);
for (const change of [
  input => input.records.push(input.records[0]),
  (_, r) => (r.id = 'unplanned'),
  (_, r, second) => (second.control.recording = r.personal.recording),
  (_, r) => delete r.control.recording,
  input => (input.manifestSha256 = 'e'.repeat(64)),
  input => (input.build = 'e'.repeat(40))
])
  assert.throws(() => run(change));
assert.throws(
  () => audit(bytes(manifest), 'e'.repeat(64), () => assert.fail('read before lock')),
  /Manifest hash/
);
// Match the exact-window private runner's inclusive 2–600 host-tick contract.
for (const warmupTicks of [2, 600]) {
  const report = run(null, { ...manifest, cases: [{ ...cases[0], warmupTicks }] });
  assert.equal(report.results[0].state, 'within-numeric-budgets');
  assert.equal(report.decision, 'HOLD');
}
for (const cases2 of [
  [cases[0], cases[0]],
  ...[-1, 0, 1, 1.5, 601, '2', undefined].map(warmupTicks => [{ ...cases[0], warmupTicks }]),
  [cases[0], { ...cases[0], id: 'other' }]
]) {
  const m = bytes({ ...manifest, cases: cases2 });
  assert.throws(
    () => audit(m, lockOf(m), () => assert.fail('read invalid plan')),
    /Invalid case|Duplicate case/
  );
}
console.log(
  'G8a load intake passed: 24 synthetic pairs, missing matrix cells and arms, input/identity mismatch, budgets, fixed-window declarations, warm-up bounds, duplicate and lock refusals; HOLD'
);
