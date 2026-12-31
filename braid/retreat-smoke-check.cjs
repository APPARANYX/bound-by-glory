'use strict';
// retreatSmoke (Ivan 2026-12-31: "give everyone else one smoke for retreat only"): who carries it, that it goes on no
// attack lane, and that a squad breaking off under fire gets one real cloud between it and the enemy.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const Tactics = require('./tactics.js');
const Core = require('./tactics/core/tactics.js');
const { KIND } = require('./braid.js');
const { ROLE, TASK } = Core;
const withdraw = Tactics.tables[KIND.SQUAD].find(x => x.id === 'withdraw');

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

{
  // Nobody but the riflemen and the gunner has any left: one of them throws, and the cloud stands in between.
  const { b, rt, s, kids, foe, stepTo, sight, think } = squad();
  for (const k of kids) if (!rt.f.smokeReserve[k]) rt.f.smokes[k] = 0;
  const had = kids.reduce((n, k) => n + rt.f.smokes[k], 0);
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], rt.t);
  stepTo(4);
  for (const k of kids) {
    assert.equal(rt.tasks[k].roleCode, TASK.withdraw, 'the smoke changes no order to go back');
    assert.equal(rt.tasks[k].retreatSmoke, 1);
  }
  think();
  stepTo(5);
  assert.equal(b.stats.smokes, 1, 'one man throws for the squad');
  assert.equal(
    kids.reduce((n, k) => n + rt.f.smokes[k], 0),
    had - 1
  );
  stepTo(10);
  assert.equal(rt.smokeResults[s].status, 'landed');
  assert.ok(rt.adapter.screened(foe.x, foe.z, rt.f.x[s], rt.f.z[s]), 'between the squad and the enemy');
  // Behind a cloud, and within 20 s of the last one, he asks for no other.
  const asked = rt.smokePending[s];
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], asked);
  b.smokes.length = 0;
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], asked);
  stepTo(24);
  withdraw.run(sight());
  assert.equal(rt.smokePending[s], rt.t);
}
{
  // An enemy not seen for a while, or right on top of him: no smoke.
  const { rt, s, sight } = squad();
  withdraw.run(sight(rt.t - 4));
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
