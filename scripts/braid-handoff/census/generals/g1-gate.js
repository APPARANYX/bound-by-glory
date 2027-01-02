'use strict';
/* The G1 gate (Sol 8056982906 section 2, "G1 - 60 s axis ledger, culmination and productive destination"), predeclared in g1-gate.json
 * and judged strictly on a frozen held-out set (census-sets.json). Each respawn arm is judged apart; C is the candidate, B the prior stack.
 * Strict: a rule with no denominator is PENDING and a PENDING fails the gate; a blind, empty or wrong-gate result, or one that is not the
 * whole frozen set run for a head, is refused (exit 2) and judges nothing.
 *
 *   node principles-census.js --frozen g1 --head <sha> --arm baseline: --arm cand:axisLedger=true --root cand=<checkout> --json g1.json
 *   node principles-census.js --g1 g1.json [--arm-b cand] [--base baseline]
 *   node principles-census.js --g1 base.json cand.json              (baseline from the first file, the candidate from the second)
 */
var fs = require('fs');
var path = require('path');
var G = require('./census-guard.js');
var GATE = path.join(__dirname, 'g1-gate.json');
var PASS = 'PASS',
  FAIL = 'FAIL',
  PENDING = 'PENDING';
var share = (n, d) =>
  typeof n === 'number' && isFinite(n) && n >= 0 && typeof d === 'number' && isFinite(d) && d > 0
    ? n / d
    : null;
var P_REASONS = require('./principles-census.js').SUPPORT_REASONS;
var UNNAMED =
  'zero unnamed secondary assaults (an off-focus assault that is not a named support mission meeting the stated rules; the full zero-secondary bar is G4)';
var SUPPORT_ROW =
  'zero illegal named support missions (traced by name, legal only under the stated rules); their counts and the captures they carry are the row';
var f3 = x => (x == null ? 'n/a' : (+x).toFixed(3));

