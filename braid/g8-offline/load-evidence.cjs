// Spec 027: offline accounting only, not a benchmark or readiness judge.
// Kit owns the recordings, their provenance and the physical verdict.
'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const sha = (value, length) =>
  typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value);
const label = value => typeof value === 'string' && value.length > 0 && value.trim() === value;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const number = value => Number.isFinite(value) && value >= 0;
const lockOf = bytes => createHash('sha256').update(bytes).digest('hex');
const sizes = [2000, 5000],
  scenes = ['sparse', 'clustered'],
  mixes = [4, 400];
const cellKey = c => [c.sizeMetres, c.scene, c.clients].join('/');
const slotKey = c => cellKey(c) + '/' + c.repeat;

function manifestOf(bytes, lock) {
  if (!sha(lock, 64) || lockOf(bytes) !== lock) throw Error('Manifest hash mismatch');
  const m = JSON.parse(bytes);
  if (m?.version !== 1 || !sha(m.build, 40) || !Array.isArray(m.cases)) throw Error('Invalid manifest');
  const ids = new Set(),
    slots = new Set();
  for (const c of m.cases) {
    if (
      !c ||
      !label(c.id) ||
      !sizes.includes(c.sizeMetres) ||
      !scenes.includes(c.scene) ||
      !mixes.includes(c.clients) ||
      !integer(c.repeat) ||
      c.repeat < 1 ||
      !integer(c.seed) ||
      !integer(c.warmupTicks) ||
      c.warmupTicks < 2 ||
      c.warmupTicks > 600 ||
      !sha(c.setup, 64)
    )
      throw Error('Invalid case');
    if (ids.has(c.id) || slots.has(slotKey(c))) throw Error('Duplicate case or repeat');
    ids.add(c.id);
    slots.add(slotKey(c));
  }
  return m;
}

function evidenceMatches(e, first, last, clients) {
  const point = (p, tick) =>
    p?.version === 1 &&
    p.tick === tick &&
    integer(p.round) &&
    p.round > 0 &&
    p.seats === clients &&
    integer(p.selected) &&
    p.selected <= clients &&
    sha(p.historySha256, 64);
  const ticks = last - first + 1;
  return (
    point(e?.before, first - 1) &&
    point(e?.after, last) &&
    e.before.round === e.after.round &&
    e.before.historySha256 !== e.after.historySha256 &&
    integer(e.selected) &&
    e.selected > 0 &&
    e.selected >= e.after.selected &&
    (ticks !== 1 || e.selected === e.after.selected) &&
    e.selected <= ticks * clients &&
    number(e.digestP95Ms)
  );
}

