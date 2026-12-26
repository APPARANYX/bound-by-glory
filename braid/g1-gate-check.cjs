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
var SUPPORT_REASONS = P.SUPPORT_REASONS;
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
  a.displace = { all: 4, productive: 4, unproductive: 0, untraced: 0, stale: 0, noResult: 0 };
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
    a.displace = { all: 9, productive: 0, unproductive: 9, untraced: 9, stale: 0, noResult: 9 };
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
      reset: { leaks: [], other: [] }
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
  assert.equal(rs.length, 16, 'the whole gate: ' + rs.map(r => r.id).join(','));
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
test('g1.displacement: zero unproductive displacements; 0/0 passes; a missing or non-number metric is PENDING', function () {
  var at = patch =>
    status(
      rules(
        BASE(),
        CAND(a => patch(a.displace))
      ),
      'g1.displacement'
    );
  assert.equal(
    at(() => {}),
    'PASS',
    '4 displacements, all productive'
  );
  assert.equal(
    at(d => Object.assign(d, { all: 0, productive: 0 })),
    'PASS',
    '0/0 is a pass: a forbidden-event invariant'
  );
  assert.equal(
    at(d => Object.assign(d, { productive: 3, unproductive: 1, noResult: 1 })),
    'FAIL',
    '1/4'
  );
  ['untraced', 'stale', 'noResult'].forEach(r =>
    assert.equal(
      at(d => Object.assign(d, { productive: 3, unproductive: 1, [r]: 1 })),
      'FAIL',
      r
    )
  );
  assert.equal(
    at(d => Object.assign(d, { unproductive: 40 })),
    'FAIL'
  );
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => delete a.displace)
      ),
      'g1.displacement'
    ),
    'PENDING'
  );
  ['all', 'unproductive', 'untraced', 'stale', 'noResult'].forEach(k => {
    assert.equal(
      at(d => (d[k] = undefined)),
      'PENDING',
      k + ' missing'
    );
    assert.equal(
      at(d => (d[k] = NaN)),
      'PENDING',
      k + ' NaN'
    );
    assert.equal(
      at(d => (d[k] = '0')),
      'PENDING',
      k + ' a string'
    );
    assert.equal(
      at(d => (d[k] = -1)),
      'PENDING',
      k + ' negative'
    );
  });
});
test('g1.displacement: the detail reports unproductive/all, the reasons and the advisory counterfactual', function () {
  var rs = rules(
    BASE(),
    CAND(a => (a.displace = { all: 3, productive: 2, unproductive: 1, untraced: 0, stale: 1, noResult: 1 }))
  );
  var d = rs.filter(r => r.id === 'g1.displacement')[0].detail;
  assert.match(d, /^1\/3 unproductive \(untraced 0, stale 1, no result 1\)/);
  assert.match(d, /the prior stack displaced 9 times, this arm 3, so G1 removed 6/);
  var none = GATE.g1Rules(Object.assign(BASE(), { displace: undefined }), CAND(), ctxOf(CAND()));
  assert.match(
    none.filter(r => r.id === 'g1.displacement')[0].detail,
    /the prior stack displaced n\/a times/,
    'no prior-stack count is not a failure'
  );
  assert.equal(status(none, 'g1.displacement'), 'PASS');
  var more = rules(
    BASE(),
    CAND(a => (a.displace = { all: 12, productive: 12, unproductive: 0, untraced: 0, stale: 0, noResult: 0 }))
  );
  assert.match(more.filter(r => r.id === 'g1.displacement')[0].detail, /so G1 removed 0/, 'never negative');
});
test('the positive shift rate is not a G1 rule any more: it is deferred to G4 on record', function () {
  var j = JSON.parse(fs.readFileSync(path.join(DIR, 'g1-gate.json'), 'utf8'));
  assert.equal(rules(BASE(), CAND()).filter(r => r.id === 'g1.shift').length, 0);
  assert.match(j.deferred.productiveShiftRate, /G4/);
  assert.match(j.deferred.productiveShiftRate, /N < 4 PENDING/);
  assert.equal(PARAMS.minShifts, undefined);
  assert.equal(PARAMS.shiftProductive, undefined);
  assert.match(j.status, /8064168462/);
  assert.match(j.readings.displacement, /unproductive = 0/);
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
      owners: spec.owners ? spec.owners(t) : { A: 'neutral', B: 'neutral', C: 'neutral' },
      men: spec.men ? spec.men(t) : {},
      gens: [0, 1].map(side => {
        var g = {
          side: side,
          focus: spec.focus ? spec.focus(t, side) : 'B',
          main: 'B',
          consolidate: spec.consolidate ? spec.consolidate(t, side) : null,
          rev: 0,
          orders: side === 0 ? spec.orders(t) : []
        };
        if (spec.held) g.held = spec.held(t, side);
        return g;
      }),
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
var rep = (age, strength, contact) => [age, strength, 0, 100, 0, contact ? [100, 0, 1] : null, 'B', null];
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

/* ---- named support missions (Kit 8063139231) ---- */
var SUP = (squad, a, b, n) =>
  'support: ' +
  squad +
  ' to seize ' +
  a +
  ' beside the main effort at ' +
  b +
  ' (main effort ' +
  n +
  '% of the reported power)';
// us-s0 (4 men, strength 1) is the main effort at B; us-s1 (4 men) is ordered onto A from 15 s as a 'supporting' assault
function mission(o) {
  o = Object.assign(
    {
      T: 60,
      why: SUP('us-s1', 'A', 'B', 80),
      at: 12,
      s1: 0.25,
      s1From: 15,
      wins: [],
      s0role: 'main effort',
      focus: null,
      consolidate: null,
      owners: null,
      held: null,
      marks: []
    },
    o
  );
  var tr = trace({
    T: o.T,
    orders: t =>
      [['us-s0', o.s0role, 'B', 'assault']].concat(
        t >= o.s1From && !(o.s1To && t >= o.s1To) ? [['us-s1', 'supporting', 'A', 'assault']] : []
      ),
    reps: () => ({ 'us-s0': rep(2, 1), 'us-s1': rep(2, o.s1) }),
    focus: o.focus || undefined,
    consolidate: o.consolidate || undefined,
    owners: o.owners || undefined,
    held: o.held || undefined,
    events: (o.why ? [{ t: o.at, side: 0, action: 'plan', why: o.why, ages: {} }] : []).concat(
      o.marks.map(t => ({
        t: t,
        side: 0,
        action: 'axis',
        why: 'culminated at A: 3 men for 4 m in 60 s',
        ages: {}
      }))
    )
  });
  return { tr: tr, c: P.concentration(tr, o.wins) };
}
test('a legal named support mission is not an unnamed assault, and is counted in its own row', function () {
  var r = mission();
  assert.equal(r.c.unnamedSecondary, 0);
  assert.equal(r.c.supportMissions, 1);
  assert.equal(r.c.supportLegal, 1);
  assert.equal(r.c.supportSamples, 10, 'from 15 s to 60 s');
  SUPPORT_REASONS.forEach(x => assert.equal(r.c.supportIllegal[x], 0, x));
  var bare = mission({ why: null });
  assert.equal(bare.c.unnamedSecondary, 10, "the same assault with no trace is unnamed (today's supporting)");
  assert.equal(bare.c.supportMissions, 0);
});
test('a support mission starts when its order is in the event sample itself', function () {
  var r = mission({ at: 15, s1From: 15 });
  assert.equal(r.c.supportLegal, 1);
  assert.equal(r.c.supportSamples, 10, '15, 20, ... 60 s');
});

test('a changed main-effort focus ends the old mission; the new one is judged on its own', function () {
  var tr = trace({
    T: 60,
    orders: t =>
      [['us-s0', 'main effort', t < 40 ? 'B' : 'C', 'assault']].concat(
        t >= 15 ? [['us-s1', 'supporting', 'A', 'assault']] : []
      ),
    reps: t => ({ 'us-s0': rep(2, t < 40 ? 1 : 0.2), 'us-s1': rep(2, 0.25) }),
    focus: t => (t < 40 ? 'B' : 'C'),
    events: [
      { t: 12, side: 0, action: 'support', why: SUP('us-s1', 'A', 'B', 80), ages: {} },
      { t: 40, side: 0, action: 'support', why: SUP('us-s1', 'A', 'C', 17), ages: {} }
    ]
  });
  var c = P.concentration(tr, []);
  assert.equal(c.supportIllegal.share, 1, 'the new mission starts below 60%');
  assert.equal(c.supportSamples, 5, 'only 15-35 s belonged to the legal old mission');
  assert.equal(c.unnamedSecondary, 5, 'the samples from 40 s are not the old mission either');
});

test('a support mission is illegal, and its assault unnamed, for each reason', function () {
  var bad = (o, reason) => {
    var r = mission(o);
    assert.equal(r.c.supportIllegal[reason], 1, reason + ' ' + JSON.stringify(r.c.supportIllegal));
    assert.equal(r.c.supportLegal, 0, reason);
    // with no main effort attacking there is no off-focus to count; otherwise the mission's assault is unnamed
    if (reason !== 'notAttacking') assert.ok(r.c.unnamedSecondary > 0, reason + ': its samples are unnamed');
    return r;
  };
  bad({ why: 'support: us-s1 to seize A' }, 'incomplete');
  bad(
    { why: SUP('us-s1', 'A', 'B', 80).replace(' (main effort 80% of the reported power)', '') },
    'incomplete'
  );
  bad({ why: SUP('us-s1', 'A', 'C', 80) }, 'focus');
  bad({ s0role: 'supporting' }, 'notAttacking');
  bad({ at: 42, s1From: 45, wins: [{ side: 0, obj: 'B', t0: 0, status: 'stalled' }] }, 'stuck');
  bad({ at: 42, s1From: 45, wins: [{ side: 0, obj: 'B', t0: 0, status: 'bleeding' }] }, 'stuck');
  bad({ s1: 1.5 }, 'share');
  bad({ focus: t => (t >= 15 ? null : 'B') }, 'consolidating');
  bad({ marks: [0] }, 'culminated');
  // a slow window or a gaining one does not make the main effort stuck
  assert.equal(
    mission({ at: 42, s1From: 45, wins: [{ side: 0, obj: 'B', t0: 0, status: 'gaining' }] }).c.supportLegal,
    1
  );
  assert.equal(
    mission({ at: 42, s1From: 45, wins: [{ side: 0, obj: 'B', t0: 0, status: 'slow' }] }).c.supportLegal,
    1
  );
  // a window that has not ended yet is not read
  assert.equal(
    mission({ at: 12, wins: [{ side: 0, obj: 'B', t0: 0, status: 'stalled' }] }).c.supportLegal,
    1
  );
});
test('the share is measured, not read from the trace: a trace saying 99% does not make 33% legal', function () {
  assert.equal(mission({ why: SUP('us-s1', 'A', 'B', 99), s1: 1.5 }).c.supportIllegal.share, 1);
  assert.equal(
    mission({ why: SUP('us-s1', 'A', 'B', 10), s1: 0.25 }).c.supportLegal,
    1,
    'and one saying 10% does not make 80% illegal'
  );
  assert.equal(mission({ s1: 0.66 }).c.supportLegal, 1, '1 / 1.66 = 0.60');
  assert.equal(mission({ s1: 0.67 }).c.supportLegal, 0, '1 / 1.67 is under 0.6');
});
test('the force holding what it has taken allows a mission when the main effort is not attacking', function () {
  var owners = t => ({ A: 'neutral', B: 'neutral', C: t >= 5 ? 'us' : 'neutral' });
  var r = mission({ s0role: 'supporting', owners: owners });
  assert.equal(r.c.supportLegal, 1, 'C was neutral at the start and is ours');
  assert.equal(r.c.supportIllegal.notAttacking, 0);
  var initial = mission({ s0role: 'supporting', owners: () => ({ A: 'neutral', B: 'neutral', C: 'us' }) });
  assert.equal(initial.c.supportIllegal.notAttacking, 1, 'an objective we held from the start was not taken');
  var consolidating = mission({ s0role: 'supporting', owners: owners, focus: t => (t >= 15 ? null : 'B') });
  assert.equal(
    consolidating.c.supportIllegal.consolidating,
    1,
    'never at a consolidation, even holding what we took'
  );
  var culm = mission({ s0role: 'supporting', owners: owners, marks: [0] });
  assert.equal(culm.c.supportIllegal.culminated, 1);
});
test('holding is judged on the HQ objective beliefs, not the true owners', function () {
  // B changes hands after the HQ last heard: the world says the enemy holds it at 15 s, but the HQ still
  // believes it is ours. The runtime opens the mission on that belief, so the judge must accept it.
  var heardLate = mission({
    s0role: 'supporting',
    owners: t => ({ A: 'neutral', B: t >= 15 ? 'ge' : t >= 5 ? 'us' : 'neutral', C: 'neutral' }),
    held: (t, side) => (side === 0 && t >= 5 && t < 20 ? ['B'] : [])
  });
  assert.equal(heardLate.c.supportLegal, 1, 'a loss not yet reported does not undo what the HQ holds');
  assert.equal(heardLate.c.supportIllegal.notAttacking, 0);
  // The opposite divergence: the truth says C was taken, but the HQ's objective beliefs do not. The
  // runtime would not take its holding branch, so the judge must not take it either.
  var trueOnly = mission({
    s0role: 'supporting',
    owners: t => ({ A: 'neutral', B: 'neutral', C: t >= 5 ? 'us' : 'neutral' }),
    held: () => []
  });
  assert.equal(trueOnly.c.supportIllegal.notAttacking, 1, 'true ownership without the belief is not holding');
  assert.equal(trueOnly.c.supportLegal, 0);
  // A belief held from the first sample is not something taken during the battle.
  var fromStart = mission({
    s0role: 'supporting',
    owners: () => ({ A: 'neutral', B: 'neutral', C: 'us' }),
    held: (t, side) => (side === 0 ? ['C'] : [])
  });
  assert.equal(fromStart.c.supportIllegal.notAttacking, 1, 'held from the start is not taken');
});
test('a consolidation with a focus still ends a support mission', function () {
  var r = mission({ focus: () => 'B', consolidate: t => (t >= 40 ? 'B' : null) });
  assert.equal(r.c.supportIllegal.consolidating, 1);
  assert.equal(r.c.supportLegal, 0);
  assert.equal(r.c.supportSamples, 5, '15-35 s were legal');
  assert.ok(r.c.unnamedSecondary > 0);
});

test('a mission ends when the squad leaves its objective; a consolidation or culminated axis later ends its legality', function () {
  var ended = mission({ s1To: 35 });
  assert.equal(ended.c.supportSamples, 4, '15, 20, 25, 30 s');
  assert.equal(ended.c.unnamedSecondary, 0, 'it is no assault after it leaves');
  var late = mission({ focus: t => (t >= 40 ? null : 'B') });
  assert.equal(late.c.supportIllegal.consolidating, 1);
  assert.equal(late.c.supportLegal, 0);
  assert.equal(late.c.supportSamples, 5, '15 to 35 s were legal');
  assert.equal(late.c.unnamedSecondary, 5, 'the samples from 40 to 60 s are no longer legal, so unnamed');
  var cul = mission({ marks: [40] });
  assert.equal(cul.c.supportIllegal.culminated, 1, 'the ledger marked A culminated at 40 s');
  assert.ok(cul.c.supportSamples < 10);
  assert.ok(cul.c.unnamedSecondary > 0, 'its later samples are unnamed');
});
test('a mission whose order never appears is not seen, and not counted', function () {
  var r = mission({ s1From: 9999 });
  assert.equal(r.c.supportUnseen, 1);
  assert.equal(r.c.supportMissions, 0);
  var other = mission({ why: SUP('us-s2', 'A', 'B', 80) });
  assert.equal(other.c.supportUnseen, 1, 'a squad that is not ordered there');
});
test('captures carried: a capture of the objective a legal mission was on just before is carried; others are not', function () {
  var run = (o, at) =>
    mission(
      Object.assign({ owners: t => ({ A: t >= at ? 'us' : 'neutral', B: 'neutral', C: 'neutral' }) }, o)
    ).c;
  var c = run({}, 30);
  assert.deepEqual([c.capturesSeen, c.capturesBySupport], [1, 1]);
  c = run({ why: null }, 30);
  assert.deepEqual(
    [c.capturesSeen, c.capturesBySupport],
    [1, 0],
    'no mission: a capture that nobody carried'
  );
  c = run({ marks: [0] }, 30);
  assert.deepEqual([c.capturesSeen, c.capturesBySupport], [1, 0], 'an illegal mission carries nothing');
  c = run({ s1To: 20 }, 40);
  assert.deepEqual([c.capturesSeen, c.capturesBySupport], [1, 0], 'the mission had ended before the capture');
  c = run({}, 10);
  assert.equal(c.capturesBySupport, 0, 'taken before the mission began');
  var enemy = mission({ owners: t => ({ A: t >= 30 ? 'ge' : 'neutral', B: 'neutral', C: 'neutral' }) }).c;
  assert.deepEqual([enemy.capturesSeen, enemy.capturesBySupport], [1, 0], 'the enemy took it');
});
test('a mission whose order appears one sample after the first is still seen; a capture is carried by a mission up to two samples before it', function () {
  assert.equal(mission({ s1From: 20 }).c.supportLegal, 1, 'ordered at 20 s for an event at 12 s');
  var at = (o, when) =>
    mission(
      Object.assign({ owners: t => ({ A: t >= when ? 'us' : 'neutral', B: 'neutral', C: 'neutral' }) }, o)
    ).c;
  // mission on A from 25 s; A taken at 30 s: the mission was on it in the sample just before, not the one before that
  assert.equal(at({ s1From: 25, at: 22 }, 30).capturesBySupport, 1, 'one sample back');
  // mission on A from 15 s to 35 s (last active sample 30 s); A taken at 40 s: two samples back, not one
  assert.equal(at({ s1To: 35 }, 40).capturesBySupport, 1, 'two samples back');
  assert.equal(at({ s1To: 30 }, 40).capturesBySupport, 0, 'three samples back is not carried');
  // an objective that goes from ours to nobody's is no capture
  var lost = mission({ owners: t => ({ A: t < 30 ? 'us' : 'neutral', B: 'neutral', C: 'neutral' }) }).c;
  assert.equal(lost.capturesSeen, 0);
});
test('g1.support: zero illegal missions passes, and zero missions passes; any illegal mission fails; the counts are in the row', function () {
  var sup = (patch, noAttack) =>
    rules(
      BASE(),
      CAND(a => (patch && patch(a.conc), noAttack && ((a.conc.attackSamples = 0), (a.conc.mainSamples = 0))))
    );
  assert.equal(status(sup(), 'g1.support'), 'PASS', 'no mission at all');
  assert.equal(
    status(
      sup(
        c => (
          (c.supportMissions = 4),
          (c.supportLegal = 4),
          (c.supportSamples = 30),
          (c.capturesSeen = 6),
          (c.capturesBySupport = 3)
        )
      ),
      'g1.support'
    ),
    'PASS'
  );
  var rs = sup(
    c => (
      (c.supportMissions = 5),
      (c.supportLegal = 4),
      (c.supportIllegal = Object.assign({}, c.supportIllegal, { culminated: 1 }))
    )
  );
  assert.equal(status(rs, 'g1.support'), 'FAIL');
  assert.match(
    rs.filter(r => r.id === 'g1.support')[0].detail,
    /5 missions traced \(4 legal, 1 illegal: culminated 1/
  );
  assert.match(
    sup(c => ((c.capturesSeen = 6), (c.capturesBySupport = 3))).filter(r => r.id === 'g1.support')[0].detail,
    /captures carried 3 of 6/
  );
  assert.equal(status(sup(null, true), 'g1.support'), 'PENDING', 'no attacking sample: no denominator');
  SUPPORT_REASONS.forEach(r =>
    assert.equal(
      status(
        sup(c => (c.supportIllegal = Object.assign({}, c.supportIllegal, { [r]: 1 }))),
        'g1.support'
      ),
      'FAIL',
      r
    )
  );
});
test('g1.support: missing or non-number support metrics are PENDING, not a pass (#1140 fail-closed rule)', function () {
  var at = patch =>
    status(
      rules(
        BASE(),
        CAND(a => patch(a.conc))
      ),
      'g1.support'
    );
  assert.equal(
    at(c => delete c.supportIllegal),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportIllegal = null)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportIllegal.culminated = null)),
    'PENDING'
  );
  assert.equal(
    at(c => delete c.supportIllegal.focus),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportMissions = undefined)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportSamples = NaN)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.capturesSeen = '3')),
    'PENDING'
  );
  assert.equal(
    at(c => (c.capturesBySupport = -1)),
    'PENDING'
  );
  assert.equal(
    at(() => {}),
    'PASS',
    'and the complete measure still passes'
  );
});
test('g1.support: missing or non-number support metrics are PENDING, not a pass (#1140 fail-closed rule)', function () {
  var at = patch =>
    status(
      rules(
        BASE(),
        CAND(a => patch(a.conc))
      ),
      'g1.support'
    );
  assert.equal(
    at(c => delete c.supportIllegal),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportIllegal = null)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportIllegal.culminated = null)),
    'PENDING'
  );
  assert.equal(
    at(c => delete c.supportIllegal.focus),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportMissions = undefined)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.supportSamples = NaN)),
    'PENDING'
  );
  assert.equal(
    at(c => (c.capturesSeen = '3')),
    'PENDING'
  );
  assert.equal(
    at(c => (c.capturesBySupport = -1)),
    'PENDING'
  );
  assert.equal(
    at(() => {}),
    'PASS',
    'and the complete measure still passes'
  );
});
test('g1.unnamed still fails on any off-focus assault that is not a legal mission', function () {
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
  assert.equal(
    status(
      rules(
        BASE(),
        CAND(a => ((a.conc.supportSamples = 99), (a.conc.supportLegal = 9)))
      ),
      'g1.unnamed'
    ),
    'PASS',
    'legal missions are not unnamed'
  );
});
test('the deferral to G4 is on record in the gate file', function () {
  var j = JSON.parse(fs.readFileSync(path.join(DIR, 'g1-gate.json'), 'utf8'));
  assert.match(j.deferred.fullZeroSecondary, /G4/);
  assert.match(j.readings.support, /traced 'support: <squad> to seize <A> beside the main effort at <B>/);
  assert.match(j.status, /8063139231/);
});

/* ---- displacements (Sol 8064168462, option 3) ---- */
// us-s0 (4 men, strength 1) is the main effort: on A until `at`, on B (200 m east of its men's start) from `at`; its men are 100 m
// from B when it changes and get `gain` m nearer, linearly, over 150 s
var core = d => {
  var c = Object.assign({}, d);
  delete c.weightEvents;
  return c;
};
function disp(o) {
  o = Object.assign(
    {
      T: 400,
      at: 100,
      gain: 20,
      age: 2,
      traced: 3,
      owners: null,
      focus: null,
      why: 'weight from A to B: the axis culminated',
      second: null
    },
    o
  );
  var tr = trace({
    T: o.T,
    orders: t =>
      [['us-s0', 'main effort', t < o.at ? 'A' : 'B', 'assault']].concat(o.second ? o.second(t) : []),
    reps: () => {
      if (o.age == null) return {};
      var r = { 'us-s0': rep(o.age, 1) };
      if (o.second) r['us-s1'] = rep(o.secondAge == null ? o.age : o.secondAge, 1, o.secondContact);
      return r;
    },
    men: t => {
      var m = {};
      for (var k = 0; k < 4; k++)
        m['us-s0-' + k] = [t < o.at ? 20 : 100 + Math.min(o.gain, ((t - o.at) / 150) * o.gain), 0, 2, 0];
      return m;
    },
    owners: o.owners || undefined,
    focus: o.focus || undefined,
    events: o.traced == null ? [] : [{ t: o.at - o.traced, side: 0, action: 'axis', why: o.why, ages: {} }]
  });
  return P.displacements(tr);
}
test('the weight-from traces are counted next to the displacements, so a 0/0 shows how many shifts there were to look at', function () {
  assert.equal(disp().weightEvents, 1);
  assert.equal(disp({ traced: null }).weightEvents, 0);
  assert.equal(
    disp({ why: 'weight from B to defence: axis culminated at B' }).weightEvents,
    1,
    'a shift to a defence is traced, and not a displacement'
  );
  assert.equal(disp({ why: 'culminated at A: 3 men for 4 m in 60 s' }).weightEvents, 0);
  var rs = rules(
    BASE(),
    CAND(
      a =>
        (a.displace = {
          all: 0,
          productive: 0,
          unproductive: 0,
          untraced: 0,
          stale: 0,
          noResult: 0,
          weightEvents: 26
        })
    )
  );
  assert.match(rs.filter(r => r.id === 'g1.displacement')[0].detail, /\) of 26 weight-from traces/);
});
test('a displacement that is traced, fresh and pays is productive', function () {
  assert.deepEqual(core(disp()), {
    all: 1,
    productive: 1,
    unproductive: 0,
    untraced: 0,
    stale: 0,
    noResult: 0
  });
});
test('a displacement must gain 15 m within 150 s, or take the objective', function () {
  assert.equal(disp({ gain: 15 }).productive, 1, '15 m at the 150 s');
  assert.deepEqual([disp({ gain: 14 }).unproductive, disp({ gain: 14 }).noResult], [1, 1], '14 m');
  assert.equal(disp({ gain: 0 }).noResult, 1);
  var took = at =>
    disp({ gain: 0, owners: t => ({ A: 'neutral', B: t >= at ? 'us' : 'neutral', C: 'neutral' }) });
  assert.equal(took(200).productive, 1, 'B taken 100 s later');
  assert.equal(took(250).productive, 1, 'B taken at the 150 s');
  assert.equal(took(260).noResult, 1, 'taken after the 150 s');
  assert.equal(
    took(100).noResult,
    1,
    'B was already ours when the order came: not a capture of this displacement'
  );
  assert.equal(
    disp({ gain: 0, owners: t => ({ A: 'neutral', B: t >= 200 ? 'ge' : 'neutral', C: 'neutral' }) }).noResult,
    1,
    'the enemy took it'
  );
});
test('a late displacement with no result before the battle ends is unproductive; one that has paid already is not', function () {
  assert.equal(disp({ T: 140, gain: 0 }).noResult, 1, '40 s left and nothing');
  assert.equal(disp({ T: 140, gain: 0.0001 }).noResult, 1);
  var quick = disp({ T: 140 });
  assert.equal(quick.productive, 0, 'linear 20 m over 150 s is only 5 m in 40 s: no result yet');
  var jump = trace({
    T: 140,
    orders: t => [['us-s0', 'main effort', t < 100 ? 'A' : 'B', 'assault']],
    reps: () => ({ 'us-s0': rep(2, 1) }),
    men: t => ({ 'us-s0-0': [t < 100 ? 20 : t < 110 ? 100 : 130, 0, 2, 0] }),
    events: [{ t: 97, side: 0, action: 'axis', why: 'weight from A to B: x', ages: {} }]
  });
  assert.deepEqual(
    core(P.displacements(jump)),
    { all: 1, productive: 1, unproductive: 0, untraced: 0, stale: 0, noResult: 0 },
    '30 m by 110 s, before the end'
  );
});
test('a displacement must be traced by the ledger within 10 s before to 5 s after the change', function () {
  assert.equal(disp({ traced: 3 }).untraced, 0);
  assert.equal(disp({ traced: -5 }).untraced, 0, '5 s after');
  assert.equal(disp({ traced: -6 }).untraced, 1, '6 s after is too late');
  assert.equal(
    disp({ traced: 12 }).untraced,
    0,
    'the change is between two samples: 10 s before the earlier one counts'
  );
  assert.equal(disp({ traced: 16 }).untraced, 1);
  assert.equal(disp({ traced: null }).untraced, 1, 'no trace at all');
  assert.equal(disp({ why: 'weight from B to A: x' }).untraced, 1, 'another displacement');
  assert.equal(disp({ why: 'weight from A to C: x' }).untraced, 1);
  assert.equal(disp({ why: 'weight from A to B2: x' }).untraced, 1, 'another objective');
  assert.equal(
    disp({ why: 'culminated at A: 3 men for 4 m in 60 s' }).untraced,
    1,
    'a culmination is not the displacement'
  );
  var wrongSide = disp({ traced: 3 });
  assert.equal(wrongSide.untraced, 0);
});
test('a displacement must rest on a fresh report: at most 30 s old', function () {
  assert.equal(disp({ age: 30 }).stale, 0);
  assert.equal(disp({ age: 31 }).stale, 1);
  assert.equal(disp({ age: null }).stale, 1, 'no report at all');
});

