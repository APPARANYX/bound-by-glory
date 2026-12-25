#!/usr/bin/env node
/* The generals principles census's own check (scripts/braid-handoff/census/generals/principles-census.js), fast enough for CI.
 *
 * For each principle's measure, a hand-made trace that is right and one that is broken; for each hard rule an arm that passes and
 * one that must FAIL, and a missing denominator that must be PENDING (never a pass). principles-census-mutants.cjs changes the
 * analyser and the rules and confirms this file fails on every change. And on the repo itself:
 *   - the force tactics reads nothing but beliefs and its own unit list (the static ratchet; it fails when a slice adds a peek at the truth)
 *   - a real battle with the observers ends as one without, and two runs record the same trace.
 */
'use strict';
var assert = require('assert');
var path = require('path');
var fs = require('fs');
var cp = require('child_process');
var root = path.join(__dirname, '..');
var dir = path.join(root, 'scripts', 'braid-handoff', 'census', 'generals');
var P = require(path.join(dir, 'principles-census.js'));
var M = require(path.join(dir, 'momentum-census.js'));
var PARAMS = JSON.parse(fs.readFileSync(path.join(dir, 'principles-gate.json'))).params;

var OBJ = [
  { id: 'A', x: 0, z: 0, r: 20 },
  { id: 'B', x: 200, z: 0, r: 20 }
];

/* A trace from a spec. squads: {name: {side, n}}. At each 5 s sample:
   pos(sq, t) -> [x, z]; up(sq, t) -> men on their feet; contact(sq, t); orders(t, side) -> [[sq, role, obj, posture]];
   reps(t, side) -> {sq: [age, strength, stress, x, z, contact|null, obj, culm|null]}; truth(t) -> {A: [us, ge], B: [us, ge]};
   focus(t, side); owners(t); act(t, side) -> {sq: action}; safe -> [x, z]; axes(t, side); events. */
function trace(spec) {
  var roster = {},
    names = Object.keys(spec.squads);
  names.forEach(function (sq) {
    for (var k = 0; k < spec.squads[sq].n; k++) roster[sq + '-' + k] = [sq, spec.squads[sq].side];
  });
  var samples = [];
  for (var t = 0; t <= spec.T; t += 5) {
    var men = {};
    Object.keys(roster).forEach(function (id) {
      var sq = roster[id][0],
        k = +id.split('-').pop();
      var p = spec.pos ? spec.pos(sq, t) : [100, 0];
      var up = spec.up ? spec.up(sq, t) : spec.squads[sq].n;
      men[id] = [p[0], p[1], k < up ? 2 : 0, spec.contact && spec.contact(sq, t) ? 1 : 0];
    });
    var gens = [0, 1].map(function (side) {
      return {
        side: side,
        focus: spec.focus ? spec.focus(t, side) : 'B',
        main: 'B',
        rev: 0,
        orders: spec.orders
          ? spec.orders(t, side)
          : side === 0
            ? [['us-s0', 'main effort', 'B', 'assault']]
            : []
      };
    });
    samples.push({
      t: t,
      owners: spec.owners ? spec.owners(t) : { A: 'neutral', B: 'neutral' },
      men: men,
      gens: gens,
      px: {
        f: [0, 1].map(function (side) {
          return {
            side: side,
            reps: spec.reps ? spec.reps(t, side) : {},
            act: spec.act ? spec.act(t, side) : {},
            safe: spec.safe || [0, 0],
            axes: spec.axes ? spec.axes(t, side) : null
          };
        }),
        truth: spec.truth ? spec.truth(t) : { A: [0, 0], B: [0, 0] },
        posture: spec.posture ? spec.posture(t) : {}
      }
    });
  }
  return {
    seconds: spec.T,
    sample: 5,
    objectives: OBJ,
    roster: roster,
    samples: samples,
    events: spec.events || [],
    termKeys: spec.termKeys || [],
    rates: spec.rates || { shelteredInContact: 0.5 },
    reinforce: spec.reinforce || null,
    end: { time: spec.T, ended: false, winner: null, summary: { culminations: 0, captures: 0 } }
  };
}
var SQ = {
  'us-s0': { side: 0, n: 3 },
  'us-s1': { side: 0, n: 3 },
  'us-r1': { side: 0, n: 2 },
  'ge-s0': { side: 1, n: 3 }
};

var tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

// ---------------- P1: know ----------------
var SRC_OK =
  'var I = rt.i, f = rt.f;\nvar a = rt.reports[force]; var b = I.side[j]; var c = f.safeX[force] + rt.f.x[j]; var t = rt.t;\n';
test('P1 static: beliefs and the unit list are allowed; any other read of the runtime is a violation', function () {
  assert.deepEqual(P.staticScan(null, SRC_OK).violations, []);
  var bad = function (line) {
    return P.staticScan(null, SRC_OK + line + '\n').violations;
  };
  assert.deepEqual(bad('var h = rt.i.hp[j];'), ['rt.i.hp']);
  assert.deepEqual(bad('var s = rt.f.stress[j];'), ['rt.f.stress']);
  assert.deepEqual(bad('var h = I.hp[j];'), ['rt.i.hp'], 'through the alias');
  assert.deepEqual(bad('var s = f.stress[j];'), ['rt.f.stress'], 'through the alias');
  assert.deepEqual(bad('var q = rt.bodies[0];'), ['rt.bodies']);
  assert.deepEqual(bad('foo(rt.f);'), ['rt.f (passed on)']);
  assert.ok(bad('terrain.free(1, 2);').indexOf('terrain') >= 0);
  assert.deepEqual(
    bad('// rt.i.hp is a truth read, said in a comment\n/* rt.bodies */'),
    [],
    'comments are not reads'
  );
});
test('P1 static: the force tactics of this checkout reads nothing but beliefs and its own unit list', function () {
  var s = P.staticScan(root);
  assert.deepEqual(s.violations, []);
  assert.ok(Object.keys(s.reads).length >= 10, 'the scan saw the file');
});
test('P1 report age: buckets (<=5, <=10, <=15, <=30, over 30) and squads with no report', function () {
  var tr = trace({
    T: 5,
    squads: SQ,
    reps: function (t, side) {
      return side === 0 ? { 'us-s0': [3, 1, 0, 0, 0, null, 'B', null] } : {};
    },
    orders: function (t, side) {
      return side === 0
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'B', 'assault']
          ]
        : [];
    }
  });
  var k = P.know(tr);
  assert.deepEqual(k.ageHist, [2, 0, 0, 0, 0]);
  assert.equal(k.ageNone, 2, 'us-s1 has no report at either sample');
  var ages = [5, 6, 10, 11, 15, 16, 30, 31];
  var tr2 = trace({
    T: 0,
    squads: SQ,
    reps: function () {
      return {};
    }
  });
  tr2.samples[0].px.f[0].reps = {};
  ages.forEach(function (a, i) {
    tr2.samples[0].px.f[0].reps['q' + i] = [a, 1, 0, 0, 0, null, 'B', null];
  });
  tr2.samples[0].gens[0].orders = ages.map((a, i) => ['q' + i, 'supporting', 'B', 'assault']);
  assert.deepEqual(P.know(tr2).ageHist, [1, 2, 2, 2, 1]);
  assert.equal(P.ageP95([100, 0, 0, 0, 0]), 5);
  assert.equal(P.ageP95([90, 0, 0, 0, 10]), 999);
  assert.equal(P.ageP95([0, 0, 0, 0, 0]), null);
});
function decisionTrace(freshest) {
  return trace({
    T: 20,
    squads: SQ,
    orders: function (t, side) {
      return side === 0
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault']
          ]
        : [];
    },
    events: [
      {
        t: 10,
        side: 0,
        action: 'axis',
        why: 'culminated at B: 3 men for 4 m in 60 s',
        ages: { 'us-s0': freshest, 'us-s1': 1 }
      },
      { t: 12, side: 0, action: 'plan', why: 'not a decision of the ledger', ages: { 'us-s0': 99 } }
    ]
  });
}
test('P1 decisions: one on a fresh report is not blind; one on reports over 30 s old is; other events are not decisions', function () {
  assert.deepEqual([P.know(decisionTrace(10)).decisions, P.know(decisionTrace(10)).blindDecisions], [1, 0]);
  assert.deepEqual([P.know(decisionTrace(45)).decisions, P.know(decisionTrace(45)).blindDecisions], [1, 1]);
  assert.equal(P.know(decisionTrace(30)).blindDecisions, 0, '30 s is not over 30');
});

