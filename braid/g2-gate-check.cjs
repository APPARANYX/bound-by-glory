#!/usr/bin/env node
/* The G1 + G2a/G2b cumulative gate's own check (scripts/braid-handoff/census/generals/g2-gate.js, g2-gate.json), for CI. Sol 8068574905, rows 1-18.
 *
 *   rows      each of the 18 rows on a passing cell, one step past its bar, at the bar, and with its denominator missing (PENDING, which
 *             fails strict); rows 1-7 are the G1 bars restored for the cumulative stack
 *   measures  the G2 missions the force traces, consolidation seconds and its exits, unchanged responses, qualifying G2b episodes, the
 *             static scan for direct force-to-soldier writes, whole-battle casualties
 *   sets      g1 is spent and never run; g1-reserve only for the head Kit gated, with every arm
 *   end to end  a frozen run of a one-battle test set with all six arms, then the judgement (a pending cell fails; a passing one passes;
 *             tampered, one-armed or ungated results are refused). The real seeds are never played here.
 * g2-gate-mutants.cjs changes the rows, the measures and the guards and confirms this file fails on every change.
 */
'use strict';
var assert = require('assert');
var cp = require('child_process');
var fs = require('fs');
var os = require('os');
var path = require('path');
var DIR = path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals');
var G = require(path.join(DIR, 'census-guard.js'));
var P = require(path.join(DIR, 'principles-census.js'));
var M = require(path.join(DIR, 'momentum-census.js'));
var GATE2 = require(path.join(DIR, 'g2-gate.js'));
var PARAMS2 = JSON.parse(fs.readFileSync(path.join(DIR, 'g2-gate.json'))).params;
var PARAMS1 = JSON.parse(fs.readFileSync(path.join(DIR, 'g1-gate.json'))).params;
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'g2-gate-'));
var clone = x => JSON.parse(JSON.stringify(x));
var tests = [];
var test = (name, fn) => tests.push([name, fn]);

/* ================== the rows ================== */
var empty = P.analyse({
  seconds: 5,
  sample: 5,
  objectives: [{ id: 'A', x: 0, z: 0, r: 20 }],
  roster: {},
  samples: [0, 5].map(t => ({
    t: t,
    owners: { A: 'neutral' },
    men: {},
    gens: [
      { side: 0, focus: 'A', orders: [] },
      { side: 1, focus: 'A', orders: [] }
    ],
    px: { f: [], truth: {}, posture: {} }
  })),
  events: [],
  termKeys: [],
  rates: {},
  end: { time: 600, ended: false, winner: null, summary: { culminations: 0, captures: 0 } }
});
/* An aggregate that meets every G1 bar against BASE, with the G2 measures at a healthy middle; patch edits it. */
function agg(patch) {
  var a = P.aggregate([clone(empty)]);
  a.battles = 9;
  a.momentum.windows = 400;
  a.momentum.blind = 0;
  a.momentum.mainLongStalls = 10;
  a.momentum.lostInLong = 100;
  a.momentum.captures = 20;
  a.preserve.longMin = 50;
  a.preserve.battleMin = 180;
  a.displace = {
    all: 4,
    productive: 4,
    unproductive: 0,
    untraced: 0,
    stale: 0,
    noResult: 0,
    weightEvents: 6
  };
  a.conc = Object.assign({}, a.conc, {
    mainSamples: 100,
    attackSamples: 100,
    mainSplit: 0,
    shareOk: 100,
    unnamedSecondary: 0,
    culmAdds: 0,
    supportMissions: 0,
    supportLegal: 0,
    supportUnseen: 0,
    supportSamples: 0,
    capturesSeen: 0,
    capturesBySupport: 0,
    supportIllegal: {
      incomplete: 0,
      focus: 0,
      notAttacking: 0,
      stuck: 0,
      share: 0,
      consolidating: 0,
      culminated: 0
    }
  });
  a.timing = Object.assign({}, a.timing, {
    culmMarks: 5,
    reversals: 1,
    untracedReversals: 0,
    dwellBreaks: 0,
    release: {
      n: 3,
      legal: 3,
      illegal: 0,
      unnamedPlug: 0,
      backstop: 0,
      heldUp: 0,
      below60: 0,
      counter: 0,
      other: 0
    }
  });
  a.know = Object.assign({}, a.know, { decisions: 6, blindDecisions: 0, epochChecks: 50, earlyJudged: 0 });
  a.cas = { n: 100 };
  a.consol = { sides: 18, seconds: 3000, still: 10, exits: 4, evidenced: 4, clockOnly: 0, unnamed: 0 };
  a.distress = {
    episodes: 12,
    nothing: 5,
    unchanged: 3,
    g2Named: 6,
    lost90: 20,
    seen90: 12,
    by: {
      'overrun, route out': {
        n: 4,
        nothing: 0,
        destroyed: 1,
        halved: 0,
        contact: 0,
        recovered: 3,
        lost: 6,
        seen: 4
      },
      'overrun, no route': {
        n: 4,
        nothing: 0,
        destroyed: 2,
        halved: 0,
        contact: 0,
        recovered: 2,
        lost: 8,
        seen: 4
      },
      'pinned, route out': {
        n: 4,
        nothing: 0,
        destroyed: 0,
        halved: 0,
        contact: 0,
        recovered: 4,
        lost: 6,
        seen: 4
      }
    },
    qual: { n: 4, seen: 4, lost: 3, kinds: { 'overrun, route out': 2, 'overrun, no route': 2 } }
  };
  a.posture = {
    episodes: 12,
    manSamples: 1000,
    attackSamples: 100,
    shelteredSamples: 700,
    rounds: 50,
    manMin: 80,
    closed: 1,
    closeMetres: 60,
    reportSamples: 200,
    reportFresh: 195
  };
  a.mobility = Object.assign({}, a.mobility, { orderChanges: 40, squadBattles: 60, squadMinutes: 600 });
  a.g2 = {
    missions: 8,
    defendObserve: 4,
    pullBacks: 2,
    pullBackLegal: 2,
    pullBackIllegal: { stale: 0, noRoute: 0, unmeasured: 0 },
    inPlace: 2,
    inPlaceLegal: 2,
    inPlaceIllegal: { incomplete: 0, noAssault: 0, notReplaced: 0, reassignedEarly: 0 },
    assaultIssued: 0,
    protectedSamples: 0
  };
  if (patch) patch(a);
  return a;
}
// the prior stack: many assaults and distress, long consolidation-free stalls, legacy displacements
var B = patch =>
  agg(a => {
    a.conc.unnamedSecondary = 400;
    a.timing.release.illegal = 2;
    a.displace = { all: 9, productive: 0, unproductive: 9, untraced: 9, stale: 0, noResult: 9 };
    a.consol = { sides: 18, seconds: 0, still: 0, exits: 0, evidenced: 0, clockOnly: 0, unnamed: 0 };
    a.distress = {
      episodes: 30,
      nothing: 20,
      unchanged: 20,
      g2Named: 0,
      lost90: 60,
      seen90: 30,
      by: {},
      qual: { n: 0, seen: 0, lost: 0, kinds: {} }
    };
    a.posture = {
      episodes: 30,
      manSamples: 2000,
      attackSamples: 600,
      shelteredSamples: 800,
      rounds: 90,
      manMin: 160,
      closed: 8,
      closeMetres: -50,
      reportSamples: 400,
      reportFresh: 300
    };
    a.mobility.orderChanges = 20;
    a.g2 = { missions: 0 };
    patch && patch(a);
  });