test('a displacement needs every mover fresh and out of contact, not just the freshest', function () {
  var orders = t => [['us-s1', 'main effort', t < 100 ? 'A' : 'B', 'assault']];
  assert.equal(disp({ second: orders, secondAge: 40 }).stale, 1, 'one mover is 40 s old');
  assert.equal(disp({ second: orders, secondContact: true }).stale, 1, 'one mover is in contact');
});
test('a displacement can be unproductive in more than one way, and is counted once', function () {
  assert.deepEqual(core(disp({ age: 40, traced: null, gain: 0 })), {
    all: 1,
    productive: 0,
    unproductive: 1,
    untraced: 1,
    stale: 1,
    noResult: 1
  });
});
test('what is not a displacement: a consolidation, a move on after the axis was taken, a support mission, the other side, no change', function () {
  assert.equal(
    disp({ focus: t => (t >= 95 && t < 100 ? null : 'B') }).all,
    0,
    'a consolidation between A and B breaks the chain'
  );
  assert.equal(disp({ focus: t => (t >= 100 ? null : 'A') }).all, 0, 'then no attack at all');
  assert.equal(
    disp({ owners: t => ({ A: t >= 50 ? 'us' : 'neutral', B: 'neutral', C: 'neutral' }) }).all,
    0,
    'A was taken: a move on, not a displacement'
  );
  assert.equal(
    disp({ owners: t => ({ A: t >= 100 ? 'us' : 'neutral', B: 'neutral', C: 'neutral' }) }).all,
    0,
    'taken at the change'
  );
  assert.equal(
    disp({ owners: t => ({ A: 'ge', B: 'neutral', C: 'neutral' }) }).all,
    1,
    'A held by the enemy: left, not taken'
  );
  assert.equal(
    disp({ second: t => (t >= 30 && t < 150 ? [['us-s1', 'supporting', 'C', 'assault']] : []), at: 9999 })
      .all,
    0,
    'a support squad starting and ending on C'
  );
  var none = P.displacements(
    trace({ T: 100, orders: () => [['us-s0', 'main effort', 'A', 'assault']], reps: () => ({}) })
  );
  assert.equal(none.all, 0);
});
test('the other side is watched the same way, and a trace of the other side does not trace this one', function () {
  var tr = (o, swap) => {
    o = Object.assign({ T: 400, at: 100 }, o);
    var t0 = trace({
      T: o.T,
      orders: t => [['us-s0', 'main effort', t < o.at ? 'A' : 'B', 'assault']],
      reps: () => ({ 'us-s0': rep(2, 1) }),
      men: t => {
        var m = {};
        for (var k = 0; k < 4; k++)
          m['us-s0-' + k] = [t < o.at ? 20 : 100 + Math.min(20, ((t - o.at) / 150) * 20), 0, 2, 0];
        return m;
      },
      owners: () => ({ A: 'neutral', B: 'neutral', C: 'neutral' }),
      events: [
        {
          t: o.at - 3,
          side: o.eventSide == null ? 0 : o.eventSide,
          action: 'axis',
          why: 'weight from A to B: x',
          ages: {}
        }
      ]
    });
    if (swap)
      t0.samples.forEach(function (smp) {
        smp.gens.forEach(g => (g.side = 1 - g.side));
        smp.px.f.forEach(f => (f.side = 1 - f.side));
      });
    if (swap) t0.events.forEach(e => (e.side = 1 - e.side));
    return P.displacements(t0);
  };
  var mine = tr({}, false),
    theirs = tr({}, true);
  assert.deepEqual(core(mine), {
    all: 1,
    productive: 1,
    unproductive: 0,
    untraced: 0,
    stale: 0,
    noResult: 0
  });
  assert.deepEqual(core(theirs), core(mine), 'the same displacement by the other side is judged the same');
  assert.equal(
    tr({ eventSide: 1 }, false).untraced,
    1,
    'a ledger trace of the other side does not trace this displacement'
  );
  assert.equal(
    tr({ eventSide: 1 }, true).untraced,
    1,
    "and the other way round (the displacement is the other side's, the trace is the first side's)"
  );
});
test('two displacements in a battle are each judged; both sides are watched', function () {
  var tr = trace({
    T: 500,
    orders: t => [['us-s0', 'main effort', t < 100 ? 'A' : t < 250 ? 'B' : 'C', 'assault']],
    reps: () => ({ 'us-s0': rep(2, 1) }),
    men: t => ({ 'us-s0-0': [t < 100 ? 20 : t < 250 ? 100 + Math.min(30, (t - 100) / 5) : 300, 0, 2, 0] }),
    events: [{ t: 97, side: 0, action: 'axis', why: 'weight from A to B: x', ages: {} }]
  });
  var d = P.displacements(tr);
  assert.equal(d.all, 2);
  assert.equal(d.productive, 1, 'the first paid; the second (B to C) was untraced');
  assert.equal(d.untraced, 1);
});

