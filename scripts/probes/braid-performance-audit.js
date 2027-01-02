#!/usr/bin/env node
/* Observe-only BRAID headless step-time audit.
 *
 * Measures outside battle.step(); query attribution wraps the existing cover
 * adapter and reads deterministic work counters returned by terrain.
 */
'use strict';

var path = require('path');
var performance = require('node:perf_hooks').performance;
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
var warmupSeconds = +value('warmup', 10);
var only = value('case', '');
var json = flag('json');
var reportOnly = flag('report-only');

var CASES = [
  ['countryside-7', { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }],
  ['countryside-42', { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }],
  ['defense-7-5v5', { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }]
];

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}
function round(value, places) {
  var scale = Math.pow(10, places == null ? 3 : places);
  return Math.round(value * scale) / scale;
}
function distribution(values) {
  var sorted = values.slice().sort(function (a, b) {
    return a - b;
  });
  return {
    p50: percentile(sorted, 0.5),
    p99: percentile(sorted, 0.99),
    max: sorted.length ? sorted[sorted.length - 1] : 0
  };
}
function aggregateQueries(queries) {
  var byAgent = Object.create(null);
  var totals = { queries: queries.length, candidates: 0, checks: 0, features: 0, los: 0, queryMs: 0 };
  queries.forEach(function (query) {
    totals.candidates += query.candidates;
    totals.checks += query.checks;
    totals.features += query.features;
    totals.los += query.los;
    totals.queryMs += query.ms;
    var key = query.id + '|' + query.action;
    var entry = byAgent[key];
    if (!entry)
      entry = byAgent[key] = {
        id: query.id,
        action: query.action,
        queries: 0,
        searches: [],
        candidates: 0,
        checks: 0,
        features: 0,
        los: 0,
        queryMs: 0
      };
    entry.queries++;
    entry.searches.push(query.search);
    entry.candidates += query.candidates;
    entry.checks += query.checks;
    entry.features += query.features;
    entry.los += query.los;
    entry.queryMs += query.ms;
  });
  var agents = Object.keys(byAgent)
    .map(function (key) {
      var entry = byAgent[key];
      entry.queryMs = round(entry.queryMs);
      return entry;
    })
    .sort(function (a, b) {
      return b.queryMs - a.queryMs || b.los - a.los || b.candidates - a.candidates;
    });
  totals.queryMs = round(totals.queryMs);
  totals.topAgents = agents.slice(0, 5);
  return totals;
}

function runCase(label, options) {
  var battle = World.createBattle(Object.assign({ duration: duration }, options));
  var originalCover = battle.rt.adapter.cover;
  var currentQueries = [];
  battle.rt.adapter.cover = function (id, tx, tz, radius, dx, dz, coverOptions) {
    var start = performance.now();
    var result = originalCover(id, tx, tz, radius, dx, dz, coverOptions);
    var elapsed = performance.now() - start;
    var work = (result && result.work) || {};
    var index = battle.rt.idOf(id);
    currentQueries.push({
      id: id,
      action: index >= 0 ? battle.rt.actionName[index] : 'unknown',
      search: (coverOptions && coverOptions.near ? 'seek-' : 'ordinary-') + radius,
      candidates: work.candidates || 0,
      checks: work.checks || 0,
      features: work.features || 0,
      los: work.los || work.losTests || 0,
      truncated: !!work.truncated,
      ms: elapsed
    });
    return result;
  };

  var samples = [];
  var workSamples = { queries: [], candidates: [], checks: [], features: [], los: [] };
  var coldMax = 0;
  var worst = null;
  var previousPops = battle.rt.stats.thinkPops;
  while (!battle.ended) {
    currentQueries = [];
    var start = performance.now();
    battle.step();
    var elapsed = performance.now() - start;
    coldMax = Math.max(coldMax, elapsed);
    var thinkPops = battle.rt.stats.thinkPops - previousPops;
    previousPops = battle.rt.stats.thinkPops;
    if (battle.time <= warmupSeconds) continue;
    samples.push(elapsed);
    var stepWork = aggregateQueries(currentQueries);
    workSamples.queries.push(stepWork.queries);
    workSamples.candidates.push(stepWork.candidates);
    workSamples.checks.push(stepWork.checks);
    workSamples.features.push(stepWork.features);
    workSamples.los.push(stepWork.los);
    if (!worst || elapsed > worst.ms) {
      worst = Object.assign(
        {
          time: round(battle.time, 1),
          ms: round(elapsed),
          thinkPops: thinkPops
        },
        stepWork
      );
    }
  }
  var sorted = samples.slice().sort(function (a, b) {
    return a - b;
  });
  return {
    label: label,
    options: options,
    seconds: battle.time,
    warmupSeconds: warmupSeconds,
    steps: samples.length,
    p50Ms: round(percentile(sorted, 0.5)),
    p99Ms: round(percentile(sorted, 0.99)),
    maxMs: round(sorted.length ? sorted[sorted.length - 1] : 0),
    coldMaxMs: round(coldMax),
    work: {
      queries: distribution(workSamples.queries),
      candidates: distribution(workSamples.candidates),
      checks: distribution(workSamples.checks),
      features: distribution(workSamples.features),
      los: distribution(workSamples.los)
    },
    worst: worst,
    outcome: {
      winner: battle.winner,
      kills: battle.stats.kills,
      captures: battle.stats.captures.length
    }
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
var output = {
  revision: process.env.BRAID_SHA || null,
  duration: duration,
  warmupSeconds: warmupSeconds,
  results: results
};
if (json) console.log(JSON.stringify(output, null, 2));
else {
  results.forEach(function (result) {
    var top = result.worst.topAgents[0] || {};
    console.log(
      result.label +
        ' p50=' +
        result.p50Ms +
        'ms p99=' +
        result.p99Ms +
        'ms max=' +
        result.maxMs +
        'ms cold=' +
        result.coldMaxMs +
        'ms worst@' +
        result.worst.time +
        's agent=' +
        (top.id || '-') +
        ' action=' +
        (top.action || '-') +
        ' searches=' +
        (top.searches ? top.searches.join(',') : '-') +
        ' candidates=' +
        (top.candidates || 0) +
        ' los=' +
        (top.los || 0)
    );
  });
}
if (
  !reportOnly &&
  results.some(function (result) {
    return result.maxMs >= 60;
  })
)
  process.exitCode = 1;
