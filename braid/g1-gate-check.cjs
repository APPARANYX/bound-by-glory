#!/usr/bin/env node
/* The G1 strict census gate's own check (scripts/braid-handoff/census/generals/g1-gate.js, g1-gate.json, census-sets.json), for CI.
 *
 *   rules     each of Sol's G1 rules (8056982906 section 2) on a passing arm, on an arm that fails by one step past the bar, at the bar,
 *             and with its denominator missing (PENDING, which fails strict); the control: the prior stack as its own candidate fails
 *   measures  one main effort and its power share, unnamed secondary assaults, additions to a culminated axis, on hand-made traces
 *   frozen    the held-out sets: the real ones match the census cases; a run needs the whole set and a head; a result of another set,
 *             another sets file, without a head or edited is refused (a test set file stands in, so the real seeds are never played here)
 *   end to end  a frozen run of a one-battle test set, then the judgement: a baseline judged as its own candidate does not pass
 * g1-gate-mutants.cjs changes the gate, the measures and the frozen-set guards and confirms this file fails on every change.
 */
'use strict';
var assert = require('assert');
var cp = require('child_process');
var crypto = require('crypto');
var fs = require('fs');
var os = require('os');
var path = require('path');
var DIR = path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals');
var G = require(path.join(DIR, 'census-guard.js'));
var P = require(path.join(DIR, 'principles-census.js'));
var M = require(path.join(DIR, 'momentum-census.js'));
var GATE = require(path.join(DIR, 'g1-gate.js'));
var PARAMS = JSON.parse(fs.readFileSync(path.join(DIR, 'g1-gate.json'))).params;
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'g1-gate-'));
var clone = x => JSON.parse(JSON.stringify(x));
var tests = [];
var test = (name, fn) => tests.push([name, fn]);

/* ---- a refusal is an exit 2 with a message; here it throws so a test can read it ---- */
function refusal(fn) {
  var exit = process.exit,
    err = console.error;
  var msg = null;
  process.exit = function (c) {
    throw new Error('EXIT ' + c);
  };
  console.error = function (m) {
    msg = String(m);
  };
  try {
    fn();
  } catch (e) {
    if (!/^EXIT 2/.test(e.message)) throw e;
  } finally {
    process.exit = exit;
    console.error = err;
  }
  return msg;
}

/* ================== rules ================== */
var one = P.analyse(
  (function () {
    var smp = [0, 5].map(t => ({
      t: t,
      owners: { A: 'neutral' },
      men: {},
      gens: [
        { side: 0, focus: 'A', orders: [] },
        { side: 1, focus: 'A', orders: [] }
      ],
      px: { f: [], truth: {}, posture: {} }
    }));
    return {
      seconds: 5,
      sample: 5,
      objectives: [{ id: 'A', x: 0, z: 0, r: 20 }],
      roster: {},
      samples: smp,
      events: [],
      termKeys: [],
      rates: {},
      end: { time: 600, ended: false, winner: null, summary: { culminations: 0, captures: 0 } }
    };
  })()
);
function agg(patch) {
  var a = P.aggregate([clone(one)]);
  a.battles = 9;
  a.momentum.windows = 400;
  a.momentum.blind = 0;
  a.momentum.mainLongStalls = 10;
  a.momentum.lostInLong = 100;
  a.momentum.captures = 20;
  a.preserve.longMin = 50;
  a.preserve.battleMin = 180;
  a.shifts = { shifts: 10, toDefence: 1, observable: 8, productive: 6 };
  a.conc = Object.assign({}, a.conc, {
    mainSamples: 100,
    attackSamples: 100,
    mainSplit: 0,
    shareOk: 100,
    unnamedSecondary: 0,
    culmAdds: 0
  });
  a.timing = Object.assign({}, a.timing, {
    culmMarks: 5,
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
    },
    untracedReversals: 0,
    dwellBreaks: 0,
    reversals: 0
  });
  a.know = Object.assign({}, a.know, { decisions: 6, blindDecisions: 0, epochChecks: 50, earlyJudged: 0 });
  if (patch) patch(a);
  return a;
}
var BASE = () =>
  agg(function (a) {
    a.conc.unnamedSecondary = 40;
    a.timing.release.illegal = 2;
  });
var CAND = patch =>
  agg(function (a) {
    a.momentum.mainLongStalls = 5;
    a.momentum.lostInLong = 70;
    a.momentum.captures = 19;
    a.preserve.longMin = 50;
    patch && patch(a);
  });
var ctxOf = (arm, o) =>
  Object.assign(
    {
      params: PARAMS,
      scan: { violations: [], reads: {} },
      reset: { leaks: [], other: [] },
      pool: { observable: arm.shifts.observable, productive: arm.shifts.productive }
    },
    o || {}
  );
var rules = (b, a, o) => GATE.g1Rules(b, a, ctxOf(a, o));
var status = (rs, id) => {
  var r = rs.filter(x => x.id === id)[0];
  assert.ok(r, 'no rule ' + id);
  return r.status;
};

