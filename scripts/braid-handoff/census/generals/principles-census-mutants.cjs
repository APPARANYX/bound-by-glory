#!/usr/bin/env node
/* Mutation check of principles-census.js: each change below must make braid/principles-census-check.cjs FAIL.
 *   node scripts/braid-handoff/census/generals/principles-census-mutants.cjs
 * The file is restored afterwards, also on an error or an interrupt. A mutant the check does not catch is a rule or a measure it
 * does not test: the script exits 1. (momentum-census-mutants.cjs does the same for the momentum census.) */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
var file = path.join(__dirname, 'principles-census.js');
var check = path.join(__dirname, '..', '..', '..', '..', 'braid', 'principles-census-check.cjs');
var original = fs.readFileSync(file, 'utf8');

var MUTANTS = [
  // P1
  ['stale decision: 30 s -> 45 s', 'if (freshest > 30) blind++;', 'if (freshest > 45) blind++;'],
  ['stale decision never counted', 'if (freshest > 30) blind++;', 'if (false) blind++;'],
  ['age bucket edges shifted', 'var AGE_EDGES = [5, 10, 15, 30];', 'var AGE_EDGES = [5, 10, 20, 30];'],
  ['static scan lets rt.i.hp through', 'var ALLOWED_I = { alive: 1,', 'var ALLOWED_I = { hp: 1, alive: 1,'],
  ['static scan lets rt.f.stress through', 'var ALLOWED_F = { x: 1,', 'var ALLOWED_F = { stress: 1, x: 1,'],
  [
    'static scan ignores aliases',
    'while ((am = are.exec(code))) alias[am[1]] = am[2];',
    'while ((am = are.exec(code))) void 0;'
  ],
  ['static scan lets rt.bodies through', 'var ALLOWED_RT = {', 'var ALLOWED_RT = {\n  bodies: 1,'],
  // P2
  ['strength: twice -> three times', '>= 2 * weakest', '>= 3 * weakest'],
  ['strength: four more -> two more', 'enemy(g.focus) - weakest >= 4', 'enemy(g.focus) - weakest >= 2'],
  ['strength: comparable 1.5 x -> 3 x the distance', '<= 1.5 * dChosen', '<= 3 * dChosen'],
  // P3
  [
    'one main effort: never split',
    'if (Object.keys(main).length > 1) mainSplit++;',
    'if (false) mainSplit++;'
  ],
  ['trickle: 90 s -> 20 s', 'n.t - lastAdd[n.obj] <= 90', 'n.t - lastAdd[n.obj] <= 20'],
  ['trickle: the ledger mark counts the same sample', 'te <= n.t - SAMPLE + 1e-6', 'te <= n.t + 1e-6'],
  ['R/A: decisions of any window', 'x.t0 + 30 < n.t + 1e-6 && n.t <= x.t0 + 60 + 1e-6', 'n.t <= x.t0 + 600'],
  ['R/A: a reserve released counted as a decision', "(n.before && n.before.role === 'reserve')", 'false'],
  ['relief: C under 2.0 -> under 1.0', '+m[3] < 2.0', '+m[3] < 1.0'],
  // P4
  [
    'reserve release: backstop legal',
    'var LEGAL_RELEASE = /^(exploit',
    'var LEGAL_RELEASE = /^(at 4 min|exploit'
  ],
  ['reserve release: plug not legal', '|plug: enemy at \\w+)/', ')/'],
  ['reversal window 90 s -> 150 s', 'seq[i].t - seq[i - 2].t <= 90', 'seq[i].t - seq[i - 2].t <= 150'],
  ['dwell 60 s -> 30 s', 'shifts[s].t - shifts[s - 1].t < 60', 'shifts[s].t - shifts[s - 1].t < 30'],
  ['latency: any mark counts, even before the stall', 'ts = (marks[side', 'ts0 = (marks[side'],
  // P5
  ['L: man-minutes of a window 30 s -> 60 s', 'manMin += (w.men * 30) / 60;', 'manMin += (w.men * 60) / 60;'],
  ['long stall: 3 windows -> 2', 'run.length >= M.LONG_WINDOWS', 'run.length >= 2'],
  ['distress pinned: 10 m past r -> 30 m', 'ob.r + 10', 'ob.r + 30'],
  ['distress pinned: moved 5 m -> 8 m', 'moved < 5 &&', 'moved < 8 &&'],
  ['distress pinned: stress 0.4 -> 0.6', 'r[2] >= 0.4', 'r[2] >= 0.6'],
  ['distress overrun: contact 30 m -> 50 m', 'c[1]) <= 30 && r[1]', 'c[1]) <= 50 && r[1]'],
  ['distress overrun: strength 0.6 -> 0.8', 'r[1] <= 0.6', 'r[1] <= 0.8'],
  ['distress overrun: drop 0.15 -> 0.30', 'o0[1] - r[1] >= 0.15', 'o0[1] - r[1] >= 0.3'],
  ['distress surrounded: 210 -> 150 degrees', '>= 210', '>= 150'],
  [
    'distress route: 90 degrees -> 45',
    '(ang * 180) / Math.PI > 90;\n        var clear',
    '(ang * 180) / Math.PI > 45;\n        var clear'
  ],
  ['distress route: first 30 m -> 0 m', 'for (var d = 30; d < len', 'for (var d = 0; d < len'],
  ['distress route: contact within 40 m -> 5 m', '< 40)) clear = false', '< 5)) clear = false'],
  ['distress: report older than 20 s still counts', 'if (!c || r[0] > 20) return;', 'if (!c) return;'],
  [
    'distress: episode gap 60 s -> 5 s',
    'if (ep && smp.t - ep.last <= 60) {',
    'if (ep && smp.t - ep.last <= 5) {'
  ],
  ['distress: destroyed at 1 man -> 0', 'if (n1 <= 1) cell.destroyed++', 'if (n1 <= 0) cell.destroyed++'],
  [
    'relief rule 3 limit: half -> all',
    "/ 2),\n      'episodes',\n      db.episodes",
    "),\n      'episodes',\n      db.episodes"
  ],
  // G1 substrate, G2 and the new measures
  ['epoch: 45 s -> 20 s', 'smp.t - trace.samples[q].t <= 45', 'smp.t - trace.samples[q].t <= 20'],
  [
    'epoch: one early squad allowed',
    'if (a.squads > steady) earlyJudged++;',
    'if (a.squads > steady + 1) earlyJudged++;'
  ],
  ['shift: 15 m -> 25 m', 'best >= 15 || taken', 'best >= 25 || taken'],
  ['shift: the objective taken does not count', 'best >= 15 || taken', 'best >= 15'],
  ['shift: 150 s -> 60 s to observe', 'ev.t + 150 > last + 1e-6', 'ev.t + 60 > last + 1e-6'],
  [
    'shift: a shift to defence is a destination',
    'if (!dest) return void out.toDefence++;',
    'if (!dest) return void out.toDefence++, out.observable++;'
  ],
  ['T: a long window is a minute', 'longMin += run.length * 0.5;', 'longMin += run.length * 1;'],
  ['posture: closing 5 m -> 50 m', 'if (d1 < d0 - 5) closed++;', 'if (d1 < d0 - 50) closed++;'],
  ['posture: a report 15 s -> 30 s old is fresh', 'f.reps[ep.sq][0] <= 15', 'f.reps[ep.sq][0] <= 30'],
  ['posture: a short battle is observable', 'if (k1 - k0 < 60 / SAMPLE) return;', 'if (false) return;'],
  [
    'posture: only advance is an attack',
    "act === 'advance' || act === 'bound' || act === 'clear'",
    "act === 'advance'"
  ],
  [
    'relief arrival: 40 m -> 400 m',
    '<= 40) {\n          arrived = true;',
    '<= 400) {\n          arrived = true;'
  ],
  ['relief arrival: after the squad is destroyed', 'if (D.length <= 1) break;', ''],
  [
    'relief into bad: culminated axis ignored',
    '!!m[6] || !!(obj && axes[obj] && axes[obj].culminated)',
    '!!m[6]'
  ],
  ['mobility: 5 m of movement -> 0.5 m', 'if (d < 5) return;\n      h[', 'if (d < 0.5) return;\n      h['],
  ['mobility: buckets 0.2 -> 0.4 m/s', 'Math.floor(d / 30 / 0.2)', 'Math.floor(d / 30 / 0.4)'],
  ['mobility: a first order counts as a change', '.filter(n => n.before)', ''],
  [
    'rule: a late relief passes',
    'median(ratios) <= P.arriveRatio + 1e-9 ? PASS : FAIL',
    'true ? PASS : FAIL'
  ],
  [
    'rule: reliefs arriving not judged',
    'arm.conc.reliefArrived >= P.reliefArrive * arm.conc.reliefs - 1e-9 ? PASS : FAIL',
    'true ? PASS : FAIL'
  ],
  ['rule: reset leaks pass', 'ctx.reset.leaks.length ? FAIL : PASS', 'PASS'],
  [
    'rule: reset not measured is a pass',
    "if (!ctx.reset)\n    add(\n      'P1',\n      'reset.leaks',",
    "if (false)\n    add(\n      'P1',\n      'reset.leaks',"
  ],
  ['rule: the report bar is not held', 'v != null && v >= P.reportFresh', 'true'],
  ['rule: churn passes', 'ch <= chb + P.churnAdd + 1e-9 ? PASS : FAIL', 'true ? PASS : FAIL'],
  ['rule: T passes', 'T / Tb <= P.T + 1e-9 ? PASS : FAIL', 'true ? PASS : FAIL'],
  [
    'rule: unproductive shifts pass',
    'sh0.productive >= P.shiftProductive * sh0.observable - 1e-9 ? PASS : FAIL',
    'true ? PASS : FAIL'
  ],
  ['rule: shifts judged on any denominator', 'if (sh0.observable < P.minShifts)', 'if (false)'],
  ['static: a new require is allowed', "rm[1] !== '../core/tactics.js' &&", 'false &&'],
  [
    'reset: every key is a leak or none',
    ".forEach(k => (new RegExp('\\\\brt\\\\.' + k + '\\\\b').test(src) ? leaks : other).push(k));",
    '.forEach(k => other.push(k));'
  ],
  [
    'distress decisions: a pull back needs no report',
    "(m = /^(?:pull back|relief of|hold) ([\\w-]+)/.exec(ev.why || ''))",
    "(m = /^(?:pullback) ([\\w-]+)/.exec(ev.why || ''))"
  ],
  ['aggregate: speed histogram concatenated', "k === 'ageHist' || k === 'speedHist'", "k === 'ageHist'"],
  // P7
  ['morale: stress 0.8 -> 0.5', 'r[2] < 0.8', 'r[2] < 0.5'],
  // rules
  [
    'rule: strength compares the wrong way',
    'rs <= (rb || 0) + P.strengthSlack ? PASS : FAIL',
    'rs >= (rb || 0) + P.strengthSlack ? PASS : FAIL'
  ],
  ['rule: R/A ignores the respawn-on half', "ctx.respawn === 'on' ? P.raOn * rbb : rbb", 'rbb'],
  ['rule: latency can be worse than baseline', 'lm >= (lb || 0) - 1e-9 ? PASS : FAIL', 'true ? PASS : FAIL'],
  ['rule: reserve illegal allowed', 'rel.illegal === 0 ? PASS : FAIL', 'true ? PASS : FAIL'],
  ['rule: reserve judged with the flag off too', "if (!flagOn('axisLedger'))", 'if (false)'],
  ['rule: E/D/L passes at any ratio', 'x[1] / x[2] <= x[3] + 1e-9 ? PASS : FAIL', 'true ? PASS : FAIL'],
  [
    'rule: a missing denominator passes',
    "return add(principle, id, name, cls, PENDING, 'no denominator (' + (unit || '') + ')');",
    'void 0;'
  ],
  ['rule: static scan not applied', 'ctx.scan.violations.length ? FAIL : PASS', 'PASS'],
  ['rule: blind or thin coverage not applied', 'cov ? PASS : FAIL', 'PASS'],
  ['rule: relief slice judged when absent', "if (!flagOn('distressRelief')) {", 'if (false) {'],
  [
    'rule: coverage 0.5 -> 0',
    'arm.momentum.windows >= P.coverage * base.momentum.windows',
    'arm.momentum.windows >= 0'
  ],
  ['aggregate: histograms concatenated', "else if (k === 'ageHist' || k === 'speedHist')", 'else if (false)']
];

function run() {
  var r = cp.spawnSync(process.execPath, [check], {
    encoding: 'utf8',
    timeout: 300000,
    env: Object.assign({}, process.env, { PRINCIPLES_CHECK_NO_BATTLE: '1' })
  }); // the observers are not mutated: no real battle each time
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
    ? missed.length + ' of ' + MUTANTS.length + ' mutants missed: ' + missed.join('; ')
    : 'all ' + MUTANTS.length + ' mutants caught'
);
process.exit(missed.length ? 1 : 0);