// G1-only: stalls fixed, long consolidations, few distress episodes, its comparators for rows 8, 9, 14, 16, 17
var G1 = patch =>
  agg(a => {
    a.momentum.mainLongStalls = 3;
    a.consol = { sides: 18, seconds: 3600, still: 10, exits: 1, evidenced: 0, clockOnly: 1, unnamed: 1 };
    a.distress = {
      episodes: 6,
      nothing: 4,
      unchanged: 4,
      g2Named: 0,
      lost90: 10,
      seen90: 6,
      by: {
        'overrun, route out': {
          n: 2,
          nothing: 0,
          destroyed: 1,
          halved: 0,
          contact: 0,
          recovered: 1,
          lost: 4,
          seen: 2
        },
        'overrun, no route': {
          n: 4,
          nothing: 0,
          destroyed: 4,
          halved: 0,
          contact: 0,
          recovered: 0,
          lost: 6,
          seen: 4
        }
      },
      qual: { n: 0, seen: 0, lost: 0, kinds: {} }
    };
    a.g2 = { missions: 0 };
    patch && patch(a);
  });
// the cumulative candidate: passes every row
var C = patch =>
  agg(a => {
    a.momentum.mainLongStalls = 3;
    a.momentum.lostInLong = 40;
    a.momentum.captures = 19;
    a.consol = { sides: 18, seconds: 2000, still: 5, exits: 4, evidenced: 4, clockOnly: 0, unnamed: 0 };
    // fewer distress episodes end badly than in G1-only: destroyed 3 of 12 (G1-only 5), men lost 8 (G1-only 10)
    a.distress.lost90 = 8;
    a.distress.by['overrun, no route'].destroyed = 2;
    a.distress.by['overrun, route out'].destroyed = 1;
    a.distress.by['pinned, route out'].destroyed = 0;
    patch && patch(a);
  });
var SCAN = { violations: [], reads: {}, writes: [] };
var ctx = o =>
  Object.assign(
    {
      params: PARAMS2,
      g1params: PARAMS1,
      scan: SCAN,
      reset: { leaks: [], other: [] },
      flagoff: { baseline: ['a', 'b'], flagoff: ['a', 'b'] }
    },
    o || {}
  );
var rows = (b, g, c, o) => GATE2.g2Rules(b, g, c, ctx(o));
var status = (rs, id) => {
  var r = rs.filter(x => x.id === id)[0];
  assert.ok(r, 'no rule ' + id);
  return r.status;
};
var detail = (rs, id) => rs.filter(x => x.id === id)[0].detail;
var cand = (patch, o) => rows(B(), G1(), C(patch), o);

