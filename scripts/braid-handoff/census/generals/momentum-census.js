#!/usr/bin/env node
/* Generals momentum census: how a general answers an axis that stalls, bleeds or gains (#905 8047236654, 8048023265).
 *
 * Observer only: it reads the battle and never writes to it (momentum-census-check.cjs checks a battle with and
 * without the observer is byte-identical). Two parts, so the second can be tested on hand-made traces:
 *
 *   record(opts, seconds)   runs one headless battle and keeps a trace: every SAMPLE s each man (squad, position, up/down/dead,
 *                           in contact), each general's committed orders (his brief), the objectives' owners.
 *   analyse(trace)          the census from a trace alone (pure; no battle needed).
 *
 * Definitions (Kit's census, 8047236654; the thresholds are exported so a fixture can check each):
 *   axis      one objective that a side's squads are ordered to ASSAULT.
 *   window    30 s, aligned to 0, 30, 60, ... and measured on the SAME men at both ends (the squads ordered there at the start).
 *   gaining   the survivors' mean distance to the objective fell 15 m or more, or the objective was taken in the window.
 *   bleeding  2 or more of those men down or dead, and under 15 m gained.
 *   stalled   under 2 lost, under 5 m gained, and in contact.
 *   (anything else: slow, a window that is none of the three.)
 *   main      the axis carrying the general's 'main effort' squads.
 *   response  the squads ordered to that axis when the window ended against 30 s later: reinforce (squads added),
 *             shift (squads left for an assault elsewhere), reinforce and shift, abandon (squads left, to no assault),
 *             nothing. 'fresh' marks an added squad that was not in the battle at its start (a respawn squad).
 *   long      a run of 3 or more stalled or bleeding windows (90 s) on one axis.
 *
 *   node momentum-census.js [--arm name:opt=val,opt=val]... [--seconds 600] [--jobs 4] [--out dir] [--only countryside-42]
 *                           [--respawn off,on]
 *   node momentum-census.js --compare a.json b.json [--gate gate.json] [--allow-gate-change] [--strict]
 *   node momentum-census.js --identical a.json b.json [--subset]
 *     Both refuse (exit 2, census-guard.js) to judge nothing: no shared battle, a battle with no trace hash, a blind or empty baseline
 *     or arm, results made for another gate (--strict never allows it). --identical also refuses a baseline battle the arm did not run
 *     unless --subset says comparing part of the set is the intent.
 *
 * An arm is a set of createBattle options (the flag Opus adds, e.g. generalsMomentum:true). 'baseline' is no options.
 * Each (battle, respawn) is run in its own process, so --jobs runs them in parallel; the results do not depend on --jobs. */
'use strict';
var path = require('path');
var fs = require('fs');

var WINDOW = 30,
  GAIN_M = 15,
  STALL_M = 5,
  BLEED_MEN = 2,
  LONG_WINDOWS = 3,
  SAMPLE = 5;
var CASES = [
  ['countryside-1', { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 }],
  ['countryside-7', { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }],
  ['countryside-11', { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }],
  ['countryside-42', { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }],
  ['meeting-3', { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }],
  ['meeting-7', { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 }],
  ['defense-7-5v5', { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }],
  ['village-7-3v3', { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }],
  ['strongpoint-7-3v3', { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 }]
];

/* ---------- recording ---------- */

function forceIndexes(rt) {
  var out = [];
  for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 2) out.push(i);
  return out;
}

/* Runs one battle to `seconds` (or its end) and returns its trace. `hook(battle)` runs after every step (the check uses it
   to prove the observer changes nothing). `ext` is for further observers (principles-census.js), each optional:
   {root: a checkout whose braid/world.js to run, prepare(battle, trace) after the battle is made, sample(battle, sample)
   at each sample, finish(battle, trace) at the end}. */
