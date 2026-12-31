'use strict';

// G5h. How often a natural battle gives the G5g review something to compare, and what stops it when it does not.
// Offline only: nothing in the game loads this file.
//   node braid/opportunity-census.cjs twin-valleys:4 --until=360          one battle, counters for both sides
//   node braid/opportunity-census.cjs meeting:132 --trace                 and what each kept attempt had to go on
//   node braid/opportunity-census.cjs twin-valleys:4 --with=airRecon=1    with another option of the address
//   node braid/opportunity-census.cjs --merge a.json b.json               counters of several battles together
const { episode, skipped, outcomes, summarize } = require('./opportunity-outcomes.cjs');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const Tactics = require('./tactics.js');
const frozen = require('../scripts/braid-handoff/census/generals/census-sets.json').sets;

const SIDES = ['us', 'ge'];
const G5 = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs'].map(
  k => 'strongpoint' + k + '=1'
);
const COUNTERS = [
  'stops',
  'reasons',
  'decisionBlockers',
  'directBlockers',
  'rowBlockers',
  'soleBlockers',
  'missing',
  'sightings',
  'funding'
];
const add = (into, key, n = 1) => (into[key] = (into[key] || 0) + n);

function heldOut(scenario, seed) {
  return Object.values(frozen).some(set => set.battles.some(b => b.scenario === scenario && b.seed === seed));
}
function options(scenario, seed, extra = []) {
  if (heldOut(scenario, seed)) throw Error(scenario + ' ' + seed + ' is held out for validation');
  const search = '?' + [...G5, 'g5Opportunity=1', 'g5Diagnostics=1', ...extra].join('&');
  return battleOptions({ scenario, seed, search });
}

// Each crossing on foot this HQ was told of, once. The number with measured exposure is the number a review can use.
function crossings(rows) {
  const out = { reported: 0, betweenObjectives: 0, exposureMeasured: 0, over30s: 0, shortest: null };
  for (const r of rows) {
    out.reported++;
    if (!r.approach.startsWith('@')) out.betweenObjectives++;
    if (r.cover) out.exposureMeasured++;
    if (r.travelSeconds > 30) out.over30s++;
    if (out.shortest == null || r.travelSeconds < out.shortest) out.shortest = +r.travelSeconds.toFixed(1);
  }
  return out;
}

// Can any walk into the main objective count at all? Its shelter is measured against one enemy seen before he left, and
// that sighting expires after 30 s (terrain-intel.js), so a longer walk is reported without exposure and proves nothing.
// The fastest man there can be, on a road all the way, covers less than 162 m in 30 s: 4.7 m/s x 1.39 x 1.1 while his breath lasts
// and 2.8 m/s x 1.29 x 1.1 while it returns (world.js breathe, buildFor). An upper bound: no real squad comes near it.
const WALK_CEILING = 162;
function geometry(b) {
  const objectives = [...b.rt.objectives.values()].map(o => ({
    id: o.id,
    x: o.x,
    z: o.z,
    r: o.r,
    priority: o.priority
  }));
  const main = objectives.reduce((a, o) => (o.priority > a.priority ? o : a));
  const rear = SIDES.flatMap(side => b.rt.assemblyAreas?.[b.rt.idOf(side + '-hq')] || []);
  const origins = [
    ...objectives.filter(o => o !== main),
    ...rear.map(a => ({ id: a.id, x: a.x, z: a.z, r: a.radius }))
  ];
  const gap = (a, o) => Math.max(0, Math.round(Math.hypot(a.x - o.x, a.z - o.z) - a.r - o.r));
  // A comparison needs three walks: origin to stop, stop to main, and origin straight to main.
  const ways = [];
  for (const stop of objectives)
    for (const from of stop === main ? [] : origins)
      if (from !== stop) {
        const legs = [gap(from, stop), gap(stop, main), gap(from, main)];
        ways.push({ from: from.id, stop: stop.id, legs, longest: Math.max(...legs) });
      }
  ways.sort((a, b) => a.longest - b.longest);
  return { main: main.id, best: ways[0], possible: ways.filter(w => w.longest <= WALK_CEILING).length };
}

