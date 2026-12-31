'use strict';
// G5h: every review says why it compared nothing, from this HQ's own reports, and saying so changes nothing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const Tactics = require('./tactics.js');
const land = require('./tactics/force/terrain-ledger.js');
const { census, geometry, merge, setAside, explain, heldOut, options } = require('./opportunity-census.cjs');
const { episode, skipped } = require('./opportunity-outcomes.cjs');

// The controlled case of opportunity-check.cjs, with whole reports so that every condition can be read.
const context = { BraidTacticsCore: require('./tactics/core/tactics.js') };
const source = fs.readFileSync(require.resolve('./tactics/force/tactics.js'), 'utf8');
vm.runInNewContext(source.replace('table: force,', 'opportunity, opportunityAudit, table: force,'), context);
const F = context.BraidTacticsForce;
const members = ['us-s0', 'us-s1'];
const flags = options('twin-valleys', 4);
const account = {
  side: 'us',
  at: 40,
  next: 60,
  period: 20,
  perObjective: 2,
  points: 24,
  cap: 100,
  remaining: 600,
  prices: [{ price: 30, ready: 0 }]
};
function fixture(change = () => {}) {
  const contact = (x, z, conf) => ({ x, z, conf, observedAt: 38 });
  // The movers wait at C. One squad has eyes on A and another on B, each out of sight of the other two places.
  const inbox = {
    'us-s0': { t: 39, src: 38, transit: 0, x: 3, z: 3, contact: null },
    'us-s1': { t: 39, src: 38, transit: 0, x: 3, z: 3, contact: null },
    'us-s3': { t: 39, src: 38, transit: 0, x: 200, z: 3, contact: contact(200, 3, 0.5) },
    'us-s4': { t: 39, src: 38, transit: 0, x: 150, z: 240, contact: contact(150, 240, 0.9) }
  };
  const trip = (approach, axis, travelSeconds) => ({
    side: 'us',
    axis,
    approach,
    direction: 'inbound',
    mobility: 'foot',
    source: members[0],
    observation: approach + axis,
    observedAt: 36,
    receivedAt: 39,
    kind: 'traversed',
    complete: true,
    cover: 'partial',
    travelSeconds,
    exposedSeconds: 3,
    reference: { x: 25, z: 33, observedAt: 10 }
  });
  const reports = [trip('C', 'A', 12), trip('C', 'B', 24), trip('A', 'B', 18)];
  const places = [
    { id: 'A', x: 200, z: 3, r: 10, priority: 1 },
    { id: 'B', x: 150, z: 240, r: 10, priority: 2 },
    { id: 'C', x: 3, z: 3, r: 4, priority: 1 }
  ];
  const issued = places.map(o => ({ id: o.id, x: o.x, z: o.z, radius: o.r }));
  const ext = ['us-hq', 'us-s0', 'us-s1', 'us-s2', 'us-s3', 'us-s4'];
  const rt = {
    t: 40,
    epoch: 1,
    flags: { ...flags, evidenceAge: true },
    ext,
    i: { side: ext.map(() => 0), alive: ext.map(() => 1), parent: [-1, 0, 0, 0, 0, 0] },
    f: { x: [], z: [], safeX: [0], safeZ: [0] },
    children: [[1, 2, 3, 4, 5]],
    objectives: new Map(places.map(o => [o.id, o])),
    objBelief: [{ C: { owner: 'us' } }],
    reports: {
      0: inbox,
      account: () => structuredClone(account),
      objectiveLink: (from, to) => land.objectiveLink(flags, 40, 'us', from, to, reports),
      legReference: leg => land.legReference(flags, 40, 'us', leg, reports),
      shiftAccess: (axis, movers) => land.shift(flags, 40, 'us', axis, issued, inbox, reports, movers)
    }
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
    members: [...members],
    power: { share: 0.7, power: 16 },
    veto: null,
    opposition: e.id === 'direct' ? 0.9 : 0.5
  }));
  const old = { reserve: 3 };
  const course = { candidates, oppositionBefore: 1, selected: 'shift' };
  const at = { rt, old, inbox, reports, course, scored, via: candidates[0], direct: candidates[1] };
  change(at);
  for (const r of candidates)
    r.passage ??= land.shift(flags, 40, 'us', r.axis, issued, inbox, reports, r.members);
  const review = F.opportunity(rt, 0, at.old, course, scored, 0.4);
  const before = JSON.stringify([course, scored, reports, inbox, review]);
  const audit = F.opportunityAudit(rt, 0, at.old, course, 'fixture', false, review);
  assert.equal(JSON.stringify([course, scored, reports, inbox, review]), before, 'the audit writes nothing');
  return { audit: structuredClone(audit), review, rt };
}

