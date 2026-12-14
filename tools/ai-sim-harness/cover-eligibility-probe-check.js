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
  /* At the 26 m radius (#879 R off), where the lab's searches fail in every way the probe classes; at 50 m they all
     select. */
  const w = range('labMode=squad&coverSearchRange=0', { controller: true }),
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
/* #879 item 3a: every blind candidate is counted once by type, once by height band and once by what blinds him; each
   blocked-late search gets one corner verdict; selected slots carry their kind. */
{
  const blind = Object.values(t.blindType).reduce((x, y) => x + y, 0);
  assert.ok(blind > 0, 'fixture: blind candidates at 26 m');
  assert.equal(
    Object.values(t.blindHeight).reduce((x, y) => x + y, 0),
    blind,
    'one height band per blind candidate'
  );
  assert.equal(
    Object.values(t.blindBy).reduce((x, y) => x + y, 0),
    blind,
    'one blinder per blind candidate'
  );
  assert.ok(
    Object.keys(t.blindBy).every(k => ['own-cover', 'other-cover', 'ground', 'unknown'].includes(k)),
    'known blinders: ' + JSON.stringify(t.blindBy)
  );
  const bc = t.blockedLateCorner;
  assert.equal(
    bc.either + bc.neither,
    t.searchClass['blocked-late'] || 0,
    'one corner verdict per blocked-late search'
  );
  assert.equal(
    Object.values(t.selectedType).reduce((x, y) => x + y, 0),
    t.searchClass.selected || 0,
    'one kind per selected search'
  );
}
/* #879 census: the lone lab with its wall 98 m off and the default 26 m search finds no candidate; the census puts
   the nearest sheltering slot in the 75-100 m bin. */
{
  const w = range('labMode=soldier&labRole=rifleman', { controller: true });
  w.lab.configure({ targetDistanceM: 120, coverOffsetM: 100 });
  w.lab.reset();
  if (!w.root.BattleTacticalController.controls(w.sim, w.sim.rosterOf('us')[0].squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  new Function('window', PROBE)(w.root);
  const P = w.root.BattleProbes['cover-eligibility'];
  P.start(w.sim);
  for (let i = 0; i < 200; i++) w.lab.advance(1);
  const u = P.report(w.sim).bySide.us;
  assert.ok(u && u.noCandidate > 0, 'fixture: searches with no candidate');
  assert.ok(u.nearestSheltering['75-100m'] > 0, 'census: ' + JSON.stringify(u.nearestSheltering));
  assert.equal(
    Object.values(u.nearestSheltering).reduce((x, y) => x + y, 0),
    u.noCandidate,
    'one census bin per no-candidate search'
  );
}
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
