#!/usr/bin/env node
/* The G1 + G2a/G2b cumulative gate's own check (scripts/braid-handoff/census/generals/g2-gate.js, g2-gate.json), for CI. Sol 8068574905, rows 1-18, rows 8-9 and pooling as ruled by 8071389398 and 8071390256.
 *
 *   rows      each of the 18 rows on a passing cell, one step past its bar, at the bar, and with its denominator missing (PENDING, which
 *             fails strict); rows 1-7 are the G1 bars restored for the cumulative stack
 *   measures  the G2 missions the force traces, consolidation seconds and its exits, unchanged responses, qualifying G2b episodes, the
 *             static scan for direct force-to-soldier writes, whole-battle casualties
 *   sets      g1 is spent and never run; g2-validation (g1-reserve + two new blocks) only for the head Kit gated, with every arm, its blocks never alone
 *   end to end  a frozen run of a one-battle test set with all six arms, then the judgement (a pending cell fails; a passing one passes;
 *             tampered, one-armed or ungated results are refused). The real seeds are never played here.
 * pooling   Sol 8071390256: rows 11-14, 16 and 17 are judged on the raw counts of trucks 0 + trucks 2 per respawn setting; rows 8-9 are the
 *           restated mechanism bars (8071389398); every invariant stays per cell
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
  a.pull = {
    withdrawals: 4,
    legs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(() => ({ team: '0', how: 'spots', cover: 1, end: 1 })),
    actSamples: 40,
    offenseSamples: 0,
    manSamples: 100,
    shelteredSamples: 60,
    closeN: 8,
    closeMetres: 40,
    aborts: 2,
    abortMoves: [0, 3]
  };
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
test('the control: G1-only as the candidate meets the mechanism rows 8 and 9 (equal is allowed) but fails row 10 and the harm row, and the prior stack fails the G1 bars', function () {
  var rs = rows(B(), G1(), G1());
  assert.equal(status(rs, 'g2.consolidation'), 'PASS', 'row 8: C = G');
  assert.equal(status(rs, 'g2.still'), 'PASS', 'row 9: C = G');
  assert.equal(status(rs, 'g2.exits'), 'FAIL', 'row 10: its one exit is clock-only');
  var wide = rows(
    B(),
    G1(),
    G1(c => (c.distress.episodes = 12))
  );
  assert.equal(status(wide, 'g2.harm'), 'FAIL', 'row 14: no better than itself');
  assert.equal(status(rs, 'g2.harm'), 'PENDING', 'six distress episodes are too few to judge');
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
test('row 8: consolidation seconds per battle-side C/G <= 1.25 and C - G <= 60 s; G = 0 means C = 0', function () {
  var at = (s, gs) =>
    status(
      rows(
        B(),
        G1(g => gs && (g.consol.seconds = gs)),
        C(c => (c.consol.seconds = s))
      ),
      'g2.consolidation'
    );
  // G1-only 3600 s over 18 battle-sides = 200 s each: the ratio binds, 250 s each
  assert.equal(at(4500), 'PASS', '1.25 x 200 = 250 s a side, 50 s more');
  assert.equal(at(4501), 'FAIL', 'just over the ratio');
  assert.equal(at(0), 'PASS', 'less is never a failure');
  // G1-only 5400 s = 300 s each: the 60 s allowance binds (1.25 x 300 = 375 would allow 75 s more)
  assert.equal(at(6480, 5400), 'PASS', '360 s a side, exactly 60 s more');
  assert.equal(at(6481, 5400), 'FAIL', 'just over 60 s more');
  // G1-only 360 s = 20 s each: the ratio binds again (25 s each), not the 60 s
  assert.equal(at(450, 360), 'PASS', '25 s a side');
  assert.equal(at(451, 360), 'FAIL', 'over 1.25x although under 60 s more');
  assert.equal(
    status(
      rows(
        B(),
        G1(),
        C(c => ((c.consol.seconds = 2000), (c.consol.sides = 7)))
      ),
      'g2.consolidation'
    ),
    'FAIL',
    'the same seconds over fewer battle-sides is more per side: 286 s against 200 s'
  );
  var z = c =>
    status(
      rows(
        B(),
        G1(g => (g.consol.seconds = 0)),
        C(c)
      ),
      'g2.consolidation'
    );
  assert.equal(
    z(x => (x.consol.seconds = 0)),
    'PASS',
    'G = 0 and C = 0'
  );
  assert.equal(
    z(x => (x.consol.seconds = 5)),
    'FAIL',
    'G = 0 and C > 0: any time is more'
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
  assert.equal(
    status(
      rows(
        B(),
        G1(),
        C(c => (c.consol.sides = 0))
      ),
      'g2.consolidation'
    ),
    'PENDING',
    'the candidate has no battle-side'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.sides = 0)),
        C()
      ),
      'g2.consolidation'
    ),
    'PENDING',
    'G1-only has no battle-side: G = 0 here is not a measurement'
  );
});
test('row 9: battle-sides still consolidating at 600 s, C <= G', function () {
  var at = (n, gn) =>
    status(
      rows(
        B(),
        G1(g => gn != null && (g.consol.still = gn)),
        C(c => (c.consol.still = n))
      ),
      'g2.still'
    );
  assert.equal(at(10), 'PASS', 'equal to G1-only (10)');
  assert.equal(at(11), 'FAIL', 'one more than G1-only');
  assert.equal(at(0), 'PASS');
  assert.equal(at(0, 0), 'PASS', 'G = 0, C = 0');
  assert.equal(at(1, 0), 'FAIL', 'G = 0: no unresolved consolidation may be created');
  assert.equal(at(7, 7), 'PASS');
  assert.equal(at(8, 7), 'FAIL');
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.still = undefined)),
        C()
      ),
      'g2.still'
    ),
    'PENDING',
    'not measured'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(g => (g.consol.sides = 0)),
        C()
      ),
      'g2.still'
    ),
    'PENDING',
    'no battle-side in G1-only'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(),
        C(c => (c.consol = undefined))
      ),
      'g2.still'
    ),
    'PENDING',
    'candidate not measured'
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(),
        C(c => (c.consol.still = undefined))
      ),
      'g2.still'
    ),
    'PENDING',
    'the candidate counted its battle-sides but not those still consolidating'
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
var pool = (bs, gs, cs, o) => GATE2.g2Pool(bs, gs, cs, ctx(o));
var cell = (b, g, c, o) => GATE2.g2Cell(b, g, c, ctx(o));
var ids = rs => rs.map(r => r.id).sort();
test('pooling (Sol 8071390256): which rows are judged in each cell and which in the pool', function () {
  var cr = cell(B(), G1(), C());
  var pr = pool([B()], [G1()], [C()]);
  assert.deepEqual(
    ids(pr),
    [
      'g2.attacking',
      'g2.churn',
      'g2.closing',
      'g2.episodes',
      'g2.harm',
      'g2.legs',
      'g2.lost90',
      'g2.noClose',
      'g2.noRoute',
      'g2.reporting',
      'g2.routeOut',
      'g2.shelter'
    ],
    'rows 11-14, 16, 17 and the withdrawal bounds are pooled'
  );
  var cellIds = ids(cr);
  [
    'g2.assault',
    'g2.writes',
    'g2.routeOutCap',
    'g2.pullBack',
    'g2.inPlace',
    'g2.noOffense',
    'g2.abortHold',
    'g2.consolidation',
    'g2.still',
    'g2.exits'
  ].forEach(i => assert.ok(cellIds.indexOf(i) >= 0, i + ' is judged in each cell'));
  ids(pr).forEach(i => assert.ok(cellIds.indexOf(i) < 0, i + ' is not judged twice'));
  assert.ok(
    cr.every(
      r =>
        r.row <= 10 ||
        [
          'g2.assault',
          'g2.writes',
          'g2.routeOutCap',
          'g2.pullBack',
          'g2.inPlace',
          'g2.noOffense',
          'g2.abortHold'
        ].indexOf(r.id) >= 0
    ),
    'rows 1-10, 15 and 18 and the withdrawal invariants stay per cell'
  );
  assert.equal(
    JSON.stringify(
      rows(B(), G1(), C())
        .map(r => [r.id, r.status])
        .sort()
    ),
    JSON.stringify(
      cr
        .concat(pr)
        .map(r => [r.id, r.status])
        .sort()
    ),
    'a cell judged alone is its cell rows and a pool of one'
  );
});
test('pooling: raw counts are added, never the cells ratios (row 11)', function () {
  var small = (n, u) => C(c => ((c.distress.episodes = n), (c.distress.unchanged = u)));
  assert.equal(status(rows(B(), G1(), small(2, 2)), 'g2.episodes'), 'PENDING', 'two episodes alone');
  // 2 of 2 unchanged (100%) and 1 of 8 (12.5%): the mean of the ratios is 56%, the pooled count 3 of 10 = 30%
  var ok = pool([B(), B()], [G1(), G1()], [small(2, 2), small(8, 1)]);
  assert.equal(status(ok, 'g2.episodes'), 'PASS');
  assert.match(detail(ok, 'g2.episodes'), /3 of 10 unchanged/);
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [small(2, 2), small(8, 2)]), 'g2.episodes'),
    'FAIL',
    '4 of 10'
  );
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [small(3, 0), small(4, 0)]), 'g2.episodes'),
    'PENDING',
    '7 episodes'
  );
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [small(4, 0), small(4, 0)]), 'g2.episodes'),
    'PASS',
    '8 episodes'
  );
});
test('pooling: an arm needs the minimum episodes in the pool for rows 14, 16 and 17 too', function () {
  var n = (a, b) =>
    pool([B(), B()], [G1(), G1()], [C(c => (c.distress.episodes = a)), C(c => (c.distress.episodes = b))]);
  ['g2.harm', 'g2.routeOut', 'g2.noRoute', 'g2.lost90'].forEach(function (id) {
    assert.equal(status(n(3, 4), id), 'PENDING', id + ': 7 episodes in the pool');
    assert.notEqual(status(n(4, 4), id), 'PENDING', id + ': 8 episodes in the pool');
  });
  assert.match(detail(n(3, 4), 'g2.harm'), /7 distress episodes in the candidate pool \(needs 8\)/);
});
test('pooling: rows 12 and 13 add the raw posture counts, and the baseline pool is thin only if the pool is', function () {
  var post = (n, f) => c => ((c.posture.episodes = n), f && f(c.posture));
  // each cell has 5 episodes: alone PENDING, pooled 10
  assert.equal(status(rows(B(), G1(), C(post(5))), 'g2.attacking'), 'PENDING');
  var two = (fa, fb, bb) => pool([B(bb), B(bb)], [G1(), G1()], [C(fa), C(fb)]);
  assert.equal(status(two(post(5), post(5)), 'g2.attacking'), 'PASS');
  assert.equal(status(two(post(3), post(4)), 'g2.attacking'), 'PENDING', '7 protected-posture episodes');
  // fresh sitreps: 80 of 100 (80%) and 290 of 300 (97%): pooled 370 of 400 = 92.5%, while the mean of the ratios is 88%
  var rep = (n, f) => post(10, p => ((p.reportSamples = n), (p.reportFresh = f)));
  assert.equal(status(rows(B(), G1(), C(rep(100, 80))), 'g2.reporting'), 'FAIL');
  assert.equal(status(two(rep(100, 80), rep(300, 290)), 'g2.reporting'), 'PASS');
  assert.equal(status(two(rep(100, 80), rep(300, 270)), 'g2.reporting'), 'FAIL', '350 of 400 = 87.5%');
  // order churn per squad-minute over the pooled order changes and squad-minutes
  var churn = (n, m) => c => ((c.mobility.orderChanges = n), (c.mobility.squadMinutes = m));
  assert.equal(status(rows(B(), G1(), C(churn(100, 60))), 'g2.churn'), 'FAIL', '1.67 against 0.03 + 1');
  assert.equal(
    status(two(churn(100, 60), churn(0, 1200)), 'g2.churn'),
    'PASS',
    '100 over 1260 squad-minutes'
  );
});
test('pooling: rows 14, 16 and 17 pass or fail once on the summed counts', function () {
  // row 14: G1-only lost 10 and destroyed 5 in each cell; the pool allows 18 lost and 9 destroyed
  var lost = n => C(c => (c.distress.lost90 = n));
  assert.equal(status(rows(B(), G1(), lost(10)), 'g2.harm'), 'FAIL', '10 lost against 9 allowed alone');
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [lost(8), lost(10)]), 'g2.harm'),
    'PASS',
    '18 of 18 allowed'
  );
  assert.equal(status(pool([B(), B()], [G1(), G1()], [lost(8), lost(11)]), 'g2.harm'), 'FAIL', '19');
  // row 16, route out: 3 and 0 destroyed against 1 and 5 for G1-only: 3 of 6 in the pool, although the first cell alone is worse
  var ro = n => C(c => (c.distress.by['overrun, route out'].destroyed = n));
  var gro = n => G1(g => (g.distress.by['overrun, route out'].destroyed = n));
  assert.equal(status(rows(B(), gro(1), ro(3)), 'g2.routeOut'), 'FAIL');
  assert.equal(status(pool([B(), B()], [gro(1), gro(5)], [ro(3), ro(0)]), 'g2.routeOut'), 'PASS');
  assert.equal(
    status(pool([B(), B()], [gro(1), gro(5)], [ro(7), ro(0)]), 'g2.routeOut'),
    'FAIL',
    '7 against 6'
  );
  assert.equal(
    status(cell(B(), gro(5), ro(5)), 'g2.routeOutCap'),
    'FAIL',
    'the cap is not rescued by the pool'
  );
  // row 16, no route: 4 destroyed in each cell for G1-only, so 8 pooled and 4 allowed
  var nr = n => C(c => (c.distress.by['overrun, no route'].destroyed = n));
  assert.equal(status(rows(B(), G1(), nr(3)), 'g2.noRoute'), 'FAIL', '3 against 2 allowed alone');
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [nr(3), nr(1)]), 'g2.noRoute'),
    'PASS',
    '4 of 4 allowed'
  );
  assert.equal(status(pool([B(), B()], [G1(), G1()], [nr(3), nr(2)]), 'g2.noRoute'), 'FAIL', '5');
  // row 17: G1-only means 2 (route out) and 1.5 (no route) in each cell; 4 + 4 episodes expect 14, 0.8 x 14 = 11.2
  var q = n =>
    C(
      c =>
        (c.distress.qual = {
          n: 4,
          seen: 4,
          lost: n,
          kinds: { 'overrun, route out': 2, 'overrun, no route': 2 }
        })
    );
  assert.equal(status(rows(B(), G1(), q(6)), 'g2.lost90'), 'FAIL', '6 against 5.6 alone');
  assert.equal(status(pool([B(), B()], [G1(), G1()], [q(6), q(5)]), 'g2.lost90'), 'PASS', '11 of 11.2');
  assert.equal(status(pool([B(), B()], [G1(), G1()], [q(6), q(6)]), 'g2.lost90'), 'FAIL', '12');
  // a kind that G1-only has in neither cell is no comparator
  var onlyHere = pool(
    [B(), B()],
    [G1(), G1()],
    [q(1), C(c => (c.distress.qual = { n: 2, seen: 2, lost: 0, kinds: { 'pinned, open': 2 } }))]
  );
  assert.equal(status(onlyHere, 'g2.lost90'), 'PENDING');
  assert.match(detail(onlyHere, 'g2.lost90'), /no episode of kind "pinned, open"/);
  // a kind that G1-only has in one cell is a comparator for the pool
  var oneCell = pool([B(), B()], [G1(g => delete g.distress.by['overrun, no route']), G1()], [q(5), q(5)]);
  assert.notEqual(status(oneCell, 'g2.lost90'), 'PENDING');
});
test('pooling: the invariants are judged in each cell and nothing in a pool can rescue them', function () {
  var bad = C(c => (c.g2.assaultIssued = 1));
  assert.equal(status(cell(B(), G1(), bad), 'g2.assault'), 'FAIL');
  assert.equal(status(cell(B(), G1(), C()), 'g2.assault'), 'PASS', 'the other cell is judged on its own');
  var w = cell(B(), G1(), C(), { scan: { violations: [], reads: {}, writes: ['x.lua:1'] } });
  assert.equal(status(w, 'g2.writes'), 'FAIL');
  assert.equal(
    status(
      cell(
        B(),
        G1(),
        C(c => (c.g2.pullBackLegal = 1))
      ),
      'g2.pullBack'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      cell(
        B(),
        G1(),
        C(c => (c.g2.inPlaceIllegal.reassignedEarly = 1))
      ),
      'g2.inPlace'
    ),
    'FAIL'
  );
  // the pool of the two does not look at the assault, the writes, the pull-backs or the in-place rows at all
  var pr = pool([B(), B()], [G1(), G1()], [bad, C()]);
  ['g2.assault', 'g2.writes', 'g2.pullBack', 'g2.inPlace'].forEach(i =>
    assert.equal(pr.filter(r => r.id === i).length, 0, i)
  );
  // the respawn settings are separate arms: a pool takes the lists it is given, and nothing else
  var off = pool([B()], [G1()], [C(c => (c.distress.episodes = 3))]);
  assert.equal(status(off, 'g2.episodes'), 'PENDING', 'a sparse pool is not helped by another setting');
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
test('row 16: route-out overrun destruction no worse than G1-only (pool) and <= 4 (each cell); no-route <= 0.5 x G1-only (pool)', function () {
  var ro = n =>
    status(
      cand(c => (c.distress.by['overrun, route out'].destroyed = n)),
      'g2.routeOut'
    );
  assert.equal(ro(1), 'PASS', 'G1-only 1');
  assert.equal(ro(2), 'FAIL', 'worse than G1-only');
  var five = rows(
    B(),
    G1(g => (g.distress.by['overrun, route out'].destroyed = 9)),
    C(c => (c.distress.by['overrun, route out'].destroyed = 5))
  );
  assert.equal(status(five, 'g2.routeOut'), 'PASS', 'better than G1-only: the comparison');
  assert.equal(status(five, 'g2.routeOutCap'), 'FAIL', 'but over 4 destroyed in the cell');
  var four = rows(
    B(),
    G1(g => (g.distress.by['overrun, route out'].destroyed = 9)),
    C(c => (c.distress.by['overrun, route out'].destroyed = 4))
  );
  assert.equal(status(four, 'g2.routeOut'), 'PASS');
  assert.equal(status(four, 'g2.routeOutCap'), 'PASS', 'exactly 4');
  assert.equal(
    status(
      cand(c => (c.distress.by['overrun, route out'].n = 0)),
      'g2.routeOut'
    ),
    'PENDING',
    'no route-out overrun episode'
  );
  // the comparison needs a G1-only comparator (Ergo, #1156): with none, 0 destroyed against 0 is no pass
  var noCmp = GATE2.g2Pool(
    [{ distress: { episodes: 8, by: {}, qual: { kinds: {} } } }],
    [
      { distress: { episodes: 8, by: { 'overrun, route out': { n: 0, destroyed: 0 } }, qual: { kinds: {} } } }
    ],
    [
      { distress: { episodes: 8, by: { 'overrun, route out': { n: 1, destroyed: 0 } }, qual: { kinds: {} } } }
    ],
    { params: PARAMS2 }
  );
  assert.equal(status(noCmp, 'g2.routeOut'), 'PENDING', 'G1-only has no route-out episode to compare');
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
          act: side === 0 && spec.act ? spec.act(t) : {},
          safe: spec.safe || [-200, 0],
          axes: null,
          consol: side === 0 && spec.consol ? spec.consol(t) : null
        })),
        truth: {},
        posture: spec.posture ? spec.posture(t) : {},
        teams: spec.teams ? spec.teams(t) : {}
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
    squadEvents: spec.squadEvents || [],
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
// ages: each squad's report age at the trace by delivery; srcAges: by source time (when it was sent), the age row 15 reads.
// By default a fixture's report was sent when it was delivered.
var ev = (t, why, ages, srcAges) => ({
  t: t,
  side: 0,
  action: 'distress',
  why: why,
  ages: ages || { 'us-s0': 3 },
  srcAges: srcAges || ages || { 'us-s0': 3 }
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
        events: [ev(50, 'defendObserve us-s0: pinned, until 60 s')]
      })
    ).assaultIssued;
  assert.equal(run(80, 'us-s0'), 1, 'ordered to assault at 80 s, inside 50 to 110 s');
  assert.equal(run(105, 'us-s0'), 1, 'at the last sample before the expiry');
  assert.equal(run(110, 'us-s0'), 0, 'at 110 s, the expiry instant, the protection has ended');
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
test('row 12 procedure (Sol 8073001308): the bounds of an active withdrawal, in the pool; no attack action and a held abort, in each cell', function () {
  var leg = (team, how, cover, end) => ({ team: team, how: how, cover: cover, end: end });
  var ok = () => leg('0', 'spots', 1, 1);
  var legs = (n, more) =>
    status(
      rows(
        B(),
        G1(),
        C(
          c =>
            (c.pull.legs = Array(n)
              .fill(ok())
              .concat(more || []))
        )
      ),
      'g2.legs'
    );
  assert.equal(legs(10), 'PASS');
  assert.equal(legs(9, [leg('0', 'timeup', 1, 1)]), 'PASS', '9 of 10 is 90%');
  assert.equal(legs(8, [leg('0', 'timeup', 1, 1), leg('1', 'timeup', 1, 1)]), 'FAIL', '8 of 10');
  assert.equal(
    legs(9, [leg('0', 'spots', 0.6, 0.6)]),
    'PASS',
    'exactly 60% of the covering team and at the end'
  );
  assert.equal(
    legs(9, [leg('0', 'spots', 0.59, 1)]),
    'PASS',
    'one bound under 60% on the covering team is the one in ten'
  );
  assert.equal(
    legs(8, [leg('0', 'spots', 0.59, 1), leg('0', 'spots', 1, 0.59)]),
    'FAIL',
    'two: the covering team under 60%, and the moving team not at cover when it ended'
  );
  assert.equal(legs(9, [leg('all', 'spots', null, 0.6)]), 'PASS', 'one team left: no covering team to judge');
  assert.equal(
    legs(8, [leg('all', 'spots', null, 0.5), leg('all', 'timeup', null, 1)]),
    'FAIL',
    'one team left: still at cover or not'
  );
  // not judged: a team lost, a bound cut off by the next one or the arrival, no sample of the covering team, none after the end
  var unjudged = [
    leg('0', 'lost', 0, 0),
    leg('1', 'open', 0, 0),
    leg('0', 'spots', null, 1),
    leg('0', 'spots', 1, null)
  ];
  assert.equal(legs(8, unjudged), 'PASS', 'eight judged bounds, all comply: the four others do not count');
  assert.equal(legs(7, unjudged), 'PENDING', 'seven judged bounds are too few');
  assert.equal(
    legs(7, [leg('0', 'timeup', 0, 0)]),
    'FAIL',
    'a time-up bound is judged with no samples at all'
  );
  assert.match(
    detail(
      rows(
        B(),
        G1(),
        C(c => (c.pull.legs = Array(10).fill(ok())))
      ),
      'g2.legs'
    ),
    /10 of 10 = 1\.000 \(0 ended time up\)/
  );
  assert.equal(
    status(
      rows(
        B(),
        G1(),
        C(c => delete c.pull)
      ),
      'g2.legs'
    ),
    'PENDING',
    'not measured'
  );
  // pooled on the raw bounds of both cells
  var cellLegs = (n, bad) =>
    C(
      c =>
        (c.pull.legs = Array(n)
          .fill(ok())
          .concat(Array(bad).fill(leg('0', 'timeup', 1, 1))))
    );
  assert.equal(status(rows(B(), G1(), cellLegs(5, 0)), 'g2.legs'), 'PENDING', 'five bounds alone');
  assert.equal(status(pool([B(), B()], [G1(), G1()], [cellLegs(5, 0), cellLegs(5, 0)]), 'g2.legs'), 'PASS');
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [cellLegs(9, 1), cellLegs(8, 2)]), 'g2.legs'),
    'FAIL',
    '17 of 20'
  );
  assert.equal(
    status(pool([B(), B()], [G1(), G1()], [cellLegs(10, 0), cellLegs(8, 2)]), 'g2.legs'),
    'PASS',
    '18 of 20'
  );
  // the distance to the contact does not close
  var close = (n, m) =>
    status(
      rows(
        B(),
        G1(),
        C(c => ((c.pull.closeN = n), (c.pull.closeMetres = m)))
      ),
      'g2.noClose'
    );
  assert.equal(close(8, 0), 'PASS', 'no change');
  assert.equal(close(8, -0.1), 'FAIL', 'it closed');
  assert.equal(close(7, 50), 'PENDING', 'seven withdrawals with a contact');
  assert.equal(
    status(
      pool(
        [B(), B()],
        [G1(), G1()],
        [
          C(c => ((c.pull.closeN = 4), (c.pull.closeMetres = -10))),
          C(c => ((c.pull.closeN = 4), (c.pull.closeMetres = 30)))
        ]
      ),
      'g2.noClose'
    ),
    'PASS',
    'summed: 20 m over 8'
  );
  // each cell: no attack action
  var off = (n, a) =>
    status(
      cell(
        B(),
        G1(),
        C(c => ((c.pull.offenseSamples = n), a != null && (c.pull.actSamples = a)))
      ),
      'g2.noOffense'
    );
  assert.equal(off(0), 'PASS');
  assert.equal(off(1), 'FAIL', 'one squad sample of an attack action');
  assert.equal(off(0, 0), 'PENDING', 'no withdrawal sampled');
  assert.equal(
    status(
      cell(
        B(),
        G1(),
        C(c => delete c.pull)
      ),
      'g2.noOffense'
    ),
    'PENDING'
  );
  // each cell: an abort to observe holds where it is
  var hold = (moves, n) =>
    status(
      cell(
        B(),
        G1(),
        C(c => ((c.pull.abortMoves = moves), (c.pull.aborts = n == null ? moves.length : n)))
      ),
      'g2.abortHold'
    );
  assert.equal(hold([0, 15]), 'PASS', 'exactly 15 m');
  assert.equal(hold([0, 15.1]), 'FAIL', 'it crossed');
  assert.equal(hold([], 0), 'PENDING', 'no abort to observe');
  assert.equal(hold([], 2), 'PENDING', 'aborts with no measured move');
  assert.match(
    detail(
      cell(
        B(),
        G1(),
        C(c => ((c.pull.abortMoves = [3, 40]), (c.pull.aborts = 2)))
      ),
      'g2.abortHold'
    ),
    /1 of 2 aborts moved more \(the most: 40 m\)/
  );
  // the pool never rescues a cell
  var bad = C(c => (c.pull.offenseSamples = 3));
  assert.equal(pool([B(), B()], [G1(), G1()], [bad, C()]).filter(r => r.id === 'g2.noOffense').length, 0);
});
var sev = (t, why, o) => Object.assign({ t: t, side: 0, sq: 'us-s0', why: why }, o);
var GO0 = 'bound-back: team-0 to cover at 10,20 (25 m back)',
  GO1 = 'bound-back: team-1 to cover at 10,20 (25 m back)';
var DONE0 = 'bound-done: team-0 at its spots after 10 s',
  DONE1 = 'bound-done: team-1 at its spots after 10 s';
var ARRIVE = 'bound-done: team-1 in the area';
test("row 12 measure: an active withdrawal runs from the pull-back to the squad's arrival, and only if the squad bounded", function () {
  var run = (squadEvents, events) =>
    P.withdrawals(
      trace({
        T: 120,
        orders: () => [],
        events: events || [ev(40, 'pullBackObserve us-s0: pinned, to A, until 60 s')],
        squadEvents: squadEvents
      })
    );
  var w = run([sev(42, GO0), sev(52, DONE0), sev(55, GO1), sev(65, DONE1), sev(70, ARRIVE)]);
  assert.equal(w.length, 1);
  assert.deepEqual(
    [w[0].t0, w[0].t1, w[0].end],
    [40, 70, 100],
    'from the mission to the arrival; the mission ends at 100 s'
  );
  assert.deepEqual(
    w[0].legs.map(l => [l.team, l.t0, l.t1, l.how]),
    [
      ['0', 42, 52, 'spots'],
      ['1', 55, 65, 'spots']
    ]
  );
  assert.equal(run([sev(42, GO0), sev(52, DONE0)])[0].t1, 100, 'no arrival: to the expiry');
  assert.equal(run([sev(70, ARRIVE)]).length, 0, 'no bound traced: all static');
  assert.equal(
    run([sev(42, GO0, { sq: 'us-s1' }), sev(43, GO0, { side: 1 }), sev(30, GO0), sev(101, GO0)]).length,
    0,
    'another squad, another side, before the mission and after its expiry'
  );
  assert.equal(
    run([sev(42, 'continue'), sev(43, 'defend-observe')]).length,
    0,
    'other observe traces are not bounds'
  );
  assert.equal(
    run([sev(42, GO0), sev(70, ARRIVE), sev(75, GO1), sev(85, DONE1)])[0].legs.length,
    1,
    'nothing after the arrival'
  );
  var how = done => run([sev(42, GO0), sev(52, done)])[0].legs[0].how;
  assert.equal(how('bound-done: team-0 time up after 22 s'), 'timeup');
  assert.equal(how('bound-done: team-0 a team lost after 5 s'), 'lost');
  assert.equal(how(DONE0), 'spots');
  assert.deepEqual(
    run([sev(42, GO0), sev(50, GO1), sev(60, DONE1)])[0].legs.map(l => [l.team, l.t0, l.t1, l.how]),
    [
      ['0', 42, 50, 'open'],
      ['1', 50, 60, 'spots']
    ],
    'a bound the next one cut off'
  );
  assert.deepEqual(run([sev(42, GO0), sev(48, 'abort-to-observe: no covered next bound')])[0].aborts, [48]);
  assert.equal(
    run([sev(42, GO0)], [ev(40, 'defendObserve us-s0: pinned, until 60 s')]).length,
    0,
    'only a pull-back has a withdrawal'
  );
});
test('row 12 measure: each bound on its covering team and its moving team at its end; the squad actions, the contact and the abort', function () {
  var build = o => {
    o = Object.assign({ act: 'observe', toX: 50, squadEvents: null, restless: false }, o);
    return trace({
      T: 120,
      orders: () => [],
      events: [ev(40, 'pullBackObserve us-s0: pinned, to A, until 60 s')],
      squadEvents: o.squadEvents || [
        sev(42, GO0),
        sev(52, DONE0),
        sev(55, GO1),
        sev(65, DONE1),
        sev(70, ARRIVE)
      ],
      act: t => ({ 'us-s0': t === 60 ? o.act : 'observe' }),
      reps: () => ({ 'us-s0': [3, 0.9, 0.5, 100, 0, [180, 0, 0.7], 'B', null, 'advance'] }),
      men: t => Object.fromEntries([0, 1, 2, 3].map(k => ['us-s0-' + k, [t < 70 ? 100 : o.toX, 0, 2, 1]])),
      // 4 men: 2 sheltered from 45 s to 65 s, 4 before and after
      posture: t => ({ 'us-s0': [4, 0, t >= 45 && t <= 65 ? 2 : 4, 100] }),
      // [men up, moving, stopped and sheltered] of team 0 and team 1:
      // team 0 moves 42-52 s: at 55 s both men are still moving, at 60 s they are stopped and sheltered
      // team 1 covers it: stopped and sheltered at 45 s (2), one man moving at 50 s (1)
      // team 1 moves 55-65 s; team 0 covers it: 2 stopped and sheltered at 60 s, 1 at 65 s
      teams: t => ({
        'us-s0': o.restless
          ? [
              [2, 2, 0],
              [2, 2, 0]
            ]
          : [t === 55 ? [2, 2, 0] : t === 65 ? [2, 0, 1] : [2, 0, 2], t === 50 ? [2, 1, 1] : [2, 0, 2]]
      })
    });
  };
  var p = P.pullback(build());
  assert.equal(p.withdrawals, 1);
  assert.equal(p.legs.length, 2);
  // bound 1: team 1 covers over the samples after 42 s up to 52 s (45, 50): 2 + 1 of 4 men
  assert.deepEqual([p.legs[0].team, p.legs[0].how, p.legs[0].cover], ['0', 'spots', 0.75]);
  // its end: team 0 in the 10 s after 52 s (55: 0 of 2, 60: 2 of 2): the best is all of them
  assert.equal(p.legs[0].end, 1);
  // bound 2: team 0 covers over the samples after 55 s up to 65 s (60, 65): 2 + 1 of 4 men; team 1 at its end (65, 70, 75): all
  assert.equal(p.legs[1].cover, 0.75);
  assert.equal(p.legs[1].end, 1);
  // men who keep moving: the covering team is not stopped and sheltered, and the moving team is not at cover when its bound ends
  var restless = P.pullback(build({ restless: true }));
  assert.deepEqual([restless.legs[0].cover, restless.legs[0].end], [0, 0]);
  assert.equal(p.actSamples, 7, 'the squad samples from the mission (40 s) to the arrival (70 s)');
  assert.equal(p.offenseSamples, 0);
  ['advance', 'bound', 'clear', 'investigate'].forEach(a =>
    assert.equal(P.pullback(build({ act: a })).offenseSamples, 1, a)
  );
  ['withdraw', 'observe', 'defend', 'hold'].forEach(a =>
    assert.equal(P.pullback(build({ act: a })).offenseSamples, 0, a + ' is not an attack')
  );
  assert.equal(p.manSamples, 28, '7 samples of 4 men');
  assert.equal(p.shelteredSamples, 18, '4 at 40 s and 70 s, 2 at the five samples between');
  // the squad's centre is at x 100 until 70 s, the contact at 180: 80 m; at the arrival it is at 50 (130 m) or at 150 (30 m)
  assert.deepEqual([p.closeN, p.closeMetres], [1, 50]);
  assert.equal(P.pullback(build({ toX: 150 })).closeMetres, -50, 'it went toward its contact');
  // an abort to observe: how far the squad's centre moves to the arrival (70 s), or the next bound
  var ab = at =>
    P.pullback(
      build({
        squadEvents: [
          sev(42, GO0),
          sev(52, DONE0),
          sev(at, 'abort-to-observe: no covered next bound'),
          sev(70, ARRIVE)
        ]
      })
    );
  assert.deepEqual(
    [ab(60).aborts, ab(60).abortMoves],
    [1, [50]],
    'from 100 to 50 between its abort at 60 s and the arrival'
  );
  assert.deepEqual(ab(70).abortMoves, [0], 'an abort at the arrival moves nowhere');
  assert.deepEqual(
    P.pullback(
      build({
        squadEvents: [
          sev(42, GO0),
          sev(52, DONE0),
          sev(55, 'abort-to-observe: no covered next bound'),
          sev(60, GO1),
          sev(65, DONE1),
          sev(70, ARRIVE)
        ]
      })
    ).abortMoves,
    [0],
    'it holds until the next bound at 60 s'
  );
  var none = P.pullback(trace({ T: 120, orders: () => [], events: [] }));
  assert.deepEqual([none.withdrawals, none.legs.length, none.aborts], [0, 0, 0]);
});
test("the observer keeps a squad's observe traces apart from the force's, with its time, side and name", function () {
  var rt = {
    trace: function () {},
    i: { kind: [1, 2, 1], side: [0, 0, 1] },
    ext: ['us-s0', 'us-hq', 'ge-s1'],
    t: 12.34,
    reports: {}
  };
  var tr = {};
  P.observer('x').prepare({ rt: rt }, tr);
  rt.trace(0, 'observe', GO0);
  rt.trace(0, 'bound', 'token-passes');
  rt.trace(1, 'observe', 'a force trace');
  rt.trace(2, 'observe', 'abort-to-observe: no covered next bound');
  assert.deepEqual(tr.squadEvents, [
    { t: 12.3, side: 0, sq: 'us-s0', why: GO0 },
    { t: 12.3, side: 1, sq: 'ge-s1', why: 'abort-to-observe: no covered next bound' }
  ]);
  assert.deepEqual(
    tr.events.map(e => e.why),
    ['a force trace'],
    "the force's own trace stays in events, the squads' do not"
  );
});
test('row 12 split: the static posture comparison leaves out the active withdrawal and keeps the squad observing before and after it', function () {
  var run = squadEvents =>
    P.posture(
      trace({
        T: 200,
        orders: () => [['us-s0', 'supporting', 'B', 'assault']],
        reps: () => ({ 'us-s0': [3, 0.9, 0.5, 100, 0, [180, 0, 0.7], 'B', null, 'advance'] }),
        men: () => Object.fromEntries([0, 1, 2, 3].map(k => ['us-s0-' + k, [100, 0, 2, 1]])),
        posture: () => ({ 'us-s0': [4, 1, 2, 100] }),
        events: [ev(40, 'pullBackObserve us-s0: pinned, to A, until 100 s')],
        squadEvents: squadEvents || []
      })
    );
  var all = run();
  assert.ok(all.episodes >= 1, 'the control: the census sees a distress episode');
  var cut = run([sev(42, GO0), sev(52, DONE0), sev(70, ARRIVE)]);
  assert.equal(cut.episodes, all.episodes, 'the episode still counts');
  assert.ok(cut.manSamples < all.manSamples, 'the samples of the withdrawal (40 s to 70 s) are not counted');
  // 7 samples of 4 men are out; the attack and shelter counts fall with them in the same proportion
  assert.equal(all.manSamples - cut.manSamples, 28);
  assert.equal(all.attackSamples - cut.attackSamples, 7);
  assert.equal(all.shelteredSamples - cut.shelteredSamples, 14);
  assert.equal(
    cut.reportSamples,
    all.reportSamples,
    'the sitreps of the squad are judged for the whole episode'
  );
  assert.equal(
    run([sev(70, ARRIVE)]).manSamples,
    all.manSamples,
    'a mission with no bound traced is all static'
  );
  assert.equal(
    run([sev(42, GO0, { sq: 'us-s1' }), sev(52, DONE0, { sq: 'us-s1' })]).manSamples,
    all.manSamples,
    "another squad's withdrawal leaves this one in"
  );
});
test('row 15 measure (Sol 8072919089): each pull-back is judged at its own decision time, on the report age and the route-out test, whatever the census labelled around it', function () {
  // a squad in no distress (its orders are a hold, not an assault): no census episode ever surrounds it
  var calm = (reps, o) =>
    trace(
      Object.assign(
        {
          T: 120,
          safe: [-200, 0],
          orders: t => [['us-s0', 'supporting', null, 'defend']],
          reps: reps,
          events: [ev(42, 'pullBackObserve us-s0: consolidationHold, to A, until 60 s', { 'us-s0': 3 })]
        },
        o
      )
    );
  var at = [180, 0, 0.7];
  var steady = () => ({ 'us-s0': [3, 0.9, 0.5, 100, 0, at, 'B', null, 'advance'] });
  assert.equal(P.distress(calm(steady)).episodes, 0, 'the control: the census sees no distress episode');
  var ok = P.g2(calm(steady));
  assert.deepEqual(
    [ok.pullBacks, ok.pullBackLegal],
    [1, 1],
    'legal with no episode: report fresh, route out'
  );
  // the route-out test is on the latest sample at or before the decision: at 42 s that is the 40 s sample
  var moving = t => ({
    'us-s0': [3, 0.9, 0.5, 100, 0, t >= 45 ? [-50, 0, 0.7] : at, 'B', null, 'advance']
  });
  assert.equal(
    P.g2(calm(moving)).pullBackLegal,
    1,
    'at 42 s the contact is still in front at the 40 s sample'
  );
  var late = P.g2(
    calm(moving, { events: [ev(47, 'pullBackObserve us-s0: overrun, to A, until 60 s', { 'us-s0': 3 })] })
  );
  assert.equal(late.pullBackIllegal.noRoute, 1, 'at 47 s the 45 s sample has a contact on the way out');
  var exact = P.g2(
    calm(moving, { events: [ev(45, 'pullBackObserve us-s0: overrun, to A, until 60 s', { 'us-s0': 3 })] })
  );
  assert.equal(
    exact.pullBackIllegal.noRoute,
    1,
    'a sample at the decision time is the latest at or before it'
  );
  // the report age
  var aged = age =>
    P.g2(
      calm(steady, { events: [ev(42, 'pullBackObserve us-s0: pinned, to A, until 60 s', { 'us-s0': age })] })
    );
  assert.equal(aged(15).pullBackLegal, 1, '15 s');
  assert.equal(aged(16).pullBackIllegal.stale, 1, '16 s');
  assert.equal(
    P.g2(calm(steady, { events: [ev(42, 'pullBackObserve us-s0: pinned, to A, until 60 s', {})] }))
      .pullBackIllegal.stale,
    1,
    'a decision that names no report age is not assumed fresh'
  );
  // the age runs from the report's source time, when the squad sent it, not from its delivery (#1156; Sonnet 8081550875)
  var split = (age, srcAge) =>
    P.g2(
      calm(steady, {
        events: [
          ev(42, 'pullBackObserve us-s0: pinned, to A, until 60 s', { 'us-s0': age }, { 'us-s0': srcAge })
        ]
      })
    );
  assert.equal(split(3, 15).pullBackLegal, 1, 'delivered 3 s before the decision, sent 15 s before it: fresh');
  assert.equal(split(3, 16).pullBackIllegal.stale, 1, 'delivered 3 s before, sent 16 s before: stale');
  assert.equal(split(3, 20).pullBackIllegal.stale, 1, 'delivered 3 s before, sent 20 s before: stale');
  assert.equal(
    P.g2(
      calm(steady, {
        events: [
          {
            t: 42,
            side: 0,
            action: 'distress',
            why: 'pullBackObserve us-s0: pinned, to A, until 60 s',
            ages: { 'us-s0': 3 }
          }
        ]
      })
    ).pullBackIllegal.stale,
    1,
    'a decision with a delivery age but no source age is not assumed fresh'
  );
  // nothing to measure on: no report of the squad, no contact in it
  assert.equal(P.g2(calm(() => ({}))).pullBackIllegal.unmeasured, 1, 'no report of the squad at that sample');
  assert.equal(
    P.g2(calm(() => ({ 'us-s0': [3, 0.9, 0.5, 100, 0, null, 'B', null, 'advance'] }))).pullBackIllegal
      .unmeasured,
    1,
    'a report with no contact: no route-out test to pass'
  );
  assert.equal(
    P.g2(calm(() => ({ 'us-s9': [3, 0.9, 0.5, 100, 0, at, 'B', null, 'advance'] }))).pullBackIllegal
      .unmeasured,
    1,
    'a report of another squad is not this squad'
  );
  // the route is judged on the squad's report: the safe point toward the contact is no route out
  assert.equal(P.g2(calm(steady, { safe: [400, 0] })).pullBackIllegal.noRoute, 1);
  // a safe point that is not away from the contact (80 degrees off the line to it), with nothing on the way, is no route out
  assert.equal(
    P.g2(calm(steady, { safe: [150, 300] })).pullBackIllegal.noRoute,
    1,
    'the way out is not away from the contact even though no contact is on it'
  );
  // a contact of another squad on the line out blocks it
  var blocked = () => ({
    'us-s0': [3, 0.9, 0.5, 100, 0, at, 'B', null, 'advance'],
    'us-s1': [3, 0.9, 0.5, 0, 50, [0, 20, 0.7], 'B', null, 'advance']
  });
  assert.equal(
    P.g2(calm(blocked)).pullBackIllegal.noRoute,
    1,
    'a reported contact within 40 m of the way out'
  );
  // a census episode is not needed and does not make a bad pull-back legal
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
  assert.equal(run({ age: 16 }).pullBackIllegal.stale, 1);
  assert.equal(run({ safe: [400, 0] }).pullBackIllegal.noRoute, 1, 'the safe point is toward the contact');
  // the distress kind in the census row is its own: a pull-back changes none of its counts
  assert.equal(P.distress(calm(steady)).by['pinned, route out'], undefined);
  assert.equal(
    P.distress(calm(steady)).qual.n,
    0,
    'no qualifying episode is made by a pull-back in a squad without distress'
  );
});
test('row 18 measure (Sol 8072919089): the defend order is the protected mission; a later assault, objective, role or posture before expiry is an early reassignment', function () {
  // a mission at 50 s, until 60 s (expires at 110 s); the assault is replaced at 55 s by posture defend, no objective
  var run = (change, o) => {
    o = Object.assign({ at: 90, lostAt: null, why: 'defendInPlace us-s0: pinned, until 60 s' }, o);
    return P.g2(
      trace({
        T: 200,
        orders: t =>
          t < 55
            ? [['us-s0', 'supporting', 'B', 'assault']]
            : t >= o.at && change
              ? change === 'gone'
                ? []
                : [change]
              : [['us-s0', 'holding', null, 'defend']],
        events: [ev(50, o.why)].concat(
          o.lostAt ? [{ t: o.lostAt, side: 0, action: 'plan', why: 'lost B -> hold', ages: {} }] : []
        )
      })
    );
  };
  var one = (r, obj, post) => ['us-s0', r, obj, post];
  assert.equal(run(null).inPlaceLegal, 1, 'defend with no objective from the epoch is not a reassignment');
  assert.equal(run(one('holding', null, 'defend')).inPlaceLegal, 1, 'an identical refresh is not');
  assert.equal(run('gone').inPlaceLegal, 1, 'the squad is gone (dead): nothing to protect');
  assert.equal(run(one('holding', null, 'assault')).inPlaceIllegal.reassignedEarly, 1, 'an assault');
  assert.equal(run(one('holding', 'B', 'defend')).inPlaceIllegal.reassignedEarly, 1, 'it names an objective');
  assert.equal(
    run(one('supporting', null, 'defend')).inPlaceIllegal.reassignedEarly,
    1,
    'it leaves the mission role'
  );
  assert.equal(run(one('holding', null, 'advance')).inPlaceIllegal.reassignedEarly, 1, 'another posture');
  assert.equal(run(one('holding', null, 'assault'), { at: 115 }).inPlaceLegal, 1, 'after the expiry');
  assert.equal(
    run(one('holding', null, 'assault'), { at: 105 }).inPlaceIllegal.reassignedEarly,
    1,
    'at 105 s, the last sample before the expiry, it is still protected'
  );
  assert.equal(
    run(one('holding', null, 'assault'), { at: 110 }).inPlaceLegal,
    1,
    'at 110 s, the expiry instant, the protection has ended (the runtime protects while t < expiry)'
  );
  assert.equal(
    run(one('holding', null, 'assault'), { at: 111 }).inPlaceLegal,
    1,
    'the first sample after the change is at 115 s, after the expiry'
  );
  assert.equal(
    run(one('holding', null, 'assault'), { at: 90, lostAt: 88 }).inPlaceLegal,
    1,
    'a fresh objective loss traced just before explains it'
  );
  assert.equal(
    run(one('holding', null, 'assault'), { at: 90, lostAt: 70 }).inPlaceIllegal.reassignedEarly,
    1
  );
  // the protection window starts after the assignment epoch: the first non-assault sample, here at 60 s
  var late = P.g2(
    trace({
      T: 200,
      orders: t => [['us-s0', 'supporting', 'B', t < 60 ? 'assault' : 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(
    late.inPlaceLegal,
    1,
    'replaced at 60 s (10 s): its own role and objective are the protected order'
  );
  assert.equal(
    P.g2(
      trace({
        T: 200,
        orders: t => [['us-s0', 'supporting', 'B', t < 60 ? 'assault' : t < 80 ? 'defend' : 'advance']],
        events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
      })
    ).inPlaceIllegal.reassignedEarly,
    1,
    'a later posture change from the protected order'
  );
  // the earlier readings stay
  assert.equal(
    run(null, { at: 90, why: 'defendInPlace us-s0: pinned' }).inPlaceIllegal.incomplete,
    1,
    'no expiry'
  );
  var notReplaced = P.g2(
    trace({
      T: 200,
      orders: t => [['us-s0', 'supporting', 'B', t < 65 ? 'assault' : 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(notReplaced.inPlaceIllegal.notReplaced, 1, 'later than 10 s');
  var noAssault = P.g2(
    trace({
      T: 200,
      orders: () => [['us-s0', 'supporting', 'B', 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(noAssault.inPlaceIllegal.noAssault, 1, 'it was not assaulting: nothing to replace');
  // the sample on the decision's own tick is recorded after it: read the order strictly before (Ergo 8077708565)
  var sameTick = P.g2(
    trace({
      T: 200,
      orders: t => [t < 50 ? ['us-s0', 'supporting', 'B', 'assault'] : ['us-s0', 'holding', null, 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(sameTick.inPlaceLegal, 1, 'the decision-tick sample shows the replacement, not the order before it');
  var already = P.g2(
    trace({
      T: 200,
      orders: t => [t < 45 ? ['us-s0', 'supporting', 'B', 'assault'] : ['us-s0', 'holding', null, 'defend']],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(already.inPlaceIllegal.noAssault, 1, 'already defending before the decision');
  // the protected order is read from the decision's own tick on (Sonnet 8081550875): replaced on the 50 s tick, an order given at the
  // 55 s sample is judged against the replacement, never adopted as the protected order
  var tick = change =>
    P.g2(
      trace({
        T: 200,
        orders: t =>
          t < 50
            ? [['us-s0', 'supporting', 'B', 'assault']]
            : t < 55 || !change
              ? [['us-s0', 'holding', null, 'defend']]
              : [change],
        events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
      })
    );
  assert.equal(tick(null).inPlaceLegal, 1, 'replaced on the decision tick and held: legal');
  assert.equal(tick(one('holding', null, 'defend')).inPlaceLegal, 1, 'an identical refresh at the next sample');
  assert.equal(
    tick(one('holding', 'B', 'defend')).inPlaceIllegal.reassignedEarly,
    1,
    'an objective named at the next sample'
  );
  var tickAssault = tick(one('holding', null, 'assault'));
  assert.equal(tickAssault.inPlaceIllegal.reassignedEarly, 1, 'an assault at the next sample');
  assert.equal(tickAssault.inPlaceIllegal.notReplaced, 0, 'replaced on the tick, so not "not replaced"');
  assert.equal(
    tick(one('supporting', null, 'defend')).inPlaceIllegal.reassignedEarly,
    1,
    'another role at the next sample'
  );
  assert.equal(
    tick(one('holding', null, 'advance')).inPlaceIllegal.reassignedEarly,
    1,
    'another posture at the next sample'
  );
  // decided on a sample tick, so the expiry falls on one too (calibration, countryside-1 ge-s1 at 250 s): the sample on the expiry
  // tick is recorded after the protection ends and shows the order that follows the mission, which is not a reassignment
  var expiryTick = P.g2(
    trace({
      T: 200,
      orders: t => [
        t < 50
          ? ['us-s0', 'supporting', 'B', 'assault']
          : t < 110
            ? ['us-s0', 'defend in place', null, 'defend']
            : ['us-s0', 'supporting', null, null]
      ],
      events: [ev(50, 'defendInPlace us-s0: pinned, until 60 s')]
    })
  );
  assert.equal(expiryTick.inPlaceLegal, 1, 'the order after the mission, on the expiry tick');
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
              : rep(o.age, o.strength, { x: 100 + o.move, status: o.status, src: t - o.age - (o.lag || 0) })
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
  // the exit's own trace names the squads (Ergo, #1156): another force trace in the window, naming a squad, is not the exit's
  // evidence, and nor is the exit trace of another objective
  assert.equal(
    run({ why: 'defendObserve us-s0: pinned, until 60 s' }).clockOnly,
    1,
    'a mission trace naming the squad is not the consolidation exit trace'
  );
  assert.equal(
    run({ why: 'consolidation at B ends: us-s0 report 2 s old shows moved 20 m' }).clockOnly,
    1,
    'another objective'
  );
  // the report's age runs from its source time, not its delivery: delivered 3 s ago, sent 15 s and 16 s before the exit
  assert.equal(run({ lag: 12 }).evidenced, 1, 'sent 15 s before');
  assert.equal(run({ lag: 13 }).clockOnly, 1, 'delivered fresh but sent 16 s before');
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
var ARMS8 = ['baseline', 'g1only', 'cand', 'flagoff', 'baseline@t2', 'g1only@t2', 'cand@t2', 'flagoff@t2'];
var ARM_OPTS = {
  baseline: {},
  g1only: { axisLedger: true },
  cand: { axisLedger: true, defendObserve: true, pullBackObserve: true },
  flagoff: {},
  'baseline@t2': { trucks: 2 },
  'g1only@t2': { trucks: 2, axisLedger: true },
  'cand@t2': { trucks: 2, axisLedger: true, defendObserve: true, pullBackObserve: true },
  'flagoff@t2': { trucks: 2 }
};
var OPTIONS8 = ARMS8.map(n => ARM_OPTS[n]);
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
var withSets = (mutate, fn) => {
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  mutate(file);
  var f = path.join(tmp, 'sets-' + Math.random().toString(36).slice(2) + '.json');
  fs.writeFileSync(f, JSON.stringify(file));
  var saved = process.env.CENSUS_SETS;
  process.env.CENSUS_SETS = f;
  try {
    return fn();
  } finally {
    if (saved === undefined) delete process.env.CENSUS_SETS;
    else process.env.CENSUS_SETS = saved;
  }
};
test('g1 is spent, g2-validation is run only for the head Kit gated and with all eight arms, and its blocks never alone', function () {
  var run = (A, names) => {
    names = names || ARMS8;
    return refusal(() => G.validateFrozen(A, M, names.map(n => ARM_OPTS[n] || {}), names));
  };
  assert.match(run({ frozen: 'g1', head: 'abcdef1', gated: 'abcdef1' }), /"g1" is spent/);
  assert.match(run({ frozen: 'g2-validation', head: 'abcdef1' }), /pass --gated/);
  assert.match(run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef2' }), /pass --gated/);
  assert.match(
    run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }, ['baseline', 'g1only', 'cand']),
    /needs the arms .*missing flagoff, baseline@t2, g1only@t2, cand@t2, flagoff@t2/
  );
  assert.match(
    run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }, ARMS6),
    /missing flagoff, flagoff@t2/,
    'row 7 (flag-off exactness) is PENDING without the flag-off arms, so the run needs them'
  );
  assert.equal(run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }), null);
  ['g1-reserve', 'g2-block-b', 'g2-block-c'].forEach(n =>
    assert.match(
      run({ frozen: n, head: 'abcdef1', gated: 'abcdef1' }),
      /is one block of "g2-validation"/,
      n + ' alone would spend a block'
    )
  );
  assert.match(
    run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1', 'seed-offset': '3' }),
    /seed-offset/,
    'the blocks fix their own seeds'
  );
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  assert.deepEqual(file.sets['g2-validation'].requireArms, ARMS8);
  assert.equal(file.sets['g2-validation'].requireGated, true);
  assert.ok(file.sets.g1.spent);
});
test('the G2 validation manifest (Sol 8073001308): three blocks of nine, hashed now, none of them a seed already inspected', function () {
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  var v = file.sets['g2-validation'];
  assert.deepEqual(v.blocks, ['g1-reserve', 'g2-block-b', 'g2-block-c']);
  assert.deepEqual(
    v.blocks.map(n => file.sets[n].seedOffset),
    [3, 14, 15]
  );
  v.blocks.forEach(function (n) {
    var d = file.sets[n];
    assert.equal(d.battles.length, 9, n + ': nine setups, 27 battles in all three blocks of a cell');
    assert.deepEqual(d.battles, G.battlesOf(M, d.seedOffset), n + ' battles are the census cases');
    assert.equal(d.hash, G.setHash(d.battles));
    assert.equal(d.blockOf, 'g2-validation');
    assert.ok(!d.spent);
  });
  assert.equal(
    v.hash,
    G.setHash(v.blocks.map(n => file.sets[n].hash)),
    'the combined hash is of the block hashes'
  );
  assert.equal(G.frozenSet('g2-validation', M).hash, v.hash);
  // not a seed already inspected: offsets 0 (calibration and census), 1 (held-out), 2 (spent g1), 3 (g1-reserve, a block itself)
  var tuples = o => G.battlesOf(M, o).map(G.battleKey);
  var inspected = {};
  [0, 1, 2].forEach(o => tuples(o).forEach(k => (inspected[k] = o)));
  ['g2-block-b', 'g2-block-c'].forEach(function (n) {
    tuples(file.sets[n].seedOffset).forEach(k => assert.ok(inspected[k] === undefined, n + ' replays ' + k));
  });
  var mine = {};
  v.blocks.forEach(n =>
    file.sets[n].battles.forEach(function (b) {
      assert.ok(!mine[G.battleKey(b)], 'two blocks play ' + G.battleKey(b));
      mine[G.battleKey(b)] = 1;
    })
  );
  // the rule that picked them: the smallest two offsets above 3 whose nine battles repeat none of offsets 0-3 or each other
  var used = {};
  [0, 1, 2, 3].forEach(o => tuples(o).forEach(k => (used[k] = 1)));
  var picked = [];
  for (var o = 4; picked.length < 2 && o < 200; o++) {
    var t = tuples(o);
    if (t.some(k => used[k])) continue;
    picked.push(o);
    t.forEach(k => (used[k] = 1));
  }
  assert.deepEqual(picked, [14, 15], 'the blocks are the smallest offsets by the rule');
  // an edited block, a repeated battle, a block of another set, or a changed block list refuses
  assert.match(
    withSets(
      f => (f.sets['g2-block-b'].battles[0].seed += 1),
      () => refusal(() => G.frozenSet('g2-validation', M))
    ),
    /no longer matches the census cases/
  );
  assert.match(
    withSets(
      f => (f.sets['g2-validation'].blocks = ['g1-reserve', 'g2-block-b']),
      () => refusal(() => G.frozenSet('g2-validation', M))
    ),
    /no longer matches its blocks/
  );
  assert.match(
    withSets(
      f => (f.sets['g2-block-c'].blockOf = 'g1'),
      () => refusal(() => G.frozenSet('g2-validation', M))
    ),
    /not a block of it/
  );
  assert.match(
    withSets(
      function (f) {
        // block c plays block b's battles
        f.sets['g2-block-c'].seedOffset = 14;
        f.sets['g2-block-c'].battles = f.sets['g2-block-b'].battles;
        f.sets['g2-block-c'].hash = f.sets['g2-block-b'].hash;
        f.sets['g2-validation'].hash = G.setHash([
          '1446a37cea81',
          f.sets['g2-block-b'].hash,
          f.sets['g2-block-b'].hash
        ]);
      },
      () => refusal(() => G.frozenSet('g2-validation', M))
    ),
    /play the same battle twice/
  );
  assert.match(
    withSets(
      f => (f.sets['g2-block-b'].spent = 'Spent on the head x'),
      () =>
        refusal(() =>
          G.validateFrozen({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }, M, OPTIONS8, ARMS8)
        )
    ),
    /block "g2-block-b" of "g2-validation" is spent/
  );
});
test('the reconciled gate-hash and arm-role guards remain in the combined judge', function () {
  var gateDoc = { g2Gate: G.gateHash(GATE2.GATE), g1Gate: G.gateHash(path.join(DIR, 'g1-gate.json')) };
  assert.equal(refusal(() => GATE2.checkGates(gateDoc)), null);
  assert.match(
    refusal(() => GATE2.checkGates(Object.assign({}, gateDoc, { g1Gate: 'deadbeef0000' }))),
    /G1 GATE CHANGED AFTER THE RUN/
  );
  var A = { frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' };
  assert.equal(refusal(() => G.validateFrozen(A, M, OPTIONS8, ARMS8)), null);
  assert.match(refusal(() => G.validateFrozen(A, M, [], ARMS8)), /incomplete or duplicate arm options/);
  assert.match(
    refusal(() => G.validateFrozen(A, M, OPTIONS8.concat({}), ARMS8.concat('baseline'))),
    /incomplete or duplicate arm options/
  );
  var wrongTrucks = OPTIONS8.map(o => Object.assign({}, o));
  wrongTrucks[6].trucks = 0;
  assert.match(
    refusal(() => G.validateFrozen(A, M, wrongTrucks, ARMS8)),
    /cand@t2 must run trucks=2/
  );
  var wrongFlags = OPTIONS8.map(o => Object.assign({}, o));
  wrongFlags[2].axisLedger = false;
  assert.match(
    refusal(() => G.validateFrozen(A, M, wrongFlags, ARMS8)),
    /cand must run with axisLedger=true/
  );
  var wrongBase = OPTIONS8.map(o => Object.assign({}, o));
  wrongBase[0].axisLedger = true;
  assert.match(
    refusal(() => G.validateFrozen(A, M, wrongBase, ARMS8)),
    /baseline must run with axisLedger=false/
  );
  var wrongOff = OPTIONS8.map(o => Object.assign({}, o));
  wrongOff[3].axisLedger = true;
  assert.match(
    refusal(() => G.validateFrozen(A, M, wrongOff, ARMS8)),
    /flagoff must run with axisLedger=false/
  );
});
function runCli(args, env) {
  var r = cp.spawnSync(process.execPath, [path.join(DIR, 'principles-census.js')].concat(args), {
    encoding: 'utf8',
    timeout: 400000,
    env: Object.assign({}, process.env, env || {})
  });
  return { code: r.status, text: (r.stdout || '') + (r.stderr || '') };
}
test('end to end on a two-block, one-battle-a-block test set with the six arms: a run of the real code is judged (and cannot pass); the doc is refused when tampered', function () {
  if (process.env.G2_CHECK_NO_BATTLE) return;
  var sets = path.join(tmp, 'test-sets.json');
  var block = (off, extra) =>
    Object.assign({ seedOffset: off, cases: ['village-7-3v3'], blockOf: 'g2-validation' }, extra, {
      battles: G.battlesOf(M, off, ['village-7-3v3']),
      hash: G.setHash(G.battlesOf(M, off, ['village-7-3v3']))
    });
  var b1 = block(97),
    b2 = block(96);
  var def = {
    blocks: ['g1-reserve', 'g2-block-b'],
    hash: G.setHash([b1.hash, b2.hash]),
    requireGated: true,
    requireArmRoles: true,
    requireArms: ARMS6
  };
  var other = { seedOffset: 95, cases: ['village-7-3v3'] };
  other.battles = G.battlesOf(M, other.seedOffset, other.cases);
  other.hash = G.setHash(other.battles);
  fs.writeFileSync(
    sets,
    JSON.stringify({ sets: { 'g1-reserve': b1, 'g2-block-b': b2, 'g2-validation': def, 'g1-other': other } })
  );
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
    runCli(['--frozen', 'g2-validation', '--head', 'abcdef1', '--arm', 'baseline:'], env).text,
    /pass --gated/
  );
  assert.match(
    runCli(
      ['--frozen', 'g2-validation', '--head', 'abcdef1', '--gated', 'abcdef1', '--arm', 'baseline:'],
      env
    ).text,
    /needs the arms/
  );
  var made = runCli(
    [
      '--frozen',
      'g2-validation',
      '--head',
      'abcdef1',
      '--gated',
      'abcdef1',
      '--jobs',
      '8',
      '--traces',
      path.join(tmp, 'traces'),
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
  // the observer keeps the squads' own observe traces and each squad's teams, for the withdrawal rows
  var tr = JSON.parse(fs.readFileSync(path.join(tmp, 'traces', 'cand-village-7-3v3-off-s97.json')));
  assert.ok(Array.isArray(tr.squadEvents), 'the squads observe traces are kept apart from the force traces');
  assert.ok(
    tr.squadEvents.every(
      e =>
        typeof e.t === 'number' &&
        (e.side === 0 || e.side === 1) &&
        /^(us|ge)-/.test(e.sq) &&
        typeof e.why === 'string'
    ),
    'each with its time, side, squad and text'
  );
  assert.ok(
    tr.samples.some(
      smp =>
        smp.px.teams &&
        Object.keys(smp.px.teams).some(q => smp.px.teams[q].length === 2 && smp.px.teams[q][0].length === 3)
    ),
    'each sample has the squads teams: men up, moving, stopped and sheltered'
  );
  assert.equal(
    typeof doc.arms.cand.respawn.off.aggregate.pull.withdrawals,
    'number',
    'the aggregate has the withdrawal measure'
  );
  assert.deepEqual(doc.seedOffsets, [97, 96]);
  assert.deepEqual(
    Object.keys(doc.arms.cand.respawn.off.cases).sort(),
    ['g1-reserve:village-7-3v3', 'g2-block-b:village-7-3v3'],
    'the cases of every block, each named by its block'
  );
  assert.equal(doc.arms.cand.respawn.off.aggregate.battles, 2, 'the aggregate is of both blocks');
  assert.ok(
    doc.arms.cand.respawn.off.cases['g1-reserve:village-7-3v3'].hash,
    'every battle records its trace hash'
  );
  assert.ok(Array.isArray(doc.arms.cand.scan.writes), 'the static scan looks for direct writes');
  var real = runCli(['--g2', out], env);
  assert.equal(real.code, 1, real.text);
  assert.match(
    real.text,
    /G2 GATE \(G1 \+ G2a\/G2b, one verdict\): NOT PASSED over 4 cells and 2 respawn pools/
  );
  assert.match(real.text, /\| 8 \| /);
  assert.match(
    real.text,
    /blocks: g1-reserve \(seed offset 97, [0-9a-f]{12}\), g2-block-b \(seed offset 96, /
  );
  assert.match(real.text, /each block of this cell on its own/);
  assert.match(real.text, /- g1-reserve \(seed offset 97, 1 battles an arm; distress episodes:/);
  assert.match(real.text, /- g2-block-b \(seed offset 96, 1 battles an arm; distress episodes:/);
  assert.match(real.text, /## POOL respawn off: trucks 0 \+ trucks 2, raw counts added/);
  assert.match(real.text, /## POOL respawn on: trucks 0 \+ trucks 2, raw counts added/);
  assert.match(real.text, /not a gate: the pooled rows \(11-14, 16, 17\) in this cell alone/);
  var tamper = (name, edit, re) => {
    var d = JSON.parse(fs.readFileSync(out));
    edit(d);
    if (name === 'blind' || name === 'empty') d.armDigest = G.armDigest(d);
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
  tamper('armDigest', d => delete d.armDigest, /arm digest/);
  tamper(
    'block',
    d => delete d.arms.cand.respawn.off.cases['g2-block-b:village-7-3v3'],
    /not the whole frozen set/
  );
  tamper('offsets', d => (d.seedOffsets = [97]), /seed offsets/);
  tamper('blocks', d => (d.frozen.blocks = d.frozen.blocks.slice(0, 1)), /other blocks than the set/);
  tamper('cell', d => delete d.arms.cand.respawn.on, /has no respawn on battles/); // the whole-set coverage (#1140) refuses a missing respawn arm before any cell is read
  tamper(
    'otherset',
    d => {
      d.frozen = Object.assign({}, d.frozen, { name: 'g1-other', hash: other.hash, offset: 95 });
      d.seedOffsets = undefined;
      d.seedOffset = 95;
    },
    /is on set g1-other .*, not g2-validation/
  );
  tamper(
    'wrongTruck',
    d => {
      d.arms['cand@t2'].opts.trucks = 0;
      d.armDigest = G.armDigest(d);
    },
    /must run trucks=2/
  );
  tamper(
    'wrongRole',
    d => {
      d.arms.cand.opts.axisLedger = false;
      d.armDigest = G.armDigest(d);
    },
    /must run with axisLedger=true/
  );
  tamper(
    'wrongOff',
    d => {
      d.arms.flagoff = clone(d.arms.cand);
      d.armDigest = G.armDigest(d);
    },
    /flagoff must run with axisLedger=false/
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
  okDoc.armDigest = G.armDigest(okDoc);
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var ok = runCli(['--g2', okf], env);
  assert.equal(ok.code, 0, ok.text);
  assert.match(
    ok.text,
    /G2 GATE \(G1 \+ G2a\/G2b, one verdict\): PASSED over 4 cells and 2 respawn pools \(0 FAIL, 0 PENDING/
  );
  var noHash = clone(okDoc);
  ['baseline', 'flagoff'].forEach(n =>
    ['off', 'on'].forEach(r =>
      Object.keys(noHash.arms[n].respawn[r].cases).forEach(
        k => delete noHash.arms[n].respawn[r].cases[k].hash
      )
    )
  );
  noHash.armDigest = G.armDigest(noHash);
  var noHashFile = path.join(tmp, 'no-hash.json');
  fs.writeFileSync(noHashFile, JSON.stringify(noHash));
  var noHashRun = runCli(['--g2', noHashFile], env);
  assert.equal(noHashRun.code, 1, noHashRun.text);
  assert.match(noHashRun.text, /a flag-off or baseline battle has no trace hash/);
  // one sparse cell is carried by its pool: 7 + 12 = 19 distress episodes
  okDoc.arms['cand@t2'].respawn.off.aggregate.distress.episodes = 7;
  okDoc.arms['cand@t2'].respawn.off.aggregate.distress.unchanged = 2;
  okDoc.armDigest = G.armDigest(okDoc);
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var carried = runCli(['--g2', okf], env);
  assert.equal(carried.code, 0, carried.text);
  // a cell row that fails in one cell fails the stack although every pool passes: row 9, one more unresolved consolidation than G1-only
  okDoc.arms.cand.respawn.on.aggregate.consol.still = 11;
  okDoc.armDigest = G.armDigest(okDoc);
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var cellFail = runCli(['--g2', okf], env);
  assert.equal(cellFail.code, 1, cellFail.text);
  assert.match(cellFail.text, /NOT PASSED over 4 cells and 2 respawn pools \(1 FAIL, 0 PENDING/);
  okDoc.arms.cand.respawn.on.aggregate.consol.still = 5;
  // a sparse pool is PENDING and fails the stack, and the respawn-on pool cannot make up for it
  okDoc.arms['cand@t2'].respawn.off.aggregate.distress.episodes = 3;
  okDoc.arms.cand.respawn.off.aggregate.distress.episodes = 3;
  okDoc.arms.cand.respawn.on.aggregate.distress.episodes = 40;
  okDoc.arms['cand@t2'].respawn.on.aggregate.distress.episodes = 40;
  okDoc.armDigest = G.armDigest(okDoc);
  fs.writeFileSync(okf, JSON.stringify(okDoc));
  var thin = runCli(['--g2', okf], env);
  assert.equal(thin.code, 1, 'a sparse respawn-off pool is PENDING and fails the stack\n' + thin.text);
  assert.match(thin.text, /NOT PASSED over 4 cells and 2 respawn pools \(0 FAIL, [1-9]\d* PENDING/);
  assert.match(thin.text, /POOL respawn off[^\n]*candidate 6\)/);
  assert.match(thin.text, /POOL respawn on[^\n]*candidate 80\)/, 'the respawn-on pool is its own two cells');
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
          .slice(0, +process.env.G2_LINES || 12)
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
    ' checks: rows 1-18 at their bars, past them and without a denominator; the G2 measures on hand-made traces; g1 spent, g2-validation gated and made of three hashed blocks; a two-block six-arm frozen run judged end to end'
);
