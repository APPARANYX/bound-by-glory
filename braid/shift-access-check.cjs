'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true
};
const options = { scenario: 'meeting', seed: 4, ...flags };

function trip(axis, exposedSeconds, patch = {}) {
  return {
    side: 'us',
    axis,
    approach: 'B',
    direction: 'inbound',
    mobility: 'foot',
    source: 'us-s0-m0',
    observation: axis,
    kind: 'traversed',
    complete: true,
    observedAt: 35,
    travelSeconds: 20,
    reference: { x: 220, z: 115, observedAt: 12 },
    cover: 'partial',
    exposedSeconds,
    ...patch
  };
}

// Stage a symmetric choice on the live force table. The central assault
// culminates. Both flanks are in sight and worth more than consolidation.
function decide(
  ground,
  {
    shiftAccess = true,
    footEta = false,
    shiftTies,
    healthy = false,
    activeFocus = null,
    customPos = false,
    flank = 2,
    change = {},
    hidden = false,
    overlap = false,
    low = false,
    restart = false,
    extra = false,
    replan = false
  } = {}
) {
  const { rt } = createBattle({ ...options, shiftAccess, footEta, shiftTies });
  const h = rt.idOf('us-hq'),
    P = rt.plans[h];
  if (activeFocus) {
    P.focus = activeFocus;
    P.steps = [activeFocus];
    P.step = 0;
  } else assert.equal(P.focus, 'B');
  assert.ok(P.effort.length > 1);
  const mover = P.effort[1];
  const outside = rt.children[h].find(j => !P.effort.includes(j) && j !== P.reserve);
  rt.t = 40;
  // A reinforcement also forces a rebrief while B is still a viable attack.
  if (healthy) P.lastKid = rt.children[h][0];
  for (const id of ['A', 'C'])
    Object.assign(rt.objectives.get(id), { priority: low ? 1 : flank, x: id === 'A' ? 175 : 325 });
  rt.objectives.get('B').priority = low ? 1.35 : 2.5;
  if (overlap) rt.objectives.get('C').r = 82;
  for (const j of rt.children[h])
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: 39,
        order: 'B',
        assignedAt: 1,
        posture: 'assault',
        x: customPos ? 325 : 250,
        z: 250,
        strength: 1,
        size: 8,
        stress: 0,
        transit: 0,
        culminated: healthy ? null : { obj: 'B', t: 35 },
        ground: j === P.effort[0] ? ground : undefined,
        ...(j === mover ? change : {}),
        ...(extra && j === outside ? { x: 290 } : {})
      }
    });
  if (hidden) {
    for (const j of rt.children[h]) rt.f.x[j] += 300;
    for (const j of rt.children[mover]) rt.f.z[j] -= 200;
    rt.f.x[rt.idOf('ge-s0')] += 400;
    for (const o of rt.objectives.values()) o.owner = 'ge';
    rt.orders[mover] = { objectiveId: 'C', posture: 'defend' };
    for (const key of ['terrain', 'world'])
      Object.defineProperty(rt, key, {
        get() {
          throw Error('private read');
        }
      });
  }
  const orders = [],
    send = rt.send;
  rt.send = function (from, to, kind, data, channel) {
    if (from === h && kind === 'directive') {
      assert.equal(rt.i.kind[to], KIND.SQUAD);
      assert.ok(!('passage' in data || 'reference' in data || 'route' in data));
      orders.push({ to, data });
    }
    return send.apply(this, arguments);
  };
  const before = JSON.stringify(rt.reports.ground);
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  assert.equal(JSON.stringify(rt.reports.ground), before);
  if (replan) {
    assert.equal(rt.plans[h].consolidate, 'B');
    // A reinforcement triggers a re-brief during squad-reported consolidation.
    rt.plans[h].lastKid = rt.children[h][0];
    rt.t += 1;
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
    assert.ok(rt.plans[h].steps.length === 0, 'no shift via reinforcement without evidence');
  }
  const { considered, focus, consolidate } = rt.plans[h];
  if (restart) {
    rt.reset(4);
    assert.equal(rt.reports.ground, undefined);
    assert.equal(rt.ledgers, undefined);
    assert.equal(rt.plans.length, 0);
    Tactics.prepare(rt);
    assert.ok(rt.plans[h].considered.every(p => !p.passage));
  }
  return { considered, focus, consolidate, orders };
}
const a = trip('A', 8),
  c = trip('C', 2);
