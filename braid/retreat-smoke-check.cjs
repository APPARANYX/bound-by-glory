'use strict';
// retreatSmoke (Ivan 2026-12-31: "give everyone else one smoke for retreat only"): who carries it, that it goes on no
// attack lane, and that a squad going back under fire gets a real wall of smoke between it and the enemy.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const Tactics = require('./tactics.js');
const Core = require('./tactics/core/tactics.js');
const { KIND } = require('./braid.js');
const { ROLE, TASK } = Core;
const of = (kind, id) => Tactics.tables[kind].find(x => x.id === id);
const withdraw = of(KIND.SQUAD, 'withdraw'),
  observe = of(KIND.SQUAD, 'observe'),
  fallback = of(KIND.SOLDIER, 'fallback');
const general = Object.fromEntries(
  (
    'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure ' +
    'shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence ' +
    'jointRendezvous holderRelease mutualSupport'
  )
    .split(' ')
    .map(k => [k, true])
);

// Gear: only the men who had none get one, and only with the switch.
const gear = extra => {
  const { rt } = createBattle({ scenario: 'meeting', seed: 4, squads: 5, ...extra });
  return rt.children[rt.idOf('us-s0')].map(j => [rt.i.role[j], rt.f.smokes[j], rt.f.smokeReserve[j]]);
};
const before = { [ROLE.sergeant]: 2, [ROLE.scout]: 1, [ROLE.medic]: 2 };
for (const [role, n, kept] of gear()) assert.deepEqual([n, kept], [before[role] || 0, 0]);
for (const [role, n, kept] of gear({ retreatSmoke: true }))
  assert.deepEqual([n, kept], before[role] ? [before[role], 0] : [1, 1]);

// The switch: on in the Lab and the game, ?retreatSmoke=0 or the token turns it off.
const setup = search => battleOptions({ scenario: 'meeting', seed: 4, search }).retreatSmoke;
assert.equal(setup(''), true);
for (const v of ['0', 'false', 'off']) assert.equal(setup('?retreatSmoke=' + v), false);

function squad(extra = { retreatSmoke: true }) {
  const b = createBattle({ scenario: 'meeting', seed: 4, squads: 5, ...extra }),
    { rt } = b,
    s = rt.idOf('us-s0'),
    kids = rt.children[s];
  rt.think = () => {}; // the world still owns the throw, the cloud, the messages and the men's bodies
  const stepTo = t => {
    while (b.time < t) b.step();
  };
  stepTo(3);
  kids.forEach((k, n) => {
    const body = b.bodies[rt.ext[k]];
    body.x = rt.f.x[k] = 175 + (n % 2) * 3;
    body.z = rt.f.z[k] = 120 + Math.floor(n / 2) * 3;
  });
  rt.syncGroup(s);
  const foe = { x: rt.f.x[s], z: rt.f.z[s] - 60 };
  const sight = (seen = rt.t) => ({
    ...Core.context(rt, s),
    contact: true,
    underFire: true,
    threat: { ...foe, d: 60, seen, conf: 1 }
  });
  const think = () => kids.forEach(k => Tactics.post(Core.context(rt, k)));
  return { b, rt, s, kids, foe, stepTo, sight, think };
}

