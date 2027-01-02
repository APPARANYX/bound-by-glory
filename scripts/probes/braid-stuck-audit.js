#!/usr/bin/env node
/* Observe-only BRAID stuck audit, using the PR #905 Fix 4 definitions:
 *
 *   stuck   his goal is more than 3 m away and he moved under 1 m in 8 s
 *   frozen  stuck, under 0.4 m in those 8 s, with a reachable goal
 *   crawl   he kept a crawl goal he cannot reach for 8 s
 *
 * The gate is those three. "still" is a diagnostic part of frozen: he also
 * travelled under 0.4 m, so he stood still rather than went to and fro.
 *
 * Every 0.1 s tick closes an 8 s window: windows slide, they are not
 * consecutive blocks. A window runs while he has a move intent. Only a hold,
 * going down or death restarts it; a new goal, action, mode or path does not.
 * Movement is net displacement, so going back and forth on the spot counts.
 *
 * His goal is the destination the world accepted (it repairs a goal by up to
 * 4 m), or the requested one before the world has reported on it. A goal is
 * reachable when the world has not rejected it and the world's own movement
 * rules can take him there: a clear straight walk (the 0.55 m pad the world
 * tests before planning), or a connection on the world's 1 m path grid
 * (0.9 m clearance), including through building doors. Other men are not
 * obstacles.
 *
 *   node scripts/probes/braid-stuck-audit.js [--seconds 600] [--case id] [--json] [--report-only]
 *   node scripts/probes/braid-stuck-audit.js --self-test
 */
'use strict';

var path = require('path');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');

var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
function flag(name) {
  return args.indexOf('--' + name) >= 0;
}

var WINDOW = 8, // s
  STUCK_GOAL = 3, // m
  STUCK_NET = 1, // m
  FROZEN_NET = 0.4, // m
  EPS = 1e-6,
  MAX_FAILURES = 12;

var CASES = [
  ['countryside-1', { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 }],
  ['countryside-7', { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }],
  ['countryside-11', { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }],
  ['countryside-42', { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }],
  ['meeting-3', { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }],
  ['meeting-7', { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 }],
  ['defense-7-5v5', { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }],
  ['village-7-3v3', { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }],
  ['strongpoint-7-3v3', { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 }],
  ['trench-7-2v2', { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 }],
  ['duel-7-1v1', { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }],
  ['open-cover-7-1v1', { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 }],
  ['cutoff-7-1v2', { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }]
];

function round(number, places) {
  var scale = Math.pow(10, places == null ? 2 : places);
  return Math.round(number * scale) / scale;
}

/* The three definitions. Feed every man every tick; a sample is
   { id, t, active, x, z, goalDistance, crawl, ... }. isReachable(sample) is
   asked only when a verdict depends on it. */
function createTracker(isReachable) {
  var men = Object.create(null),
    noted = Object.create(null),
    out = { stuck: new Set(), frozen: new Set(), still: new Set(), crawl: new Set(), failures: [] };
  function note(kind, s, net, gross, reachable) {
    var key = kind + '|' + s.id;
    if (noted[key] || out.failures.length >= MAX_FAILURES) return;
    noted[key] = true;
    out.failures.push({
      kind: kind,
      id: s.id,
      time: round(s.t, 1),
      action: s.action,
      mode: s.mode,
      net: net == null ? null : round(net, 3),
      gross: gross == null ? null : round(gross, 3),
      goalDistance: round(s.goalDistance, 2),
      goalStatus: s.goalStatus,
      reachable: reachable
    });
  }
  function update(s) {
    if (!s.active) {
      delete men[s.id];
      return;
    }
    var m = men[s.id];
    if (!m) m = men[s.id] = { samples: [], travel: 0, x: s.x, z: s.z, crawlSince: null };
    else {
      m.travel += Math.hypot(s.x - m.x, s.z - m.z);
      m.x = s.x;
      m.z = s.z;
    }
    var list = m.samples;
    list.push({ t: s.t, x: s.x, z: s.z, travel: m.travel });
    // Keep the latest sample that is at least 8 s old as the window start.
    while (list.length > 1 && list[1].t <= s.t - WINDOW + EPS) list.shift();
    var reach = null;
    function reachable() {
      if (reach === null) reach = !!isReachable(s);
      return reach;
    }
    if (s.crawl && !reachable()) {
      if (m.crawlSince === null) m.crawlSince = s.t;
      if (s.t - m.crawlSince >= WINDOW - EPS) {
        out.crawl.add(s.id);
        note('crawl', s, null, null, false);
      }
    } else m.crawlSince = null;
    var first = list[0];
    if (s.t - first.t < WINDOW - EPS || s.goalDistance <= STUCK_GOAL) return;
    var net = Math.hypot(s.x - first.x, s.z - first.z);
    if (net >= STUCK_NET) return;
    var gross = m.travel - first.travel;
    out.stuck.add(s.id);
    if (net < FROZEN_NET && reachable()) {
      out.frozen.add(s.id);
      // Diagnostic split of frozen: also under 0.4 m of travel, not just of
      // net displacement, i.e. physically still rather than going to and fro.
      if (gross < FROZEN_NET) out.still.add(s.id);
      note('frozen', s, net, gross, true);
    } else note('stuck', s, net, gross, net < FROZEN_NET ? false : null);
  }
  return { update: update, result: out };
}

