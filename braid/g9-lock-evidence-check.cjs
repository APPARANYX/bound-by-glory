'use strict';
// Synthetic receipts only. No actual lock, seed selection or run is created.
const assert = require('node:assert/strict');
const { audit, canonicalBytes, digest } = require('./g9-offline/lock-evidence.cjs');
const expected = { candidate: 'a'.repeat(40), rollback: 'b'.repeat(40) };
const manifest = {
  version: 1,
  ...expected,
  predecessors: ['c'.repeat(40), expected.rollback],
  hashes: { judge: 'a'.repeat(64), build: 'b'.repeat(64), tool: 'c'.repeat(64) },
  options: { fixture: true },
  allocation: { synthetic: 'only' },
  denominators: { synthetic: 8 },
  censorRules: ['fixture'],
  thresholds: { synthetic: 'not a gate' },
  stoppingRule: 'synthetic only',
  repeats: 2,
  durationSeconds: 1,
  timestepSeconds: 0.1,
  setups: [
    { id: 'fixture-a', seed: 1, seedFamily: 'fixture-family-a', arms: ['a', 'b'] },
    { id: 'fixture-b', seed: 2, seedFamily: 'fixture-family-b', arms: ['a', 'b'] }
  ]
};
const bytes = canonicalBytes(manifest);
const lock = digest(bytes);
const receipt = {
  ...expected,
  manifestSha256: lock,
  signer: 'Kit',
  tracker: 'https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-1',
  location: 'synthetic fixture, not a real lock location',
  postedAt: '2000-01-01T00:00:00Z'
};
const prior = ['development', 'calibration', 'validation', 'reserved'].map((kind, i) => {
  const entries = [{ seed: 10 + i, seedFamily: 'synthetic-prior-family-' + i }];
  return {
    kind,
    source: 'synthetic/' + kind,
    complete: true,
    entries,
    entriesSha256: digest(canonicalBytes(entries))
  };
});
const result = {
  ...expected,
  signer: 'Kit',
  manifestSha256: lock,
  startedAt: '2000-01-01T00:00:01.000Z',
  finishedAt: '2000-01-01T00:00:02.000Z',
  rows: manifest.setups.flatMap(s =>
    s.arms.flatMap(arm =>
      [1, 2].map(repeat => ({
        setupId: s.id,
        arm,
        repeat,
        status: 'recorded',
        recording: [s.id, arm, repeat].join('/'),
        artifactSha256: digest([s.id, arm, repeat].join('/'))
      }))
    )
  )
};
function run(change) {
  const packet = structuredClone({ expected, manifest, receipt, prior, result });
  change?.(packet);
  return audit(
    packet.expected,
    canonicalBytes(packet.manifest),
    packet.receipt,
    packet.prior,
    () => packet.result
  );
}
const unopened = () => assert.fail('opened result metadata before lock/provenance was linked');
const full = run();
assert.equal(full.decision, 'HOLD');
assert.equal(full.receipt, 'linked-metadata-only');
assert.deepEqual(full.provenance, { missing: [], collisions: [], supplied: 4 });
assert.equal(full.expectedRows, 8);
assert.equal(full.results.supplied, 8);
assert.ok(full.results.cells.every(c => c.recorded === 2 && c.failed === 0 && c.missing === 0));
assert.deepEqual(full.results.exceptions, []);
assert.equal(full.pendingIndependentEvidence.length, 5);
assert.deepEqual(
  full,
  run(p => p.result.rows.reverse())
);
const omitted = audit(expected, bytes, null, [], unopened);
assert.equal(omitted.receipt, 'missing');
assert.equal(omitted.results, null);
const missing = audit(expected, bytes, receipt, prior.slice(0, 3), unopened);
assert.deepEqual(missing.provenance.missing, ['reserved']);
assert.equal(missing.results, null);
for (const changed of [
  { seed: 1, seedFamily: 'different-family' },
  { seed: 99, seedFamily: 'fixture-family-a' }
]) {
  const collision = structuredClone(prior);
  collision[0].entries = [changed];
  collision[0].entriesSha256 = digest(canonicalBytes(collision[0].entries));
  const blocked = audit(expected, bytes, receipt, collision, unopened);
  assert.deepEqual(blocked.provenance.collisions, [
    { kind: 'development', source: prior[0].source, ...changed }
  ]);
  assert.equal(blocked.results, null);
}
const partial = run(p => {
  p.result.rows.pop();
  Object.assign(p.result.rows[0], { status: 'failed', reason: 'synthetic failure' });
  Object.assign(p.result.rows[1], { status: 'unsupported', reason: 'synthetic unsupported' });
});
assert.equal(partial.results.supplied, 7);
assert.equal(partial.results.cells[0].failed, 1);
assert.equal(partial.results.cells[0].unsupported, 1);
assert.equal(partial.results.cells.at(-1).missing, 1);
assert.equal(partial.results.exceptions.length, 2);
assert.equal(partial.decision, 'HOLD');
assert.equal(run(p => (p.result = null)).results, null);
// Byte-level canonical encoding rejects ambiguity before interpreting any
// receipts. Sorted keys are deterministic, array order is significant.
assert.deepEqual(canonicalBytes({ z: 1, a: [2, 1] }), Buffer.from('{"a":[2,1],"z":1}'));
assert.equal(canonicalBytes({ '2': 2, '10': 10 }).toString(), '{"10":10,"2":2}');
assert.notEqual(digest(canonicalBytes([1, 2])), digest(canonicalBytes([2, 1])));
for (const raw of [
  Buffer.from(JSON.stringify(manifest)),
  Buffer.concat([bytes, Buffer.from('\n')]),
  Buffer.from(bytes.toString().replace('"version":1', '"version":1,"version":1')),
  Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes]),
  Buffer.from([0xff])
])
  assert.throws(() => audit(expected, raw, receipt, prior, unopened));