function record(opts, seconds, hook, ext) {
  ext = ext || {};
  var World = require(
    path.join(ext.root || path.resolve(__dirname, '..', '..', '..', '..'), 'braid', 'world.js')
  );
  var b = World.createBattle(Object.assign({ duration: seconds }, opts));
  var forces = forceIndexes(b.rt);
  var trace = {
    seconds: seconds,
    sample: SAMPLE,
    objectives: b.objectives.map(function (o) {
      return { id: o.id, x: o.x, z: o.z, r: o.r };
    }),
    roster: {}, // man id -> [squad, side]
    samples: []
  };
  if (ext.prepare) ext.prepare(b, trace);
  var next = 0;
  function sample() {
    var men = {};
    b.order.forEach(function (id) {
      var m = b.bodies[id];
      if (!trace.roster[id]) trace.roster[id] = [m.squad, m.side];
      men[id] = [
        +m.x.toFixed(2),
        +m.z.toFixed(2),
        m.alive ? (m.downed ? 1 : 2) : 0,
        b.rt.isContact(m.idx) ? 1 : 0
      ];
    });
    var gens = forces.map(function (f) {
      var br = b.tactics.brief ? b.tactics.brief(b.rt, f) : null;
      if (!br) return null;
      var g = {
        side: br.side === 'us' ? 0 : 1,
        focus: br.focus,
        main: br.main,
        consolidate: br.consolidate || null,
        rev: br.rev,
        orders: br.orders.map(function (o) {
          return [o.squad, o.role, o.objective, o.posture];
        })
      };
      // The objectives the general believes he holds, from the same brief as his orders. Truth is smp.owners;
      // the two differ while an objective report is still in flight. Only record it when the brief has it.
      if (Array.isArray(br.held)) g.held = br.held.slice();
      return g;
    });
    var smp = {
      t: +b.time.toFixed(1),
      owners: b.objectives.reduce(function (a, o) {
        a[o.id] = o.owner;
        return a;
      }, {}),
      men: men,
      gens: gens
    };
    if (ext.sample) ext.sample(b, smp);
    trace.samples.push(smp);
  }
  while (!b.ended && b.time < seconds) {
    if (b.time >= next) {
      sample();
      next += SAMPLE;
    }
    b.step();
    if (hook) hook(b);
  }
  sample(); // the last state
  trace.end = { time: +b.time.toFixed(1), ended: b.ended, winner: b.winner, summary: digest(b.summary()) };
  if (ext.finish) ext.finish(b, trace);
  return trace;
}

function digest(s) {
  return {
    winner: s.winner,
    alive: s.alive,
    kills: s.kills,
    captures: s.captures.length,
    culminations: s.estimate.culminations,
    replans: s.estimate.replans,
    shots: s.shots,
    hits: s.hits
  };
}

/* ---------- analysis (pure) ---------- */

function dist(ax, az, bx, bz) {
  return Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
}

function sampleAt(trace, t) {
  var best = null;
  for (var i = 0; i < trace.samples.length; i++) {
    var s = trace.samples[i];
    if (Math.abs(s.t - t) < 1e-6 || (s.t <= t && (!best || s.t > best.t))) best = s;
    if (s.t >= t) break;
  }
  return best;
}

/* The orders of one side's general at a sample: squad -> {role, obj, posture}. */
function ordersOf(sample, side) {
  var out = {};
  (sample.gens || []).forEach(function (g) {
    if (g && g.side === side)
      g.orders.forEach(function (o) {
        out[o[0]] = { role: o[1], obj: o[2], posture: o[3] };
      });
  });
  return out;
}

function axesAt(sample, side) {
  var axes = {},
    ord = ordersOf(sample, side);
  Object.keys(ord).forEach(function (sq) {
    var o = ord[sq];
    if (o.posture !== 'assault' || !o.obj) return;
    var a = axes[o.obj] || (axes[o.obj] = { squads: [], main: false });
    a.squads.push(sq);
    if (o.role === 'main effort') a.main = true;
  });
  return axes;
}

function menOf(trace, squads) {
  var set = {};
  squads.forEach(function (s) {
    set[s] = true;
  });
  return Object.keys(trace.roster).filter(function (id) {
    return set[trace.roster[id][0]];
  });
}

