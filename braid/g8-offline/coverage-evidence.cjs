'use strict';
// Spec 027 T005 metadata intake. This reads supplied receipts only. It does
// not launch a game, generate recordings, authenticate a signer, or accept SC-001.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const sources = ['built-in', 'mission', 'editor', 'generated'];
const profiles = ['open', 'woods', 'wheat', 'hedge'];
const poses = ['stand', 'crouch', 'prone'];
const sides = ['us', 'ge'];
const modes = ['solo-player-ai', 'ai-ai', 'pvp', 'mixed'];
const expected = [];
for (const source of sources)
  for (const profile of profiles)
    for (const pose of poses) for (const side of sides) expected.push({ source, profile, pose, side });
const keyOf = ({ source, profile, pose, side }) => [source, profile, pose, side].join('/');
const expectedKeys = new Set(expected.map(keyOf));
const sha = (s, n) => typeof s === 'string' && new RegExp('^[a-f0-9]{' + n + '}$').test(s);
const text = s => typeof s === 'string' && s.trim() === s && s.length > 0;
const lockOf = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => {
  throw new Error(message);
};
function checkedManifest(bytes, lock) {
  if (!sha(lock, 64) || lockOf(bytes) !== lock) fail('Manifest lock mismatch');
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (
    manifest?.version !== 1 ||
    !sha(manifest.soloBuild, 40) ||
    !sha(manifest.privateBuild, 40) ||
    manifest.soloBuild === manifest.privateBuild ||
    !Array.isArray(manifest.cases)
  )
    fail('Invalid separately pinned integration manifest');
  const ids = new Map(),
    groups = new Map();
  for (const row of manifest.cases) {
    if (
      !row ||
      !sources.includes(row.source) ||
      !profiles.includes(row.profile) ||
      !poses.includes(row.pose) ||
      !sides.includes(row.side) ||
      !expectedKeys.has(keyOf(row)) ||
      !text(row.id) ||
      !sha(row.fixtureSha256, 64)
    )
      fail('Invalid manifest case');
    const key = keyOf(row);
    if (ids.has(row.id) || groups.has(key)) fail('Repeated case identity or matrix group');
    ids.set(row.id, row);
    groups.set(key, row);
  }
  return { manifest, ids, groups };
}
function indexReceipts(input, manifest, lock, ids) {
  if (
    input?.version !== 1 ||
    input.soloBuild !== manifest.soloBuild ||
    input.privateBuild !== manifest.privateBuild ||
    input.manifestSha256 !== lock ||
    !Array.isArray(input.records)
  )
    fail('Receipt manifest or integration identity mismatch');
  const records = new Map(),
    used = new Set();
  for (const row of input.records) {
    if (!row || !ids.has(row.id) || !modes.includes(row.mode)) fail('Unplanned receipt');
    const key = row.id + '/' + row.mode;
    if (records.has(key)) fail('Repeated receipt for a mode slot');
    if (text(row.recording)) {
      // A recording reference may identify a distinct segment within an artifact.
      if (used.has(row.recording)) fail('Repeated recording reference');
      used.add(row.recording);
    }
    records.set(key, row);
  }
  return records;
}
function inspect(row, mode, plan, manifest) {
  if (!row) return { mode, state: 'missing' };
  const result = (state, reason) => ({
    mode,
    state,
    reason,
    ...(text(row.status) ? { reportedStatus: row.status } : {}),
    ...(text(row.reason) ? { reportedReason: row.reason } : {}),
    ...(text(row.recording) ? { recording: row.recording } : {})
  });
  const build = modes.indexOf(mode) < 2 ? manifest.soloBuild : manifest.privateBuild;
  if (row.build !== build || row.fixtureSha256 !== plan.fixtureSha256)
    return result('unmatched', 'Wrong build or preselected fixture');
  if (row.status === 'failed' || row.status === 'unsupported')
    return text(row.reason) ? result(row.status, row.reason) : result('incomplete', 'Missing reason');
  if (
    row.status !== 'recorded' ||
    !text(row.recording) ||
    !sha(row.traceSha256, 64) ||
    !Number.isSafeInteger(row.firstTick) ||
    row.firstTick < 0 ||
    !Number.isSafeInteger(row.lastTick) ||
    row.lastTick < row.firstTick ||
    !Number.isSafeInteger(row.samples) ||
    row.samples !== row.lastTick - row.firstTick + 1
  )
    return result('incomplete', 'Missing or non-contiguous recorded trace metadata');
  return {
    mode,
    state: 'recorded',
    recording: row.recording,
    firstTick: row.firstTick,
    lastTick: row.lastTick,
    samples: row.samples,
    traceSha256: row.traceSha256
  };
}
function classify(slots) {
  if (!slots.every(s => s.state === 'recorded')) return 'incomplete';
  const [first, ...others] = slots;
  if (others.some(s => s.firstTick !== first.firstTick || s.lastTick !== first.lastTick))
    return 'unmatched-window';
  if (others.some(s => s.traceSha256 !== first.traceSha256)) return 'different-digests';
  // Receipt equality is not proof that the trace normalization or real
  // recordings were correct. The independent evidence owner decides SC-001.
  return 'matching-digests-only';
}
// Manifest (UTF-8 JSON) pins the distinct integration SHAs and each fixture
// before receipts are provided. Fixture digest covers scene, revision and
// input recording; trace digest covers the full normalized observer sequence.
// Receipts are from the evidence owner, not created or certified here.
function audit(bytes, lock, readReceipts) {
  const { manifest, ids, groups } = checkedManifest(bytes, lock);
  const records = indexReceipts(readReceipts(), manifest, lock, ids);
  const matrix = expected.map(tuple => {
    const plan = groups.get(keyOf(tuple));
    const slots = modes.map(mode =>
      plan ? inspect(records.get(plan.id + '/' + mode), mode, plan, manifest) : { mode, state: 'unplanned' }
    );
    return {
      ...tuple,
      ...(plan ? { id: plan.id } : {}),
      state: plan ? classify(slots) : 'unplanned',
      slots
    };
  });
  const count = items => {
    const totals = {};
    for (const item of items) totals[item.state] = (totals[item.state] || 0) + 1;
    return totals;
  };
  return {
    decision: 'HOLD',
    baseCases: sources.length * profiles.length * poses.length,
    expectedGroups: expected.length,
    expectedSlots: expected.length * modes.length,
    plannedGroups: groups.size,
    suppliedReceipts: records.size,
    soloBuild: manifest.soloBuild,
    privateBuild: manifest.privateBuild,
    groupStates: count(matrix),
    slotStates: count(matrix.flatMap(row => row.slots)),
    pendingIndependentEvidence: [
      'SC-001 trace provenance, matched cases and independent functional verdict',
      'SC-002 equivalence and permitted presentation',
      'SC-003 physical validation',
      'SC-004 matched load',
      'SC-005 rollback and reset',
      'T015 independent evidence review'
    ],
    matrix
  };
}
if (require.main === module) {
  const [manifestPath, lock, receiptPath] = process.argv.slice(2);
  if (!manifestPath || !receiptPath || !lock)
    fail('Usage: node coverage-evidence.cjs manifest.json manifest-sha256 receipts.json');
  const report = audit(fs.readFileSync(manifestPath), lock, () =>
    JSON.parse(fs.readFileSync(receiptPath, 'utf8'))
  );
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { audit, lockOf };
