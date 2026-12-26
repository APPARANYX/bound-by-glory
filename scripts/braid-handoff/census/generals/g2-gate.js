'use strict';
/* The cumulative G1 + G2a/G2b gate (Sol 8068574905, option 1; rows 8-9 restated by 8071389398, pooling by 8071390256), rows 1 to 18,
 * predeclared in g2-gate.json and judged on the frozen set g2-validation (g1-reserve and two new blocks: 27 battles per cell). One cell is a truck setting x a respawn setting; its arms are the prior-stack baseline (B), G1-only (G) and the cumulative
 * candidate (C): 'baseline', 'g1only', 'cand' for trucks 0 and the same with '@t2' for trucks 2 (and an optional 'flagoff' / 'flagoff@t2').
 * Strict: a row with no denominator is PENDING and a PENDING fails; blind, empty, wrong-gate or non-frozen results are refused.
 *
 *   node principles-census.js --frozen g2-validation --head <sha> --gated <sha> --arm baseline: ... --json out.json   (only after Kit's gate)
 *   node principles-census.js --g2 out.json
 */
var fs = require('fs');
var path = require('path');
var G = require('./census-guard.js');
var G1 = require('./g1-gate.js');
var GATE = path.join(__dirname, 'g2-gate.json');
var PASS = 'PASS',
  FAIL = 'FAIL',
  PENDING = 'PENDING';
var okNum = x => typeof x === 'number' && isFinite(x) && x >= 0;
var f3 = x => (okNum(x) ? (+x).toFixed(3) : 'n/a');
var sumBy = (d, k) => Object.keys(d.by || {}).reduce((n, key) => n + (d.by[key][k] || 0), 0);
/* Pooling (Sol 8071390256): rows 11-14, 16 and 17 are judged once per respawn setting on the raw counts of trucks 0 and trucks 2 added
 * together. Everything else (rows 1-10, 15, 18, and every zero or 100% invariant) is judged in each original cell. */
var addObj = (a, b) => {
  Object.keys(b || {}).forEach(function (k) {
    if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k];
    else if (Array.isArray(b[k])) a[k] = (a[k] || []).concat(b[k]);
    else if (b[k] && typeof b[k] === 'object') a[k] = addObj(a[k] || {}, b[k]);
  });
  return a;
};
// an arm that lacks a measure has the empty one: every row that needs it then has no denominator (PENDING), and none throws
var fill = a => {
  var o = Object.assign({}, a);
  ['consol', 'g2', 'cas', 'posture', 'mobility', 'timing', 'pull'].forEach(k => (o[k] = o[k] || {}));
  o.distress = Object.assign({ by: {}, qual: { kinds: {} } }, o.distress);
  o.distress.by = o.distress.by || {};
  o.distress.qual = o.distress.qual || { kinds: {} };
  o.distress.qual.kinds = o.distress.qual.kinds || {};
  return o;
};
// the raw counts of several cells added together (never their ratios)
var poolOf = list =>
  fill({
    distress: list.reduce((a, x) => addObj(a, x && x.distress), {}),
    posture: list.reduce((a, x) => addObj(a, x && x.posture), {}),
    mobility: list.reduce((a, x) => addObj(a, x && x.mobility), {}),
    pull: list.reduce((a, x) => addObj(a, x && x.pull), {})
  });

/* One cell, the rows judged in every original cell. B, G, C: the principles aggregates of the three arms for one respawn setting.
   ctx: {params (this gate), g1params, scan, reset, flagoff: {baseline: [hash...], flagoff: [hash...]} or null}.
   Returns [{row, id, name, status, detail}]. */
