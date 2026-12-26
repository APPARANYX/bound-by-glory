#!/usr/bin/env node
/* Mutation check of the G1 + G2a/G2b gate: each change below weakens a row, a measure or a guard, and braid/g2-gate-check.cjs must FAIL on it
 * (the end-to-end part too, for the changes in the command line). The files are restored afterwards, also on an error or an interrupt.
 *   node scripts/braid-handoff/census/generals/g2-gate-mutants.cjs
 * A mutant the check does not catch is a row or a guard it does not test: the script exits 1. */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
var check = path.join(__dirname, '..', '..', '..', '..', 'braid', 'g2-gate-check.cjs');
var F = {
  gate: 'g2-gate.js',
  json: 'g2-gate.json',
  pc: 'principles-census.js',
  guard: 'census-guard.js',
  cli: 'principles-census-cli.js',
  sets: 'census-sets.json'
};
var original = {};
Object.keys(F).forEach(k => (original[k] = fs.readFileSync(path.join(__dirname, F[k]), 'utf8')));

// [file, what the mutant does, text, replacement, 'full' to run the end-to-end part, null, 'all' to replace every occurrence]
var MUTANTS = [
  // the bars (g2-gate.json)
  ['json', 'row 7: losses 1.10 -> 1.30', '"lossRatio": 1.1', '"lossRatio": 1.3'],
  ['json', 'row 7: flips +2 -> +5', '"flipsAdd": 2', '"flipsAdd": 5'],
  ['json', 'row 8: 1.25 -> 1.60', '"consolidationRatio": 1.25', '"consolidationRatio": 1.6'],
  ['json', 'row 8: +60 s -> +200 s', '"consolidationAddSeconds": 60', '"consolidationAddSeconds": 200'],
  ['json', 'row 11: 8 episodes -> 4', '"minEpisodes": 8', '"minEpisodes": 4'],
  ['json', 'row 11: 30% -> 50%', '"noChangeMax": 0.3', '"noChangeMax": 0.5'],
  ['json', 'row 12: shelter 50% -> 20%', '"shelterMin": 0.5', '"shelterMin": 0.2'],
  ['json', 'row 13: 90% -> 60%', '"reportFresh": 0.9', '"reportFresh": 0.6'],
  ['json', 'row 13: churn +1 -> +100', '"churnAdd": 1', '"churnAdd": 100'],
  ['json', 'row 14: 0.90 -> 1.20', '"harmRatio": 0.9', '"harmRatio": 1.2'],
  ['json', 'row 16: 4 -> 9', '"routeOutMax": 4', '"routeOutMax": 9'],
  ['json', 'row 16: 0.50 -> 0.90', '"noRouteRatio": 0.5', '"noRouteRatio": 0.9'],
  ['json', 'row 17: 0.80 -> 1.20', '"g2bLostRatio": 0.8', '"g2bLostRatio": 1.2'],
  // the rows (g2-gate.js)
  ['gate', 'row 7: losses not held', 'cc / cb <= P.lossRatio + 1e-9 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'row 7: no casualties in the prior stack is a pass',
    '!(okNum(cb) && cb > 0) || !okNum(cc)',
    'false'
  ],
  [
    'gate',
    'row 7: flips not held',
    'C.timing.reversals <= B.timing.reversals + P.flipsAdd ? PASS : FAIL',
    'PASS'
  ],
  [
    'gate',
    'row 7: a differing flag-off battle passes',
    'fo.flagoff.length === fo.baseline.length && !diff ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 7: no flag-off arm passes', '!fo || !fo.flagoff || !fo.flagoff.length', 'false'],
  [
    'gate',
    'row 8: consolidation not held',
    'cs / gs <= P.consolidationRatio + 1e-9 && cs - gs <= P.consolidationAddSeconds + 1e-9 ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 8: the ratio is not held', 'cs / gs <= P.consolidationRatio + 1e-9 &&', 'true &&'],
  [
    'gate',
    'row 8: the 60 s allowance is not held',
    '&& cs - gs <= P.consolidationAddSeconds + 1e-9',
    '&& true'
  ],
  ['gate', 'row 8: G = 0 with C > 0 passes', 'cs === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 8: no battle-side measured is a pass', 'if (gs == null || cs == null)', 'if (false)'],
  ['gate', 'row 9: still not held', 'cc2.still <= gc.still ? PASS : FAIL', 'PASS'],
  ['gate', 'row 9: equal to G1-only fails', 'cc2.still <= gc.still ? PASS', 'cc2.still < gc.still ? PASS'],
  [
    'gate',
    'row 9: more than G1-only passes by one',
    'cc2.still <= gc.still ? PASS',
    'cc2.still <= gc.still + 1 ? PASS'
  ],
  [
    'gate',
    'row 9: no battle-side measured is a pass',
    '!(okNum(gc.sides) && gc.sides > 0 && okNum(cc2.sides) && cc2.sides > 0) ||',
    ''
  ],
  [
    'gate',
    'row 9: a candidate not measured is a pass',
    '!okNum(gc.still) ||\n    !okNum(cc2.still)',
    '!okNum(gc.still)'
  ],
  ['gate', 'row 9: a G1-only not measured is a pass', '    !okNum(gc.still) ||\n', '    false ||\n'],
  ['gate', 'row 10: clock-only exits pass', 'cc2.clockOnly === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 10: no exit is a pass', '!(okNum(cc2.exits) && cc2.exits > 0)', 'false'],
  [
    'gate',
    'row 11: unchanged responses pass',
    'd.unchanged <= P.noChangeMax * d.episodes + 1e-9 ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 11: a sparse arm passes', '|| d.episodes < P.minEpisodes', '|| false'],
  ['gate', 'row 12: assault orders pass', 'C.g2.assaultIssued === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 12: no mission is a pass', '!okNum(C.g2 && C.g2.missions) || C.g2.missions === 0', 'false'],
  ['gate', 'row 12: attacking not held', 'return [a <= b + 1e-9, f3(a)', 'return [true, f3(a)'],
  ['gate', 'row 12: closing not held', 'pa.closeMetres / pa.episodes >= 0,', 'true,'],
  [
    'gate',
    'row 12: shelter below the baseline passes',
    'a >= b - 1e-9 && a >= P.shelterMin',
    'a >= P.shelterMin'
  ],
  ['gate', 'row 12: shelter under 50% passes', 'a >= b - 1e-9 && a >= P.shelterMin', 'a >= b - 1e-9'],
  ['gate', 'row 12: a thin baseline passes', 'pb.episodes >= P.minEpisodes', 'true'],
  [
    'gate',
    'row 13: reporting not held',
    'pa.reportSamples > 0 && pa.reportFresh >= P.reportFresh * pa.reportSamples - 1e-9 ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 13: writes pass', 'ctx.scan.writes.length === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'row 13: an unlooked-for write scan passes',
    '!ctx.scan || !Array.isArray(ctx.scan.writes)',
    'false'
  ],
  ['gate', 'row 13: churn not held', 'ch <= chb + P.churnAdd + 1e-9 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'row 14: harm not held',
    'cDestroyed <= Math.floor(P.harmRatio * gDestroyed + 1e-9) && d.lost90 <= P.harmRatio * gd.lost90 + 1e-9',
    'true'
  ],
  [
    'gate',
    'row 14: destruction not held',
    'cDestroyed <= Math.floor(P.harmRatio * gDestroyed + 1e-9) &&',
    'true &&'
  ],
  ['gate', 'row 14: men lost not held', '&& d.lost90 <= P.harmRatio * gd.lost90 + 1e-9', '&& true'],
  [
    'gate',
    'row 14: no G1-only harm is a pass',
    '!(okNum(gd.lost90) && gd.lost90 > 0) || !(gDestroyed > 0)',
    'false'
  ],
  ['gate', 'row 15: an illegal pull-back passes', 'g.pullBackLegal === g.pullBacks ? PASS : FAIL', 'PASS'],
  ['gate', 'row 15: no pull-back is a pass', '!g || !okNum(g.pullBacks) || g.pullBacks === 0', 'false'],
  [
    'gate',
    'row 16: route-out destruction not held',
    'route(d).destroyed <= route(gd).destroyed ? PASS : FAIL',
    'PASS'
  ],
  [
    'gate',
    'row 16: route-out destruction over 4 in a cell passes',
    'routeCell.destroyed <= P.routeOutMax ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 16: no route-out episode is a pass', '!(route(d).n > 0)', 'false'],
  [
    'gate',
    'row 16: no-route not held',
    'nor(d).destroyed <= Math.floor(P.noRouteRatio * nor(gd).destroyed + 1e-9) ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 16: no G1-only no-route destruction is a pass', '!(nor(gd).destroyed > 0)', 'false'],
  ['gate', 'row 17: men lost not held', 'q.lost <= P.g2bLostRatio * expected + 1e-9 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 17: no qualifying episode is a pass', '!q || !(q.seen > 0)', 'false'],
  ['gate', 'row 17: a kind G1-only lacks is a pass', 'missing || !(expected > 0)', 'false'],
  ['gate', 'row 18: illegal defend-in-place passes', 'n === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 18: none traced is a pass', '!g || !okNum(g.inPlace) || g.inPlace === 0', 'false'],
  [
    'gate',
    'rows 1-7 are not the G1 bars',
    'G1.g1Rules(B, C, { params: ctx.g1params, scan: ctx.scan, reset: ctx.reset }).forEach(',
    '[].forEach('
  ],
  ['gate', 'a judged cell has its inputs changed', 'var o = Object.assign({}, a);', 'var o = a;'],
  // pooling (Sol 8071390256)
  [
    'gate',
    'a pool takes the last cell only',
    "if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k];",
    "if (typeof b[k] === 'number') a[k] = b[k];"
  ],
  [
    'gate',
    'a pool leaves out the distress of the second cell',
    'distress: list.reduce((a, x) => addObj(a, x && x.distress), {}),',
    'distress: addObj({}, list[0] && list[0].distress),'
  ],
  [
    'gate',
    'a pool leaves out the posture of the second cell',
    'posture: list.reduce((a, x) => addObj(a, x && x.posture), {}),',
    'posture: addObj({}, list[0] && list[0].posture),'
  ],
  [
    'gate',
    'a pool leaves out the mobility of the second cell',
    'mobility: list.reduce((a, x) => addObj(a, x && x.mobility), {})',
    'mobility: addObj({}, list[0] && list[0].mobility)'
  ],
  [
    'gate',
    'a sparse pool is judged on rows 14, 16 and 17',
    'var poolThin = !(okNum(C.distress.episodes) && C.distress.episodes >= P.minEpisodes);',
    'var poolThin = false;'
  ],
  [
    'gate',
    'a sparse pool is judged on rows 14, 16 and 17 with one episode less',
    'C.distress.episodes >= P.minEpisodes);',
    'C.distress.episodes >= P.minEpisodes - 1);'
  ],
  [
    'gate',
    'the pool is judged on trucks 0 only',
    'cellsOfPool.push([b.aggregate, g.aggregate, c.aggregate]);',
    'if (!cellsOfPool.length) cellsOfPool.push([b.aggregate, g.aggregate, c.aggregate]);',
    'full'
  ],
  [
    'gate',
    'the pool of respawn on includes respawn off',
    "['off', 'on'].forEach(function (r) {\n    var cellsOfPool = [];",
    "var cellsOfPool = [];\n  ['off', 'on'].forEach(function (r) {",
    'full'
  ],
  [
    'gate',
    'a pooled row that fails is not counted',
    'table(g2Pool(col(0), col(1), col(2), { params: gate.params }), true);',
    'table(g2Pool(col(0), col(1), col(2), { params: gate.params }), false);',
    'full'
  ],
  [
    'gate',
    'a cell row that fails is not counted',
    'table(g2Cell(b.aggregate, g.aggregate, c.aggregate, ctx), true);',
    'table(g2Cell(b.aggregate, g.aggregate, c.aggregate, ctx), false);',
    'full'
  ],
  [
    'gate',
    'the pooled rows seen in one cell alone are counted',
    'table(g2Pool([b.aggregate], [g.aggregate], [c.aggregate], ctx), false);',
    'table(g2Pool([b.aggregate], [g.aggregate], [c.aggregate], ctx), true);',
    'full'
  ],
  [
    'gate',
    'a cell is judged on the pooled row 11 instead of its own invariants only',
    'return g2Cell(B, G_, C, ctx).concat(g2Pool([B], [G_], [C], ctx));',
    'return g2Cell(B, G_, C, ctx);'
  ],
  // rows 15 and 18 at decision time and from the protected order (Sol 8072919089)
  [
    'pc',
    'a squad with no report is on a route out',
    'if (!r || !r[5]) return null;',
    'if (!r) return null; if (!r[5]) return true;'
  ],
  [
    'pc',
    'the sample after the decision is used',
    'var k = sampleIndex(trace, t);\n  var f = k >= 0',
    'var k = sampleIndex(trace, t + 5);\n  var f = k >= 0'
  ],
  [
    'pc',
    'only the squad own contact can block its way out',
    '.filter(q => f.reps[q][0] <= 30)\n    .map(q => f.reps[q][5])',
    '.filter(q => q === sq)\n    .map(q => f.reps[q][5])'
  ],
  [
    'pc',
    'a contact 40 m off the way out does not block it',
    'contacts.some(q => dist(q[0], q[1], px, pz) < 40)) clear = false;\n  }\n  return away && clear;',
    'contacts.some(q => dist(q[0], q[1], px, pz) < 4)) clear = false;\n  }\n  return away && clear;'
  ],
  [
    'pc',
    'a way out toward the contact is a route out',
    'var away = (ang * 180) / Math.PI > 90;\n  var clear = true,\n    len = dist(r[3], r[4], sx, sz);',
    'var away = true;\n  var clear = true,\n    len = dist(r[3], r[4], sx, sz);'
  ],
  [
    'pc',
    'a decision that names no report age is fresh',
    'var srcFresh = m.srcAge != null && m.srcAge <= 15;',
    'var srcFresh = m.srcAge == null || m.srcAge <= 15;'
  ],
  [
    'pc',
    'the protected order is the assault',
    'var held = ordersAt(epoch, m.side)[m.sq];',
    'var held = before;'
  ],
  ['pc', 'a named objective is not a reassignment', 'o.obj === held.obj &&', 'true &&'],
  ['pc', 'another role is not a reassignment', 'o.role === held.role)', 'true)'],
  ['pc', 'another posture is not a reassignment', '(o.posture === held.posture &&', '(true &&'],
  [
    'pc',
    'an identical refresh is a reassignment',
    '!o || (o.posture === held.posture',
    '!o || (false && o.posture === held.posture'
  ],
  ['pc', 'the protection window starts at the mission', 's.t <= epoch.t + 1e-6 ||', 's.t <= m.t + 1e-6 ||'],
  [
    'pc',
    'the protection window runs past the expiry',
    's.t >= m.t + m.until - 1e-6) return;',
    's.t > m.t + m.until + 100) return;'
  ],
  [
    'pc',
    'row 18: the expiry instant is inside the protection window',
    's.t >= m.t + m.until - 1e-6) return;',
    's.t > m.t + m.until + 1e-6) return;'
  ],
  // the fail-open guards of #1156 this line did not test yet (the G1-only comparator, the arm roles of a result, the exit trace)
  [
    'gate',
    'a missing G1-only route-out comparator passes',
    'if (!(route(d).n > 0) || !(route(gd).n > 0))',
    'if (!(route(d).n > 0))'
  ],
  [
    'guard',
    'the arm roles are not checked in a result',
    'if (def && def.requireArmRoles && complete)',
    'if (false)',
    'full'
  ],
  [
    'pc',
    'another force trace in the window is the exit evidence',
    "if (String(e.why || '').indexOf(exitWhy) !== 0) return;",
    ''
  ],
  [
    'pc',
    'the exit trace of another objective is the exit evidence',
    "exitWhy = 'consolidation at ' + was + ' ends:'",
    "exitWhy = 'consolidation at '"
  ],
  // the withdrawal procedure rows (Sol 8073001308 sections 1 and 3)
  ['json', 'row 12 bounds: 90% -> 50%', '"legComply": 0.9', '"legComply": 0.5'],
  ['json', 'row 12 bounds: 60% -> 20%', '"coverFrac": 0.6', '"coverFrac": 0.2'],
  ['json', 'row 12 abort: 15 m -> 90 m', '"abortMove": 15', '"abortMove": 90'],
  [
    'gate',
    'row 12 bounds not held',
    'goodLegs.length >= P.legComply * legs.length - 1e-9 ? PASS : FAIL',
    'PASS'
  ],
  ['gate', 'row 12 bounds: too few bounds pass', 'if (legs.length < P.minEpisodes)', 'if (legs.length < 1)'],
  [
    'gate',
    'row 12 bounds: a bound that ended time up complies',
    "l.how === 'spots' && (l.team === 'all'",
    "(l.team === 'all'"
  ],
  [
    'gate',
    'row 12 bounds: the covering team is not judged',
    "(l.team === 'all' || l.cover >= P.coverFrac - 1e-9) && l.end",
    'l.end'
  ],
  ['gate', 'row 12 bounds: the moving team need not be at cover', '&& l.end >= P.coverFrac - 1e-9', ''],
  ['gate', 'row 12 bounds: a lost team is judged', "(l.how === 'spots' || l.how === 'timeup') &&", ''],
  ['gate', 'row 12 closing in the withdrawal passes', 'wp.closeMetres >= 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'row 12 closing: too few withdrawals pass',
    '!okNum(wp.closeN) || wp.closeN < P.minEpisodes',
    '!okNum(wp.closeN)'
  ],
  ['gate', 'row 12 attack actions pass', 'wd.offenseSamples === 0 ? PASS : FAIL', 'PASS'],
  ['gate', 'row 12 no withdrawal sampled is a pass', '!okNum(wd.actSamples) || wd.actSamples === 0', 'false'],
  ['gate', 'row 12 an abort that crossed passes', 'crossed.length === 0 ? PASS : FAIL', 'PASS'],
  [
    'gate',
    'row 12 no abort measured is a pass',
    '!moves || !okNum(wd.aborts) || wd.aborts === 0 || moves.length === 0',
    'false'
  ],
  [
    'gate',
    'a pool leaves out the withdrawals of the second cell',
    'pull: list.reduce((a, x) => addObj(a, x && x.pull), {})',
    'pull: addObj({}, list[0] && list[0].pull)'
  ],
  ['pc', 'a squad that traced no bound has an active withdrawal', 'if (!legs.length) return;', ''],
  ['pc', 'a bound after the arrival counts', 'if (arrive != null) return;', ''],
  ['pc', "another squad's bound counts", 'e.sq === m.sq && e.t >= m.t - 1e-6', 'e.t >= m.t - 1e-6'],
  ['pc', 'a bound before the mission counts', 'e.t >= m.t - 1e-6 && e.t <= end + 1e-6', 'e.t <= end + 1e-6'],
  ['pc', 'a bound after the expiry counts', 'e.t >= m.t - 1e-6 && e.t <= end + 1e-6', 'e.t >= m.t - 1e-6'],
  ['pc', 'a defend-observe mission has a withdrawal', "if (m.kind !== 'pullBackObserve') return;", ''],
  [
    'pc',
    'a bound that ran out of time ended at its spots',
    "close(e.t, done[2] === 'at its spots' ? 'spots' : done[2] === 'time up' ? 'timeup' : 'lost');",
    "close(e.t, 'spots');"
  ],
  [
    'pc',
    'the withdrawal runs to the expiry, not the arrival',
    't1: arrive != null ? arrive : end,',
    't1: end,'
  ],
  ['pc', 'the static comparison keeps the withdrawal', 'if (p && !moving) {', 'if (p) {'],
  ['pc', 'investigate is not an attack in a withdrawal', 'clear: 1, investigate: 1 }', 'clear: 1 }'],
  ['pc', 'advance is not an attack in a withdrawal', '{ advance: 1, bound: 1,', '{ bound: 1,'],
  ['pc', 'the moving team covers itself', 'smp.px.teams[w.sq][1 - +lg.team]', 'smp.px.teams[w.sq][+lg.team]'],
  [
    'pc',
    'the end of a bound is not given 10 s',
    'trace.samples[q].t <= lg.t1 + 10 + 1e-6',
    'trace.samples[q].t <= lg.t1 + 1e-6'
  ],
  [
    'pc',
    'the worst moving-team share is the end share',
    'rec.end = rec.end == null ? v : Math.max(rec.end, v)',
    'rec.end = rec.end == null ? v : Math.min(rec.end, v)'
  ],
  [
    'pc',
    'moving toward the contact is moving away',
    'out.closeMetres +=\n        dist(cent(m1)[0], cent(m1)[1], c0[0], c0[1]) - dist(cent(m0)[0], cent(m0)[1], c0[0], c0[1]);',
    'out.closeMetres +=\n        dist(cent(m0)[0], cent(m0)[1], c0[0], c0[1]) - dist(cent(m1)[0], cent(m1)[1], c0[0], c0[1]);'
  ],
  [
    'pc',
    'squad observe traces are not kept',
    "if (rt.i.kind[i] === 1 && action === 'observe')",
    'if (false)',
    'full'
  ],
  [
    'pc',
    'the teams of a squad are not sampled',
    'smp.px = { f: f, truth: truth, posture: posture, teams: teams };',
    'smp.px = { f: f, truth: truth, posture: posture };',
    'full'
  ],
  // the validation set of three blocks (Sol 8073001308)
  ['guard', 'a block is run alone', 'if (def.blockOf)\n    refuse(', 'if (false)\n    refuse('],
  ['guard', 'a spent block is run', 'if (bd.spent) refuse(', 'if (false) refuse('],
  ['guard', 'the combined hash is not checked', 'if (all !== def.hash)', 'if (false)'],
  ['guard', 'a block of another set is a block', 'if (!bd || bd.blockOf !== name || bd.blocks)', 'if (!bd)'],
  ['guard', 'two blocks may play the same battle', 'if (seen[battleKey(x)])', 'if (false)'],
  [
    'guard',
    'a result need not record its blocks',
    'if (JSON.stringify(f.blocks) !== JSON.stringify(now.blocks))',
    'if (false)',
    'full'
  ],
  [
    'guard',
    'a result need not record its offsets',
    'if (JSON.stringify(doc.seedOffsets) !== JSON.stringify(now.offsets))',
    'if (false)',
    'full'
  ],
  ['sets', 'the flag-off arm is not required', '        "flagoff",\n', ''],
  ['sets', 'a block replays an inspected seed', '"seedOffset": 14', '"seedOffset": 1'],
  ['cli', 'only the first block is run', 'blocks.forEach(b =>', '[blocks[0]].forEach(b =>', 'full'],
  [
    'cli',
    'the cases of two blocks collide',
    "r.cases[(j.block ? j.block + ':' : '') + j.name]",
    'r.cases[j.name]',
    'full'
  ],
  [
    'gate',
    'the blocks are not reported on their own',
    'f.blocks.forEach(function (bl) {',
    '[].forEach(function (bl) {',
    'full'
  ],
  // the measures (principles-census.js)
  [
    'pc',
    'a pull-back on a stale report is legal',
    'var srcFresh = m.srcAge != null && m.srcAge <= 15;',
    'var srcFresh = true;'
  ],
  [
    'pc',
    'row 15: the age of a pull-back report runs from its delivery',
    'var srcFresh = m.srcAge != null && m.srcAge <= 15;',
    'var srcFresh = m.age != null && m.age <= 15;'
  ],
  ['pc', 'a pull-back with no route is legal', ": !route ? 'noRoute' : null", ': null'],
  ['pc', 'a pull-back that cannot be measured is legal', "route == null ? 'unmeasured' :", 'false ? 0 :'],
  ['pc', 'an in-place defence need not replace the assault', "if (!epoch) reason = 'notReplaced';", ''],
  ['pc', 'an in-place defence may be reassigned early', "if (!traced) reason = 'reassignedEarly';", ''],
  ['pc', 'a fresh loss does not explain a reassignment', '/^(lost |collapse)/.test(', '/^(zzz)/.test('],
  ['pc', 'an in-place defence with no expiry is legal', "if (m.until == null) reason = 'incomplete';", ''],
  [
    'pc',
    'an in-place defence of a squad not assaulting is legal',
    "else if (!before || before.posture !== 'assault') reason = 'noAssault';",
    "else if (false) reason = 'noAssault';"
  ],
  [
    'pc',
    'assault orders to protected squads are not counted',
    "if (n.sq === m.sq && n.posture === 'assault' && n.t > m.t && n.t < m.t + win - 1e-6)\n        out.assaultIssued++;",
    'if (false) out.assaultIssued++;'
  ],
  [
    'pc',
    'assault orders before the mission count',
    'n.t > m.t && n.t < m.t + win - 1e-6',
    'n.t < m.t + win - 1e-6'
  ],
  [
    'pc',
    'row 12: the expiry instant is inside the protection window',
    'n.t < m.t + win - 1e-6)',
    'n.t <= m.t + win + 1e-6)'
  ],
  [
    'pc',
    'row 12: the protection window runs past the expiry',
    'n.t < m.t + win - 1e-6)',
    'n.t < m.t + win + 100)'
  ],
  [
    'pc',
    'a consolidation exit need not name a squad',
    "(String(e.why || '').match(/\\b(?:us|ge)-[sr]\\d+\\b/g) || []).forEach(q => (named[q] = 1));",
    '(["us-s0","us-s1","us-s2","us-s3","us-s4","ge-s0","ge-s1","ge-s2","ge-s3","ge-s4"]).forEach(q => (named[q] = 1));'
  ],
  [
    'pc',
    'a trace 10 s before the consolidation exit is too early',
    'if (e.side === side && e.t >= t0 - 10 - 1e-6 && e.t <= smp.t + 5 + 1e-6)',
    'if (e.side === side && e.t >= t0 - 100 - 1e-6 && e.t <= smp.t + 5 + 1e-6)'
  ],
  [
    'pc',
    'a trace 5 s after the consolidation exit is too late',
    'if (e.side === side && e.t >= t0 - 10 - 1e-6 && e.t <= smp.t + 5 + 1e-6)',
    'if (e.side === side && e.t >= t0 - 10 - 1e-6 && e.t <= smp.t + 50 + 1e-6)'
  ],
  ['pc', 'a report 15 s -> 100 s old is fresh at the exit', 'smp.t - r[9] <= 15', 'smp.t - r[9] <= 100'],
  ['pc', 'a report from before the consolidation counts', 'r[9] > s0.t', 'false'],
  [
    'pc',
    'a move of 10 m is not a change',
    'dist(r[3], r[4], r0[3], r0[4]) >= 10',
    'dist(r[3], r[4], r0[3], r0[4]) >= 100'
  ],
  [
    'pc',
    'a contact moving 20 m is not a change',
    'dist(r[5][0], r[5][1], r0[5][0], r0[5][1]) >= 20',
    'dist(r[5][0], r[5][1], r0[5][0], r0[5][1]) >= 200'
  ],
  [
    'pc',
    'reported power 0.10 is not a change',
    'Math.abs(r[1] - r0[1]) >= 0.1 - 1e-9',
    'Math.abs(r[1] - r0[1]) >= 1'
  ],
  ['pc', 'a posture change is not a change', 'r[8] !== r0[8] ||', 'false ||'],
  [
    'pc',
    'a squad with no start report shows a change',
    'if (!r || !r0) return false;',
    'if (!r) return false;'
  ],
  ['pc', 'consolidation seconds are not counted', 'out.seconds += SAMPLE;', ''],
  ['pc', 'still consolidating is not counted', 'if (k === lastK) out.still++;', ''],
  ['pc', 'an exit is not counted', 'out.exits++;', 'void 0;'],
  [
    'pc',
    'an unchanged response counts changes after 30 s',
    'e.t >= ep.t0 - 5 && e.t <= ep.t0 + 30',
    'e.t >= ep.t0 - 5'
  ],
  [
    'pc',
    'an unchanged episode ignores the traced mission',
    'if (!orderChanged && !mission) out.unchanged++;',
    'if (!orderChanged) out.unchanged++;'
  ],
  [
    'pc',
    'an unchanged episode ignores the changed order',
    'if (!orderChanged && !mission) out.unchanged++;',
    'if (!mission) out.unchanged++;'
  ],
  [
    'pc',
    'a defendObserve is a qualifying G2b episode',
    "if (mission.kind !== 'defendObserve') {",
    'if (true) {'
  ],
  ['pc', 'static writes are not looked for', "'\\\\b(?:rt\\\\.(?:f|i)'", "'\\\\b(?:rt\\\\.(?:ZZ|YY)'"],
  [
    'pc',
    'casualties of one side only',
    "return k && typeof k.us === 'number' && typeof k.ge === 'number' ? k.us + k.ge : 0;",
    "return k && typeof k.us === 'number' ? k.us : 0;"
  ],
  ['pc', 'churn per squad-minute is not squad-minutes', 'squadMinutes: +(', 'squadMinutesX: +('],
  [
    'pc',
    'a pull-back event needs no distress action',
    "ev.action === 'distress' && G2_MISSION.exec(ev.why || '')",
    "G2_MISSION.exec(ev.why || '')"
  ],
  // the guards (census-guard.js, census-sets.json)
  ['guard', 'the spent set is run again', 'if (def.spent) refuse(', 'if (false) refuse('],
  [
    'guard',
    'a run needs no gate from Kit',
    "if (def.requireGated && String(A.gated || '') !== String(A.head))",
    'if (false)'
  ],
  [
    'guard',
    'a gate for another head will do',
    "String(A.gated || '') !== String(A.head)",
    "String(A.gated || '') === ''"
  ],
  ['guard', 'a run may lack arms', 'if (need.length)', 'if (false)'],
  ['sets', 'g1 is not spent', '"spent":', '"spentX":'],
  ['sets', 'g1-reserve needs no gate', '"requireGated": true', '"requireGated": false'],
  ['sets', 'g1-reserve needs no arms', '"requireArms": [', '"requireArmsX": ['],
  // the report and the command line (end to end)
  ['gate', 'a changed G2 gate is judged', 'if (doc.g2Gate !== gh)', 'if (false)', 'full'],
  [
    'gate',
    'a result of another set is judged',
    'name: VALIDATION,\n    hash: G.frozenSet(VALIDATION, M).hash',
    'name: doc.frozen && doc.frozen.name,\n    hash: doc.frozen && doc.frozen.hash',
    'full'
  ],
  ['gate', 'a missing arm is judged', 'if (need.length) G.refuse(', 'if (false) G.refuse(', 'full'],
  [
    'gate',
    'a blind or empty arm is judged',
    'G.checkMeasured(x[1].aggregate,',
    'void (x[1].aggregate,',
    'full'
  ],
  [
    'gate',
    'a pending row passes',
    'process.exit(fail || pending ? 1 : 0);\n}\n\nmodule.exports',
    'process.exit(fail ? 1 : 0);\n}\n\nmodule.exports',
    'full'
  ],
  ['cli', 'the G2 gate hash is not recorded', 'g2Gate: F ?', 'g2Gate: false ?', 'full'],
  [
    'cli',
    'the per-battle hash is not recorded',
    "res.hash = require('crypto')",
    "res.hashX = require('crypto')",
    'full'
  ],
  ['gate', 'a changed G1 gate is judged', 'if (doc.g1Gate !== g1gh)', 'if (false)'],
  [
    'gate',
    'a missing flag-off trace hash passes',
    'fo.flagoff.some((h, i) => !h ||',
    'false && fo.flagoff.some((h, i) => !h ||'
  ],
  ['guard', 'an @t2 arm may run trucks 0', 't2 ? opts.trucks !== 2 :', 'false ? opts.trucks !== 2 :'],
  ['guard', 'an arm may have the wrong flags', 'if (got !== !!want[k])', 'if (false)'],
  [
    'pc',
    'row 18: the decision tick is read as the order before it',
    'var k = sampleIndex(trace, m.t, true);',
    'var k = sampleIndex(trace, m.t);'
  ],
  ['pc', 'row 18: the protected order is read after the decision tick', 's.t >= m.t - 1e-6 &&', 's.t > m.t &&'],
];

