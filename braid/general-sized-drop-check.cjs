'use strict';
/* sizedDrop (specs/023-general-sized-drops): the general sends 16 to 32 men in one flight, for the price of a drop and out of his
 * reserve, to the weaker objective his men see. He saves up for it when the wait is reasonable. Without the option every drop is
 * a squad of eight, as before. */
const assert = require('node:assert/strict');
const Air = require('./air-support.js');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const AirGeneral = require('./air-general.js');

const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort freeObjective renewedAttack'.split(
    ' '
  );
const support = { airSupport: true, airGeneral: true, airDrop: true, supportPoints: true, respawn: true };
// The battle, and what the world gives the air support. Requests of the test go straight there, past the general.
function battle(changes, wrap = made => made) {
  let air, made;
  const { create } = Air;
  Air.create = given => ((made = given), (air = create(wrap(given))));
  try {
    const b = createBattle({
      scenario: 'meeting',
      squads: 4,
      enemySquads: 4,
      seed: 7,
      dt: 0.1,
      ...support,
      ...Object.fromEntries(stack.map(name => [name, true])),
      ...changes
    });
    b.step();
    return { b, rt: b.rt, air, made, us: b.rt.idOf('us-hq'), reserve: () => b.stats.supportPoints[0] };
  } finally {
    Air.create = create;
  }
}
const on = { sizedDrop: true };

// ---- the switch --------------------------------------------------------------------------------------------------------
assert.ok(battle(on).rt.flags.sizedDrop);
for (const value of [false, undefined, 1, 'on'])
  assert.ok(!battle({ sizedDrop: value }).rt.flags.sizedDrop, 'off unless it is asked for');
for (const missing of Object.keys(support))
  assert.ok(!battle({ ...on, [missing]: false }).rt.flags.sizedDrop, missing + ' is a prerequisite');

// ---- one flight --------------------------------------------------------------------------------------------------------
const ask = ({ b, air, us }, squads, at = { x: 160, z: 250 }, id = 'lift') =>
  air.request(us, {
    id,
    epoch: b.rt.epoch,
    kind: 'drop',
    ...at,
    ...(squads === undefined ? {} : { squads })
  });
const runTo = ({ b }, t) => {
  while (b.time < t) b.step();
};
{
  const old = battle();
  assert.equal(ask(old, 2), null, 'without the option a drop is one squad');
  assert.equal(old.reserve().men, 16);
  assert.ok(ask(old).accepted);
  assert.equal(old.reserve().men, 8);
}
for (const squads of [2, 3, 4]) {
  const w = battle(on);
  for (const wrong of [0, 1.5, -1, '2', null, 5]) assert.equal(ask(w, wrong), null);
  if (squads > 2) assert.equal(ask(w, squads), null, 'he has 16 men in reserve');
  assert.deepEqual([w.reserve().men, w.reserve().points], [16, 80], 'what is refused costs nothing');
  w.b.reinforce.sides[0].pool = 32;
  const men = w.b.fightingList(0).length,
    { end } = ask(w, squads);
  assert.deepEqual([w.reserve().men, w.reserve().points], [32 - 8 * squads, 55], 'one price, and his men');
  assert.equal(ask(w, squads, undefined, 'next'), null, 'one at a time');
  runTo(w, 12);
  const { planes, jumpers } = w.b.stats.airSupport;
  assert.equal(planes.length, squads > 2 ? 2 : 1);
  assert.equal(new Set(planes.map(p => p.z)).size, planes.length);
  assert.equal(jumpers.length, 8 * squads);
  runTo(w, end);
  const { status, squads: names } = w.air.result(w.us, 'lift', w.rt.epoch);
  assert.equal(status, 'completed');
  assert.equal(names.length, squads);
  assert.equal(w.b.fightingList(0).length, men + 8 * squads);
  const down = w.b.fightingList(0).filter(m => names.includes(w.rt.ext[w.rt.i.parent[m.idx]]));
  assert.equal(down.length, 8 * squads);
  for (const [i, m] of down.entries()) {
    assert.ok(Math.hypot(m.x - 160, m.z - 250) < 75 && w.b.terrain.free(m.x, m.z, 0.5));
    assert.ok(
      down.every((o, k) => k === i || Math.hypot(m.x - o.x, m.z - o.z) > 1),
      'each on his own spot'
    );
  }
}
// The ground: beside the place when there is none on it, and with none there the flight is refused for nothing.
{
  const w = battle(on),
    { free } = w.b.terrain;
  w.b.terrain.free = (x, z, ...rest) => Math.hypot(x - 160, z - 250) > 30 && free(x, z, ...rest);
  const { end } = ask(w, 2);
  runTo(w, end);
  const names = w.air.result(w.us, 'lift', w.rt.epoch).squads;
  assert.equal(names.length, 2);
  const none = battle(on);
  none.b.terrain.free = () => false;
  assert.equal(ask(none, 2), null);
  assert.deepEqual([none.reserve().men, none.reserve().points], [16, 80]);
  assert.deepEqual(none.b.stats.airSupport.planes, []);
}
// A squad that has lost its ground at the last moment stays in the reserve. The other one lands.
{
  const w = battle(on),
    { end } = ask(w, 2);
  runTo(w, end - 0.2);
  const { men } = w.reserve(),
    first = w.b.stats.airSupport.jumpers[3],
    { free } = w.b.terrain;
  w.b.terrain.free = (x, z, ...rest) => Math.hypot(x - first.x, z - first.z) > 6 && free(x, z, ...rest);
  runTo(w, end);
  assert.equal(w.air.result(w.us, 'lift', w.rt.epoch).squads.length, 1);
  assert.equal(w.reserve().men, men + 8);
}

