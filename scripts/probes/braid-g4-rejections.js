'use strict';
// Passive G4 evidence, one fixed Meeting 4 cell per fresh Node process.
// node scripts/probes/braid-g4-rejections.js 0 0 [observe] > cell.json
// Run both ways, then use: node scripts/probes/braid-g4-rejections.js compare control.json observed.json
// Args: trucks (0/2), respawn (0/1). For the historical completion case,
// run this same file in a separate checkout of #1227. Never import from the sim.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const Module = require('node:module');
const forceFile = require.resolve('../../braid/tactics/force/tactics.js');
const source = fs.readFileSync(forceFile, 'utf8');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const versions = {
  '2ace9e173a56e064fe9ed6e4780dc2e0023adc2732bb8f33532e15655afe978d': 1434, // G5.5 is off in this probe.
  'eb80835b73dca1611987d6da41a4fc49d46e4ba13f5fb1ed69bd6f2bb0d93ccb': 1434, // and twoSides (spec 025), which is off there
  '39233690f93efdf41c3c36d768fcac5de479eefe1aa39d4852142861c6c74294': 1434,
  '397c38133eb6d29b0cc291b6383878786dd74f69ae8d94ded3dddd9d59aad9ec': 1421,
  'eb4e7c6e1b709eaefab6d5272ad4266df7635b4df7aa7f0d68cf8548bdc9011f': 1420,
  '1f0fd1454aec929ae1f8f406c6425b8be7dc346fc1556e020b5b1ecfcfd77da2': 1432,
  '4e14cc0b5511e43fbfd4a5daf4830cd797e2e70735a8123eecfb36a495db49a6': 1405,
  '832c3a162d142f80bf40783127ba657751c68f022155288648329ecff8ceb09a': 1419,
  'a87385e467d299eeaa923384045c37471dd4bd3d2b6b3cea4f71b5fb3be8890d': 1414,
  '95795922575466d49295167bd58c75cc1036d9ac95042cc73cc810cf0ce5c403': 1298,
  '880b5f8af36cc91fedb56276eabec6edc0d803b01cbc8c6d8ecb20d206f83abf': 1291,
  '0c6dc1c8a53f5e6de3f1c3dd19902ecdb44eb44ae9a31c24051191f4d9c6743b': 1278,
  'b8bc4920c8e2aac7ef7be5be92475efa61ade406633abe303bc7823d97bc06a9': 1261,
  'a415d84b22f25dda21acc39dbd34a7be24b9a00e05b4a43bbfc98f009687b4d9': 1238,
  '36f11a9382db1290fa2b2c8712cd0d2577b3b4178623d1d7d3ab54027d8689eb': 1230,
  '74649ee21260992c6fa6f10654e8c813876be7c184a1ba5428389776809b6063': 1227
};
const version = versions[hash(source)];
assert(version, 'Unknown force code. Review anchors before use.');
const skipped = 'unevaluated';

// The ledger has already tried the permitted assembly fallback. At this
// return a single match necessarily equals the destination. Associate the
// case with the exact proof, without adding any fields to it.
function observeOrigins() {
  const file = require.resolve('../../braid/tactics/force/terrain-ledger.js');
  assert(!require.cache[file], 'Install before loading the ledger');
  const code = fs.readFileSync(file, 'utf8');
  const ledgers = [
    '8624cbfda10e170a513ccf0e5c64e75860ec7a0d559c3467fd2458174802a2bb', // since #1291
    'daa00aeb1c57af657eb46f5933a04ae112124c88dcb8e15a4a893df6702f5403'
  ];
  assert(ledgers.includes(hash(code)), 'Unknown ledger code. Review its anchor before use.');
  const anchor = "return unknown('no distinct origin');";
  assert.equal(code.split(anchor).length, 2);
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(require('node:path').dirname(file));
  mod.origins = new WeakMap();
  require.cache[file] = mod;
  try {
    mod._compile(
      code.replace(
        anchor,
        `{
      const result = unknown('no distinct origin');
      module.origins.set(result, areas.length === 0 ? 'no matching area' :
        areas.length === 1 ? 'origin equals destination' : 'ambiguous area');
      return result;
    }`
      ),
      file
    );
    mod.loaded = true;
  } catch (error) {
    delete require.cache[file];
    throw error;
  }
  return mod;
}