// ---------------- P2: avoid strength ----------------
function strengthTrace(enemyB, enemyA, altX) {
  var focus = t => (t < 10 ? null : 'B');
  var tr = trace({
    T: 20,
    squads: SQ,
    pos: function (sq) {
      return [100, 0];
    },
    focus: (t, side) => (side === 0 ? (t < 10 ? 'A' : 'B') : null),
    orders: (t, side) => (side === 0 ? [['us-s0', 'main effort', t < 10 ? 'A' : 'B', 'assault']] : []),
    truth: () => ({ A: [0, enemyA], B: [0, enemyB] })
  });
  OBJ[0].x = altX == null ? 0 : altX;
  return tr;
}
test('P2: a commit against twice the enemy of a comparable alternative is attacking strength; a weaker or farther one is not', function () {
  var run = function (b, a, ax) {
    var tr = strengthTrace(b, a, ax);
    var r = P.strength(tr);
    OBJ[0].x = 0;
    return r;
  };
  // the focus changes to B at t=10 (commit); A is 100 m from the men, B 100 m: comparable
  assert.deepEqual(run(10, 2), { commits: 2, attacksStrength: 1 }, "B has 10 enemy men to A's 2");
  assert.deepEqual(run(3, 2).attacksStrength, 0, 'under twice, and under 4 more');
  assert.deepEqual(run(8, 5).attacksStrength, 0, '1.6 times is not twice');
  assert.deepEqual(run(5, 1).attacksStrength, 1, 'five against one: twice, and 4 more');
  assert.deepEqual(run(4, 0).attacksStrength, 1, 'four against none');
  assert.deepEqual(run(3, 0).attacksStrength, 0, 'three more is not four');
  assert.equal(run(10, 2, -400).commits >= 0, true);
  assert.equal(
    run(10, 2, -400).attacksStrength,
    0,
    'the alternative is more than 1.5 times as far: not comparable'
  );
});

// ---------------- P3: concentration ----------------
test('P3 one main effort: two main-effort squads on two objectives is a split', function () {
  var ok = P.concentration(
    trace({
      T: 10,
      squads: SQ,
      orders: (t, s) =>
        s === 0
          ? [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'main effort', 'B', 'assault']
            ]
          : []
    }),
    []
  );
  assert.equal(ok.mainSplit, 0);
  var split = P.concentration(
    trace({
      T: 10,
      squads: SQ,
      orders: (t, s) =>
        s === 0
          ? [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'main effort', 'A', 'assault']
            ]
          : []
    }),
    []
  );
  assert.equal(split.mainSplit, 3, 'every sample');
  assert.equal(split.mainSamples, 3);
  assert.equal(split.concSum / split.concN, 0.5, 'half the assaulting squads on the biggest axis');
});
function addTrace(times, culm) {
  // us-s0 main effort on B all along; fresh single squads (us-s1, us-r1 and a third) added to B at the given times
  var sq = {
    'us-s0': { side: 0, n: 3 },
    'us-s1': { side: 0, n: 3 },
    'us-r1': { side: 0, n: 2 },
    'us-s2': { side: 0, n: 3 }
  };
  var who = ['us-s1', 'us-r1', 'us-s2'];
  return trace({
    T: 300,
    squads: sq,
    orders: function (t, side) {
      if (side !== 0) return [];
      var o = [['us-s0', 'main effort', 'B', 'assault']];
      times.forEach((at, i) => t >= at && o.push([who[i], 'supporting', 'B', 'assault']));
      return o;
    },
    events: culm
      ? [{ t: 50, side: 0, action: 'axis', why: 'culminated at B: 3 men for 4 m in 60 s', ages: {} }]
      : []
  });
}
function stalledWins(t0s) {
  return t0s.map(t0 => ({ side: 0, obj: 'B', t0: t0, status: 'stalled', main: true }));
}
test('P3 piecemeal: single squads added to a bad axis within 90 s of each other are a trickle', function () {
  // B stalled in the windows from 30 to 150: additions at 70 (first), 100 (30 s later: trickle), 200 (100 s later: not)
  var wins = stalledWins([30, 60, 90, 120, 150, 180]);
  var r = P.concentration(addTrace([70, 100, 200]), wins);
  assert.equal(r.badAdds, 3);
  assert.equal(r.trickle, 1);
  var far = P.concentration(addTrace([70, 200]), wins);
  assert.equal(far.trickle, 0, '130 s apart');
  var good = P.concentration(addTrace([70, 100, 200]), []);
  assert.equal(good.badAdds, 0, 'an axis that is not bad takes reinforcements freely');
});
test('P3 piecemeal: an axis the ledger marked culminated counts as bad, but only from the sample after the mark', function () {
  var r = P.concentration(addTrace([70, 100], true), []);
  assert.equal(r.badAdds, 2);
  assert.equal(r.trickle, 1);
  var early = P.concentration(addTrace([50], true), []);
  assert.equal(early.badAdds, 0, 'ordered in the sample of the mark itself: not yet bad');
});
test('P3 R/A: each order change in the 30 s after a bad main-effort window is one decision; one that adds a squad to that effort is a reinforce', function () {
  var wins = stalledWins([0]); // bad window 0-30: the decisions are those in (30, 60]
  var tr = addTrace([40, 45], false); // us-s1 at 40, us-r1 at 45, both to B
  var r = P.concentration(tr, wins);
  assert.equal(r.alloc, 2);
  assert.equal(r.reinforce, 2);
  var shifted = trace({
    T: 100,
    squads: SQ,
    orders: (t, s) =>
      s === 0
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', t >= 40 ? 'supporting' : 'supporting', t >= 40 ? 'A' : 'B', 'assault']
          ]
        : []
  });
  var r2 = P.concentration(shifted, wins);
  assert.equal(r2.alloc, 1, 'one squad moved');
  assert.equal(r2.reinforce, 0, 'to another axis: not a reinforce');
  assert.equal(
    P.concentration(addTrace([100], false), wins).alloc,
    0,
    "a change after the 30 s is not this window's decision"
  );
});
function reliefTrace(why, extra) {
  // us-s0 (3 men) is the squad in distress at (100, 0); us-s1 (3 men) is sent to it from (-50, 0) and walks there
  // at 1.2 m/s unless the spec says otherwise; ge-s0 sits 20 m from us-s0
  var spec = Object.assign(
    {
      T: 160,
      squads: SQ,
      pos: (sq, t) =>
        sq === 'us-s0'
          ? [100, 0]
          : sq === 'us-s1'
            ? [Math.min(100, -50 + 1.2 * Math.max(0, t - 5)), 0]
            : [-300, 0],
      up: (sq, t) => (sq === 'us-s0' && t >= 130 ? 1 : SQ[sq].n),
      events: [{ t: 5, side: 0, action: 'distress', why: why, ages: { 'us-s0': 2 } }],
      orders: (t, side) =>
        side === 0
          ? [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'supporting', 'B', 'assault']
            ]
          : []
    },
    extra || {}
  );
  return trace(spec);
}
var RELIEF = (C, arrive, collapse, stalled) =>
  'relief of us-s0 by us-s1: overrun, C ' +
  C +
  ', arrive ' +
  arrive +
  ' s, collapse ' +
  collapse +
  ' s' +
  (stalled ? ', stalled axis' : '');