function g2Cell(B, G_, C, ctx) {
  B = fill(B);
  G_ = fill(G_);
  C = fill(C);
  var d = C.distress;
  var P = ctx.params,
    R = [];
  var add = (row, id, name, status, detail) =>
    R.push({ row: row, id: id, name: name, status: status, detail: detail });
  // rows 1-7: the G1 rows, restored for the cumulative stack, candidate against the prior stack
  var ROW = {
    'g1.captures': 1,
    'g1.mainLong': 2,
    'g1.lostLong': 3,
    'g1.time': 4,
    'g1.displacement': 5,
    'g1.oneMain': 5,
    'g1.power': 5,
    'g1.unnamed': 6,
    'g1.support': 6,
    'g1.culmAdds': 6,
    'g1.release': 6,
    'g1.reversals': 6,
    'g1.beliefs': 7,
    'g1.reset': 7,
    'g1.stale': 7,
    'g1.epoch': 7
  };
  G1.g1Rules(B, C, { params: ctx.g1params, scan: ctx.scan, reset: ctx.reset }).forEach(r =>
    add(ROW[r.id], r.id, r.name, r.status, r.detail)
  );
  // row 7, the rest: whole-battle losses, A to B to A, flag-off exactness
  var cb = B.cas && B.cas.n,
    cc = C.cas && C.cas.n;
  if (!(okNum(cb) && cb > 0) || !okNum(cc))
    add(
      7,
      'g2.losses',
      'whole-battle losses (both sides) C/B <= ' + P.lossRatio,
      PENDING,
      'no casualties measured in the prior stack: no denominator'
    );
  else
    add(
      7,
      'g2.losses',
      'whole-battle losses (both sides) C/B <= ' + P.lossRatio,
      cc / cb <= P.lossRatio + 1e-9 ? PASS : FAIL,
      cc + ' / ' + cb + ' = ' + f3(cc / cb)
    );
  if (!okNum(C.timing && C.timing.reversals) || !okNum(B.timing && B.timing.reversals))
    add(7, 'g2.flips', 'A to B to A inside 90 s <= baseline + ' + P.flipsAdd, PENDING, 'not measured');
  else
    add(
      7,
      'g2.flips',
      'A to B to A inside 90 s <= baseline + ' + P.flipsAdd,
      C.timing.reversals <= B.timing.reversals + P.flipsAdd ? PASS : FAIL,
      C.timing.reversals + ' against baseline ' + B.timing.reversals
    );
  var fo = ctx.flagoff;
  if (!fo || !fo.flagoff || !fo.flagoff.length)
    add(
      7,
      'g2.flagoff',
      'flag-off exactness: every battle of a flag-off arm is the baseline',
      PENDING,
      'no flagoff arm in the run'
    );
  else if (fo.flagoff.some((h, i) => !h || typeof fo.baseline[i] !== 'string' || !fo.baseline[i]))
    add(
      7,
      'g2.flagoff',
      'flag-off exactness: every battle of a flag-off arm is the baseline',
      PENDING,
      'a flag-off or baseline battle has no trace hash'
    );
  else {
    var diff = fo.flagoff.filter((h, i) => h !== fo.baseline[i]).length;
    add(
      7,
      'g2.flagoff',
      'flag-off exactness: every battle of a flag-off arm is the baseline',
      fo.flagoff.length === fo.baseline.length && !diff ? PASS : FAIL,
      diff + ' of ' + fo.flagoff.length + ' battles differ'
    );
  }
  // rows 8-10: the mechanism, candidate against post-reopen-fix G1-only (Sol 8071389398, option B)
  var gc = G_.consol,
    cc2 = C.consol;
  var perSide = c => (okNum(c.seconds) && okNum(c.sides) && c.sides > 0 ? c.seconds / c.sides : null);
  var gs = perSide(gc),
    cs = perSide(cc2);
  var n8 =
    'consolidation seconds per battle-side C/G <= ' +
    P.consolidationRatio +
    ' and C - G <= ' +
    P.consolidationAddSeconds +
    ' s (G = 0: C = 0)';
  if (gs == null || cs == null)
    add(
      8,
      'g2.consolidation',
      n8,
      PENDING,
      'no battle-side measured for G1-only or the candidate: no denominator'
    );
  else if (gs === 0)
    add(
      8,
      'g2.consolidation',
      n8,
      cs === 0 ? PASS : FAIL,
      'G1-only spent no time consolidating; the candidate spent ' + f3(cs) + ' s per battle-side'
    );
  else
    add(
      8,
      'g2.consolidation',
      n8,
      cs / gs <= P.consolidationRatio + 1e-9 && cs - gs <= P.consolidationAddSeconds + 1e-9 ? PASS : FAIL,
      f3(cs) + ' s / ' + f3(gs) + ' s = ' + f3(cs / gs) + ', difference ' + f3(cs - gs) + ' s'
    );
  var n9 = 'battle-sides still consolidating at 600 s C <= G';
  if (
    !(okNum(gc.sides) && gc.sides > 0 && okNum(cc2.sides) && cc2.sides > 0) ||
    !okNum(gc.still) ||
    !okNum(cc2.still)
  )
    add(9, 'g2.still', n9, PENDING, 'no battle-side measured for G1-only or the candidate: no denominator');
  else
    add(
      9,
      'g2.still',
      n9,
      cc2.still <= gc.still ? PASS : FAIL,
      cc2.still + ' against G1-only ' + gc.still + ' (needs <= ' + gc.still + ')'
    );
  if (!(okNum(cc2.exits) && cc2.exits > 0))
    add(
      10,
      'g2.exits',
      'every consolidation exit names a fresh post-distress report showing a change; clock-only exits 0',
      PENDING,
      'the candidate made no consolidation exit: no denominator'
    );
  else
    add(
      10,
      'g2.exits',
      'every consolidation exit names a fresh post-distress report showing a change; clock-only exits 0',
      cc2.clockOnly === 0 ? PASS : FAIL,
      cc2.clockOnly +
        ' of ' +
        cc2.exits +
        ' exits are clock-only or name no squad (' +
        cc2.unnamed +
        ' name none)'
    );
  if (!okNum(C.g2 && C.g2.missions) || C.g2.missions === 0)
    add(
      12,
      'g2.assault',
      'force-issued assault orders to a protected squad: 0',
      PENDING,
      'the candidate traced no protected mission: no denominator'
    );
  else
    add(
      12,
      'g2.assault',
      'force-issued assault orders to a protected squad: 0',
      C.g2.assaultIssued === 0 ? PASS : FAIL,
      C.g2.assaultIssued + ' in ' + C.g2.missions + ' missions'
    );
  if (!ctx.scan || !Array.isArray(ctx.scan.writes))
    add(
      13,
      'g2.writes',
      'direct force-to-soldier writes: 0',
      PENDING,
      'the static scan did not look for writes'
    );
  else
    add(
      13,
      'g2.writes',
      'direct force-to-soldier writes: 0',
      ctx.scan.writes.length === 0 ? PASS : FAIL,
      ctx.scan.writes.length ? 'writes: ' + ctx.scan.writes.slice(0, 3).join('; ') : 'none'
    );
  // rows 15-18: G2b
  var g = C.g2;
  if (!g || !okNum(g.pullBacks) || g.pullBacks === 0)
    add(
      15,
      'g2.pullBack',
      'pull-backs legal at their own decision time (report <= 15 s old, route out on the latest sample): 100%',
      PENDING,
      'no pull-back traced: no denominator'
    );
  else
    add(
      15,
      'g2.pullBack',
      'pull-backs legal at their own decision time (report <= 15 s old, route out on the latest sample): 100%',
      g.pullBackLegal === g.pullBacks ? PASS : FAIL,
      g.pullBackLegal +
        ' of ' +
        g.pullBacks +
        ' (stale ' +
        g.pullBackIllegal.stale +
        ', no route ' +
        g.pullBackIllegal.noRoute +
        ', not measurable ' +
        g.pullBackIllegal.unmeasured +
        ')'
    );
  // row 12 (the withdrawal procedure, Sol 8073001308 section 3), in each cell: no attack action in an active withdrawal, and a squad that
  // aborted to observe held where it is
  var wd = C.pull;
  var n12a = 'no advance, bound, clear or investigate action by a squad in an active withdrawal';
  if (!okNum(wd.actSamples) || wd.actSamples === 0)
    add(12, 'g2.noOffense', n12a, PENDING, 'no active withdrawal sampled: no denominator');
  else
    add(
      12,
      'g2.noOffense',
      n12a,
      wd.offenseSamples === 0 ? PASS : FAIL,
      wd.offenseSamples + ' of ' + wd.actSamples + ' squad samples in ' + wd.withdrawals + ' withdrawals'
    );
  var n12b =
    'a squad that aborted to observe moved at most ' +
    P.abortMove +
    ' m before it bounded again or its mission ended';
  var moves = Array.isArray(wd.abortMoves) ? wd.abortMoves : null;
  if (!moves || !okNum(wd.aborts) || wd.aborts === 0 || moves.length === 0)
    add(12, 'g2.abortHold', n12b, PENDING, 'no abort to observe measured: no denominator');
  else {
    var crossed = moves.filter(m => m > P.abortMove);
    add(
      12,
      'g2.abortHold',
      n12b,
      crossed.length === 0 ? PASS : FAIL,
      crossed.length +
        ' of ' +
        moves.length +
        ' aborts moved more (the most: ' +
        Math.max.apply(null, moves) +
        ' m)'
    );
  }
  // row 16's absolute cap, in every original cell
  var routeCell = d.by['overrun, route out'] ? d.by['overrun, route out'] : { n: 0, destroyed: 0 };
  add(
    16,
    'g2.routeOutCap',
    'route-out overrun destruction <= ' + P.routeOutMax + ' in this cell',
    routeCell.destroyed <= P.routeOutMax ? PASS : FAIL,
    routeCell.destroyed + ' destroyed of ' + routeCell.n + ' route-out episodes'
  );
  if (!g || !okNum(g.inPlace) || g.inPlace === 0)
    add(
      18,
      'g2.inPlace',
      'defend-in-place replaces the failing assault, holds its protected order to expiry, no early reassignment',
      PENDING,
      'no defend-in-place traced: no denominator'
    );
  else {
    var ill = g.inPlaceIllegal,
      n = ill.incomplete + ill.noAssault + ill.notReplaced + ill.reassignedEarly;
    add(
      18,
      'g2.inPlace',
      'defend-in-place replaces the failing assault, holds its protected order to expiry, no early reassignment',
      n === 0 ? PASS : FAIL,
      g.inPlaceLegal +
        ' of ' +
        g.inPlace +
        ' legal (incomplete ' +
        ill.incomplete +
        ', no assault to replace ' +
        ill.noAssault +
        ', not replaced ' +
        ill.notReplaced +
        ', reassigned early ' +
        ill.reassignedEarly +
        ')'
    );
  }
  return R;
}

