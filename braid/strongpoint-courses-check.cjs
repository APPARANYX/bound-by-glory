'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const world = require('./world.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort'.split(
    ' '
  );
const options = {
  scenario: 'strongpoint',
  seed: 4,
  squads: 5,
  enemySquads: 5,
  respawn: true,
  armor: 0,
  trucks: 0,
  duration: 40,
  dt: 0.1,
  ...Object.fromEntries(stack.map(name => [name, true])),
  strongpointEvidence: true
};
const enabled = { ...options, strongpointCourses: true };
const linksOn = { ...enabled, strongpointLinks: true };
const comparisonOn = { ...linksOn, strongpointComparison: true };
const shelterOn = { ...comparisonOn, strongpointShelter: true };
const fs = require('node:fs');
const vm = require('node:vm');
// Test the production closure without exporting private decision methods.
const land = require('./tactics/force/terrain-ledger.js');
const ctx = {
  BraidTacticsCore: require('./tactics/core/tactics.js'),
  BraidTerrainLedger: land,
  BraidTacticsSoldier: {},
  BraidTacticsSquad: {},
  BraidTacticsPost: {}
};
const expose = (name, token, extra) =>
  vm.runInNewContext(fs.readFileSync(require.resolve(name), 'utf8').replace(token, extra + token), ctx);
expose('./tactics/force/tactics.js', 'table: force,', 'commitPlan,defendedCourses,');
expose('./tactics.js', 'ROLE: Core.ROLE,', 'forceView,');
const F = ctx.BraidTacticsForce;
for (const missing of [...stack, 'strongpointEvidence', 'strongpointCourses', 'intention']) {
  assert.equal(
    world.createBattle({ ...linksOn, [missing]: false }).rt.flags.strongpointLinks,
    undefined,
    missing
  );
  assert.equal(
    world.createBattle({ ...enabled, [missing]: false }).rt.flags.strongpointCourses,
    undefined,
    missing
  );
}
assert.equal(
  world.createBattle({ ...enabled, strongpointCourses: 'false' }).rt.flags.strongpointCourses,
  undefined
);
assert.equal(
  world.createBattle({ ...linksOn, strongpointLinks: 'false' }).rt.flags.strongpointLinks,
  undefined
);
for (const missing of [
  ...stack,
  'intention',
  'strongpointEvidence',
  'strongpointCourses',
  'strongpointLinks'
]) {
  assert.equal(
    world.createBattle({ ...comparisonOn, [missing]: false }).rt.flags.strongpointComparison,
    undefined,
    missing
  );
}
assert.equal(
  world.createBattle({ ...comparisonOn, strongpointComparison: 'true' }).rt.flags.strongpointComparison,
  undefined
);
assert.equal(world.createBattle(comparisonOn).rt.flags.strongpointComparison, true);
for (const missing of [
  ...stack,
  'intention',
  'strongpointEvidence',
  'strongpointCourses',
  'strongpointLinks',
  'strongpointComparison'
]) {
  assert.equal(
    world.createBattle({ ...shelterOn, [missing]: false }).rt.flags.strongpointShelter,
    undefined,
    missing
  );
}
assert.equal(
  world.createBattle({ ...shelterOn, strongpointShelter: 'true' }).rt.flags.strongpointShelter,
  undefined
);
const control = process.env.BRAID_CONTROL
  ? require(path.resolve(process.env.BRAID_CONTROL, 'world.js'))
  : world;
