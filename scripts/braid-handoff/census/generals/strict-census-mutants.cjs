#!/usr/bin/env node
/* Mutation check of the strict-mode guards: each change below restores one silent pass in the census tools, and
 * braid/strict-census-check.cjs must FAIL on it. Each file is restored afterwards, also on an error or an interrupt.
 *   node scripts/braid-handoff/census/generals/strict-census-mutants.cjs
 * A mutant the check does not catch is a silent pass it does not test: the script exits 1. */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
var check = path.join(__dirname, '..', '..', '..', '..', 'braid', 'strict-census-check.cjs');
var F = {
  guard: 'census-guard.js',
  mom: 'momentum-census-cli.js',
  pcli: 'principles-census-cli.js',
  pc: 'principles-census.js'
};
var original = {};
Object.keys(F).forEach(k => (original[k] = fs.readFileSync(path.join(__dirname, F[k]), 'utf8')));

var MUTANTS = [
  ['guard', 'a misspelt --respawn passes', "if (r !== 'off' && r !== 'on')", 'if (false)'],
  ['guard', 'a respawn listed twice passes', 'if (new Set(respawns).size !== respawns.length)', 'if (false)'],
  [
    'guard',
    '--seconds with no value passes',
    "if (A.seconds === true) refuse('--seconds needs a value');",
    ''
  ],
  ['guard', '--seconds is not checked', 'if (!(seconds > 0) || !isFinite(seconds))', 'if (false)'],
  [
    'guard',
    '--seed-offset is not checked',
    'if (!isFinite(off) || Math.floor(off) !== off || off < 0)',
    'if (false)'
  ],
  [
    'guard',
    '--seed-offset with no value passes',
    "if (A['seed-offset'] === true) refuse('--seed-offset needs a value');",
    ''
  ],
  ['guard', 'two arms with one name pass', 'if (names.indexOf(n) !== i)', 'if (false)'],
  ['guard', '--root for no arm passes', 'if (names.indexOf(n) < 0)', 'if (false)'],
  [
    'guard',
    '--root with no world.js passes',
    '!fs.existsSync(path.join(A.root[n]',
    'false && !fs.existsSync(path.join(A.root[n]'
  ],
  ['guard', 'a changed gate always matches', 'if (doc.gate === now) return now;', 'return now;'],
  ['guard', '--strict allows a changed gate', 'if (A.strict) refuse(', 'if (false) refuse('],
  ['guard', 'a changed gate is allowed without the flag', "if (!A['allow-gate-change'])", 'if (false)'],
  [
    'guard',
    'an arm with no battles is measured',
    "if (!agg || !(agg.battles > 0)) refuse(label + ' has no battles');",
    ''
  ],
  ['guard', 'no axis window is measured', 'if (!(m.windows > 0)) refuse(', 'if (false) refuse('],
  ['guard', 'a blind aggregate is judged', 'if (m.blind > 0)\n    refuse(', 'if (false)\n    refuse('],
  ['mom', 'identical: no shared battle is identical', 'if (!compared)', 'if (false)'],
  ['mom', 'identical: a battle the baseline lacks is skipped', 'if (absent.length)', 'if (false)'],
  ['mom', 'identical: a missing hash is ignored', 'if (noHash.length)', 'if (false)'],
  ['mom', 'identical: a baseline battle not run is skipped', 'if (notRun.length && !A.subset)', 'if (false)'],
  [
    'mom',
    'identical: a whole baseline respawn not run is skipped',
    'Object.keys(ba.respawn || {}).forEach(function (r) {',
    'Object.keys(armR).forEach(function (r) {'
  ],
  [
    'mom',
    'identical: --subset is always on',
    'if (notRun.length && !A.subset)',
    'if (notRun.length && A.subset !== undefined)'
  ],
  ['mom', 'identical: a hash needs only to be equal', "typeof base.hash !== 'string' || !base.hash", 'false'],
  ['mom', 'compare: the baseline gate is not checked', "G.checkGate(a, A.gate, A, 'baseline file');", ''],
  ['mom', 'compare: the arm gate is not checked', "G.checkGate(b, A.gate, A, 'arm file');", ''],
  [
    'mom',
    'compare: the baseline is not checked for blindness',
    "G.checkMeasured(x.aggregate, 'the baseline",
    "void ('the baseline"
  ],
  [
    'mom',
    'compare: the arm is not checked for blindness',
    "G.checkMeasured(y.aggregate, 'arm '",
    "void ('arm '"
  ],
  ['mom', 'compare: nothing compared passes', 'if (!judged)\n    G.refuse(', 'if (false)\n    G.refuse('],
  ['mom', 'run: the gate hash is not recorded', 'gate: G.gateHash(GATE), ', ''],
  [
    'pcli',
    'report: the baseline file gate is not checked',
    "var gh = G.checkGate(docB, gateFile, A, 'baseline file');",
    'var gh = G.gateHash(gateFile);'
  ],
  ['pcli', 'report: the arm file gate is not checked', "G.checkGate(docA, gateFile, A, 'arm file');", ''],
  ['pcli', 'report: no baseline arm passes', 'if (!docB.arms[baseName]) G.refuse(', 'if (false) G.refuse('],
  [
    'pcli',
    'report: --strict skips a missing respawn arm',
    'if (A.strict && docB.arms[baseName].respawn[r] && !arm)',
    'if (false)'
  ],
  [
    'pcli',
    'report: the baseline is not checked for blindness',
    "G.checkMeasured(base.aggregate, 'the baseline",
    "void ('the baseline"
  ],
  [
    'pcli',
    'report: the arm is not checked for blindness',
    "G.checkMeasured(arm.aggregate, 'arm '",
    "void ('arm '"
  ],
  ['pcli', 'run: the options are not validated', 'G.validateRun(A, arms, ', 'G.validateRunOff(A, arms, '],
  ['pc', 'coverage: a baseline with no window passes', 'base.momentum.windows > 0 &&', 'true &&'],
  ['pc', 'coverage: a blind baseline passes', 'base.momentum.blind === 0 &&', 'true &&']
];

function run() {
  return cp.spawnSync(process.execPath, [check], { encoding: 'utf8', timeout: 300000 }).status;
}
function restore() {
  Object.keys(F).forEach(k => fs.writeFileSync(path.join(__dirname, F[k]), original[k]));
}
process.on('SIGINT', function () {
  restore();
  process.exit(130);
});

var missed = [];
try {
  if (run() !== 0) throw new Error('the check fails on the unmutated files');
  MUTANTS.forEach(function (m) {
    if (original[m[0]].indexOf(m[2]) < 0)
      throw new Error('mutant "' + m[1] + '": the text to change is not in ' + F[m[0]] + ': ' + m[2]);
    restore();
    fs.writeFileSync(path.join(__dirname, F[m[0]]), original[m[0]].replace(m[2], m[3]));
    var status = run();
    console.log((status !== 0 ? 'caught ' : 'MISSED ') + m[1]);
    if (status === 0) missed.push(m[1]);
  });
} finally {
  restore();
}
console.log(
  missed.length
    ? missed.length + ' of ' + MUTANTS.length + ' mutants missed: ' + missed.join('; ')
    : 'all ' + MUTANTS.length + ' mutants caught'
);
process.exit(missed.length ? 1 : 0);