test('a candidate that meets every bar passes every rule', function () {
  var rs = rules(BASE(), CAND());
  rs.forEach(r => assert.equal(r.status, 'PASS', r.id + ': ' + r.detail));
  assert.equal(rs.length, 15, 'the whole gate: ' + rs.map(r => r.id).join(','));
});
test('the control: the prior stack as its own candidate does not pass (the improvement bars fail, none passes by default)', function () {
  var b = BASE();
  var rs = rules(b, clone(b));
  ['g1.mainLong', 'g1.lostLong'].forEach(id => assert.equal(status(rs, id), 'FAIL', id));
  assert.ok(rs.some(r => r.status !== 'PASS'));
  assert.equal(status(rs, 'g1.captures'), 'PASS', 'unchanged captures are within 0.90');
  assert.equal(status(rs, 'g1.time'), 'PASS', 'unchanged time is within 1.10');
});
test('g1.mainLong: C/B <= 0.70 and C <= 7', function () {
  var at = c =>
    status(
      rules(
        agg(a => (a.momentum.mainLongStalls = 10)),
        agg(a => (a.momentum.mainLongStalls = c))
      ),
      'g1.mainLong'
    );
  assert.equal(at(7), 'PASS', '7/10 = 0.70 and 7 <= 7');
  assert.equal(at(8), 'FAIL', '0.80');
  var small = c =>
    status(
      rules(
        agg(a => (a.momentum.mainLongStalls = 9)),
        agg(a => (a.momentum.mainLongStalls = c))
      ),
      'g1.mainLong'
    );
  assert.equal(small(6), 'PASS', '6/9 = 0.67');
  assert.equal(small(7), 'FAIL', '7/9 = 0.78: the count is fine, the ratio is not');
  var big = c =>
    status(
      rules(
        agg(a => (a.momentum.mainLongStalls = 20)),
        agg(a => (a.momentum.mainLongStalls = c))
      ),
      'g1.mainLong'
    );
  assert.equal(big(8), 'FAIL', '0.40 but a count of 8 > 7');
  assert.equal(big(7), 'PASS');
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.mainLongStalls = 10)),
        agg(a => (a.momentum.mainLongStalls = null))
      ),
      'g1.mainLong'
    ),
    'PENDING',
    'a candidate count that is not a number is no denominator, not zero'
  );
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.mainLongStalls = 0)),
        agg(a => (a.momentum.mainLongStalls = 0))
      ),
      'g1.mainLong'
    ),
    'PENDING',
    'nothing to improve on: no denominator'
  );
});
test('g1.lostLong: C/B <= 0.80', function () {
  var at = c =>
    status(
      rules(
        agg(a => (a.momentum.lostInLong = 100)),
        agg(a => (a.momentum.lostInLong = c))
      ),
      'g1.lostLong'
    );
  assert.equal(at(80), 'PASS');
  assert.equal(at(81), 'FAIL');
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.lostInLong = 100)),
        agg(a => (a.momentum.lostInLong = null))
      ),
      'g1.lostLong'
    ),
    'PENDING',
    'a candidate count that is not a number is no denominator, not zero'
  );
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.lostInLong = 0)),
        agg()
      ),
      'g1.lostLong'
    ),
    'PENDING'
  );
});
test('g1.time: all-axis long-stall minutes per battle-minute, C/B <= 1.10', function () {
  var at = m =>
    status(
      rules(
        agg(a => (a.preserve.longMin = 50)),
        agg(a => (a.preserve.longMin = m))
      ),
      'g1.time'
    );
  assert.equal(at(55), 'PASS', '1.10');
  assert.equal(at(55.5), 'FAIL', '1.11');
  assert.equal(
    status(
      rules(
        agg(a => (a.preserve.longMin = 50)),
        agg(a => ((a.preserve.longMin = 50), (a.preserve.battleMin = 0)))
      ),
      'g1.time'
    ),
    'PENDING',
    'no candidate battle-minutes is no denominator, not zero time'
  );
  assert.equal(
    status(
      rules(
        agg(a => (a.preserve.longMin = 50)),
        agg(a => ((a.preserve.longMin = null), (a.preserve.battleMin = 180)))
      ),
      'g1.time'
    ),
    'PENDING',
    'no candidate long-stall minutes is no denominator, not zero'
  );
  var bm = status(
    rules(
      agg(a => (a.preserve.longMin = 50)),
      agg(a => ((a.preserve.longMin = 50), (a.preserve.battleMin = 100)))
    ),
    'g1.time'
  );
  assert.equal(bm, 'FAIL', 'the same minutes in fewer battle-minutes is more time');
  assert.equal(
    status(
      rules(
        agg(a => (a.preserve.longMin = 0)),
        agg()
      ),
      'g1.time'
    ),
    'PENDING'
  );
});
test('g1.captures: C/B >= 0.90', function () {
  var at = c =>
    status(
      rules(
        agg(a => (a.momentum.captures = 20)),
        agg(a => (a.momentum.captures = c))
      ),
      'g1.captures'
    );
  assert.equal(at(18), 'PASS');
  assert.equal(at(17), 'FAIL');
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.captures = 20)),
        agg(a => (a.momentum.captures = null))
      ),
      'g1.captures'
    ),
    'PENDING',
    'a candidate count that is not a number is no denominator, not zero'
  );
  assert.equal(
    status(
      rules(
        agg(a => (a.momentum.captures = 0)),
        agg()
      ),
      'g1.captures'
    ),
    'PENDING'
  );
});
test('g1.shift: 50% of the fully observable shifts, 4 needed in the arm or pooled, else PENDING', function () {
  var at = (obs, prod, pool) =>
    status(
      GATE.g1Rules(
        BASE(),
        agg(a => (a.shifts = { shifts: 9, toDefence: 0, observable: obs, productive: prod })),
        ctxOf(agg(), { pool: pool || { observable: obs, productive: prod } })
      ),
      'g1.shift'
    );
  assert.equal(at(4, 2), 'PASS', '2 of 4');
  assert.equal(at(4, 1), 'FAIL');
  assert.equal(at(5, 2), 'FAIL', '2 of 5 is 40%');
  assert.equal(at(5, 3), 'PASS');
  assert.equal(at(3, 3), 'PENDING', 'three observable, no pool: no denominator');
  assert.equal(at(3, 1, { observable: 8, productive: 4 }), 'PASS', 'pooled over both respawn arms: 4 of 8');
  assert.equal(at(3, 3, { observable: 8, productive: 3 }), 'FAIL', 'pooled 3 of 8');
  assert.equal(at(0, 0), 'PENDING');
});
test('g1.oneMain and g1.power: one main effort, and 60% of the movable power in 90% of attacking samples', function () {
  var r = patch => rules(BASE(), CAND(patch));
  assert.equal(
    status(
      r(a => (a.conc.mainSplit = 1)),
      'g1.oneMain'
    ),
    'FAIL',
    'one sample split: not one main effort'
  );
  assert.equal(
    status(
      r(a => (a.conc.shareOk = 90)),
      'g1.power'
    ),
    'PASS',
    '90 of 100'
  );
  assert.equal(
    status(
      r(a => (a.conc.shareOk = 89)),
      'g1.power'
    ),
    'FAIL'
  );
  ['g1.oneMain', 'g1.power', 'g1.unnamed'].forEach(id =>
    assert.equal(
      status(
        r(a => ((a.conc.attackSamples = 0), (a.conc.mainSamples = 0))),
        id
      ),
      'PENDING',
      id
    )
  );
});
test('g1.unnamed: zero unnamed secondary assaults', function () {
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.conc.unnamedSecondary = 1))
      ),
      'g1.unnamed'
    ),
    'FAIL'
  );
  assert.equal(status(rules(BASE(), CAND()), 'g1.unnamed'), 'PASS');
});
test('g1.culmAdds: zero additions to a culminated axis; PENDING if the ledger marked none', function () {
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.conc.culmAdds = 1))
      ),
      'g1.culmAdds'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.timing.culmMarks = 0))
      ),
      'g1.culmAdds'
    ),
    'PENDING',
    'no marks, no adds: nothing observed'
  );
});
test('g1.release: illegal reserve releases 0/N, N = 0 allowed', function () {
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.timing.release.illegal = 1))
      ),
      'g1.release'
    ),
    'FAIL'
  );
  var none = status(
    rules(
      BASE(),
      CAND(
        a =>
          (a.timing.release = {
            n: 0,
            legal: 0,
            illegal: 0,
            unnamedPlug: 0,
            backstop: 0,
            heldUp: 0,
            below60: 0,
            counter: 0,
            other: 0
          })
      )
    ),
    'g1.release'
  );
  assert.equal(none, 'PASS', '0/0 is published and passes');
});
test('g1.reversals: untraced reversals and dwell breaks are each a failure', function () {
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.timing.untracedReversals = 1))
      ),
      'g1.reversals'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.timing.dwellBreaks = 1))
      ),
      'g1.reversals'
    ),
    'FAIL'
  );
});
test('G0 integrity rows: beliefs-only, reset, stale decisions, epochs', function () {
  assert.equal(
    status(
      GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { scan: { violations: ['rt.i.hp'], reads: {} } })),
      'g1.beliefs'
    ),
    'FAIL'
  );
  assert.equal(
    status(GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { scan: { reads: {} } })), 'g1.beliefs'),
    'PENDING',
    'no violation list is no scan, not a clean one'
  );
  assert.equal(
    status(
      GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { scan: { violations: {}, reads: {} } })),
      'g1.beliefs'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { reset: { leaks: ['ledgers'], other: [] } })),
      'g1.reset'
    ),
    'FAIL'
  );
  assert.equal(status(GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { reset: null })), 'g1.reset'), 'PENDING');
  assert.equal(
    status(GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { reset: { other: [] } })), 'g1.reset'),
    'PENDING',
    'no leak list is no reset measurement, not a clean one'
  );
  assert.equal(
    status(GATE.g1Rules(BASE(), CAND(), ctxOf(CAND(), { reset: { leaks: {}, other: [] } })), 'g1.reset'),
    'PENDING'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.know.blindDecisions = 1))
      ),
      'g1.stale'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.know.decisions = 0))
      ),
      'g1.stale'
    ),
    'PENDING'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.know.earlyJudged = 1))
      ),
      'g1.epoch'
    ),
    'FAIL'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => (a.know.epochChecks = 0))
      ),
      'g1.epoch'
    ),
    'PENDING'
  );
});

