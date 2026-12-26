#!/usr/bin/env node
/* The generals momentum census's own check (scripts/braid-handoff/census/generals/momentum-census.js), fast enough for CI.
 *
 * Every rule is tried on a hand-made trace at its boundary, so a change to a threshold or a response rule fails here
 * (momentum-census-mutants.cjs makes those changes and confirms each one does):
 *   windows   gaining at 15 m (not 14.9), taken counts as gaining; bleeding at 2 men (not 1); stalled needs contact and under 5 m
 *   long      3 windows in a row, one axis (not 2; not across a gaining window)
 *   response  nothing / reinforce / shift / reinforce and shift / abandon, fresh respawn squads, a wiped-out squad is not a departure
 *   gate      each rule form on its boundary
 * and on one real battle (90 s): the observer changes nothing, and a second run records the same trace.
 */
'use strict';
var assert = require('assert');
var path = require('path');
var cp = require('child_process');
var M = require(
  path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals', 'momentum-census.js')
);

var OBJ = [
  { id: 'A', x: 0, z: 0, r: 20 },
  { id: 'B', x: 200, z: 0, r: 20 }
];

/* A trace of squads 'us-s0' (3 men) and 'us-s1' (3 men) and, for the fresh-squad cases, 'us-r1' (2 men).
   spec.T: seconds. spec.dist(t, id): metres from B. spec.state(t, id): 2 up, 1 down, 0 dead. spec.contact(t): in contact.
   spec.orders(t): [[squad, role, obj, posture]] for side 0. spec.owners(t): {A, B}. spec.focus(t). */
function trace(spec) {
  var roster = {},
    ids = [];
  [
    ['us-s0', 3],
    ['us-s1', 3],
    ['us-r1', 2]
  ].forEach(function (s) {
    for (var k = 0; k < s[1]; k++) {
      var id = s[0] + '-' + k;
      roster[id] = [s[0], 0];
      ids.push(id);
    }
  });
  var samples = [];
  for (var t = 0; t <= spec.T; t += 5) {
    var men = {};
    ids.forEach(function (id) {
      if (id.indexOf('us-r1') === 0 && t < (spec.r1At == null ? 55 : spec.r1At)) return; // a respawn squad: not there at the start
      var d = spec.dist ? spec.dist(t, id) : 150;
      var st = spec.state ? spec.state(t, id) : 2;
      men[id] = [200 - d, 0, st, spec.contact ? (spec.contact(t) ? 1 : 0) : 1];
    });
    samples.push({
      t: t,
      owners: spec.owners ? spec.owners(t) : { A: 'neutral', B: 'neutral' },
      men: men,
      gens: [
        {
          side: 0,
          focus: spec.focus ? spec.focus(t) : 'B',
          main: 'B',
          rev: 0,
          orders: spec.orders
            ? spec.orders(t)
            : [
                ['us-s0', 'main effort', 'B', 'assault'],
                ['us-s1', 'supporting', 'B', 'assault']
              ]
        }
      ]
    });
  }
  return {
    seconds: spec.T,
    sample: 5,
    objectives: OBJ,
    roster: roster,
    samples: samples,
    end: { time: spec.T, ended: false, winner: null, summary: { culminations: 0, captures: 0 } }
  };
}

function first(tr) {
  return M.analyse(tr);
}
/* The windows of one trace: verdict, response. */
function windowsOf(tr) {
  return M.windows(tr);
}

var tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

