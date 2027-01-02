'use strict';
// Synthetic metadata fixtures only; no game, result generation or validation.
const assert = require('node:assert/strict');
const { audit, lockOf } = require('./g8-offline/coverage-evidence.cjs');
const soloBuild = 'a'.repeat(40),
  privateBuild = 'b'.repeat(40);
const modes = ['solo-player-ai', 'ai-ai', 'pvp', 'mixed'];
const cases = [];
for (const source of ['built-in', 'mission', 'editor', 'generated'])
  for (const profile of ['open', 'woods', 'wheat', 'hedge'])
    for (const pose of ['stand', 'crouch', 'prone'])
      for (const side of ['us', 'ge']) {
        const id = 'case-' + cases.length;
        cases.push({ source, profile, pose, side, id, fixtureSha256: lockOf(id) });
      }
const manifest = { version: 1, soloBuild, privateBuild, cases };
const bytes = m => Buffer.from(JSON.stringify(m));
function input(m) {
  return {
    version: 1,
    soloBuild,
    privateBuild,
    manifestSha256: lockOf(bytes(m)),
    records: m.cases.flatMap(c =>
      modes.map((mode, i) => ({
        id: c.id,
        mode,
        build: i < 2 ? soloBuild : privateBuild,
        fixtureSha256: c.fixtureSha256,
        status: 'recorded',
        recording: c.id + '/' + mode,
        firstTick: 1,
        lastTick: 3,
        samples: 3,
        traceSha256: lockOf(c.id + '/synthetic-trace')
      }))
    )
  };
}
function run(change, m = manifest) {
  const data = input(m);
  change?.(data, data.records[0], data.records[1]);
  return audit(bytes(m), lockOf(bytes(m)), () => data);
}
const full = run();
assert.equal(full.baseCases, 48);
assert.equal(full.expectedGroups, 96);
assert.equal(full.expectedSlots, 384);
assert.equal(full.suppliedReceipts, 384);
assert.equal(full.decision, 'HOLD');
assert.deepEqual(full.groupStates, { 'matching-digests-only': 96 });
assert.deepEqual(full.slotStates, { recorded: 384 });
assert.equal(full.pendingIndependentEvidence.length, 6);
assert.deepEqual(
  full,
  run(data => data.records.reverse())
);

const empty = run(data => (data.records = []));
assert.deepEqual(empty.groupStates, { incomplete: 96 });
assert.deepEqual(empty.slotStates, { missing: 384 });
assert.equal(empty.decision, 'HOLD');
const unplanned = run(null, { ...manifest, cases: cases.slice(0, 2) });
assert.deepEqual(unplanned.groupStates, { 'matching-digests-only': 2, unplanned: 94 });
assert.deepEqual(unplanned.slotStates, { recorded: 8, unplanned: 376 });
assert.equal(unplanned.expectedGroups, 96);

function slot(change, state, reason) {
  const report = run(change);
  const s = report.matrix[0].slots[0];
  assert.equal(s.state, state);
  if (reason) assert.equal(s.reason, reason);
  assert.equal(report.matrix[0].state, 'incomplete');
  assert.equal(report.decision, 'HOLD');
  return s;
}
slot(data => data.records.shift(), 'missing');
slot((_, r) => (r.build = privateBuild), 'unmatched');
slot((_, r) => (r.fixtureSha256 = 'f'.repeat(64)), 'unmatched');
slot((_, r) => delete r.recording, 'incomplete');
slot((_, r) => delete r.traceSha256, 'incomplete');
slot((_, r) => (r.firstTick = -1), 'incomplete');
slot((_, r) => (r.lastTick = 1.5), 'incomplete');
slot((_, r) => (r.samples = 2), 'incomplete');
slot((_, r) => (r.status = 'synthetic'), 'incomplete');
slot((_, r) => (r.status = 'unsupported'), 'incomplete');
slot(
  (_, r) => Object.assign(r, { status: 'unsupported', reason: 'profile unavailable' }),
  'unsupported',
  'profile unavailable'
);
slot(
  (_, r) => Object.assign(r, { status: 'failed', reason: 'recording incomplete' }),
  'failed',
  'recording incomplete'
);
assert.equal(
  slot(
    (_, r) => Object.assign(r, { build: privateBuild, status: 'failed', reason: 'fixture refused' }),
    'unmatched'
  ).reportedReason,
  'fixture refused'
);
const differentWindow = run((_, r) => Object.assign(r, { firstTick: 2, lastTick: 4 }));
assert.equal(differentWindow.matrix[0].state, 'unmatched-window');
const differentTrace = run((_, r) => (r.traceSha256 = 'f'.repeat(64)));
assert.equal(differentTrace.matrix[0].state, 'different-digests');
assert.equal(differentTrace.groupStates['matching-digests-only'], 95);
assert.equal(differentTrace.decision, 'HOLD');
// Private modes may not borrow a solo build; both private modes tested.
for (const index of [2, 3]) {
  const result = run(data => (data.records[index].build = soloBuild));
  assert.equal(result.matrix[0].slots[index].state, 'unmatched');
}

for (const [change, pattern] of [
  [data => (data.soloBuild = privateBuild), /identity mismatch/],
  [data => (data.manifestSha256 = 'f'.repeat(64)), /identity mismatch/],
  [(data, r) => data.records.push(r), /Repeated receipt/],
  [(_, r, next) => (next.recording = r.recording), /Repeated recording/],
  [(_, r) => (r.id = 'unknown'), /Unplanned receipt/],
  [(_, r) => (r.mode = 'spectator'), /Unplanned receipt/]
])
  assert.throws(() => run(change), pattern);
for (const bad of [
  { ...manifest, privateBuild: soloBuild },
  { ...manifest, soloBuild: 'latest' },
  { ...manifest, cases: [cases[0], cases[0]] },
  { ...manifest, cases: [cases[0], { ...cases[0], id: 'other' }] },
  { ...manifest, cases: [cases[0], { ...cases[1], id: cases[0].id }] },
  { ...manifest, cases: [{ ...cases[0], source: ['built-in'] }] },
  { ...manifest, cases: [{ ...cases[0], profile: 'unknown' }] },
  { ...manifest, cases: [{ ...cases[0], fixtureSha256: 'unknown' }] }
])
  assert.throws(
    () => audit(bytes(bad), lockOf(bytes(bad)), () => assert.fail('opened receipts')),
    /Invalid|Repeated/
  );
assert.throws(
  () => audit(bytes(manifest), 'f'.repeat(64), () => assert.fail('opened receipts')),
  /Manifest lock mismatch/
);
console.log(
  'G8a coverage intake: 48 base cases, 96 groups, 384 synthetic mode slots; missing, unsupported, failed, mismatched, duplicate and lock refusals passed; HOLD.'
);
