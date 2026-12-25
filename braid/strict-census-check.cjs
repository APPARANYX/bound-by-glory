#!/usr/bin/env node
/* Strict-mode guards of the census command lines (G0, Sol 8056982906): `blind > 0`, empty denominators and changed gate hashes
 * fail closed; an empty comparison is not "identical". Each scenario runs the real command lines on result files built here
 * (from one real 60 s battle, then altered) and states two things:
 *   expect   what the guarded tools do: the exit code (2 = cannot judge, 1 = a rule failed, 0 = judged and passed) and a message
 *   control  where the tools of d7905cc8 do not refuse: exit 0 (a silent pass), or [0, 1] where they judge the input and let the rules decide
 *           (exit 1 is a failed rule, never the refusal the input called for); the defect each guard closes
 *
 *   node braid/strict-census-check.cjs                     the guarded tools (CI)
 *   CENSUS_DIR=<checkout>/scripts/braid-handoff/census/generals node braid/strict-census-check.cjs --control
 *                                                          the control: every scenario with a `control` must exit 0 there
 * strict-census-mutants.cjs restores each silent pass in the tools and confirms this check fails on every one. */
'use strict';
var assert = require('assert');
var cp = require('child_process');
var fs = require('fs');
var os = require('os');
var path = require('path');
var HERE = path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals');
var DIR = process.env.CENSUS_DIR || HERE;
var CONTROL = process.argv.indexOf('--control') >= 0;
if (CONTROL && !process.env.CENSUS_DIR)
  throw new Error('--control needs CENSUS_DIR, the generals directory of the checkout to test (d7905cc8)');
var P = require(path.join(HERE, 'principles-census.js')); // to build the result files: the same on both sides
var M = require(path.join(HERE, 'momentum-census.js'));
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'strict-census-'));

/* ---- result files, from one real battle ---- */
var trace = P.record(
  { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, respawn: true, duration: 60 },
  60
);
var one = P.analyse(trace);
var gateOf = f =>
  require('crypto')
    .createHash('sha1')
    .update(fs.readFileSync(path.join(DIR, f)))
    .digest('hex')
    .slice(0, 12);
var clone = x => JSON.parse(JSON.stringify(x));

function momentumDoc(opts) {
  opts = Object.assign(
    {
      cases: ['c1', 'c2'],
      hash: n => 'h' + n,
      gate: true,
      windows: null,
      blind: null,
      respawns: ['off', 'on']
    },
    opts || {}
  );
  var mk = function () {
    var cases = {};
    opts.cases.forEach(c => (cases[c] = Object.assign({}, one.momentum, { hash: opts.hash(c) })));
    var agg = M.aggregate(opts.cases.map(c => cases[c]));
    if (opts.windows != null) agg.windows = opts.windows;
    if (opts.blind != null) agg.blind = opts.blind;
    return { cases: cases, aggregate: agg };
  };
  var arm = { opts: {}, respawn: {} };
  opts.respawns.forEach(r => (arm.respawn[r] = mk()));
  var doc = { seconds: 60, tool: 'momentum-census', arms: { baseline: arm } };
  if (opts.gate) doc.gate = opts.gate === true ? gateOf('momentum-gate.json') : opts.gate;
  return doc;
}
function withArms(base, arm) {
  var d = clone(arm);
  d.arms = { baseline: base.arms.baseline, flagged: arm.arms.baseline };
  return d;
}
function principlesDoc(opts) {
  opts = Object.assign({ gate: true, respawns: ['off', 'on'], patch: null }, opts || {});
  var mk = function () {
    var agg = P.aggregate([clone(one)]);
    if (opts.patch) opts.patch(agg);
    return { cases: { c1: one }, aggregate: agg };
  };
  var arm = {
    opts: {},
    root: null,
    respawn: {},
    scan: { reads: { 'rt.t': 1 }, violations: [] },
    reset: { leaks: [], other: [] }
  };
  opts.respawns.forEach(r => (arm.respawn[r] = mk()));
  var doc = { tool: 'principles-census', set: 'check', arms: { baseline: arm, flagged: clone(arm) } };
  if (opts.gate) doc.gate = opts.gate === true ? gateOf('principles-gate.json') : opts.gate;
  return doc;
}
var write = (name, doc) => {
  var f = path.join(tmp, name + '.json');
  fs.writeFileSync(f, JSON.stringify(doc));
  return f;
};
var EMPTY_GATE = path.join(tmp, 'empty-gate.json');
fs.writeFileSync(
  EMPTY_GATE,
  JSON.stringify({
    rules: [],
    params: JSON.parse(fs.readFileSync(path.join(DIR, 'principles-gate.json'))).params
  })
);
var emptyGateHash = require('crypto')
  .createHash('sha1')
  .update(fs.readFileSync(EMPTY_GATE))
  .digest('hex')
  .slice(0, 12);

