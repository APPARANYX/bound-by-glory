'use strict';
/* lastOrder: the general goes by the order he last sent a squad, not by the last one that reached
 * it. An order takes some seconds by radio. Without the option two different ones on the way have him repeat each as the other
 * arrives, and the squad is sent to and fro for minutes. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const { battleOptions } = require('./battle-setup.js');
const Tactics = require('./tactics.js');
const STEP = 2, // s between two of his decisions
  RADIO = 3; // s an order is on its way

// The game's general has it, and ?lastOrder=0 or the general before him does not.
const game = search => battleOptions({ scenario: 'twin-valleys', seed: 139, search }).lastOrder;
assert.equal(game(''), true);
assert.equal(game('?lastOrder=0'), false);
assert.equal(game('?general=off'), false);
for (const value of [false, undefined, 1, 'on'])
  assert.ok(!createBattle({ scenario: 'twin-valleys', seed: 139, lastOrder: value }).rt.flags.lastOrder);

/* His decisions on the reports given, every STEP s, with each order RADIO s on its way. He holds the base, A and C, one squad at
 * each, and attacks B with the rest. The eighth is fresh, and by all he knows at the base. From 7 s on it reports from beside A.
 * `heard`: it had reported before that, from the base. */
function orders(lastOrder, heard) {
  const { rt } = createBattle({
      ...battleOptions({ scenario: 'twin-valleys', seed: 139, search: '' }),
      squads: 8,
      enemySquads: 8,
      dt: 0.1,
      lastOrder
    }),
    h = rt.idOf('us-hq'),
    place = id => rt.objectives.get(id),
    squads = rt.children[h].map(j => rt.ext[j]),
    guard = { 'us-s1': 'A', 'us-s2': 'C' },
    fresh = 'us-s7',
    air = [],
    sent = [];
  assert.equal(!!rt.flags.lastOrder, lastOrder);
  rt.send = (from, to, kind, data) => {
    if (from !== h || kind !== 'directive') return;
    if (rt.ext[to] === fresh) sent.push(data.objectiveId);
    air.push({ at: rt.t + RADIO, to, data });
  };
  for (let t = 5; t <= 65; t += STEP) {
    rt.t = t;
    while (air.length && air[0].at <= t) {
      const { to, data } = air.shift();
      rt.orders[to] = data;
    }
    for (const o of rt.objectives.values())
      rt.objBelief[h][o.id] = { owner: ['US', 'A', 'C'].includes(o.id) ? 'us' : 'ge', t: Math.min(t, 1) };
    for (const id of squads) {
      const j = rt.idOf(id),
        o = place(guard[id] || 'B'),
        at =
          id === fresh
            ? t < 6
              ? place('US')
              : { x: place('A').x + 30, z: place('A').z }
            : guard[id]
              ? o
              : { x: o.x - 90, z: o.z - 8 * squads.indexOf(id) };
      [rt.f.x[j], rt.f.z[j]] = [at.x, at.z];
      if (id === fresh && t < 6 && !heard) continue;
      const order = id === fresh ? (rt.orders[j]?.objectiveId ?? null) : guard[id] || 'B';
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 1,
          assignedAt: 0.1,
          order,
          posture: guard[id] || id === fresh ? 'defend' : 'assault',
          status: 'bound',
          size: 8,
          transit: 0,
          strength: 1,
          stress: 0.1,
          x: at.x,
          z: at.z,
          contact: guard[id] || id === fresh ? null : { x: o.x, z: o.z, conf: 0.9, observedAt: t - 1 }
        }
      });
    }
    if (rt.plans?.[h]) {
      const P = rt.plans[h];
      for (const j in P.garrison) delete P.garrison[j];
      for (const [id, o] of Object.entries(guard)) P.garrison[rt.idOf(id)] = o;
      P.effort = P.effort.filter(j => rt.ext[j] !== fresh);
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
  }
  return sent;
}
const turns = list => list.filter((o, k) => k && o !== list[k - 1]).length;

// Without it both orders go round for as long as the two are on their way: every decision takes back the last.
for (const heard of [true, false]) assert.ok(turns(orders(false, heard)) >= 15, 'sent to and fro');
// With it one order stands. The first was a guess when the squad had not said where it is: he corrects it once.
assert.deepEqual([...new Set(orders(true, true))], ['US']);
const once = orders(true, false);
assert.equal(turns(once), 1);
assert.deepEqual([...new Set(once)], ['US', 'A']);
console.log('general last order: ok');