// ---- place and size ----------------------------------------------------------------------------------------------------
/* One decision on the reports given. He attacks B, the main objective, and holds what `his` says. `near` puts a squad by an
   objective, with or without the enemy in sight. The air general is asked in a test of its own below. */
function decide({ near, his = [], owners = {}, flight, down, changes = on, t = 60 } = {}) {
  const w = battle({ scenario: 'countryside', seed: 7, squads: 6, enemySquads: 6, ...changes }),
    { rt, us: h } = w,
    traced = [],
    told = Object.create(null),
    { trace, send } = rt;
  rt.trace = function (who, action, why) {
    if (who === h && action === 'drop') traced.push(why);
    return trace.apply(this, arguments);
  };
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') told[rt.ext[to]] = data;
    return send.apply(this, arguments);
  };
  rt.adapter.considerAir = () => false;
  rt.adapter.landedSquads = () => down;
  const act = at => {
    rt.t = at;
    for (const o of rt.objectives.values())
      rt.objBelief[h][o.id] = { owner: his.includes(o.id) ? 'us' : owners[o.id] || 'ge', t: 1 };
    rt.children[h].forEach((j, i) => {
      const [id, seen] = Object.entries(near)[i] || [],
        o = rt.objectives.get(id),
        x = o ? o.x + o.r + 20 : rt.f.safeX[h],
        z = o ? o.z : rt.f.safeZ[h];
      const contact = seen ? { x: o.x, z: o.z, conf: seen, observedAt: at - 1 } : null;
      const data = { x, z, size: 8, strength: 1, stress: 0.1, transit: 0, status: 'bound' };
      Object.assign(data, { posture: 'assault', sentAt: at - 1, assignedAt: 0.1, order: 'B', contact });
      if (rt.i.alive[j]) rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    });
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: at });
    return rt.ledgers[h];
  };
  const L = act(t);
  if (flight) {
    L.flight = { epoch: rt.epoch, axis: flight, at: t, until: t + 100, squads: 3 };
    act(t + 5);
  }
  return { ...w, h, L, act, told, traced, wish: L.wish, plan: () => rt.plans[h] };
}
{
  const { wish, rt } = decide({ near: { B: 0.9, A: 0.5 } });
  assert.equal(rt.plans[rt.idOf('us-hq')].focus, 'B');
  assert.deepEqual([wish.axis.id, wish.men], ['A', 24], 'three squads for one the enemy holds');
  assert.equal(wish.source, rt.ext[rt.children[rt.idOf('us-hq')][1]], 'and the report that shows it');
  assert.equal(wish.seen, 59);
}
const wanted = given => {
  const { wish } = decide(given);
  return wish && [wish.axis.id, wish.men, wish.held];
};
const free = { A: 'neutral' };
assert.deepEqual(wanted({ near: { B: 0.9, A: 0.5 }, owners: free }), ['A', 16, 0], 'nobody holds it');
assert.deepEqual(wanted({ near: { B: 0.9, C: 0.3, A: 0.5 }, owners: free })[0], 'A', 'that one first');
assert.equal(
  wanted({ near: { B: 0.9, A: 0 }, owners: free }),
  null,
  'nobody there: a squad on foot is on its way'
);
assert.deepEqual(wanted({ near: { B: 0.9, A: 0.5, C: 0.3 } })[0], 'C', 'then the weakest');
assert.equal(wanted({ near: { B: 0.9 } }), null, 'out of sight is unknown, not weak');
assert.equal(wanted({ near: { A: 0.5 } }), null, 'and so is what he is up against');
assert.equal(wanted({ near: { B: 0.5, A: 0.5 } }), null, 'no weaker');
assert.equal(wanted({ near: { B: 0.9, A: 0.5 }, his: ['A'] }), null, 'his already');
assert.equal(decide({ near: { B: 0.9, A: 0.5 }, changes: {} }).wish, undefined);
// While he waits for a flight he stays with its place, out of sight or not, until it is his or no weaker.
{
  const waits = given => decide({ flight: 'A', ...given });
  const hidden = waits({ near: { B: 0.9, C: 0.3 } });
  assert.equal(hidden.L.wish.axis.id, 'A');
  assert.ok(!('source' in hidden.L.wish), 'nothing goes there unseen');
  const his = waits({ near: { B: 0.9, A: 0.5 }, his: ['A'] });
  assert.deepEqual([his.L.wish, his.L.flight.until, his.traced], [null, 65, ['no longer for A']]);
  const strong = waits({ near: { B: 0.5, A: 0.9 } });
  strong.act(79);
  assert.deepEqual([strong.L.wish, strong.L.flight.until], [null, 160], 'he does not go, and looks again');
  strong.act(80);
  assert.deepEqual([strong.L.flight.until, strong.traced], [80, ['no longer for A']]);
}

