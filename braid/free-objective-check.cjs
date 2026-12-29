'use strict';
/* freeObjective: an objective that nobody holds, and where the general believes no enemy, needs no attack, only somebody who is
 * there first. One squad goes and holds it while the main effort goes on, his reserve when his line can spare nobody. Without the
 * option everybody goes to one objective, and the others stay free until an enemy walks in. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort freeObjective'.split(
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
for (const missing of ['tankEffort', 'freeMarch', 'nextObjective', 'freeObjective'])
  for (const value of [false, undefined])
    assert.ok(!battle({ [missing]: value }).rt.flags.freeObjective, missing + ' is a prerequisite');

// ---- the general -------------------------------------------------------------------------------------------------
// One decision at a time on the reports given. A, B and C lie at x 120, 250 and 380 on z 250, and nobody holds any. His squads
// stand 150 m south of them at x 70, 160, 250, 340 (the reserve) and 430, and his first plan is B. `sent` is the last order each
// of them got.
function begin(changes) {
  const b = battle(changes),
    { rt } = b,
    h = rt.idOf('us-hq'),
    sent = new Map(),
    traced = [],
    { send, trace } = rt;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.set(rt.ext[to], `${d.posture} ${d.objectiveId}`);
    return send.apply(this, arguments);
  };
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  const at = { 'us-s0': 70, 'us-s1': 160, 'us-s2': 250, 'us-s3': 340, 'us-s4': 430 };
  function act(t, reports = {}) {
    rt.t = t;
    traced.length = 0;
    for (const j of rt.children[h]) {
      const more = reports[rt.ext[j]];
      if (!rt.i.alive[j] || more === null) continue;
      const order = rt.orders[j];
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 1,
          assignedAt: 0.1,
          order: order?.objectiveId || null,
          posture: order?.posture || 'defend',
          status: 'observe',
          size: 8,
          transit: 0,
          strength: 1,
          stress: 0,
          x: at[rt.ext[j]],
          z: 100,
          contact: null,
          ...more
        }
      });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  const names = list => list.map(j => rt.ext[j]).sort(),
    errands = () =>
      Object.fromEntries(Object.entries(rt.plans[h].errand || {}).map(([j, e]) => [rt.ext[j], e.id])),
    owned = (id, owner, t) => (rt.objBelief[h][id] = { owner, t });
  return { b, rt, h, sent, traced, act, names, errands, owned };
}
const enemy = (x, z, t, more) => ({ contact: { x, z, conf: 1, observedAt: t - 1 }, ...more });

// Before his squads have told him where they are nobody goes. Then the nearest one goes to the nearest, and his reserve to the
// other. They are to hold it, and no part of the attack. The rest go on to B.
{
  const { sent, traced, act, names, errands } = begin();
  let p = act(0.1, Object.fromEntries(['us-s0', 'us-s1', 'us-s2', 'us-s3', 'us-s4'].map(id => [id, null])));
  assert.deepEqual(errands(), {}, 'no report, no errand');
  assert.equal(p.effort.length, 4);
  p = act(2);
  assert.deepEqual(errands(), { 'us-s1': 'A', 'us-s3': 'C' });
  assert.deepEqual(names(p.effort), ['us-s0', 'us-s2', 'us-s4']);
  assert.deepEqual(Object.fromEntries(sent), {
    'us-s0': 'assault B',
    'us-s1': 'defend A',
    'us-s2': 'assault B',
    'us-s3': 'defend C',
    'us-s4': 'assault B'
  });
  assert.ok(p.reserveOut && traced.includes('reserve: free: nobody at C'));
  assert.ok(p.march === 'B' && !p.consolidate, 'the attack goes on as it was');
  // Decided once.
  act(4);
  assert.deepEqual(errands(), { 'us-s1': 'A', 'us-s3': 'C' });
  assert.ok(!traced.some(s => s.startsWith('errand')));
}
// Without the option all four go to B, and the reserve waits.
for (const value of [false, undefined]) {
  const { act, sent } = begin({ freeObjective: value });
  act(0.1);
  const p = act(2);
  assert.ok(!('errand' in p) && !p.reserveOut && p.effort.length === 4);
  assert.deepEqual([...sent.values()].sort(), [
    'assault B',
    'assault B',
    'assault B',
    'assault B',
    'defend null'
  ]);
}
// An attack keeps 60% of the line, two squads of three. So the third goes, and of two squads neither.
for (const [squads, gone] of [
  [3, { 'us-s2': 'A' }],
  [2, {}]
]) {
  const { act, names, errands } = begin({ squads, enemySquads: squads });
  act(0.1);
  assert.deepEqual(names(act(2).effort), ['us-s0', 'us-s1']);
  assert.deepEqual(errands(), gone);
}
// His only squad finishes its attack first. With renewedAttack it then goes on from one free objective to the next, and does not
// stay on the one it took: that one stays his while nobody comes for it. In contact it stays.
{
  const { act, errands, names, owned, sent } = begin({ squads: 1, enemySquads: 1, renewedAttack: true });
  act(0.1);
  let p = act(2);
  assert.ok(p.focus === 'B' && p.steps.length);
  assert.deepEqual([names(p.effort), errands()], [['us-s0'], {}]);
  owned('B', 'us', 60);
  act(60, { 'us-s0': enemy(250, 330, 60, { x: 250, z: 250 }) });
  assert.deepEqual(errands(), {}, 'in contact');
  for (const t of [62, 64]) {
    act(t, { 'us-s0': { x: 250, z: 250 } });
    assert.deepEqual([errands(), sent.get('us-s0')], [{ 'us-s0': 'A' }, 'defend A']);
  }
  owned('A', 'us', 120);
  act(120, { 'us-s0': { x: 120, z: 250 } });
  assert.deepEqual([errands(), sent.get('us-s0')], [{ 'us-s0': 'C' }, 'defend C']);
  owned('C', 'us', 180);
  p = act(180, { 'us-s0': { x: 380, z: 250 } });
  assert.deepEqual([errands(), p.steps], [{}, []], 'all his');
}
// Without renewedAttack it stays, and of two squads one stays with it or without: the other goes on.
{
  const { act, errands, owned } = begin({ squads: 1, enemySquads: 1 });
  act(0.1);
  act(2);
  owned('B', 'us', 60);
  for (const t of [62, 64]) {
    act(t, { 'us-s0': { x: 250, z: 250 } });
    assert.deepEqual(errands(), {});
  }
}
for (const renewedAttack of [true, false]) {
  const { act, errands, names, owned } = begin({ squads: 2, enemySquads: 2, renewedAttack });
  act(0.1);
  act(2);
  owned('B', 'us', 60);
  const p = act(60, { 'us-s0': { x: 250, z: 250 }, 'us-s1': { x: 250, z: 240 } });
  assert.deepEqual([names(p.effort), p.steps.length, errands()], [['us-s1'], 1, {}]);
  assert.deepEqual(Object.values(p.garrison), ['B']);
}
// Who does not go: a squad in contact (here with an enemy 90 m to its side), on a truck, or with under 30% of its men.
for (const [what, report] of [
  ['in contact', enemy(250, 90, 2)],
  ['riding', { transit: 0.5 }],
  ['spent', { strength: 0.2 }]
]) {
  const { act, errands } = begin();
  act(0.1);
  act(2, { 'us-s1': report });
  assert.ok(!('us-s1' in errands()), what);
}
// Where nobody goes while he attacks: to an objective of the enemy, or with an enemy reported within 50 m of its edge, or by a way
// within 40 m of one.
for (const [what, seen, id] of [
  ['an enemy near A', enemy(120, 320, 2, { x: 250 }), 'A'],
  ['an enemy on the way to C', enemy(358, 170, 2, { x: 250 }), 'C']
]) {
  const { act, errands } = begin();
  act(0.1);
  act(2, { 'us-s2': seen });
  assert.ok(!Object.values(errands()).includes(id), what);
  assert.equal(Object.keys(errands()).length, 1, what + ': the other is still free');
}
{
  const { act, errands, owned } = begin();
  act(0.1);
  owned('A', 'ge', 1);
  for (const t of [2, 90]) {
    const p = act(t);
    assert.ok(p.steps.length && !p.consolidate);
    assert.deepEqual(Object.values(errands()), ['C'], 'an objective of the enemy is no errand');
  }
}

// How it ends. The objective is his: the squad stays there.
{
  const { act, errands, owned, sent, rt, traced } = begin();
  act(0.1);
  act(2);
  owned('A', 'us', 90);
  const p = act(90, { 'us-s1': { x: 120, z: 245 } });
  assert.ok(
    !('us-s1' in errands()) && p.garrison[rt.idOf('us-s1')] === 'A' && sent.get('us-s1') === 'defend A'
  );
  assert.ok(traced.includes('errand: us-s1 at A: taken'));
}
// The enemy has it, or stands on it for 15 s with none of ours there: the squad holds its ground, and nobody goes again until one
// of his squads sees the place without an enemy.
for (const taken of [true, false]) {
  const { act, errands, owned, sent, traced } = begin();
  act(0.1);
  act(2);
  let t = 60;
  const near = more => ({ 'us-s1': { x: 125, z: 195, ...more } });
  if (taken) owned('A', 'ge', t);
  for (; t <= 80 && 'us-s1' in errands(); t += 5) act(t, near(enemy(120, 250, t)));
  assert.equal(t, taken ? 65 : 80, 'at once, or after 15 s');
  assert.ok(traced.includes('errand: us-s1 at A: the enemy was there first'));
  assert.equal(sent.get('us-s1'), 'defend null');
  if (taken) owned('A', 'neutral', t);
  // The sighting is old and nobody looks: he knows no more than before.
  for (t = 120; t <= 140; t += 10)
    act(t, { 'us-s0': { z: 0 }, 'us-s1': { z: 0 }, 'us-s2': { z: 0 }, 'us-s4': { z: 0 } });
  assert.ok(!Object.values(errands()).includes('A'), 'out of sight');
  act(150, near());
  assert.equal(errands()['us-s1'], 'A', 'seen without an enemy');
}
// B is his, and the main effort goes on to C. The squad on its way there goes on as before, to hold it.
{
  const { act, errands, names, owned, sent } = begin();
  act(0.1);
  act(2);
  owned('B', 'us', 60);
  const p = act(60);
  assert.ok(p.focus === 'C' && p.steps.length);
  assert.deepEqual(names(p.effort), ['us-s4']);
  assert.deepEqual(errands(), { 'us-s1': 'A', 'us-s3': 'C' });
  assert.equal(sent.get('us-s3'), 'defend C');
}

// ---- who holds what he took --------------------------------------------------------------------------------------
for (const renewedAttack of [false, true]) {
  const { act, names, owned, rt } = begin({ renewedAttack }),
    at = {
      'us-s0': { x: 215, z: 200 },
      'us-s1': { x: 120, z: 180 },
      'us-s2': { x: 250, z: 240 },
      'us-s3': { x: 380, z: 245 },
      'us-s4': { x: 300, z: 190 }
    };
  act(0.1);
  act(2);
  // B and C are his. The squads that stand on them stay there, also the one from the reserve. The others go on to A.
  owned('B', 'us', 50);
  owned('C', 'us', 50);
  let p = act(50, at);
  const holds = () => Object.fromEntries(Object.entries(p.garrison).map(([j, id]) => [rt.ext[j], id]));
  assert.equal(p.focus, 'A');
  assert.deepEqual(holds(), { 'us-s1': 'A', 'us-s2': 'B', 'us-s3': 'C' });
  assert.deepEqual(names(p.effort), ['us-s0', 'us-s4']);
  // A is his too, and he loses B. The squad that held it is the nearest to A of those with nothing to hold, so it goes there.
  // With renewedAttack he does not recover at A, which is his: they all go back for B.
  Object.assign(at, { 'us-s0': { x: 140, z: 220 }, 'us-s1': { x: 120, z: 240 } });
  owned('A', 'us', 80);
  act(80, at);
  owned('B', 'ge', 120);
  p = act(120, at);
  assert.deepEqual([p.focus, p.steps], renewedAttack ? ['B', ['B']] : ['A', []]);
  assert.deepEqual(holds(), { 'us-s1': 'A', 'us-s3': 'C' });
  assert.deepEqual(names(p.effort), renewedAttack ? ['us-s0', 'us-s2', 'us-s4'] : ['us-s2']);
}

// A dead errand holder cannot keep a living squad from taking over the objective.
{
  const { act, rt, h } = begin();
  act(0.1);
  act(2);
  const dead = rt.idOf('us-s1'),
    live = rt.idOf('us-s0'),
    other = rt.idOf('us-s2');
  rt.i.alive[dead] = 0;
  let P = rt.plans[h];
  P.steps = ['C', 'A'];
  P.step = 0;
  P.focus = 'C';
  P.effort = [live, other];
  P.garrison = { [dead]: 'C' };
  P.errand = { [dead]: { id: 'C', since: null } };
  P.held = [];
  P.committedAt = rt.t;
  P.threatAt = 0;
  P.consolidate = null;
  P.reserveOut = true;
  rt.objBelief[h].C = { owner: 'us', t: rt.t };
  rt.objBelief[h].A = { owner: 'neutral', t: rt.t };
  P = act(rt.t);
  assert.ok(
    Object.entries(P.garrison).some(([j, id]) => id === 'C' && rt.i.alive[j]),
    'a living squad replaces a dead holder'
  );
}

// ---- after a failed attack ---------------------------------------------------------------------------------------
// Three squads stopped in front of B, which he hears of no more than that. Until then he hears nothing of the fourth and of his
// reserve.
function stalled(changes) {
  const game = begin(changes),
    { act, errands, rt, h, owned } = game;
  act(0.1);
  owned('A', 'ge', 1);
  const front = t =>
    Object.fromEntries(
      ['us-s0', 'us-s1', 'us-s2'].map((id, k) => [
        id,
        { order: 'B', posture: 'assault', x: 230 + 20 * k, z: 190, ...enemy(250, 250, t) }
      ])
    );
  let t = 40;
  for (; t <= 130 && !rt.plans[h].consolidate; t += 2) act(t, { ...front(t), 'us-s3': null, 'us-s4': null });
  assert.ok(rt.plans[h].consolidate === 'B' && !Object.keys(errands()).length, 'stalled in front of B');
  return { ...game, front, t };
}
// The fourth stands 90 m from C, which nobody holds, and nobody shoots at it. He recovers, and it goes all the same (what Ivan saw
// on 2026-12-28: a squad out of contact beside a free objective).
for (const on of [true, false]) {
  const { act, errands, sent, rt, h, front, t } = stalled({ freeObjective: on });
  act(t, { ...front(t), 'us-s3': null, 'us-s4': { x: 380, z: 160 } });
  assert.equal(rt.plans[h].consolidate, 'B');
  assert.deepEqual(errands(), on ? { 'us-s4': 'C' } : {});
  assert.equal(sent.get('us-s4') === 'defend C', on);
}
// A is the enemy's, and he knows of nobody there. While he attacks nowhere one squad goes to look, here his reserve. It takes A, or
// it meets an enemy there, goes at once to C, which is his, and looks again after a minute. Nor does it go in the minute after the
// enemy took A.
for (const [met, taken] of [
  [false, 1],
  [true, 1],
  [false, 90]
]) {
  const { act, errands, sent, rt, h, owned, traced, front, t } = stalled(),
    look = (at, reserve) => act(at, { ...front(at), 'us-s3': { x: 130, ...reserve }, 'us-s4': null }),
    gone = () => traced.some(line => line.startsWith('errand'));
  let now = t;
  owned('A', 'ge', taken);
  owned('C', 'us', 1);
  if (taken > 1)
    for (; now < taken + 60; now += 5) {
      look(now);
      assert.ok(!gone(), 'he took it ' + (now - taken) + ' s ago');
    }
  look(now);
  assert.equal(rt.plans[h].consolidate, 'B');
  assert.deepEqual(errands(), { 'us-s3': 'A' });
  assert.equal(sent.get('us-s3'), 'defend A');
  look(now + 2, { z: 110 });
  assert.ok(errands()['us-s3'] === 'A' && !gone(), 'on its way');
  if (!met) owned('A', 'us', now + 5);
  look(now + 5, met ? { z: 140, ...enemy(120, 300, now + 5) } : { x: 120, z: 245 });
  assert.deepEqual(errands(), {});
  assert.ok(traced.includes('errand: us-s3 at A: ' + (met ? 'the enemy is still there' : 'taken')));
  assert.equal(sent.get('us-s3'), met ? 'defend C' : 'defend A');
  if (!met) continue;
  for (const at of [10, 35, 60]) {
    look(now + at, { z: 140 });
    assert.ok(!gone(), 'not again after ' + (at - 5) + ' s');
  }
  look(now + 65, { z: 140 });
  assert.deepEqual(errands(), { 'us-s3': 'A' }, 'a minute later');
}
// With an enemy known there nobody goes, though his reserve stands as near. Nor to one that is his already.
for (const his of [false, true]) {
  const { act, errands, owned, front, t } = stalled();
  if (his) owned('C', 'us', t);
  act(t, { ...front(t), 'us-s3': { x: 130 }, 'us-s4': { x: 60, z: 200, ...enemy(120, 320, t) } });
  assert.deepEqual(errands(), his ? {} : { 'us-s3': 'C' });
}

// Nor to B while he recovers there, though nobody reports an enemy on it any more: when to go in again is decided there.
{
  const { act, errands, owned, rt, h, t } = stalled(),
    front = { order: 'B', posture: 'defend', z: 160 };
  owned('A', 'us', t);
  owned('C', 'us', t);
  act(t + 2, { 'us-s0': { ...front, x: 230 }, 'us-s1': { ...front, x: 250 }, 'us-s2': { ...front, x: 270 } });
  assert.equal(rt.plans[h].consolidate, 'B');
  assert.deepEqual(errands(), {});
}

// ---- the battle --------------------------------------------------------------------------------------------------
// It is worth an objective in the first three minutes on this map.
{
  const held = [true, false].map(on => {
    const b = battle({ freeObjective: on });
    while (b.time < 180) b.step();
    return b.objectives.filter(o => o.owner !== 'neutral').length;
  });
  assert.ok(held[0] > held[1], 'objectives taken in 3 min: ' + held.join(' and '));
}
console.log(
  'Free objective: flag chain, who goes and who stays, the reserve, known enemies, the ways it ends, going again, who holds what he took, a recovery and the time gained passed'
);