const good = fixture().audit;
assert.equal(good.eligible, 1);
assert.deepEqual([good.blockers, good.direct.blockers, good.rows[0].blockers], [[], [], []]);
assert.equal(good.rows[0].reason, null);
assert.equal(good.rows[0].funding, 'assessed');
assert.equal(good.rows[0].evidence.sightAge, 2);
assert.deepEqual(good.rows[0].evidence.onward, {
  from: 'A',
  to: 'B',
  access: 'reported-passable',
  reason: null,
  seconds: 18,
  age: 4
});
assert.equal(good.objectives.find(o => o.id === 'C').role, 'held');

// One condition broken at a time: the row says which, and it is never eligible.
const cases = [
  ['no current sighting', ({ inbox, via }) => ((inbox['us-s3'].src = 5), (via.opposition = null))],
  [
    'opposition unknown',
    ({ inbox, via }) => ((inbox['us-s3'].contact.observedAt = 5), (via.opposition = null))
  ],
  [
    'mover report stale',
    ({ inbox, via }) => ((inbox['us-s0'].src = 20), (via.legal = false), (via.veto = 'x'))
  ],
  [
    'mover in contact',
    ({ inbox, via }) => (
      (inbox['us-s0'].contact = { x: 9, z: 9, conf: 1, observedAt: 38 }),
      (via.legal = false),
      (via.veto = 'x')
    )
  ],
  ['concentration unproven', ({ via }) => (via.power.share = 0.59)],
  ['reserve among movers', ({ old }) => (old.reserve = 1)],
  ['different movers', ({ via }) => via.members.pop()],
  ['not weaker than the main objective', ({ via }) => (via.opposition = 0.95)],
  [
    'not weaker than the current axis',
    ({ course, via }) => ((course.oppositionBefore = 0.4), (via.legal = false), (via.veto = 'x'))
  ],
  [
    'beyond reach',
    ({ rt, via }) => ((rt.objectives.get('A').x = 400), (via.legal = false), (via.veto = 'x'))
  ],
  ['other veto', ({ via }) => ((via.legal = false), (via.veto = 'A: still consolidating'))],
  ['first crossing unproven', ({ reports }) => (reports[0].observedAt = 4)],
  ['onward crossing unproven', ({ reports }) => reports.pop()]
];
for (const [name, change] of cases) {
  const { audit } = fixture(change);
  assert.equal(audit.eligible, 0, name);
  assert.ok(audit.rows[0].blockers.includes(name), name + ' in ' + audit.rows[0].blockers);
  assert.ok(audit.rows[0].reason, name);
}
// Missing evidence is told apart: never crossed, expired, shelter not measured, squads not at an issued place.
const first = change => fixture(change).audit.rows[0].evidence.first.reason;
assert.equal(
  first(({ reports }) => reports.shift()),
  'no-proof'
);
assert.equal(
  first(({ reports }) => (reports[0].observedAt = 4)),
  'expired'
);
assert.equal(
  first(({ reports }) => (reports[0].kind = 'blocked')),
  'closure'
);
assert.equal(
  first(({ reports }) => (reports[0].reference = null)),
  'exposure not measured'
);
assert.equal(
  first(({ inbox }) => (inbox['us-s0'].x = 40)),
  'no distinct origin'
);
// The sighting a walk is measured against comes before the departure and lasts 30 s. A walk of 31 s, with the freshest
// sighting and report there can be, has outlived it. One of 24 s has not (the controlled case).
const walked = seconds =>
  first(({ reports }) => {
    reports[0].travelSeconds = seconds;
    reports[0].observedAt = reports[0].receivedAt = 40;
    reports[0].reference.observedAt = 40 - seconds;
  });
assert.equal(walked(30), null);
assert.equal(walked(31), 'exposure not measured');
// A proof for more squads than would go is none for these. It is named, not mended.
const wide = fixture(({ via, rt }) => {
  rt.reports[0]['us-s4'].x = rt.reports[0]['us-s4'].z = 3;
  via.passage = rt.reports.shiftAccess('A', [...members, 'us-s4']);
}).audit;
assert.ok(wide.rows[0].blockers.includes('crossing read for other movers'));

// What stops the whole review.
const stops = [
  ['opening plan', at => (at.old = null)],
  ['account missing', ({ rt }) => (rt.reports.account = () => null)],
  ['direct proposal vetoed', ({ direct }) => ((direct.legal = false), (direct.veto = 'x'))],
  ['main opposition unknown', ({ direct }) => (direct.opposition = null)],
  ['main reported empty', ({ direct }) => (direct.opposition = 0)],
  ['follow-on veto', ({ course }) => (course.defended = { observations: [], rejectedFollowOn: ['B'] })],
  ['direct crossing unproven', ({ reports }) => reports.splice(1, 1)]
];
for (const [name, change] of stops) {
  const { audit } = fixture(change);
  assert.equal(audit.eligible, 0, name);
  assert.ok(audit.blockers.includes(name), name + ' in ' + audit.blockers);
  assert.ok(audit.reason || audit.rows.every(r => r.reason), name);
}
const held = fixture(({ rt, course, scored }) => {
  rt.objBelief[0].B = { owner: 'us' };
  course.candidates.pop();
  scored.pop();
}).audit;
assert.ok(held.blockers.includes('main objective held') && held.rows.length === 0);