test('P3 relief (the #1131 trace): a relief into a stalled axis with C under 2.0 is counted; C 2.0 is not; a ledger-culminated axis counts too', function () {
  var c = (why, extra) => P.concentration(reliefTrace(why, extra), []);
  assert.deepEqual(
    [c(RELIEF(1.5, 100, 120, true)).reliefs, c(RELIEF(1.5, 100, 120, true)).reliefIntoBad],
    [1, 1]
  );
  assert.equal(c(RELIEF(2.0, 100, 120, true)).reliefIntoBad, 0);
  assert.equal(c(RELIEF(1.5, 100, 120, false)).reliefIntoBad, 0, 'not stalled, not culminated');
  var culm = { axes: (t, side) => (side === 0 ? { B: { culminated: true, squads: 1 } } : null) };
  assert.equal(c(RELIEF(1.9, 100, 120, false), culm).reliefIntoBad, 1, 'the ledger had B culminated');
  assert.equal(c(RELIEF(2.0, 100, 120, false), culm).reliefIntoBad, 0);
});
test('P3 relief: pull-backs and holds in place are counted apart from reliefs', function () {
  var c = why => P.concentration(reliefTrace(why), []);
  assert.deepEqual(
    [c('pull back us-s0: pinned, a route out').pullBacks, c('pull back us-s0: pinned, a route out').reliefs],
    [1, 0]
  );
  assert.equal(
    c('hold us-s0 in place: overrun, no relief concentrates and reaches (no free squad)').holds,
    1
  );
});
test('P3 relief arrival: within 40 m of the squad before it is destroyed; the time it took is kept against the time claimed', function () {
  // us-s1 walks 150 m at 1.2 m/s: within 40 m after 92 s. Claimed 90 s.
  var r = P.concentration(reliefTrace(RELIEF(1.8, 90, 120, false)), []);
  assert.equal(r.reliefArrived, 1);
  assert.deepEqual(r.arriveClaimed, [90]);
  assert.ok(r.arriveActual[0] >= 90 && r.arriveActual[0] <= 100, 'arrived after ' + r.arriveActual[0] + ' s');
  // the squad is destroyed (one man up) from 60 s: the relief came too late
  var late = P.concentration(
    reliefTrace(RELIEF(1.8, 90, 120, false), { up: (sq, t) => (sq === 'us-s0' && t >= 60 ? 1 : SQ[sq].n) }),
    []
  );
  assert.equal(late.reliefs, 1);
  assert.equal(late.reliefArrived, 0);
});
test('P1 decisions: a pull back, hold or relief rests on the report of the squad in distress; a stale one is blind', function () {
  var mk = (why, age) => {
    var tr = reliefTrace(why);
    tr.events[0].ages = { 'us-s0': age };
    return P.know(tr);
  };
  assert.deepEqual(
    [
      mk('pull back us-s0: pinned, a route out', 10).decisions,
      mk('pull back us-s0: pinned, a route out', 10).blindDecisions
    ],
    [1, 0]
  );
  assert.equal(mk('pull back us-s0: pinned, a route out', 40).blindDecisions, 1);
  assert.equal(mk('hold us-s0 in place: overrun, no relief concentrates and reaches', 40).blindDecisions, 1);
  assert.equal(mk(RELIEF(1.8, 90, 120, false), 40).blindDecisions, 1);
  var none = reliefTrace('pull back us-s9: pinned, a route out');
  none.events[0].ages = {};
  assert.equal(P.know(none).blindDecisions, 1, 'no report at all of the squad: blind');
});
test('P1 epochs: an axis judged on more squads than have been ordered there for 45 s fails; one judged on steady squads does not', function () {
  var mk = (squadsJudged, sentAt) =>
    trace({
      T: 100,
      squads: SQ,
      orders: (t, side) =>
        side === 0
          ? [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'supporting', t >= sentAt ? 'B' : 'A', 'assault']
            ]
          : [],
      axes: (t, side) => (side === 0 && t >= 60 ? { B: { squads: squadsJudged, culminated: false } } : null)
    });
  var steady = P.know(mk(2, 0));
  assert.deepEqual([steady.epochChecks, steady.earlyJudged], [9, 0], 'both squads there from the start');
  var early = P.know(mk(2, 40));
  assert.ok(early.earlyJudged >= 1, 'us-s1 was sent at 40 s and is judged at 60 s');
  assert.equal(P.know(mk(1, 40)).earlyJudged, 0, 'judged on the one squad that has been there all along');
  assert.equal(P.know(mk(2, 10)).earlyJudged, 0, 'sent 50 s before the first judgement');
  assert.equal(P.know(trace({ T: 100, squads: SQ })).epochChecks, 0, 'no ledger axes: nothing to check');
});
test('P1 reset: a key the force tactics keeps on the runtime that survives reset is a leak; one it does not read is listed apart', function () {
  var src = 'var L = rt.ledgers[force]; var P = rt.plans[force];';
  var fresh = ['t', 'plans2'];
  var leaked = P.leaksOf(
    { t: 0, ledgers: { 0: { sq: { a: [1] } } }, plans: [null], soldierCache: [1, 2] },
    fresh,
    src
  );
  assert.deepEqual(leaked.leaks, ['ledgers']);
  assert.deepEqual(leaked.other, ['soldierCache']);
  assert.deepEqual(
    P.leaksOf({ t: 0, ledgers: [], plans: [null, null], soldierCache: [] }, fresh, src),
    { leaks: [], other: [] },
    'empty is cleared'
  );
  assert.deepEqual(
    P.leaksOf({ t: 0, ledgers: { 0: { sq: {}, culm: {} } } }, fresh, src).leaks,
    [],
    'nested empties are cleared'
  );
});
test('P1 reset: this checkout, played 150 s and reset, keeps nothing of the force tactics', function () {
  if (process.env.PRINCIPLES_CHECK_NO_BATTLE) return;
  var r = P.resetLeaks(root, {});
  assert.deepEqual(r.leaks, []);
});
test('P2 shifts: one result per shift; productive on 15 m of ground or the objective taken within 150 s; the last 150 s are not observable', function () {
  var ev = at => [
    { t: at, side: 0, action: 'axis', why: 'weight from A to B: axis culminated at A', ages: {} }
  ];
  var mk = (gain, takeAt, at) =>
    trace({
      T: 300,
      squads: SQ,
      events: ev(at == null ? 20 : at),
      orders: (t, side) => (side === 0 ? [['us-s0', 'main effort', 'B', 'assault']] : []),
      pos: (sq, t) => [200 - 150 + Math.min(gain, ((t - 25) / 125) * gain) * (t > 25 ? 1 : 0), 0],
      owners: t => ({ A: 'neutral', B: takeAt != null && t >= takeAt ? 'us' : 'neutral' })
    });
  assert.deepEqual(P.shifts(mk(15, null)), { shifts: 1, toDefence: 0, observable: 1, productive: 1 });
  assert.equal(P.shifts(mk(14, null)).productive, 0, '14 m is not 15');
  assert.equal(P.shifts(mk(0, 100)).productive, 1, 'the objective taken in time');
  assert.equal(P.shifts(mk(0, 200)).productive, 0, 'taken after the 150 s');
  assert.deepEqual(
    [P.shifts(mk(30, null, 200)).shifts, P.shifts(mk(30, null, 200)).observable],
    [1, 0],
    'less than 150 s left'
  );
  var dfn = mk(0, null);
  dfn.events[0].why = 'weight from B to defence: axis culminated at B';
  assert.deepEqual([P.shifts(dfn).shifts, P.shifts(dfn).toDefence, P.shifts(dfn).observable], [1, 1, 0]);
});
test('P5 T: long-stall minutes (half a minute a window) and the fixed battle-minutes of both sides', function () {
  var wins = Array.from({ length: 4 }, (_, i) => ({
    side: 0,
    obj: 'A',
    t0: i * 30,
    status: 'stalled',
    men: 4,
    lost: 0
  }));
  var r = P.preserve(trace({ T: 600, squads: SQ }), wins);
  assert.equal(r.longMin, 2);
  assert.equal(r.battleMin, 20, 'two sides, ten minutes');
});
function postureTrace(o) {
  // us-s0 is in distress from 30 s (pinned: stress 0.5, still, contact 80 m off); o sets what its men do in the 60 s after
  o = Object.assign(
    { attack: 0, sheltered: 3, ammo: [30, 27], closing: 0, reportAge: 2, reportLostAfter: 9999 },
    o || {}
  );
  var tr = trace({
    T: 160,
    squads: SQ,
    safe: [-200, 0],
    pos: sq => [sq === 'us-s0' ? 100 : -50, 0],
    contact: sq => sq === 'us-s0',
    reps: (t, side) =>
      side === 0 && t < o.reportLostAfter
        ? { 'us-s0': [o.reportAge, 0.9, 0.5, 100, 0, [180, 0, 0.7], 'B', null] }
        : {},
    orders: (t, side) => (side === 0 ? [['us-s0', 'main effort', 'B', 'assault']] : []),
    posture: t => ({
      'us-s0': [
        3,
        o.attack,
        o.sheltered,
        t < 30 ? o.ammo[0] : t >= 90 ? o.ammo[1] : o.ammo[0] - ((t - 30) / 60) * (o.ammo[0] - o.ammo[1])
      ]
    })
  });
  tr.objectives = [OBJ[0], { id: 'B', x: 300, z: 0, r: 20 }];
  if (o.closing)
    tr.samples.forEach(s =>
      Object.keys(s.men).forEach(id => {
        if (id.indexOf('us-s0') === 0)
          s.men[id][0] =
            100 + (s.t >= 30 ? Math.min(60, ((s.t - 30) / 60) * 60) * (o.closing > 0 ? 1 : 0) : 0);
      })
    );
  return tr;
}
test('P5 posture (Ivan 8055789521): attacking and sheltered shares, rounds, closing on the contact and keeping the report, in the 60 s after distress', function () {
  var q = P.posture(postureTrace());
  assert.equal(q.episodes, 1);
  assert.equal(q.attackSamples, 0);
  assert.equal(q.shelteredSamples, q.manSamples, 'all sheltered');
  assert.equal(q.rounds, 3);
  assert.equal(q.closed, 0);
  assert.equal(q.reportFresh, q.reportSamples, 'reporting throughout');
  var attacking = P.posture(postureTrace({ attack: 3 }));
  assert.equal(attacking.attackSamples, attacking.manSamples);
  assert.equal(P.posture(postureTrace({ sheltered: 0 })).shelteredSamples, 0);
  assert.equal(P.posture(postureTrace({ closing: 1 })).closed, 1, 'the men walked 60 m toward the contact');
  var quiet = P.posture(postureTrace({ reportLostAfter: 50 }));
  assert.ok(quiet.reportFresh < quiet.reportSamples, 'a squad that stops reporting');
  var stale = P.posture(postureTrace({ reportAge: 20 }));
  assert.equal(stale.reportFresh, 0, 'a report 20 s old is not fresh');
  var fast = P.posture(postureTrace({ ammo: [30, 10] }));
  assert.equal(fast.rounds, 20);
  var cut = postureTrace();
  cut.samples = cut.samples.filter(s => s.t <= 70);
  assert.equal(P.posture(cut).episodes, 0, 'under 60 s of battle left: not observable');
});
test('P5 posture: which soldier actions are an attack', function () {
  ['advance', 'bound', 'clear'].forEach(a => assert.equal(P.isAttacking(a), true, a));
  [
    'cover',
    'hold',
    'fallback',
    'displace',
    'regroup',
    'break',
    'panic',
    'support',
    'treat',
    'drag',
    'idle',
    'ride',
    'board'
  ].forEach(a => assert.equal(P.isAttacking(a), false, a));
});
test('P5 posture: closing on the contact is 5 m or more nearer in 60 s, not 50', function () {
  var mk = m => {
    var tr = postureTrace();
    tr.samples.forEach(s =>
      Object.keys(s.men).forEach(id => {
        if (id.indexOf('us-s0') === 0)
          s.men[id][0] = 100 + (s.t >= 90 ? m : s.t <= 30 ? 0 : ((s.t - 30) / 60) * m);
      })
    );
    return P.posture(tr);
  };
  assert.equal(mk(20).closed, 1, '20 m nearer');
  assert.equal(mk(4).closed, 0, '4 m is not 5');
  assert.equal(mk(20).closeMetres, -20);
});
test('P5 mobility: foot speed in 0.2 m/s buckets while a squad moves 5 m or more in 30 s; order changes are not first orders', function () {
  var mk = v =>
    trace({
      T: 120,
      squads: { 'us-s0': { side: 0, n: 3 }, 'us-r1': { side: 0, n: 2 } },
      pos: (sq, t) => [v * t, 0],
      orders: (t, side) =>
        side === 0
          ? [['us-s0', 'main effort', t >= 60 ? 'A' : 'B', 'assault']].concat(
              t >= 40 ? [['us-r1', 'supporting', 'B', 'assault']] : []
            )
          : []
    });
  var m = P.mobility(mk(1.3));
  assert.equal(P.speedMedian(m.speedHist), 1.3, 'the 1.2 to 1.4 bucket: its middle');
  assert.equal(P.speedMedian(P.mobility(mk(0.05)).speedHist), null, 'a squad that stays put is not a walker');
  assert.equal(m.orderChanges, 1, 'one change of objective; the first order is not a change');
  assert.equal(m.squadBattles, 2);
  assert.equal(P.speedMedian(P.mobility(mk(5)).speedHist), 3.1, 'the last bucket is 3 m/s and over');
});

