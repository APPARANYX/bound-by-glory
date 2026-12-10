#!/usr/bin/env node
/* BRAID headless runner — an experiment, not a test.
 *
 *   node braid/run.js
 *   node braid/run.js --seed 11 --seconds 240
 *   node braid/run.js --seed 3 --json
 *
 * Prints the battle as it unfolds and a final account of what the AI did.
 * There are no assertions, fixtures or CI hooks here.
 */
'use strict';

var World = require('./world.js');

function arg(name, fallback) {
  var i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] != null ? process.argv[i + 1] : fallback;
}
function flag(name) {
  return process.argv.indexOf('--' + name) >= 0;
}

var seed = +arg('seed', 7);
var seconds = +arg('seconds', 300);
var json = flag('json');
var quiet = flag('quiet');
var battle = World.createBattle({
  seed: seed,
  duration: seconds,
  scenario: arg('scenario', 'meeting'),
  squads: +arg('squads', 5),
  enemySquads: process.argv.indexOf('--enemy-squads') >= 0 ? +arg('enemy-squads', 5) : undefined,
  perSquad: +arg('per-squad', 8)
});

if (!json && !quiet) {
  console.log('BRAID clean-room battle — seed ' + seed + ', ' + seconds + ' s');
  console.log('One loop at force, squad and soldier; orders are fields; no legacy code.');
  console.log('');
}

var lastPrint = 0;
while (!battle.ended) {
  battle.step();
  if (!json && !quiet && battle.time >= lastPrint + 30) {
    lastPrint = battle.time;
    var h = battle.stats.history[battle.stats.history.length - 1];
    if (h) console.log('t=' + h.t + 's  US ' + h.us + ' / GE ' + h.ge + '   ' + h.objectives);
  }
}

var s = battle.summary();
if (json) {
  console.log(JSON.stringify(s, null, 2));
} else {
  console.log('');
  console.log('winner: ' + s.winner + '   time: ' + s.time + 's');
  console.log('alive: US ' + s.alive.us + ' / GE ' + s.alive.ge + ' of ' + s.alive.total / 2 + ' per side');
  console.log(
    'shots: ' +
      s.shots +
      '  hits: ' +
      s.hits +
      '  accuracy: ' +
      s.accuracy +
      '%  kills: US ' +
      s.kills.us +
      ' / GE ' +
      s.kills.ge
  );
  console.log(
    'objectives: ' +
      s.objectives
        .map(function (o) {
          return o.id + '=' + o.owner;
        })
        .join('  ')
  );
  console.log(
    'captures: ' +
      (s.captures
        .map(function (c) {
          return c.t + 's ' + c.id + '->' + c.owner;
        })
        .join(', ') || 'none')
  );
  console.log(
    'brain: ' +
      s.runtime.thinks +
      ' thinks, ' +
      s.runtime.switches +
      ' commitment switches, ' +
      s.runtime.messages +
      ' messages, ' +
      s.runtime.coverQueries +
      ' cover queries'
  );
  console.log('actions: ' + JSON.stringify(s.runtime.byAction));
  var m = battle.metrics();
  console.log(
    'tactical: first contact ' +
      (m.tactical.firstContactAt == null ? '—' : m.tactical.firstContactAt + 's') +
      ' · exposed ' +
      Math.round(m.rates.exposedInContact * 100) +
      '% · sheltered ' +
      Math.round(m.rates.shelteredInContact * 100) +
      '% · suppressed ' +
      Math.round(m.rates.suppressedInContact * 100) +
      '%'
  );
  console.log(
    'command: bounds ' +
      m.runtime.boundsStarted +
      '/' +
      m.runtime.boundsCompleted +
      ' · cover choices ' +
      m.runtime.coverSelections +
      ' · order latency ' +
      m.rates.orderLatencyMean +
      's mean / ' +
      m.runtime.orderLatencyMax.toFixed(2) +
      's max'
  );
  console.log(
    'ordnance: ' +
      s.grenades +
      ' frag, ' +
      s.smokes +
      ' smoke, ' +
      s.grenadeHits +
      ' grenade hits, ' +
      s.grenadeKills +
      ' grenade kills'
  );
}

// Keep a non-zero exit for a crashed process only; draws are valid results.
process.exitCode = 0;