/* One pool: the raw counts of the cells of one respawn setting (trucks 0 and trucks 2) added together, then judged once. Bs, Gs, Cs: the
   principles aggregates of those cells. With one cell in each list this is that cell alone. */
function g2Pool(Bs, Gs, Cs, ctx) {
  var B = poolOf(Bs),
    G_ = poolOf(Gs),
    C = poolOf(Cs);
  var P = ctx.params,
    R = [];
  var add = (row, id, name, status, detail) =>
    R.push({ row: row, id: id, name: name, status: status, detail: detail });
  // an arm needs at least P.minEpisodes observable distress episodes, here in the pool, before rows 14, 16 and 17 can be judged
  var poolThin = !(okNum(C.distress.episodes) && C.distress.episodes >= P.minEpisodes);
  var addD = (row, id, name, status, detail) =>
    poolThin
      ? add(
          row,
          id,
          name,
          PENDING,
          C.distress.episodes + ' distress episodes in the candidate pool (needs ' + P.minEpisodes + ')'
        )
      : add(row, id, name, status, detail);
  // rows 11-14: G2a
  var d = C.distress,
    pa = C.posture,
    pb = B.posture;
  if (!(d && okNum(d.episodes)) || d.episodes < P.minEpisodes)
    add(
      11,
      'g2.episodes',
      'at least ' +
        P.minEpisodes +
        ' observable distress episodes in the arm; those with no changed response <= ' +
        Math.round(P.noChangeMax * 100) +
        '%',
      PENDING,
      (d ? d.episodes : 'n/a') + ' episodes (needs ' + P.minEpisodes + ')'
    );
  else
    add(
      11,
      'g2.episodes',
      'at least ' +
        P.minEpisodes +
        ' observable distress episodes in the arm; those with no changed response <= ' +
        Math.round(P.noChangeMax * 100) +
        '%',
      d.unchanged <= P.noChangeMax * d.episodes + 1e-9 ? PASS : FAIL,
      d.unchanged + ' of ' + d.episodes + ' unchanged = ' + f3(d.unchanged / d.episodes)
    );
  var thin = !(
    pa &&
    okNum(pa.episodes) &&
    pa.episodes >= P.minEpisodes &&
    pb &&
    okNum(pb.episodes) &&
    pb.episodes >= P.minEpisodes
  );
  var row12 = (id, name, f) =>
    thin
      ? add(
          12,
          id,
          name,
          PENDING,
          'protected-posture episodes ' +
            (pa ? pa.episodes : 'n/a') +
            ' (baseline ' +
            (pb ? pb.episodes : 'n/a') +
            '), needs ' +
            P.minEpisodes
        )
      : (r => add(12, id, name, r[0] ? PASS : FAIL, r[1]))(f());
  row12('g2.attacking', "attacking-action man-time no greater than the baseline's", () => {
    var a = pa.attackSamples / pa.manSamples,
      b = pb.attackSamples / pb.manSamples;
    return [a <= b + 1e-9, f3(a) + ' against baseline ' + f3(b)];
  });
  row12('g2.closing', 'mean distance to the fresh reported contact does not close', () => [
    pa.closeMetres / pa.episodes >= 0,
    f3(pa.closeMetres / pa.episodes) + ' m mean change (baseline ' + f3(pb.closeMetres / pb.episodes) + ')'
  ]);
  row12(
    'g2.shelter',
    "sheltered man-time >= the baseline's and >= " + Math.round(P.shelterMin * 100) + '%',
    () => {
      var a = pa.shelteredSamples / pa.manSamples,
        b = pb.shelteredSamples / pb.manSamples;
      return [a >= b - 1e-9 && a >= P.shelterMin, f3(a) + ' against baseline ' + f3(b)];
    }
  );
  if (thin)
    add(
      13,
      'g2.reporting',
      'a <= 15 s-old sitrep in >= ' + Math.round(P.reportFresh * 100) + '% of protected samples',
      PENDING,
      'protected-posture episodes ' + (pa ? pa.episodes : 'n/a') + ', needs ' + P.minEpisodes
    );
  else
    add(
      13,
      'g2.reporting',
      'a <= 15 s-old sitrep in >= ' + Math.round(P.reportFresh * 100) + '% of protected samples',
      pa.reportSamples > 0 && pa.reportFresh >= P.reportFresh * pa.reportSamples - 1e-9 ? PASS : FAIL,
      pa.reportFresh + ' of ' + pa.reportSamples + ' = ' + f3(pa.reportFresh / pa.reportSamples)
    );
  var churn = x =>
    x && okNum(x.orderChanges) && okNum(x.squadMinutes) && x.squadMinutes > 0
      ? x.orderChanges / x.squadMinutes
      : null;
  var ch = churn(C.mobility),
    chb = churn(B.mobility);
  if (ch == null || chb == null)
    add(13, 'g2.churn', 'order churn per squad-minute <= baseline + ' + P.churnAdd, PENDING, 'not measured');
  else
    add(
      13,
      'g2.churn',
      'order churn per squad-minute <= baseline + ' + P.churnAdd,
      ch <= chb + P.churnAdd + 1e-9 ? PASS : FAIL,
      f3(ch) + ' against baseline ' + f3(chb)
    );
  var gd = G_.distress,
    gDestroyed = sumBy(gd, 'destroyed'),
    cDestroyed = sumBy(d, 'destroyed');
  if (!(okNum(gd.lost90) && gd.lost90 > 0) || !(gDestroyed > 0))
    addD(
      14,
      'g2.harm',
      'destruction and men lost in the 90 s after distress C/G <= ' + P.harmRatio,
      PENDING,
      'G1-only: ' + gDestroyed + ' destroyed, ' + (gd.lost90 || 0) + ' lost: no denominator'
    );
  else
    addD(
      14,
      'g2.harm',
      'destruction and men lost in the 90 s after distress C/G <= ' + P.harmRatio,
      cDestroyed <= Math.floor(P.harmRatio * gDestroyed + 1e-9) && d.lost90 <= P.harmRatio * gd.lost90 + 1e-9
        ? PASS
        : FAIL,
      'destroyed ' +
        cDestroyed +
        ' against ' +
        gDestroyed +
        ', men lost ' +
        d.lost90 +
        ' against ' +
        gd.lost90
    );

  var route = x => (x.by['overrun, route out'] ? x.by['overrun, route out'] : { n: 0, destroyed: 0 }),
    nor = x => (x.by['overrun, no route'] ? x.by['overrun, no route'] : { n: 0, destroyed: 0 });
  // The comparison needs a comparator: with no route-out episode in G1-only, 0 destroyed against 0 is no pass (Ergo, #1156).
  if (!(route(d).n > 0) || !(route(gd).n > 0))
    addD(
      16,
      'g2.routeOut',
      'route-out overrun destruction in the pool no worse than G1-only',
      PENDING,
      'no route-out overrun episode in the candidate or G1-only: no comparator'
    );
  else
    addD(
      16,
      'g2.routeOut',
      'route-out overrun destruction in the pool no worse than G1-only',
      route(d).destroyed <= route(gd).destroyed ? PASS : FAIL,
      route(d).destroyed +
        ' of ' +
        route(d).n +
        ' against G1-only ' +
        route(gd).destroyed +
        ' of ' +
        route(gd).n
    );
  if (!(nor(gd).destroyed > 0))
    addD(
      16,
      'g2.noRoute',
      'no-route overrun destruction <= ' + P.noRouteRatio + ' x G1-only',
      PENDING,
      'G1-only destroyed none with no route out: no denominator'
    );
  else
    addD(
      16,
      'g2.noRoute',
      'no-route overrun destruction <= ' + P.noRouteRatio + ' x G1-only',
      nor(d).destroyed <= Math.floor(P.noRouteRatio * nor(gd).destroyed + 1e-9) ? PASS : FAIL,
      nor(d).destroyed +
        ' against G1-only ' +
        nor(gd).destroyed +
        ' (needs <= ' +
        Math.floor(P.noRouteRatio * nor(gd).destroyed + 1e-9) +
        ')'
    );
  var q = d.qual;
  var expected = 0,
    missing = null;
  Object.keys((q && q.kinds) || {}).forEach(function (k) {
    var gk = gd.by[k];
    if (!gk || !(gk.n > 0)) missing = k;
    else expected += q.kinds[k] * (gk.lost / gk.n);
  });
  if (!q || !(q.seen > 0))
    addD(
      17,
      'g2.lost90',
      'men lost in the 90 s after qualifying G2b episodes <= ' + P.g2bLostRatio + ' x G1-only (same kinds)',
      PENDING,
      'no qualifying G2b episode observed 90 s: no denominator'
    );
  else if (missing || !(expected > 0))
    addD(
      17,
      'g2.lost90',
      'men lost in the 90 s after qualifying G2b episodes <= ' + P.g2bLostRatio + ' x G1-only (same kinds)',
      PENDING,
      missing
        ? 'G1-only has no episode of kind "' + missing + '": no comparator'
        : 'G1-only lost no men in episodes of these kinds: no denominator'
    );
  else
    addD(
      17,
      'g2.lost90',
      'men lost in the 90 s after qualifying G2b episodes <= ' + P.g2bLostRatio + ' x G1-only (same kinds)',
      q.lost <= P.g2bLostRatio * expected + 1e-9 ? PASS : FAIL,
      q.lost +
        ' lost in ' +
        q.seen +
        ' episodes against ' +
        f3(expected) +
        " expected at G1-only's rates (needs <= " +
        f3(P.g2bLostRatio * expected) +
        ')'
    );

  // row 12 (the withdrawal procedure), in the pool: the bounds comply in at least legComply of the cases, and the squad does not close
  var wp = C.pull;
  var legs = (Array.isArray(wp.legs) ? wp.legs : []).filter(
    l =>
      (l.how === 'spots' || l.how === 'timeup') &&
      (l.team === 'all' || l.cover != null) &&
      (l.how === 'timeup' || l.end != null)
  );
  var goodLegs = legs.filter(
    l =>
      l.how === 'spots' && (l.team === 'all' || l.cover >= P.coverFrac - 1e-9) && l.end >= P.coverFrac - 1e-9
  );
  var n12c =
    'bounds that comply (the covering team stopped and sheltered in at least ' +
    Math.round(P.coverFrac * 100) +
    '% of its men, the moving team at cover when it ends) in at least ' +
    Math.round(P.legComply * 100) +
    '%';
  var shelt =
    okNum(wp.manSamples) && wp.manSamples > 0
      ? ' (men sheltered in active withdrawals, reported only: ' +
        f3(wp.shelteredSamples / wp.manSamples) +
        ')'
      : '';
  if (legs.length < P.minEpisodes)
    add(
      12,
      'g2.legs',
      n12c,
      PENDING,
      legs.length + ' observable bounds (needs ' + P.minEpisodes + ')' + shelt
    );
  else
    add(
      12,
      'g2.legs',
      n12c,
      goodLegs.length >= P.legComply * legs.length - 1e-9 ? PASS : FAIL,
      goodLegs.length +
        ' of ' +
        legs.length +
        ' = ' +
        f3(goodLegs.length / legs.length) +
        ' (' +
        legs.filter(l => l.how === 'timeup').length +
        ' ended time up)' +
        shelt
    );
  var n12d =
    'mean change of the distance to the fresh reported contact over an active withdrawal does not close (>= 0)';
  if (!okNum(wp.closeN) || wp.closeN < P.minEpisodes)
    add(
      12,
      'g2.noClose',
      n12d,
      PENDING,
      (wp.closeN || 0) + ' withdrawals with a contact (needs ' + P.minEpisodes + ')'
    );
  else
    add(
      12,
      'g2.noClose',
      n12d,
      wp.closeMetres >= 0 ? PASS : FAIL,
      f3(wp.closeMetres / wp.closeN) + ' m mean change over ' + wp.closeN + ' withdrawals'
    );
  return R;
}