/* One axis window [t0, t0 + WINDOW]. */
function classify(trace, side, obj, squads, t0, main) {
  var S0 = sampleAt(trace, t0),
    S1 = sampleAt(trace, t0 + WINDOW);
  var o = trace.objectives.filter(function (x) {
    return x.id === obj;
  })[0];
  var sideName = side === 0 ? 'us' : 'ge';
  var men = menOf(trace, squads).filter(function (id) {
    return S0.men[id] && S0.men[id][2] === 2; // on his feet at the start
  });
  var lost = 0,
    d0 = 0,
    d1 = 0,
    n = 0,
    contact = false;
  men.forEach(function (id) {
    var a = S0.men[id],
      z = S1.men[id];
    if (!z || z[2] !== 2) lost++;
    else {
      d0 += dist(a[0], a[1], o.x, o.z);
      d1 += dist(z[0], z[1], o.x, o.z);
      n++;
    }
  });
  // Contact at any sample in the window by any of the men.
  trace.samples.forEach(function (s) {
    if (s.t < t0 || s.t > t0 + WINDOW) return;
    men.forEach(function (id) {
      if (s.men[id] && s.men[id][3]) contact = true;
    });
  });
  var gained = n ? (d0 - d1) / n : 0;
  var taken = S0.owners[obj] !== sideName && S1.owners[obj] === sideName;
  var status;
  if (!men.length) status = 'none';
  else if (gained >= GAIN_M || taken) status = 'gaining';
  else if (lost >= BLEED_MEN) status = 'bleeding';
  else if (lost < BLEED_MEN && gained < STALL_M && contact) status = 'stalled';
  else status = 'slow';
  return {
    side: side,
    obj: obj,
    t0: t0,
    main: !!main,
    squads: squads.slice(),
    men: men.length,
    lost: lost,
    gained: +gained.toFixed(1),
    contact: contact,
    taken: taken,
    status: status
  };
}

/* What the general did to an axis in the 30 s after the window ended. */
function respond(trace, w) {
  var tEnd = w.t0 + WINDOW,
    tNext = tEnd + WINDOW;
  var A = sampleAt(trace, tEnd),
    B = sampleAt(trace, tNext);
  if (!B || B.t < tNext - 1e-6) return null; // the battle ended first
  var before = ordersOf(A, w.side),
    after = ordersOf(B, w.side);
  var on = function (ord) {
    return Object.keys(ord).filter(function (s) {
      return ord[s].posture === 'assault' && ord[s].obj === w.obj;
    });
  };
  var s1 = on(before),
    s2 = on(after);
  var added = s2.filter(function (s) {
    return s1.indexOf(s) < 0;
  });
  var left = s1.filter(function (s) {
    return s2.indexOf(s) < 0 && after[s]; // a squad wiped out has no order; it did not leave
  });
  var shifted = left.filter(function (s) {
    return after[s].posture === 'assault' && after[s].obj && after[s].obj !== w.obj;
  });
  var started = {};
  Object.keys(trace.samples[0].men).forEach(function (id) {
    started[trace.roster[id][0]] = true;
  });
  var fresh = added.filter(function (s) {
    return !started[s]; // a respawn squad: none of its men stood in the battle's first sample
  });
  var kind =
    added.length && shifted.length
      ? 'reinforce and shift'
      : added.length
        ? 'reinforce'
        : shifted.length
          ? 'shift'
          : left.length
            ? 'abandon'
            : 'nothing';
  return {
    kind: kind,
    added: added,
    left: left,
    shifted: shifted,
    fresh: fresh,
    to: shifted.map(function (s) {
      return after[s].obj;
    })
  };
}

/* Every axis window of a trace, with its verdict and the general's response. */
function windowsOf(trace) {
  var windows = [];
  var last = trace.samples[trace.samples.length - 1].t;
  for (var t0 = 0; t0 + WINDOW <= last + 1e-6; t0 += WINDOW) {
    var S0 = sampleAt(trace, t0);
    [0, 1].forEach(function (side) {
      var axes = axesAt(S0, side);
      Object.keys(axes).forEach(function (obj) {
        windows.push(classify(trace, side, obj, axes[obj].squads, t0, axes[obj].main));
      });
    });
  }
  // The axis' status in the window ending at a time, for "shifted to a gaining axis".
  var statusAt = {};
  windows.forEach(function (w) {
    statusAt[w.side + obj(w) + (w.t0 + WINDOW)] = w.status;
  });
  function obj(w) {
    return w.obj;
  }
  windows.forEach(function (w) {
    w.response = respond(trace, w);
    if (w.response)
      w.response.toGaining = w.response.to.filter(function (o) {
        return statusAt[w.side + o + (w.t0 + WINDOW)] === 'gaining';
      }).length;
  });
  return windows;
}