// ---------------- P4: speed and timing ----------------
function longStall(markAt, markKind) {
  var longs = [{ axis: '0:B', t0: 30, windows: 4, lost: 3, main: true }];
  var ev =
    markAt == null
      ? []
      : [{ t: markAt, side: 0, action: 'axis', why: 'culminated at B: 3 men for 4 m in 60 s', ages: {} }];
  var tr = trace({ T: 300, squads: SQ, events: ev });
  if (markKind === 'report')
    tr.samples[markAt / 5].px.f[0].reps = { 'us-s0': [1, 1, 0, 0, 0, null, 'B', ['B', markAt]] };
  return P.timing(tr, longs);
}
test('P4 latency: time from the stall start to the first mark; none is unmarked; a mark before the stall is not its mark', function () {
  assert.deepEqual(longStall(70).latencies, [40]);
  assert.equal(longStall(null).unmarked, 1);
  assert.equal(longStall(20).latencies.length, 0, 'marked before it began');
  assert.equal(longStall(20).unmarked, 1);
  assert.deepEqual(longStall(90, 'report').latencies, [60], "a squad's own report of culmination counts too");
  assert.equal(longStall(400).latencies.length, 0, 'long after it ended');
});
test('P4 reserve release: only exploit and plug are legal; each other reason is counted by kind', function () {
  var rel = why =>
    P.timing(
      trace({ T: 10, squads: SQ, events: [{ t: 5, side: 0, action: 'reserve', why: why, ages: {} }] }),
      []
    ).release;
  assert.deepEqual(
    [rel('exploit: main effort gaining at B').legal, rel('exploit: main effort gaining at B').illegal],
    [1, 0]
  );
  assert.equal(rel('plug: enemy at A').legal, 1);
  assert.deepEqual([rel('at 4 min').illegal, rel('at 4 min').backstop], [1, 1]);
  assert.equal(rel('main effort held up 20 m short of B').heldUp, 1);
  assert.equal(rel('main effort below 60%').below60, 1);
  assert.equal(
    rel('enemy at A').unnamedPlug,
    1,
    'a plug that is not named as one: illegal as named, counted apart for Sol'
  );
  assert.equal(rel('counterattack: first plan').counter, 1);
  assert.equal(rel('whatever else').other, 1);
  assert.equal(rel('exploit: main effort gaining at B').n, 1);
});
function reversalTrace(explain) {
  var seq = [
    [0, 'A'],
    [30, 'B'],
    [60, 'A']
  ];
  return trace({
    T: 100,
    squads: SQ,
    focus: (t, s) => (s === 0 ? seq.filter(x => x[0] <= t).pop()[1] : null),
    events: explain ? [{ t: 60, side: 0, action: 'plan', why: 'lost B', ages: {} }] : []
  });
}
test('P4 reversals: A to B to A inside 90 s needs a trace of the move; without one it is untraced', function () {
  assert.deepEqual(
    [P.timing(reversalTrace(false), []).reversals, P.timing(reversalTrace(false), []).untracedReversals],
    [1, 1]
  );
  assert.deepEqual(
    [P.timing(reversalTrace(true), []).reversals, P.timing(reversalTrace(true), []).untracedReversals],
    [1, 0]
  );
});
test('P4 dwell: two ledger breaks less than 60 s apart', function () {
  var ev = (a, b) => [
    { t: a, side: 0, action: 'axis', why: 'weight from B to A: axis culminated at B', ages: {} },
    { t: b, side: 0, action: 'axis', why: 'weight from A to B: axis culminated at A', ages: {} }
  ];
  assert.equal(P.timing(trace({ T: 100, squads: SQ, events: ev(10, 60) }), []).dwellBreaks, 1);
  assert.equal(P.timing(trace({ T: 100, squads: SQ, events: ev(10, 70) }), []).dwellBreaks, 0);
});