// ---- the window's verdict, at each boundary ----
function statusWith(over) {
  var spec = Object.assign(
    {
      T: 30,
      dist: function (t) {
        return 150 - Math.min(t, 30) * 0;
      }
    },
    over
  );
  return windowsOf(trace(spec)).filter(function (x) {
    return x.obj === 'B' && x.t0 === 0;
  })[0].status;
}
test('gaining at 15 m, not at 14.9 m', function () {
  assert.equal(
    statusWith({
      dist: function (t) {
        return 150 - (t / 30) * 15;
      }
    }),
    'gaining'
  );
  assert.notEqual(
    statusWith({
      dist: function (t) {
        return 150 - (t / 30) * 14.9;
      }
    }),
    'gaining'
  );
});
test('stalled: under 5 m and in contact; 5 m is slow; no contact is slow', function () {
  assert.equal(
    statusWith({
      dist: function (t) {
        return 150 - (t / 30) * 4.9;
      }
    }),
    'stalled'
  );
  assert.equal(
    statusWith({
      dist: function (t) {
        return 150 - (t / 30) * 5;
      }
    }),
    'slow'
  );
  assert.equal(
    statusWith({
      contact: function () {
        return false;
      }
    }),
    'slow'
  );
});
test('bleeding at 2 men down or dead, not 1; the survivors alone give the ground', function () {
  var down = function (n, dead) {
    return function (t, id) {
      var k = ['us-s0-0', 'us-s0-1', 'us-s0-2'].indexOf(id);
      return t >= 30 && k >= 0 && k < n ? (dead ? 0 : 1) : 2;
    };
  };
  assert.equal(statusWith({ state: down(2, false) }), 'bleeding');
  assert.equal(statusWith({ state: down(2, true) }), 'bleeding');
  assert.equal(statusWith({ state: down(1, false) }), 'stalled');
  // 2 men lost but the survivors gained 15 m: gaining, not bleeding.
  assert.equal(
    statusWith({
      state: down(2, false),
      dist: function (t) {
        return 150 - (t / 30) * 15;
      }
    }),
    'gaining'
  );
});
test('the objective taken inside the window is gaining, however little ground', function () {
  assert.equal(
    statusWith({
      owners: function (t) {
        return { A: 'neutral', B: t >= 30 ? 'us' : 'neutral' };
      }
    }),
    'gaining'
  );
});
test('only the men on their feet at the start count (a man already down is not lost again)', function () {
  assert.equal(
    statusWith({
      state: function (t, id) {
        return id === 'us-s0-0' || id === 'us-s0-1' ? 1 : 2;
      }
    }),
    'stalled'
  );
});
test('an axis is a squad ordered to assault; a squad defending is no axis', function () {
  var tr = trace({
    T: 30,
    orders: function () {
      return [['us-s0', 'garrison', 'B', 'defend']];
    }
  });
  assert.equal(windowsOf(tr).length, 0);
});

// ---- long stalls ----
function statuses(pattern) {
  // One window per character: g gaining, s stalled, b bleeding. Distance and deaths follow the pattern.
  var T = pattern.length * 30;
  var d = 150,
    dists = [150];
  pattern.split('').forEach(function (c) {
    d -= c === 'g' ? 20 : 0;
    dists.push(d);
  });
  var lost = {};
  pattern.split('').forEach(function (c, k) {
    if (c === 'b') lost[(k + 1) * 30] = true; // two men go down at the end of this window
  });
  var downed = 0;
  return trace({
    T: T,
    dist: function (t) {
      var k = Math.floor(t / 30),
        f = (t - k * 30) / 30;
      return k >= pattern.length ? dists[pattern.length] : dists[k] + (dists[k + 1] - dists[k]) * f;
    },
    state: function (t, id) {
      var n = 0;
      Object.keys(lost).forEach(function (k) {
        if (+k <= t) n++;
      });
      // squad s0's men go down, two per bleeding window, in order
      var order = ['us-s0-0', 'us-s0-1', 'us-s0-2', 'us-s1-0', 'us-s1-1', 'us-s1-2'];
      return order.indexOf(id) < n * 2 && order.indexOf(id) >= 0 ? 0 : 2;
    }
  });
}
function longsOf(pattern) {
  return first(statuses(pattern)).longs;
}
test('a long stall is 3 stalled or bleeding windows in a row on one axis', function () {
  assert.equal(longsOf('sss').length, 1);
  assert.equal(longsOf('sss')[0].windows, 3);
  assert.equal(longsOf('ss').length, 0);
  assert.equal(longsOf('sbs').length, 1);
  assert.equal(longsOf('ssgss').length, 0, 'a gaining window breaks the run');
  assert.equal(longsOf('ssssg')[0].windows, 4);
  assert.equal(longsOf('sssgsss').length, 2);
});
test('a long stall is the main effort when any of its windows had the main effort on it', function () {
  assert.equal(longsOf('sss')[0].main, true);
});
test('men lost in a long stall are those of its windows', function () {
  var l = longsOf('bsb');
  assert.equal(l.length, 1);
  assert.equal(l[0].lost, 4);
});