/* Reachability under the world's movement rules, labelled lazily once per
   battle. 8-connected A* without corner cutting (terrain.path) connects the
   same cells as 4-connected flood fill, so components answer it exactly. */
function createReachability(battle) {
  var T = battle.terrain,
    NAV = Math.ceil(battle.size),
    blocked = null,
    label = null,
    queue = null,
    parent = [0],
    next = 1;
  function cellBlocked(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= NAV || cz >= NAV) return true;
    var i = cz * NAV + cx,
      v = blocked[i];
    if (v < 0) {
      v = T.free(cx + 0.5, cz + 0.5, 0.9) ? 0 : 1;
      blocked[i] = v;
    }
    return v === 1;
  }
  function nearestOpen(cx, cz, r) {
    if (!cellBlocked(cx, cz)) return cz * NAV + cx;
    for (var d = 1; d <= r; d++)
      for (var dz = -d; dz <= d; dz++)
        for (var dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
          if (!cellBlocked(cx + dx, cz + dz)) return (cz + dz) * NAV + cx + dx;
        }
    return -1;
  }
  function find(a) {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  }
  function labelOf(cell) {
    if (label[cell]) return find(label[cell]);
    var id = next++,
      head = 0,
      tail = 0;
    parent[id] = id;
    label[cell] = id;
    queue[tail++] = cell;
    while (head < tail) {
      var c = queue[head++],
        cx = c % NAV,
        cz = (c / NAV) | 0;
      for (var n = 0; n < 4; n++) {
        var nx = cx + (n === 0 ? 1 : n === 1 ? -1 : 0),
          nz = cz + (n === 2 ? 1 : n === 3 ? -1 : 0);
        if (cellBlocked(nx, nz)) continue;
        var ni = nz * NAV + nx;
        if (label[ni]) continue;
        label[ni] = id;
        queue[tail++] = ni;
      }
    }
    return id;
  }
  function init() {
    blocked = new Int8Array(NAV * NAV).fill(-1);
    label = new Int32Array(NAV * NAV);
    queue = new Int32Array(NAV * NAV);
    // The world takes men through a door by waypoints (terrain.route), not
    // by the grid, so the grid regions either side of every door connect.
    battle.covers.forEach(function (f) {
      if (f.type !== 'building' || !f.doors) return;
      f.doors.forEach(function (d) {
        var a = nearestOpen(Math.floor(d.ox), Math.floor(d.oz), 3),
          b = nearestOpen(Math.floor(d.ix), Math.floor(d.iz), 3);
        if (a < 0 || b < 0) return;
        var la = labelOf(a),
          lb = labelOf(b);
        if (la !== lb) parent[lb] = la;
      });
    });
  }
  return function reachable(body, goal) {
    if (!T.segmentBlocked(body.x, body.z, goal.x, goal.z, 0.55)) return true;
    if (!blocked) init();
    var s = nearestOpen(Math.floor(body.x), Math.floor(body.z), 4),
      g = nearestOpen(Math.floor(goal.x), Math.floor(goal.z), 8);
    return s >= 0 && g >= 0 && labelOf(s) === labelOf(g);
  };
}

