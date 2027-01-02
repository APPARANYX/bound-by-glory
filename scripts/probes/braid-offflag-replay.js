#!/usr/bin/env node
/* Off-flag replay: with the given flags off, does this checkout replay a
 * base checkout's battles tick for tick? Per tick, every man's position,
 * hp, stance and life are hashed; the first tick that differs is reported.
 *
 *   node scripts/probes/braid-offflag-replay.js --base <dir> --off a,b,c [--seconds 300] [--cases id,id]
 *
 * <dir> is a checkout (a git worktree) of the base SHA, run with its own
 * defaults. Exits 1 on any difference. No browser, CI or benchmark.
 */
'use strict';
var path = require('path'),
  crypto = require('crypto');
var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
var root = path.resolve(__dirname, '..', '..'),
  base = value('base', null),
  off = (value('off', '') || '').split(',').filter(Boolean),
  seconds = +value('seconds', 300),
  CASES = {
    'meeting-7': { scenario: 'meeting', seed: 7 },
    'meeting-3': { scenario: 'meeting', seed: 3 },
    'countryside-7': { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 },
    'defense-7': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 },
    'village-7': { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 },
    'trench-7': { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 }
  },
  pick = (value('cases', '') || Object.keys(CASES).join(',')).split(',');
if (!base) {
  console.error('usage: --base <checkout of the base SHA> --off flag,flag');
  process.exit(2);
}
function trace(dir, opts, flagsOff) {
  var W = require(path.join(path.resolve(dir), 'braid', 'world.js')),
    o = Object.assign({ duration: seconds }, opts);
  flagsOff.forEach(function (k) {
    o[k] = false;
  });
  var b = W.createBattle(o),
    ticks = [];
  while (!b.ended) {
    b.step();
    var h = crypto.createHash('sha1');
    for (var k = 0; k < b.order.length; k++) {
      var m = b.bodies[b.order[k]];
      h.update(
        m.id +
          m.x.toFixed(5) +
          m.z.toFixed(5) +
          m.hp.toFixed(4) +
          m.stance +
          (m.alive ? 1 : 0) +
          (m.downed ? 1 : 0)
      );
    }
    ticks.push(h.digest('hex').slice(0, 16));
  }
  return { ticks: ticks, time: b.time, kills: b.summary().kills };
}
var failed = 0;
pick.forEach(function (id) {
  var c = CASES[id];
  if (!c) throw new Error('unknown case ' + id);
  var head = trace(root, c, off),
    was = trace(base, c, []),
    n = Math.max(head.ticks.length, was.ticks.length),
    first = -1;
  for (var t = 0; t < n && first < 0; t++) if (head.ticks[t] !== was.ticks[t]) first = t;
  if (first < 0) console.log('PASS ' + id + ': ' + n + ' ticks identical');
  else {
    failed++;
    console.log(
      'FAIL ' +
        id +
        ': first difference at tick ' +
        first +
        ' (' +
        (first / 10).toFixed(1) +
        ' s); kills ' +
        JSON.stringify(head.kills) +
        ' vs ' +
        JSON.stringify(was.kills)
    );
  }
});
console.log(failed + ' off-flag replay differences (off: ' + (off.join(',') || 'none') + ')');
process.exitCode = failed ? 1 : 0;