function compare(b, c, linksOnly = false, compareRoutes = false) {
  assert.deepEqual(b.rt.orders, c.rt.orders);
  assert.deepEqual(b.rt.traces, c.rt.traces);
  assert.deepEqual(b.rt.mailHeap.a, c.rt.mailHeap.a);
  assert.deepEqual(b.summary(), c.summary());
  assert.deepEqual(b.metrics(), c.metrics());
  for (const side of ['us', 'ge']) {
    const id = side + '-hq';
    const br = b.tactics.brief(b.rt, b.rt.idOf(id)),
      prior = c.tactics.brief(c.rt, c.rt.idOf(id));
    if (b.rt.flags.strongpointShelter) {
      const copy = structuredClone(br);
      for (const site of copy.strongpoints.sites) delete site.point;
      for (const row of copy.courseChoice?.defended?.observations ?? []) {
        delete row.links.costs;
        delete row.links.shelter;
      }
      assert.deepEqual(copy, structuredClone(prior));
    } else if (
      b.rt.flags.strongpointCourses &&
      br.courseChoice &&
      (linksOnly || compareRoutes || !c.rt.flags.strongpointCourses)
    ) {
      const copy = structuredClone(br);
      if (compareRoutes) {
        for (const row of copy.courseChoice.defended?.observations ?? []) delete row.links.comparison;
      } else if (linksOnly) {
        for (const row of copy.courseChoice.defended?.observations ?? []) delete row.links;
      } else delete copy.courseChoice.defended;
      assert.deepEqual(copy, structuredClone(prior));
    } else assert.deepEqual(br, prior);
  }
}
const baseline = control.createBattle(options);
const off = world.createBattle({ ...options, strongpointCourses: false });
const omit = world.createBattle(options);
const on = world.createBattle(enabled);
const reviewed = process.env.BRAID_G5B_CONTROL
  ? require(path.resolve(process.env.BRAID_G5B_CONTROL, 'world.js')).createBattle(enabled)
  : on;
const links = world.createBattle(linksOn);
const linksOff = world.createBattle({ ...linksOn, strongpointLinks: false });
const priorLinks = process.env.BRAID_G5C_CONTROL
  ? require(path.resolve(process.env.BRAID_G5C_CONTROL, 'world.js')).createBattle(linksOn)
  : links;
const measured = world.createBattle(comparisonOn);
const disabled = world.createBattle({ ...comparisonOn, strongpointComparison: false });
const priorD = process.env.BRAID_G5D_CONTROL
  ? require(path.resolve(process.env.BRAID_G5D_CONTROL, 'world.js')).createBattle(comparisonOn)
  : measured;
const costOn = { ...shelterOn, strongpointCosts: true };
const sheltered = world.createBattle(costOn);
const priorE = (
  process.env.BRAID_G5E_CONTROL ? require(path.resolve(process.env.BRAID_G5E_CONTROL, 'world.js')) : world
).createBattle(shelterOn);
assert.equal(sheltered.rt.flags.strongpointCosts, true);
assert.equal(priorE.rt.flags.strongpointCosts, undefined);
for (const change of [
  { strongpointCosts: false },
  { strongpointCosts: 'true' },
  { strongpointShelter: false }
])
  assert.equal(world.createBattle({ ...costOn, ...change }).rt.flags.strongpointCosts, undefined);
