#!/usr/bin/env node
/* Mutation check of momentum-census.js: each change below must make braid/momentum-census-check.cjs FAIL.
 *   node scripts/braid-handoff/census/generals/momentum-census-mutants.cjs
 * The file is restored afterwards, also on an error or an interrupt. A mutant the check does not catch is a rule it does
 * not test: the script exits 1. */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
var file = path.join(__dirname, 'momentum-census.js');
var check = path.join(__dirname, '..', '..', '..', '..', 'braid', 'momentum-census-check.cjs');
var original = fs.readFileSync(file, 'utf8');

var MUTANTS = [
  ['gain threshold 15 -> 16 m', 'GAIN_M = 15', 'GAIN_M = 16'],
  ['gain threshold 15 -> 14 m', 'GAIN_M = 15', 'GAIN_M = 14'],
  ['stall ground 5 -> 6 m', 'STALL_M = 5', 'STALL_M = 6'],
  ['stall ground 5 -> 4 m', 'STALL_M = 5', 'STALL_M = 4'],
  ['bleeding men 2 -> 3', 'BLEED_MEN = 2', 'BLEED_MEN = 3'],
  ['bleeding men 2 -> 1', 'BLEED_MEN = 2', 'BLEED_MEN = 1'],
  ['long stall 3 windows -> 2', 'LONG_WINDOWS = 3', 'LONG_WINDOWS = 2'],
  ['long stall 3 windows -> 4', 'LONG_WINDOWS = 3', 'LONG_WINDOWS = 4'],
  ['stalled no longer needs contact', 'gained < STALL_M && contact)', 'gained < STALL_M)'],
  ['taken no longer counts as gaining', 'gained >= GAIN_M || taken', 'gained >= GAIN_M'],
  [
    'a man down at the start is counted as a man to lose',
    'S0.men[id][2] === 2; // on his feet at the start',
    'true;'
  ],
  ['a downed man is not lost', 'if (!z || z[2] !== 2) lost++;', 'if (!z || z[2] === 0) lost++;'],
  ['a wiped-out squad counts as having left', 's2.indexOf(s) < 0 && after[s]; //', 's2.indexOf(s) < 0; //'],
  [
    'shift ignores where the squad went',
    "after[s].posture === 'assault' && after[s].obj && after[s].obj !== w.obj",
    'after[s].obj !== w.obj'
  ],
  ['a fresh squad is any added squad', 'return !started[s];', 'return true;'],
  ['response compares the wrong 30 s', 'tNext = tEnd + WINDOW;', 'tNext = tEnd;'],
  [
    'reinforce counted for removed squads too',
    'added.length && shifted.length',
    'left.length && shifted.length'
  ],
  ['flip-flop window 90 s -> 150 s', 'seq[i].t - seq[i - 2].t <= 90', 'seq[i].t - seq[i - 2].t <= 150'],
  [
    'gate max becomes min',
    'var ok = upper ? a <= limit : a >= limit;',
    'var ok = upper ? a >= limit : a <= limit;'
  ],
  ['gate ratio not floored', 'Math.floor(b * r.maxRatio)', '(b * r.maxRatio)'],
  ['gate minRatio not ceiled', 'Math.ceil(b * r.minRatio - 1e-9)', '(b * r.minRatio)'],
  ['reinforce-failure counts any axis', 'if (w.main && bad(w)) {', 'if (bad(w)) {'],
  ['blind samples not counted', 'if (isBlind(s)) R.blind++;', 'if (false) R.blind++;'],
  ['window starts misaligned', 'for (var t0 = 0; t0 + WINDOW', 'for (var t0 = 5; t0 + WINDOW'],
  [
    'held beliefs are not recorded',
    'if (Array.isArray(br.held)) g.held = br.held.slice();',
    'if (false) g.held = br.held.slice();'
  ]
];

function run() {
  var r = cp.spawnSync(process.execPath, [check], { encoding: 'utf8', timeout: 240000 });
  return r.status;
}
function restore() {
  fs.writeFileSync(file, original);
}
process.on('SIGINT', function () {
  restore();
  process.exit(130);
});

var missed = [];
try {
  if (run() !== 0) throw new Error('the check fails on the unmutated file');
  MUTANTS.forEach(function (m) {
    if (original.indexOf(m[1]) < 0)
      throw new Error('mutant "' + m[0] + '": the text to change is not in the file: ' + m[1]);
    fs.writeFileSync(file, original.replace(m[1], m[2]));
    var status = run();
    console.log((status !== 0 ? 'caught ' : 'MISSED ') + m[0]);
    if (status === 0) missed.push(m[0]);
  });
} finally {
  restore();
}
console.log(
  missed.length
    ? missed.length + ' of ' + MUTANTS.length + ' mutants missed'
    : 'all ' + MUTANTS.length + ' mutants caught'
);
process.exit(missed.length ? 1 : 0);