function inspect(arm, c, build, mode) {
  if (arm == null) return { state: 'missing', reasons: ['arm absent'] };
  if (arm.build !== build || arm.setup !== c.setup)
    return { state: 'unmatched', reasons: ['build or setup mismatch'] };
  if (!integer(arm.exitCode)) return { state: 'incomplete', reasons: ['exit status absent'] };
  if (arm.exitCode !== 0) return { state: 'failed', reasons: ['runner exit ' + arm.exitCode] };
  const r = arm.result;
  if (!r) return { state: 'incomplete', reasons: ['result absent'] };
  if (
    r.mode !== mode ||
    r.fixed !== true ||
    r.sizeMetres !== c.sizeMetres ||
    r.seed !== c.seed ||
    r.clients !== c.clients ||
    r.aiSeats !== 400 - c.clients ||
    !Array.isArray(r.bySide) ||
    r.bySide.length !== 2 ||
    r.bySide.some(n => n !== c.clients / 2)
  )
    return { state: 'unmatched', reasons: ['actual runner arguments mismatch'] };

  const ints = [
    'firstTick',
    'lastTick',
    'simulationSamples',
    'framesExpected',
    'framesAllocated',
    'framesReceived',
    'missingTicks',
    'frameBytesAllocated',
    'frameBytesReceived',
    'gapSamples',
    'lost',
    'skipped',
    'radioLeaks',
    'workerHeapPeak',
    'workerHeapEnd',
    'workerBuffersPeak',
    'workerBuffersEnd'
  ];
  const nums = ['seconds', 'simSeconds', 'stepsPerSecond', 'stepP95Ms', 'gapP95Ms', 'gapMaxMs'];
  if (
    ints.some(k => !integer(r[k])) ||
    nums.some(k => !number(r[k])) ||
    !Array.isArray(r.byClient) ||
    r.byClient.length !== c.clients
  )
    return { state: 'incomplete', reasons: ['missing or malformed measurement fields'] };

  const ticks = r.lastTick - r.firstTick + 1;
  if (r.firstTick !== c.warmupTicks + 1 || ticks !== r.simulationSamples || ticks <= 0)
    return { state: 'unmatched', reasons: ['measured tick window mismatch'] };
  if (r.seconds < 90) return { state: 'incomplete', reasons: ['less than 90 seconds measured'] };
  if (
    Math.abs(r.simSeconds - ticks / 10) > 0.001 ||
    Math.abs(r.stepsPerSecond - ticks / r.seconds) > 0.02 ||
    r.framesExpected !== ticks * c.clients ||
    r.frameBytesAllocated === 0 ||
    r.gapP95Ms > r.gapMaxMs ||
    r.workerHeapEnd > r.workerHeapPeak ||
    r.workerBuffersEnd > r.workerBuffersPeak
  )
    return { state: 'incomplete', reasons: ['inconsistent measurement totals'] };
  if (
    r.byClient.some(
      s =>
        !s ||
        !integer(s.frames) ||
        s.frames > ticks ||
        s.missing !== ticks - s.frames ||
        !integer(s.bytes) ||
        Boolean(s.frames) !== Boolean(s.bytes) ||
        (s.frames > 1 ? !number(s.maxGapMs) : s.maxGapMs !== null)
    )
  )
    return { state: 'incomplete', reasons: ['inconsistent per-seat measurement'] };
  const sum = key => r.byClient.reduce((n, s) => n + s[key], 0);
  if (
    sum('frames') !== r.framesReceived ||
    sum('missing') !== r.missingTicks ||
    sum('bytes') !== r.frameBytesReceived ||
    r.gapSamples !== r.byClient.reduce((n, s) => n + Math.max(0, s.frames - 1), 0) ||
    (r.gapSamples > 0 &&
      r.gapMaxMs !== Math.round(Math.max(...r.byClient.map(s => s.maxGapMs ?? 0)) * 10) / 10)
  )
    return { state: 'incomplete', reasons: ['per-seat totals do not reconcile'] };

  const reasons = [];
  if (
    r.framesAllocated !== r.framesExpected ||
    r.framesReceived !== r.framesExpected ||
    r.missingTicks !== 0 ||
    r.frameBytesReceived !== r.frameBytesAllocated
  )
    reasons.push('authoritative frames missing');
  if (r.lost || r.skipped || r.radioLeaks) reasons.push('disconnect, skipped snapshot or radio leak');
  if (ticks / r.seconds < 9.5 || r.gapP95Ms > 250) reasons.push('step rate or frame gap outside budget');
  // Preserve known failures even when matching evidence is absent.
  if (reasons.length) return { state: 'failed', reasons };
  // Matching observed ticks alone can also occur in a wall-clock run.
  // The private runner emits these fields only for an explicitly fixed window.
  if (r.windowMode == null || r.warmupTicks == null || r.requestedTicks == null)
    return { state: 'incomplete', reasons: ['fixed-window declaration absent'] };
  if (
    r.windowMode !== 'fixed-ticks' ||
    r.warmupTicks !== c.warmupTicks ||
    r.requestedTicks !== ticks ||
    r.requestedTicks < 900 ||
    r.requestedTicks > 3000 ||
    r.requestedTicks % 10 !== 0
  )
    return { state: 'unmatched', reasons: ['fixed-window declaration does not match measurement'] };
  if (!evidenceMatches(r.inputEvidence, r.firstTick, r.lastTick, c.clients) || r.stepP95Ms <= 0)
    return { state: 'incomplete', reasons: ['selected-input evidence or measured step cost absent'] };
  return { state: 'measured', reasons: [] };
}