const shelterOff = world.createBattle({ ...comparisonOn, strongpointShelter: false });
assert.equal(sheltered.rt.flags.strongpointShelter, true);
assert.equal(shelterOff.rt.flags.strongpointShelter, undefined);
assert.equal(measured.rt.flags.strongpointShelter, undefined);
const battles = new Set([
  priorE,
  sheltered,
  shelterOff,
  priorD,
  baseline,
  off,
  omit,
  on,
  reviewed,
  links,
  linksOff,
  priorLinks,
  measured,
  disabled
]);
const h = on.rt.idOf('us-hq');
// Run the worker serializer and Lab receiver in separate contexts, including
// their delta handling. Compare to the enabled battle on the same tick.
const worker = vm.createContext({
  BraidWorld: { createBattle: () => sheltered },
  importScripts() {},
  postMessage() {}
});
worker.self = worker;
vm.runInContext(fs.readFileSync(require.resolve('./sim-worker.js'), 'utf8'), worker);
worker.onmessage({ data: { cmd: 'init', opts: costOn } });
const lab = fs.readFileSync(require.resolve('./lab.js'), 'utf8');
function cut(a, b) {
  const start = lab.indexOf(a),
    end = lab.indexOf(b, start);
  assert.ok(start >= 0 && end > start);
  return lab.slice(start, end);
}
const page = vm.createContext({});
vm.runInContext(
  cut('function briefOf(', 'function renderBrief(') +
    cut('function setArr(', "// The worker's battle A, this"),
  page
);
const mirror = world.createBattle(costOn);
for (let step = 1; step <= 400; step++) {
  for (const b of battles) {
    b.step();
    // Staged arrival only. Sight, relay, radio delivery and commitment run normally.
    if (step === 160) b.reinforce.sides[0].due = 17;
  }
  page.simApply(mirror, structuredClone(worker.snapshot()));
  if (step % 10 === 0) {
    for (const id of [h, on.rt.idOf('ge-hq')]) {
      const shown = structuredClone(page.briefOf(mirror, id)),
        actual = structuredClone(sheltered.tactics.brief(sheltered.rt, id));
      shown.t = actual.t = 0;
      assert.deepEqual(shown, actual);
    }
    for (const b of [off, omit, on]) compare(b, baseline);
    compare(links, reviewed, true);
    compare(linksOff, reviewed, true);
    compare(on, reviewed, true);
    compare(measured, priorLinks, false, true);
    assert.deepEqual(sheltered.rt.orders, priorE.rt.orders);
    assert.deepEqual(sheltered.rt.mailHeap.a, priorE.rt.mailHeap.a);
    assert.deepEqual(sheltered.summary(), priorE.summary());
    for (const id of [h, on.rt.idOf('ge-hq')]) {
      const current = structuredClone(sheltered.tactics.brief(sheltered.rt, id));
      for (const row of current.courseChoice?.defended?.observations ?? []) delete row.links.costs;
      assert.deepEqual(current, structuredClone(priorE.tactics.brief(priorE.rt, id)));
    }
    for (const b of [links, disabled]) {
      for (const id of [h, on.rt.idOf('ge-hq')])
        assert.deepEqual(b.tactics.brief(b.rt, id), priorLinks.tactics.brief(priorLinks.rt, id));
      compare(b, priorLinks, false, true);
    }
    for (const b of [sheltered, shelterOff, measured]) compare(b, priorD);
    if (step === 160) {
      const site = sheltered.tactics.brief(sheltered.rt, h).strongpoints.sites[0];
      assert.equal(site.site, 4);
      assert.equal(site.observedAt, 10.7);
      assert.equal(sheltered.rt.workAt(site.point.x, site.point.z).site, site.site);
      const original = sheltered.rt.reports[h][site.source].works.find(w => w.site === site.site);
      assert.deepEqual(site.point, original.point);
      assert.notEqual(site.point, original.point);
      console.log('Delivered site', site.site, 'at', site.receivedAt, 'sighted', site.observedAt, site.point);
    }
    if (step === 200) {
      const terminal = sheltered.rt.plans[h].courseChoice.defended.observations.find(
        r => r.plan === 'direct'
      );
      assert.deepEqual(terminal.links.costs, { result: 'unknown', reason: 'terminal objective' });
      assert.deepEqual(terminal.links.shelter, { result: 'unknown', reason: 'terminal objective' });
      const decision = measured.rt.plans[h].courseChoice.defended.observations.find(r => r.plan === 'direct');
      assert.equal(decision.links.comparison.reason, 'terminal objective');
      const observed = links.rt.plans[h].courseChoice.defended.observations.find(r => r.plan === 'direct');
      assert.equal(observed.links.assessedAt, links.rt.plans[h].committedAt);
      assert.deepEqual(observed.links.withoutDefendedStop, []);
      assert.ok(observed.links.plans.length > 0);
      const p = on.rt.plans[h],
        record = p.courseChoice.defended;
      assert.match(p.why, /reinforced/);
      const report = record.observations.find(r => r.plan === 'direct');
      assert.equal(report.comparison, 'terminal objective');
      assert.equal(report.axis, 'B');
      assert.equal(report.sites[0].site, 4);
      assert.equal(report.sites[0].age, p.committedAt - 10.7);
      assert.ok(report.sites[0].age <= 15);
      assert.ok(!on.rt.plans[on.rt.idOf('ge-hq')].courseChoice.defended);
      console.log(
        'Staged reinforcement, genuine decision at',
        p.committedAt,
        'with sight age',
        report.sites[0].age
      );
    }
  }
}
for (const b of new Set([
  sheltered,
  shelterOff,
  priorD,
  on,
  reviewed,
  links,
  linksOff,
  priorLinks,
  measured,
  disabled
])) {
  b.rt.reset(4);
  b.tactics.prepare(b.rt);
  for (const id of [h, b.rt.idOf('ge-hq')]) {
    const after = b.tactics.brief(b.rt, id);
    assert.ok(!after.courseChoice?.defended);
    assert.deepEqual(after.strongpoints.sites, []);
  }
}
for (const b of [on, links, linksOff]) compare(b, reviewed, true);
for (const b of [measured, disabled, links]) compare(b, priorLinks, false, true);
for (const b of [sheltered, shelterOff, measured]) compare(b, priorD);
console.log('40 s parity on both HQs, orders, pending mail, traces, metrics and outcome');
// Feed G3 controlled crossings and use its real scope, conflict and source checks.
const now = 40,
  side = 'us',
  movers = ['us-s0', 'us-s1'],
  origin = 'C';