function analyse(trace) {
  var windows = windowsOf(trace);
  var last = trace.samples[trace.samples.length - 1].t;
  // Long stalls: runs of stalled or bleeding windows on one axis, one window after another.
  var bad = function (w) {
    return w.status === 'stalled' || w.status === 'bleeding';
  };
  var longs = [];
  var byAxis = {};
  windows.forEach(function (w) {
    (byAxis[w.side + ':' + w.obj] = byAxis[w.side + ':' + w.obj] || []).push(w);
  });
  Object.keys(byAxis).forEach(function (k) {
    var run = [];
    var flush = function () {
      if (run.length >= LONG_WINDOWS)
        longs.push({
          axis: k,
          t0: run[0].t0,
          windows: run.length,
          lost: run.reduce(function (a, w) {
            return a + w.lost;
          }, 0),
          main: run.some(function (w) {
            return w.main;
          }),
          endsTaken: run[run.length - 1].taken || endsTakenAfter(trace, run[run.length - 1]),
          openAtEnd: run[run.length - 1].t0 + WINDOW >= last - 1e-6 || stillBadAtEnd(byAxis[k], run)
        });
      run = [];
    };
    byAxis[k].forEach(function (w, i, arr) {
      var prev = arr[i - 1];
      if (bad(w) && (!run.length || (prev && prev.t0 + WINDOW === w.t0 && bad(prev)))) run.push(w);
      else {
        flush();
        if (bad(w)) run.push(w);
      }
    });
    flush();
  });
  return summarise(trace, windows, longs, bad);
}

function endsTakenAfter(trace, w) {
  var S = sampleAt(trace, w.t0 + 2 * WINDOW);
  return !!S && S.owners[w.obj] === (w.side === 0 ? 'us' : 'ge');
}

function stillBadAtEnd(axisWindows, run) {
  return axisWindows[axisWindows.length - 1] === run[run.length - 1];
}

/* A sample where a general has no brief (intention off): there is no plan to read. */
function isBlind(sample) {
  return !sample.gens.length || sample.gens.some(g => !g);
}

function summarise(trace, windows, longs, bad) {
  var R = {
    seconds: trace.end ? trace.end.time : trace.samples[trace.samples.length - 1].t,
    windows: windows.length,
    gaining: 0,
    gainingOpen: 0, // gaining, objective not yet taken: where reinforcing success could happen
    bleeding: 0,
    stalled: 0,
    mainBad: 0, // stalled or bleeding windows of the main effort: the census' headline
    lostBad: 0, // men lost in stalled or bleeding windows
    lostAll: 0,
    longStalls: longs.length,
    mainLongStalls: 0,
    lostInLong: 0,
    lostInMainLong: 0,
    mainStuckAtEnd: 0,
    longEndedTaken: 0,
    response: { nothing: 0, reinforce: 0, shift: 0, 'reinforce and shift': 0, abandon: 0, unseen: 0 },
    reinforceFailure: 0, // a stalled or bleeding main effort given more squads
    reinforceFresh: 0, // ... of which a fresh respawn squad went into it
    shifts: 0, // squads taken off a stalled or bleeding main effort for an assault elsewhere
    shiftToGaining: 0,
    gainingReinforced: 0, // a gaining, not yet taken axis given more squads (reinforce success)
    gainingOpenSeen: 0,
    flipFlops: 0, // main effort objective A -> B -> A inside 90 s
    focusChanges: 0,
    blind: 0 // samples where a general had no brief (intention off): the census sees no axes, so a pass would mean nothing
  };
  windows.forEach(function (w) {
    if (w.status === 'gaining') R.gaining++;
    if (w.status === 'bleeding') R.bleeding++;
    if (w.status === 'stalled') R.stalled++;
    R.lostAll += w.lost;
    if (bad(w)) R.lostBad += w.lost;
    if (w.main && bad(w)) {
      R.mainBad++;
      var r = w.response;
      if (!r) R.response.unseen++;
      else {
        R.response[r.kind]++;
        if (r.kind === 'reinforce' || r.kind === 'reinforce and shift') {
          R.reinforceFailure++;
          if (r.fresh.length) R.reinforceFresh++;
        }
        R.shifts += r.shifted.length;
        R.shiftToGaining += r.toGaining;
      }
    }
    if (w.status === 'gaining' && !w.taken) {
      R.gainingOpen++;
      if (w.response) {
        R.gainingOpenSeen++;
        if (w.response.added.length) R.gainingReinforced++;
      }
    }
  });
  longs.forEach(function (l) {
    R.lostInLong += l.lost;
    if (l.main) {
      R.mainLongStalls++;
      R.lostInMainLong += l.lost;
      if (l.openAtEnd) R.mainStuckAtEnd++;
    }
    if (l.endsTaken) R.longEndedTaken++;
  });
  trace.samples.forEach(function (s) {
    if (isBlind(s)) R.blind++;
  });
  // Plan flips: the focus of each general over time.
  [0, 1].forEach(function (side) {
    var seq = [];
    trace.samples.forEach(function (s) {
      var g = (s.gens || []).filter(function (x) {
        return x && x.side === side;
      })[0];
      if (g && g.focus && (!seq.length || seq[seq.length - 1].f !== g.focus))
        seq.push({ t: s.t, f: g.focus });
    });
    R.focusChanges += Math.max(0, seq.length - 1);
    for (var i = 2; i < seq.length; i++)
      if (seq[i].f === seq[i - 2].f && seq[i].t - seq[i - 2].t <= 90) R.flipFlops++;
  });
  R.end = trace.end;
  R.longs = longs;
  return R;
}