function pair(row, c, build) {
  const control = inspect(row?.control, c, build, 'wide control');
  const personal = inspect(row?.personal, c, build, 'personal');
  const reasons = [
    ...control.reasons.map(x => 'control: ' + x),
    ...personal.reasons.map(x => 'personal: ' + x)
  ];
  const states = [control.state, personal.state];
  const state = ['failed', 'unmatched', 'incomplete', 'missing'].find(s => states.includes(s));
  if (state) return { state, reasons, control: control.state, personal: personal.state };
  const a = row.control.result,
    b = row.personal.result;
  const matches = (p, q) => ['round', 'tick', 'seats', 'selected', 'historySha256'].every(k => p[k] === q[k]);
  if (
    a.firstTick !== b.firstTick ||
    a.lastTick !== b.lastTick ||
    a.inputEvidence.selected !== b.inputEvidence.selected ||
    !matches(a.inputEvidence.before, b.inputEvidence.before) ||
    !matches(a.inputEvidence.after, b.inputEvidence.after)
  )
    return { state: 'unmatched', reasons: ['selected input histories differ'] };
  // Format is held constant: wide assigned control against personal assigned.
  // Cost is not a proof of visibility correctness or matched physical scenes.
  const stepCostDeltaPct = (100 * (b.stepP95Ms - a.stepP95Ms)) / a.stepP95Ms;
  const outside = b.stepP95Ms > a.stepP95Ms * 1.05;
  return {
    state: outside ? 'failed' : 'within-numeric-budgets',
    reasons: outside ? ['personal step p95 exceeds control by more than 5%'] : [],
    stepCostDeltaPct,
    frameBytes: { control: a.frameBytesReceived, personal: b.frameBytesReceived },
    steps: { control: a.simulationSamples, personal: b.simulationSamples },
    numeric: [a, b].map(r => ({
      mode: r.mode,
      seconds: r.seconds,
      stepsPerSecond: r.stepsPerSecond,
      stepP95Ms: r.stepP95Ms,
      gapP95Ms: r.gapP95Ms,
      workerHeapPeak: r.workerHeapPeak,
      workerHeapEnd: r.workerHeapEnd,
      workerBuffersPeak: r.workerBuffersPeak,
      workerBuffersEnd: r.workerBuffersEnd,
      digestP95Ms: r.inputEvidence.digestP95Ms
    }))
  };
}

function audit(bytes, lock, readRecords) {
  // Freeze expected identities before inspecting any results.
  const manifest = manifestOf(bytes, lock);
  const input = readRecords();
  if (input?.manifestSha256 !== lock || input.build !== manifest.build || !Array.isArray(input.records))
    throw Error('Result build or manifest mismatch');
  const expected = new Set(manifest.cases.map(c => c.id)),
    rows = new Map(),
    artifacts = new Set();
  for (const r of input.records) {
    if (!r || !expected.has(r.id) || rows.has(r.id)) throw Error('Unexpected or duplicate result');
    for (const arm of [r.control, r.personal]) {
      if (arm == null) continue;
      if (!label(arm.recording) || artifacts.has(arm.recording)) throw Error('Missing or reused recording');
      artifacts.add(arm.recording);
    }
    rows.set(r.id, r);
  }
  const results = manifest.cases.map(c => ({
    id: c.id,
    cell: cellKey(c),
    repeat: c.repeat,
    recordings: {
      control: rows.get(c.id)?.control?.recording ?? null,
      personal: rows.get(c.id)?.personal?.recording ?? null
    },
    ...pair(rows.get(c.id), c, manifest.build)
  }));
  const cells = [];
  for (const sizeMetres of sizes)
    for (const scene of scenes)
      for (const clients of mixes) {
        const cell = cellKey({ sizeMetres, scene, clients });
        const cases = results.filter(r => r.cell === cell);
        cells.push({
          cell,
          planned: cases.length,
          unplannedMinimum: Math.max(0, 3 - cases.length),
          withinNumericBudgets: cases.filter(r => r.state === 'within-numeric-budgets').length,
          missing: cases.filter(r => r.state === 'missing').length,
          unmatched: cases.filter(r => r.state === 'unmatched').length,
          incomplete: cases.filter(r => r.state === 'incomplete').length,
          failed: cases.filter(r => r.state === 'failed').length
        });
      }
  return {
    build: manifest.build,
    manifestSha256: lock,
    minimumPairs: 24,
    recordedRows: rows.size,
    recordedArms: artifacts.size,
    cells,
    results,
    decision: 'HOLD',
    pendingIndependentEvidence: [
      'manifest provenance, setup, scene and hardware identity',
      'physical disclosure and render costs',
      'host CPU and allocation evidence',
      'rollback and round-reset checks',
      'Kit load verdict and independent review'
    ]
  };
}
module.exports = { audit, lockOf };
if (require.main === module) {
  const [manifest, lock, records] = process.argv.slice(2);
  console.log(
    JSON.stringify(
      audit(fs.readFileSync(manifest), lock, () => JSON.parse(fs.readFileSync(records, 'utf8'))),
      null,
      2
    )
  );
}