for (const [change, pattern] of [
  [p => (p.expected.candidate = 'd'.repeat(40)), /identity mismatch/],
  [p => (p.expected.rollback = 'd'.repeat(40)), /identity mismatch/],
  [p => (p.manifest.hashes.judge = 'wrong'), /Incomplete predeclared/],
  [p => delete p.manifest.thresholds, /Incomplete predeclared/],
  [p => (p.manifest.setups[0].seedFamily = ''), /unknown seed lineage/],
  [p => p.manifest.setups.push(p.manifest.setups[0]), /Duplicate setup/],
  [p => p.manifest.setups[0].arms.push('a'), /Invalid setup/],
  [p => (p.manifest.repeats = Number.MAX_SAFE_INTEGER), /denominator/],
  [p => p.manifest.setups.reverse(), /Lock receipt identity/],
  [p => (p.receipt.manifestSha256 = 'f'.repeat(64)), /Lock receipt identity/],
  [p => (p.receipt.signer = 'not Kit'), /Lock receipt identity/],
  [p => (p.receipt.tracker = 'not a tracker comment'), /Lock receipt identity/],
  [p => (p.receipt.postedAt = '2000-02-30T00:00:00Z'), /timestamp/],
  [p => (p.prior[0].complete = false), /prior inventory/],
  [p => p.prior[0].entries[0].seed++, /prior inventory/],
  [p => p.prior.push(p.prior[0]), /prior inventory/],
  [
    p => {
      p.prior[0].entries[0].seedFamily = '';
      p.prior[0].entriesSha256 = digest(canonicalBytes(p.prior[0].entries));
    },
    /Unknown prior seed lineage/
  ],
  [p => (p.result.manifestSha256 = 'f'.repeat(64)), /Result receipt identity/],
  [p => (p.result.startedAt = p.receipt.postedAt), /chronology/],
  [p => (p.result.finishedAt = p.receipt.postedAt), /chronology/],
  [p => p.result.rows.push(p.result.rows[0]), /Duplicate result row/],
  [p => (p.result.rows[0].arm = 'other'), /Unplanned result/],
  [p => (p.result.rows[0].repeat = 3), /Unplanned result/],
  [p => (p.result.rows[1].recording = p.result.rows[0].recording), /repeated recording/],
  [p => delete p.result.rows[0].artifactSha256, /Missing or repeated recording/],
  [p => (p.result.rows[0].status = 'failed'), /Incomplete result/]
])
  assert.throws(() => run(change), pattern);
console.log(
  'G9 lock preflight: canonical bytes, separate identities, chronology, four prior inventories, eight synthetic receipt slots and 26 refusal cases passed; HOLD.'
);