const issued = [{ id: origin, x: 3, z: 3, radius: 4 }];
const inbox = Object.fromEntries(movers.map(m => [m, { t: 39, src: 38, transit: 0, x: 3, z: 3 }]));
function trip(axis, travelSeconds, exposedSeconds) {
  return {
    side,
    axis,
    approach: origin,
    direction: 'inbound',
    mobility: 'foot',
    source: movers[0],
    observation: axis + '-walk',
    observedAt: 36,
    receivedAt: 39,
    kind: 'traversed',
    complete: true,
    cover: 'partial',
    travelSeconds,
    exposedSeconds,
    reference: { x: 25, z: 33, observedAt: 18 }
  };
}
function comparison(change = () => {}, recordLinks = false, measure = false) {
  const reports = [trip('A', 15, 8), trip('B', 12, 4)];
  if (recordLinks) reports.push({ ...trip('B', 10, 2), approach: 'A', observation: 'A-B-walk' });
  const old = { reserve: 3, sent: { 1: 'A' } };
  const rt = {
    t: now,
    flags: measure ? comparisonOn : recordLinks ? linksOn : enabled,
    ext: ['us-hq', ...movers, 'us-s2'],
    i: { side: [0] },
    children: [[1, 2, 3]],
    reports: [
      {
        'us-s0': {
          src: 37,
          t: 39,
          order: 'A',
          assignedAt: 1,
          works: [{ source: 'us-s0', site: 1, axis: 'A', assignedAt: 1, observedAt: 25 }]
        }
      }
    ],
    objectives: new Map(),
    objBelief: []
  };
  const scored = [
    { id: 'A-first', steps: ['A', 'B'], raw: 1 },
    { id: 'direct', steps: ['B'], raw: 1 }
  ];
  const candidates = scored.map(e => ({
    plan: e.id,
    axis: e.steps[0],
    legal: true,
    course: 'shift',
    members: [...movers],
    power: { share: 0.7 },
    veto: null
  }));
  const course = { candidates };
  change({ rt, old, reports, scored, via: candidates[0], direct: candidates[1] });
  for (const row of candidates)
    row.passage = land.shift(
      enabled,
      rt.t,
      side,
      row.axis,
      issued,
      rt.flags.strongpointCosts ? rt.reports[0] : inbox,
      reports,
      movers
    );
  const before = JSON.stringify(candidates);
  if (recordLinks)
    rt.reports.objectiveLink = (from, to) => land.objectiveLink(enabled, rt.t, side, from, to, reports);
  if (measure) rt.reports.legReference = leg => land.legReference(comparisonOn, rt.t, side, leg, reports);
  assert.equal(F.defendedCourses(rt, 0, old, scored, course, [], ['C']), false);
  assert.equal(JSON.stringify(candidates), before);
  const observation = course.defended?.observations[0];
  return recordLinks ? observation?.links : observation?.comparison;
}
assert.equal(comparison(), 'direct less exposed and no slower than first leg');
assert.equal(
  comparison(({ scored }) => (scored[1].steps = ['C'])),
  'no direct plan'
);
assert.equal(
  comparison(({ direct }) => (direct.legal = false)),
  'prior veto'
);
assert.equal(
  comparison(({ via }) => (via.legal = false)),
  'prior veto'
);
assert.equal(
  comparison(({ scored }) => (scored[1].raw = 0)),
  'below consolidation margin'
);
assert.equal(
  comparison(({ old }) => (old.reserve = 2)),
  'unproven concentration or reserve'
);
assert.equal(
  comparison(({ via }) => (via.power.share = 0.59)),
  'unproven concentration or reserve'
);
assert.equal(
  comparison(({ direct }) => direct.members.pop()),
  'different movers'
);
assert.equal(
  comparison(({ reports }) => reports[1].reference.x++),
  'different origin or reference'
);
assert.equal(
  comparison(({ reports }) => (reports[1].exposedSeconds = 8)),
  'no advantage proven'
);
assert.equal(
  comparison(({ reports }) => (reports[1].travelSeconds = 16)),
  'no advantage proven'
);
for (const change of [
  { side: 'ge' },
  { kind: 'blocked' },
  { receivedAt: 41 },
  { approach: 'other' },
  { mobility: 'truck' },
  { complete: false },
  { reference: null }
]) {
  assert.equal(
    comparison(({ reports }) => Object.assign(reports[1], change)),
    'unknown passage'
  );
}
assert.equal(
  comparison(({ rt }) => (rt.reports[0]['us-s0'].works[0].observedAt = 24.999)),
  undefined
);
assert.equal(
  comparison(({ old }) => (old.sent[1] = 'B')),
  undefined
);
// The reported graph preserves a complete route only where every leg exists.
const linkCase = change => structuredClone(comparison(change, true));
const graph = linkCase();
assert.equal(graph.assessedAt, now);
assert.deepEqual(graph.withDefendedStopAvailable, ['A-first', 'direct']);
assert.deepEqual(graph.withoutDefendedStop, ['direct']);
assert.deepEqual(
  graph.plans[0].legs.map(leg => [
    leg.from,
    leg.to,
    leg.reportedSeconds,
    leg.exposedSeconds,
    leg.crossing.observation
  ]),
  [
    ['C', 'A', 15, 8, 'A-walk'],
    ['A', 'B', 10, 2, 'A-B-walk']
  ]
);
for (const bad of [
  { side: 'ge' },
  { kind: 'traversed', complete: false },
  { direction: 'outbound' },
  { approach: 'B', axis: 'A' },
  { receivedAt: 41 },
  { observedAt: 9 },
  { kind: 'blocked' },
  { mobility: 'truck' }
]) {
  const result = linkCase(({ reports }) => Object.assign(reports[2], bad));
  assert.deepEqual(result.withDefendedStopAvailable, ['direct']);
  assert.equal(result.plans[0].legs[1].access, bad.kind === 'blocked' ? 'blocked' : 'unknown');
}
const contradiction = linkCase(({ reports }) => reports.push({ ...reports[2], exposedSeconds: 3 }));
assert.equal(contradiction.plans[0].legs[1].reason, 'contradiction');
assert.deepEqual(contradiction.withDefendedStopAvailable, ['direct']);
const closed = linkCase(({ reports }) =>
  reports.push({
    ...reports[1],
    kind: 'blocked',
    observation: 'latest-closure',
    observedAt: 39
  })
);
assert.deepEqual(closed.withDefendedStopAvailable, ['A-first']);
assert.deepEqual(closed.withoutDefendedStop, []);
assert.deepEqual(linkCase(({ direct }) => direct.members.pop()).withoutDefendedStop, []);
const vetoed = linkCase(({ direct }) => Object.assign(direct, { legal: false, veto: 'stopped' }));
assert.deepEqual(vetoed.withoutDefendedStop, []);
assert.equal(vetoed.plans[1].veto, 'stopped');
assert.deepEqual(linkCase(({ old }) => (old.reserve = 2)).withDefendedStopAvailable, []);
assert.equal(
  linkCase(({ old }) => (old.sent[1] = 'B')),
  undefined
);
console.log(
  'Reported objective links passed direction, closure, contradiction, expiry and prior-veto checks'
);
console.log('Same effect, eligibility, delivery, expiry, reserve, route and exposure controls passed');
// A historical second leg can change the comparison even though the direct
// alternative is slower than the first leg. Never infer a loss estimate.
const routeCase = change =>
  structuredClone(
    comparison(
      ({ reports, ...rest }) => {
        reports[1].travelSeconds = 16;
        reports[2].source = movers[1];
        change?.({ reports, ...rest });
      },
      true,
      true
    ).comparison
  );