function census(scenario, seed, { until = 1200, extra = [] } = {}) {
  const b = createBattle(options(scenario, seed, extra));
  const land = geometry(b);
  const seen = new Set();
  const episodes = [];
  const sides = {};
  const trips = {};
  for (const side of SIDES) {
    sides[side] = { commitments: 0, seconds: {}, episodes: { recorded: 0, skipped: {} } };
    trips[side] = new Map();
  }
  let second = 0;
  function read() {
    const pulse = b.time + 1e-9 >= second;
    if (pulse) second++;
    for (const side of SIDES) {
      const hq = b.rt.idOf(side + '-hq');
      const plan = b.rt.plans?.[hq];
      const out = sides[side];
      if (plan && !seen.has(plan)) {
        seen.add(plan);
        out.commitments++;
        const brief = b.tactics.brief(b.rt, hq);
        const why = skipped(brief);
        if (why) add(out.episodes.skipped, why);
        else {
          out.episodes.recorded++;
          episodes.push(episode(brief));
        }
      }
      // Once a second, whether or not a plan is being weighed: is the evidence there at any other time?
      if (!pulse || !b.rt.i.alive[hq]) continue;
      add(out.seconds, Tactics.opportunityEvidence(b.rt, hq).depth);
      for (const r of b.rt.reports.ground?.[hq] || [])
        trips[side].set([r.source, r.observation, r.approach, r.axis].join(), r);
    }
  }
  read();
  while (b.time < until && !b.ended) {
    b.step();
    read();
  }
  const rows = outcomes(episodes, b.stats.captures, b.time);
  for (const side of SIDES) {
    const out = sides[side];
    const log = b.rt.opportunityLogs[b.rt.idOf(side + '-hq')];
    out.log = structuredClone(log);
    // One decision can commit twice. The first review was never acted on and the brief never showed it.
    out.superseded = log.attempts - out.commitments;
    out.crossings = crossings(trips[side].values());
    const mine = rows.filter(r => r.side === side);
    out.outcomes = {
      sampled: mine.length,
      repeated: out.episodes.recorded - mine.length,
      captured: mine.filter(r => r.captured).length,
      captureWindowCut: mine.filter(r => r.captured == null).length,
      retained: mine.filter(r => r.retained).length,
      retentionWindowCut: mine.filter(r => r.captured && r.retained == null).length
    };
  }
  return {
    scenario,
    seed,
    extra,
    time: b.time,
    ended: !!b.ended,
    geometry: land,
    sides,
    groups: summarize(rows)
  };
}

// Counters only. Rates over battles stay with whoever reads them: attempts of one battle are not independent.
function merge(results) {
  const total = { battles: results.length, sides: {} };
  for (const side of SIDES) {
    const sum = {
      attempts: 0,
      commitments: 0,
      superseded: 0,
      candidates: 0,
      legal: 0,
      onlyWalks: 0,
      eligible: 0,
      battlesEligible: 0
    };
    for (const key of [...COUNTERS, 'seconds', 'crossings', 'outcomes', 'skipped']) sum[key] = {};
    const est = { reviews: 0, stops: 0, compared: 0, reviewsCompared: 0, engaged: 0, sooner: 0, battles: 0 };
    const why = { reasons: {}, stopReasons: {} };
    for (const { sides } of results) {
      const { log, ...s } = sides[side];
      for (const key of ['attempts', 'candidates', 'legal', 'onlyWalks', 'eligible']) sum[key] += log[key];
      sum.commitments += s.commitments;
      sum.superseded += s.superseded;
      if (log.eligible) sum.battlesEligible++;
      // g5Estimates (spec 021), beside the reported ones and never added to them.
      if (log.estimates) {
        for (const key in est) est[key] += log.estimates[key] ?? 0;
        if (log.estimates.compared) est.battles++;
        for (const key in why)
          for (const [name, n] of Object.entries(log.estimates[key])) add(why[key], name, n);
        sum.estimates = { ...est, ...why };
      }
      const parts = {
        seconds: s.seconds,
        crossings: s.crossings,
        outcomes: s.outcomes,
        skipped: s.episodes.skipped
      };
      for (const key of COUNTERS) parts[key] = log[key];
      for (const [key, part] of Object.entries(parts))
        for (const [name, n] of Object.entries(part)) if (name !== 'shortest') add(sum[key], name, n);
    }
    total.sides[side] = sum;
  }
  return total;
}

// Which conditions stand between the reviews and a first comparison: how many stops would have nothing else against
// them if these were set aside. A question to the record, over the traces it kept. No comparison is made or claimed.
const WALKS = [
  'first crossing unproven',
  'crossing read for other movers',
  'onward crossing unproven',
  'direct crossing unproven'
];
const ORDERS = [
  'direct proposal vetoed',
  'mover in contact',
  'beyond reach',
  'not weaker than the current axis',
  'other veto'
];
const ASIDE = {
  'the walks': WALKS,
  'the walks and the rules for ordering a shift': [...WALKS, ...ORDERS],
  'those and the same squads': [...WALKS, ...ORDERS, 'different movers', 'different origin']
};
function setAside(results) {
  const out = { reviews: 0, stops: 0, left: {} };
  for (const name of Object.keys(ASIDE)) out.left[name] = { stops: 0, battles: 0 };
  for (const { sides } of results) {
    const hit = new Set();
    for (const side of SIDES)
      for (const audit of sides[side].log.traces) {
        out.reviews++;
        for (const row of audit.rows) {
          out.stops++;
          const against = [...audit.blockers, ...audit.direct.blockers, ...row.blockers];
          for (const [name, list] of Object.entries(ASIDE)) {
            if (row.eligible || !against.every(b => list.includes(b))) continue;
            out.left[name].stops++;
            hit.add(name);
          }
        }
      }
    for (const name of hit) out.left[name].battles++;
  }
  return out;
}