/* base and arm: the principles aggregates of one respawn arm. ctx: {params, scan, reset}. Returns [{id, name, status, detail}]. */
function g1Rules(base, arm, ctx) {
  var P = ctx.params,
    R = [];
  var add = (id, name, status, detail) => R.push({ id: id, name: name, status: status, detail: detail });
  // a ratio rule: C/B <= limit (and an absolute count, if given); B must be nonzero, or there is nothing to improve on
  var ratio = (id, name, c, b, limit, max, unit) => {
    if (typeof b !== 'number' || !isFinite(b) || b <= 0)
      return add(
        id,
        name,
        PENDING,
        'the prior stack has no ' + unit + ' (' + b + '): no denominator, not a pass'
      );
    if (typeof c !== 'number' || !isFinite(c) || c < 0)
      return add(
        id,
        name,
        PENDING,
        'the candidate has no ' + unit + ' (' + c + '): no denominator, not a pass'
      );
    var okR = c / b <= limit + 1e-9,
      okM = max == null || c <= max;
    add(
      id,
      name,
      okR && okM ? PASS : FAIL,
      c + ' / ' + b + ' = ' + f3(c / b) + (max != null ? ', count ' + c + ' (needs <= ' + max + ')' : '')
    );
  };
  var bm = base.momentum,
    am = arm.momentum;
  ratio(
    'g1.mainLong',
    'main-effort long stalls: C/B <= ' + P.mainLongRatio + ' and C <= ' + P.mainLongMax,
    am.mainLongStalls,
    bm.mainLongStalls,
    P.mainLongRatio,
    P.mainLongMax,
    'main-effort long stalls'
  );
  ratio(
    'g1.lostLong',
    'men lost in all long stalls: C/B <= ' + P.lostLongRatio,
    am.lostInLong,
    bm.lostInLong,
    P.lostLongRatio,
    null,
    'men lost in long stalls'
  );
  var T = share(arm.preserve.longMin, arm.preserve.battleMin),
    Tb = share(base.preserve.longMin, base.preserve.battleMin);
  if (!(Tb > 0))
    add(
      'g1.time',
      'total all-axis long-stall time: C/B <= ' + P.timeRatio,
      PENDING,
      'the prior stack has no long-stall time: no denominator'
    );
  else if (T == null)
    add(
      'g1.time',
      'total all-axis long-stall time: C/B <= ' + P.timeRatio,
      PENDING,
      'the candidate has no battle-minutes: no denominator'
    );
  else
    add(
      'g1.time',
      'total all-axis long-stall time: C/B <= ' + P.timeRatio,
      T / Tb <= P.timeRatio + 1e-9 ? PASS : FAIL,
      f3(T) + ' / ' + f3(Tb) + ' per battle-minute = ' + f3(T / Tb)
    );
  if (typeof bm.captures !== 'number' || !isFinite(bm.captures) || bm.captures <= 0)
    add(
      'g1.captures',
      'captures: C/B >= ' + P.captures,
      PENDING,
      'the prior stack captured nothing: no denominator'
    );
  else if (typeof am.captures !== 'number' || !isFinite(am.captures) || am.captures < 0)
    add(
      'g1.captures',
      'captures: C/B >= ' + P.captures,
      PENDING,
      'the candidate has no capture count: no denominator'
    );
  else
    add(
      'g1.captures',
      'captures: C/B >= ' + P.captures,
      am.captures >= Math.ceil(P.captures * bm.captures - 1e-9) ? PASS : FAIL,
      am.captures + ' / ' + bm.captures + ' = ' + f3(am.captures / bm.captures)
    );
  // displacements (Sol 8064168462, option 3): the main effort leaving one attacked axis for another assault must pay, or not happen. The
  // positive rate of productive shifts is G4's. 0/0 passes: a forbidden-event invariant, not evidence of any shifting.
  var okNum = x => typeof x === 'number' && isFinite(x) && x >= 0;
  var dd = arm.displace,
    bd = base.displace;
  var DISPLACE_NAME =
    'zero unproductive displacements (a main-effort displacement must be traced, fresh, and gain 15 m or take the objective within 150 s)';
  if (!dd || !['all', 'unproductive', 'untraced', 'stale', 'noResult'].every(k => okNum(dd[k])))
    add(
      'g1.displacement',
      DISPLACE_NAME,
      PENDING,
      'the candidate has no displacement measure (missing or not a number): no evidence, not a pass'
    );
  else
    add(
      'g1.displacement',
      DISPLACE_NAME,
      dd.unproductive === 0 ? PASS : FAIL,
      dd.unproductive +
        '/' +
        dd.all +
        ' unproductive (untraced ' +
        dd.untraced +
        ', stale ' +
        dd.stale +
        ', no result ' +
        dd.noResult +
        ') of ' +
        (okNum(dd.weightEvents) ? dd.weightEvents : 'n/a') +
        ' weight-from traces; advisory counterfactual: the prior stack displaced ' +
        (bd && okNum(bd.all) ? bd.all : 'n/a') +
        ' times, this arm ' +
        dd.all +
        (bd && okNum(bd.all) ? ', so G1 removed ' + Math.max(0, bd.all - dd.all) : '')
    );
  var c = arm.conc;
  if (!(c.mainSamples > 0) || !(c.attackSamples > 0)) {
    add(
      'g1.oneMain',
      'exactly one main effort when attacking',
      PENDING,
      'no attacking sample: no denominator'
    );
    add(
      'g1.power',
      'the main effort holds >= ' +
        Math.round(P.mainShare * 100) +
        '% of the movable reported combat power in >= ' +
        Math.round(P.shareSamples * 100) +
        '% of attacking samples',
      PENDING,
      'no attacking sample: no denominator'
    );
    add('g1.unnamed', UNNAMED, PENDING, 'no attacking sample: no denominator');
    add('g1.support', SUPPORT_ROW, PENDING, 'no attacking sample: no denominator');
  } else {
    add(
      'g1.oneMain',
      'exactly one main effort when attacking',
      c.mainSplit === 0 ? PASS : FAIL,
      c.mainSplit + ' of ' + c.mainSamples + ' samples with the main effort on two objectives'
    );
    add(
      'g1.power',
      'the main effort holds >= ' +
        Math.round(P.mainShare * 100) +
        '% of the movable reported combat power in >= ' +
        Math.round(P.shareSamples * 100) +
        '% of attacking samples',
      c.shareOk >= P.shareSamples * c.attackSamples - 1e-9 ? PASS : FAIL,
      c.shareOk + ' of ' + c.attackSamples + ' attacking samples = ' + f3(c.shareOk / c.attackSamples)
    );
    add(
      'g1.unnamed',
      UNNAMED,
      c.unnamedSecondary === 0 ? PASS : FAIL,
      c.unnamedSecondary + ' squad-samples (the prior stack: ' + base.conc.unnamedSecondary + ')'
    );
    // named support missions (Kit 8063139231): legal under stated rules, and counted as their own row so the result they carry is seen
    // missing or non-number support counts are no evidence: PENDING, which fails strict mode (#1140's rule for every metric)
    var okNum = x => typeof x === 'number' && isFinite(x) && x >= 0;
    var haveSupport =
      [
        'supportMissions',
        'supportLegal',
        'supportUnseen',
        'supportSamples',
        'capturesSeen',
        'capturesBySupport'
      ].every(k => okNum(c[k])) &&
      c.supportIllegal &&
      P_REASONS.every(r => okNum(c.supportIllegal[r]));
    var bad = haveSupport
      ? P_REASONS.filter(r => c.supportIllegal[r]).map(r => r + ' ' + c.supportIllegal[r])
      : [];
    var illegal = haveSupport ? P_REASONS.reduce((n, r) => n + c.supportIllegal[r], 0) : 0;
    if (!haveSupport)
      add(
        'g1.support',
        SUPPORT_ROW,
        PENDING,
        'the candidate has no support-mission measure (missing or not a number): no evidence, not a pass'
      );
    else
      add(
        'g1.support',
        SUPPORT_ROW,
        illegal === 0 ? PASS : FAIL,
        c.supportMissions +
          ' missions traced (' +
          c.supportLegal +
          ' legal, ' +
          illegal +
          ' illegal' +
          (bad.length ? ': ' + bad.join(', ') : '') +
          '; ' +
          c.supportUnseen +
          ' not seen as an order), ' +
          c.supportSamples +
          ' squad-samples under legal missions; captures carried ' +
          c.capturesBySupport +
          ' of ' +
          c.capturesSeen
      );
  }
  var marks = (arm.timing.culmMarks || 0) + (c.culmAdds || 0);
  if (!marks)
    add(
      'g1.culmAdds',
      'zero additions to an axis the ledger marked culminated',
      PENDING,
      'the ledger marked no axis culminated in this arm: no denominator (is the ledger on?)'
    );
  else
    add(
      'g1.culmAdds',
      'zero additions to an axis the ledger marked culminated',
      c.culmAdds === 0 ? PASS : FAIL,
      c.culmAdds + ' additions to ' + arm.timing.culmMarks + ' marked axes'
    );
  var rel = arm.timing.release;
  add(
    'g1.release',
    'zero illegal reserve releases, published 0/N',
    rel.illegal === 0 ? PASS : FAIL,
    rel.illegal +
      '/' +
      rel.n +
      ' illegal (legal: exploit, plug; unnamed plug ' +
      rel.unnamedPlug +
      ', backstop ' +
      rel.backstop +
      ', held up ' +
      rel.heldUp +
      ', below 60% ' +
      rel.below60 +
      ', other ' +
      rel.other +
      ')'
  );
  add(
    'g1.reversals',
    'zero untraced A to B to A reversals and zero ledger breaks inside the 60 s dwell',
    arm.timing.untracedReversals === 0 && arm.timing.dwellBreaks === 0 ? PASS : FAIL,
    arm.timing.untracedReversals +
      ' untraced of ' +
      arm.timing.reversals +
      ' reversals, ' +
      arm.timing.dwellBreaks +
      ' dwell breaks'
  );
  // G0 integrity still holds
  var vio = ctx.scan && Array.isArray(ctx.scan.violations) ? ctx.scan.violations : null;
  add(
    'g1.beliefs',
    'the force tactics reads only beliefs and its own unit list (static)',
    vio ? (vio.length ? FAIL : PASS) : PENDING,
    vio ? (vio.length ? 'reads ' + vio.join(', ') : 'clean') : 'no static scan'
  );
  if (!ctx.reset)
    add('g1.reset', 'after reset(seed), nothing the force tactics keeps survives', PENDING, 'not measured');
  else if (!Array.isArray(ctx.reset.leaks))
    add(
      'g1.reset',
      'after reset(seed), nothing the force tactics keeps survives',
      PENDING,
      'no reset leak list'
    );
  else
    add(
      'g1.reset',
      'after reset(seed), nothing the force tactics keeps survives',
      ctx.reset.leaks.length ? FAIL : PASS,
      ctx.reset.leaks.length ? 'survive: rt.' + ctx.reset.leaks.join(', rt.') : 'clean'
    );
  if (!arm.know.decisions)
    add('g1.stale', 'no decision on a report over 30 s old', PENDING, 'no decision traced: no denominator');
  else
    add(
      'g1.stale',
      'no decision on a report over 30 s old',
      arm.know.blindDecisions === 0 ? PASS : FAIL,
      arm.know.blindDecisions + ' of ' + arm.know.decisions + ' decisions blind'
    );
  if (!arm.know.epochChecks)
    add(
      'g1.epoch',
      'no axis judged on a squad that has not been on it',
      PENDING,
      'no ledger axis to check: no denominator'
    );
  else
    add(
      'g1.epoch',
      'no axis judged on a squad that has not been on it',
      arm.know.earlyJudged === 0 ? PASS : FAIL,
      arm.know.earlyJudged + ' of ' + arm.know.epochChecks + ' axis samples'
    );
  return R;
}