const complete = routeCase();
assert.equal(complete.via.travelSeconds, 25);
assert.equal(complete.via.exposedSeconds, 10);
assert.deepEqual(
  complete.via.legs.map(l => [l.crossing.observation, l.reference.observedAt]),
  [
    ['A-walk', 18],
    ['A-B-walk', 18]
  ]
);
const shortcut = complete.alternatives[0];
assert.equal(shortcut.plan, 'direct');
assert.equal(shortcut.travelSeconds, 16);
assert.equal(shortcut.exposedSeconds, 4);
assert.equal(shortcut.lessExposedAndNoSlower, true);
const fractionalTie = routeCase(({ reports }) => {
  reports[0].exposedSeconds = 0.1;
  reports[2].exposedSeconds = 0.2;
  reports[1].exposedSeconds = 0.3;
});
assert.equal(fractionalTie.via.exposedSeconds, 0.3);
assert.equal(fractionalTie.alternatives[0].lessExposedAndNoSlower, false);
assert.deepEqual(
  routeCase(({ reports }) => reports.reverse()),
  complete
);
assert.deepEqual(
  routeCase(({ reports }) => reports.push({ ...reports[0], axis: 'B', receivedAt: 41 })),
  complete
);
for (const [travelSeconds, exposedSeconds, expected] of [
  [25, 10, false],
  [25, 9, true],
  [12, 11, false],
  [26, 4, false]
]) {
  const result = routeCase(({ reports }) =>
    Object.assign(reports[1], { travelSeconds, exposedSeconds, reference: { x: 25, z: 33, observedAt: 10 } })
  );
  assert.equal(result.alternatives[0].lessExposedAndNoSlower, expected);
}
assert.equal(routeCase(({ reports }) => reports[2].reference.z++).reason, 'incomparable defended route');
assert.equal(
  routeCase(({ reports }) => reports[1].reference.x++).alternatives[0].reason,
  'different origin or reference'
);
for (const patch of [
  { kind: 'blocked' },
  { complete: false },
  { receivedAt: 41 },
  { reference: { x: 25, z: 33, observedAt: 9 } }
]) {
  assert.equal(
    routeCase(({ reports }) => Object.assign(reports[2], patch)).reason,
    'unsupported defended route'
  );
}
assert.equal(routeCase(({ via }) => (via.legal = false)).reason, 'unsupported defended route');
assert.equal(routeCase(({ old }) => (old.reserve = 2)).reason, 'unsupported defended route');
assert.equal(routeCase(({ direct }) => (direct.legal = false)).reason, 'no supported alternative');
// A tied trip may witness duration without measuring exposure. Never attach the
// other observer's point to that source, even when the two durations agree.
const mixedSource = routeCase(({ reports }) =>
  reports.push({ ...reports[2], source: 'other', observation: 'early', receivedAt: 37, reference: null })
);
assert.equal(mixedSource.reason, 'incomparable defended route');
assert.equal(
  routeCase(({ reports }) =>
    Object.assign(reports[2], { source: reports[0].source, observation: reports[0].observation })
  ).reason,
  'incomparable defended route'
);
console.log('Full route, tradeoff, witness, reference and veto checks passed');
// A G5d advantage is independent of G5e historical shelter. Use real G3
// accounting, with a fresh delivered sight at the inclusive 15 s boundary.
function shelterCase(change) {
  return structuredClone(
    comparison(
      input => {
        const { rt, reports } = input;
        rt.flags = shelterOn;
        const receipt = rt.reports[0][movers[0]];
        const sight = receipt.works[0];
        Object.assign(sight, {
          point: { x: 25, z: 33 },
          sentAt: 30,
          heardAt: 32,
          reportedAt: 37,
          receivedAt: 39
        });
        for (const r of reports) {
          r.travelSeconds = 5;
          r.exposedSeconds = 1;
          r.reference.observedAt = 27;
        }
        reports[2].source = movers[1];
        Object.assign(reports[1], { cover: 'continuous', exposedSeconds: 0 });
        change?.({ ...input, sight, receipt, tripReport: reports[1] });
      },
      true,
      true
    )
  );
}
const finding = change => {
  const assessment = shelterCase(change)?.shelter;
  return assessment?.alternatives?.[0] ?? assessment;
};
const shelteredRoute = shelterCase();
function costs(change = () => {}) {
  return shelterCase(({ rt, reports, sight, receipt }) => {
    // Move the whole fixture to one decision at 80s, including every crossing,
    // squad fix and delivered sight. Exercise the real final plan assessment.
    rt.t = 80;
    rt.flags = costOn;
    rt.ledgers = [{ sq: {} }];
    for (const r of reports) {
      r.observedAt += 40;
      r.receivedAt += 40;
      r.reference.observedAt += 40;
    }
    Object.assign(sight, {
      assignedAt: 20,
      observedAt: 65,
      sentAt: 70,
      heardAt: 72,
      reportedAt: 78,
      receivedAt: 79
    });
    for (const key of movers) {
      rt.reports[0][key] = {
        ...inbox[key],
        order: 'A',
        assignedAt: 20,
        src: 78,
        t: 79,
        posture: 'assault',
        ...(key === movers[0] ? { works: receipt.works } : {})
      };
      rt.ledgers[0].sq[key] = [23, 34, 45, 56, 67, 78].map((t, i) => ({
        t,
        men: i < 4 ? 8 : 7,
        countReported: true,
        epoch: 20,
        obj: 'A'
      }));
    }
    change(rt, rt.ledgers[0].sq[movers[0]]);
  }).costs;
}
const historical = costs();
assert.equal(historical.result, 'observed only');
assert.deepEqual(
  historical.measurements.map(m => m.reportedDecrease),
  [1, 1]
);
assert.deepEqual(historical.sighting, {
  source: movers[0],
  site: 1,
  age: 15,
  defenderCount: null,
  clearance: null
});
assert.equal(historical.expectedLosses, null);
assert.equal(historical.alternatives[0].historicalSight, 'shelter reported');
assert.equal(historical.alternatives[0].expectedLosses, null);
for (const change of [
  rt => delete rt.ledgers,
  rt => (rt.reports[0][movers[0]].transit = 1),
  rt => (rt.ledgers[0].stepped = { A: 40 }),
  (rt, a) => a.splice(1, 1),
  (rt, a) => (a[1].men = 9),
  (rt, a) => (a[0].obj = 'B'),
  (rt, a) => (a[0].epoch = 3),
  (rt, a) => (a[3].men = NaN),
  (rt, a) => (a[3].countReported = false),
  (rt, a) => a.pop()
])
  assert.equal(costs(change).result, 'unknown');
