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
  /* #879 3f: the hedge gap census. One angle bin per hedge candidate his own hedge blinds; a wider gap sees whatever a
     narrower one does; no variant rescues more blocked-late searches than were tested. On this lab the blind hedge
     candidates sit 20-45 degrees off their facing, so only a 2 m gap stood in serves them. */
  assert.ok(t.gapCandidates > 0, 'fixture: hedge candidates blinded by their own hedge');
  assert.ok(
    t.gapCandidates <= (t.blindBy['own-cover'] || 0),
    'gap candidates are own-cover blind candidates'
  );
  assert.equal(
    Object.values(t.gapAngle).reduce((x, y) => x + y, 0),
    t.gapCandidates,
    'one angle bin per gap candidate'
  );
  for (const pos of ['behind', 'in-gap'])
    for (const [narrow, wide] of [
      ['0.8', '1.2'],
      ['1.2', '2']
    ])
      assert.ok(
        (t.gapSees[pos + '-' + narrow] || 0) <= (t.gapSees[pos + '-' + wide] || 0),
        pos + ': a ' + wide + ' m gap sees what a ' + narrow + ' m gap does'
      );
  assert.ok(
    (t.gapSees['in-gap-2'] || 0) > 0 && !t.gapSees['behind-0.8'],
    'fixture: ' + JSON.stringify(t.gapSees)
  );
  assert.ok(t.blockedLateGap.searches <= (t.searchClass['blocked-late'] || 0));
  Object.keys(t.blockedLateGap).forEach(k =>
    assert.ok(t.blockedLateGap[k] <= t.blockedLateGap.searches, 'rescues within the tested searches: ' + k)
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
/* #879 unlock-single dig: the lone lab man staged 6 m past his wall toward the enemy, calm, so the wall's slots lie
   more than 10 m behind him on his goal axis and the order line alone holds them. Every unlock-single search names the
   gate that held its nearest one-gate candidate, once. With the wall's shape given a notch over its whole length,
   every such slot reads as a hedge firing-gap slot. */
function stagedUnlock(notched) {
  const w = range('labMode=soldier&labRole=rifleman', { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  man.root.position.z = -6;
  if (notched)
    for (const fp of w.sim.obstacles.__physicalFootprints || [])
      if (fp.shape === 'obb') fp.notches = [{ u0: -50, u1: 50, top0: 0, top1: 0 }];
  new Function('window', PROBE)(w.root);
  const P = w.root.BattleProbes['cover-eligibility'];
  P.start(w.sim);
  for (let i = 0; i < 120; i++) w.lab.advance(1);
  return P.report(w.sim).total;
}
{
  const u = stagedUnlock(false),
    best = u.unlockSingleBest,
    total = Object.values(best).reduce((a, g) => a + g.searches, 0);
  assert.ok(u.searchClass['unlock-single'] > 0, 'fixture: unlock-single searches');
  assert.equal(total, u.searchClass['unlock-single'], 'one gate per unlock-single search');
  assert.ok(best['behind-order-line'].searches > 0, 'the order line holds the slots behind him');
  for (const [gate, g] of Object.entries(best)) {
    for (const k of ['byType', 'margin', 'distance'])
      assert.equal(
        Object.values(g[k]).reduce((a, b) => a + b, 0),
        g.searches,
        gate + ': one ' + k + ' per search'
      );
    assert.equal(g.gapSlots, 0, gate + ': no gap slots on this wall');
  }
  assert.ok(
    Object.keys(best['behind-order-line'].margin).every(k => k !== 'n/a'),
    'the order line fails by a distance'
  );
  const v = stagedUnlock(true).unlockSingleBest;
  for (const [gate, g] of Object.entries(v)) assert.equal(g.gapSlots, g.searches, gate + ': all gap slots');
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