// Counters add up, the traces are bounded and an eligible one is kept.
{
  const { rt } = fixture();
  const bad = fixture(({ reports }) => reports.pop()).audit;
  Tactics.noteOpportunity(rt, 0, good);
  for (let k = 0; k < 40; k++) Tactics.noteOpportunity(rt, 0, bad);
  const log = rt.opportunityLogs[0];
  assert.equal(log.attempts, 41);
  assert.equal(log.candidates, 41);
  assert.equal(log.eligible, 1);
  assert.equal(log.traces.length, 16);
  assert.equal(log.examples.length, 1);
  assert.equal(log.closest.short, 0);
  assert.equal(log.rowBlockers['onward crossing unproven'], 40);
  assert.deepEqual([log.onlyWalks, log.legal], [40, 41]);
  assert.equal(log.soleBlockers['onward crossing unproven'], 40);
  assert.equal(
    Object.values(log.reasons).reduce((a, n) => a + n, 0),
    40
  );
  rt.epoch++;
  Tactics.noteOpportunity(rt, 0, bad);
  assert.equal(rt.opportunityLogs[0].attempts, 1, 'a new battle starts a new record');
}
console.log('Each condition named on its own, one record per attempt, bounded traces: passed.');

// The switch: only above G5g, off when omitted.
const on = createBattle(options('twin-valleys', 4));
assert.equal(on.rt.flags.g5Diagnostics, true);
const plain = battleOptions({ scenario: 'twin-valleys', seed: 4, search: '?g5Diagnostics=1' });
assert.equal(plain.g5Diagnostics, undefined);
for (const extra of [
  { g5Diagnostics: '1' },
  { g5Diagnostics: false },
  { g5Opportunity: false },
  { supportPoints: false }
])
  assert.equal(createBattle({ ...options('twin-valleys', 4), ...extra }).rt.flags.g5Diagnostics, undefined);

// The same battle with the record on, off and omitted. The default general commits early here, on both sides.
const mode = process.argv.find(a => a.startsWith('--parity='))?.slice(9);
const small = { squads: 3, enemySquads: 3 };
const make = value => {
  const o = options(mode ? 'twin-valleys' : 'meeting', mode ? 4 : 132);
  if (value === undefined) delete o.g5Diagnostics;
  else o.g5Diagnostics = value;
  return createBattle(mode ? o : { ...o, ...small });
};
function state(b) {
  return JSON.stringify({
    hqs: ['us-hq', 'ge-hq'].map(name => {
      const { opportunityLog, ...brief } = b.tactics.brief(b.rt, b.rt.idOf(name));
      assert.equal(opportunityLog === undefined, !b.rt.flags.g5Diagnostics);
      return brief;
    }),
    orders: b.rt.orders,
    traces: b.rt.traces,
    pending: b.rt.mailHeap.a,
    accounts: b.stats.supportPoints,
    positions: b.bodyList().map(m => [m.id, m.alive, m.x, m.z, m.hp]),
    ledgers: b.rt.ledgers,
    summary: b.summary(),
    metrics: b.metrics()
  });
}
const parity = mode ? { on: true, off: false, omit: undefined } : null;
if (mode) {
  assert.ok(mode in parity, 'Choose on, off or omit');
  const b = make(parity[mode]);
  const hash = require('node:crypto').createHash('sha256');
  for (let i = 1; i <= 3600; i++) {
    b.step();
    if (i % 100 === 0) hash.update(state(b)).update('\n');
  }
  console.log('Interval digest', hash.digest('hex'), 'after', b.time, 's');
} else {
  const battles = [make(true), make(false), make(undefined)];
  for (let i = 1; i <= 900; i++) {
    for (const b of battles) b.step();
    // Asking for the evidence between decisions is a read as well.
    for (const side of ['us-hq', 'ge-hq'])
      Tactics.opportunityEvidence(battles[0].rt, battles[0].rt.idOf(side));
    if (i % 100) continue;
    const omitted = state(battles[2]);
    assert.equal(state(battles[0]), omitted);
    assert.equal(state(battles[1]), omitted);
  }
  assert.equal(battles[2].rt.opportunityLogs, undefined);
  for (const side of ['us-hq', 'ge-hq'])
    assert.ok(battles[0].rt.opportunityLogs[battles[0].rt.idOf(side)].attempts);
  battles[0].rt.reset(132);
  battles[0].tactics.prepare(battles[0].rt);
  assert.equal(
    battles[0].tactics.brief(battles[0].rt, battles[0].rt.idOf('us-hq')).opportunityLog.attempts,
    1
  );
  console.log('On, off and omitted: the same battle for 90 s, and a fresh record after a reset.');
}