// ---------------- P5: preserve ----------------
test("P5 E, D, L: Sol's definitions from the windows", function () {
  // axis 0:B: windows 0..150 consecutive (6 windows): stalled x4 (a long stall of 4) then gaining x2; axis 0:A: one slow window apart
  var st = ['stalled', 'stalled', 'bleeding', 'stalled', 'gaining', 'gaining'];
  var wins = st.map((s, i) => ({
    side: 0,
    obj: 'B',
    t0: i * 30,
    status: s,
    men: 10,
    lost: s === 'bleeding' ? 2 : 0,
    main: true
  }));
  wins.push({ side: 0, obj: 'A', t0: 60, status: 'slow', men: 5, lost: 0 });
  wins.push({ side: 0, obj: 'A', t0: 150, status: 'stalled', men: 5, lost: 1 }); // a gap: a new episode
  var r = P.preserve(trace({ T: 10, squads: SQ }), wins);
  assert.equal(r.episodes, 3, 'B, A at 60, A at 150');
  assert.equal(r.longEpisodes, 1);
  assert.equal(r.axisWindows, 8);
  assert.equal(r.badWindows, 5);
  assert.equal(r.lostLong, 2);
  assert.equal(r.manMinLong, 20, 'four windows of 10 men for half a minute each');
});
function distressTrace(kind, resp, after, o) {
  // us-s0 (3 men) at (100, 0), its general's contact at (110, 0). The safe point is (-200, 0): away from the contact.
  // o overrides one number of the definitions: stress, strength (now), strength0 (30 s ago), dContact (m), moved (m in 30 s).
  o = Object.assign(
    {
      stress: kind === 'pinned' ? 0.5 : 0.1,
      strength: kind === 'overrun' ? 0.5 : 0.9,
      strength0: kind === 'overrun' ? 0.9 : 0.9,
      dContact: 10,
      moved: 0,
      bx: 300,
      age: 2,
      arc: 270,
      safe: [-200, 0]
    },
    o || {}
  );
  var spec = {
    T: o.T || 120,
    squads: SQ,
    safe: o.safe,
    pos: sq => (sq === 'us-s0' ? [100, 0] : [-50, 0]),
    contact: sq => sq === 'us-s0',
    up: (sq, t) => (sq === 'us-s0' ? (after === 'destroyed' && t >= 60 ? 1 : 3) : SQ[sq].n),
    orders: function (t, side) {
      if (side !== 0) return [];
      var o2 = [['us-s0', 'main effort', 'B', 'assault']];
      if (resp === 'reinforced' && t >= 35) o2.push(['us-s1', 'supporting', 'B', 'assault']);
      if (resp === 'relieved' && t >= 35) o2[0] = ['us-s0', 'main effort', null, 'defend'];
      return o2;
    },
    act: (t, side) => (resp === 'withdraw' && t >= 35 ? { 'us-s0': 'withdraw' } : {}),
    reps: function (t, side) {
      if (side !== 0) return {};
      var r = {
        'us-s0': [
          o.age,
          t < 30 ? o.strength0 : o.strength,
          o.stress,
          100 + (t < 30 ? 0 : o.moved),
          0,
          [100 + (t < 30 ? 0 : o.moved) + o.dContact, 0, 0.7],
          'B',
          null
        ]
      };
      if (kind === 'surrounded') {
        // contacts at bearings 0 (the squad's own), arc / 2 and arc degrees, 50 m off: the arc they span is o.arc
        var rad = d => (d * Math.PI) / 180;
        [o.arc / 2, o.arc].forEach(function (deg, i) {
          r['w' + i] = [
            2,
            1,
            0,
            60,
            0,
            [100 + 50 * Math.cos(rad(deg)), 50 * Math.sin(rad(deg)), 0.7],
            'B',
            null
          ];
        });
      }
      return r;
    }
  };
  var tr = trace(spec);
  tr.objectives = [OBJ[0], { id: 'B', x: o.bx, z: 0, r: 20 }];
  return tr;
}
test('P5 distress: pinned, overrun and surrounded are recognised, with a route out when the safe point is behind', function () {
  var d = P.distress(distressTrace('pinned', 'nothing', 'recovered'));
  assert.ok(d.by['pinned, route out'] && d.by['pinned, route out'].n >= 1, JSON.stringify(d.by));
  var o = P.distress(distressTrace('overrun', 'nothing', 'recovered'));
  assert.ok(o.by['overrun, route out'] && o.by['overrun, route out'].n === 1, JSON.stringify(o.by));
  var healthy = P.distress(distressTrace('healthy', 'nothing', 'recovered'));
  assert.equal(healthy.episodes, 0, 'in contact is not distress');
});
test('P5 distress: no route out when the safe point is on the contact side, or a contact lies on the way', function () {
  var tr = distressTrace('overrun', 'nothing', 'recovered');
  tr.samples.forEach(s => (s.px.f[0].safe = [400, 0]));
  assert.ok(P.distress(tr).by['overrun, no route'], 'the safe point is toward the contact');
  var tr2 = distressTrace('overrun', 'nothing', 'recovered');
  tr2.samples.forEach(function (s) {
    s.px.f[0].reps['q'] = [2, 1, 0, 0, 0, [-100, 5, 0.7], 'B', null]; // a reported contact 100 m behind
  });
  assert.ok(P.distress(tr2).by['overrun, no route'], 'a contact within 40 m of the line out');
});
test('P5 distress: each boundary of the definitions (pinned: stress 0.4, under 5 m moved; overrun: contact 30 m, strength 0.6, down 0.15)', function () {
  var n = (kind, o) =>
    P.distress(distressTrace(kind, 'nothing', 'recovered', Object.assign({ T: 40 }, o))).episodes; // 40 s: only the first 30 s of history, a steady state
  // pinned: ordered to assault, over r + 10 m from B (200 m away), moved under 5 m in 30 s, stress 0.4 or more
  assert.equal(n('pinned', { stress: 0.4 }), 1);
  assert.equal(n('pinned', { stress: 0.39 }), 0);
  assert.equal(n('pinned', { moved: 4.9 }), 1);
  assert.equal(n('pinned', { moved: 5 }), 0);
  // overrun: the contact within 30 m, strength 0.6 or less, down 0.15 or more in 30 s
  assert.equal(n('overrun', { dContact: 30 }), 1);
  assert.equal(n('overrun', { dContact: 31 }), 0);
  assert.equal(n('overrun', { strength: 0.6, strength0: 0.75 }), 1);
  assert.equal(n('overrun', { strength: 0.61, strength0: 0.76 }), 0);
  assert.equal(n('overrun', { strength: 0.6, strength0: 0.74 }), 0, 'down 0.14');
  // surrounded: three contacts within 60 m spanning 210 degrees or more
  assert.equal(
    P.distress(distressTrace('surrounded', 'nothing', 'recovered')).by['surrounded, route out'] ||
      P.distress(distressTrace('surrounded', 'nothing', 'recovered')).by['surrounded, no route']
      ? 1
      : 0,
    1
  );
});
test('P5 distress: an episode runs on while the squad stays in distress (a gap over 60 s starts a new one)', function () {
  var tr = distressTrace('overrun', 'nothing', 'recovered');
  assert.equal(P.distress(tr).episodes, 1, 'continuous distress is one episode');
  tr.samples.forEach(function (s) {
    if (s.t >= 50 && s.t <= 120) s.px.f[0].reps['us-s0'][5] = null; // no contact reported for 70 s
  });
  tr.samples.forEach(function (s) {
    if (s.t >= 125) s.px.f[0].reps['us-s0'][5] = [110, 0, 0.7];
  });
  assert.ok(P.distress(tr).episodes >= 1);
});
test('P4 reversals: a return to the first objective after more than 90 s is not a reversal', function () {
  var seq = [
    [0, 'A'],
    [50, 'B'],
    [100, 'A']
  ];
  var tr = trace({
    T: 120,
    squads: SQ,
    focus: (t, s) => (s === 0 ? seq.filter(x => x[0] <= t).pop()[1] : null)
  });
  assert.equal(P.timing(tr, []).reversals, 0);
});
test('P3 R/A: a reserve released is audited apart, not an allocation decision', function () {
  var wins = stalledWins([0]);
  var tr = trace({
    T: 100,
    squads: SQ,
    orders: (t, s) =>
      s === 0
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            t >= 40 ? ['us-s1', 'main effort', 'B', 'assault'] : ['us-s1', 'reserve', null, null]
          ]
        : []
  });
  assert.equal(P.concentration(tr, wins).alloc, 0);
});
test('P5 distress: pinned needs more than r + 10 m from the objective; surrounded needs 210 degrees or more; a route out needs the safe point over 90 degrees from the contact', function () {
  var n = (kind, o) =>
    P.distress(distressTrace(kind, 'nothing', 'recovered', Object.assign({ T: 40 }, o))).episodes;
  assert.equal(n('pinned', { bx: 131 }), 1, 'the objective 31 m away: over r + 10 = 30');
  assert.equal(n('pinned', { bx: 130 }), 0, 'exactly 30 m: not over');
  assert.equal(n('surrounded', { arc: 210 }), 1);
  assert.equal(n('surrounded', { arc: 180 }), 0, 'a half circle is not surrounded');
  var route = deg => {
    var rad = (deg * Math.PI) / 180;
    var d = P.distress(
      distressTrace('pinned', 'nothing', 'recovered', {
        T: 40,
        dContact: 80, // far enough that its own contact does not block the way out
        safe: [100 + 300 * Math.cos(rad), 300 * Math.sin(rad)]
      })
    );
    return d.by['pinned, route out'] ? 'route' : d.by['pinned, no route'] ? 'none' : 'no episode';
  };
  assert.equal(route(100), 'route', 'the safe point 100 degrees from the contact');
  assert.equal(route(80), 'none', '80 degrees: not away from it');
  assert.equal(route(60), 'none');
});
test('P5 distress: a report 20 s old counts, one 25 s old does not', function () {
  var n = age => P.distress(distressTrace('pinned', 'nothing', 'recovered', { T: 40, age: age })).episodes;
  assert.equal(n(20), 1);
  assert.equal(n(25), 0);
});
test('P5 distress: a silence of 25 s keeps one episode; one of 80 s ends it and starts another', function () {
  var run = (from, to) => {
    var tr = distressTrace('pinned', 'nothing', 'recovered', { T: 160 });
    tr.samples.forEach(function (smp) {
      if (smp.t >= from && smp.t <= to) smp.px.f[0].reps['us-s0'][5] = null;
    });
    return P.distress(tr).episodes;
  };
  assert.equal(run(1000, 1000), 1, 'unbroken');
  assert.equal(run(45, 65), 1, 'silent 45 to 65: a 25 s gap');
  assert.equal(run(45, 120), 2, 'silent 45 to 120: an 80 s gap');
});
test('P7 morale: stress 0.8 is an episode, 0.6 is not', function () {
  var mk = st =>
    trace({
      T: 100,
      squads: SQ,
      reps: (t, side) => (side === 0 ? { 'us-s0': [1, 1, st, 0, 0, null, 'B', null] } : {}),
      orders: (t, side) => (side === 0 ? [['us-s0', 'main effort', 'B', 'assault']] : [])
    });
  assert.equal(P.morale(mk(0.8)).highStressEpisodes, 1);
  assert.equal(P.morale(mk(0.79)).highStressEpisodes, 0);
  assert.equal(P.morale(mk(0.6)).highStressEpisodes, 0);
});
test('P3 R/A: the respawn-on bar is half the baseline rate, the respawn-off bar is the baseline rate', function () {
  var a = good();
  a.conc.reinforce = 6; // 6/20 = 0.30 against the baseline 8/20 = 0.40: under it, over half of it
  var on = P.rules(baseline(), a, CTX({ axisLedger: true }, 'on')),
    off = P.rules(baseline(), a, CTX({ axisLedger: true }, 'off'));
  assert.equal(verdict(on, 'conc.RA'), P.FAIL);
  assert.equal(verdict(off, 'conc.RA'), P.PASS);
  a.conc.reinforce = 4; // 0.20: half of the baseline
  assert.equal(verdict(P.rules(baseline(), a, CTX({ axisLedger: true }, 'on')), 'conc.RA'), P.PASS);
});
test('aggregate: the report-age histogram adds bucket by bucket across battles; lists join', function () {
  var one = P.analyse(
    trace({
      T: 5,
      squads: SQ,
      reps: (t, s) => (s === 0 ? { 'us-s0': [3, 1, 0, 0, 0, null, 'B', null] } : {})
    })
  );
  var A = P.aggregate([one, one, one]);
  assert.equal(A.know.ageHist.length, 5);
  assert.deepEqual(
    A.know.ageHist,
    one.know.ageHist.map(v => 3 * v)
  );
  var mk = lat => ({ ...one, timing: { ...one.timing, latencies: lat } });
  assert.deepEqual(P.aggregate([mk([1]), mk([2, 3])]).timing.latencies, [1, 2, 3]);
});
test('P2: a ratio of 2.5 is attacking strength; an alternative 3 times as far is not comparable, one 1.5 times as far is', function () {
  var run = (b, a, ax) => {
    var r = P.strength(strengthTrace(b, a, ax));
    OBJ[0].x = 0;
    return r.attacksStrength;
  };
  assert.equal(run(10, 4), 1, 'ten against four: 2.5 times, 6 more');
  assert.equal(run(10, 2, -200), 0, 'an alternative 300 m away against 100 m: 3 times as far');
  assert.equal(run(10, 2, -50), 1, 'an alternative 150 m away against 100 m: 1.5 times: comparable');
});
test('P5 long stall: two bad windows are not long; three are', function () {
  var mk = n =>
    Array.from({ length: n }, (_, i) => ({
      side: 0,
      obj: 'A',
      t0: i * 30,
      status: 'stalled',
      men: 4,
      lost: 1
    }));
  assert.equal(P.preserve(trace({ T: 5, squads: SQ }), mk(2)).longEpisodes, 0);
  assert.equal(P.preserve(trace({ T: 5, squads: SQ }), mk(3)).longEpisodes, 1);
});
test("P5 distress: the general's answer in the next 30 s, and what happens to the squad in 90 s", function () {
  var n = resp => P.distress(distressTrace('overrun', resp, 'recovered'));
  assert.equal(n('nothing').nothing, 1);
  assert.equal(n('reinforced').reinforced, 1);
  assert.equal(n('relieved').relieved, 1);
  assert.equal(n('withdraw').withdraw, 1);
  assert.equal(n('reinforced').nothing, 0);
  var out = after => P.distress(distressTrace('overrun', 'nothing', after)).by['overrun, route out'];
  assert.equal(out('destroyed').destroyed, 1, 'one man left on his feet');
  assert.equal(out('recovered').destroyed, 0);
  assert.equal(out('destroyed').lost, 2);
  assert.equal(P.distress(distressTrace('overrun', 'nothing', 'destroyed')).lost90, 2);
});