const active = { healthy: true, flank: 2.4, footEta: true, shiftTies: true };
const healthyChoice = decide([a, c], active);
assert.equal(healthyChoice.focus, 'C');
assert.ok(healthyChoice.orders.some(o => o.data.objectiveId === 'C'));
assert.deepEqual(healthyChoice, decide([c, a], { ...active, hidden: true }));
assert.deepEqual(healthyChoice, decide([a, c], { ...active, restart: true }));
assert.equal(decide([trip('A', 2), trip('C', 8)], active).focus, 'A');
assert.equal(decide([a, c], { ...active, shiftTies: false }).focus, 'A');
assert.equal(decide([a, c], { ...active, shiftTies: undefined }).focus, 'A');
assert.equal(decide([a, c], { ...active, flank: 2 }).focus, 'B');
const boundary = decide([a, c], { ...active, flank: 2 + 4 / 15 });
assert.deepEqual(boundary.considered.map(p => p.score), [1.65, 1.65, 1.65]);
assert.equal(boundary.focus, 'B');
assert.equal(decide([a, c], { ...active, flank: 8 }).focus, 'C');
assert.equal(decide([trip('A', 2), trip('C', 8)], { ...active, flank: 8 }).focus, 'C');
const stayTie = decide([{ ...trip('B', 8), approach: 'C' }], {
  ...active,
  activeFocus: 'A',
  customPos: true,
  flank: 2.016
});
assert.equal(
  stayTie.considered.find(p => p.id === 'direct').score,
  stayTie.considered.find(p => p.id === 'A-first').score
);
assert.equal(stayTie.focus, 'A');
assert.equal(
  decide([{ ...trip('B', 8), approach: 'C' }], {
    ...active,
    activeFocus: 'A',
    customPos: true,
    flank: 2.016,
    shiftTies: false
  }).focus,
  'B'
);
for (const other of [
  { ...c, travelSeconds: 21 },
  { ...c, reference: null },
  { ...c, reference: { ...c.reference, x: 210 } },
  { ...c, kind: 'blocked' },
  { ...c, mobility: 'truck' }
])
  assert.equal(decide([a, other], active).focus, 'A');
assert.equal(
  decide([a, c], { ...active, change: { contact: { x: 160, z: 250, conf: 1, observedAt: 38 } } }).focus,
  'B'
);
const enabled = { ...options, shiftAccess: true, footEta: true, shiftTies: true };
assert.equal(createBattle(enabled).rt.flags.shiftTies, true);
for (const key of [...Object.keys(flags), 'shiftAccess', 'footEta'])
  assert.ok(!createBattle({ ...enabled, [key]: false }).rt.flags.shiftTies, key);