/* Both: one cell judged alone, with its own pool of one. */
function g2Rules(B, G_, C, ctx) {
  return g2Cell(B, G_, C, ctx).concat(g2Pool([B], [G_], [C], ctx));
}

// the frozen set the stack is judged on: three blocks (g1-reserve and two new ones), 27 battles per original cell (Sol 8073001308)
var VALIDATION = 'g2-validation';
var TRUCKS = [
  { suffix: '', label: 'trucks 0' },
  { suffix: '@t2', label: 'trucks 2' }
];

/* Both predeclared gates the result was made for: the G2 gate, and the G1 bars its rows 1-7 restore. */
function checkGates(doc) {
  var gh = G.gateHash(GATE);
  if (doc.g2Gate !== gh)
    G.refuse(
      'G2 GATE CHANGED AFTER THE RUN: the results were made for gate ' +
        (doc.g2Gate || 'none recorded') +
        ', this judgement uses ' +
        gh
    );
  var g1gh = G.gateHash(G1.GATE);
  if (doc.g1Gate !== g1gh)
    G.refuse(
      'G1 GATE CHANGED AFTER THE RUN: the results were made for G1 gate ' +
        (doc.g1Gate || 'none recorded') +
        ', this judgement uses ' +
        g1gh
    );
  return gh;
}

