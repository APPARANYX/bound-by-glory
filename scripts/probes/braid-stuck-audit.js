#!/usr/bin/env node
/* Observe-only BRAID eight-second movement-progress audit. */
'use strict';

var path = require('path');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
var World = require(path.join(root, 'braid', 'world.js'));

var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
function flag(name) {
  return args.indexOf('--' + name) >= 0;
}
var duration = +value('seconds', 600);
var only = value('case', '');
var json = flag('json');
var reportOnly = flag('report-only');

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
function effectiveGoal(battle, body, intent) {
  var result = battle.rt.goalResults[body.idx];
  if (result && result.status === 'rejected') return null;
  if (result && result.status === 'accepted') return { x: result.x, z: result.z };
  return { x: intent.x, z: intent.z };
}
function reachable(battle, body, goal) {
  if (!battle.terrain.free(goal.x, goal.z, 0.6)) return false;
  if (!battle.terrain.segmentBlocked(body.x, body.z, goal.x, goal.z, 0.55)) return true;
  if (body.rs && battle.time - body.rs.t < 10) return true;
  if (body.nav && body.nav.pts && body.nav.i < body.nav.pts.length) return true;
  return !!battle.terrain.route(body.x, body.z, goal.x, goal.z);
}
function runCase(label, options) {
  var battle = World.createBattle(Object.assign({ duration: duration }, options));
  var episodes = Object.create(null);
  var stuck = new Set();
  var frozen = new Set();
  var oscillating = new Set();
  var breakStuck = new Set();
  var unreachableCrawl = new Set();
  var windows = 0;
  var breakWindows = 0;
  var backwardBreakWindows = 0;
  var firstFailures = [];

  while (!battle.ended) {
    battle.step();
    var live = battle.bodyList(null, true);
    var present = new Set();
    for (var i = 0; i < live.length; i++) {
      var body = live[i];
      present.add(body.id);
      var intent = battle.rt.intent(body.idx);
      var action = battle.rt.actionName[body.idx];
      if (!intent.move) {
        delete episodes[body.id];
        continue;
      }
      var goal = effectiveGoal(battle, body, intent);
      if (!goal || Math.hypot(goal.x - body.x, goal.z - body.z) <= 3) {
        delete episodes[body.id];
        continue;
      }
      var key = action + '|' + intent.mode + '|' + goal.x.toFixed(3) + '|' + goal.z.toFixed(3);
      var episode = episodes[body.id];
      if (!episode || episode.key !== key) {
        episode = episodes[body.id] = {
          key: key,
          started: battle.time,
          x: body.x,
          z: body.z,
          lastX: body.x,
          lastZ: body.z,
          gross: 0,
          backward: 0,
          samples: 0,
          unreachableSince: null,
          action: action,
          mode: intent.mode,
          goal: goal
        };
      } else {
        episode.gross += Math.hypot(body.x - episode.lastX, body.z - episode.lastZ);
        episode.lastX = body.x;
        episode.lastZ = body.z;
      }
      var canReach = reachable(battle, body, goal);
      if (action === 'break' && intent.mode === 'crawl' && !canReach) {
        if (episode.unreachableSince == null) episode.unreachableSince = battle.time;
        if (battle.time - episode.unreachableSince >= 8) unreachableCrawl.add(body.id);
      } else episode.unreachableSince = null;

      if (action === 'break' && intent.mode === 'crawl') {
        var gx = goal.x - body.x;
        var gz = goal.z - body.z;
        var gl = Math.hypot(gx, gz) || 1;
        var dot = (Math.sin(body.heading || 0) * gx + Math.cos(body.heading || 0) * gz) / gl;
        if (dot < 0) episode.backward++;
        episode.samples++;
      }

      if (battle.time - episode.started < 8) continue;
      windows++;
      if (episode.action === 'break') breakWindows++;
      var net = Math.hypot(body.x - episode.x, body.z - episode.z);
      var isBackwardBreak =
        episode.action === 'break' && episode.samples && episode.backward * 2 > episode.samples;
      if (isBackwardBreak) backwardBreakWindows++;
      if (net < 1) {
        stuck.add(body.id);
        if (episode.action === 'break') breakStuck.add(body.id);
      }
      if (net < 0.4 && canReach && episode.gross < 0.4) {
        frozen.add(body.id);
        if (firstFailures.length < 8)
          firstFailures.push({
            id: body.id,
            time: round(battle.time, 1),
            action: episode.action,
            mode: episode.mode,
            net: round(net, 3),
            gross: round(episode.gross, 3),
            goalDistance: round(Math.hypot(goal.x - body.x, goal.z - body.z), 2),
            goal: { x: round(goal.x, 2), z: round(goal.z, 2) }
          });
      } else if (net < 0.4 && canReach) oscillating.add(body.id);
      episode.started = battle.time;
      episode.x = body.x;
      episode.z = body.z;
      episode.lastX = body.x;
      episode.lastZ = body.z;
      episode.gross = 0;
      episode.backward = 0;
      episode.samples = 0;
    }
    Object.keys(episodes).forEach(function (id) {
      if (!present.has(id)) delete episodes[id];
    });
  }
  return {
    label: label,
    stuck: stuck.size,
    stuckIds: Array.from(stuck).sort(),
    frozen: frozen.size,
    frozenIds: Array.from(frozen).sort(),
    oscillating: oscillating.size,
    oscillatingIds: Array.from(oscillating).sort(),
    breakStuck: breakStuck.size,
    breakStuckIds: Array.from(breakStuck).sort(),
    unreachableCrawl: unreachableCrawl.size,
    unreachableCrawlIds: Array.from(unreachableCrawl).sort(),
    windows: windows,
    breakWindows: breakWindows,
    backwardBreakSharePct: round((100 * backwardBreakWindows) / Math.max(1, breakWindows), 1),
    firstFailures: firstFailures
  };
}

var selected = CASES.filter(function (entry) {
  return !only || entry[0] === only;
});
if (!selected.length) {
  console.error('Unknown --case ' + only);
  process.exit(2);
}
var results = selected.map(function (entry) {
  return runCase(entry[0], entry[1]);
});
var output = { revision: process.env.BRAID_SHA || null, duration: duration, results: results };
if (json) console.log(JSON.stringify(output, null, 2));
else
  results.forEach(function (result) {
    console.log(
      result.label +
        ' stuck=' +
        result.stuck +
        ' break=' +
        result.breakStuck +
        ' frozen=' +
        result.frozen +
        ' oscillating=' +
        result.oscillating +
        ' unreachableCrawl=' +
        result.unreachableCrawl +
        ' backwardBreak=' +
        result.backwardBreakSharePct +
        '% ids=' +
        result.stuckIds.join(',')
    );
  });
if (
  !reportOnly &&
  results.some(function (result) {
    return result.stuck > 2 || result.frozen > 0 || result.unreachableCrawl > 0;
  })
)
  process.exitCode = 1;