// Nothing the HQ was not told: move every enemy, and the record of the same reports is the same.
{
  const b = createBattle({ ...options('meeting', 132), ...small });
  for (let i = 0; i < 400; i++) b.step();
  const hq = b.rt.idOf('us-hq');
  const before = JSON.stringify(Tactics.opportunityEvidence(b.rt, hq));
  for (const m of b.bodyList()) if (m.id.startsWith('ge')) (m.x += 30), (m.z -= 30), (m.hp = 1);
  for (let j = 0; j < b.rt.n; j++) if (b.rt.i.side[j] === 1) b.rt.f.x[j] += 30;
  for (const o of b.rt.objectives.values()) o.owner = 'ge';
  assert.equal(JSON.stringify(Tactics.opportunityEvidence(b.rt, hq)), before);
}
console.log('Hidden positions, strength and ownership do not reach the record.');

// So a map on which no three such walks fit can never give a comparison. Twin Valleys is one, a close village is not.
assert.equal(geometry(on).possible, 0);
assert.ok(geometry(on).best.longest > 200);
assert.ok(geometry(createBattle(options('urban-village', 132))).possible > 0);

// The offline census.
assert.ok(heldOut('meeting', 5) && !heldOut('meeting', 132));
assert.throws(() => options('meeting', 5), /held out/);
if (!mode) {
  const one = census('meeting', 132, { until: 60 });
  for (const side of ['us', 'ge']) {
    const s = one.sides[side];
    assert.equal(s.log.attempts, s.commitments + s.superseded);
    assert.equal(Object.values(s.log.reasons).reduce((a, n) => a + n, 0) + s.log.eligible, s.log.candidates);
    assert.equal(
      Object.values(s.seconds).reduce((a, n) => a + n, 0),
      61
    );
    assert.ok(explain(s.log.traces[0]).includes('Opening plan'));
  }
  const two = merge([one, one]);
  assert.equal(two.sides.us.attempts, 2 * one.sides.us.log.attempts);
  assert.equal(two.battles, 2);
  const battle = change => {
    const log = { traces: [fixture(change).audit] };
    return { sides: { us: { log }, ge: { log: { traces: [] } } } };
  };
  const noWalk = ({ reports }) => reports.pop();
  const engaged = at => {
    noWalk(at);
    at.inbox['us-s0'].contact = { x: 9, z: 9, conf: 1, observedAt: 38 };
    for (const row of [at.via, at.direct]) (row.legal = false), (row.veto = 'in contact');
  };
  const unseen = at => (noWalk(at), (at.inbox['us-s3'].src = 5), (at.via.opposition = null));
  const { stops, left } = setAside([battle(), battle(noWalk), battle(engaged), battle(unseen)]);
  assert.equal(stops, 4);
  assert.deepEqual(
    Object.values(left).map(l => [l.stops, l.battles]),
    [
      [1, 1],
      [2, 2],
      [2, 2]
    ],
    'an eligible stop needs nothing set aside, and an unseen one is never let through'
  );
}
// G5g's sample is what it was. Each commitment left out has a reason.
const brief = {
  side: 'us',
  plan: 'direct',
  focus: 'B',
  committedAt: 3,
  held: [],
  courseChoice: {
    at: 3,
    selected: 'stay',
    opportunity: {},
    candidates: [
      {
        plan: 'direct',
        axis: 'B',
        legal: true,
        members: ['a'],
        power: { power: 8, share: 0.6 },
        opposition: 0.5
      }
    ]
  }
};
assert.deepEqual(episode(brief), { side: 'us', axis: 'B', at: 3, power: 8, opposition: 0.5 });
for (const [change, why] of [
  [b => delete b.courseChoice.opportunity, 'no review'],
  [b => (b.committedAt = 4), 'review of an earlier commitment'],
  [b => (b.plan = 'hold'), 'no attack chosen'],
  [b => (b.courseChoice.candidates[0].legal = false), 'chosen course vetoed'],
  [b => (b.courseChoice.candidates[0].power.share = 0.59), 'concentration unproven'],
  [b => (b.courseChoice.candidates[0].opposition = null), 'opposition unknown'],
  [b => b.held.push('B'), 'objective believed held'],
  [b => (b.courseChoice.selected = 'next'), 'follow-on attack']
]) {
  const copy = structuredClone(brief);
  change(copy);
  assert.equal(skipped(copy), why);
  assert.equal(episode(copy), null);
}
assert.equal(episode(null), null);
console.log('Census, held-out refusal and the reasons a commitment is no sample: passed.');