function run(full) {
  return cp.spawnSync(process.execPath, [check], {
    encoding: 'utf8',
    timeout: 600000,
    env: Object.assign({}, process.env, full ? {} : { G2_CHECK_NO_BATTLE: '1' })
  }).status;
}
function restore() {
  Object.keys(F).forEach(k => fs.writeFileSync(path.join(__dirname, F[k]), original[k]));
}
['SIGINT', 'SIGTERM'].forEach(sig =>
  process.on(sig, function () {
    restore();
    process.exit(130);
  })
);
// MUTANT_SHARD=k/n runs the k-th of n slices of the list (the full list is still checked for its texts), for a run in parts
var shard = /^(\d+)\/(\d+)$/.exec(process.env.MUTANT_SHARD || '');
var mine = (m, i) => !shard || i % +shard[2] === +shard[1] - 1;

var missed = [];
try {
  if (run(true) !== 0) throw new Error('the check fails on the unmutated files');
  MUTANTS.forEach(function (m) {
    if (original[m[0]].indexOf(m[2]) < 0)
      throw new Error('mutant "' + m[1] + '": the text to change is not in ' + F[m[0]] + ': ' + m[2]);
  });
  MUTANTS.forEach(function (m, i) {
    if (!mine(m, i)) return;
    restore();
    var text = m[5] === 'all' ? original[m[0]].split(m[2]).join(m[3]) : original[m[0]].replace(m[2], m[3]);
    fs.writeFileSync(path.join(__dirname, F[m[0]]), text);
    var status = run(m[4] === 'full');
    console.log((status !== 0 ? 'caught ' : 'MISSED ') + m[1]);
    if (status === 0) missed.push(m[1]);
  });
} finally {
  restore();
}
var ran = MUTANTS.filter(mine).length;
console.log(
  missed.length
    ? missed.length + ' of ' + ran + ' mutants missed: ' + missed.join('; ')
    : 'all ' + ran + ' mutants caught' + (shard ? ' (slice ' + shard[1] + ' of ' + shard[2] + ')' : '')
);
process.exit(missed.length ? 1 : 0);