// ---- his means ---------------------------------------------------------------------------------------------------------
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  airGeneral: true,
  ...support,
  airBombing: true,
  aaMemory: true,
  sizedDrop: true
};
const axis = { id: 'A', x: 120, z: 250, r: 30 };
function ponder({
  men,
  held = 2,
  means = {},
  flight,
  ledger = {},
  aa = [],
  prior = {},
  off,
  age = 1,
  denied
} = {}) {
  const t = 300,
    report = { x: 200, z: 250, size: 8, strength: 1, transit: 0, t: t - age, src: t - age };
  const reports = { 'us-s0': { ...report, contact: { x: 120, z: 250, conf: 0.5, observedAt: t - age } } };
  const own = { price: 25, points: 60, ready: 0, men: 32, perSquad: 8, room: 9, period: 20, next: 20 };
  const v = { side: 'us', epoch: 1, t, size: 500, squads: ['us-s0'], reports };
  v.axis = axis; // his attack is there as well, so that a bomb is what he would send otherwise
  v.available = { side: 'us', epoch: 1, at: t, budget: 60, bomb: true, strafe: false, drop: true };
  Object.assign(v, { prior: { at: -1, byKind: prior }, aaReports: aa, flight });
  v.means = { ...own, perObjective: 2, left: 600, ...means };
  v.wish = { axis, men, held, source: 'us-s0', seen: t - age };
  ledger.flight = flight;
  ledger.airByKind = { ...prior };
  const sent = [];
  const set = { ...flags, sizedDrop: !off };
  AirGeneral.consider(set, v, ledger, {
    airSupportResult: () => null,
    requestAirSupport(req) {
      assert.ok(AirGeneral.matchesReport(set, v, req), 'the world comes to the same flight');
      assert.ok(!AirGeneral.matchesReport(set, v, { ...req, squads: 9 }));
      sent.push(req);
      return denied ? null : { id: req.id, epoch: 1, kind: req.kind, accepted: true, launch: 302, end: 339 };
    }
  });
  return { sent, ledger, flight: ledger.flight };
}
for (const men of [16, 24, 32]) {
  const { sent, ledger, flight } = ponder({ men });
  assert.deepEqual([sent[0].kind, sent[0].squads, sent[0].x], ['drop', men / 8, 120]);
  assert.equal(sent.length, 1);
  assert.equal(ledger.air.status, 'scheduled');
  assert.equal(flight.until, 300, 'and saves for no other for a while');
}
const plans = given => {
  const { sent, flight } = ponder(given);
  return [sent.map(r => r.squads)[0], flight && flight.until > 300 ? flight.squads : 0];
};
const short = { men: 16, called: true };
assert.deepEqual(
  plans({ men: 24, held: 3, means: { men: 16 } }),
  [undefined, 3],
  '8 men at 3 a round: a minute'
);
assert.deepEqual(plans({ men: 24, held: 2, means: { men: 16 } }), [2, 0], '80 s: he goes with two');
assert.deepEqual(plans({ men: 24, held: 3, means: short }), [2, 0], 'and so when those men go to the front');
assert.deepEqual(plans({ men: 32, held: 3, means: { men: 8 } }), [undefined, 2], 'the biggest in time');
assert.deepEqual(plans({ men: 32, held: 1, means: { men: 8 } })[1], 0, 'or none');
const poor = { points: 5 };
assert.deepEqual(
  plans({ men: 16, held: 4, means: poor }),
  [undefined, 2],
  '20 points at 8 a round: a minute'
);
assert.deepEqual(
  plans({ men: 16, held: 4, means: { ...poor, called: true } }),
  [undefined, 2],
  'he has the men'
);
assert.deepEqual(plans({ men: 16, held: 3, means: poor })[1], 0);
assert.deepEqual(plans({ men: 16, means: { ready: 130 } })[1], 0);
assert.deepEqual(plans({ men: 16, held: 0, means: { points: 5 } })[1], 0, 'he earns nothing');
assert.deepEqual(plans({ men: 32, means: { left: 80 } })[1], 0, 'too late in the battle');
assert.deepEqual(plans({ men: 32, means: { room: 2 } }), [2, 0]);
assert.deepEqual(
  plans({ men: 16, means: { perSquad: 12, men: 24 } }),
  [2, 0],
  'by men, whatever the size of a squad'
);
// In the wait: he goes as soon as he can, at the end of it with what he has, and never with less than two squads.
const wait = { epoch: 1, axis: 'A', at: 200, until: 320, squads: 4 };
assert.deepEqual(plans({ men: 32, held: 3, means: { men: 24 }, flight: { ...wait } }), [3, 0]);
assert.deepEqual(plans({ men: 32, held: 8, means: { men: 24 }, flight: { ...wait } }), [undefined, 4]);
assert.deepEqual(plans({ men: 32, held: 9, means: { men: 24 }, flight: { ...wait, until: 299 } }), [3, 0]);
assert.notEqual(plans({ men: 32, means: { men: 8 }, flight: { ...wait, until: 299 } })[0], 1);
// What stops a flight: flak he knows of, an old report, one still on its way, and the option left out.
const flak = { side: 'us', epoch: 1, at: 10, status: 'confirmed', x: 130, z: 250, radius: 90 };
const air = {
  id: 'x',
  epoch: 1,
  side: 'us',
  kind: 'drop',
  at: 250,
  status: 'scheduled',
  squads: 2,
  x: 0,
  z: 0
};
for (const given of [{ aa: [flak] }, { age: 40 }, { prior: { drop: { ...air } } }, { off: true }])
  assert.ok(ponder({ men: 16, ...given }).sent.every(r => r.squads == null));