// ---- the response, in the 30 s after a stalled window ----
function responseWith(ordersAfter, extra) {
  // Windows 0-30 stalled; the response is the orders at 60 against those at 30.
  var before = [
    ['us-s0', 'main effort', 'B', 'assault'],
    ['us-s1', 'supporting', 'B', 'assault']
  ];
  var tr = trace(
    Object.assign(
      {
        T: 90,
        orders: function (t) {
          return t < 60 ? before : ordersAfter;
        }
      },
      extra || {}
    )
  );
  return windowsOf(tr).filter(function (x) {
    return x.obj === 'B' && x.t0 === 0;
  })[0];
}
test('nothing: the same squads', function () {
  assert.equal(
    responseWith([
      ['us-s0', 'main effort', 'B', 'assault'],
      ['us-s1', 'supporting', 'B', 'assault']
    ]).response.kind,
    'nothing'
  );
});
test('reinforce: a squad added; a fresh one is a respawn squad that held no order before', function () {
  var r = responseWith([
    ['us-s0', 'main effort', 'B', 'assault'],
    ['us-s1', 'supporting', 'B', 'assault'],
    ['us-r1', 'main effort', 'B', 'assault']
  ]).response;
  assert.equal(r.kind, 'reinforce');
  assert.deepEqual(r.added, ['us-r1']);
  assert.deepEqual(r.fresh, ['us-r1']);
});
test('reinforce with a squad that was in the battle at its start is not fresh', function () {
  var tr = trace({
    T: 90,
    orders: function (t) {
      return t < 60
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault']
          ]
        : [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'main effort', 'B', 'assault']
          ];
    }
  });
  var r = windowsOf(tr).filter(function (x) {
    return x.obj === 'B' && x.t0 === 0;
  })[0].response;
  assert.equal(r.kind, 'reinforce');
  assert.deepEqual(r.fresh, []);
});
test('shift: a squad leaves for an assault elsewhere; where it went is recorded', function () {
  var r = responseWith([
    ['us-s0', 'main effort', 'B', 'assault'],
    ['us-s1', 'supporting', 'A', 'assault']
  ]).response;
  assert.equal(r.kind, 'shift');
  assert.deepEqual(r.shifted, ['us-s1']);
  assert.deepEqual(r.to, ['A']);
});
test('reinforce and shift', function () {
  var r = responseWith([
    ['us-s0', 'main effort', 'B', 'assault'],
    ['us-s1', 'supporting', 'A', 'assault'],
    ['us-r1', 'main effort', 'B', 'assault']
  ]).response;
  assert.equal(r.kind, 'reinforce and shift');
});
test('abandon: a squad leaves and is ordered to no assault', function () {
  var r = responseWith([
    ['us-s0', 'main effort', 'B', 'assault'],
    ['us-s1', 'garrison', 'A', 'defend']
  ]).response;
  assert.equal(r.kind, 'abandon');
});
test('a squad with no order at all (wiped out) did not leave', function () {
  var r = responseWith([['us-s0', 'main effort', 'B', 'assault']]).response;
  assert.equal(r.kind, 'nothing');
});
test('a window whose next 30 s the battle did not reach has no response', function () {
  var tr = trace({ T: 60 });
  assert.equal(
    windowsOf(tr).filter(function (x) {
      return x.obj === 'B' && x.t0 === 30;
    })[0].response,
    null
  );
});
test('a shift is to a gaining axis when that axis gained in the window just ended', function () {
  // Squad s1 works A and gains there (it walks 20 m toward A in 0-30 s); s0 stalls at B. At 60 s s0 goes to A.
  var tr = trace({
    T: 90,
    orders: function (t) {
      return t < 60
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault']
          ]
        : [
            ['us-s0', 'supporting', 'A', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault']
          ];
    },
    dist: function (t, id) {
      return id.indexOf('us-s1') === 0 ? 150 : 150;
    }
  });
  // s1's men are measured against A at x = 0: put them 20 m closer to A in the window.
  tr.samples.forEach(function (s) {
    Object.keys(s.men).forEach(function (id) {
      if (id.indexOf('us-s1') === 0) s.men[id][0] = 100 - Math.min(s.t, 30) * (20 / 30);
    });
  });
  var ws = windowsOf(tr);
  var a = ws.filter(function (x) {
      return x.obj === 'A' && x.t0 === 0;
    })[0],
    b = ws.filter(function (x) {
      return x.obj === 'B' && x.t0 === 0;
    })[0];
  assert.equal(a.status, 'gaining');
  assert.equal(b.response.kind, 'shift');
  assert.equal(b.response.toGaining, 1);
});

