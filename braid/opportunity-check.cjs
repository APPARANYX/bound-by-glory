'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { episode, outcomes, summarize, estimate } = require('./opportunity-outcomes.cjs');
const { createBattle } = require('./world.js');
const source = fs.readFileSync(require.resolve('./lab.js'), 'utf8');
const scenarios = vm.runInNewContext(source.match(/var SCENARIOS = [\s\S]*?\n  };/)[0] + '\nSCENARIOS');
function options(scenario, mode) {
  const keys = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs'];
  const flags = keys.map(k => 'strongpoint' + k + '=1');
  if (mode != null) flags.push('g5Opportunity=' + mode);
  const page = {
    location: { search: '?' + flags.join('&') },
    PLAYER_CONE: true,
    TRUE_FLIGHT: true,
    DOCTRINES: { balanced: { doctrine: null } },
    el: k => ({ value: k === 'doctrine' ? 'balanced' : k === 'scenario' ? scenario : '', checked: false }),
    scenario: () => scenarios[scenario],
    seed: () => 4,
    BraidWorld: { createBattle: m => ({ opts: m }) }
  };
  const fn = source.match(/function makeBattle\(which, comparing\)[\s\S]*?\n  }/)[0];
  return JSON.parse(JSON.stringify(vm.runInNewContext(fn + '\nmakeBattle("A").opts;', page)));
}
function observe() {
  const b = createBattle(options('twin-valleys', 1));
  const seen = new Set();
  const reasons = new Map();
  const episodes = [];
  let compared = 0, earlier = 0;
  const count = reason => reasons.set(reason, (reasons.get(reason) || 0) + 1);
  function read() {
    for (const side of ['us', 'ge']) {
      const hq = b.rt.idOf(side + '-hq');
      const current = b.rt.plans[hq];
      if (!current || seen.has(current)) continue;
      seen.add(current);
      const br = b.tactics.brief(b.rt, hq);
      const report = br.courseChoice?.opportunity;
      assert.ok(report);
      if (report.reason) count(report.reason);
      for (const r of report.rows) {
        if (r.reason) count(r.reason);
        else {
          compared++;
          if (r.sooner.length) earlier++;
        }
      }
      const e = episode(br);
      if (e) episodes.push(e);
    }
  }
  read();
  while (b.time < 360 && !b.ended) {
    b.step();
    read();
  }
  const rows = outcomes(episodes, b.stats.captures, b.time);
  console.log(JSON.stringify({
    scenario: 'twin-valleys',
    seed: 4,
    time: b.time,
    commitments: seen.size,
    compared,
    earlier,
    reasons: Object.fromEntries(reasons),
    captures: b.stats.captures,
    rows,
    groups: summarize(rows)
  }, null, 2));
}