const words = o =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => n + ' ' + k)
    .join(', ') || 'none';

// One attempt in words: what each stop had to go on and what it lacked.
function explain(audit) {
  const lines = [
    audit.at.toFixed(1) + ' s · ' + audit.why + ' · ' + (audit.reason || audit.rows.length + ' stops weighed')
  ];
  if (audit.blockers.length) lines.push('  decision: ' + audit.blockers.join(', '));
  if (audit.direct)
    lines.push(
      '  direct to ' + audit.direct.axis + ': ' + (audit.direct.blockers.join(', ') || 'evidence complete')
    );
  for (const row of audit.rows)
    lines.push(
      '  ' +
        row.axis +
        ' first: ' +
        (row.eligible ? 'ELIGIBLE' : row.reason + ' · lacks ' + (row.blockers.join(', ') || 'nothing')) +
        ' · seen ' +
        (row.evidence.sightAge == null ? 'not in 30 s' : row.evidence.sightAge + ' s ago') +
        ' · opposition ' +
        (row.evidence.opposition ?? 'unknown')
    );
  return lines.join('\n');
}

module.exports = { census, geometry, merge, setAside, explain, heldOut, options };

if (require.main === module) {
  const args = process.argv.slice(2);
  const value = (name, fallback) =>
    args.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3) ?? fallback;
  const plain = args.filter(a => !a.startsWith('--'));
  if (args.includes('--merge')) {
    const { readFileSync } = require('node:fs');
    const results = plain.map(f => JSON.parse(readFileSync(f, 'utf8')));
    console.log(JSON.stringify({ ...merge(results), setAside: setAside(results) }, null, 2));
  } else {
    const [scenario, seed] = (plain[0] || 'twin-valleys:4').split(':');
    const extra = value('with', '').split('&').filter(Boolean);
    const result = census(scenario, Number(seed), { until: Number(value('until', 1200)), extra });
    if (args.includes('--json')) console.log(JSON.stringify(result));
    else {
      const { main, best, possible } = result.geometry;
      const [first, onward, direct] = best.legs;
      console.log(
        'Shortest three walks for a comparison before ' +
          main +
          ': ' +
          best.from +
          ' to ' +
          best.stop +
          ' ' +
          first +
          ' m, on to ' +
          main +
          ' ' +
          onward +
          ' m, straight ' +
          direct +
          ' m. ' +
          (possible ? possible + ' ways fit' : 'None fits') +
          ' the ' +
          WALK_CEILING +
          ' m ceiling of a 30 s sighting.'
      );
      for (const side of SIDES) {
        const s = result.sides[side];
        console.log(
          [
            '== ' + side + ' · ' + scenario + ' ' + seed + ' · ' + result.time + ' s',
            s.log.attempts +
              ' attempts (' +
              s.superseded +
              ' superseded at once), ' +
              s.log.candidates +
              ' stops proposed, ' +
              s.log.legal +
              ' legal, ' +
              s.log.onlyWalks +
              ' lacking only the walks, ' +
              s.log.eligible +
              ' eligible' +
              (s.log.estimates
                ? ', ' +
                  s.log.estimates.compared +
                  ' on estimated marches (none: ' +
                  words(s.log.estimates.reasons) +
                  '; ' +
                  words(s.log.estimates.stopReasons) +
                  ')'
                : ''),
            'stopped at: ' + words(s.log.stops),
            'stops lacked: ' + words(s.log.rowBlockers),
            'missing: ' + words(s.log.missing),
            'seconds: ' + words(s.seconds),
            'crossings: ' + JSON.stringify(s.crossings),
            'outcomes: ' + JSON.stringify(s.outcomes) + ' · not sampled: ' + words(s.episodes.skipped)
          ].join('\n')
        );
        if (s.log.closest) console.log('closest:\n' + explain(s.log.closest.audit));
        if (args.includes('--trace')) console.log(s.log.traces.map(explain).join('\n'));
      }
    }
  }
}
