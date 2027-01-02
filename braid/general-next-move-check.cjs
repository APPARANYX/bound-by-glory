'use strict';
/* nextMove (specs/020-general-next-move): while he attacks, the general has his next objective ready, with an estimate of the
 * trip from the map. When the attack fails enough squads stay to hold the enemy there, and the others break away together and go
 * on. Without the option, or without a front line, nothing changes. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort freeObjective renewedAttack'.split(
    ' '
  );
const battle = changes =>
  createBattle({
    scenario: 'twin-valleys',
    squads: 8,
    enemySquads: 8,
    seed: 135,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
const on = { frontLine: true, nextMove: true };
assert.ok(battle(on).rt.flags.nextMove);
for (const value of [false, undefined, 1, 'on'])
  assert.ok(!battle({ ...on, nextMove: value }).rt.flags.nextMove, 'off unless it is asked for');
for (const missing of ['frontLine', 'renewedAttack'])
  assert.ok(!battle({ ...on, [missing]: false }).rt.flags.nextMove, missing + ' is a prerequisite');

// ---- the estimate ------------------------------------------------------------------------------------------------------
{
  const { rt } = battle(on),
    at = id => rt.objectives.get(id),
    trip = (a, b) => rt.adapter.trip(at(a).x, at(a).z, at(b).x, at(b).z);
  for (const [a, b] of [
    ['US', 'A'],
    ['B', 'E'],
    ['US', 'GE']
  ]) {
    const { walk, drive } = trip(a, b),
      straight = Math.hypot(at(a).x - at(b).x, at(a).z - at(b).z);
    assert.ok(walk > 0.85 * straight && walk < 1.6 * straight, `${a} ${b}: ${walk} m, straight ${straight}`);
    assert.ok(drive >= (0.9 * straight) / 7 && drive <= (1.6 * straight) / 4.5, `${a} ${b}: ${drive} s`);
    const back = trip(b, a);
    assert.ok(Math.abs(back.walk - walk) < 1e-6 && Math.abs(back.drive - drive) < 1e-6, 'and as long back');
  }
  assert.ok(trip('US', 'GE').walk > trip('US', 'B').walk);
}

/* One decision at a time on the reports given, as in general-front-line-check. He holds US, A, B and C and attacks E with five
 * squads, all of them in contact at its edge. The ways and the trucks are the test's: 100 m and 10 s to anywhere but `ways`. */
function attack({ changes = on, ways = {}, lifts = 0, reports = () => ({}), until = 80, his, base } = {}) {
  const { rt } = battle(changes),
    h = rt.idOf('us-hq'),
    traced = [],
    { trace } = rt,
    place = id => rt.objectives.get(id);
  his ||= ['US', 'A', 'B', 'C'];
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  const { send } = rt,
    told = Object.create(null); // squad -> the last order he sent it
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') told[rt.ext[to]] = data;
    return send.apply(this, arguments);
  };
  if (base) [rt.f.safeX[h], rt.f.safeZ[h]] = [place(base).x, place(base).z];
  rt.cfg.issuedLifts = lifts;
  rt.adapter.trip = (ax, az, bx, bz) => {
    const to = [...rt.objectives.values()].find(o => o.x === bx && o.z === bz);
    return to.id in ways ? ways[to.id] : { walk: 100, drive: 10 };
  };
  const squads = rt.children[h].map(j => rt.ext[j]),
    guard = { 'us-s0': 'B', 'us-s1': 'C' },
    men = squads.filter(id => !guard[id] && rt.idOf(id) !== rt.plans?.[h]?.reserve),
    out = { rt, h, traced, squads, place, told };
  out.act = t => {
    rt.t = t;
    for (const o of rt.objectives.values())
      rt.objBelief[h][o.id] = { owner: his.includes(o.id) ? 'us' : 'ge', t: Math.min(t, 1) };
    const said = reports(t, out);
    for (const id of squads) {
      const j = rt.idOf(id),
        o = place(guard[id] || 'E'),
        [x, z] = guard[id] ? [o.x, o.z] : [o.x - 100, o.z + 8 * men.indexOf(id)];
      if (!rt.i.alive[j]) continue;
      const data = {
        sentAt: t - 1,
        assignedAt: 0.1,
        order: guard[id] || 'E',
        posture: guard[id] ? 'defend' : 'assault',
        status: 'bound',
        // The attack fails at 75 s: four of its men are down, for no ground.
        size: !guard[id] && t >= 75 && men.indexOf(id) < 4 ? 7 : 8,
        transit: 0,
        strength: 1,
        stress: 0.1,
        x,
        z,
        contact: guard[id] ? null : { x: place('E').x, z: place('E').z, conf: 0.9, observedAt: t - 1 },
        ...(said[id] || {})
      };
      rt.f.x[j] = data.x;
      rt.f.z[j] = data.z;
      rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return (out.plan = rt.plans[h]);
  };
  const p = out.act(5);
  for (const j in p.garrison) delete p.garrison[j];
  for (const [id, o] of Object.entries(guard)) p.garrison[rt.idOf(id)] = o;
  for (let t = 10; t <= until; t += 5) out.act(t);
  out.names = list => list.map(j => rt.ext[+j]).sort();
  out.next = traced.filter(s => /^next: /.test(s));
  out.moves = out.next.filter(s => / failed: /.test(s));
  out.went = out.moves[0]?.match(/failed: (\S+) go on/)[1].split(',') || [];
  return out;
}
const far = { walk: 2000, drive: 400 };