// Check the actual observer without exposing an additional public decision path.
const land = require('./tactics/force/terrain-ledger.js');
const context = { BraidTacticsCore: require('./tactics/core/tactics.js') };
const forceSource = fs.readFileSync(require.resolve('./tactics/force/tactics.js'), 'utf8');
vm.runInNewContext(forceSource.replace('table: force,', 'opportunity, fundingWindow, table: force,'), context);
const { opportunity, fundingWindow } = context.BraidTacticsForce;
const account = {
  side: 'us', at: 40, next: 60, period: 20, perObjective: 2,
  points: 24, cap: 100, remaining: 600, prices: [{ price: 30, ready: 0 }]
};
function comparison(change = () => {}) {
  const flags = options('twin-valleys', 1);
  const members = ['us-s0', 'us-s1'];
  const fixes = Object.fromEntries(members.map(m => [m, { t: 39, src: 38, transit: 0, x: 3, z: 3 }]));
  const issued = [{ id: 'C', x: 3, z: 3, radius: 4 }];
  const trip = (approach, axis, travelSeconds) => ({
    side: 'us', axis, approach, direction: 'inbound', mobility: 'foot', source: members[0],
    observation: approach + axis, observedAt: 36, receivedAt: 39,
    kind: 'traversed', complete: true, cover: 'partial', travelSeconds,
    exposedSeconds: 3, reference: { x: 25, z: 33, observedAt: 10 }
  });
  const reports = [trip('C', 'A', 12), trip('C', 'B', 24), trip('A', 'B', 18)];
  const rt = {
    t: 40, flags, ext: ['us-hq', ...members, 'us-s2'], i: { side: [0] },
    objectives: new Map(['A', 'B', 'C', 'D'].map(id => [id, { id }])),
    objBelief: [{ C: { owner: 'us' }, D: { owner: 'us' } }],
    reports: {
      account: () => structuredClone(account),
      objectiveLink: (from, to) => land.objectiveLink(flags, 40, 'us', from, to, reports),
      legReference: leg => land.legReference(flags, 40, 'us', leg, reports)
    }
  };
  const scored = [
    { id: 'A-first', steps: ['A', 'B'], raw: 1 },
    { id: 'direct', steps: ['B'], raw: 1 }
  ];
  const candidates = scored.map(e => ({
    plan: e.id, axis: e.steps[0], legal: true, course: 'shift', members: [...members],
    power: { share: 0.7, power: 16 }, veto: null, opposition: e.id === 'direct' ? 2 : 0.5
  }));
  const old = { reserve: 3 };
  const course = { candidates };
  change({ rt, old, reports, course, scored, via: candidates[0], direct: candidates[1] });
  for (const r of candidates) r.passage = land.shift(flags, 40, 'us', r.axis, issued, fixes, reports, r.members);
  const before = JSON.stringify({ course, scored, reports });
  const result = opportunity(rt, 0, old, course, scored, 0.4);
  assert.equal(JSON.stringify({ course, scored, reports }), before);
  return structuredClone(result);
}
const good = comparison();
assert.deepEqual(good.rows[0].sooner, [{ price: 30, via: 20, direct: 40, hold: 40 }]);
assert.equal(good.rows[0].extraTravel, 6);
assert.equal(good.captureProbability, null);
assert.equal(good.retentionProbability, null);
for (const change of [
  ({ via }) => (via.legal = false),
  ({ via }) => (via.opposition = null),
  ({ via }) => (via.opposition = 2),
  ({ via }) => (via.power.share = 0.59),
  ({ via }) => via.members.pop(),
  ({ old }) => (old.reserve = 1),
  ({ reports }) => reports.pop(),
  ({ reports }) => (reports[1].observedAt = 4),
  ({ reports }) => (reports[2].kind = 'blocked'),
  ({ reports }) => (reports[1].reference.x = 36),
  ({ scored }) => (scored[0].raw = 0.41),
  ({ rt }) => (rt.objBelief[0].A = { owner: 'us' }),
  ({ rt }) => (rt.reports.account = () => ({ ...account, remaining: 38 })),
  ({ course }) => (course.defended = { observations: [{ plan: 'A-first', links: { comparison: {} } }] })
]) assert.ok(comparison(change).rows[0].reason);
assert.ok(comparison(({ direct }) => (direct.legal = false)).reason);
assert.ok(comparison(({ direct }) => (direct.opposition = null)).reason);
assert.ok(comparison(({ course }) => (course.defended = { rejectedFollowOn: ['B'] })).reason);
assert.equal(comparison(({ rt }) => (rt.reports.account = () => ({ ...account, side: 'ge' }))), null);
assert.equal(comparison(({ rt }) => (rt.reports.account = () => ({ ...account, at: 39 }))), null);
assert.deepEqual(comparison(({ rt }) => {
  rt.reports.account = () => ({ ...account, prices: [{ price: 30, ready: 90 }] });
}).rows[0].sooner, []);
assert.deepEqual(comparison(({ rt }) => {
  rt.reports.account = () => ({ ...account, points: 100 });
}).rows[0].sooner, []);
assert.equal(fundingWindow(account, 2, 15).first[0], 20);
assert.equal(fundingWindow(account, 2, 15.1).first[0], 40);
assert.equal(fundingWindow({ ...account, points: 99 }, 2, 12).balance, 100);
assert.equal(fundingWindow({ ...account, remaining: 19 }, 2, 12).first[0], null);
console.log('Conditional 30-point threshold at 20 vs 40 seconds. Vetoes, reports, cooldowns and caps passed.');

const e = { at: 1, side: 'us', axis: 'A', power: 16, opposition: 0.5 };
const take = { t: 50, id: 'A', owner: 'us' };
const lost = { t: 65, id: 'A', owner: 'ge' };
const labels = (events, end) => outcomes([e, { ...e, at: 10 }], events, end);
assert.equal(labels([take], 120).length, 1);
assert.equal(labels([take], 100)[0].retained, null);
assert.equal(labels([take], 110)[0].retained, true);
assert.equal(labels([take, lost, { ...take, t: 70 }], 150)[0].retained, false);
assert.equal(labels([], 120)[0].captured, null);
assert.equal(labels([], 121)[0].captured, false);
assert.equal(labels([{ ...take, t: 0 }], 125).length, 0);
const group = summarize([...labels([], 121), ...labels([take], 110), ...labels([], 80)])[0];
assert.equal(group.capture.fraction, 0.5);
assert.equal(group.capture.censored, 1);
assert.equal(group.retention.fraction, 1);
console.log('Capture, continuous hold, recapture, duplicate and truncated observation checks passed.');