/* ================== the frozen sets ================== */
test('the gate and the measure agree on the share of the movable power the main effort must hold', function () {
  assert.equal(PARAMS.mainShare, P.MAIN_SHARE);
});
test('the real frozen sets match the census cases and are not the sets already used (offset 0, 1)', function () {
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  assert.deepEqual(Object.keys(file.sets), ['g1', 'g1-reserve', 'g2-block-b', 'g2-block-c', 'g2-validation']);
  var seen = {};
  Object.keys(file.sets).forEach(function (n) {
    var d = file.sets[n];
    if (d.blocks) return void assert.equal(G.frozenSet(n, M).hash, d.hash, n + ' is made of its blocks');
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
var ARMS6 = ['baseline', 'g1only', 'cand', 'flagoff', 'baseline@t2', 'g1only@t2', 'cand@t2', 'flagoff@t2'];
// The eight required arms' actual roles, including flagoff (every new flag off) and its trucks-2 pair.
var OPTIONS6 = [
  {},
  { axisLedger: true },
  { axisLedger: true, defendObserve: true, pullBackObserve: true },
  {},
  { trucks: 2 },
  { trucks: 2, axisLedger: true },
  { trucks: 2, axisLedger: true, defendObserve: true, pullBackObserve: true },
  { trucks: 2 }
];
test("a frozen run needs the whole set, both respawn settings and a head; the offset is the set's", function () {
  var FA = { frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' };
  var run = (A, armOpts, names) =>
    refusal(() => G.validateFrozen(A, M, armOpts, names === undefined ? ARMS6 : names));
  assert.equal(run({}), null);
  assert.match(run(FA), /incomplete or duplicate arm options/);
  assert.equal(run(FA, OPTIONS6), null);
  assert.match(run({ frozen: 'nope', head: 'abcdef1' }), /no frozen set called "nope"/);
  assert.match(run({ frozen: 'g2-validation', gated: 'abcdef1' }), /pass --head/);
  assert.match(run({ frozen: 'g2-validation', head: 'not-a-sha', gated: 'not-a-sha' }), /pass --head/);
  assert.match(
    run({ frozen: 'g2-validation', head: 'abc', gated: 'abc' }),
    /pass --head/,
    'under 7 hex digits is no head'
  );
  assert.match(run(Object.assign({}, FA, { only: 'meeting-3' })), /whole set is judged/);
  assert.match(run(Object.assign({}, FA, { respawn: 'on' })), /both settings/);
  assert.match(
    run(Object.assign({}, FA, { 'seed-offset': '3' })),
    /not the frozen set's null/,
    'the blocks fix their own seeds'
  );
  ['scenario', 'seed', 'squads', 'enemySquads', 'respawn', 'duration'].forEach(k => {
    var o = {};
    o[k] = 1;
    assert.match(run(FA, [o]), new RegExp(k), 'an --arm may not replace the frozen battle ' + k);
  });
  assert.match(run(FA, [{ axisLedger: true }]), /incomplete or duplicate arm options/);
  assert.match(run(FA, OPTIONS6.concat({}), ARMS6.concat('baseline')), /incomplete or duplicate arm options/);
  var ok = G.validateFrozen(
    Object.assign({}, FA, { respawn: 'off,on' }),
    M,
    OPTIONS6,
    ARMS6
  );
  assert.deepEqual([ok.name, ok.offsets, ok.head], ['g2-validation', [3, 14, 15], 'abcdef1']);
  assert.deepEqual(
    ok.blocks.map(x => x.name),
    ['g1-reserve', 'g2-block-b', 'g2-block-c']
  );
});
test('the spent set g1 is never run again; g2-validation is run only for the head Kit gated, with the whole arm set, and its blocks never alone', function () {
  var run = (A, names) => refusal(() => G.validateFrozen(A, M, [], names === undefined ? ARMS6 : names));
  assert.match(run({ frozen: 'g1', head: 'abcdef1', gated: 'abcdef1' }), /"g1" is spent/);
  assert.match(run({ frozen: 'g1', head: 'abcdef1' }), /is spent/, 'with or without a gate');
  assert.match(run({ frozen: 'g2-validation', head: 'abcdef1' }), /pass --gated/, 'no gate');
  assert.match(
    run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef2' }),
    /pass --gated/,
    'a gate for another head'
  );
  assert.match(
    run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }, ['baseline', 'cand']),
    /needs the arms .*missing g1only, flagoff, baseline@t2, g1only@t2, cand@t2, flagoff@t2/
  );
  assert.match(run({ frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' }, []), /needs the arms/);
  var file = JSON.parse(fs.readFileSync(path.join(DIR, 'census-sets.json'), 'utf8'));
  assert.ok(file.sets.g1.spent && !file.sets['g1-reserve'].spent, 'g1 is spent, g1-reserve is not');
  ['g1-reserve', 'g2-block-b', 'g2-block-c'].forEach(n =>
    assert.match(
      run({ frozen: n, head: 'abcdef1', gated: 'abcdef1' }),
      /is one block of "g2-validation": it is run only as part of it/,
      n + ' alone would spend a block'
    )
  );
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
test('a result of a single-block set (the spent g1, still readable) records the offset the set defines', function () {
  var check = doc => refusal(() => G.checkFrozenResult(doc, M, 'the file'));
  var one = Object.assign({}, G.frozenSet('g1', M), { head: 'abcdef1' });
  var good = { frozen: one, seedOffset: 2, seconds: 600, arms: {} };
  assert.equal(check(good), null);
  assert.match(check(Object.assign({}, good, { seedOffset: 1 })), /was run at seed offset 1, not 2/);
  assert.match(
    check(Object.assign({}, good, { frozen: Object.assign({}, one, { offset: 1 }) })),
    /records seed offset 1, the set is 2/
  );
});
test('a result file is a gate run only if it is the frozen set, for a head, from this sets file, and the same as its baseline', function () {
  var good = {
    frozen: G.validateFrozen(
      { frozen: 'g2-validation', head: 'abcdef1', gated: 'abcdef1' },
      M,
      OPTIONS6,
      ARMS6
    ),
    seedOffsets: [3, 14, 15],
    seconds: 600,
    arms: {}
  };
  var check = (doc, want) => refusal(() => G.checkFrozenResult(doc, M, 'the file', want));
  assert.equal(check(good), null);
  var cases = {};
  [
    ['g1-reserve', 3],
    ['g2-block-b', 14],
    ['g2-block-c', 15]
  ].forEach(x => G.battlesOf(M, x[1]).forEach(b => (cases[x[0] + ':' + b.name] = {})));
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
    check(Object.assign({}, good, { seedOffsets: [3] })),
    /seed offsets/,
    'the result says other offsets than the blocks define'
  );
  assert.match(
    check(Object.assign({}, good, { seedOffsets: undefined })),
    /seed offsets/,
    'the result records no offsets'
  );
  assert.match(check(Object.assign({}, good, { seconds: 20 })), /600/);
  assert.match(
    check(
      Object.assign({}, good, {
        frozen: Object.assign({}, good.frozen, { blocks: good.frozen.blocks.slice(0, 2) })
      })
    ),
    /other blocks than the set/
  );
  assert.match(
    check(
      Object.assign({}, good, {
        frozen: Object.assign({}, good.frozen, {
          blocks: good.frozen.blocks.map((b, i) => (i ? b : Object.assign({}, b, { hash: 'ffffffffffff' })))
        })
      })
    ),
    /other blocks than the set/,
    'a block recorded with another hash'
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
  assert.match(check(good, { name: 'g1', hash: 'x' }), /not g1 /);
  assert.match(check(good, { name: 'g2-validation', hash: '000000000000' }), /not g2-validation/);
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