// Feed only snapshots to the consumer. Null is an unknown result of a lookup.
// A computed value need not have reached its admission check. In particular,
// chooseCourse looks up opposition and (with movers) passage even on an axis veto.
function observe(consume) {
  assert(!require.cache[forceFile], 'Install before loading the runtime');
  const { origins } = observeOrigins();
  const mod = new Module(forceFile, module);
  mod.filename = forceFile;
  mod.paths = Module._nodeModulePaths(require('node:path').dirname(forceFile));
  const clearByProposal = new WeakMap();
  mod.departure = (choices, clear) => clearByProposal.set(choices, clear);
  mod.capture = (
    rt,
    force,
    old,
    why,
    departures,
    picture,
    prior,
    oppositionBefore,
    rows,
    scored,
    best,
    selected,
    margin,
    checks,
    compared,
    consolidation
  ) => {
    const clear = clearByProposal.get(departures);
    const reports = picture.rows.map(row => {
      const report = rt.reports[force]?.[row.source];
      return {
        ...row,
        sent: report?.src ?? null,
        received: report?.t ?? null,
        sighted: report?.contact?.observedAt ?? null,
        hasTrack: !!report?.contact,
        departureClear: clear ? clear.has(row.source) : skipped
      };
    });
    const hold = scored.find(e => !e.steps.length);
    const candidates = rows.map(row => {
      const entry = scored.find(e => e.id === row.plan);
      const ran = checks.get(entry);
      const stages = Object.fromEntries(
        ['power', 'movers', 'opposition', 'passage', 'confidence'].map(name => [
          name,
          ran.has(name) ? 'reached' : skipped
        ])
      );
      const direct = compared === entry;
      const originCase = origins.get(row.passage);
      assert.equal(originCase !== undefined, row.passage?.reason === 'no distinct origin');
      const holdRaw = direct ? consolidation : hold?.raw;
      const comparison = row.legal
        ? {
            raw: entry.raw,
            score: entry.score,
            kept: entry.kept,
            holdRaw: holdRaw ?? skipped,
            holdScore: hold?.score ?? skipped,
            rawMinusHold: holdRaw == null ? skipped : entry.raw - holdRaw,
            // This unrounded comparison was made only for the selected shift.
            shiftMargin: direct ? margin : skipped,
            aboveRequired: direct ? entry.raw - holdRaw - margin : skipped
          }
        : skipped;
      return {
        ...row,
        passage: row.passage ?? skipped,
        ...(originCase ? { originCase } : {}),
        axisVeto: entry.whyNot ?? null,
        stages,
        moverChecks: ran.has('movers') ? ran.visits : skipped,
        comparison,
        chosen: selected === entry
      };
    });
    consume(
      JSON.parse(
        JSON.stringify({
          t: rt.t,
          hq: rt.ext[force],
          why,
          prior,
          oppositionBefore,
          review: old.consolidate ? 'consolidation' : 'completion',
          heldSince: old.consolidatedAt,
          incumbent: old.effort.map(j => rt.ext[j]),
          reports,
          initialBest: best.id,
          selected: selected.id,
          planMargin: margin,
          candidates
        })
      )
    );
  };

  // In-memory copy only. Mark actual short-circuit operands; never call a
  // predicate again or evaluate a skipped expression for the sake of logging.
  let code = source;
  function replaceOnce(anchor, replacement) {
    assert.equal(code.split(anchor).length, 2, anchor);
    code = code.replace(anchor, () => replacement);
  }
  replaceOnce('    return choices;', '    module.departure(choices, clear);\n    return choices;');
  const start = '    for (var entry of scored) {';
  replaceOnce(
    start,
    "    const checks = old && (old.consolidate || why === 'plan done' || why.endsWith(' taken: assess next course')) ? new Map() : null;\n" +
      '    let compared = null;\n' +
      start
  );
  const attack = '      if (!entry.steps.length) continue;';
  replaceOnce(
    attack,
    attack + '\n      const reached = checks && new Set(); if (checks) checks.set(entry,reached);'
  );
  function mark(expr, name) {
    replaceOnce(expr, "(reached?.add('" + name + "'), " + expr + ')');
  }
  mark('!(men.share >= EFFORT_SHARE)', 'power');
  const visit = 'members.some(j => {';
  replaceOnce(
    visit,
    visit + "\n            if (reached) { reached.add('movers'); (reached.visits ??= []).push(rt.ext[j]); }"
  );
  replaceOnce(
    "else if (opp == null) veto = 'opposition unknown';",
    "else if ((reached?.add('opposition'), opp == null)) veto = 'opposition unknown';"
  );
  mark('!route || !usablePassage(route)', 'passage');
  mark(
    'confidence(reactionEvidence.fix, reactionEvidence.geometry, reactionEvidence.timely) < REACTION_FLOOR',
    'confidence'
  );
  const compare = '      var consolidation = scorePlan(rt, force, { steps: [] }, avail).score;';
  replaceOnce(compare, compare + '\n      compared = selected;');
  const end = "    rows.push({\n      course: 'consolidate',";
  replaceOnce(
    end,
    '    if (checks) module.capture(rt,force,old,why,departures,picture,prior,oppositionBefore,rows,scored,best,selected,PLAN_MARGIN,checks,compared,consolidation);\n' +
      end
  );
  require.cache[forceFile] = mod;
  try {
    mod._compile(code, forceFile);
    mod.loaded = true;
  } catch (error) {
    delete require.cache[forceFile];
    delete require.cache[require.resolve('../../braid/tactics/force/terrain-ledger.js')];
    throw error;
  }
}
module.exports = { observe };
if (require.main === module) {
  const [trucks, respawn, mode] = process.argv.slice(2);
  if (trucks === 'check-origin') {
    const ledger = observeOrigins();
    const flags = { shiftAccess: true, terrainIntel: true };
    const fix = { s: { x: 0, z: 0, transit: 0, src: 1, t: 2 } };
    for (const [ids, expected] of [
      [[], 'no matching area'],
      [['A', 'C'], 'ambiguous area'],
      [['B'], 'origin equals destination'],
      [[], undefined]
    ]) {
      const issued = ids.map(id => ({ id, x: 0, z: 0, radius: 1 }));
      const proof = ledger.exports.shift(flags, 2, 'us', 'B', issued, expected ? fix : {}, [], ['s'], []);
      assert.deepEqual(proof, { access: 'unknown', reason: expected ? 'no distinct origin' : 'no foot fix' });
      assert.equal(ledger.origins.get(proof), expected);
    }
  } else if (trucks === 'compare') {
    const [control, probe] = [respawn, mode].map(file => JSON.parse(fs.readFileSync(file, 'utf8')));
    assert.equal(control.reviews.length, 0);
    assert(probe.reviews.length);
    assert.deepEqual(control.run, probe.run);
    assert.equal(probe.run.seconds, 600);
    assert.equal(probe.run.version, version);
    const counts = {};
    for (const r of probe.reviews) {
      assert(r.t >= 0 && r.t <= 600);
      for (const c of r.candidates) {
        assert(c.legal ? !c.veto : !!c.veto);
        assert(c.members.every(id => r.reports.some(row => row.source === id)));
        const key = r.review + ' / ' + (c.veto || (c.chosen ? 'chosen' : 'legal alternative'));
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    console.log(JSON.stringify({ run: probe.run, counts }));
  } else {
    assert(['0', '2'].includes(trucks) && ['0', '1'].includes(respawn));
    assert(mode === undefined || mode === 'observe');
    const reviews = [];
    if (mode) observe(row => reviews.push(row));
    const flags =
      'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage';
    const names = flags.split(' ');
    if (version >= 1230) names.push('coordinatedAssault', 'haltedCourse');
    const opts = {
      scenario: 'meeting',
      seed: 4,
      squads: 5,
      enemySquads: 5,
      trucks: +trucks,
      respawn: !!+respawn,
      dt: 0.1,
      duration: 600,
      ...Object.fromEntries(names.map(k => [k, true]))
    };
    const orders = crypto.createHash('sha256');
    const M = require('../braid-handoff/census/generals/momentum-census.js');
    const trace = M.record(opts, 600, b => orders.update(JSON.stringify(b.rt.orders) + '\n'));
    const run = {
      version,
      opts,
      seconds: trace.end.time,
      orders: orders.digest('hex'),
      trace: hash(JSON.stringify(trace))
    };
    console.log(JSON.stringify({ run, reviews }));
  }
}
