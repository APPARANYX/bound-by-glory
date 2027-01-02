'use strict';
// G9 read-only packet preflight, not a judge, lock creator or run launcher.
// The caller must independently verify GitHub signoffs, exact build refs,
// inventory completeness and every actual evidence gate. Always HOLD.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { TextDecoder } = require('node:util');
const kinds = ['development', 'calibration', 'validation', 'reserved'];
const sha = (s, n) => typeof s === 'string' && new RegExp('^[a-f0-9]{' + n + '}$').test(s);
const text = s => typeof s === 'string' && s.trim() === s && s.length > 0;
const object = x =>
  x !== null &&
  typeof x === 'object' &&
  !Array.isArray(x) &&
  (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
const nonempty = x => (object(x) && Object.keys(x).length > 0) || (Array.isArray(x) && x.length > 0);
const positive = n => Number.isFinite(n) && n > 0;
const fail = message => {
  throw new Error(message);
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value))
    return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (!object(value)) fail('Non-JSON value');
  return (
    '{' +
    Object.keys(value)
      .sort()
      .map(k => JSON.stringify(k) + ':' + canonical(value[k]))
      .join(',') +
    '}'
  );
}
const canonicalBytes = value => Buffer.from(canonical(value), 'utf8');
function decodeManifest(bytes) {
  const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  // Require the exact canonical byte representation, not a lossy parse of
  // differently encoded, reordered or duplicate JSON members.
  if (!Buffer.from(bytes).equals(canonicalBytes(parsed))) fail('Manifest is not canonical UTF-8 JSON');
  return parsed;
}
const distinct = values => new Set(values).size === values.length;
function checkManifest(expected, m) {
  if (
    !sha(expected?.candidate, 40) ||
    !sha(expected?.rollback, 40) ||
    expected.candidate === expected.rollback ||
    m?.version !== 1 ||
    m.candidate !== expected.candidate ||
    m.rollback !== expected.rollback
  )
    fail('Candidate or rollback identity mismatch');
  if (
    !Array.isArray(m.predecessors) ||
    !m.predecessors.length ||
    !m.predecessors.every(s => sha(s, 40)) ||
    !distinct(m.predecessors) ||
    !['judge', 'build', 'tool'].every(k => sha(m.hashes?.[k], 64)) ||
    !nonempty(m.options) ||
    !nonempty(m.allocation) ||
    !nonempty(m.denominators) ||
    !nonempty(m.censorRules) ||
    !nonempty(m.thresholds) ||
    !text(m.stoppingRule) ||
    !Number.isSafeInteger(m.repeats) ||
    m.repeats < 1 ||
    !positive(m.durationSeconds) ||
    !positive(m.timestepSeconds) ||
    !Array.isArray(m.setups) ||
    !m.setups.length
  )
    fail('Incomplete predeclared manifest');
  const setups = new Map();
  let expectedRows = 0;
  for (const s of m.setups) {
    if (
      !s ||
      !text(s.id) ||
      !Number.isSafeInteger(s.seed) ||
      !text(s.seedFamily) ||
      !Array.isArray(s.arms) ||
      !s.arms.length ||
      !s.arms.every(text) ||
      !distinct(s.arms)
    )
      fail('Invalid setup identity or unknown seed lineage');
    if (setups.has(s.id)) fail('Duplicate setup ID');
    setups.set(s.id, s);
    expectedRows += s.arms.length * m.repeats;
    if (!Number.isSafeInteger(expectedRows)) fail('Invalid result denominator');
  }
  return { setups, expectedRows };
}
function time(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))
    fail('Invalid UTC receipt timestamp');
  const ms = Date.parse(value);
  const format = value.includes('.') ? value : value.replace('Z', '.000Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== format) fail('Invalid UTC receipt timestamp');
  return ms;
}
function checkReceipt(m, lock, receipt) {
  if (
    receipt?.manifestSha256 !== lock ||
    receipt.candidate !== m.candidate ||
    receipt.rollback !== m.rollback ||
    receipt.signer !== 'Kit' ||
    !text(receipt.location) ||
    typeof receipt.tracker !== 'string' ||
    !/^https:\/\/github\.com\/APPARANYX\/bound-by-glory\/pull\/905#issuecomment-\d+$/.test(receipt.tracker)
  )
    fail('Lock receipt identity mismatch');
  return time(receipt.postedAt);
}
// Compare only supplied, independently identified prior inventories. Their
// completeness and family labels cannot be proven by this reader.
function provenance(m, inventories) {
  const seen = new Set(),
    covered = new Set(),
    collisions = [];
  const seeds = new Set(m.setups.map(s => s.seed)),
    families = new Set(m.setups.map(s => s.seedFamily));
  if (!Array.isArray(inventories)) fail('Invalid prior inventories');
  for (const inv of inventories) {
    if (
      !inv ||
      !kinds.includes(inv.kind) ||
      !text(inv.source) ||
      seen.has(inv.source) ||
      inv.complete !== true ||
      !Array.isArray(inv.entries) ||
      !sha(inv.entriesSha256, 64) ||
      digest(canonicalBytes(inv.entries)) !== inv.entriesSha256
    )
      fail('Incomplete, repeated or mismatched prior inventory');
    seen.add(inv.source);
    covered.add(inv.kind);
    for (const entry of inv.entries) {
      if (!entry || !Number.isSafeInteger(entry.seed) || !text(entry.seedFamily))
        fail('Unknown prior seed lineage');
      if (seeds.has(entry.seed) || families.has(entry.seedFamily))
        collisions.push({
          kind: inv.kind,
          source: inv.source,
          seed: entry.seed,
          seedFamily: entry.seedFamily
        });
    }
  }
  return { missing: kinds.filter(k => !covered.has(k)), collisions, supplied: inventories.length };
}
function rows(m, lock, posted, plan, result) {
  const { setups, expectedRows } = plan;
  if (
    result?.manifestSha256 !== lock ||
    result.candidate !== m.candidate ||
    result.rollback !== m.rollback ||
    result.signer !== 'Kit' ||
    !Array.isArray(result.rows)
  )
    fail('Result receipt identity mismatch');
  const started = time(result.startedAt),
    finished = time(result.finishedAt);
  if (started <= posted || finished < started) fail('Result chronology does not follow the posted lock');
  const used = new Set(),
    recordings = new Set(),
    counts = new Map(),
    exceptions = [];
  for (const row of result.rows) {
    const setup = setups.get(row?.setupId);
    if (
      !setup ||
      !setup.arms.includes(row.arm) ||
      !Number.isSafeInteger(row.repeat) ||
      row.repeat < 1 ||
      row.repeat > m.repeats
    )
      fail('Unplanned result row');
    const key = JSON.stringify([row.setupId, row.arm, row.repeat]);
    if (used.has(key)) fail('Duplicate result row');
    used.add(key);
    if (row.status === 'recorded') {
      if (!text(row.recording) || !sha(row.artifactSha256, 64) || recordings.has(row.recording))
        fail('Missing or repeated recording reference');
      recordings.add(row.recording);
    } else if (!['failed', 'unsupported'].includes(row.status) || !text(row.reason)) {
      fail('Incomplete result receipt');
    }
    if (row.status !== 'recorded')
      exceptions.push({
        setupId: row.setupId,
        arm: row.arm,
        repeat: row.repeat,
        status: row.status,
        reason: row.reason
      });
    const slot = JSON.stringify([row.setupId, row.arm]);
    const tally = counts.get(slot) || { recorded: 0, failed: 0, unsupported: 0 };
    tally[row.status]++;
    counts.set(slot, tally);
  }
  const cells = m.setups.flatMap(setup =>
    setup.arms.map(arm => {
      const tally = counts.get(JSON.stringify([setup.id, arm])) || { recorded: 0, failed: 0, unsupported: 0 };
      return {
        setupId: setup.id,
        arm,
        expected: m.repeats,
        ...tally,
        missing: m.repeats - tally.recorded - tally.failed - tally.unsupported
      };
    })
  );
  return { expected: expectedRows, supplied: used.size, cells, exceptions };
}
function audit(expected, bytes, receipt, inventories = [], readResults = () => null) {
  const manifest = decodeManifest(bytes);
  const plan = checkManifest(expected, manifest),
    lock = digest(bytes);
  const report = {
    decision: 'HOLD',
    candidate: manifest.candidate,
    rollback: manifest.rollback,
    manifestSha256: lock,
    expectedRows: plan.expectedRows,
    receipt: 'missing',
    provenance: null,
    results: null,
    pendingIndependentEvidence: [
      'Actual immutable lock post and signer, build/rollback identity and authorization',
      'Independent complete prior inventory and seed lineage verification',
      'Accepted judge, all per-arm results, denominators, frozen thresholds and legality',
      'Exact-head CI, Ergo clearance, G8 study disposition and rollback',
      'Separate G8a physical/load evidence and Kit Defold hardware evidence'
    ]
  };
  if (receipt === null || receipt === undefined) return report;
  const posted = checkReceipt(manifest, lock, receipt);
  report.receipt = 'linked-metadata-only';
  report.provenance = provenance(manifest, inventories);
  // Never open an outcome receipt if the supplied lock or prior inventory
  // is absent, inconsistent or overlaps the proposed seed lineage.
  if (report.provenance.missing.length || report.provenance.collisions.length) return report;
  const result = readResults();
  if (result !== null && result !== undefined) report.results = rows(manifest, lock, posted, plan, result);
  return report;
}
if (require.main === module) {
  const [candidate, rollback, manifestPath, receiptPath, priorPath, resultPath] = process.argv.slice(2);
  if (!candidate || !rollback || !manifestPath)
    fail(
      'Usage: node lock-evidence.cjs candidate-sha rollback-sha canonical-manifest.json [lock-receipt.json|-] [prior-inventories.json|-] [result-receipt.json]'
    );
  const read = file => (file && file !== '-' ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);
  console.log(
    JSON.stringify(
      audit(
        { candidate, rollback },
        fs.readFileSync(manifestPath),
        read(receiptPath),
        read(priorPath) ?? [],
        () => read(resultPath)
      ),
      null,
      2
    )
  );
}
module.exports = { audit, canonicalBytes, digest };