// ---- the summary ----
test('the summary counts reinforce-failure, fresh, shifts and gaining-reinforced from the main effort only', function () {
  var R = first(
    trace({
      T: 90,
      orders: function (t) {
        return t < 60
          ? [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'supporting', 'B', 'assault']
            ]
          : [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-s1', 'supporting', 'B', 'assault'],
              ['us-r1', 'main effort', 'B', 'assault']
            ];
      }
    })
  );
  assert.equal(R.reinforceFailure, 1);
  assert.equal(R.reinforceFresh, 1);
  assert.equal(R.response.reinforce, 1);
  assert.equal(R.response.nothing, 1, 'the window after the new squad arrived sees no change');
  assert.equal(R.response.unseen, 1, 'the last window has no 30 s after it');
  assert.equal(R.mainBad, 3);
});
test('a gaining axis not yet taken that gets more squads is reinforced success', function () {
  var R = first(
    trace({
      T: 90,
      dist: function (t) {
        return 150 - (Math.min(t, 30) / 30) * 20;
      },
      orders: function (t) {
        return t < 60
          ? [['us-s0', 'main effort', 'B', 'assault']]
          : [
              ['us-s0', 'main effort', 'B', 'assault'],
              ['us-r1', 'supporting', 'B', 'assault']
            ];
      }
    })
  );
  assert.equal(R.gainingOpen >= 1, true);
  assert.equal(R.gainingReinforced, 1);
});
test('the main effort changing A to B to A inside 90 s is a flip-flop; slower is not', function () {
  var f = function (a, b) {
    return first(
      trace({
        T: 120,
        focus: function (t) {
          return t < a ? 'A' : t < b ? 'B' : 'A';
        }
      })
    );
  };
  assert.equal(f(30, 60).flipFlops, 1);
  assert.equal(f(30, 60).focusChanges, 2);
  assert.equal(f(30, 130).flipFlops, 0);
  assert.equal(f(30, 130).focusChanges, 1);
  assert.equal(f(30, 120).flipFlops, 0);
});

// ---- the gate ----
test('gate rules: max, maxRatio (floored), maxAdd, minRatio (ceiled), min, each on its boundary', function () {
  var g = function (rule, b, a) {
    var base = { m: b },
      arm = { m: a };
    return M.gate(base, arm, [Object.assign({ name: 'r', metric: 'm' }, rule)])[0].ok;
  };
  assert.equal(g({ max: 5 }, 14, 5), true);
  assert.equal(g({ max: 5 }, 14, 6), false);
  assert.equal(g({ maxRatio: 0.67 }, 9, 6), true); // floor(6.03) = 6
  assert.equal(g({ maxRatio: 0.67 }, 9, 7), false);
  assert.equal(g({ maxAdd: 2 }, 3, 5), true);
  assert.equal(g({ maxAdd: 2 }, 3, 6), false);
  assert.equal(g({ minRatio: 0.9 }, 10, 9), true);
  assert.equal(g({ minRatio: 0.9 }, 10, 8), false);
  assert.equal(g({ minRatio: 1.0001 }, 7, 7), false, 'a rise is required');
  assert.equal(g({ minRatio: 1.0001 }, 7, 8), true);
  assert.equal(g({ min: 3 }, 0, 3), true);
  assert.equal(g({ min: 3 }, 0, 2), false);
});
test('the gate states its limit as a whole number of men (floored for a ceiling, ceiled for a floor)', function () {
  var lim = function (rule, b) {
    return M.gate({ m: b }, { m: b }, [Object.assign({ name: 'r', metric: 'm' }, rule)])[0].limit;
  };
  assert.equal(lim({ maxRatio: 0.67 }, 10), 6);
  assert.equal(lim({ minRatio: 0.9 }, 11), 10);
});
test('reinforce-failure is the main effort only: a supporting axis that stalls and is reinforced is not counted', function () {
  // s1 (supporting) works A and stalls there; at 60 s a squad is added to A. s0 (main effort) is gaining at B all along.
  var tr = trace({
    T: 90,
    orders: function (t) {
      return t < 60
        ? [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault']
          ]
        : [
            ['us-s0', 'main effort', 'B', 'assault'],
            ['us-s1', 'supporting', 'A', 'assault'],
            ['us-r1', 'supporting', 'A', 'assault']
          ];
    }
  });
  tr.samples.forEach(function (s) {
    Object.keys(s.men).forEach(function (id) {
      if (id.indexOf('us-s0') === 0) s.men[id][0] = 100 + Math.min(s.t, 90) * (20 / 30); // gains on B
      if (id.indexOf('us-s1') === 0 || id.indexOf('us-r1') === 0) s.men[id][0] = 0; // sits on A
    });
  });
  var R = first(tr);
  var a = windowsOf(tr).filter(function (x) {
    return x.obj === 'A' && x.t0 === 0;
  })[0];
  assert.equal(a.status, 'stalled');
  assert.equal(a.main, false);
  assert.equal(a.response.kind, 'reinforce');
  assert.equal(R.reinforceFailure, 0);
  assert.equal(R.mainBad, 0);
});
test('a general with no brief (intention off) makes the census blind, and the gate says so', function () {
  var tr = trace({ T: 60 });
  tr.samples.forEach(function (s) {
    s.gens = [null, null];
  });
  var R = first(tr);
  assert.equal(R.windows, 0);
  assert.equal(R.blind, tr.samples.length);
  assert.equal(first(trace({ T: 60 })).blind, 0);
  var g = M.gate({ blind: 0 }, { blind: R.blind }, [{ name: 'b', metric: 'blind', max: 0 }])[0];
  assert.equal(g.ok, false);
});
test('aggregate sums the battles and states the do-nothing share', function () {
  var one = first(trace({ T: 90 }));
  var A = M.aggregate([one, one]);
  assert.equal(A.battles, 2);
  assert.equal(A.mainBad, 2 * one.mainBad);
  assert.equal(A.doNothingPct, 100);
});