// ---------------- P6 .. P8 ----------------
test('P6 terrain: a scorer term named cover, terrain or concealment is seen; the sheltered share is carried', function () {
  assert.equal(P.terrain(trace({ T: 5, squads: SQ, termKeys: ['obj', 'value', 'threat'] })).coverTerm, 0);
  assert.equal(P.terrain(trace({ T: 5, squads: SQ, termKeys: ['obj', 'cover'] })).coverTerm, 1);
  assert.equal(P.terrain(trace({ T: 5, squads: SQ, rates: { shelteredInContact: 0.7 } })).sheltered, 0.7);
});
test('P7 morale: a squad at stress 0.8 is an episode, acted on when its order changes within 30 s; decisions citing stress are counted', function () {
  var mk = changeAt =>
    trace({
      T: 100,
      squads: SQ,
      reps: (t, side) => (side === 0 ? { 'us-s0': [1, 1, 0.85, 0, 0, null, 'B', null] } : {}),
      orders: (t, side) =>
        side === 0 ? [['us-s0', 'main effort', t >= changeAt ? 'A' : 'B', 'assault']] : [],
      events: [{ t: 3, side: 0, action: 'plan', why: 'main effort shaken: stress 0.8', ages: {} }]
    });
  var a = P.morale(mk(20)),
    b = P.morale(mk(999));
  assert.deepEqual([a.highStressEpisodes, a.highStressActed], [1, 1]);
  assert.deepEqual([b.highStressEpisodes, b.highStressActed], [1, 0]);
  assert.equal(a.stressCited, 1);
});
test('P8 logistics: a fresh squad is timed to its first assault order and to contact; one never ordered is unassigned', function () {
  var tr = trace({
    T: 100,
    squads: SQ,
    orders: (t, s) =>
      s === 0
        ? [['us-s0', 'main effort', 'B', 'assault']].concat(
            t >= 50 ? [['us-r1', 'supporting', 'B', 'assault']] : []
          )
        : [],
    contact: (sq, t) => sq === 'us-r1' && t >= 70,
    reinforce: {
      log: [
        { t: 40, side: 'us', squad: 'us-r1', at: 'start line' },
        { t: 45, side: 'us', squad: 'us-s1', at: 'start line' }
      ],
      pool: { us: 8, ge: 4 }
    }
  });
  var l = P.logistics(tr);
  assert.equal(l.arrivals, 2);
  assert.deepEqual(l.toAssault, [10]);
  assert.deepEqual(l.toContact, [30]);
  assert.equal(l.unassigned, 1);
  assert.equal(l.poolEnd, 12);
});