const opts = options('twin-valleys', 1);
const observeOn = createBattle(opts);
const observeOff = createBattle(options('twin-valleys', 0));
const omitted = createBattle(options('twin-valleys'));
assert.equal(observeOn.rt.flags.g5Opportunity, true);
for (const b of [observeOff, omitted]) assert.equal(b.rt.flags.g5Opportunity, undefined);
for (const extra of [
  { g5Opportunity: '1' }, { supportPoints: false }, { strongpointCosts: false },
  { ownForceReports: false }, { airDemo: true }
]) assert.equal(createBattle({ ...opts, ...extra }).rt.flags.g5Opportunity, undefined);
const hq = observeOn.rt.idOf('us-hq');
assert.equal(observeOn.rt.adapter.opportunityAccount(observeOn.rt.idOf('us-s0')), null);
const accountCopy = observeOn.rt.adapter.opportunityAccount(hq);
accountCopy.points = -99;
accountCopy.prices[0].price = -99;
assert.equal(observeOn.rt.adapter.opportunityAccount(hq).points, 80);
assert.ok(observeOn.rt.adapter.opportunityAccount(hq).prices[0].price > 0);
function comparable(b) {
  const hqs = ['us-hq', 'ge-hq'].map(name => {
    const brief = structuredClone(b.tactics.brief(b.rt, b.rt.idOf(name)));
    const review = brief.courseChoice?.opportunity;
    if (b.rt.flags.g5Opportunity) {
      assert.ok(review);
      assert.equal(review.at, brief.committedAt);
      delete brief.courseChoice.opportunity;
    } else assert.equal(review, undefined);
    return brief;
  });
  return {
    hqs, orders: b.rt.orders, traces: b.rt.traces, pending: b.rt.mailHeap.a, accounts: b.stats.supportPoints,
    positions: b.bodyList().map(m => [m.id, m.alive, m.x, m.z, m.hp]),
    summary: b.summary(), metrics: b.metrics()
  };
}
const mode = process.argv.find(arg => arg.startsWith('--parity='));
const ticks = mode ? 3600 : 20;
const single = mode && { on: observeOn, off: observeOff, omit: omitted }[mode.slice(9)];
if (mode) assert.ok(single, 'Choose on, off or omit');
const hash = require('node:crypto').createHash('sha256');
for (let i = 0; i <= ticks; i++) {
  if (i) {
    if (single) single.step();
    else for (const b of [observeOn, observeOff, omitted]) b.step();
  }
  if (i % 100 === 0 || i === ticks) {
    if (single) hash.update(JSON.stringify(comparable(single))).update('\n');
    else {
      const baseline = comparable(omitted);
      assert.deepEqual(comparable(observeOn), baseline);
      assert.deepEqual(comparable(observeOff), baseline);
    }
  }
}
if (single) console.log('Interval digest', hash.digest('hex'));
observeOn.rt.reset(4);
observeOn.tactics.prepare(observeOn.rt);
const opening = observeOn.tactics.brief(observeOn.rt, hq).courseChoice.opportunity;
assert.equal(opening.points, 80);
assert.equal(opening.at, 0);
assert.deepEqual(opening.rows, []);
console.log(mode || 'On/off/omitted parity', ticks, 'ticks and fresh epoch passed.');

// Exercise the Lab's real formatter and both force tabs without running a browser.
const fields = {};
const ui = {
  el: id => (fields[id] ??= { classList: { toggle() {}, contains: () => true } }),
  row: () => ''
};
vm.runInNewContext(source.slice(source.indexOf('var briefSide ='), source.indexOf('function objectiveText(')), ui);
for (const side of [0, 1]) {
  ui.briefSide = side;
  ui.renderBrief(observeOn);
  assert.match(fields.brief.innerHTML, /Opportunity review/);
  ui.renderBrief(omitted);
  assert.doesNotMatch(fields.brief.innerHTML, /Opportunity review/);
}
const displayed = structuredClone(observeOn.tactics.brief(observeOn.rt, hq));
displayed.courseChoice.opportunity = good;
ui.briefSide = 0;
ui.renderBrief({ rt: observeOn.rt, __briefs: { [hq]: displayed } });
assert.match(fields.brief.innerHTML, /30 points at \+20s vs direct \+40s/);
console.log('Lab brief shows the controlled timing difference and hides the review when disabled.');

// Synthetic, independent batch IDs exercise the offline calculation only.
const target = { ...e, scenario: 'fixture', seed: 0 };
const batch = (seed, rows) => ({ scenario: 'fixture', seed, rows });
const history = [batch(1, labels([take], 150)), batch(2, labels([], 150))];
assert.equal(estimate(history, target, 2).capture.probability, 0.5);
assert.equal(estimate(history, target, 2).retentionGivenCapture.probability, null);
assert.equal(estimate(history, target, 3).capture.probability, null);
assert.equal(estimate(history, { ...target, opposition: 2 }, 2).capture.probability, null);
assert.equal(estimate([...history, batch(3, labels([], 60))], target, 2).capture.probability, null);
const extra = batch(4, labels([take, lost], 150));
assert.equal(estimate([...history, extra], target, 2).retentionGivenCapture.probability, 0.5);
assert.throws(() => estimate([...history, history[0]], target, 2), /overlapping/);
assert.throws(() => estimate(history, { ...target, seed: 1 }, 2), /overlapping/);
console.log('Separate-battle estimates, insufficient evidence and overlapping seed checks passed.');
if (process.argv.includes('--observe')) observe();