assert.equal(ponder({ men: 16, denied: true }).flight.refused, true);
// No bomb where his own men come down.
assert.equal(ponder({ men: 16, prior: { drop: { ...air } } }).sent.length, 1);
assert.equal(ponder({ men: 16, prior: { drop: { ...air, x: 120, z: 250 } } }).sent.length, 0);

// ---- saving ------------------------------------------------------------------------------------------------------------
{
  const w = battle({ ...on, airBombing: true, vehicleDemand: false }),
    { rt } = w;
  runTo(w, 1);
  const L = (rt.ledgers[w.us] ||= {});
  const open = kind => w.made.support.available(0, kind);
  assert.ok(open('bomb') && open('mortar'));
  for (let i = 0; i < 2; i++) assert.ok(w.made.support.pay(0, i ? 'bomb' : 'strafe')); // 80 - 55
  assert.ok(open('mortar') && open('drop'));
  L.flight = { epoch: rt.epoch, axis: 'A', at: 1, until: 100, squads: 3 };
  assert.ok(
    !open('mortar') && !open('truck') && open('drop'),
    'the price of the flight is not to be touched'
  );
  // While he waits the front still gets its fresh squad by road, and he knows that it was called for.
  assert.equal(w.made.support.means(0).called, false);
  for (const m of w.b.fightingList(0).slice(0, 8)) m.alive = false;
  assert.equal(w.made.support.means(0).called, true);
  L.flight.until = 0.5;
  assert.ok(open('mortar'), 'until the wait is over');
}