// ---------------- the rules: an arm that passes, one that must fail, a missing denominator that is pending ----------------
function zero() {
  return P.aggregate([P.analyse(trace({ T: 60, squads: SQ }))]);
}
function arm(patch) {
  var a = zero();
  patch(a);
  return a;
}
function verdict(rs, id) {
  var r = rs.filter(x => x.id === id)[0];
  assert.ok(r, 'no rule ' + id);
  return r.status;
}
var CTX = (opts, respawn) => ({
  opts: opts || {},
  scan: { violations: [], reads: { 'rt.t': 1 } },
  params: PARAMS,
  respawn: respawn || 'off',
  reset: { leaks: [], other: [] }
});
function baseline() {
  return arm(function (a) {
    a.momentum.windows = 100;
    a.momentum.captures = 10;
    a.know.ageHist = [90, 5, 3, 2, 0];
    a.know.decisions = 5;
    a.strength.commits = 10;
    a.strength.attacksStrength = 2;
    a.conc.trickle = 3;
    a.conc.alloc = 20;
    a.conc.reinforce = 8;
    a.timing.stallsLong = 10;
    a.timing.latencies = [40, 50, 60, 200, 300];
    a.timing.reversals = 1;
    a.preserve = {
      episodes: 100,
      longEpisodes: 10,
      axisWindows: 400,
      badWindows: 120,
      lostLong: 100,
      manMinLong: 1000,
      longMin: 50,
      battleMin: 180
    };
    a.distress = {
      episodes: 96,
      nothing: 63,
      lost90: 119,
      by: { 'overrun, no route': { n: 18, destroyed: 13 } }
    };
    a.terrain = { sheltered: [0.6, 0.6], coverTerm: 0 };
    a.logistics = { arrivals: 10, toAssault: [3], toContact: [20], unassigned: 3, poolEnd: 5 };
    a.shifts = { shifts: 6, toDefence: 1, observable: 5, productive: 3 };
    a.posture = {
      episodes: 20,
      manSamples: 1000,
      attackSamples: 300,
      shelteredSamples: 400,
      rounds: 100,
      manMin: 80,
      closed: 6,
      closeMetres: -50,
      reportSamples: 200,
      reportFresh: 190
    };
    a.mobility = {
      speedHist: [0, 0, 0, 0, 0, 0, 40, 10, 0, 0, 0, 0, 0, 0, 0, 0],
      orderChanges: 20,
      squadBattles: 20
    };
  });
}
function good() {
  var a = baseline();
  a.timing.latencies = [40, 50, 60, 70, 80, 85, 90, 200, 300, 400];
  a.preserve = {
    episodes: 100,
    longEpisodes: 6,
    axisWindows: 400,
    badWindows: 80,
    lostLong: 40,
    manMinLong: 700,
    longMin: 30,
    battleMin: 180
  };
  a.conc.trickle = 2;
  a.conc.reinforce = 3;
  a.timing.release = {
    n: 4,
    legal: 4,
    illegal: 0,
    unnamedPlug: 0,
    backstop: 0,
    heldUp: 0,
    below60: 0,
    counter: 0,
    other: 0
  };
  a.momentum.captures = 12;
  a.know.epochChecks = 50;
  a.shifts = { shifts: 8, toDefence: 1, observable: 6, productive: 5 };
  return a;
}
var HARD = [
  ['know.coverage', a => (a.momentum.windows = 40)],
  ['know.coverage', a => (a.momentum.blind = 5)],
  ['know.blind', a => (a.know.blindDecisions = 1)],
  ['strength.attack', a => (a.strength.attacksStrength = 6)],
  ['conc.oneMain', a => (a.conc.mainSplit = 1)],
  ['conc.trickle', a => (a.conc.trickle = 4)],
  ['conc.RA', a => (a.conc.reinforce = 12)],
  ['time.latency', a => (a.timing.latencies = [200])],
  ['time.release', a => (a.timing.release.illegal = 1)],
  ['time.untraced', a => (a.timing.untracedReversals = 1)],
  ['time.dwell', a => (a.timing.dwellBreaks = 1)],
  ['time.flips', a => (a.timing.reversals = 4)],
  ['preserve.E', a => (a.preserve.longEpisodes = 13)],
  ['preserve.D', a => (a.preserve.badWindows = 140)],
  ['preserve.L', a => (a.preserve.lostLong = 120)],
  ['preserve.captures', a => (a.momentum.captures = 8)],
  ['preserve.T', a => (a.preserve.longMin = 60)],
  ['know.epoch', a => (a.know.earlyJudged = 2)],
  ['prod.shift', a => (a.shifts.productive = 2)],
  ['posture.report', a => (a.posture.reportFresh = 150)],
  ['mobility.claim', a => ((a.conc.arriveClaimed = [40, 50]), (a.conc.arriveActual = [100, 120]))]
];
test('rules: a good arm passes every hard rule it can be judged on (and the rest are PENDING, not PASS)', function () {
  var rs = P.rules(baseline(), good(), CTX({ axisLedger: true }));
  rs.filter(r => r.cls === 'hard').forEach(r => assert.notEqual(r.status, P.FAIL, r.id + ': ' + r.detail));
  assert.equal(verdict(rs, 'preserve.E'), P.PASS);
  assert.equal(verdict(rs, 'time.release'), P.PASS);
  assert.equal(verdict(rs, 'conc.relief'), P.PENDING, 'no relief slice in this arm');
  assert.equal(verdict(rs, 'relief.2'), P.PENDING);
  assert.equal(verdict(rs, 'feint.todo'), P.PENDING);
});
HARD.forEach(function (h) {
  test(
    'rules: a broken arm FAILs ' + h[0] + ' (' + String(h[1]).replace(/\s+/g, ' ').slice(0, 60) + ')',
    function () {
      var a = good();
      h[1](a);
      var rs = P.rules(baseline(), a, CTX({ axisLedger: true }, 'on'));
      assert.equal(verdict(rs, h[0]), P.FAIL, rs.filter(r => r.id === h[0])[0].detail);
    }
  );
});
test('rules: reset leaks fail the arm; no reset measurement is PENDING', function () {
  var c = CTX({ axisLedger: true });
  c.reset = { leaks: ['ledgers'], other: [] };
  var rs = P.rules(baseline(), good(), c);
  assert.equal(verdict(rs, 'reset.leaks'), P.FAIL);
  assert.ok(/rt\.ledgers/.test(rs.filter(r => r.id === 'reset.leaks')[0].detail));
  c.reset = null;
  assert.equal(verdict(P.rules(baseline(), good(), c), 'reset.leaks'), P.PENDING);
});
test('rules: the posture bars: attack, shelter, closing and fire are advisory FAILs when worse than baseline; too few episodes is PENDING', function () {
  var worse = patch => {
    var a = good();
    a.posture = Object.assign({}, baseline().posture);
    patch(a.posture);
    return P.rules(baseline(), a, CTX({ distressRelief: true, axisLedger: true }));
  };
  assert.equal(
    verdict(
      worse(p => (p.attackSamples = 400)),
      'posture.attack'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      worse(p => (p.attackSamples = 310)),
      'posture.attack'
    ),
    P.PASS,
    'inside the 0.02 slack'
  );
  assert.equal(
    verdict(
      worse(p => (p.shelteredSamples = 300)),
      'posture.shelter'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      worse(p => (p.closed = 9)),
      'posture.close'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      worse(p => (p.rounds = 150)),
      'posture.fire'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      worse(p => (p.episodes = 5)),
      'posture.report'
    ),
    P.PENDING,
    'fewer than 8 episodes'
  );
  assert.equal(
    verdict(
      worse(p => (p.episodes = 5)),
      'posture.attack'
    ),
    P.PENDING
  );
  assert.equal(
    verdict(
      worse(p => (p.reportFresh = 179)),
      'posture.report'
    ),
    P.FAIL,
    '179 of 200 is under 90%'
  );
  assert.equal(
    verdict(
      worse(p => (p.reportFresh = 180)),
      'posture.report'
    ),
    P.PASS
  );
});
test('rules: a shift productivity needs 4 observable shifts: fewer is PENDING', function () {
  var a = good();
  a.shifts = { shifts: 3, toDefence: 0, observable: 3, productive: 0 };
  assert.equal(verdict(P.rules(baseline(), a, CTX({ axisLedger: true })), 'prod.shift'), P.PENDING);
  a.shifts = { shifts: 4, toDefence: 0, observable: 4, productive: 1 };
  assert.equal(verdict(P.rules(baseline(), a, CTX({ axisLedger: true })), 'prod.shift'), P.FAIL);
  a.shifts = { shifts: 4, toDefence: 0, observable: 4, productive: 2 };
  assert.equal(
    verdict(P.rules(baseline(), a, CTX({ axisLedger: true })), 'prod.shift'),
    P.PASS,
    '2 of 4 is 50%'
  );
});
test('aggregate: the foot-speed histogram adds bucket by bucket', function () {
  var one = P.analyse(trace({ T: 100, squads: SQ, pos: (sq, t) => [1.3 * t, 0] }));
  var A = P.aggregate([one, one]);
  assert.equal(A.mobility.speedHist.length, one.mobility.speedHist.length);
  assert.deepEqual(
    A.mobility.speedHist,
    one.mobility.speedHist.map(v => 2 * v)
  );
  assert.ok(A.mobility.speedHist.some(v => v > 0));
});
test('rules: reliefs that arrive are held to 70%; no relief sent is PENDING, with the pull-backs and holds in the detail', function () {
  var c = CTX({ distressRelief: true, axisLedger: true });
  var a = good();
  assert.equal(verdict(P.rules(baseline(), a, c), 'conc.reliefArrive'), P.PENDING);
  a.conc.reliefs = 10;
  a.conc.reliefArrived = 7;
  assert.equal(verdict(P.rules(baseline(), a, c), 'conc.reliefArrive'), P.PASS);
  a.conc.reliefArrived = 6;
  assert.equal(verdict(P.rules(baseline(), a, c), 'conc.reliefArrive'), P.FAIL);
  assert.equal(
    verdict(P.rules(baseline(), good(), CTX({})), 'conc.reliefArrive'),
    P.PENDING,
    'slice not in the arm'
  );
});
test('rules: a relief that takes twice the time it claimed fails; one on time passes; the foot speed is in the detail', function () {
  var a = good();
  a.conc.arriveClaimed = [40, 60];
  a.conc.arriveActual = [44, 66];
  var rs = P.rules(baseline(), a, CTX({ distressRelief: true }));
  assert.equal(verdict(rs, 'mobility.claim'), P.PASS);
  assert.ok(/m\/s on foot/.test(rs.filter(r => r.id === 'mobility.claim')[0].detail));
});
test('rules: more order changes than baseline + 1 a squad is an advisory FAIL for Ivan to call', function () {
  var a = good();
  a.mobility = Object.assign({}, baseline().mobility, { orderChanges: 60 });
  assert.equal(verdict(P.rules(baseline(), a, CTX({})), 'autonomy.churn'), P.FAIL);
  a.mobility.orderChanges = 40;
  assert.equal(verdict(P.rules(baseline(), a, CTX({})), 'autonomy.churn'), P.PASS);
});
test('rules: every rule belongs to a slice, G1 first in the report', function () {
  var rs = P.rules(baseline(), good(), CTX({ axisLedger: true }));
  rs.forEach(r => assert.ok(/^G\d+$/.test(r.slice), r.id + ' has no slice'));
  assert.equal(P.sliceOf('know.epoch'), 'G1');
  assert.equal(P.sliceOf('reset.leaks'), 'G1');
  assert.equal(P.sliceOf('relief.3'), 'G2');
  assert.equal(P.sliceOf('posture.report'), 'G2');
  assert.equal(P.sliceOf('mobility.claim'), 'G2');
  assert.equal(P.sliceOf('strength.attack'), 'G4');
});
test('static: a new require in the force tactics is a violation', function () {
  assert.deepEqual(P.staticScan(null, "var C = require('../core/tactics.js');").violations, []);
  assert.deepEqual(P.staticScan(null, "var W = require('../../world.js');").violations, [
    'require ../../world.js'
  ]);
});
test('rules: the static scan fails the arm when it reads the truth', function () {
  var c = CTX({});
  c.scan = P.staticScan(null, SRC_OK + 'var h = rt.i.hp[j];');
  assert.equal(verdict(P.rules(baseline(), good(), c), 'know.beliefsOnly'), P.FAIL);
});
test('rules: a missing denominator is PENDING, never a pass', function () {
  var b = baseline();
  var a = good();
  a.strength.commits = 1;
  a.conc.alloc = 1;
  a.timing.stallsLong = 0;
  a.know.decisions = 0;
  var rs = P.rules(b, a, CTX({ axisLedger: true }));
  ['strength.attack', 'conc.RA', 'time.latency', 'know.blind'].forEach(id =>
    assert.equal(verdict(rs, id), P.PENDING, id)
  );
  var b0 = baseline();
  b0.preserve.longEpisodes = 0;
  b0.preserve.badWindows = 0;
  b0.preserve.lostLong = 0;
  assert.equal(
    verdict(P.rules(b0, good(), CTX({})), 'preserve.E'),
    P.PENDING,
    'no baseline long stalls to compare with'
  );
});
test('rules: reserve releases are judged only for an arm with the ledger; the relief bars only for the relief slice', function () {
  var a = good();
  a.timing.release.illegal = 3;
  assert.equal(
    verdict(P.rules(baseline(), a, CTX({})), 'time.release'),
    P.PENDING,
    'flag off: pending, with the count in the detail'
  );
  assert.equal(verdict(P.rules(baseline(), a, CTX({ axisLedger: true })), 'time.release'), P.FAIL);
});
test("rules: the relief slice is held to Opus's bars (nothing <= 30%, overrun no route destroyed <= half, overrun route <= 4, men lost <= 0.8x)", function () {
  var relief = function (patch) {
    var a = good();
    a.distress = {
      episodes: 100,
      nothing: 20,
      lost90: 80,
      by: { 'overrun, no route': { n: 18, destroyed: 6 }, 'overrun, route out': { n: 10, destroyed: 3 } }
    };
    patch(a.distress);
    return P.rules(baseline(), a, CTX({ axisLedger: true, distressRelief: true }));
  };
  var ok = relief(() => {});
  ['relief.2', 'relief.3', 'relief.4', 'relief.5'].forEach(id => assert.equal(verdict(ok, id), P.PASS, id));
  assert.equal(
    verdict(
      relief(d => (d.nothing = 31)),
      'relief.2'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      relief(d => (d.by['overrun, no route'].destroyed = 7)),
      'relief.3'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      relief(d => (d.by['overrun, route out'].destroyed = 5)),
      'relief.4'
    ),
    P.FAIL
  );
  assert.equal(
    verdict(
      relief(d => (d.lost90 = 96)),
      'relief.5'
    ),
    P.FAIL,
    '96 > 0.8 x 119 = 95'
  );
  var noTrace = good();
  assert.equal(
    verdict(P.rules(baseline(), noTrace, CTX({ distressRelief: true })), 'conc.relief'),
    P.PENDING,
    'flag on, no relief trace: pending'
  );
  var bad = good();
  bad.conc.reliefs = 3;
  bad.conc.reliefIntoBad = 1;
  assert.equal(verdict(P.rules(baseline(), bad, CTX({ distressRelief: true })), 'conc.relief'), P.FAIL);
  bad.conc.reliefIntoBad = 0;
  assert.equal(verdict(P.rules(baseline(), bad, CTX({ distressRelief: true })), 'conc.relief'), P.PASS);
});