function goalOf(battle, body, intent) {
  var r = battle.rt.goalResults[body.idx];
  if (r && r.requestedX === intent.x && r.requestedZ === intent.z) {
    if (r.status === 'rejected') return { x: intent.x, z: intent.z, status: 'rejected' };
    if (r.status === 'accepted') return { x: r.x, z: r.z, status: 'accepted' };
  }
  return { x: intent.x, z: intent.z, status: 'requested' };
}

function runCase(label, options, duration) {
  var World = require(path.join(root, 'braid', 'world.js'));
  var battle = World.createBattle(Object.assign({ duration: duration }, options));
  var reach = createReachability(battle);
  var tracker = createTracker(function (s) {
    return s.goalStatus !== 'rejected' && reach(s.body, s.goal);
  });
  while (!battle.ended) {
    battle.step();
    for (var k = 0; k < battle.order.length; k++) {
      var body = battle.bodies[battle.order[k]];
      var intent = body.alive && !body.downed ? battle.rt.intent(body.idx) : null;
      if (!intent || !intent.move) {
        tracker.update({ id: body.id, active: false });
        continue;
      }
      var goal = goalOf(battle, body, intent);
      tracker.update({
        id: body.id,
        t: battle.time,
        active: true,
        x: body.x,
        z: body.z,
        goalDistance: Math.hypot(goal.x - body.x, goal.z - body.z),
        crawl: intent.mode === 'crawl',
        action: intent.action,
        mode: intent.mode,
        goalStatus: goal.status,
        body: body,
        goal: goal
      });
    }
  }
  var r = tracker.result,
    s = battle.summary();
  function ids(set) {
    return Array.from(set).sort();
  }
  return {
    label: label,
    stuck: r.stuck.size,
    stuckIds: ids(r.stuck),
    frozen: r.frozen.size,
    frozenIds: ids(r.frozen),
    still: r.still.size,
    stillIds: ids(r.still),
    unreachableCrawl: r.crawl.size,
    unreachableCrawlIds: ids(r.crawl),
    failures: r.failures,
    // To confirm the probe only observes: compare with braid/run.js --json.
    outcome: { winner: s.winner, kills: s.kills, captures: s.captures.length, shots: s.shots, hits: s.hits }
  };
}