/* The judgement of a result file (or two) as a gate run. Exit 0 only if every rule passes in every respawn arm. */
function report(P, A, M) {
  var files = A.g1.map(f => JSON.parse(fs.readFileSync(f)));
  var docB = files[0],
    docA = files[1] || files[0];
  var baseName = A.base || 'baseline';
  var params = JSON.parse(fs.readFileSync(GATE, 'utf8')).params;
  if (params.mainShare !== P.MAIN_SHARE)
    G.refuse(
      'g1-gate.json says the main effort needs ' +
        params.mainShare +
        ' of the movable power, the measure counts ' +
        P.MAIN_SHARE
    );
  var gh = G.gateHash(GATE);
  var fb = G.checkFrozenResult(docB, M, 'the baseline file');
  var fa = G.checkFrozenResult(docA, M, 'the candidate file', fb);
  [docB, docA].forEach(function (d, i) {
    if (d.g1Gate !== gh)
      G.refuse(
        'G1 GATE CHANGED AFTER THE RUN: the results (' +
          (i ? 'candidate' : 'baseline') +
          ' file) were made for gate ' +
          (d.g1Gate || 'none recorded') +
          ', this judgement uses ' +
          gh
      );
  });
  if (!docB.arms[baseName]) G.refuse('no baseline arm named "' + baseName + '"');
  var names = Object.keys(docA.arms).filter(
    n => (docA === docB ? n !== baseName : true) && (!A['arm-b'] || n === A['arm-b'])
  );
  if (!names.length) G.refuse('no candidate arm to judge (check --arm-b)');
  console.log(
    'G1 gate ' +
      gh +
      ', frozen set ' +
      fa.name +
      ' ' +
      fa.hash +
      ', baseline head ' +
      fb.head +
      ', candidate head ' +
      fa.head
  );
  var fail = 0,
    pending = 0,
    judged = 0;
  names.forEach(function (n) {
    var armDoc = docA.arms[n],
      baseDoc = docB.arms[baseName];
    ['off', 'on'].forEach(function (r) {
      if (!baseDoc.respawn[r] || !armDoc.respawn[r])
        G.refuse(
          'arm ' + n + ' or the baseline has no respawn ' + r + ' battles: the gate judges each respawn arm'
        );
    });
    ['off', 'on'].forEach(function (r) {
      var base = baseDoc.respawn[r].aggregate,
        arm = armDoc.respawn[r].aggregate;
      G.checkMeasured(base, 'the baseline (respawn ' + r + ')');
      G.checkMeasured(arm, 'arm ' + n + ' (respawn ' + r + ')');
      judged++;
      var rs = g1Rules(base, arm, {
        params: params,
        scan: armDoc.scan,
        reset: armDoc.reset || null
      });
      console.log(
        '\n## ' + n + ' against ' + baseName + ', respawn ' + r + ' (' + arm.battles + ' battles)\n'
      );
      console.log('| rule | verdict | detail |\n| --- | --- | --- |');
      rs.forEach(function (x) {
        if (x.status === FAIL) fail++;
        if (x.status === PENDING) pending++;
        console.log('| ' + x.name + ' | ' + x.status + ' | ' + x.detail + ' |');
      });
    });
  });
  if (!judged) G.refuse('nothing judged');
  console.log(
    '\nG1 GATE: ' +
      (fail || pending ? 'NOT PASSED' : 'PASSED') +
      ' (' +
      fail +
      ' FAIL, ' +
      pending +
      ' PENDING, which fails under strict mode)'
  );
  process.exit(fail || pending ? 1 : 0);
}

module.exports = { g1Rules: g1Rules, report: report, GATE: GATE };