// ---------------- command line ----------------
test('CLI: invalid --jobs counts cannot exit successfully without running a battle', function () {
  var cli = path.join(dir, 'principles-census-cli.js');
  ['0', 'nope', '-2'].forEach(function (jobs) {
    var r = cp.spawnSync(process.execPath, [cli, '--jobs', jobs, '--only', 'meeting-3'], {
      encoding: 'utf8'
    });
    assert.notStrictEqual(r.status, 0, '--jobs ' + jobs + ' must not exit 0');
    assert.ok(/positive integer/.test(r.stderr), '--jobs ' + jobs + ' explains the refusal: ' + r.stderr);
  });
});

// ---------------- on a real battle ----------------
test('the observers change nothing, and a second run records the same trace (meeting 3, respawn on, 60 s)', function () {
  var World = require(path.join(root, 'braid', 'world.js'));
  var opts = { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, respawn: true, duration: 60 };
  var bare = World.createBattle(opts);
  while (!bare.ended && bare.time < 60) bare.step();
  var seen = P.record(opts, 60);
  var again = P.record(opts, 60);
  assert.deepEqual(
    seen.end.summary,
    M.digest(bare.summary()),
    'the observed battle ends as the unobserved one'
  );
  assert.deepEqual(seen.samples, again.samples);
  assert.deepEqual(seen.events, again.events);
  assert.ok(seen.samples[0].px.f.length === 2 && seen.samples[0].px.truth.A, 'the extra observers recorded');
  var r = P.analyse(seen);
  assert.ok(r.know.ageHist.reduce((a, b) => a + b, 0) > 0, 'report ages were read');
  assert.equal(r.momentum.blind, 0);
});

var failed = 0;
tests.forEach(function (t) {
  if (process.env.PRINCIPLES_CHECK_NO_BATTLE && /real battle|observers change nothing/.test(t[0])) return; // the mutation runner: no battle in the analyser's logic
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
if (failed) {
  console.error(failed + ' of ' + tests.length + ' failed');
  process.exit(1);
}
console.log(
  'principles census: ' +
    tests.length +
    " checks: each principle's measure on a right and a broken trace, each hard rule on a passing and a failing arm, pending on a missing denominator, observer-only and repeatable on a real battle, the beliefs-only ratchet on this checkout"
);