function selfTest() {
  var assert = require('node:assert/strict');
  function trace(seconds, sample) {
    var out = [];
    for (var k = 1; k <= Math.round(seconds / 0.1); k++) {
      var t = +(k * 0.1).toFixed(6),
        s = sample(t);
      s.id = 'm';
      s.t = t;
      if (s.active == null) s.active = true;
      if (s.goalDistance == null) s.goalDistance = 10;
      out.push(s);
    }
    return out;
  }
  function verdict(samples) {
    var tracker = createTracker(function (s) {
      return s.reachableFixture !== false;
    });
    samples.forEach(tracker.update);
    var r = tracker.result;
    return { stuck: r.stuck.size, frozen: r.frozen.size, still: r.still.size, crawl: r.crawl.size };
  }
  var cases = [
    [
      'crawl at 0.15 m/s is slow, not stuck',
      trace(20, function (t) {
        return { x: 0.15 * t, z: 0, crawl: true };
      }),
      { stuck: 0, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'crawl at 0.1 m/s is stuck, not frozen',
      trace(20, function (t) {
        return { x: 0.1 * t, z: 0 };
      }),
      { stuck: 1, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'back and forth on the spot is frozen',
      trace(20, function (t) {
        return { x: 1.5 * Math.sin((t * Math.PI) / 2), z: 0 };
      }),
      { stuck: 1, frozen: 1, still: 0, crawl: 0 }
    ],
    [
      'a new goal every 2 s does not restart the window',
      trace(20, function (t) {
        return { x: 0, z: 0, goalDistance: Math.floor(t / 2) % 2 ? 5 : 6 };
      }),
      { stuck: 1, frozen: 1, still: 1, crawl: 0 }
    ],
    [
      'a stall inside a later window is found',
      trace(18.5, function (t) {
        var x = t < 5 ? 1.5 * t : t < 13.5 ? 7.5 : 7.5 + 1.5 * (t - 13.5);
        return { x: x, z: 0 };
      }),
      { stuck: 1, frozen: 1, still: 1, crawl: 0 }
    ],
    [
      'a hold restarts the window',
      trace(20, function (t) {
        return { x: 0, z: 0, active: Math.round(t * 10) % 50 !== 0 };
      }),
      { stuck: 0, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'a goal within 3 m is not stuck',
      trace(20, function () {
        return { x: 0, z: 0, goalDistance: 2.5 };
      }),
      { stuck: 0, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'standing with an unreachable goal is stuck, not frozen',
      trace(20, function () {
        return { x: 0, z: 0, reachableFixture: false };
      }),
      { stuck: 1, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'an unreachable crawl goal for 7.9 s is not kept',
      trace(12, function (t) {
        return { x: 0.15 * t, z: 0, crawl: true, reachableFixture: t > 7.9 };
      }),
      { stuck: 0, frozen: 0, still: 0, crawl: 0 }
    ],
    [
      'an unreachable crawl goal for 8 s is kept',
      trace(12, function (t) {
        return { x: 0.15 * t, z: 0, crawl: true, reachableFixture: false };
      }),
      { stuck: 0, frozen: 0, still: 0, crawl: 1 }
    ]
  ];
  cases.forEach(function (c) {
    assert.deepEqual(verdict(c[1]), c[2], c[0]);
  });
  /* The reachability oracle can answer no: a goal inside a closed ring
     wall, then the same ring with a door through it. */
  function ringBattle(doors) {
    return {
      size: 40,
      covers: doors ? [{ type: 'building', doors: doors }] : [],
      terrain: {
        free: function (x, z, margin) {
          var d = Math.hypot(x - 20, z - 20);
          return x > 2 && z > 2 && x < 38 && z < 38 && (d < 8 - margin || d > 12 + margin);
        },
        segmentBlocked: function (ax, az, bx, bz) {
          return Math.hypot(ax - 20, az - 20) < 10 !== Math.hypot(bx - 20, bz - 20) < 10;
        }
      }
    };
  }
  var outside = { x: 3.5, z: 3.5 },
    inside = { x: 20, z: 20 };
  assert.equal(
    createReachability(ringBattle(null))(outside, inside),
    false,
    'a walled-in goal is unreachable'
  );
  assert.equal(
    createReachability(ringBattle([{ ox: 20.5, oz: 5.5, ix: 20.5, iz: 14.5 }]))(outside, inside),
    true,
    'a door joins the grid regions either side of it'
  );
  assert.equal(
    createReachability(ringBattle(null))({ x: 19, z: 19 }, inside),
    true,
    'a clear walk is reachable'
  );
  console.log('PASS stuck-audit definitions: ' + cases.length + ' synthetic traces, 3 reachability fixtures');
}

if (flag('self-test')) {
  selfTest();
} else {
  var duration = +value('seconds', 600),
    only = value('case', ''),
    selected = CASES.filter(function (entry) {
      return !only || entry[0] === only;
    });
  if (!selected.length) {
    console.error('Unknown --case ' + only);
    process.exit(2);
  }
  var results = selected.map(function (entry) {
    return runCase(entry[0], entry[1], duration);
  });
  if (flag('json'))
    console.log(
      JSON.stringify(
        {
          revision: process.env.BRAID_SHA || null,
          duration: duration,
          definition: {
            window: WINDOW,
            stuckGoalOver: STUCK_GOAL,
            stuckNetUnder: STUCK_NET,
            frozenNetUnder: FROZEN_NET
          },
          results: results
        },
        null,
        2
      )
    );
  else
    results.forEach(function (r) {
      console.log(
        r.label +
          ' stuck=' +
          r.stuck +
          ' frozen=' +
          r.frozen +
          ' still=' +
          r.still +
          ' unreachableCrawl=' +
          r.unreachableCrawl +
          ' ids=' +
          r.stuckIds.join(',')
      );
    });
  if (
    !flag('report-only') &&
    results.some(function (r) {
      return r.stuck > 2 || r.frozen > 0 || r.unreachableCrawl > 0;
    })
  )
    process.exitCode = 1;
}