/* ================== measures ================== */
var SQ = { 'us-s0': 4, 'us-s1': 4, 'us-s2': 4, 'us-s3': 4 };
function trace(spec) {
  var roster = {};
  Object.keys(SQ).forEach(sq => {
    for (var k = 0; k < SQ[sq]; k++) roster[sq + '-' + k] = [sq, 0];
  });
  var samples = [];
  for (var t = 0; t <= spec.T; t += 5) {
    samples.push({
      t: t,
      owners: { A: 'neutral', B: 'neutral', C: 'neutral' },
      men: {},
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
          reps: side === 0 ? spec.reps(t) : {},
          act: {},
          safe: [0, 0],
          axes: spec.axes ? spec.axes(t, side) : null
        })),
        truth: {},
        posture: {}
      }
    });
  }
  return {
    seconds: spec.T,
    sample: 5,
    objectives: [
      { id: 'A', x: 0, z: 0, r: 20 },
      { id: 'B', x: 200, z: 0, r: 20 },
      { id: 'C', x: 400, z: 0, r: 20 }
    ],
    roster: roster,
    samples: samples,
    events: spec.events || [],
    termKeys: [],
    rates: {},
    end: { time: spec.T, ended: false, winner: null, summary: { culminations: 0, captures: 0 } }
  };
}
var rep = (age, strength) => [age, strength, 0, 100, 0, null, 'B', null];
test('power share: the main effort holds at least 60% of the reported power of the movable squads (strength x men), reserve and garrison left out', function () {
  var run = (strengths, o) =>
    P.concentration(
      trace({
        T: 10,
        orders: () => [
          ['us-s0', 'main effort', 'B', 'assault'],
          ['us-s1', 'supporting', 'B', 'assault'],
          ['us-s2', o && o.s2role ? o.s2role : 'reserve', null, null],
          ['us-s3', 'garrison', 'A', 'defend']
        ],
        reps: () => ({
          'us-s0': rep(2, strengths[0]),
          'us-s1': rep(2, strengths[1]),
          'us-s2': rep(o && o.age != null ? o.age : 2, 1),
          'us-s3': rep(2, 1)
        })
      }),
      []
    );
  // 4 men each: main 1.0 x 4 = 4, supporting 0.5 x 4 = 2: 4 / 6 = 0.67
  assert.deepEqual([run([1, 0.5]).attackSamples, run([1, 0.5]).shareOk], [3, 3]);
  assert.equal(run([1, 0.66]).shareOk, 3, '1 / 1.66 = 0.602');
  assert.equal(run([1, 0.67]).shareOk, 0, '1 / 1.67 = 0.599 is under 0.6');
  assert.equal(run([0.6, 0.4]).shareOk, 3, '0.6 / 1.0 = 0.60: at the bar');
  assert.equal(run([0.5, 0.5]).shareOk, 0, '0.50');
  assert.equal(
    run([1, 0.5], { s2role: 'supporting' }).shareOk,
    0,
    'a third movable squad of full strength (4 of 10 power) is movable power'
  );
  assert.equal(
    run([1, 0.5], { s2role: 'supporting', age: 40 }).shareOk,
    3,
    'a movable squad whose report is 40 s old counts for nothing'
  );
});
test('unnamed secondary assault: a squad assaulting past the main effort in the role "supporting" counts; a named role does not', function () {
  var run = role =>
    P.concentration(
      trace({
        T: 10,
        orders: () => [
          ['us-s0', 'main effort', 'B', 'assault'],
          ['us-s1', role, 'C', 'assault']
        ],
        reps: () => ({ 'us-s0': rep(2, 1), 'us-s1': rep(2, 1) })
      }),
      []
    ).unnamedSecondary;
  assert.equal(run('supporting'), 3);
  ['garrison', 'relief', 'contain', 'fix', 'pull back', 'reserve'].forEach(r => assert.equal(run(r), 0, r));
  var same = P.concentration(
    trace({
      T: 10,
      orders: () => [
        ['us-s0', 'main effort', 'B', 'assault'],
        ['us-s1', 'supporting', 'B', 'assault']
      ],
      reps: () => ({ 'us-s0': rep(2, 1), 'us-s1': rep(2, 1) })
    }),
    []
  );
  assert.equal(
    same.unnamedSecondary,
    0,
    'supporting the main effort on its own objective is not a second assault'
  );
});
test('culminated additions: a squad ordered onto an axis the ledger marked culminated, up to 150 s after the mark', function () {
  var run = (at, markAt) =>
    P.concentration(
      trace({
        T: 300,
        orders: t =>
          [['us-s0', 'main effort', 'A', 'assault']].concat(
            t >= at ? [['us-s1', 'supporting', 'B', 'assault']] : []
          ),
        reps: () => ({}),
        events: [
          { t: markAt, side: 0, action: 'axis', why: 'culminated at B: 3 men for 4 m in 60 s', ages: {} }
        ]
      }),
      []
    );
  assert.equal(run(100, 50).culmAdds, 1, 'ordered at 100 s onto an axis marked at 50 s');
  assert.equal(run(50, 50).culmAdds, 0, 'the same sample as the mark: not yet');
  assert.equal(run(205, 50).culmAdds, 0, 'more than 150 s after the mark');
  assert.equal(run(100, 150).culmAdds, 0, 'ordered before the mark');
  assert.equal(
    P.timing(
      trace({
        T: 10,
        orders: () => [],
        reps: () => ({}),
        events: [
          { t: 5, side: 0, action: 'axis', why: 'culminated at B: x', ages: {} },
          { t: 6, side: 0, action: 'axis', why: 'weight from B to A: y', ages: {} }
        ]
      }),
      []
    ).culmMarks,
    1
  );
});

