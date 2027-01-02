// Spec 027 T013. Short deterministic fixtures only; no socket or load launch.
import assert from 'node:assert/strict';
import { inputEvidence } from './input-evidence.mjs';
import { Room } from './room.mjs';

const command = (seq, extra = {}) => ({ type: 'input', seq, x: 0, z: 0, aim: 0, stance: 0, ...extra });
const initial = () => {
  const trace = inputEvidence(1);
  trace.record(2, 'idle');
  trace.record(0, 'input', command(1), false);
  return trace;
};
// The JSON field insertion order, connection order, and explicit false
// defaults cannot change the fingerprint of the same selected requests.
const a = initial(),
  b = inputEvidence(1);
b.record(0, 'input', { stance: 0, ...command(1), fire: false, steady: false }, false);
b.record(2, 'idle');
const prefix = a.finish(1);
assert.deepEqual(b.finish(1), prefix);
assert.equal(prefix.seats, 2);
assert.equal(prefix.selected, 1);
assert.match(prefix.historySha256, /^[a-f0-9]{64}$/);
for (const variant of ['input', 'inactive', 'idle', 'fire', 'sequence', 'seat']) {
  const control = initial(),
    candidate = initial();
  control.finish(1);
  candidate.finish(1);
  control.record(0, 'input', command(2), false);
  control.record(2, 'idle');
  if (variant === 'inactive' || variant === 'idle') candidate.record(0, variant);
  else
    candidate.record(
      variant === 'seat' ? 1 : 0,
      'input',
      command(variant === 'sequence' ? 3 : 2, variant === 'input' ? { x: 1 } : {}),
      variant === 'fire'
    );
  candidate.record(2, 'idle');
  assert.notEqual(candidate.finish(2).historySha256, control.finish(2).historySha256, variant);
}
assert.throws(() => a.finish(3), /Non-contiguous/);
assert.notEqual(inputEvidence(2).finish(1).historySha256, inputEvidence(1).finish(1).historySha256);
// An unchanged main window cannot hide a changed warm-up tick.
const early = initial(),
  late = inputEvidence(1);
early.finish(1);
late.record(0, 'idle');
late.record(2, 'idle');
late.finish(1);
for (const trace of [early, late]) trace.record(0, 'input', command(1), false);
assert.notEqual(early.finish(2).historySha256, late.finish(2).historySha256);

function fixture(options, trace, change = '') {
  const room = new Room({ squads: 1, seed: 3, ...options });
  assert.ok(room.deploy('a', 'us'));
  assert.ok(room.deploy('b', 'ge'));
  const frames = [],
    evidence = [];
  // Matched first-tick input and one later selected input; changing the
  // time relative to the expiry boundary changes selected input history.
  assert.ok(room.input('a', command(1), 0));
  for (const now of [100, 200, 400]) {
    if (now === 200 && change === 'delayed') assert.ok(room.input('a', command(2), 100));
    if (now === 400 && change === 'inactive') room.seats.get('b').body.downed = true;
    const frame = room.tick(now, trace?.record);
    frames.push(frame.frames.map(f => f.bytes));
    if (trace) evidence.push(trace.finish(Math.round(frame.state.time * 10)));
  }
  return { frames, evidence };
}
const wide = { wideControl: true },
  personal = { g8Visibility: true };
for (const options of [{}, wide, personal]) {
  const plain = fixture(options),
    measured = fixture(options, inputEvidence(1));
  assert.deepEqual(measured.frames, plain.frames);
  assert.deepEqual(
    measured.evidence.map(f => f.selected),
    [1, 1, 0]
  );
}
const control = fixture(wide, inputEvidence(1)).evidence;
assert.deepEqual(fixture(personal, inputEvidence(1)).evidence, control);
assert.notEqual(
  fixture(wide, inputEvidence(1), 'delayed').evidence.at(-1).historySha256,
  control.at(-1).historySha256
);
assert.notEqual(
  fixture(wide, inputEvidence(1), 'inactive').evidence.at(-1).historySha256,
  control.at(-1).historySha256
);
console.log(
  'Selected-input evidence passed: canonical rows, warm-up, expiry, changed request, inactive and three unchanged room modes'
);
