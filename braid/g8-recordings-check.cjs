// Exercise ingestion, never accept a real study from test data.
'use strict';
const assert = require('node:assert/strict');
const { report, readStudy } = require('./g8-offline/recordings.cjs');
const pictures = Array.from({ length: 12 }, (_, i) => ({
  battle: 'battle' + i,
  fork: 'fork' + i,
  arm: i % 2 ? 'a' : 'b',
  main: 'one',
  other: 'two',
  spare: 's',
  horizon: 60,
  dualThreat: true,
  protectedExit: true,
  freeNonReserve: true,
  credible: true,
  healthyMain: true,
  concentrated: true,
  knownStrength: true,
  legalContrast: true
}));
const manifest = { build: 'a'.repeat(40), lock: 'synthetic', pictures };
const make = () => ({
  build: manifest.build,
  lock: manifest.lock,
  records: pictures.map(({ battle, fork }, i) => {
    const row = kind => ({
      kind,
      recording: fork + '/' + kind,
      fork,
      main: 'one',
      spare: 's',
      complete: true,
      defender: 'd',
      losses: 0,
      seconds: 90,
      capture: null,
      progress: Array(61).fill(0),
      held: Array(60).fill(null)
    });
    return {
      battle,
      fork,
      control: { ...row('observe'), arrival: null },
      treatment: { ...row('demonstration'), result: ['refused', 'aborted', 'timeout', 'failed'][i % 4] }
    };
  })
});
// CI validates the handoff shape. Only the optional pinned observer can
// calculate a numeric result. Missing pairs stay in the denominator.
const observer = process.argv[2]
  ? readStudy(process.argv[2])
  : {
      freeze: p => p,
      study: (p, m) => ({ rows: p.map(r => m.get(r.fork)?.treatment ?? null) })
    };
function run(change) {
  const input = make();
  change?.(input, input.records[0], input.records[1]);
  return report(observer, manifest, () => input);
}
const complete = run(input => input.records.reverse());
assert.deepEqual(complete.missing, []);
assert.deepEqual(
  complete.rows.map(r => r.result),
  make().records.map(r => r.treatment.result)
);
for (const change of [
  input => input.records.shift(),
  (_, r) => delete r.control,
  (_, r) => delete r.treatment.recording
]) {
  const partial = run(change);
  assert.deepEqual(partial.missing, ['battle0']);
  assert.equal(partial.rows.length, 12);
  if (process.argv[2]) assert.equal(partial.numeric, null);
}
for (const change of [
  input => (input.lock = 'another'),
  input => (input.build = 'b'.repeat(40)),
  (input, row) => input.records.push(row),
  (_, row) => (row.battle = 'unmatched'),
  (_, row) => (row.control.fork = 'wrong'),
  (_, row, b) => (b.control.recording = row.treatment.recording)
])
  assert.throws(() => run(change));
assert.throws(
  () =>
    report(observer, { ...manifest, pictures: [pictures[0], pictures[0]] }, () =>
      assert.fail('opened outcomes')
    ),
  /Repeated fork|repeated opportunity/
);
if (process.argv[2]) {
  assert.equal(complete.numeric, false);
  assert.match(complete.causal, /pending/);
}
console.log(
  'G8 intake passed: preserved four non-success outcomes, missing pairs and duplicate rejection',
  process.argv[2] ? 'with pinned observer' : 'without outcome scoring'
);