console.log('G5f historical costs, independent clocks, missing reports and refusal to forecast passed.');
assert.equal(shelteredRoute.shelter.site, 1);
assert.equal(shelteredRoute.shelter.source, movers[0]);
assert.equal(shelteredRoute.shelter.observedAt, 25);
assert.deepEqual(shelteredRoute.shelter.point, { x: 25, z: 33 });
assert.deepEqual(finding(), { plan: 'direct', result: 'shelter reported' });
assert.equal(finding(({ reports }) => reports.reverse()).result, 'shelter reported');
assert.equal(finding(({ sight }) => (sight.observedAt = 27)).result, 'shelter reported');
for (const exposure of [1, 0.0000001]) {
  const test = shelterCase(({ tripReport }) =>
    Object.assign(tripReport, { cover: 'partial', exposedSeconds: exposure })
  );
  assert.equal(test.comparison.alternatives[0].lessExposedAndNoSlower, true);
  assert.equal(test.shelter.alternatives[0].result, 'exposure reported');
  assert.equal(test.shelter.alternatives[0].crossing.observation, 'B-walk');
}
assert.equal(
  finding(({ sight }) => (sight.observedAt = 24.99)),
  undefined
);
for (const change of [
  ({ sight }) => delete sight.point,
  ({ sight }) => sight.point.x++,
  ({ sight }) => (sight.observedAt = 27.1),
  ({ sight }) => (sight.observedAt = 41),
  ({ sight }) => (sight.heardAt = 38),
  ({ sight }) => (sight.source = movers[1]),
  ({ sight }) => (sight.receivedAt = 40),
  ({ tripReport }) => (tripReport.reference.observedAt = 31.1),
  ({ tripReport }) => tripReport.reference.z++,
  ({ tripReport }) => (tripReport.kind = 'blocked'),
  ({ tripReport }) => (tripReport.side = 'ge'),
  ({ tripReport }) => (tripReport.cover = 'partial'),
  ({ tripReport }) => (tripReport.receivedAt = 41),
  ({ reports }) => reports.pop(),
  ({ old }) => (old.reserve = 1),
  ({ direct }) => (direct.legal = false),
  ({ via }) => (via.legal = false),
  ({ direct }) => direct.members.pop()
])
  assert.equal(finding(change).result, 'unknown', String(change));