function run(tool, args) {
  var r = cp.spawnSync(process.execPath, [path.join(DIR, tool + '-census.js')].concat(args), {
    encoding: 'utf8',
    timeout: 120000
  });
  return { code: r.status, text: (r.stdout || '') + (r.stderr || '') };
}

/* ---- scenarios ---- */
var S = [];
var scn = (name, tool, args, expect, msg, control) =>
  S.push({ name: name, tool: tool, args: args, expect: expect, msg: msg, control: control });

// momentum --identical
var base = momentumDoc();
var fBase = write('m-base', base);
scn(
  'identical: the same battles are identical (no false closure)',
  'momentum',
  ['--identical', fBase, fBase],
  0,
  /identical: every battle is the baseline/
);
scn(
  'identical: a differing trace hash fails, as before',
  'momentum',
  ['--identical', fBase, write('m-diff', momentumDoc({ hash: n => 'x' + n }))],
  1,
  /battles differ/
);
scn(
  'identical: two files that share no battle are not identical (Opus 8058680819)',
  'momentum',
  ['--identical', fBase, write('m-renamed', momentumDoc({ cases: ['r1', 'r2'] }))],
  2,
  /nothing compared/,
  0
);
scn(
  'identical: a battle the baseline lacks is not compared, so not identical',
  'momentum',
  ['--identical', fBase, write('m-extra', momentumDoc({ cases: ['c1', 'c2', 'c3'] }))],
  2,
  /not in the baseline/,
  0
);
scn(
  'identical: a battle without a trace hash on both sides is not identical',
  'momentum',
  [
    '--identical',
    write('m-nohash-a', momentumDoc({ hash: () => undefined })),
    write('m-nohash-b', momentumDoc({ hash: () => undefined }))
  ],
  2,
  /no trace hash/,
  0
);
scn(
  'identical: a baseline battle with no trace hash cannot be matched by an arm that has one',
  'momentum',
  ['--identical', write('m-nohash-base', momentumDoc({ hash: () => undefined })), fBase],
  2,
  /no trace hash/,
  [0, 1]
);
var partial = write('m-partial', momentumDoc({ cases: ['c1'] }));
scn(
  'identical: a baseline battle the arm did not run is not silently skipped',
  'momentum',
  ['--identical', fBase, partial],
  2,
  /baseline battles were not run/,
  0
);
var partialRespawn = write('m-partial-respawn', momentumDoc({ respawns: ['off'] }));
scn(
  'identical: a baseline respawn setting the arm did not run is not silently skipped',
  'momentum',
  ['--identical', fBase, partialRespawn],
  2,
  /baseline battles were not run/,
  0
);
scn(
  'identical: --subset allows a respawn setting to be left out',
  'momentum',
  ['--identical', fBase, partialRespawn, '--subset'],
  0,
  /baseline battles not run/
);
scn(
  'identical: --subset says comparing part of the set is the intent',
  'momentum',
  ['--identical', fBase, partial, '--subset'],
  0,
  /identical/
);
// momentum --compare
var armDoc = file => write(file, withArms(base, momentumDoc({ gate: emptyGateHash })));
var compareBase = (file, opts) => write(file, momentumDoc(Object.assign({ gate: emptyGateHash }, opts)));
scn(
  'compare: a healthy arm against the baseline under the gate both were made for is judged',
  'momentum',
  ['--compare', compareBase('m-base-healthy'), armDoc('m-arm'), '--gate', EMPTY_GATE, '--arm-b', 'flagged'],
  0,
  /respawn off/
);
scn(
  'compare: a baseline file made for another gate is refused',
  'momentum',
  ['--compare', fBase, armDoc('m-arm-basegate'), '--gate', EMPTY_GATE, '--arm-b', 'flagged'],
  2,
  /GATE CHANGED AFTER THE RUN/,
  0
);
scn(
  'compare: a baseline file with no gate recorded is refused',
  'momentum',
  [
    '--compare',
    write('m-nogate-base', momentumDoc({ gate: false })),
    armDoc('m-arm-nogate-base'),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /none recorded/,
  0
);
scn(
  'compare: no respawn setting in common is nothing compared',
  'momentum',
  [
    '--compare',
    compareBase('m-b-off', { respawns: ['off'] }),
    write('m-a-on', withArms(base, momentumDoc({ respawns: ['on'], gate: emptyGateHash }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /nothing compared/,
  0
);
scn(
  'compare: a blind baseline cannot judge',
  'momentum',
  [
    '--compare',
    compareBase('m-blindb', { blind: 7 }),
    armDoc('m-arm2'),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /baseline.*blind/,
  0
);
scn(
  'compare: a blind arm cannot be judged',
  'momentum',
  [
    '--compare',
    compareBase('m-base-blinda'),
    write('m-blinda', withArms(base, momentumDoc({ blind: 7, gate: emptyGateHash }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /arm flagged.*blind/,
  0
);
scn(
  'compare: an arm that measured no window cannot be judged',
  'momentum',
  [
    '--compare',
    compareBase('m-base-nowin'),
    write('m-nowin', withArms(base, momentumDoc({ windows: 0, gate: emptyGateHash }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /no axis window/,
  0
);
scn(
  'compare: results made for another gate are refused',
  'momentum',
  [
    '--compare',
    compareBase('m-base-gate'),
    write('m-gate', withArms(base, momentumDoc({ gate: 'deadbeef0000' }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /GATE CHANGED AFTER THE RUN/,
  0
);
scn(
  'compare: results with no gate recorded are refused',
  'momentum',
  [
    '--compare',
    compareBase('m-base-nogate'),
    write('m-nogate', withArms(base, momentumDoc({ gate: false }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged'
  ],
  2,
  /none recorded/,
  0
);
scn(
  'compare: --allow-gate-change judges, loudly',
  'momentum',
  [
    '--compare',
    compareBase('m-base-allow'),
    write('m-allow', withArms(base, momentumDoc({ gate: 'deadbeef0000' }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged',
    '--allow-gate-change'
  ],
  0,
  /allowed by --allow-gate-change/
);
scn(
  'compare: --strict never allows a changed gate',
  'momentum',
  [
    '--compare',
    compareBase('m-base-strict'),
    write('m-allow2', withArms(base, momentumDoc({ gate: 'deadbeef0000' }))),
    '--gate',
    EMPTY_GATE,
    '--arm-b',
    'flagged',
    '--allow-gate-change',
    '--strict'
  ],
  2,
  /under --strict/,
  0
);
// principles --report
var pBase = principlesDoc();
var pf = write('p-base', pBase);
scn(
  'principles: a healthy result is judged (exit 0 or 1, never 2)',
  'principles',
  ['--report', pf, '--arm-b', 'flagged'],
  [0, 1],
  /against baseline/
);
scn(
  'principles: a baseline with no window measured nothing',
  'principles',
  [
    '--report',
    write('p-nowin', principlesDoc({ patch: a => (a.momentum.windows = 0) })),
    '--arm-b',
    'flagged'
  ],
  2,
  /no axis window/,
  0
);
scn(
  'principles: a blind baseline cannot judge',
  'principles',
  ['--report', write('p-blind', principlesDoc({ patch: a => (a.momentum.blind = 4) })), '--arm-b', 'flagged'],
  2,
  /blind/,
  [0, 1]
);
scn(
  'principles: an arm with no battle in it cannot be judged',
  'principles',
  [
    '--report',
    write(
      'p-nobattle',
      (function () {
        var d = principlesDoc();
        d.arms.flagged.respawn.off.aggregate.battles = 0;
        return d;
      })()
    ),
    '--arm-b',
    'flagged'
  ],
  2,
  /has no battles/,
  [0, 1]
);
scn(
  'principles: results made for another gate are refused',
  'principles',
  ['--report', write('p-gate', principlesDoc({ gate: 'deadbeef0000' })), '--arm-b', 'flagged'],
  2,
  /GATE CHANGED AFTER THE RUN/
);
scn(
  'principles: --strict never allows a changed gate',
  'principles',
  [
    '--report',
    write('p-gate2', principlesDoc({ gate: 'deadbeef0000' })),
    '--arm-b',
    'flagged',
    '--allow-gate-change',
    '--strict'
  ],
  2,
  /under --strict/,
  [0, 1]
);
scn(
  'principles: --strict fails on a rule with no denominator (PENDING)',
  'principles',
  ['--report', pf, '--arm-b', 'flagged', '--strict'],
  1,
  /PENDING/
);
scn(
  'principles: --strict fails when the arm lacks a respawn setting the baseline has',
  'principles',
  [
    '--report',
    write(
      'p-miss',
      (function () {
        var d = principlesDoc();
        delete d.arms.flagged.respawn.on;
        return d;
      })()
    ),
    '--arm-b',
    'flagged',
    '--strict'
  ],
  2,
  /no respawn on battles/,
  null
);
scn(
  'principles: no baseline arm is refused',
  'principles',
  [
    '--report',
    write(
      'p-nobase',
      (function () {
        var d = principlesDoc();
        delete d.arms.baseline;
        return d;
      })()
    ),
    '--arm-b',
    'flagged'
  ],
  2,
  /no baseline arm/,
  null
);
// two files: the baseline file and the arm file are each held to the gate and to being measured
var pGood = principlesDoc();
var pf2 = write('p-good2', pGood);
scn(
  'principles (two files): a baseline file made for another gate is refused',
  'principles',
  ['--report', write('p2-badgate-base', principlesDoc({ gate: 'deadbeef0000' })), pf2, '--arm-b', 'flagged'],
  2,
  /GATE CHANGED AFTER THE RUN/
);
scn(
  'principles (two files): an arm file made for another gate is refused',
  'principles',
  ['--report', pf2, write('p2-badgate-arm', principlesDoc({ gate: 'deadbeef0000' })), '--arm-b', 'flagged'],
  2,
  /GATE CHANGED AFTER THE RUN/
);
scn(
  'principles (two files): a blind baseline file with a healthy arm cannot judge',
  'principles',
  [
    '--report',
    write('p2-blind-base', principlesDoc({ patch: a => (a.momentum.blind = 4) })),
    pf2,
    '--arm-b',
    'flagged'
  ],
  2,
  /the baseline.*blind/,
  [0, 1]
);
// run options, before any battle is played (control: the base runs a short battle and says nothing)
var QUICK = ['--only', 'village-7-3v3', '--seconds', '20', '--jobs', '2', '--no-reset-check'];
scn(
  'options: a misspelt --respawn is not a second, silent "off"',
  'principles',
  ['--respawn', 'on,onn'].concat(QUICK),
  2,
  /--respawn takes off, on/,
  0
);
scn(
  'options: a respawn setting listed twice would run the same battles twice and merge them',
  'principles',
  ['--respawn', 'on,on'].concat(QUICK),
  2,
  /lists a setting twice/,
  0
);
scn(
  'options: --seconds that is not a number',
  'principles',
  ['--seconds', 'abc', '--only', 'village-7-3v3'],
  2,
  /--seconds must be a positive number/
);
scn(
  'options: --seconds with no value',
  'principles',
  ['--seconds', '--only', 'village-7-3v3'],
  2,
  /needs a value/,
  0
);
scn(
  'options: --seed-offset that is not a whole number',
  'principles',
  ['--seed-offset', '1.5'].concat(QUICK),
  2,
  /--seed-offset/,
  null
);
scn(
  'options: --seed-offset with no value',
  'principles',
  ['--seed-offset'].concat(QUICK),
  2,
  /needs a value/,
  0
);
scn(
  'options: two arms with one name would merge their battles',
  'principles',
  ['--arm', 'a:', '--arm', 'a:x=1'].concat(QUICK),
  2,
  /two arms are called/,
  0
);
scn(
  'options: --root for an arm that does not exist runs another arm on this checkout',
  'principles',
  ['--arm', 'a:', '--root', 'b=' + tmp].concat(QUICK),
  2,
  /names no --arm/,
  0
);
scn(
  'options: --root with no braid/world.js',
  'principles',
  ['--arm', 'a:', '--root', 'a=' + tmp].concat(QUICK),
  2,
  /no braid\/world.js/,
  null
);
scn(
  'options (momentum): a misspelt --respawn',
  'momentum',
  ['--respawn', 'on,onn'].concat(QUICK.slice(0, 6)),
  2,
  /--respawn takes off, on/,
  0
);

/* ---- in-process and quick-run checks (the guarded tools only) ---- */
var UNITS = [];
var unit = (name, fn) => UNITS.push([name, fn]);
unit(
  'coverage rule: a baseline that measured no window, or was blind, is not a baseline (0 >= 0.5 x 0 would pass)',
  function () {
    var ctx = {
      opts: {},
      scan: { violations: [], reads: {} },
      params: JSON.parse(fs.readFileSync(path.join(HERE, 'principles-gate.json'))).params,
      respawn: 'off',
      reset: { leaks: [], other: [] }
    };
    var healthy = P.aggregate([clone(one)]);
    var verdict = (b, a) => P.rules(b, a, ctx).filter(r => r.id === 'know.coverage')[0].status;
    assert.equal(verdict(healthy, healthy), P.PASS);
    var empty = clone(healthy);
    empty.momentum.windows = 0;
    assert.equal(verdict(empty, empty), P.FAIL, 'no window on either side');
    assert.equal(verdict(empty, healthy), P.FAIL, 'a baseline with no window');
    var blind = clone(healthy);
    blind.momentum.blind = 3;
    assert.equal(verdict(blind, healthy), P.FAIL, 'a blind baseline against a healthy arm');
    assert.equal(verdict(healthy, blind), P.FAIL, 'a blind arm');
  }
);
unit('a run records the gate it will be judged by (momentum and principles)', function () {
  var q = ['--only', 'village-7-3v3', '--seconds', '20', '--respawn', 'off', '--jobs', '2'];
  var m = path.join(tmp, 'run-m.json'),
    p = path.join(tmp, 'run-p.json');
  assert.equal(run('momentum', q.concat(['--json', m])).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(m)).gate, gateOf('momentum-gate.json'));
  assert.equal(run('principles', q.concat(['--no-reset-check', '--json', p])).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(p)).gate, gateOf('principles-gate.json'));
});

var failed = 0,
  ran = 0;
S.forEach(function (s) {
  if (CONTROL && s.control == null) return;
  ran++;
  var r = run(s.tool, s.args);
  var want = CONTROL ? [].concat(s.control) : [].concat(s.expect);
  var ok = want.indexOf(r.code) >= 0 && (CONTROL || s.msg.test(r.text));
  if (!ok) {
    failed++;
    console.error(
      (CONTROL ? 'NOT A SILENT PASS ' : 'FAIL ') +
        s.name +
        ': exit ' +
        r.code +
        ', wanted ' +
        want.join(' or ') +
        (CONTROL ? '' : ' and ' + s.msg) +
        '\n  ' +
        r.text.split('\n').slice(0, 4).join('\n  ')
    );
  } else if (CONTROL)
    console.log(
      'silent pass on ' +
        path.basename(path.dirname(path.dirname(path.dirname(path.dirname(DIR))))) +
        ': ' +
        s.name +
        ' (exit 0)'
    );
});
if (!CONTROL)
  UNITS.forEach(function (u) {
    ran++;
    try {
      u[1]();
    } catch (e) {
      failed++;
      console.error('FAIL ' + u[0] + '\n  ' + String(e.message).split('\n').slice(0, 4).join('\n  '));
    }
  });
fs.rmSync(tmp, { recursive: true, force: true });
if (failed) {
  console.error(failed + ' of ' + ran + ' failed');
  process.exit(1);
}
console.log(
  CONTROL
    ? 'control: ' + ran + ' silent passes demonstrated on the checkout under test'
    : 'strict census: ' +
        ran +
        ' scenarios: every empty, blind, wrong-gate and misread-option path fails closed; healthy input is still judged'
);
