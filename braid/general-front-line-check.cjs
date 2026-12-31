'use strict';
/* frontLine (specs/019-general-front-line): the general works out his front line from the map and from whose he believes each
 * objective is. One squad holds each quiet objective on it, nobody those behind it, and every other squad that can get there
 * joins the attack. Without the option, or where he has no rear, nothing changes. */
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
assert.ok(battle({ frontLine: true }).rt.flags.frontLine);
for (const value of [false, undefined, 1, 'on'])
  assert.ok(!battle({ frontLine: value }).rt.flags.frontLine, 'off unless it is asked for');
for (const missing of ['renewedAttack', 'axisLedger'])
  assert.ok(
    !battle({ frontLine: true, [missing]: false }).rt.flags.frontLine,
    missing + ' is a prerequisite'
  );

/* One decision at a time on the reports given. On Twin Valleys his base (US) is in the south, A and C lie before it left and
 * right, B and E in the middle, D and F before the enemy's base (GE). `his` are those he believes his, the rest the enemy's.
 * `at`: where each squad says it is, an objective or [x, z]. Squads that no test puts anywhere stand on B. */
function begin(his, at = {}, changes = { frontLine: true }) {
  const b = battle(changes),
    { rt } = b,
    h = rt.idOf('us-hq'),
    traced = [],
    { trace } = rt;
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  const c = { b, rt, h, traced, his, at };
  c.act = (t, reports = {}) => {
    rt.t = t;
    for (const o of rt.objectives.values())
      rt.objBelief[h][o.id] = { owner: c.his.includes(o.id) ? 'us' : 'ge', t: Math.min(t, 1) };
    for (const j of rt.children[h]) {
      const id = rt.ext[j],
        order = rt.orders[j],
        where = c.at[id] || 'B',
        [x, z] = Array.isArray(where) ? where : [rt.objectives.get(where).x, rt.objectives.get(where).z];
      if (!rt.i.alive[j]) continue;
      rt.f.x[j] = x;
      rt.f.z[j] = z;
      const data = {
        sentAt: t - 1,
        assignedAt: 0.1,
        order: order?.objectiveId || null,
        posture: order?.posture || 'defend',
        status: 'bound',
        size: 8,
        transit: 0,
        strength: 1,
        stress: 0,
        x,
        z,
        contact: null,
        ...(reports[id] || {})
      };
      rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  };
  c.names = list => list.map(j => rt.ext[+j]).sort();
  c.guards = p => Object.fromEntries(Object.entries(p.garrison).map(([j, id]) => [rt.ext[j], id]));
  c.near = (id, dx = 0, dz = 0) => [rt.objectives.get(id).x + dx, rt.objectives.get(id).z + dz];
  return c;
}
const met = ([x, z], t) => ({ contact: { x, z, conf: 1, observedAt: t - 1 } });

// ---- the line ----------------------------------------------------------------------------------------------------------
for (const [his, line, why] of [
  [['US'], [], 'his base alone: his fresh squads come in there'],
  [['US', 'A', 'C'], ['A', 'C'], 'at the start each faces the enemy across the valley'],
  [['US', 'A', 'B', 'C'], ['B', 'C'], 'B lies between A and all that is left'],
  [['US', 'A', 'B', 'C', 'E'], ['B', 'E'], 'and E between C and all that is left'],
  [['US', 'A', 'B', 'C', 'D', 'E'], ['D', 'E'], 'the line moves on']
]) {
  const c = begin(his);
  assert.deepEqual([...c.act(5).line].sort(), line, why);
}
// An enemy reported at one behind the line puts it on the line again.
{
  const c = begin(['US', 'A', 'B', 'C']);
  const p = c.act(5, { 'us-s0': met(c.near('A', 20), 5) });
  assert.deepEqual([...p.line].sort(), ['A', 'B', 'C']);
}

// One row of objectives, and neither base is one: he has no rear, and nothing changes for him.
for (const his of [[], ['A'], ['A', 'B'], ['B', 'C'], ['A', 'B', 'C']]) {
  const c = begin(his, {}, { frontLine: true, scenario: 'meeting', squads: 5, enemySquads: 5 });
  assert.ok(!c.act(5).line, his.join(' '));
  assert.ok(!c.traced.some(s => s.startsWith('line')), c.traced.join('\n'));
}

// ---- the guards --------------------------------------------------------------------------------------------------------
const spread = { 'us-s0': 'A', 'us-s1': 'A', 'us-s2': 'C', 'us-s4': 'C' };
const posted = (c, more) => {
  const p = c.act(5),
    kid = id => c.rt.idOf(id);
  p.errand = Object.create(null);
  for (const j in p.garrison) delete p.garrison[j];
  for (const [id, o] of Object.entries(more)) {
    p.garrison[kid(id)] = o;
    if (p.effort.includes(kid(id))) p.effort.splice(p.effort.indexOf(kid(id)), 1);
  }
  return p;
};
// A is behind the line: both its squads are free, and in the attack. Of two at quiet C one stays, the nearer.
{
  const c = begin(['US', 'A', 'B', 'C'], spread);
  posted(c, { 'us-s0': 'A', 'us-s1': 'A', 'us-s2': 'C', 'us-s4': 'C' });
  c.at['us-s4'] = c.near('C', 30);
  c.traced.length = 0;
  const p = c.act(10),
    guards = c.guards(p);
  assert.ok(!Object.values(guards).includes('A'), JSON.stringify(guards));
  assert.deepEqual([guards['us-s2'], guards['us-s4']], ['C', undefined]);
  for (const s of [
    'line: us-s0 is free of A: it is behind the line',
    'line: us-s4 is free of C: us-s2 holds it'
  ])
    assert.ok(c.traced.includes(s), s + '\n' + c.traced.join('\n'));
  if (p.steps.length)
    for (const id of ['us-s0', 'us-s1', 'us-s4'])
      assert.ok(c.names(p.effort).includes(id), id + ' joins the attack');
}
// With an enemy reported at C both stay.
{
  const c = begin(['US', 'A', 'B', 'C'], spread);
  posted(c, { 'us-s2': 'C', 'us-s4': 'C' });
  const guards = c.guards(c.act(10, { 'us-s2': met(c.near('C', 40), 10) }));
  assert.deepEqual([guards['us-s2'], guards['us-s4']], ['C', 'C']);
}
// C has nobody. The nearest squad that is free goes and holds it: not from the attack, from a fight, or off a truck.
function sent(reports, busy = []) {
  const c = begin(['US', 'A', 'B', 'C'], { 'us-s0': 'US', 'us-s1': 'US' }),
    [x, z] = c.near('C', 0, -60),
    p = posted(c, { 'us-s5': 'B' });
  p.effort = c.rt.children[c.h].filter(
    j => !['us-s0', 'us-s1', ...busy].includes(c.rt.ext[j]) && j !== p.reserve
  );
  for (const id of busy) p.effort.push(c.rt.idOf(id));
  c.traced.length = 0;
  c.act(10, { 'us-s0': { x, z, ...reports?.(x, z) } });
  return c.traced.filter(s => / holds /.test(s)).map(s => s.replace(/ \(.*/, ''));
}
assert.deepEqual(sent(), ['line: us-s0 holds C'], 'the nearest, and nobody goes to A');
assert.deepEqual(
  sent(() => ({ transit: 1 })),
  ['line: us-s1 holds C']
);
assert.deepEqual(
  sent((x, z) => met([x, z - 120], 10)),
  ['line: us-s1 holds C']
);
assert.deepEqual(sent(null, ['us-s0']), ['line: us-s1 holds C']);

// ---- the attack --------------------------------------------------------------------------------------------------------
// He attacks E from B. A squad at his base has no walk to E that anybody reported. He has a map, so it joins, unless an enemy he
// knows of is beside its way. Without the option it stays out, and so it does when it is in a fight.
function joins(changes, more) {
  const c = begin(['US', 'A', 'B', 'C'], { 'us-s0': 'US', 'us-s1': 'C' }, changes),
    s0 = c.rt.idOf('us-s0'),
    out = p => p.effort.includes(s0) && p.effort.splice(p.effort.indexOf(s0), 1);
  out(posted(c, { 'us-s1': 'C', 'us-s5': 'B' }));
  let p;
  for (let t = 10; t <= 20; t += 5) {
    if (p) out(p);
    p = c.act(t, more?.(c, t));
  }
  return [p.focus, c.guards(p)['us-s0'] || (p.effort.includes(s0) ? 'attack' : 'out')];
}
assert.deepEqual(joins({ frontLine: true }), ['E', 'attack']);
assert.equal(joins({})[1], 'out');
const seenAt = (id, dx, dz) => (c, t) => ({ 'us-s2': met(c.near(id, dx, dz), t) });
assert.equal(joins({ frontLine: true }, seenAt('E', -76, -250))[1], 'out', 'an enemy half way there');
assert.deepEqual(
  joins({ frontLine: true }, seenAt('E', 0, 0)),
  ['E', 'attack'],
  'one at E is what they come for'
);

// An attack has failed when it loses too many men for the ground it gains. Of 40 men that is 3 in a minute, no longer 2; of 16 it
// is still 2. And when half of its squads are in distress: two of five no longer end it, three do.
function fails(changes, { lost = 0, distressed = 0, squads = 5 }) {
  const c = begin(['US', 'A', 'B', 'C'], { 'us-s1': 'C' }, changes),
    p0 = posted(c, { 'us-s1': 'C', 'us-s0': 'B' }),
    attack = c.rt.children[c.h]
      .filter(j => !['us-s0', 'us-s1'].includes(c.rt.ext[j]) && j !== p0.reserve)
      .slice(0, squads);
  let p;
  for (const j of attack) c.at[c.rt.ext[j]] = c.near('E', -100, 0);
  for (let t = 10; t <= 80; t += 5) {
    const reports = {};
    attack.forEach((j, k) => {
      const pinned = k < distressed && t >= 40;
      reports[c.rt.ext[j]] = {
        order: 'E',
        posture: 'assault',
        size: 8 - (k < lost && t >= 75 ? 1 : 0),
        stress: pinned ? 0.6 : 0.1,
        ...met(c.near('E'), t)
      };
    });
    for (const id of ['us-s0', 'us-s1']) reports[id] = {};
    p = c.act(t, reports);
  }
  return c.traced.filter(s => /^axis: culminated at E/.test(s)).map(s => s.replace(/.* E: /, ''));
}
for (const [how, with_, without] of [
  [{ lost: 2 }, [], ['2 men for 0 m in 60 s']],
  [{ lost: 3 }, ['3 men for 0 m in 60 s'], ['3 men for 0 m in 60 s']],
  [{ lost: 2, squads: 2 }, ['2 men for 0 m in 60 s'], ['2 men for 0 m in 60 s']],
  [{ distressed: 2 }, [], ['2 squads in distress']],
  [{ distressed: 3 }, ['3 squads in distress'], ['3 squads in distress']]
]) {
  assert.deepEqual(fails({ frontLine: true }, how), with_, JSON.stringify(how));
  assert.deepEqual(fails({}, how), without, JSON.stringify(how) + ' without the option');
}
console.log('general front line: ok');