// While the attack goes on he has the next one ready, and says how he gets there. He does not leave for it.
{
  const c = attack({ ways: { F: far, GE: far }, until: 70 });
  assert.equal(c.plan.focus, 'E');
  assert.ok(
    /^next: after E D: \d squads, about \d+ s, \d+ men against about 7 \(not seen\)$/.test(c.next[0]),
    c.next[0]
  );
  assert.equal(c.next.length, 1, 'decided once:\n' + c.next.join('\n'));
  assert.equal(c.moves.length, 0);
}

// It fails. Some stay and hold the enemy, the others go, all to the same place, and break away from the fight to do it.
{
  const c = attack({ ways: { F: far, GE: far } }),
    { rt, plan } = c;
  assert.equal(c.moves.length, 1, c.traced.join('\n'));
  assert.equal(plan.focus, 'D');
  assert.equal(plan.consolidate, null);
  assert.ok(plan.effort.length >= 2);
  for (const j of plan.effort) {
    const { objectiveId, posture, away } = c.told[rt.ext[j]];
    assert.deepEqual([objectiveId, posture, away], ['D', 'assault', 1], rt.ext[j]);
  }
  const stay = c.squads.filter(
    id =>
      !['us-s0', 'us-s1'].includes(id) && rt.idOf(id) !== plan.reserve && !plan.effort.includes(rt.idOf(id))
  );
  assert.ok(stay.length >= 2, 'those that hold the enemy: ' + stay);
  for (const id of stay) assert.ok(!c.told[id].away && c.told[id].objectiveId !== 'D', id);
  assert.deepEqual([plan.garrison[rt.idOf('us-s0')], plan.garrison[rt.idOf('us-s1')]], ['B', 'C']);
}
// Without the option they all stand where they are.
{
  const c = attack({ changes: { frontLine: true }, ways: { F: far, GE: far } });
  assert.equal(c.plan.consolidate, 'E');
  assert.equal(c.next.length, 0);
  assert.ok(Object.values(c.told).every(o => o.away === undefined));
}
// They commit: out of contact or in it, they keep going, until they are 100 m from D or meet the enemy who is there.
function going(where, contact) {
  const c = attack({
    ways: { F: far, GE: far },
    until: 95,
    reports: (t, { place, squads }) => {
      const D = place('D'),
        r = {
          x: D.x - where,
          z: D.z,
          contact: contact == null ? null : { x: D.x - contact, z: D.z, conf: 1 }
        };
      if (r.contact) r.contact.observedAt = t - 1;
      return t > 80 ? Object.fromEntries(squads.slice(2).map(id => [id, r])) : {};
    }
  });
  assert.equal(c.plan.focus, 'D');
  assert.ok(c.plan.effort.length >= 2);
  // Those that went. Others join the attack later and were never called away.
  const away = c.went.map(id => !!c.told[id].away);
  assert.ok(
    away.every(a => a === away[0]),
    where + ' ' + contact
  );
  return away[0];
}
const edge = battle(on).rt.objectives.get('D').r;
assert.equal(going(edge + 200), true, 'out of contact on the way');
assert.equal(going(edge + 200, edge + 150), true, 'an enemy on the way is not the one they came for');
assert.equal(going(edge + 200, edge + 50), false, 'this one is');
assert.equal(going(edge + 90), false, 'they are there');

// ---- where to ----------------------------------------------------------------------------------------------------------
const goes = how => attack(how).moves[0]?.match(/ go on to (.*)/)[1] || 'nowhere';
assert.equal(goes({ ways: { D: far, F: far, GE: far } }), 'nowhere', 'none within four minutes');
assert.match(goes({ ways: { D: far, GE: far } }), /^F: /, 'the one he can reach');
assert.equal(goes({ ways: { D: null, F: null, GE: null } }), 'nowhere', 'no way there');
// 900 m on foot is too long. By truck it is not, but one comes only for a squad near his base (B is 200 m behind
// them), and carries no second one.
const road = { walk: 900, drive: 60 };
assert.equal(goes({ ways: { D: road, F: far, GE: far } }), 'nowhere');
assert.equal(
  goes({ ways: { D: road, F: far, GE: far }, lifts: 1, base: 'B' }),
  'nowhere',
  'one squad alone does not go'
);
assert.equal(goes({ ways: { D: road, F: far, GE: far }, lifts: 2 }), 'nowhere', 'too far from his base');
assert.match(
  goes({ ways: { D: road, F: far, GE: far }, lifts: 2, base: 'B' }),
  /^D: 2 squads, about 110 s, 2 by truck, /
);
// One squad alone does not go to a place his men have seen empty either, where one would be enough by the numbers.
const empty = (t, { place }) => ({ 'us-s0': { x: place('D').x + 120, z: place('D').z, contact: null } });
assert.match(goes({ ways: { F: far, GE: far }, reports: empty }), /^D: .* about 1 \(seen 0 s ago\)/);
assert.equal(
  goes({ ways: { D: road, F: far, GE: far }, lifts: 1, base: 'B', reports: empty }),
  'nowhere',
  'one squad is no attack'
);
/* One group of the enemy seen at D, from far off, is about 12 men there: too many for the men he can send, also when it was seen
 * a minute ago. He goes to F, where nobody has looked. */