/* The judgement of a frozen result file: every cell and every respawn pool, strictly. Exit 0 only if every row passes in every cell and pool. */
function report(P, A, M) {
  var doc = JSON.parse(fs.readFileSync(A.g2[0]));
  var gate = JSON.parse(fs.readFileSync(GATE, 'utf8')),
    g1gate = JSON.parse(fs.readFileSync(G1.GATE, 'utf8'));
  var gh = checkGates(doc);
  var f = G.checkFrozenResult(doc, M, 'the result file', {
    name: VALIDATION,
    hash: G.frozenSet(VALIDATION, M).hash
  });
  var sets = JSON.parse(fs.readFileSync(G.setsFile(), 'utf8')).sets[VALIDATION];
  var need = sets.requireArms.filter(n => !doc.arms || !doc.arms[n]);
  if (need.length) G.refuse('the result file lacks the arms ' + need.join(', '));
  if (doc.armDigest !== G.armDigest(doc)) G.refuse('missing or changed arm digest');
  console.log(
    'G2 gate ' +
      gh +
      ' (G1 bars ' +
      G.gateHash(G1.GATE) +
      '), frozen set ' +
      f.name +
      ' ' +
      f.hash +
      ', head ' +
      f.head +
      '\nblocks: ' +
      f.blocks.map(b => b.name + ' (seed offset ' + b.offset + ', ' + b.hash + ')').join(', ')
  );
  var fail = 0,
    pending = 0,
    cells = 0,
    pools = 0;
  var table = (rs, gated) => {
    console.log('| row | rule | verdict | detail |\n| --- | --- | --- | --- |');
    rs.sort((x, y) => x.row - y.row || (x.id < y.id ? -1 : 1)).forEach(function (x) {
      if (gated && x.status === FAIL) fail++;
      if (gated && x.status === PENDING) pending++;
      console.log('| ' + x.row + ' | ' + x.name + ' | ' + x.status + ' | ' + x.detail + ' |');
    });
  };
  ['off', 'on'].forEach(function (r) {
    var cellsOfPool = [];
    TRUCKS.forEach(function (T) {
      var arm = n => doc.arms[n + T.suffix] && doc.arms[n + T.suffix].respawn[r];
      var b = arm('baseline'),
        g = arm('g1only'),
        c = arm('cand');
      [
        ['the baseline', b],
        ['G1-only', g],
        ['the candidate', c]
      ].forEach(x => G.checkMeasured(x[1].aggregate, x[0] + ' (' + T.label + ', respawn ' + r + ')'));
      cells++;
      var fo = arm('flagoff');
      var hashes = (x, block) =>
        Object.keys(x.cases)
          .filter(k => !block || k.indexOf(block + ':') === 0)
          .sort()
          .map(k => x.cases[k].hash);
      var ctx = {
        params: gate.params,
        g1params: g1gate.params,
        scan: doc.arms['cand' + T.suffix].scan,
        reset: doc.arms['cand' + T.suffix].reset || null,
        flagoff: fo ? { baseline: hashes(b), flagoff: hashes(fo) } : null
      };
      cellsOfPool.push([b.aggregate, g.aggregate, c.aggregate]);
      console.log(
        '\n## ' +
          T.label +
          ', respawn ' +
          r +
          ' (' +
          c.aggregate.battles +
          ' battles an arm; distress episodes: baseline ' +
          b.aggregate.distress.episodes +
          ', G1-only ' +
          g.aggregate.distress.episodes +
          ', candidate ' +
          c.aggregate.distress.episodes +
          '), rows judged in this cell\n'
      );
      table(g2Cell(b.aggregate, g.aggregate, c.aggregate, ctx), true);
      // the pooled rows seen in this cell alone: information only, so that pooling cannot hide the direction of a cell
      console.log('\nnot a gate: the pooled rows (11-14, 16, 17) in this cell alone\n');
      table(g2Pool([b.aggregate], [g.aggregate], [c.aggregate], ctx), false);
      // each block on its own, for the record: the verdict is on the combined raw totals above
      console.log(
        '\nnot a gate: each block of this cell on its own (the verdict is on the combined totals)\n'
      );
      f.blocks.forEach(function (bl) {
        var part = x =>
          P.aggregate(
            Object.keys(x.cases)
              .filter(k => k.indexOf(bl.name + ':') === 0)
              .map(k => x.cases[k])
          );
        var pb = part(b),
          pg = part(g),
          pc = part(c);
        var rsb = g2Rules(
          pb,
          pg,
          pc,
          Object.assign({}, ctx, {
            flagoff: fo ? { baseline: hashes(b, bl.name), flagoff: hashes(fo, bl.name) } : null
          })
        );
        var names = st => rsb.filter(x => x.status === st).map(x => x.id);
        console.log(
          '- ' +
            bl.name +
            ' (seed offset ' +
            bl.offset +
            ', ' +
            pc.battles +
            ' battles an arm; distress episodes: baseline ' +
            pb.distress.episodes +
            ', G1-only ' +
            pg.distress.episodes +
            ', candidate ' +
            pc.distress.episodes +
            '): FAIL ' +
            (names(FAIL).join(', ') || 'none') +
            '; PENDING ' +
            (names(PENDING).join(', ') || 'none')
        );
      });
    });
    pools++;
    var col = k => cellsOfPool.map(x => x[k]);
    console.log(
      '\n## POOL respawn ' +
        r +
        ': trucks 0 + trucks 2, raw counts added (distress episodes: baseline ' +
        poolOf(col(0)).distress.episodes +
        ', G1-only ' +
        poolOf(col(1)).distress.episodes +
        ', candidate ' +
        poolOf(col(2)).distress.episodes +
        '), rows 11-14, 16, 17 judged once\n'
    );
    table(g2Pool(col(0), col(1), col(2), { params: gate.params }), true);
  });
  console.log(
    '\nG2 GATE (G1 + G2a/G2b, one verdict): ' +
      (fail || pending ? 'NOT PASSED' : 'PASSED') +
      ' over ' +
      cells +
      ' cells and ' +
      pools +
      ' respawn pools (' +
      fail +
      ' FAIL, ' +
      pending +
      ' PENDING, which fails under strict mode)'
  );
  process.exit(fail || pending ? 1 : 0);
}

module.exports = {
  g2Rules: g2Rules,
  g2Cell: g2Cell,
  g2Pool: g2Pool,
  report: report,
  checkGates: checkGates,
  GATE: GATE
};