// The brief collapses a site to one row. Another squad's point still matters.
for (const conflict of [{ site: 2 }, { point: { x: 25, z: 34 } }]) {
  const result = finding(({ rt, sight, receipt }) => {
    rt.reports[0][movers[1]] = { ...receipt, works: [{ ...sight, source: movers[1], ...conflict }] };
  });
  assert.equal(result.reason, 'multiple sites or points');
}
function twoLegs({ reports, scored, direct, tripReport }) {
  scored[1].steps = ['D', 'B'];
  direct.axis = tripReport.axis = 'D';
  reports.push({
    ...tripReport,
    axis: 'B',
    approach: 'D',
    observation: 'D-B-walk',
    observedAt: 39,
    travelSeconds: 3
  });
}
assert.equal(finding(twoLegs).result, 'shelter reported');
const second = finding(input => {
  twoLegs(input);
  Object.assign(input.reports[3], { cover: 'partial', exposedSeconds: 0.5 });
});
assert.equal(second.result, 'exposure reported');
assert.equal(second.crossing.observation, 'D-B-walk');
assert.equal(
  finding(input => {
    twoLegs(input);
    input.reports[3].reference = { x: 25, z: 33, observedAt: 24 };
  }).reason,
  'sight after reference'
);
assert.equal(
  finding(input => {
    twoLegs(input);
    input.reports.pop();
  }).result,
  'unknown'
);
console.log('Reported shelter, positive raw exposure, full alternatives, ambiguity and uncertainty passed');
// A real delivered sighting, then controlled plan states at the last G4 decision.
function override(active, retained, stopped = true, hidden = false) {
  const b = world.createBattle({ ...enabled, strongpointCourses: active });
  for (let i = 0; i < 160; i++) b.step();
  const rt = b.rt,
    hq = rt.idOf('us-hq'),
    p = rt.plans[hq];
  assert.equal(b.tactics.brief(rt, hq).strongpoints.sites.length, 1);
  if (hidden) {
    rt.f.x[rt.idOf('ge-s0-m0')] = 312;
    rt.objectives.get('B').owner = 'us';
  }
  if (stopped) p.wave = { axis: 'B', at: 11, step: 12, stopped: 15 };
  if (retained) {
    // A held main objective and a cheaper defence leave B as a kept minor step.
    rt.objectives.get('A').priority = 4;
    rt.objBelief[hq].A = { owner: 'us', t: 16 };
    rt.objBelief[hq].C = { owner: 'us', t: 16 };
    p.next = true;
  }
  const view = ctx.BraidTactics.forceView(rt, hq);
  const replacement = { steps: ['B'], members: [p.reserve], garrison: { [p.effort[0]]: 'A' } };
  const result = F.commitPlan(view, hq, 'controlled reconsideration', retained ? undefined : replacement);
  return {
    steps: Array.from(result.steps),
    selected: result.courseChoice.selected,
    veto: result.courseChoice.candidates.find(r => r.axis === 'B')?.veto,
    refused: Array.from(result.courseChoice.defended?.rejectedFollowOn || []),
    reserve: result.effort.includes(p.reserve),
    changedGarrison: result.garrison === replacement.garrison
  };
}
for (const retained of [false, true]) {
  const prev = override(false, retained),
    guarded = override(true, retained);

  assert.equal(prev.selected, 'next');
  if (!retained) assert.ok(prev.reserve && prev.changedGarrison);
  assert.equal(prev.veto, 'coordinated assault stopped');
  assert.equal(guarded.veto, prev.veto);
  assert.deepEqual(guarded.refused, ['B']);
  assert.notEqual(guarded.steps[0], 'B');
  assert.ok(!guarded.reserve && !guarded.changedGarrison);
  assert.deepEqual(guarded, override(true, retained, true, true));
}
const kept = override(true, false, false);
assert.equal(kept.steps[0], 'B');
assert.ok(!kept.reserve && !kept.changedGarrison);
console.log('Override regressions passed');