test('a cumulative candidate that meets every bar passes every row, 18 of them', function () {
  var rs = rows(B(), G1(), C());
  rs.forEach(r => assert.equal(r.status, 'PASS', r.id + ': ' + r.detail));
  var numbers = {};
  rs.forEach(r => (numbers[r.row] = 1));
  assert.deepEqual(
    Object.keys(numbers).map(Number),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    'rows ' + Object.keys(numbers)
  );
});
test('the control: G1-only as the candidate fails the mechanism rows (it consolidates as long as itself), and the prior stack fails the G1 bars', function () {
  var rs = rows(B(), G1(), G1());
  assert.equal(status(rs, 'g2.consolidation'), 'FAIL', 'row 8');
  assert.equal(status(rs, 'g2.still'), 'FAIL', 'row 9');
  assert.equal(status(rs, 'g2.exits'), 'FAIL', 'row 10: its one exit is clock-only');
  var same = rows(B(), G1(), B());
  assert.equal(status(same, 'g1.mainLong'), 'FAIL');
  assert.equal(status(same, 'g1.lostLong'), 'FAIL');
  assert.equal(status(same, 'g1.displacement'), 'FAIL');
});
test('judging a cell changes none of its inputs', function () {
  var b = B(),
    g = G1(),
    c = C(x => delete x.consol);
  var before = JSON.stringify([b, g, c]);
  rows(b, g, c);
  assert.equal(JSON.stringify([b, g, c]), before);
});
test('rows 1-7: the G1 bars carry over, each respawn/truck cell on its own', function () {
  assert.equal(
    status(
      cand(c => (c.momentum.captures = 17)),
      'g1.captures'
    ),
    'FAIL',
    'row 1: 17/20 = 0.85'
  );
  assert.equal(
    status(
      cand(c => (c.momentum.captures = 18)),
      'g1.captures'
    ),
    'PASS',
    '0.90'
  );
  assert.equal(
    status(
      cand(c => (c.momentum.mainLongStalls = 8)),
      'g1.mainLong'
    ),
    'FAIL',
    'row 2'
  );
  assert.equal(
    status(
      cand(c => (c.momentum.lostInLong = 81)),
      'g1.lostLong'
    ),
    'FAIL',
    'row 3'
  );
  assert.equal(
    status(
      cand(c => (c.preserve.longMin = 56)),
      'g1.time'
    ),
    'FAIL',
    'row 4'
  );
  assert.equal(
    status(
      cand(
        c => (c.displace = Object.assign({}, c.displace, { unproductive: 1, noResult: 1, productive: 3 }))
      ),
      'g1.displacement'
    ),
    'FAIL',
    'row 5'
  );
  assert.equal(
    status(
      cand(c => (c.conc.shareOk = 80)),
      'g1.power'
    ),
    'FAIL',
    'row 5'
  );
  assert.equal(
    status(
      cand(c => (c.conc.unnamedSecondary = 1)),
      'g1.unnamed'
    ),
    'FAIL',
    'row 6'
  );
  assert.equal(
    status(
      cand(c => (c.conc.supportIllegal.stuck = 1)),
      'g1.support'
    ),
    'FAIL',
    'row 6'
  );
  assert.equal(
    status(
      cand(c => (c.conc.culmAdds = 1)),
      'g1.culmAdds'
    ),
    'FAIL',
    'row 6'
  );
  assert.equal(
    status(
      cand(c => (c.timing.release.illegal = 1)),
      'g1.release'
    ),
    'FAIL',
    'row 6'
  );
  assert.equal(
    status(
      cand(c => (c.timing.untracedReversals = 1)),
      'g1.reversals'
    ),
    'FAIL',
    'row 6'
  );
  assert.equal(
    status(
      cand(() => {}, { scan: { violations: ['rt.i.hp'], reads: {}, writes: [] } }),
      'g1.beliefs'
    ),
    'FAIL',
    'row 7'
  );
  assert.equal(
    status(
      cand(() => {}, { reset: { leaks: ['ledgers'], other: [] } }),
      'g1.reset'
    ),
    'FAIL',
    'row 7'
  );
  var rs = rows(B(), G1(), C());
  var rowOf = id => rs.filter(r => r.id === id)[0].row;
  assert.deepEqual(
    [
      'g1.captures',
      'g1.mainLong',
      'g1.lostLong',
      'g1.time',
      'g1.displacement',
      'g1.power',
      'g1.unnamed',
      'g1.release',
      'g1.epoch'
    ].map(rowOf),
    [1, 2, 3, 4, 5, 5, 6, 6, 7]
  );
});
test('row 7: whole-battle losses <= 1.10x, A to B to A <= baseline + 2, flag-off exactness', function () {
  assert.equal(
    status(
      cand(c => (c.cas.n = 110)),
      'g2.losses'
    ),
    'PASS',
    '1.10'
  );
  assert.equal(
    status(
      cand(c => (c.cas.n = 111)),
      'g2.losses'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rows(
        B(b => (b.cas.n = 0)),
        G1(),
        C()
      ),
      'g2.losses'
    ),
    'PENDING',
    'no casualties in the prior stack'
  );
  assert.equal(
    status(
      cand(c => (c.timing.reversals = 3)),
      'g2.flips'
    ),
    'PASS',
    'baseline 1 + 2'
  );
  assert.equal(
    status(
      cand(c => (c.timing.reversals = 4)),
      'g2.flips'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: { baseline: ['a', 'b'], flagoff: ['a', 'x'] } }),
      'g2.flagoff'
    ),
    'FAIL',
    'one battle differs'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: { baseline: ['a', 'b'], flagoff: ['a'] } }),
      'g2.flagoff'
    ),
    'FAIL',
    'a battle missing'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: null }),
      'g2.flagoff'
    ),
    'PENDING',
    'no flagoff arm in the run'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: { baseline: ['a'], flagoff: [] } }),
      'g2.flagoff'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: { baseline: [undefined], flagoff: [undefined] } }),
      'g2.flagoff'
    ),
    'PENDING',
    'a battle without its trace hash is not a match'
  );
  assert.equal(
    status(
      cand(() => {}, { flagoff: { baseline: ['a'], flagoff: [undefined] } }),
      'g2.flagoff'
    ),
    'PENDING',
    'one missing hash is not a match'
  );
});
test('row 8: consolidation seconds per battle-side C/G <= 0.70', function () {
  var at = s =>
    status(
      rows(
        B(),
        G1(),
        C(c => (c.consol.seconds = s))
      ),
      'g2.consolidation'
    );
  assert.equal(at(2520), 'PASS', '3600 x 0.70 = 2520');
  assert.equal(at(2521), 'FAIL');
  var bySide = rows(
    B(),
    G1(),
    C(c => ((c.consol.seconds = 2000), (c.consol.sides = 9)))
  );
  assert.equal(
    status(bySide, 'g2.consolidation'),
    'FAIL',
    'the same seconds over fewer battle-sides is more per side'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.seconds = 0)),
        C()
      ),
      'g2.consolidation'
    ),
    'PENDING',
    'G1-only never consolidated: nothing to reduce'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol = undefined)),
        C()
      ),
      'g2.consolidation'
    ),
    'PENDING',
    'not measured'
  );
});
test('row 9: battle-sides still consolidating at 600 s <= ceil(G/2)', function () {
  var at = n =>
    status(
      rows(
        B(),
        G1(),
        C(c => (c.consol.still = n))
      ),
      'g2.still'
    );
  assert.equal(at(5), 'PASS', 'ceil(10/2)');
  assert.equal(at(6), 'FAIL');
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.still = 7)),
        C(c => (c.consol.still = 4))
      ),
      'g2.still'
    ),
    'PASS',
    'ceil(7/2) = 4'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.still = 7)),
        C(c => (c.consol.still = 5))
      ),
      'g2.still'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.still = 0)),
        C()
      ),
      'g2.still'
    ),
    'PENDING',
    'none was still consolidating: no denominator'
  );
});
test('row 10: every consolidation exit names a fresh post-distress report showing a change; zero exits is PENDING', function () {
  assert.equal(
    status(
      cand(c => ((c.consol.exits = 4), (c.consol.clockOnly = 1), (c.consol.evidenced = 3))),
      'g2.exits'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => ((c.consol.exits = 4), (c.consol.unnamed = 1), (c.consol.clockOnly = 1))),
      'g2.exits'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => ((c.consol.exits = 0), (c.consol.evidenced = 0))),
      'g2.exits'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      cand(c => (c.consol.exits = undefined)),
      'g2.exits'
    ),
    'PENDING'
  );
});
test('row 11: 8 episodes an arm; those with no changed response <= 30%', function () {
  var at = (n, u) =>
    status(
      cand(c => ((c.distress.episodes = n), (c.distress.unchanged = u))),
      'g2.episodes'
    );
  assert.equal(at(10, 3), 'PASS');
  assert.equal(at(10, 4), 'FAIL', '40%');
  assert.equal(at(8, 2), 'PASS', '25%');
  assert.equal(at(8, 3), 'FAIL', '37%');
  assert.equal(at(7, 0), 'PENDING', 'a sparse arm is PENDING, not a pass');
  assert.equal(at(0, 0), 'PENDING');
});
test('row 12: no assault orders to a protected squad; attacking man-time, closing and shelter against the baseline', function () {
  assert.equal(
    status(
      cand(c => (c.g2.assaultIssued = 1)),
      'g2.assault'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => (c.g2.missions = 0)),
      'g2.assault'
    ),
    'PENDING',
    'no protected mission traced'
  );
  var at = f =>
    status(
      cand(c => f(c.posture)),
      'g2.attacking'
    );
  assert.equal(
    at(p => (p.attackSamples = 300)),
    'PASS',
    '0.30 against the baseline 0.30'
  );
  assert.equal(
    at(p => (p.attackSamples = 301)),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => (c.posture.closeMetres = -1)),
      'g2.closing'
    ),
    'FAIL',
    'closing on average'
  );
  assert.equal(
    status(
      cand(c => (c.posture.closeMetres = 0)),
      'g2.closing'
    ),
    'PASS'
  );
  var sh = n =>
    status(
      cand(c => (c.posture.shelteredSamples = n)),
      'g2.shelter'
    );
  assert.equal(sh(500), 'PASS', '0.50 and the baseline 0.40');
  assert.equal(sh(499), 'FAIL', 'under 50%');
  assert.equal(
    status(
      rows(
        B(b => (b.posture.shelteredSamples = 1200)),
        G1(),
        C(c => (c.posture.shelteredSamples = 550))
      ),
      'g2.shelter'
    ),
    'FAIL',
    'over 50% but under the baseline 0.60'
  );
  ['g2.attacking', 'g2.closing', 'g2.shelter'].forEach(id =>
    assert.equal(
      status(
        cand(c => (c.posture.episodes = 7)),
        id
      ),
      'PENDING',
      id + ' with 7 episodes'
    )
  );
  ['g2.attacking', 'g2.closing', 'g2.shelter'].forEach(id =>
    assert.equal(
      status(
        rows(
          B(b => (b.posture.episodes = 7)),
          G1(),
          C()
        ),
        id
      ),
      'PENDING',
      id + ' with a thin baseline'
    )
  );
});
test('row 13: a fresh sitrep in 90% of protected samples, no direct writes, order churn <= baseline + 1 per squad-minute', function () {
  assert.equal(
    status(
      cand(c => (c.posture.reportFresh = 180)),
      'g2.reporting'
    ),
    'PASS',
    '180 of 200'
  );
  assert.equal(
    status(
      cand(c => (c.posture.reportFresh = 179)),
      'g2.reporting'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => (c.posture.episodes = 7)),
      'g2.reporting'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      cand(() => {}, { scan: { violations: [], reads: {}, writes: ['rt.f.x[j] ='] } }),
      'g2.writes'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(() => {}, { scan: { violations: [], reads: {} } }),
      'g2.writes'
    ),
    'PENDING',
    'the scan did not look'
  );
  // baseline 20 changes over 600 squad-minutes = 0.033; the candidate 40 / 600 = 0.067: well inside +1
  assert.equal(
    status(
      cand(() => {}),
      'g2.churn'
    ),
    'PASS'
  );
  assert.equal(
    status(
      cand(c => (c.mobility.orderChanges = 700)),
      'g2.churn'
    ),
    'FAIL',
    '1.17 a squad-minute against 0.033 + 1'
  );
  assert.equal(
    status(
      cand(c => (c.mobility.orderChanges = 620)),
      'g2.churn'
    ),
    'PASS',
    '1.03'
  );
  assert.equal(
    status(
      cand(c => (c.mobility.squadMinutes = 0)),
      'g2.churn'
    ),
    'PENDING'
  );
});
test('row 14: destruction and men lost in the 90 s after distress <= 0.90 x G1-only', function () {
  // G1-only: 5 destroyed, 10 lost. 0.9 x 5 = 4.5 -> 4; 0.9 x 10 = 9
  var at = (destroyedKeyN, lost) =>
    status(
      cand(
        c => (
          (c.distress.by['overrun, no route'].destroyed = destroyedKeyN),
          (c.distress.by['overrun, route out'].destroyed = 0),
          (c.distress.by['pinned, route out'].destroyed = 0),
          (c.distress.lost90 = lost)
        )
      ),
      'g2.harm'
    );
  assert.equal(at(4, 9), 'PASS');
  assert.equal(at(5, 9), 'FAIL', 'destroyed 5 of 5');
  assert.equal(at(4, 10), 'FAIL', 'men lost 10 of 10');
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by = {})),
        C()
      ),
      'g2.harm'
    ),
    'PENDING',
    'G1-only destroyed none: no denominator'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.lost90 = 0)),
        C()
      ),
      'g2.harm'
    ),
    'PENDING'
  );
});
test('row 15: pull-backs with fresh, known-reachable safer-area evidence: 100%; none traced is PENDING', function () {
  assert.equal(
    status(
      cand(c => ((c.g2.pullBackLegal = 1), (c.g2.pullBackIllegal.stale = 1))),
      'g2.pullBack'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => ((c.g2.pullBackLegal = 1), (c.g2.pullBackIllegal.noRoute = 1))),
      'g2.pullBack'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => ((c.g2.pullBackLegal = 1), (c.g2.pullBackIllegal.unmeasured = 1))),
      'g2.pullBack'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cand(c => ((c.g2.pullBacks = 0), (c.g2.pullBackLegal = 0))),
      'g2.pullBack'
    ),
    'PENDING'
  );
});
test('row 16: route-out overrun destruction no worse than G1-only and <= 4; no-route <= 0.5 x G1-only', function () {
  var ro = n =>
    status(
      cand(c => (c.distress.by['overrun, route out'].destroyed = n)),
      'g2.routeOut'
    );
  assert.equal(ro(1), 'PASS', 'G1-only 1');
  assert.equal(ro(2), 'FAIL', 'worse than G1-only');
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by['overrun, route out'].destroyed = 9)),
        C(c => (c.distress.by['overrun, route out'].destroyed = 5))
      ),
      'g2.routeOut'
    ),
    'FAIL',
    'better than G1-only but over 4'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by['overrun, route out'].destroyed = 9)),
        C(c => (c.distress.by['overrun, route out'].destroyed = 4))
      ),
      'g2.routeOut'
    ),
    'PASS',
    'exactly 4'
  );
  assert.equal(
    status(
      cand(c => (c.distress.by['overrun, route out'].n = 0)),
      'g2.routeOut'
    ),
    'PENDING',
    'no route-out overrun episode'
  );
  var nr = n =>
    status(
      cand(c => (c.distress.by['overrun, no route'].destroyed = n)),
      'g2.noRoute'
    );
  assert.equal(nr(2), 'PASS', 'half of 4');
  assert.equal(nr(3), 'FAIL');
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by['overrun, no route'].destroyed = 3)),
        C(c => (c.distress.by['overrun, no route'].destroyed = 1))
      ),
      'g2.noRoute'
    ),
    'PASS',
    'floor(1.5) = 1'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by['overrun, no route'].destroyed = 3)),
        C(c => (c.distress.by['overrun, no route'].destroyed = 2))
      ),
      'g2.noRoute'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.distress.by['overrun, no route'].destroyed = 0)),
        C()
      ),
      'g2.noRoute'
    ),
    'PENDING',
    'G1-only destroyed none: no denominator'
  );
});
test('row 17: men lost after qualifying G2b episodes <= 0.80 x G1-only, kind by kind', function () {
  // G1-only mean lost: overrun route out 4/2 = 2, overrun no route 6/4 = 1.5; the candidate has 2 + 2 episodes: expected 2x2 + 2x1.5 = 7; 0.8 x 7 = 5.6
  var at = lost =>
    status(
      cand(c => (c.distress.qual.lost = lost)),
      'g2.lost90'
    );
  assert.equal(at(5), 'PASS');
  assert.equal(at(6), 'FAIL');
  assert.equal(
    status(
      cand(c => (c.distress.qual = { n: 2, seen: 2, lost: 0, kinds: { 'pinned, route out': 2 } })),
      'g2.lost90'
    ),
    'PENDING',
    'G1-only has no episode of that kind'
  );
  assert.equal(
    status(
      cand(c => (c.distress.qual = { n: 0, seen: 0, lost: 0, kinds: {} })),
      'g2.lost90'
    ),
    'PENDING',
    'none observed'
  );
  assert.match(
    detail(
      cand(c => (c.distress.qual = { n: 0, seen: 0, lost: 0, kinds: {} })),
      'g2.lost90'
    ),
    /no qualifying G2b episode observed/,
    'and it says why'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(
          g => ((g.distress.by['overrun, route out'].lost = 0), (g.distress.by['overrun, no route'].lost = 0))
        ),
        C()
      ),
      'g2.lost90'
    ),
    'PENDING',
    'G1-only lost none'
  );
});
test('row 18: defend-in-place replaces the assault, holds to its expiry; none traced is PENDING', function () {
  ['incomplete', 'noAssault', 'notReplaced', 'reassignedEarly'].forEach(k => {
    assert.equal(
      status(
        cand(c => ((c.g2.inPlaceLegal = 1), (c.g2.inPlaceIllegal[k] = 1))),
        'g2.inPlace'
      ),
      'FAIL',
      k
    );
  });
  assert.equal(
    status(
      cand(c => ((c.g2.inPlace = 0), (c.g2.inPlaceLegal = 0))),
      'g2.inPlace'
    ),
    'PENDING'
  );
});
test('a missing or non-number G2 metric is PENDING for the rows that need it, never a pass, and never a throw', function () {
  var need = {
    consol: ['g2.consolidation', 'g2.still', 'g2.exits'],
    g2: ['g2.assault', 'g2.pullBack', 'g2.inPlace'],
    distress: ['g2.episodes', 'g2.routeOut', 'g2.lost90'],
    posture: ['g2.attacking', 'g2.closing', 'g2.shelter', 'g2.reporting'],
    mobility: ['g2.churn'],
    cas: ['g2.losses']
  };
  Object.keys(need).forEach(k => {
    var rs = rows(
      B(),
      G1(),
      C(c => delete c[k])
    );
    need[k].forEach(id => assert.equal(status(rs, id), 'PENDING', k + ' missing: ' + id));
    var rg = rows(
      B(),
      G1(g => delete g[k]),
      C()
    );
    var rb = rows(
      B(b => delete b[k]),
      G1(),
      C()
    );
    assert.ok(
      rg.length === rs.length && rb.length === rs.length,
      'a missing measure in G1-only or the baseline does not throw'
    );
  });
  assert.equal(
    status(
      cand(c => (c.cas.n = NaN)),
      'g2.losses'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      cand(c => (c.consol.seconds = undefined)),
      'g2.consolidation'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      cand(c => (c.posture.manSamples = 0)),
      'g2.attacking'
    ),
    'FAIL',
    'a zero share (NaN) is not a pass'
  );
});