console.log(
  'G3f active attack safer ties 2/2, directives, vetoes, hidden swaps, prerequisites and reset passed'
);
decide([], { replan: true });
const picked = decide([a, c]);
const estimated = decide([a, c], { footEta: true });
assert.deepEqual(estimated, decide([c, a], { footEta: true, hidden: true }));
assert.deepEqual(estimated, decide([a, c], { footEta: true, restart: true }));
const forecast = estimated.considered.find(e => e.steps[0] === 'C').passage.footEta;
assert.deepEqual(forecast, {
  side: 'us',
  origin: 'B',
  axis: 'C',
  direction: 'inbound',
  mobility: 'foot',
  issuedAt: 40,
  observedAt: 35,
  validUntil: 65,
  secondsFromDeparture: 20
});
for (const e of estimated.considered) if (e.passage) delete e.passage.footEta;
assert.deepEqual(estimated, picked);
assert.equal(decide([trip('A', 2), trip('C', 8)], { footEta: true }).focus, 'A');
assert.equal(picked.focus, 'C');
assert.ok(picked.orders.some(o => o.data.objectiveId === 'C'));
assert.deepEqual(picked, decide([c, a], { hidden: true }));
assert.deepEqual(picked, decide([a, c], { restart: true }));
assert.equal(decide([trip('A', 2), trip('C', 8)]).focus, 'A');
assert.equal(decide([a, c], { shiftAccess: false }).focus, 'A');
assert.equal(decide([a, { ...c, travelSeconds: 21 }]).focus, 'A');
assert.equal(decide([a, { ...c, reference: { ...c.reference, x: 210 } }]).focus, 'A');
assert.equal(decide([a, { ...c, reference: null }]).focus, 'A');
assert.equal(decide([a, c], { low: true }).consolidate, 'B');
assert.equal(decide([a, { ...a, kind: 'blocked', observation: 'block', observedAt: 36 }, c]).focus, 'C');
assert.equal(decide([{ ...a, kind: 'blocked', observation: 'block', observedAt: 34 }, a]).focus, 'A');
for (const ground of [
  [],
  [{ ...a, complete: false }],
  [{ ...a, observedAt: 9 }],
  [{ ...a, observedAt: 41 }],
  [{ ...a, side: 'ge' }],
  [{ ...a, approach: 'C' }],
  [{ ...a, direction: 'outbound' }],
  [{ ...a, mobility: 'truck' }],
  [a, { ...a, kind: 'blocked', observation: 'block', observedAt: 36 }],
  [a, { ...a, kind: 'blocked', observation: 'block' }],
  [a, { ...a, observation: 'dispute', exposedSeconds: 5 }]
])
  assert.equal(decide(ground).consolidate, 'B', JSON.stringify(ground));
for (const change of [
  { x: 325 },
  { x: 195 },
  { transit: 1 },
  { transit: undefined },
  { sentAt: 24.9 },
  { contact: { x: 160, z: 250, conf: 1, observedAt: 38 } }
])
  assert.equal(decide([a, c], { change }).consolidate, 'B', JSON.stringify(change));
assert.equal(decide([a, c], { overlap: true }).consolidate, 'B');
// The nearer replacement would join the effort at C but has no reported origin.
assert.equal(decide([c], { extra: true }).consolidate, 'B');
assert.equal(
  decide([{ ...a, observedAt: 10, travelSeconds: 8, reference: null }], { change: { sentAt: 25 } }).focus,
  'A'
);
assert.equal(decide([a], { change: { sentAt: 24.99 } }).consolidate, 'B');
for (const key of Object.keys(flags))
  assert.ok(!createBattle({ ...options, shiftAccess: true, [key]: false }).rt.flags.shiftAccess, key);
console.log('G3d live force selection, safer ties 2/2, vetoes, hidden swaps, prerequisites and reset passed');
// Optional predecessor checkout. A short, single-seed deterministic regression,
// separate from Kit's full identity, calibration and physical procedure tests.
if (process.argv[2]) {
  const path = require('node:path');
  const base = require(path.resolve(process.argv[2], 'braid/world.js'));
  function run(create, opts) {
    const battle = create(opts);
    const { rt } = battle;
    const messages = require('node:crypto').createHash('sha256');
    const send = rt.send;
    rt.send = function (...args) {
      messages.update(JSON.stringify(args) + '\n');
      return send.apply(this, args);
    };
    while (battle.time < 60 && !battle.ended) battle.step();
    const keys = ['orders', 'tasks', 'plans', 'traces', 'metrics', 'rng', 'ledgers', 'reports', 'i', 'f'];
    return {
      exact: JSON.stringify([
        messages.digest('hex'),
        ...keys.map(key => rt[key]),
        battle.bodies,
        battle.summary()
      ])
    };
  }
  for (const trucks of [0, 2]) {
    for (const respawn of [false, true]) {
      const opts = { ...options, seed: 4, trucks, respawn, squads: 5, enemySquads: 5, dt: 0.1 };
      const expected = run(base.createBattle, opts);
      assert.ok(run(createBattle, opts).exact === expected.exact, 'absent');
      assert.ok(run(createBattle, { ...opts, shiftAccess: false }).exact === expected.exact, 'false');
      console.log('Exact #1203 absent and false', { trucks, respawn });
    }
  }
}