// ---- those who landed --------------------------------------------------------------------------------------------------
{
  const w = decide({ near: { B: 0.9, C: 0.5 } }),
    { rt, h, told, traced } = w,
    [a, c] = rt.children[h].slice(-2),
    names = [rt.ext[a], rt.ext[c]],
    down = { id: 'flight', axis: 'A', squads: names };
  rt.adapter.landedSquads = () => down;
  const before = w.plan();
  w.act(65);
  for (const name of names) {
    assert.equal(told[name].objectiveId, 'A');
    assert.equal(told[name].posture, 'assault');
  }
  assert.ok(!w.plan().effort.some(j => [a, c].includes(j)), 'they are no part of his other attack');
  assert.equal(w.plan().focus, before.focus);
  w.act(300);
  assert.equal(told[names[0]].objectiveId, 'A', 'for four minutes');
  w.act(306);
  assert.ok(!w.plan().errand[a] && w.plan().garrison[a] == null);
  assert.deepEqual(traced.slice(0, 1), [names.join(', ') + ' down at A']);
  assert.equal(traced.filter(s => / over$/.test(s)).length, 2);
}
{
  const owners = {},
    w = decide({ near: { B: 0.9, C: 0.5 }, owners }),
    { rt, h } = w,
    [a, c] = rt.children[h].slice(-2);
  rt.adapter.landedSquads = () => ({ id: 'flight', axis: 'A', squads: [rt.ext[a], rt.ext[c]] });
  w.act(65);
  owners.A = 'us';
  w.act(70);
  assert.deepEqual(
    [w.plan().garrison[a], w.plan().garrison[c]],
    ['A', undefined],
    'taken: one of them stays'
  );
  assert.deepEqual(Object.keys(w.plan().errand), []);
}

// ---- a battle ----------------------------------------------------------------------------------------------------------
// Strongpoint: the American general has the men and the points for a flight from the start, and wants one.
{
  const { battleOptions } = require('./battle-setup.js');
  const setup = search => battleOptions({ scenario: 'strongpoint', seed: 3, search });
  assert.equal(setup('').sizedDrop, true, 'on since 2027-01-01');
  assert.equal(setup('?sizedDrop=0').sizedDrop, undefined);
  const b = createBattle(setup('?sizedDrop=1'));
  while (b.time < 50) b.step();
  assert.equal(b.reinforce.log.filter(e => e.at === 'airborne' && e.side === 'us').length, 2);
}
console.log(
  'Sized drops checked: the flight, the place and the size, the wait, the landing, and the switch.'
);
