#!/usr/bin/env node
'use strict';
/* scripts/probes/cover-eligibility.js (#879 item 2) on the squad Skills Lab under the real tactical controller: it
   names take-cover's stopping pre-gate, or counts the search's per-slot filters, choice gates and outcome, through
   Engagement's observe-only BattleCoverEligibilityObserver. The battle ends the same with and without it. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/cover-eligibility.js'), 'utf8');

function play(withProbe) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  let P = null;
  if (withProbe) {
    new Function('window', PROBE)(w.root);
    P = w.root.BattleProbes['cover-eligibility'];
    P.start(sim);
  }
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    if (P) P.sample(sim);
  }
  const end = sim._roster.us
    .concat(sim._roster.ge)
    .map(m => [
      m.id,
      +m.root.position.x.toFixed(6),
      +m.root.position.z.toFixed(6),
      m.eng && m.eng.state,
      m.hp
    ]);
  return { report: P && P.report(sim), end, observer: w.root.BattleCoverEligibilityObserver };
}

const on = play(true),
  off = play(false),
  t = on.report.total;
assert.deepEqual(on.end, off.end, 'observe only: the battle ends the same without the probe');
assert.equal(on.observer, null, 'the report detaches the hook');
assert.ok(t.searches > 0, 'take-cover searches are counted');
assert.equal(
  Object.values(t.outcome).reduce((a, b) => a + b, 0),
  t.searches,
  'every search has one outcome'
);
assert.ok(t.outcome.selected > 0, 'some searches select a slot');
assert.ok(t.filter.candidate > 0, 'candidates are counted');
assert.ok(
  Object.keys(t.filter).every(k =>
    ['candidate', 'out-of-range', 'faces-away', 'no-shelter', 'held', 'poor-quality'].includes(k)
  ),
  'only the known per-slot filters: ' + Object.keys(t.filter)
);
assert.ok(Object.keys(t.choice).length > 0, 'choice-gate refusals are counted');
assert.ok(t.cadence > 0 && Object.keys(t.preGate).length > 0, 'pre-gates are counted, cadence apart');
assert.ok(on.report.bySide.us && on.report.bySide.ge, 'per side');
/* Gate co-occurrence: every search is classed once, and the classes are the known ones. */
assert.equal(
  Object.values(t.searchClass).reduce((x, y) => x + y, 0),
  t.searches,
  'every search has one class: ' + JSON.stringify(t.searchClass)
);
assert.ok(
  Object.keys(t.searchClass).every(k =>
    ['selected', 'no-candidate', 'blocked-late', 'unlock-single', 'unlock-pair', 'locked'].includes(k)
  ),
  'known classes only'
);
assert.equal(t.searchClass.selected, t.outcome.selected || 0, 'selected searches match the outcome count');
assert.ok(t.late.qualified >= t.outcome.selected, 'each selected search had a qualified candidate');
console.log(
  'cover-eligibility-probe-check: OK (' +
    t.searches +
    ' searches, selected ' +
    t.outcome.selected +
    '; filter ' +
    JSON.stringify(t.filter) +
    '; choice ' +
    JSON.stringify(t.choice) +
    ')'
);