/* ================== the frozen sets ================== */
test('the gate and the measure agree on the share of the movable power the main effort must hold', function () {
  assert.equal(PARAMS.mainShare, P.MAIN_SHARE);
});
test('the real frozen sets match the census cases and are not the sets already used (offset 0, 1)', function () {
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  assert.deepEqual(Object.keys(file.sets), ['g1', 'g1-reserve']);
  var seen = {};
  Object.keys(file.sets).forEach(function (n) {
    var d = file.sets[n];
    assert.ok(d.seedOffset >= 2, n + ' reuses a seed offset already judged on (0 census, 1 held-out)');
    assert.deepEqual(d.battles, G.battlesOf(M, d.seedOffset), n + ' battles');
    assert.equal(d.hash, G.setHash(d.battles));
    assert.equal(G.frozenSet(n, M).hash, d.hash);
    d.battles.forEach(function (b) {
      assert.ok(!seen[b.scenario + ' ' + b.seed], 'seed ' + b.scenario + ' ' + b.seed + ' is in two sets');
      seen[b.scenario + ' ' + b.seed] = 1;
    });
  });
  assert.equal(file.sets.g1.battles.length, 9);
});
test("a frozen run needs the whole set, both respawn settings and a head; the offset is the set's", function () {
  var run = (A, armOpts) => refusal(() => G.validateFrozen(A, M, armOpts));
  assert.equal(run({}), null);
  assert.equal(run({ frozen: 'g1', head: 'abcdef1' }), null);
  assert.match(run({ frozen: 'nope', head: 'abcdef1' }), /no frozen set called "nope"/);
  assert.match(run({ frozen: 'g1' }), /pass --head/);
  assert.match(run({ frozen: 'g1', head: 'not-a-sha' }), /pass --head/);
  assert.match(run({ frozen: 'g1', head: 'abc' }), /pass --head/, 'under 7 hex digits is no head');
  assert.match(run({ frozen: 'g1', head: 'abcdef1', only: 'meeting-3' }), /whole set is judged/);
  assert.match(run({ frozen: 'g1', head: 'abcdef1', respawn: 'on' }), /both settings/);
  assert.match(run({ frozen: 'g1', head: 'abcdef1', 'seed-offset': '1' }), /not the frozen set's 2/);
  ['scenario', 'seed', 'squads', 'enemySquads', 'respawn', 'duration'].forEach(k => {
    var o = {};
    o[k] = 1;
    assert.match(
      run({ frozen: 'g1', head: 'abcdef1' }, [o]),
      new RegExp(k),
      'an --arm may not replace the frozen battle ' + k
    );
  });
  assert.equal(run({ frozen: 'g1', head: 'abcdef1' }, [{ axisLedger: true }]), null);
  var ok = G.validateFrozen({ frozen: 'g1', head: 'abcdef1', 'seed-offset': '2', respawn: 'off,on' }, M, [
    {}
  ]);
  assert.deepEqual([ok.name, ok.offset, ok.head], ['g1', 2, 'abcdef1']);
});
function withSets(mutate, fn) {
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  mutate(file);
  var f = path.join(tmp, 'sets-' + Math.random().toString(36).slice(2) + '.json');
  fs.writeFileSync(f, JSON.stringify(file));
  var old = process.env.CENSUS_SETS;
  process.env.CENSUS_SETS = f;
  try {
    return fn();
  } finally {
    if (old === undefined) delete process.env.CENSUS_SETS;
    else process.env.CENSUS_SETS = old;
  }
}
test('an edited frozen set, or a case that changed, makes every judgement refuse', function () {
  assert.match(
    refusal(() =>
      withSets(
        f => (f.sets.g1.battles[0].seed += 1),
        () => G.frozenSet('g1', M)
      )
    ),
    /no longer matches/
  );
  assert.match(
    refusal(() =>
      withSets(
        f => (f.sets.g1.hash = '000000000000'),
        () => G.frozenSet('g1', M)
      )
    ),
    /no longer matches/
  );
  assert.match(
    refusal(() =>
      withSets(
        f => (f.sets.g1.seedOffset = 5),
        () => G.frozenSet('g1', M)
      )
    ),
    /no longer matches/,
    'the offset moved but the battles did not'
  );
  var saved = M.CASES[0][1].seed;
  M.CASES[0][1].seed = saved + 1;
  try {
    assert.match(
      refusal(() => G.frozenSet('g1', M)),
      /no longer matches/
    );
  } finally {
    M.CASES[0][1].seed = saved;
  }
  var savedConfig = M.CASES[0][1].config;
  M.CASES[0][1].config = { radioDelay: 99 };
  try {
    assert.match(
      refusal(() => G.frozenSet('g1', M)),
      /no longer matches/,
      'an option outside name/scenario/seed/size changes the battle and the frozen set'
    );
  } finally {
    if (savedConfig === undefined) delete M.CASES[0][1].config;
    else M.CASES[0][1].config = savedConfig;
  }
});
test('a result file is a gate run only if it is the frozen set, for a head, from this sets file, and the same as its baseline', function () {
  var good = {
    frozen: G.validateFrozen({ frozen: 'g1', head: 'abcdef1' }, M),
    seedOffset: 2,
    seconds: 600,
    arms: {}
  };
  var check = (doc, want) => refusal(() => G.checkFrozenResult(doc, M, 'the file', want));
  assert.equal(check(good), null);
  var cases = {};
  G.battlesOf(M, 2).forEach(b => (cases[b.name] = {}));
  var fullArm = {
    opts: { axisLedger: true },
    respawn: { off: { cases: clone(cases) }, on: { cases: clone(cases) } }
  };
  assert.equal(check(Object.assign({}, good, { arms: { cand: fullArm } })), null);
  var partial = clone(fullArm);
  delete partial.respawn.off.cases[Object.keys(cases)[0]];
  assert.match(
    check(Object.assign({}, good, { arms: { cand: partial } })),
    /whole frozen set/,
    'a result missing one frozen battle is not the whole set'
  );
  var extra = clone(fullArm);
  extra.respawn.on.cases['spent-case'] = {};
  assert.match(
    check(Object.assign({}, good, { arms: { cand: extra } })),
    /whole frozen set/,
    'an extra battle is not the frozen set either'
  );
  var noOn = clone(fullArm);
  delete noOn.respawn.on;
  assert.match(check(Object.assign({}, good, { arms: { cand: noOn } })), /no respawn on battles/);
  assert.match(check({}), /not a run on a frozen set/);
  assert.match(check({ frozen: Object.assign({}, good.frozen, { head: null }) }), /records no head/);
  assert.match(check({ frozen: Object.assign({}, good.frozen, { head: 'x' }) }), /invalid head/);
  assert.match(
    check(Object.assign({}, good, { seedOffset: 1 })),
    /seed offset/,
    'the result says the frozen offset, not the one the set defines'
  );
  assert.match(check(Object.assign({}, good, { seconds: 20 })), /600/);
  assert.match(
    check(Object.assign({}, good, { frozen: Object.assign({}, good.frozen, { offset: 1 }) })),
    /seed offset/
  );
  assert.match(
    check(Object.assign({}, good, { arms: { cand: { opts: { seed: 1 } } } })),
    /seed/,
    'the result records an arm that replaced the frozen battle'
  );
  assert.match(check({ frozen: Object.assign({}, good.frozen, { hash: 'ffffffffffff' }) }), /which is now/);
  assert.match(
    check({ frozen: Object.assign({}, good.frozen, { file: 'aaaaaaaaaaaa' }) }),
    /another sets file/
  );
  assert.match(check(good, { name: 'g1-reserve', hash: 'x' }), /not g1-reserve/);
  assert.match(check(good, { name: 'g1', hash: '000000000000' }), /not g1/);
  assert.equal(check(good, { name: good.frozen.name, hash: good.frozen.hash }), null);
});

/* ================== end to end: a frozen run of a test set, then the judgement ================== */
function runCli(args, env) {
  var r = cp.spawnSync(process.execPath, [path.join(DIR, 'principles-census.js')].concat(args), {
    encoding: 'utf8',
    timeout: 280000,
    env: Object.assign({}, process.env, env || {})
  });
  return { code: r.status, text: (r.stdout || '') + (r.stderr || '') };
}
test('end to end on a one-battle test set: a baseline judged as its own candidate does not pass; tampered results are refused', function () {
  if (process.env.G1_CHECK_NO_BATTLE) return;
  var sets = path.join(tmp, 'test-sets.json');
  var def = { seedOffset: 98, cases: ['village-7-3v3'] };
  def.battles = G.battlesOf(M, def.seedOffset, def.cases);
  def.hash = G.setHash(def.battles);
  var def2 = { seedOffset: 97, cases: ['village-7-3v3'] }; // a second frozen set, to be the wrong one
  def2.battles = G.battlesOf(M, def2.seedOffset, def2.cases);
  def2.hash = G.setHash(def2.battles);
  var setsText = JSON.stringify({ sets: { tfrozen: def, tfrozen2: def2 } });
  fs.writeFileSync(sets, setsText);
  var env = { CENSUS_SETS: sets };
  var out = path.join(tmp, 'frozen.json');
  assert.match(
    runCli(['--frozen', 'tfrozen', '--arm', 'baseline:', '--jobs', '4', '--json', out], env).text,
    /pass --head/
  );
  var made = runCli(
    ['--frozen', 'tfrozen', '--head', 'abcdef1', '--arm', 'baseline:', '--jobs', '4', '--json', out],
    env
  );
  assert.equal(made.code, 0, made.text);
  var doc = JSON.parse(fs.readFileSync(out));
  assert.equal(doc.frozen.name, 'tfrozen');
  assert.equal(doc.frozen.head, 'abcdef1');
  assert.equal(doc.frozen.hash, def.hash);
  assert.equal(doc.g1Gate, G.gateHash(path.join(DIR, 'g1-gate.json')));
  assert.equal(doc.seedOffset, 98);
  assert.deepEqual(Object.keys(doc.arms.baseline.respawn).sort(), ['off', 'on']);
  assert.ok(doc.arms.baseline.reset, 'the reset check ran');
  var wrongSeed = runCli(
    ['--frozen', 'tfrozen', '--head', 'abcdef1', '--arm', 'baseline:seed=1', '--jobs', '4', '--json', out],
    env
  );
  assert.equal(wrongSeed.code, 2, wrongSeed.text);
  assert.match(wrongSeed.text, /seed/, 'an --arm may not replace the frozen seed');
  // the same file as baseline and as its own candidate
  var judged = runCli(['--g1', out, '--arm-b', 'baseline', '--base', 'baseline'], env);
  assert.equal(judged.code, 2, 'one file, one arm: nothing to judge against itself\n' + judged.text);
  var two = JSON.parse(fs.readFileSync(out));
  two.arms.cand = clone(two.arms.baseline);
  fs.writeFileSync(out, JSON.stringify(two));
  var verdict = runCli(['--g1', out, '--arm-b', 'cand'], env);
  assert.equal(verdict.code, 1, verdict.text);
  assert.match(verdict.text, /G1 GATE: NOT PASSED/);
  assert.match(verdict.text, /\| FAIL \||\| PENDING \|/);
  // a frozen run is the whole set at its length with the reset check
  assert.match(
    runCli(['--frozen', 'tfrozen', '--head', 'abcdef1', '--arm', 'baseline:', '--seconds', '20'], env).text,
    /judged at 600 s/
  );
  assert.match(
    runCli(['--frozen', 'tfrozen', '--head', 'abcdef1', '--arm', 'baseline:', '--no-reset-check'], env).text,
    /judges reset leaks/
  );
  // two files: the baseline and the candidate are each held to being a frozen run of the same set
  var base = JSON.parse(fs.readFileSync(out)),
    candDoc = JSON.parse(fs.readFileSync(out));
  delete base.arms.cand;
  delete candDoc.arms.baseline;
  var two2 = (name, editB, editC, re) => {
    var b = clone(base),
      c = clone(candDoc);
    editB && editB(b);
    editC && editC(c);
    var fb = path.join(tmp, name + '-b.json'),
      fc = path.join(tmp, name + '-c.json');
    fs.writeFileSync(fb, JSON.stringify(b));
    fs.writeFileSync(fc, JSON.stringify(c));
    var r = runCli(['--g1', fb, fc, '--arm-b', 'cand'], env);
    assert.equal(r.code, re ? 2 : 1, name + '\n' + r.text);
    if (re) assert.match(r.text, re, name);
  };
  two2('ok', null, null, null);
  two2('b-unfrozen', b => delete b.frozen, null, /baseline file is not a run on a frozen set/);
  two2('c-unfrozen', null, c => delete c.frozen, /candidate file is not a run on a frozen set/);
  two2(
    'b-gate',
    b => (b.g1Gate = 'deadbeef0000'),
    null,
    /G1 GATE CHANGED AFTER THE RUN: the results \(baseline/
  );
  two2(
    'c-gate',
    null,
    c => (c.g1Gate = 'deadbeef0000'),
    /G1 GATE CHANGED AFTER THE RUN: the results \(candidate/
  );
  two2(
    'c-other-set',
    null,
    c => ((c.frozen.name = 'tfrozen2'), (c.frozen.hash = def2.hash)),
    /is on set tfrozen2 .*, not tfrozen/
  );
  fs.writeFileSync(sets, setsText + ' ');
  two2('b-other-file', null, null, /another sets file/);
  fs.writeFileSync(sets, setsText);
  two2('c-no-on', null, c => delete c.arms.cand.respawn.on, /no respawn on battles/);
  two2('b-no-off', b => delete b.arms.baseline.respawn.off, null, /no respawn off battles/);
  two2(
    'b-blind',
    b => (b.arms.baseline.respawn.on.aggregate.momentum.blind = 2),
    null,
    /the baseline \(respawn on\).*blind/
  );
  two2(
    'c-blind',
    null,
    c => (c.arms.cand.respawn.off.aggregate.momentum.blind = 2),
    /arm cand \(respawn off\).*blind/
  );
  // a candidate that meets every bar is passed (exit 0); one with a rule that has no denominator is not (exit 1)
  var good = (name, patch) => {
    var b = clone(base),
      c = clone(candDoc);
    ['off', 'on'].forEach(r => {
      b.arms.baseline.respawn[r].aggregate = BASE();
      c.arms.cand.respawn[r].aggregate = CAND(patch);
    });
    c.arms.cand.scan = { reads: {}, violations: [] };
    c.arms.cand.reset = { leaks: [], other: [] };
    var fb = path.join(tmp, name + '-b.json'),
      fc = path.join(tmp, name + '-c.json');
    fs.writeFileSync(fb, JSON.stringify(b));
    fs.writeFileSync(fc, JSON.stringify(c));
    return runCli(['--g1', fb, fc, '--arm-b', 'cand'], env);
  };
  var passed = good('good');
  assert.equal(passed.code, 0, passed.text);
  assert.match(passed.text, /G1 GATE: PASSED \(0 FAIL, 0 PENDING/);
  var pend = good('pending', a => (a.know.decisions = 0));
  assert.equal(pend.code, 1, 'a PENDING rule fails under strict mode\n' + pend.text);
  assert.match(pend.text, /NOT PASSED \(0 FAIL, 2 PENDING/);
  var failing = good('failing', a => (a.conc.unnamedSecondary = 3));
  assert.equal(failing.code, 1);
  // tampered
  var tamper = (name, edit, re, code) => {
    var d = JSON.parse(fs.readFileSync(out));
    edit(d);
    var f = path.join(tmp, name + '.json');
    fs.writeFileSync(f, JSON.stringify(d));
    var r = runCli(['--g1', f, '--arm-b', 'cand'], env);
    assert.equal(r.code, code || 2, name + '\n' + r.text);
    assert.match(r.text, re, name);
  };
  tamper('nohead', d => (d.frozen.head = null), /records no head/);
  tamper('badhead', d => (d.frozen.head = 'x'), /invalid head/);
  tamper('offset', d => (d.seedOffset = 1), /seed offset/);
  tamper('seconds', d => (d.seconds = 20), /600/);
  tamper('frozen-offset', d => (d.frozen.offset = 1), /seed offset/);
  tamper('case', d => delete d.arms.cand.respawn.on.cases['village-7-3v3'], /whole frozen set/);
  tamper('extra-case', d => (d.arms.cand.respawn.on.cases['spent-case'] = {}), /whole frozen set/);
  tamper('unfrozen', d => delete d.frozen, /not a run on a frozen set/);
  tamper('gate', d => (d.g1Gate = 'deadbeef0000'), /G1 GATE CHANGED AFTER THE RUN/);
  tamper('nogate', d => delete d.g1Gate, /none recorded/);
  tamper('hash', d => (d.frozen.hash = 'ffffffffffff'), /which is now/);
  tamper('blind', d => (d.arms.baseline.respawn.off.aggregate.momentum.blind = 3), /blind/);
  tamper('empty', d => (d.arms.cand.respawn.on.aggregate.momentum.windows = 0), /no axis window/);
  var real = runCli(['--g1', out, '--arm-b', 'cand']);
  assert.equal(real.code, 2, 'a result made on a test set is refused by the real sets file\n' + real.text);
  assert.match(real.text, /no frozen set called "tfrozen"|another sets file/);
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
          .slice(0, 6)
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
  'G1 gate: ' +
    tests.length +
    ' checks: every rule at its bar, past it and without a denominator; the no-op candidate fails; the power, unnamed-assault and culminated-addition measures; frozen sets match the census and refuse edits, partial runs, missing heads, other sets and tampered results'
);