/* ---------- aggregate, compare, gate ---------- */

var SUM = [
  'windows',
  'gaining',
  'gainingOpen',
  'bleeding',
  'stalled',
  'mainBad',
  'lostBad',
  'lostAll',
  'longStalls',
  'mainLongStalls',
  'lostInLong',
  'lostInMainLong',
  'mainStuckAtEnd',
  'longEndedTaken',
  'reinforceFailure',
  'reinforceFresh',
  'shifts',
  'shiftToGaining',
  'gainingReinforced',
  'gainingOpenSeen',
  'flipFlops',
  'focusChanges',
  'blind'
];

function aggregate(results) {
  var A = {
    battles: results.length,
    response: { nothing: 0, reinforce: 0, shift: 0, 'reinforce and shift': 0, abandon: 0, unseen: 0 },
    culminations: 0,
    captures: 0,
    ended: 0
  };
  SUM.forEach(function (k) {
    A[k] = 0;
  });
  results.forEach(function (r) {
    SUM.forEach(function (k) {
      A[k] += r[k];
    });
    Object.keys(A.response).forEach(function (k) {
      A.response[k] += r.response[k];
    });
    if (r.end) {
      A.culminations += r.end.summary.culminations;
      A.captures += r.end.summary.captures;
      if (r.end.ended) A.ended++;
    }
  });
  A.doNothingPct =
    A.mainBad - A.response.unseen
      ? +((100 * A.response.nothing) / (A.mainBad - A.response.unseen)).toFixed(0)
      : 0;
  A.lostInLongPct = A.lostBad ? +((100 * A.lostInLong) / A.lostBad).toFixed(0) : 0;
  return A;
}

/* The gate: provisional thresholds from Kit's pre-stated predictions (8047236654, fix option 1), until Sol's criteria land.
   Each rule compares an arm to the baseline arm of the same respawn setting. */
function gate(base, arm, rules) {
  var out = [];
  rules.forEach(function (r) {
    var b = base[r.metric],
      a = arm[r.metric];
    var upper = r.max != null || r.maxRatio != null || r.maxAdd != null;
    var limit =
      r.max != null
        ? r.max
        : r.maxRatio != null
          ? Math.floor(b * r.maxRatio)
          : r.maxAdd != null
            ? b + r.maxAdd
            : r.minRatio != null
              ? Math.ceil(b * r.minRatio - 1e-9)
              : r.min;
    var ok = upper ? a <= limit : a >= limit;
    out.push({
      rule: r.name,
      metric: r.metric,
      baseline: b,
      arm: a,
      limit: limit,
      op: upper ? '<=' : '>=',
      ok: ok,
      why: r.why
    });
  });
  return out;
}

module.exports = {
  WINDOW: WINDOW,
  GAIN_M: GAIN_M,
  STALL_M: STALL_M,
  BLEED_MEN: BLEED_MEN,
  LONG_WINDOWS: LONG_WINDOWS,
  SAMPLE: SAMPLE,
  CASES: CASES,
  SUM: SUM,
  record: record,
  windows: windowsOf,
  analyse: analyse,
  aggregate: aggregate,
  gate: gate,
  digest: digest
};

/* ---------- command line ---------- */

if (require.main === module) require('./momentum-census-cli.js').main(module.exports);
