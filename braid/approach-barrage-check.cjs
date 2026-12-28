'use strict';
/* approachBarrage: the general may shell an objective his squads are closing on. On a hot sighting of the enemy there, with a
 * squad near enough to follow and none too near, he calls one salvo an attack. The squads keep back until the last round and
 * then go in together. A lost race waits for it. The world has one salvo for each objective on the map, one at a time.
 * Without the option there is one salvo a side, and only after an attack that failed. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const { TASK } = Tactics;
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage'.split(
    ' '
  );
const battle = changes =>
  createBattle({
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
for (const missing of ['clearObjective', 'nextObjective', 'recoveryBarrage', 'approachBarrage'])
  for (const value of [false, undefined])
    assert.ok(!battle({ [missing]: value }).rt.flags.approachBarrage, missing + ' is a prerequisite');

// ---- the general -------------------------------------------------------------------------------------------------
// Four squads step off for B (250, 250, 34 m) at 5 s and stand 80 m short of it, one of them with the enemy on it in sight.
function attack({ on = true, change, until = 60, refuse } = {}) {
  const b = battle({ approachBarrage: on }),
    rt = b.rt,
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice(),
    calls = [],
    ask = rt.adapter.requestBarrage,
    orders = [],
    send = rt.send;
  rt.adapter.requestBarrage = function (force, x, z) {
    const end = refuse ? null : ask(force, x, z);
    calls.push({ t: rt.t, x, z, end });
    return end;
  };
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') orders.push({ t: rt.t, k: line.indexOf(to), d });
    return send.apply(this, arguments);
  };
  let began = null,
    stopped = null;
  for (let t = 1; t <= until; t++) {
    rt.t = t;
    const w = rt.plans[h].wave;
    if (w && began == null) began = w.at;
    for (const j of rt.children[h]) {
      const k = line.indexOf(j),
        data = {
          sentAt: t - 0.5,
          assignedAt: began,
          x: 250,
          z: 130,
          order: 'B',
          posture: k < 0 ? 'defend' : 'assault',
          status: k < 0 ? 'hold' : 'observe',
          transit: 0,
          size: 8,
          strength: 1,
          stress: 0.2,
          contact: null,
          ...(w ? { wave: { squad: rt.ext[j], at: w.at, axis: w.axis, ready: true, halted: false } } : {})
        };
      if (t > 8 && k === 0) data.contact = { x: 250, z: 240, conf: 1, observedAt: t - 0.5 };
      if (change && change(data, k, t) === false) continue;
      rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    if (stopped == null && rt.plans[h].wave?.stopped != null) stopped = t;
  }
  return { b, rt, h, calls, orders, stopped, step: rt.plans[h].wave?.step };
}
// One call, on the enemy he was told of, after the step-off, and never a second one in the same attack.
{
  const { calls, orders, rt, h } = attack();
  assert.equal(calls.length, 1);
  assert.deepEqual([calls[0].t, calls[0].x, calls[0].z, calls[0].end], [9, 250, 240, 18.5]);
  assert.equal(Tactics.brief(rt, h).barrage.axis, 'B');
  // The squads of the attack are told when the last round falls, and nobody else is.
  const told = orders.filter(o => o.d.salvoEnd != null);
  assert.deepEqual(new Set(told.map(o => o.k)), new Set([0, 1, 2, 3]));
  assert.ok(told.every(o => o.t >= 9 && o.d.salvoEnd === 18.5 && o.d.posture === 'assault'));
  assert.ok(orders.some(o => o.t >= 9 && o.k < 0 && o.d.salvoEnd == null));
}
assert.equal(attack({ on: false }).calls.length, 0);
// Not on a sighting beside the objective, an old one, before the step-off, from too far, or with a squad of his near the
// point or not heard from.
for (const change of [
  (d, k) => void (d.contact && (d.contact.z = 210)),
  (d, k, t) => void (d.contact && (d.contact.observedAt = Math.min(8.5, t - 16))),
  d => void (d.z = 100),
  (d, k) => void (k === 2 && (d.z = 201)),
  (d, k) => k !== 2 && k !== 3,
  (d, k) => void (d.wave && (d.wave.ready = false))
])
  assert.equal(attack({ change, until: 40 }).calls.length, 0, String(change));
assert.equal(attack({ change: (d, k) => void (k === 2 && (d.z = 199)) }).calls.length, 1);
// Of two sightings the one with another beside it, whatever the order they came in.
for (const alone of [0, 1]) {
  const { calls } = attack({
    until: 12,
    change(d, k, t) {
      const at = { x: k === alone ? 270 : 240, z: k === alone ? 262 : 240 + k, conf: 1, observedAt: t - 0.5 };
      if (t > 8 && k >= 0 && k < 3) d.contact = at;
    }
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].x, 240);
}
// The enemy got there first. Without artillery he breaks off after 15 s of it. With it he has a minute to call it and a
// minute to go in behind it, and when it is refused he is back to the 15 s.
{
  const late = (d, k) => void (d.contact && (d.z = 205));
  assert.ok(attack({ on: false }).stopped < 30);
  const { calls, stopped } = attack({ until: 100 });
  assert.equal(calls.length, 1);
  assert.equal(stopped, 79, '60 s after the last round');
  const never = attack({ until: 100, change: late });
  assert.equal(never.calls.length, 0);
  assert.equal(never.stopped, 69, '60 s after the first sighting');
  const refused = attack({ until: 100, refuse: true });
  assert.equal(refused.calls.length, 1, 'he asks once');
  assert.ok(refused.stopped < 30);
}

// ---- the squad ---------------------------------------------------------------------------------------------------
{
  const table = id => Tactics.tables[KIND.SQUAD].find(a => a.id === id);
  function squad(z, order, t) {
    const b = battle(),
      rt = b.rt,
      j = rt.children[rt.idOf('us-hq')][0],
      sent = [];
    b.step();
    rt.children[j].forEach((m, n) => ([rt.f.x[m], rt.f.z[m]] = [239.5 + 3 * n, z]));
    [rt.f.x[j], rt.f.z[j]] = [250, z];
    rt.orders[j] = { objectiveId: 'B', x: 250, z: 250, r: 34, posture: 'assault', ...order };
    rt.t = t;
    rt.upsertTrack(j, 900, 250, 240, 0, 0, 1, 1, t);
    rt.send = (from, to, kind, d) => void (kind === 'directive' && sent.push(d));
    return { rt, j, sent, look: () => Tactics.context(rt, j), table };
  }
  // While it falls nobody moves up: both of the ways forward turn into covering fire. The world
  // resolves the last round in the end tick's execute(), after think(), so that whole tick waits.
  for (const [t, moves] of [
    [15, false],
    [18.5, false],
    [19, true]
  ]) {
    const s = squad(150, { salvoEnd: 18.5 }, t);
    s.table('advance').run(s.look());
    assert.equal(
      s.sent.some(d => d.roleCode === TASK.advance),
      moves
    );
    assert.ok(moves || s.sent.every(d => d.roleCode === TASK.support));
  }
  // After it the whole squad goes in from 70 m, and keeps going from up to 100 m.
  for (const [z, order, t, hot, was, goes] of [
    [175, { salvoEnd: 18.5 }, 19, 0, 'bound', true],
    [175, { salvoEnd: 18.5 }, 15, 0, 'bound', false],
    [175, { salvoEnd: 18.5 }, 18.5, 0, 'bound', false],
    [175, {}, 19, 0, 'bound', false],
    [165, { salvoEnd: 18.5 }, 19, 0, 'bound', false],
    [165, { salvoEnd: 18.5 }, 19, 0, 'clear', true],
    [175, { salvoEnd: 18.5 }, 19, 4, 'bound', false],
    [175, { salvoEnd: 18.5 }, 19, 3, 'bound', true],
    // Nor does a squad that is on the objective already go on looking for the enemy while it falls.
    [232, { salvoEnd: 18.5 }, 15, 0, 'clear', false],
    [232, { salvoEnd: 18.5 }, 18.5, 0, 'clear', false],
    [232, { salvoEnd: 18.5 }, 19, 4, 'clear', true]
  ]) {
    const s = squad(z, order, t);
    s.rt.actionName[s.j] = was;
    s.rt.children[s.j].slice(0, hot).forEach(m => (s.rt.i.underFire[m] = 1));
    const c = s.look();
    if (s.table('clear').when(c)) s.table('clear').run(c);
    const going = s.sent.filter(d => d.close === 1);
    assert.equal(going.length, goes ? 8 : 0, [z, t, hot, was].join(' '));
  }
}

// ---- the world ---------------------------------------------------------------------------------------------------
for (const on of [true, false]) {
  const b = battle({ approachBarrage: on, squads: 1, enemySquads: 1, perSquad: 4 }),
    ask = side => b.rt.adapter.requestBarrage(b.rt.idOf(side + '-hq'), 40, 200),
    to = t => {
      while (b.time < t) assert.ok(b.step());
    };
  assert.equal(ask('us'), 9.5);
  to(9);
  assert.equal(ask('us'), null, 'one at a time');
  to(10);
  const second = ask('us');
  assert.equal(second, on ? 19.5 : null);
  assert.ok(ask('ge') > 0, 'the other side has its own');
  if (!on) continue;
  to(20);
  assert.ok(ask('us') > 0);
  to(30);
  assert.equal(ask('us'), null, 'three objectives, three salvos');
  const shots = b.sounds.filter(s => s.kind === 'explosion' && s.side === 0 && s.t > 0);
  const salvo = n => shots.filter(s => s.t > 10 * n + 4 && s.t < 10 * n + 10).map(s => s.x + ',' + s.z);
  assert.equal(salvo(0).length, 4);
  assert.notDeepEqual(salvo(0), salvo(1), 'they do not fall in the same places');
}
console.log(
  'Approach barrage: flag chain, one call an attack, sightings, safety, choice of target, lost race, refusal, waiting squads, going in and the salvo count passed'
);
