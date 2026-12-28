'use strict';
/* tankEffort: the general sends his tanks where his main effort goes: to its line until it steps off, then to its objective, and
 * they stay at the one he recovers at. Without the option, a general or an objective of his, they choose for themselves, and for
 * a minute where there was no way for them. Without tanks the option changes nothing. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort'.split(
    ' '
  );
const battle = changes =>
  createBattle({
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    armor: 2,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
for (const missing of ['freeMarch', 'approachBarrage', 'coordinatedAssault', 'tankEffort'])
  for (const value of [false, undefined])
    assert.ok(!battle({ [missing]: value }).rt.flags.tankEffort, missing + ' is a prerequisite');

// ---- the general: where his tanks belong, decided with the rest of his plan ----------------------------------------
function review(b, t, change) {
  const { rt } = b,
    h = rt.idOf('us-hq');
  rt.t = t;
  change?.(rt.plans[h]);
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
  return rt.plans[h];
}
const at = id => createBattle({ scenario: 'meeting', seed: 4 }).objectives.find(o => o.id === id);
{
  // Straight to an open objective: his tanks as well. Off or absent, nothing of it is on the plan.
  const p = review(battle(), 0.1);
  assert.deepEqual(p.tanks, { id: p.focus, x: at(p.focus).x, z: at(p.focus).z });
  for (const off of [false, undefined]) assert.ok(!('tanks' in review(battle({ tankEffort: off }), 0.1)));
}
{
  // A defended position: they form up with the squads, inside the area of the line, and go on at the step-off.
  const b = battle({ scenario: 'defense' }),
    p = review(b, 0.1),
    w = p.wave;
  assert.deepEqual(p.tanks, { id: 'line ' + p.focus, x: w.x, z: w.z, near: w.r / 2 });
  for (const [step, there] of [
    [30, 'line ' + p.focus],
    [10, p.focus]
  ])
    assert.equal(review(b, 20, q => (q.wave.step = step)).tanks.id, there, 'step-off at ' + step);
}

// ---- the tanks -----------------------------------------------------------------------------------------------------
// Only their own tick, from the start line, with the order given by hand.
function drive(b, seconds, tanks) {
  const { rt, armor } = b;
  for (const id of ['us-hq', 'ge-hq']) if (rt.plans[rt.idOf(id)]) rt.plans[rt.idOf(id)].tanks = tanks;
  for (let i = 0; i < seconds * 10; i++) armor.step((armor.now = (armor.now || 0) + 0.1));
  return armor.tanks;
}
const goals = (b, side) => b.armor.tanks.filter(k => k.side === side).map(k => k.goal.id);
{
  const b = battle({ tankEffort: undefined }),
    own = goals(drive(b, 4) && b, 0),
    other = b.objectives.find(o => !own.includes(o.id));
  // Sent to an objective neither of them would have taken: both go, and again when he changes his mind.
  const c = battle();
  drive(c, 4, { id: other.id, x: other.x, z: other.z });
  assert.deepEqual(goals(c, 0), [other.id, other.id], 'on their own they went to ' + own);
  drive(c, 4, { id: 'line B', x: 250, z: 120, near: 12 });
  assert.deepEqual(goals(c, 0), ['line B', 'line B']);
  assert.ok(c.armor.tanks.every(k => k.goal.near === 12));
  // The order taken back: no longer to the line, each by itself to an objective.
  drive(c, 4, null);
  assert.ok(goals(c, 0).every(id => 'ABC'.includes(id)));
  // No objective of his from the start, or nobody left to send them: as on their own.
  const none = battle(),
    dead = battle();
  drive(none, 4, null);
  assert.deepEqual(goals(none, 0), own);
  dead.rt.i.alive[dead.rt.idOf('us-hq')] = 0;
  drive(dead, 4, { id: other.id, x: other.x, z: other.z });
  assert.deepEqual(goals(dead, 0), own);
  assert.deepEqual(goals(dead, 1), [other.id, other.id], 'the other general still sends his');
}
{
  // No way there for a tank: it finds another objective, and tries again after a minute.
  const b = battle(),
    to = { id: 'nowhere', x: -400, z: -400 };
  drive(b, 8, to);
  const shut = b.armor.tanks.filter(k => k.shut.nowhere > b.armor.now);
  assert.ok(shut.length > 0);
  assert.ok(shut.every(k => k.goal && k.goal.id !== 'nowhere'));
}
{
  // Without tanks there is nobody to send: the battle is the same, man for man.
  const [a, b] = [true, undefined].map(on => battle({ armor: undefined, tankEffort: on }));
  for (const q of [a, b]) while (q.time < 60) q.step();
  assert.deepEqual(...[a, b].map(q => q.bodyList().map(m => [m.id, m.x, m.z, m.hp, m.ammo])));
}
console.log(
  'Tank effort: flag chain, objective, line and step-off, orders followed and changed, no order, no general, no way and no tanks passed'
);