const left = (rt, kids) => kids.reduce((n, k) => n + rt.f.smokes[k], 0);
{
  // A squad breaking off: three men throw, each his kept one, and the order to go back is what it was.
  const { b, rt, s, kids, foe, stepTo, sight, think } = squad();
  const had = left(rt, kids);
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], rt.t);
  stepTo(4);
  assert.ok(kids.every(k => rt.tasks[k].roleCode === TASK.withdraw));
  const men = kids.filter(k => rt.tasks[k].retreatSmoke);
  assert.deepEqual(men.map(k => rt.tasks[k].retreatSmoke).sort(), [1, 2, 3]);
  assert.ok(men.every(k => rt.f.smokeReserve[k]));
  think();
  stepTo(5);
  assert.equal(b.stats.smokes, 3);
  assert.equal(left(rt, kids), had - 3);
  think();
  stepTo(10);
  assert.equal(b.stats.smokes, 3, 'one man to each place in the wall');
  assert.equal(rt.smokeResults[s].status, 'landed');
  for (const k of kids)
    assert.ok(rt.adapter.screened(foe.x, foe.z, rt.f.x[k], rt.f.z[k]), 'between every man and the enemy');
  // While it stands, or within 20 s of the last one, he asks for no other.
  const asked = rt.smokePending[s],
    until = rt.smokeResults[s].expiresAt;
  withdraw.run(sight());
  b.smokes.length = 0;
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], asked);
  stepTo(until + 0.1);
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], rt.t, 'the men who have one left throw again');
}
{
  // A squad told to pull back: it holds for the smoke, and once it stands all go for the new place at a run.
  const { b, rt, s, kids, stepTo, sight, think } = squad({ ...general, retreatSmoke: true });
  const order = (rt.orders[s] = {
    x: 175,
    z: 185,
    r: 10,
    dx: 0,
    dz: -1,
    mission: 'pullBackObserve',
    posture: 'defend',
    observe: 1,
    expiresAt: 63,
    reactionKind: 'rendezvous',
    reactionAt: 3,
    reactionPartner: null
  });
  observe.run(sight());
  stepTo(4);
  assert.ok(kids.every(k => rt.tasks[k].roleCode === TASK.hold && !rt.tasks[k].smokeDash));
  assert.equal(kids.filter(k => rt.tasks[k].retreatSmoke).length, 3);
  think();
  stepTo(11);
  assert.equal(b.stats.smokes, 3);
  assert.equal(rt.smokeResults[s].status, 'landed');
  observe.run(sight());
  stepTo(12);
  const until = rt.smokeResults[s].expiresAt;
  for (const k of kids) {
    const task = rt.tasks[k];
    assert.equal(task.roleCode, TASK.withdraw);
    assert.equal(task.smokeDash, until);
    assert.ok(Math.hypot(task.rallyX - order.x, task.rallyZ - order.z) < 14);
    const c = { ...Core.context(rt, k), contact: true, underFire: true };
    assert.equal(fallback.score(c), 1.6);
    fallback.run(c);
    assert.ok(rt.i.move[k]);
    assert.deepEqual([rt.f.intentX[k], rt.f.intentZ[k]], [task.rallyX, task.rallyZ]);
    assert.ok(fallback.score({ ...c, t: until }) < 1.6, 'no longer than the smoke');
  }
  assert.equal(rt.smokePending[s], null);
}
{
  // An enemy not seen for 15 s (3 s when nobody shoots at them), or right on top of them: no smoke.
  const { rt, s, sight } = squad();
  withdraw.run(sight(rt.t - 16));
  withdraw.run({ ...sight(rt.t - 4), underFire: false });
  assert.ok(rt.smokePending[s] == null);
  const c = sight();
  c.threat.z = c.z - 8;
  withdraw.run(c);
  assert.ok(rt.smokePending[s] == null);
}
{
  // The attack's lane smoke is still the sergeant's and the scout's alone.
  const { b, rt, s, kids, stepTo, think } = squad();
  const lane = () => {
    for (const k of kids)
      rt.tasks[k] = {
        ...rt.tasks[k],
        roleCode: TASK.support,
        smokeReq: rt.t,
        smokeX: rt.f.x[s],
        smokeZ: rt.f.z[s] - 25
      };
  };
  for (const k of kids) if (!rt.f.smokeReserve[k]) rt.f.smokes[k] = 0;
  lane();
  think();
  assert.ok(!kids.some(k => rt.i.smoke[k]));
  for (const k of kids) if (rt.i.role[k] === ROLE.sergeant) rt.f.smokes[k] = 1;
  lane();
  think();
  assert.deepEqual(
    kids.filter(k => rt.i.smoke[k]).map(k => rt.i.role[k]),
    [ROLE.sergeant]
  );
  stepTo(4);
  assert.equal(b.stats.smokes, 1);
}
{
  // Switched off, a retreat asks for nothing.
  const { rt, s, kids, stepTo, sight } = squad({});
  withdraw.run(sight());
  assert.ok(rt.smokePending[s] == null);
  stepTo(4);
  assert.ok(kids.every(k => !rt.tasks[k].retreatSmoke && !rt.tasks[k].smokeReq));
}
console.log('retreat smoke: ok');