// ---- one real battle ----
test('the observer changes nothing, and a second run records the same trace (meeting 3, respawn on, 60 s)', function () {
  var World = require(path.join(__dirname, 'world.js'));
  var opts = { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, respawn: true, duration: 60 };
  var bare = World.createBattle(opts);
  while (!bare.ended && bare.time < 60) bare.step();
  var seen = M.record(opts, 60);
  var again = M.record(opts, 60);
  assert.deepEqual(
    seen.end.summary,
    M.digest(bare.summary()),
    'the observed battle ends as the unobserved one'
  );
  assert.deepEqual(seen.samples, again.samples, 'two runs, one trace');
  assert.ok(seen.samples.length >= 12, 'sampled every 5 s');
  assert.ok(seen.samples[0].gens.every(Boolean), 'the generals brief is read');
  assert.ok(
    seen.samples[0].gens.every(g => Array.isArray(g.held)),
    'each brief carries the objectives the general believes he holds, not just the true owners'
  );
  assert.ok(Object.keys(seen.roster).length >= 80);
  var R = M.analyse(seen);
  assert.ok(R.windows >= 2, 'the real trace has axis windows');
});

test('the command line fails instead of passing with nothing to do', function () {
  var cli = path.join(
      __dirname,
      '..',
      'scripts',
      'braid-handoff',
      'census',
      'generals',
      'momentum-census.js'
    ),
    baseline = path.join(
      __dirname,
      '..',
      'scripts',
      'braid-handoff',
      'census',
      'generals',
      'momentum-baseline.json'
    );
  function run(args) {
    return cp.spawnSync(process.execPath, [cli].concat(args), { encoding: 'utf8', timeout: 20000 });
  }
  var empty = run(['--only', 'no-such-case']);
  assert.notEqual(empty.status, 0, 'an unknown --only selects no battles');
  assert.ok(/no battles/.test(empty.stderr), 'and says why');
  var zero = run(['--jobs', '0', '--only', 'meeting-3']);
  assert.notEqual(zero.status, 0, '--jobs 0 runs no battles');
  assert.ok(/positive/.test(zero.stderr), 'and says why');
  var missing = run(['--compare', baseline, baseline, '--arm-b', 'no-such-arm']);
  assert.notEqual(missing.status, 0, 'an unknown --arm-b compares no arm');
  assert.ok(/no arm/.test(missing.stderr), 'and says why');
});

var failed = 0;
tests.forEach(function (t) {
  try {
    t[1]();
  } catch (e) {
    failed++;
    console.error('FAIL ' + t[0] + '\n  ' + String(e.message).split('\n').join('\n  '));
  }
});
if (failed) {
  console.error(failed + ' of ' + tests.length + ' failed');
  process.exit(1);
}
console.log(
  'momentum census: ' +
    tests.length +
    ' checks: window verdicts at their boundaries, long stalls, responses, summary, gate rules, observer-only and repeatable on a real battle'
);