const seen =
  ago =>
  (t, { place }) =>
    t <= 80 - ago ? { 'us-s0': { contact: { ...xz(place('D')), conf: 1, observedAt: t - 1 } } } : {};
const xz = ({ x, z }) => ({ x, z });
for (const ago of [0, 60]) {
  assert.match(
    goes({ ways: { GE: far }, reports: seen(ago) }),
    /^F: .* about 7 \(not seen\)/,
    ago + ' s ago'
  );
  assert.equal(goes({ ways: { F: far, GE: far }, reports: seen(ago) }), 'nowhere', ago + ' s ago, and no F');
}

// Nor past an enemy he knows of, half way to D.
const halfWay = (t, { place }) => {
  const [e, d] = [place('E'), place('D')];
  return {
    'us-s0': { contact: { x: (e.x - 100 + d.x) / 2, z: (e.z + d.z) / 2, conf: 1, observedAt: t - 1 } }
  };
};
assert.equal(goes({ ways: { F: far, GE: far }, reports: halfWay }), 'nowhere');

// What he has ready stays ready when another turns out a little nearer, and gives way when that is much nearer.
function changesTo(walk) {
  const ways = { D: { walk: 200, drive: 40 }, F: { walk: 400, drive: 80 }, GE: far },
    c = attack({
      ways,
      until: 70,
      reports: t => {
        if (t > 40) ways.F = { walk, drive: 40 };
        return {};
      }
    });
  return c.next.map(s => s.match(/after E (\w+):/)[1]).join(' ');
}
assert.equal(changesTo(180), 'D');
assert.equal(changesTo(100), 'D F');

// A squad in distress has its own mission and stays. One that was told to hold for the recovery goes.
for (const [kind, stays] of [
  ['pinned', true],
  ['consolidationHold', false]
]) {
  let marked;
  const c = attack({
    ways: { F: far, GE: far },
    reports: (t, { rt, h, plan, squads }) => {
      if (t === 75) {
        marked = squads.slice(-2);
        const mission = {
          kind,
          course: 'defendObserve',
          at: t,
          until: t + 60,
          x: 0,
          z: 0,
          r: 20,
          lookX: 0,
          lookZ: 0
        };
        for (const id of marked) (plan.g2 ||= {})[rt.idOf(id)] = { ...mission };
      }
      return {};
    }
  });
  assert.equal(
    marked.some(id => c.went.includes(id)),
    !stays,
    kind + ': ' + c.went
  );
}

// He commits: when the next one fails at once he does not go on again within a minute.
{
  const c = attack({ ways: { GE: far }, until: 80 }),
    L = c.rt.ledgers[c.h],
    failed = t => ({ t, cost: 9, ground: 0, contact: 1, men: 1, threat: 1, power: 1e3 }),
    moves = () => c.traced.filter(s => /^next: .* failed: /.test(s)).length;
  assert.equal(c.plan.focus, 'D');
  L.culm.D = failed(81);
  L.brokeAt = -1e9;
  c.act(85);
  assert.equal(c.plan.consolidate, 'D');
  assert.equal(moves(), 1);
  for (let t = 90; t <= 145; t += 5) c.act(t);
  assert.equal(moves(), 2, 'and then he does');
}

// ---- the squad ---------------------------------------------------------------------------------------------------------
{
  const { rt } = battle(on),
    action = Tactics.tables[KIND.SQUAD].find(a => a.id === 'disengage'),
    i = rt.idOf('us-s2'),
    fight = { rt, i, t: rt.t, contact: true, inOrder: false };
  assert.ok(action.when({ ...fight, order: { away: 1 } }), 'called away, it breaks contact');
  assert.equal(action.why({ ...fight, order: { away: 1 } }), 'called-off');
  assert.ok(!action.when({ ...fight, order: {} }), 'an ordinary order does not do that');
  assert.ok(!action.when({ ...fight, order: { away: 1 }, inOrder: true }), 'once there it fights');
  assert.ok(!action.when({ ...fight, order: { away: 1 }, contact: false }), 'nor does one that meets nobody');
}
console.log('general next move: ok');
