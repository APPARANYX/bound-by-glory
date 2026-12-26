#!/usr/bin/env node
/* Mutation check of the G1 gate: each change below weakens the gate, a measure or a frozen-set guard, and braid/g1-gate-check.cjs must
 * FAIL on it (the end-to-end part too, for the changes in the command line). The files are restored afterwards, also on an error or
 * an interrupt.
 *   node scripts/braid-handoff/census/generals/g1-gate-mutants.cjs
 * A mutant the check does not catch is a bar or a guard it does not test: the script exits 1. */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
var check = path.join(__dirname, '..', '..', '..', '..', 'braid', 'g1-gate-check.cjs');
var F = {
  gate: 'g1-gate.js',
  json: 'g1-gate.json',
  guard: 'census-guard.js',
  pc: 'principles-census.js',
  cli: 'principles-census-cli.js'
};
var original = {};
Object.keys(F).forEach(k => (original[k] = fs.readFileSync(path.join(__dirname, F[k]), 'utf8')));

// [file, what the mutant does, text, replacement, 'full' to run the end-to-end part, 'all' to replace every occurrence]
var MUTANTS = [
  // the bars themselves (g1-gate.json)
  ['json', 'main-effort ratio 0.70 -> 0.80', '"mainLongRatio": 0.7', '"mainLongRatio": 0.8'],
  ['json', 'main-effort count 7 -> 8', '"mainLongMax": 7', '"mainLongMax": 8'],
  ['json', 'men lost ratio 0.80 -> 0.90', '"lostLongRatio": 0.8', '"lostLongRatio": 0.9'],
  ['json', 'time ratio 1.10 -> 1.20', '"timeRatio": 1.1', '"timeRatio": 1.2'],
  ['json', 'captures 0.90 -> 0.80', '"captures": 0.9', '"captures": 0.8'],
  ['json', 'main-effort share 60% -> 50%', '"mainShare": 0.6', '"mainShare": 0.5'],
  ['json', 'samples with the share 90% -> 80%', '"shareSamples": 0.9', '"shareSamples": 0.8'],
  // the rules (g1-gate.js)
  [
    'gate',
    'a ratio against nothing passes',
    "if (typeof b !== 'number' || !isFinite(b) || b <= 0)",
    'if (false)'
  ],
  ['gate', 'the ratio is not held', 'var okR = c / b <= limit + 1e-9,', 'var okR = true,'],
  [
    'gate',
    'a candidate count that is missing passes a ratio',
    "if (typeof c !== 'number' || !isFinite(c) || c < 0)",
    'if (false)'
  ],
  ['gate', 'the count of 7 is not held', 'okM = max == null || c <= max;', 'okM = true;'],
  ['gate', 'time against no time passes', 'if (!(Tb > 0))', 'if (false)'],
  ['gate', 'no candidate battle-minutes passes the time rule', 'else if (T == null)', 'else if (false)'],
  [
    'gate',
    'a candidate capture count that is missing passes',
    "typeof am.captures !== 'number' || !isFinite(am.captures) || am.captures < 0",
    'false'
  ],
  ['gate', 'a split main effort passes', 'c.mainSplit === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'the power share is not held',
    'c.shareOk >= P.shareSamples * c.attackSamples - 1e-9 ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'unnamed secondary assaults pass', 'c.unnamedSecondary === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'additions to a culminated axis pass', 'c.culmAdds === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'an unmarked ledger passes the culminated rule', 'if (!marks)', 'if (false)'],
  ['gate', 'illegal reserve releases pass', 'rel.illegal === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'untraced reversals pass',
    'arm.timing.untracedReversals === 0 && arm.timing.dwellBreaks === 0 ? PASS : FAIL',
    'arm.timing.dwellBreaks === 0 ? PASS : FAIL'
  ],
  [
    'gate',
    'dwell breaks pass',
    'arm.timing.untracedReversals === 0 && arm.timing.dwellBreaks === 0 ? PASS : FAIL',
    'arm.timing.untracedReversals === 0 ? PASS : FAIL'
  ],
  ['gate', 'a beliefs violation passes', 'vio.length ? FAIL : PASS', 'PASS'],
  [
    'gate',
    'a missing static scan passes',
    'vio ? (vio.length ? FAIL : PASS) : PENDING',
    'vio ? (vio.length ? FAIL : PASS) : PASS'
  ],
  ['gate', 'a reset leak passes', 'ctx.reset.leaks.length ? FAIL : PASS,', 'PASS,'],
  ['gate', 'an unmeasured reset passes', 'if (!ctx.reset)', 'if (false)'],
  [
    'gate',
    'a missing reset leak list passes',
    'else if (!Array.isArray(ctx.reset.leaks))',
    'else if (false)'
  ],
  ['gate', 'a blind decision passes', 'arm.know.blindDecisions === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'no decisions is not pending', 'if (!arm.know.decisions)', 'if (false)'],
  ['gate', 'an early-judged axis passes', 'arm.know.earlyJudged === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'the baseline file is not frozen',
    "var fb = G.checkFrozenResult(docB, M, 'the baseline file');",
    'var fb = docB.frozen;'
  ],
  [
    'gate',
    'the candidate may be on another set',
    "G.checkFrozenResult(docA, M, 'the candidate file', fb)",
    "G.checkFrozenResult(docA, M, 'the candidate file')"
  ],
  ['gate', 'a changed G1 gate is judged', 'if (d.g1Gate !== gh)', 'if (false)'],
  ['gate', 'a blind or empty arm is judged', "G.checkMeasured(arm, 'arm '", "void ('arm '"],
  [
    'gate',
    'a blind or empty baseline is judged',
    "G.checkMeasured(base, 'the baseline",
    "void ('the baseline"
  ],
  ['gate', 'a pending rule passes', '(fail || pending ? 1 : 0)', '(fail ? 1 : 0)'],
  // named support missions (Kit 8063139231)
  ['pc', 'an incomplete trace is a legal mission', "if (!m) reasons.push('incomplete');", ''],

  ['pc', 'a mission with the wrong focus is legal', "reasons.push('focus')", 'void 0'],
  [
    'pc',
    'a mission with no main effort attacking is legal',
    "if (!mainObj) reasons.push('notAttacking')",
    'if (false) void 0'
  ],
  ['pc', 'a mission beside a stuck main effort is legal', "reasons.push('stuck')", 'void 0'],
  ['pc', 'a mission with under 60% is legal', "reasons.push('share')", 'void 0'],

  ['pc', 'holding any objective allows a mission', 'initialHeld.indexOf(o) < 0', 'true'],
  [
    'pc',
    'holding uses true owners instead of the HQ beliefs',
    'var heldNow = believedHeld(s0, ev.side),',
    'var heldNow = Object.keys(s0.owners).filter(o => s0.owners[o] === mine),'
  ],
  [
    'pc',
    'a stalled window is not stuck',
    "if (w && (w.status === 'stalled' || w.status === 'bleeding')) reasons.push('stuck');",
    "if (w && (w.status === 'bleeding')) reasons.push('stuck');"
  ],
  [
    'pc',
    'a bleeding window is not stuck',
    "if (w && (w.status === 'stalled' || w.status === 'bleeding')) reasons.push('stuck');",
    "if (w && (w.status === 'stalled')) reasons.push('stuck');"
  ],
  ['pc', 'a consolidation mid-mission is legal', 'if (!gj || gj.consolidate || !gj.focus) {', 'if (false) {'],
  [
    'pc',
    'a consolidation with a focus is legal',
    'if (!gj || gj.consolidate || !gj.focus) {',
    'if (!gj || !gj.focus) {'
  ],
  ['pc', 'a focus change does not end a mission', 'if (m && gj.focus !== m[3]) break;', 'if (false) break;'],
  [
    'pc',
    'an order at the event sample is missed',
    'if (Math.abs(trace.samples[k0].t - ev.t) > 1e-6) k0++;',
    'k0++;'
  ],
  ['pc', 'a culminated axis mid-mission is legal', 'if (culminated(ev.side, A, sj.t)) {', 'if (false) {'],
  [
    'pc',
    'a mission goes on after the squad left',
    "if (!oj || oj.posture !== 'assault' || oj.obj !== A) break;",
    ''
  ],
  ['pc', 'a mission order is looked for only in one sample', 'q <= k0 + 1 &&', 'q <= k0 &&'],
  [
    'pc',
    'legal samples are counted as unnamed',
    "if (sup.legal[side + '|' + sq + '|' + smp.t]) supportSamples++;",
    'if (false) supportSamples++;'
  ],
  ['pc', 'a capture is carried by a mission two samples back', 'a[trace.samples[i - 1].t] ||', 'false ||'],
  [
    'pc',
    'a capture is carried by a mission only one sample back',
    '(i > 1 && a[trace.samples[i - 2].t])',
    'false'
  ],
  ['pc', 'a capture by the enemy is carried', "after !== 'us' && after !== 'ge'", 'false'],
  [
    'pc',
    'the trace need not name the squad and focus',
    'beside the main effort at (\\w+) \\(main effort (\\d+)% of the reported power\\)$/',
    'beside the main effort at (\\w+).*$/'
  ],
  ['gate', 'an illegal support mission passes', 'illegal === 0 ? PASS : FAIL,', 'PASS,'],
  ['gate', 'missing support counts pass', '].every(k => okNum(c[k])) &&', '].every(k => true) &&'],
  ['gate', 'a missing support breakdown passes', '      c.supportIllegal &&\n', '      true &&\n'],
  ['gate', 'a missing reason count passes', 'P_REASONS.every(r => okNum(c.supportIllegal[r]))', 'true'],
  ['gate', 'a candidate with no support measure is judged', 'if (!haveSupport)\n', 'if (false)\n'],
  [
    'gate',
    'an unattacked run has a support verdict',
    "add('g1.support', SUPPORT_ROW, PENDING, 'no attacking sample: no denominator');",
    ''
  ],
  // displacements (Sol 8064168462, option 3)
  ['gate', 'an unproductive displacement passes', 'dd.unproductive === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'a missing displacement measure passes',
    "if (!dd || !['all', 'unproductive', 'untraced', 'stale', 'noResult'].every(k => okNum(dd[k])))",
    'if (false)'
  ],
  [
    'gate',
    'a missing reason count passes',
    "['all', 'unproductive', 'untraced', 'stale', 'noResult'].every(k => okNum(dd[k]))",
    "['all', 'unproductive'].every(k => okNum(dd[k]))"
  ],
  ['gate', 'the counterfactual goes negative', 'Math.max(0, bd.all - dd.all)', '(bd.all - dd.all)'],
  ['pc', 'a displacement need not be traced', "if (!traced) reasons.push('untraced');", ''],
  [
    'pc',
    'a stale displacement is judged fresh',
    'if (!r || !(r[0] <= 30) || r[5]) fresh = false;',
    'if (false) fresh = false;'
  ],
  [
    'pc',
    'one stale mover is hidden by a fresh one',
    'taking.forEach(function (sq) {',
    'taking.slice(0, 1).forEach(function (sq) {'
  ],
  ['pc', 'a displacement need not pay', "if (!paid) reasons.push('noResult');", ''],
  ['pc', 'the freshness bar 30 s -> 60 s', 'r[0] <= 30', 'r[0] <= 60'],
  ['pc', 'the gain bar 15 m -> 5 m', '(n && gain / n >= 15)', '(n && gain / n >= 5)'],
  [
    'pc',
    'the result window 150 s -> 400 s',
    'trace.samples[q].t <= smp.t + 150 + 1e-6 && !paid',
    'trace.samples[q].t <= smp.t + 400 + 1e-6 && !paid'
  ],
  [
    'pc',
    'a capture before the order counts',
    'sq.owners[cur] === mine && smp.owners[cur] !== mine',
    'sq.owners[cur] === mine'
  ],
  [
    'pc',
    'the capture of the destination does not count',
    '(sq.owners[cur] === mine && smp.owners[cur] !== mine)',
    'false'
  ],
  [
    'pc',
    'a move on after the axis was taken is a displacement',
    'from === cur || smp.owners[from] === mine',
    'from === cur'
  ],
  [
    'pc',
    'a consolidation does not break the chain',
    'if (!cur) return void (prev = null);',
    'if (!cur) return;'
  ],
  ['pc', 'no change is a displacement', '!from || from === cur ||', '!from ||'],
  [
    'pc',
    'a trace of another displacement traces this one',
    "new RegExp('^weight from ' + from + ' to ' + cur + '\\\\b')",
    "new RegExp('^weight from ')"
  ],
  [
    'pc',
    'a trace made 10 s before the change is too early',
    'e.t >= t0 - 10 - 1e-6 &&\n',
    'e.t >= t0 - 100 - 1e-6 &&\n'
  ],
  [
    'pc',
    'a trace 5 s after the change is too late',
    'e.t <= smp.t + 5 + 1e-6\n      );',
    'e.t <= smp.t + 50 + 1e-6\n      );'
  ],
  ['pc', 'a displacement counts the other side too', 'e.side === side &&\n          e.action', 'e.action'],
  [
    'pc',
    'an unproductive displacement is counted for each reason',
    'out.unproductive++;',
    'out.unproductive += reasons.length;'
  ],
  ['pc', 'reasons are not counted', 'reasons.forEach(r => out[r]++);', ''],
  [
    'pc',
    'only the first side is watched',
    '[0, 1].forEach(function (side) {\n    var mine = side === 0 ?',
    '[0].forEach(function (side) {\n    var mine = side === 0 ?'
  ],
  [
    'pc',
    'the weight-from traces are not counted',
    "e => e.action === 'axis' && /^weight from \\w+ to \\w+/.test(e.why || '')",
    'e => false'
  ],
  [
    'gate',
    'the weight-from count is not shown',
    "(okNum(dd.weightEvents) ? dd.weightEvents : 'n/a')",
    "'n/a'"
  ],
  // the frozen sets (census-guard.js)
  ['guard', 'an edited frozen hash is accepted', 'setHash(battles) !== def.hash ||', 'false ||'],
  [
    'guard',
    'edited frozen battles are accepted',
    'JSON.stringify(battles) !== JSON.stringify(def.battles)',
    'false'
  ],
  ['guard', 'an extra case option is not frozen', 'if (Object.keys(extra).length) b.extra = extra;', ''],
  ['guard', 'a partial frozen run is accepted', 'if (A.only) refuse(', 'if (false) refuse('],
  [
    'guard',
    'one respawn setting of a frozen set is accepted',
    "if (A.respawn !== undefined && A.respawn !== 'off,on')",
    'if (false)'
  ],
  ['guard', 'another seed offset is accepted', "+A['seed-offset'] !== f.offset", 'false'],
  ['guard', 'a frozen run needs no head', "if (!HEAD.test(String(A.head || '')))", 'if (false)'],
  ['guard', 'an arm may replace the frozen battle', 'if (opts && opts[k] !== undefined)', 'if (false)'],
  ['guard', 'a result that is not frozen is judged', 'if (!f) refuse(', 'if (false) refuse('],
  ['guard', 'a result with no head is judged', 'if (!f.head) refuse(', 'if (false) refuse('],
  ['guard', 'a result with an invalid head is judged', 'if (!HEAD.test(String(f.head)))', 'if (false)'],
  ['guard', 'a result records another offset', 'if (f.offset !== now.offset)', 'if (false)'],
  ['guard', 'a result was run at another offset', 'if (doc.seedOffset !== now.offset)', 'if (false)'],
  ['guard', 'a result was run at another length', 'if (doc.seconds !== 600)', 'if (false)'],
  [
    'guard',
    'a partial frozen result is judged',
    'if (got.length !== expected.length || got.some((k, i) => k !== expected[i]))',
    'if (false)'
  ],
  [
    'guard',
    'a frozen result with a missing respawn is judged',
    "if (!rd) refuse(label + ' arm ' + n + ' has no respawn ' + r + ' battles: the frozen set has both');",
    'if (!rd) return;'
  ],
  ['guard', 'a result of an edited set is judged', 'if (now.hash !== f.hash)', 'if (false)'],
  ['guard', 'a result of another sets file is judged', 'if (f.file !== now.file)', 'if (false)'],
  [
    'guard',
    'a candidate on another set is judged',
    'if (want && (f.name !== want.name || f.hash !== want.hash))',
    'if (false)'
  ],
  [
    'guard',
    'a candidate on another hash of the set is judged',
    'f.name !== want.name || f.hash !== want.hash',
    'f.name !== want.name'
  ],
  // the measures (principles-census.js)
  ['pc', 'a stale report counts for the power share', 'r[0] > 30) return;', 'r[0] > 300) return;'],
  [
    'pc',
    'the measure counts a share of 50% (the gate says 60%)',
    'var MAIN_SHARE = 0.6;',
    'var MAIN_SHARE = 0.5;'
  ],
  [
    'pc',
    'the power share of the attacking samples is not the constant',
    'if (pw.movable > 0 && pw.main >= MAIN_SHARE * pw.movable - 1e-9) shareOk++;',
    'if (pw.movable > 0 && pw.main >= 0.5 * pw.movable - 1e-9) shareOk++;'
  ],
  [
    'pc',
    'the power share of a support mission is not the constant',
    'if (!(pw.movable > 0 && pw.main >= MAIN_SHARE * pw.movable - 1e-9)) reasons.push',
    'if (!(pw.movable > 0 && pw.main >= 0.5 * pw.movable - 1e-9)) reasons.push'
  ],
  [
    'pc',
    'the reserve counts as movable',
    "o.role === 'reserve' || o.role === 'garrison' || !r",
    "o.role === 'garrison' || !r"
  ],
  [
    'pc',
    'a garrison counts as movable',
    "o.role === 'reserve' || o.role === 'garrison' || !r",
    "o.role === 'reserve' || !r"
  ],
  ['pc', 'a named role is an unnamed assault', '!NAMED[o.role]', 'true'],
  ['pc', 'an assault on the main objective is a second assault', 'o.obj !== mainObj &&', 'true &&'],
  ['pc', 'culminated additions are not counted', 'culmAdds++;', 'void 0;'],
  ['pc', 'culminated additions for ever', 'n.t - SAMPLE - te < 150', 'n.t - SAMPLE - te < 1500', null, 'all'],
  ['pc', 'culminated marks are not counted', "/^culminated at \\w+/.test(e.why || '')", 'false'],
  // the command line (principles-census-cli.js), with the end-to-end part
  ['cli', 'a frozen run uses its own offset', 'off = F.offset;', 'void 0;', 'full'],
  [
    'cli',
    'a frozen run may skip the reset check',
    "if (A['no-reset-check']) G.refuse(",
    'if (false) G.refuse(',
    'full'
  ],
  ['cli', 'a frozen run is not recorded', 'frozen: F || undefined,', '', 'full'],
  ['cli', 'the G1 gate hash is not recorded', 'g1Gate: F ?', 'g1Gate: false ?', 'full'],
  ['cli', 'a frozen run may be of another length', '+A.seconds !== 600', 'false', 'full']
];

function run(full) {
  return cp.spawnSync(process.execPath, [check], {
    encoding: 'utf8',
    timeout: 400000,
    env: Object.assign({}, process.env, full ? {} : { G1_CHECK_NO_BATTLE: '1' })
  }).status;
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
  if (run(true) !== 0) throw new Error('the check fails on the unmutated files');
  MUTANTS.forEach(function (m) {
    if (original[m[0]].indexOf(m[2]) < 0)
      throw new Error('mutant "' + m[1] + '": the text to change is not in ' + F[m[0]] + ': ' + m[2]);
    restore();
    var text = m[5] === 'all' ? original[m[0]].split(m[2]).join(m[3]) : original[m[0]].replace(m[2], m[3]);
    fs.writeFileSync(path.join(__dirname, F[m[0]]), text);
    // the report paths run only end to end
    var full =
      m[4] === 'full' ||
      (m[0] === 'gate' && original.gate.indexOf(m[2]) > original.gate.indexOf('function report'));
    var status = run(full);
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