/* ================== the measures ================== */
var rep = (age, strength, o) => [
  age,
  strength,
  0,
  (o && o.x) || 100,
  (o && o.z) || 0,
  (o && o.contact) || null,
  'B',
  null,
  (o && o.status) || 'advance',
  (o && o.src) != null ? o.src : null
];
function trace(spec) {
  var roster = {};
  ['us-s0', 'us-s1', 'us-r1'].forEach(sq => {
    for (var k = 0; k < 4; k++) roster[sq + '-' + k] = [sq, 0];
  });
  var samples = [];
  for (var t = 0; t <= spec.T; t += 5)
    samples.push({
      t: t,
      owners: { A: 'neutral', B: 'neutral', C: 'neutral' },
      men: spec.men ? spec.men(t) : {},
      gens: [0, 1].map(side => ({
        side: side,
        focus: 'B',
        main: 'B',
        rev: 0,
        orders: side === 0 ? spec.orders(t) : []
      })),
      px: {
        f: [0, 1].map(side => ({
          side: side,
          reps: side === 0 && spec.reps ? spec.reps(t) : {},
          act: {},
          safe: spec.safe || [-200, 0],
          axes: null,
          consol: side === 0 && spec.consol ? spec.consol(t) : null
        })),
        truth: {},
        posture: spec.posture ? spec.posture(t) : {}
      }
    });
  return {
    seconds: spec.T,
    sample: 5,
    objectives: [
      { id: 'A', x: 0, z: 0, r: 20 },
      { id: 'B', x: 300, z: 0, r: 20 },
      { id: 'C', x: 500, z: 0, r: 20 }
    ],
    roster: roster,
    samples: samples,
    events: spec.events || [],
    termKeys: [],
    rates: {},
    end: {
      time: spec.T,
      ended: false,
      winner: null,
      summary: { culminations: 0, captures: 0, kills: spec.kills || { us: 0, ge: 0 } }
    }
  };
}
var ev = (t, why, ages) => ({
  t: t,
  side: 0,
  action: 'distress',
  why: why,
  ages: ages || { 'us-s0': 3 },
  srcAges: ages || { 'us-s0': 3 }
});
test('the traced missions are read by name, kind and expiry, and nothing else counts', function () {
  var tr = trace({
    T: 100,
    orders: () => [],
    events: [
      ev(10, 'defendObserve us-s0: pinned, until 60 s'),
      ev(20, 'pullBackObserve us-s1: overrun, to B, until 45 s'),
      ev(30, 'defendInPlace us-r1: surrounded, until 30 s'),
      ev(40, 'defendInPlace us-s0: pinned'),
      { t: 50, side: 0, action: 'axis', why: 'defendObserve us-s0: pinned, until 60 s', ages: {} },
      ev(60, 'pull back us-s0: pinned, a route out'),
      ev(70, 'defendObserveX us-s0: pinned, until 60 s')
    ]
  });
  var e = P.g2Events(tr);
  assert.deepEqual(
    e.map(x => [x.kind, x.sq, x.until]),
    [
      ['defendObserve', 'us-s0', 60],
      ['pullBackObserve', 'us-s1', 45],
      ['defendInPlace', 'us-r1', 30],
      ['defendInPlace', 'us-s0', null]
    ]
  );
  assert.equal(P.g2(tr).missions, 4);
  assert.equal(P.g2(tr).defendObserve, 1);
});
test('row 12 measure: an assault order issued to a protected squad inside its window; before it, after it, or to another squad is not', function () {
  var run = (t0, who) =>
    P.g2(
      trace({
        T: 200,
        orders: t => [
          [
            'us-s0',
            'supporting',
            t >= t0 && who === 'us-s0' ? 'B' : 'A',
            t >= t0 && who === 'us-s0' ? 'assault' : 'defend'
          ],
          [
            'us-s1',
            'supporting',
            t >= t0 && who === 'us-s1' ? 'B' : 'A',
            t >= t0 && who === 'us-s1' ? 'assault' : 'defend'
          ]
        ],
        events: [ev(50, 'defendObserve us-s0: pinned, until 110 s')]
      })
    ).assaultIssued;
  assert.equal(run(80, 'us-s0'), 1, 'ordered to assault at 80 s, inside 50 to 110 s');
  assert.equal(run(110, 'us-s0'), 1, 'at the last sample of the window');
  assert.equal(run(115, 'us-s0'), 0, 'after it');
  assert.equal(
    run(45, 'us-s0'),
    0,
    'an assault order that was already in place before the mission is not a new order'
  );
  assert.equal(run(80, 'us-s1'), 0, 'another squad');
  var noUntil = P.g2(
    trace({
      T: 200,
      orders: t => [['us-s0', 'supporting', t >= 80 ? 'B' : 'A', t >= 80 ? 'assault' : 'defend']],
      events: [ev(50, 'defendObserve us-s0: pinned')]
    })
  );
  assert.equal(noUntil.assaultIssued, 0, 'no expiry, no protected window');
});
// a pinned squad: us-s0 at (100, 0), assaulting B (300 m east), still, stress 0.5, contact 80 m east; safe point (-200, 0) behind it
function pinned(o) {
  o = Object.assign({ age: 3, safe: [-200, 0], T: 200 }, o);
  return trace({
    T: o.T,
    safe: o.safe,
    orders: t => [['us-s0', 'supporting', 'B', 'assault']],
    reps: t => ({ 'us-s0': [o.age, 0.9, 0.5, 100, 0, [180, 0, 0.7], 'B', null, 'advance'] }),
    men: t => Object.fromEntries([0, 1, 2, 3].map(k => ['us-s0-' + k, [100, 0, 2, 1]])),
    events: o.events
  });
}
test('row 15 measure: a pull-back is legal on a fresh report and a route out for its episode; stale, no route and no episode are not', function () {
  var run = o =>
    P.g2(
      pinned(
        Object.assign(
          {
            events: [
              ev(40, 'pullBackObserve us-s0: pinned, to A, until 60 s', {
                'us-s0': (o && o.age) == null ? 3 : o.age
              })
            ]
          },
          o
        )
      )
    );
  assert.deepEqual([run().pullBacks, run().pullBackLegal], [1, 1]);
  assert.equal(run({ age: 15 }).pullBackLegal, 1, '15 s old');
  assert.equal(run({ age: 16 }).pullBackIllegal.stale, 1);
  assert.equal(run({ safe: [400, 0] }).pullBackIllegal.noRoute, 1, 'the safe point is toward the contact');
  var none = P.g2(
    pinned({ events: [ev(40, 'pullBackObserve us-s9: pinned, to A, until 60 s', { 'us-s9': 3 })] })
  );
  assert.equal(
    none.pullBackIllegal.unmeasured,
    1,
    'a pull-back for a squad with no distress episode is unmeasured'
  );
  assert.equal(run({ T: 20 }).pullBackIllegal.unmeasured >= 0, true);
});
test('row 18 measure: a defend-in-place replaces the assault within 10 s and holds to its expiry', function () {
  var run = (o, why) => {
    o = Object.assign({ replaceAt: 55, backAt: 9999, lostAt: null }, o);
    return P.g2(
      trace({
        T: 200,
        orders: t => [['us-s0', 'supporting', 'B', t >= o.replaceAt && t < o.backAt ? 'defend' : 'assault']],
        events: [ev(50, why || 'defendInPlace us-s0: pinned, until 110 s')].concat(
          o.lostAt ? [{ t: o.lostAt, side: 0, action: 'plan', why: 'lost B -> hold', ages: {} }] : []
        )
      })
    );
  };
  assert.equal(run().inPlaceLegal, 1);
  assert.equal(run({ replaceAt: 60 }).inPlaceLegal, 1, 'at 10 s');
  assert.equal(run({ replaceAt: 65 }).inPlaceIllegal.notReplaced, 1, 'later than 10 s');
  assert.equal(run({ replaceAt: 9999 }).inPlaceIllegal.notReplaced, 1, 'never');
  assert.equal(run({}, 'defendInPlace us-s0: pinned').inPlaceIllegal.incomplete, 1, 'no expiry');
  assert.equal(
    run({ backAt: 90 }).inPlaceIllegal.reassignedEarly,
    1,
    'back on the assault at 90 s, before 110 s'
  );
  assert.equal(run({ backAt: 115 }).inPlaceLegal, 1, 'after the expiry');
  assert.equal(
    run({ backAt: 90, lostAt: 88 }).inPlaceLegal,
    1,
    'a fresh objective loss traced just before explains it'
  );
  assert.equal(run({ backAt: 90, lostAt: 70 }).inPlaceIllegal.reassignedEarly, 1, 'an old loss does not');
  var noAssault = P.g2(
    trace({
      T: 200,
      orders: () => [['us-s0', 'supporting', 'B', 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 110 s')]
    })
  );
  assert.equal(noAssault.inPlaceIllegal.noAssault, 1, 'it was not assaulting: nothing to replace');
});
test('rows 8-10 measure: consolidation seconds, still consolidating at the end, and what each exit rests on', function () {
  var run = o => {
    o = Object.assign(
      {
        from: 50,
        to: 200,
        T: 300,
        why: 'consolidation at A ends: us-s0 report 2 s old shows moved 20 m',
        age: 3,
        move: 20,
        strength: 0.9,
        status: 'advance'
      },
      o
    );
    return P.consolidation(
      trace({
        T: o.T,
        orders: () => [],
        consol: t => (t >= o.from && t < o.to ? 'A' : null),
        reps: t => ({
          'us-s0':
            t < o.from + 5
              ? rep(3, 0.9, { x: 100, status: 'defend', src: t - 3 })
              : rep(o.age, o.strength, { x: 100 + o.move, status: o.status, src: t - o.age })
        }),
        events: o.why
          ? [{ t: o.evT != null ? o.evT : o.to - 3, side: 0, action: 'plan', why: o.why, ages: {} }]
          : []
      })
    );
  };
  var ok = run();
  assert.equal(ok.seconds, 150, 'from 50 to 195 s, samples of 5 s');
  assert.deepEqual([ok.exits, ok.evidenced, ok.clockOnly, ok.unnamed, ok.still], [1, 1, 0, 0, 0]);
  assert.equal(ok.sides, 2);
  var still = run({ to: 9999 });
  assert.deepEqual([still.still, still.exits], [1, 0], 'still consolidating at the end, no exit');
  assert.equal(still.seconds, 255);
  assert.deepEqual(
    [run({ why: 'resume at B' }).clockOnly, run({ why: 'resume at B' }).unnamed],
    [1, 1],
    'names no squad'
  );
  assert.equal(
    run({ why: 'consolidation at A ends: us-s1 report 2 s old shows moved 20 m' }).clockOnly,
    1,
    'names a squad that has no report'
  );
  assert.equal(run({ why: null }).clockOnly, 1, 'no trace at all');
  // the trace window: from 10 s before the last consolidating sample (195 s) to 5 s after the exit (200 s)
  assert.equal(run({ evT: 185 }).evidenced, 1, 'a trace 10 s before the last consolidating sample names it');
  assert.equal(run({ evT: 184 }).clockOnly, 1, 'a trace 11 s before is too early');
  assert.equal(run({ evT: 205 }).evidenced, 1, 'a trace 5 s after the exit names it');
  assert.equal(run({ evT: 206 }).clockOnly, 1, 'a trace 6 s after the exit is too late');
  assert.equal(run({ age: 16 }).clockOnly, 1, 'a report 16 s old at the exit');
  assert.equal(run({ age: 15 }).evidenced, 1);
  // a change of status, 10 m, 0.1 strength: each alone is a change; none is the clock
  assert.equal(run({ move: 0, status: 'advance' }).evidenced, 1, 'posture changed (defend to advance)');
  assert.equal(run({ move: 0, status: 'defend' }).clockOnly, 1, 'nothing changed');
  assert.equal(run({ move: 10, status: 'defend' }).evidenced, 1, '10 m');
  assert.equal(run({ move: 9, status: 'defend' }).clockOnly, 1, '9 m');
  assert.equal(run({ move: 0, status: 'defend', strength: 0.8 }).evidenced, 1, 'reported power 0.10 down');
  assert.equal(run({ move: 0, status: 'defend', strength: 0.85 }).clockOnly, 1, '0.05');
  // a report that is older than the consolidation is not post-distress: the exit is at 197 s, a source time 194 s; consolidation from 190 s
  assert.equal(
    run({
      from: 193,
      to: 200,
      why: 'consolidation at A ends: us-s0 report 2 s old shows moved 20 m',
      age: 8,
      move: 20
    }).clockOnly,
    1,
    'source time 192 s, before the consolidation began at 193 s'
  );
  // contact: appears, goes, or moves 20 m
  var contactRun = (c0, c1) =>
    P.consolidation(
      trace({
        T: 300,
        orders: () => [],
        consol: t => (t >= 50 && t < 200 ? 'A' : null),
        reps: t => ({
          'us-s0':
            t < 55
              ? rep(3, 0.9, { x: 100, status: 'defend', contact: c0, src: t - 3 })
              : rep(3, 0.9, { x: 100, status: 'defend', contact: c1, src: t - 3 })
        }),
        events: [
          {
            t: 197,
            side: 0,
            action: 'axis',
            why: 'consolidation at A ends: us-s0 report 2 s old shows moved 20 m',
            ages: {}
          }
        ]
      })
    );
  assert.equal(contactRun(null, [150, 0, 0.7]).evidenced, 1, 'contact appears');
  assert.equal(contactRun([150, 0, 0.7], null).evidenced, 1, 'contact goes');
  assert.equal(contactRun([150, 0, 0.7], [170, 0, 0.7]).evidenced, 1, 'moves 20 m');
  assert.equal(contactRun([150, 0, 0.7], [169, 0, 0.7]).clockOnly, 1, 'moves 19 m');
  assert.equal(contactRun(null, null).clockOnly, 1);
  // a squad with no report when the consolidation began cannot show a change
  var late = P.consolidation(
    trace({
      T: 300,
      orders: () => [],
      consol: t => (t >= 50 && t < 200 ? 'A' : null),
      reps: t => (t < 100 ? {} : { 'us-s0': rep(3, 0.9, { x: 500, status: 'advance', src: t - 3 }) }),
      events: [
        {
          t: 197,
          side: 0,
          action: 'axis',
          why: 'consolidation at A ends: us-s0 report 2 s old shows moved 20 m',
          ages: {}
        }
      ]
    })
  );
  assert.deepEqual([late.exits, late.clockOnly, late.evidenced], [1, 1, 0]);
});
test("row 11 measure: a distress episode is unchanged if the squad's order does not change and no mission is traced for it", function () {
  var run = (o, events) => {
    var tr = pinned({ events: events || [] });
    if (o && o.changeAt)
      tr.samples.forEach(
        s => (s.gens[0].orders = [['us-s0', 'supporting', 'B', s.t >= o.changeAt ? 'defend' : 'assault']])
      );
    return P.distress(tr);
  };
  var d = run();
  assert.ok(d.episodes >= 1);
  assert.equal(d.unchanged, d.episodes, 'nothing happened');
  assert.equal(run({ changeAt: 40 }).unchanged, 0, 'the order changed within 30 s');
  var late = run({ changeAt: 150 });
  assert.equal(late.unchanged, late.episodes, 'a change long after the 30 s does not count');
  var named = run(null, [ev(32, 'defendObserve us-s0: pinned, until 60 s')]);
  assert.equal(named.unchanged, 0, 'a mission was traced for it');
  assert.equal(named.g2Named, named.episodes);
  assert.equal(named.qual.n, 0, 'defendObserve is G2a, not a qualifying G2b episode');
  var pb = run(null, [ev(32, 'pullBackObserve us-s0: pinned, to A, until 60 s')]);
  assert.equal(pb.qual.n, 1);
  assert.deepEqual(Object.keys(pb.qual.kinds).length, 1);
  var far = run(null, [ev(120, 'pullBackObserve us-s0: pinned, to A, until 60 s')]);
  assert.equal(
    far.unchanged,
    far.episodes,
    'a mission traced long after is not the response to this episode'
  );
});
test('row 13 measure: the static scan sees a write into soldier state, directly or through an alias, and not a read or a comparison', function () {
  var w = src => P.staticScan(null, src).writes;
  assert.deepEqual(w('var a = rt.reports[force]; var b = rt.f.x[j];'), []);
  assert.deepEqual(
    w('var c = rt.i.alive[j] === 1; if (rt.f.safeX[j] == 3) c = 2;'),
    [],
    'reads and comparisons'
  );
  assert.equal(w('rt.f.x[j] = 5;').length, 1);
  assert.equal(w('rt.i.alive[j] += 1;').length, 1);
  assert.equal(w('rt.i.action[j]++;').length, 1);
  assert.equal(w('var f = rt.f;\nf.stress[j] = 0;').length, 1, 'through an alias');
  assert.equal(w('var I = rt.i, f = rt.f;\nI.hp[j] -= 3; f.x[j] = 1;').length, 2);
  assert.deepEqual(w('// rt.f.x[j] = 5; in a comment\n/* rt.i.hp[j] = 1 */'), []);
  assert.deepEqual(
    P.staticScan(path.join(__dirname, '..')).writes,
    [],
    'the force tactics of this checkout writes into no soldier state'
  );
});
test("row 7 measure: whole-battle casualties are both sides' kills", function () {
  assert.equal(P.casualties(trace({ T: 10, orders: () => [], kills: { us: 7, ge: 5 } })), 12);
  assert.equal(P.casualties(trace({ T: 10, orders: () => [] })), 0);
  var t = trace({ T: 10, orders: () => [] });
  delete t.end.summary.kills;
  assert.equal(P.casualties(t), 0, 'a missing count is zero, and the row then has no denominator');
  assert.equal(
    P.aggregate([
      P.analyse(trace({ T: 10, orders: () => [], kills: { us: 7, ge: 5 } })),
      P.analyse(trace({ T: 10, orders: () => [], kills: { us: 1, ge: 1 } }))
    ]).cas.n,
    14
  );
});
test('order churn is counted per squad-minute', function () {
  var m = P.mobility(
    trace({
      T: 600,
      orders: t => [
        ['us-s0', 'supporting', t < 100 ? 'A' : 'B', 'assault'],
        ['us-s1', 'supporting', 'A', 'assault']
      ]
    })
  );
  assert.equal(m.orderChanges, 1);
  assert.equal(m.squadMinutes, 30, '3 squads x 10 minutes');
});

/* ================== the sets and an end to end run ================== */
var ARMS6 = ['baseline', 'g1only', 'cand', 'baseline@t2', 'g1only@t2', 'cand@t2'];
var ARM_OPTS = {
  baseline: {},
  g1only: { axisLedger: true },
  cand: { axisLedger: true, defendObserve: true, pullBackObserve: true },
  'baseline@t2': { trucks: 2 },
  'g1only@t2': { trucks: 2, axisLedger: true },
  'cand@t2': { trucks: 2, axisLedger: true, defendObserve: true, pullBackObserve: true }
};
test('g1 is spent, g1-reserve is run only for the head Kit gated and with all six arms', function () {
  var refusal = fn => {
    var exit = process.exit,
      err = console.error,
      msg = null;
    process.exit = c => {
      throw new Error('EXIT ' + c);
    };
    console.error = m => (msg = String(m));
    try {
      fn();
    } catch (e) {
      if (!/^EXIT 2/.test(e.message)) throw e;
    } finally {
      process.exit = exit;
      console.error = err;
    }
    return msg;
  };
  var run = (A, names, armOpts) => {
    if (names === undefined) {
      names = ARMS6;
      armOpts = ARMS6.map(n => ARM_OPTS[n]);
    }
    return refusal(() => G.validateFrozen(A, M, armOpts || [], names));
  };
  assert.match(run({ frozen: 'g1', head: 'abcdef1', gated: 'abcdef1' }), /"g1" is spent/);
  assert.match(run({ frozen: 'g1-reserve', head: 'abcdef1' }), /pass --gated/);
  assert.match(run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef2' }), /pass --gated/);
  assert.match(
    run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef1' }, ['baseline', 'g1only', 'cand']),
    /needs the arms .*missing baseline@t2, g1only@t2, cand@t2/
  );
  assert.equal(run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef1' }), null);
  var gateDoc = { g2Gate: G.gateHash(GATE2.GATE), g1Gate: G.gateHash(path.join(DIR, 'g1-gate.json')) };
  assert.equal(
    refusal(() => GATE2.checkGates(gateDoc)),
    null
  );
  assert.match(
    refusal(() => GATE2.checkGates(Object.assign({}, gateDoc, { g1Gate: 'deadbeef0000' }))),
    /G1 GATE CHANGED AFTER THE RUN/
  );
  var wrongTrucks = ARMS6.map(n => Object.assign({}, ARM_OPTS[n]));
  wrongTrucks[5].trucks = 0;
  assert.match(
    run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef1' }, ARMS6, wrongTrucks),
    /cand@t2 must run trucks=2/
  );
  var wrongFlags = ARMS6.map(n => Object.assign({}, ARM_OPTS[n]));
  wrongFlags[2].axisLedger = false;
  assert.match(
    run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef1' }, ARMS6, wrongFlags),
    /cand must run with axisLedger=true/
  );
  var wrongBase = ARMS6.map(n => Object.assign({}, ARM_OPTS[n]));
  wrongBase[0].axisLedger = true;
  assert.match(
    run({ frozen: 'g1-reserve', head: 'abcdef1', gated: 'abcdef1' }, ARMS6, wrongBase),
    /baseline must run with axisLedger=false/
  );
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  assert.deepEqual(file.sets['g1-reserve'].requireArms, ARMS6);
  assert.ok(file.sets.g1.spent);
});
function runCli(args, env) {
  var r = cp.spawnSync(process.execPath, [path.join(DIR, 'principles-census.js')].concat(args), {
    encoding: 'utf8',
    timeout: 400000,
    env: Object.assign({}, process.env, env || {})
  });
  return { code: r.status, text: (r.stdout || '') + (r.stderr || '') };
}
test('end to end on a one-battle test set with the six arms: a run of the real code is judged (and cannot pass); the doc is refused when tampered', function () {
  if (process.env.G2_CHECK_NO_BATTLE) return;
  var sets = path.join(tmp, 'test-sets.json');
  var def = {
    seedOffset: 97,
    cases: ['village-7-3v3'],
    requireGated: true,
    requireArmRoles: true,
    requireArms: ARMS6
  };
  def.battles = G.battlesOf(M, def.seedOffset, def.cases);
  def.hash = G.setHash(def.battles);
  var other = { seedOffset: 96, cases: ['village-7-3v3'] };
  other.battles = G.battlesOf(M, other.seedOffset, other.cases);
  other.hash = G.setHash(other.battles);
  fs.writeFileSync(sets, JSON.stringify({ sets: { 'g1-reserve': def, 'g1-other': other } }));
  var env = { CENSUS_SETS: sets };
  var out = path.join(tmp, 'frozen.json');
  var arms = [];
  ARMS6.forEach(n => {
    var o = ARM_OPTS[n],
      parts = [];
    if (o.trucks) parts.push('trucks=2');
    ['axisLedger', 'defendObserve', 'pullBackObserve'].forEach(k => {
      if (o[k]) parts.push(k + '=true');
    });
    arms.push('--arm', n + ':' + parts.join(','));
  });
  assert.match(
    runCli(['--frozen', 'g1-reserve', '--head', 'abcdef1', '--arm', 'baseline:'], env).text,
    /pass --gated/
  );
  assert.match(
    runCli(['--frozen', 'g1-reserve', '--head', 'abcdef1', '--gated', 'abcdef1', '--arm', 'baseline:'], env)
      .text,
    /needs the arms/
  );
  var made = runCli(
    [
      '--frozen',
      'g1-reserve',
      '--head',
      'abcdef1',
      '--gated',
      'abcdef1',
      '--jobs',
      '8',
      '--json',
      out
    ].concat(arms),
    env
  );
  assert.equal(made.code, 0, made.text);
  var doc = JSON.parse(fs.readFileSync(out));
  assert.equal(doc.g2Gate, G.gateHash(path.join(DIR, 'g2-gate.json')));
  assert.equal(doc.frozen.head, 'abcdef1');
  assert.deepEqual(Object.keys(doc.arms).sort(), ARMS6.slice().sort());
  assert.ok(doc.arms.cand.respawn.off.cases['village-7-3v3'].hash, 'every battle records its trace hash');
  assert.ok(Array.isArray(doc.arms.cand.scan.writes), 'the static scan looks for direct writes');
  var real = runCli(['--g2', out], env);
  assert.equal(real.code, 1, real.text);
  assert.match(real.text, /G2 GATE \(G1 \+ G2a\/G2b, one verdict\): NOT PASSED over 4 cells/);
  assert.match(real.text, /\| 8 \| /);
  assert.match(real.text, /not a gate: distress episodes pooled/);
  var tamper = (name, edit, re) => {
    var d = JSON.parse(fs.readFileSync(out));
    edit(d);
    var f = path.join(tmp, name + '.json');
    fs.writeFileSync(f, JSON.stringify(d));
    var r = runCli(['--g2', f], env);
    assert.equal(r.code, 2, name + '\n' + r.text);
    assert.match(r.text, re, name);
  };
  tamper('nogate', d => delete d.g2Gate, /G2 GATE CHANGED AFTER THE RUN/);
  tamper('othergate', d => (d.g2Gate = 'deadbeef0000'), /G2 GATE CHANGED AFTER THE RUN/);
  tamper('g1gate', d => (d.g1Gate = 'deadbeef0000'), /G1 GATE CHANGED AFTER THE RUN/);
  tamper('unfrozen', d => delete d.frozen, /not a run on a frozen set/);
  tamper('nohead', d => (d.frozen.head = null), /records no head/);
  tamper('arm', d => delete d.arms['cand@t2'], /lacks the arms cand@t2/);
  tamper('cell', d => delete d.arms.cand.respawn.on, /has no respawn on battles/); // the whole-set coverage (#1140) refuses a missing respawn arm before any cell is read
  tamper(
    'otherset',
    d => {
      d.frozen = Object.assign({}, d.frozen, { name: 'g1-other', hash: other.hash, offset: 96 });
      d.seedOffset = 96;
    },
    /is on set g1-other .*, not g1-reserve/
  );
  tamper('blind', d => (d.arms.baseline.respawn.off.aggregate.momentum.blind = 4), /baseline.*blind/);
  tamper('empty', d => (d.arms.g1only.respawn.on.aggregate.momentum.windows = 0), /no axis window/);
  var spent = runCli(['--g2', out]);
  assert.equal(spent.code, 2, 'a result made on the test set is refused by the real sets file');
  // a passing cell judges to exit 0 only if every row passes in every cell: build one from the fixtures
  var okDoc = JSON.parse(fs.readFileSync(out));
  ARMS6.forEach(n =>
    ['off', 'on'].forEach(r => {
      var kind = n.split('@')[0];
      okDoc.arms[n].respawn[r].aggregate = kind === 'baseline' ? B() : kind === 'g1only' ? G1() : C();
      okDoc.arms[n].scan = { violations: [], reads: {}, writes: [] };
      okDoc.arms[n].reset = { leaks: [], other: [] };
    })
  );
  okDoc.arms.flagoff = clone(okDoc.arms.baseline);
  okDoc.arms['flagoff@t2'] = clone(okDoc.arms['baseline@t2']);
  var okf = path.join(tmp, 'ok.json');
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var ok = runCli(['--g2', okf], env);
  assert.equal(ok.code, 0, ok.text);
  assert.match(ok.text, /G2 GATE \(G1 \+ G2a\/G2b, one verdict\): PASSED over 4 cells \(0 FAIL, 0 PENDING/);
  var noHash = clone(okDoc);
  ['baseline', 'flagoff'].forEach(n =>
    ['off', 'on'].forEach(r =>
      Object.keys(noHash.arms[n].respawn[r].cases).forEach(
        k => delete noHash.arms[n].respawn[r].cases[k].hash
      )
    )
  );
  var noHashFile = path.join(tmp, 'no-hash.json');
  fs.writeFileSync(noHashFile, JSON.stringify(noHash));
  var noHashRun = runCli(['--g2', noHashFile], env);
  assert.equal(noHashRun.code, 1, noHashRun.text);
  assert.match(noHashRun.text, /a flag-off or baseline battle has no trace hash/);
  okDoc.arms['cand@t2'].respawn.off.aggregate.distress.episodes = 7;
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var thin = runCli(['--g2', okf], env);
  assert.equal(thin.code, 1, 'one sparse arm in one cell is PENDING and fails the stack\n' + thin.text);
  assert.match(thin.text, /NOT PASSED over 4 cells \(0 FAIL, 1 PENDING/);
});

var failed = 0;
tests.forEach(function (t) {
  try {
    t[1]();
  } catch (e) {
    failed++;
    console.error(
      'FAIL ' +
        t[0] +
        '\n  ' +
        String(e.stack || e.message)
          .split('\n')
          .slice(0, 12)
          .join('\n  ')
    );
  }
});
fs.rmSync(tmp, { recursive: true, force: true });
if (failed) {
  console.error(failed + ' of ' + tests.length + ' failed');
  process.exit(1);
}
console.log(
  'G2 gate: ' +
    tests.length +
    ' checks: rows 1-18 at their bars, past them and without a denominator; the G2 measures on hand-made traces; g1 spent, g1-reserve gated; a six-arm frozen run judged end to end'
);
