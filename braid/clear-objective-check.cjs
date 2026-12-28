'use strict';
/* clearObjective: an attack that has got onto an objective finishes it. The squad there goes for the enemy it knows of and
 * then looks the rest over, instead of settling down to hold ground the enemy still holds, and its general does not call
 * off an attack that stands on its objective because it gains no more ground, or because the enemy is all round it. Losses
 * still end it. Without the option nothing changes. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const { TASK } = Tactics;
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective'.split(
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
for (const missing of ['nextObjective', 'resumedAssault', 'contactAssault', 'haltedCourse', 'clearObjective'])
  for (const value of [false, undefined])
    assert.ok(!battle({ [missing]: value }).rt.flags.clearObjective, missing + ' is a prerequisite');

// ---- the general -------------------------------------------------------------------------------------------------
// He steps off for B (250, 250, 34 m) at 5 s and hears from every squad each second. `change` places them.
function attack(on, change, until = 120) {
  const b = battle({ clearObjective: on }),
    rt = b.rt,
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice();
  let began = null;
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
          z: 120,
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
      if (t > 8 && k >= 0) {
        data.z = 200 + k;
        data.contact = { x: 250, z: 262, conf: 1, observedAt: t - 0.5 };
      }
      if (change(data, k, t) !== false) rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    const p = rt.plans[h];
    if (t > 8 && (p.wave?.stopped != null || !p.steps.length || p.focus !== 'B')) return { t, p, rt, h };
  }
  return null;
}
const stands = (d, k, t) => t > 8 && k === 0 && (d.z = 232);
// One squad stands on the objective. A minute without ground gained is no failed attack there, and is one at its edge.
assert.equal(attack(true, stands), null);
assert.ok(attack(false, stands).t < 80, 'without the option the ledger ends it');
assert.ok(attack(true, (d, k, t) => t > 8 && k === 0 && (d.z = 215)).t < 80, 'the edge is not the objective');
// Nor is a squad that is not heard from, or one that goes back, while another stands on it.
for (const gone of [
  (d, k, t) => (stands(d, k, t), !(t > 20 && k === 2)),
  (d, k, t) => (stands(d, k, t), void (t > 20 && k === 2 && (d.status = 'withdraw')))
]) {
  assert.equal(attack(true, gone, 50), null);
  assert.ok(attack(false, gone, 50).t < 40);
}
// The enemy on three sides of it: surrounded in the open, and at work on the objective.
for (const [z, on, taken] of [
  [232, true, false],
  [232, false, true],
  [205, true, true]
]) {
  const b = battle({ clearObjective: on }),
    rt = b.rt,
    h = rt.idOf('us-hq'),
    P = rt.plans[h],
    line = P.effort.slice(),
    round = [
      [0, 25],
      [22, -12],
      [-22, -12],
      [0, 28]
    ];
  let mission = false;
  for (let t = 1; t <= 45; t++) {
    rt.t = t;
    for (const j of line) {
      const k = line.indexOf(j),
        [dx, dz] = round[k];
      rt.orders[j] = { objectiveId: 'B', x: 250, z: 250, r: 34, posture: 'assault' };
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 0.5,
          assignedAt: 0.1,
          order: 'B',
          posture: 'assault',
          status: 'clear',
          transit: 0,
          size: 8,
          strength: 1,
          stress: 0.2,
          x: 250,
          z: k ? 140 : z,
          contact: { x: 250 + dx, z: z + dz, conf: 1, observedAt: t - 0.5 }
        }
      });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    mission ||= !!rt.plans[h].g2?.[line[0]];
  }
  assert.equal(mission, taken, 'at ' + z + (on ? '' : ' without the option'));
}
// What the attack costs ends it: the main effort is spent.
{
  const spent = attack(true, (d, k, t) => (stands(d, k, t), void (t > 60 && (d.strength = 0.35))));
  assert.ok(spent.t > 60 && spent.t < 70);
}

// ---- the squad ---------------------------------------------------------------------------------------------------
const table = id => Tactics.tables[KIND.SQUAD].find(a => a.id === id);
function squad(on, order = {}, at = [250, 226]) {
  const b = battle({ clearObjective: on }),
    rt = b.rt,
    j = rt.children[rt.idOf('us-hq')][0],
    men = rt.children[j].slice();
  b.step();
  men.forEach((m, n) => ([rt.f.x[m], rt.f.z[m]] = [at[0] + 3 * (n - 3.5), at[1]]));
  [rt.f.x[j], rt.f.z[j]] = at;
  const o = rt.objectives.get('B');
  rt.orders[j] = { objectiveId: 'B', x: o.x, z: o.z, r: o.r, posture: 'assault', ...order };
  const sent = [];
  rt.send = (from, to, kind, d) => void (kind === 'directive' && sent.push([to, d]));
  function think(t = rt.t) {
    rt.t = t;
    sent.length = 0;
    const c = Tactics.context(rt, j),
      clear = table('clear');
    if (!clear.when(c)) return null;
    clear.run(c);
    return { why: clear.why(c), score: clear.score(c), tasks: sent.map(s => s[1]), to: sent.map(s => s[0]) };
  }
  const knows = (x, z) => rt.upsertTrack(j, 900, x, z, 0, 0, 1, 1, rt.t);
  return { b, rt, j, o, men, think, knows };
}
const mean = tasks => ({
  x: tasks.reduce((s, d) => s + d.boundX, 0) / tasks.length,
  z: tasks.reduce((s, d) => s + d.boundZ, 0) / tasks.length
});
const open = b => !b.terrain.buildingAt(250, 250);
// A man of his known on the objective: both teams go for him, by rushes, and nobody waits for the other to fire first.
{
  const s = squad(true);
  assert.ok(open(s.b));
  s.knows(256, 262);
  const go = s.think(s.rt.t);
  assert.equal(go.why, 'clear-objective');
  assert.ok(go.score > 1.26, 'above any bound');
  assert.deepEqual(new Set(go.to), new Set(s.men));
  assert.ok(go.tasks.every(d => d.roleCode === TASK.bound && d.rush === 1 && d.close === 1));
  const m = mean(go.tasks);
  assert.ok(Math.hypot(m.x - 256, m.z - 262) < 3, 'the middle of the two teams is the enemy');
  // The nearest first.
  s.knows(251, 240);
  const near = mean(s.think().tasks);
  assert.ok(Math.hypot(near.x - 251, near.z - 240) < 3);
}
// Nobody known there: it looks the objective over, all of it, and starts again while the order says it is not taken.
{
  const s = squad(true),
    places = new Set();
  for (let n = 0; n < 40; n++) {
    const go = s.think(s.rt.t + 1);
    if (go.why !== 'clear-objective') {
      // A house on the way: looked into, it is done with.
      const id = go.tasks[0].bld;
      assert.ok(id != null);
      (s.rt.housesChecked ||= {})['0:' + id] = s.rt.t;
      continue;
    }
    assert.ok(go.tasks.every(d => d.rush === 0));
    const p = mean(go.tasks);
    assert.ok(Math.hypot(p.x - 250, p.z - 250) <= 34);
    places.add(Math.round(p.x / 4) + ',' + Math.round(p.z / 4));
    s.men.forEach((m, k) => ([s.rt.f.x[m], s.rt.f.z[m]] = [p.x + 0.5 * k, p.z]));
    [s.rt.f.x[s.j], s.rt.f.z[s.j]] = [p.x, p.z];
  }
  assert.ok(places.size >= 7, places.size + ' places looked at');
}
// An enemy he heard of where his men stand and see nobody is not there any more.
{
  const s = squad(true);
  s.knows(250, 227);
  assert.ok(s.think().tasks.every(d => d.rush === 0));
}
// A man in a house: the drill for a house, whichever house on the objective it is.
{
  const b = battle(),
    house = b.terrain.features.find(
      f => f.type === 'building' && f.doors?.length && Math.hypot(f.x - 250, f.z - 250) < 30
    );
  if (house) {
    const s = squad(true, {}, [house.x, house.z - 14]);
    s.knows(house.x, house.z);
    assert.ok(s.think().tasks.every(d => d.roleCode === TASK.clear && d.bld != null));
  }
}
// Not without the option, not on another order, and not from beside the objective.
for (const [on, order, at] of [
  [false, {}, undefined],
  [true, { posture: 'defend' }, undefined],
  [true, { observe: 1 }, undefined],
  [true, { objectiveId: null }, undefined],
  [true, {}, [250, 205]]
]) {
  const s = squad(on, order, at);
  s.knows(256, 262);
  const go = s.think();
  assert.ok(!go || go.why !== 'clear-objective');
}

// ---- the man -----------------------------------------------------------------------------------------------------
{
  const s = squad(true),
    act = id => Tactics.tables[KIND.SOLDIER].find(a => a.id === id),
    man = s.men[2];
  s.rt.upsertTrack(man, 900, 256, 262, 0, 0, 1, 0, s.rt.t);
  for (const [close, hot, covers] of [
    [1, 0, false],
    [1, 1, true],
    [0, 0, true]
  ]) {
    s.rt.tasks[man] = {
      x: 250,
      z: 250,
      r: 34,
      dx: 0,
      dz: 1,
      posture: 'assault',
      roleCode: TASK.bound,
      boundX: 256,
      boundZ: 262,
      rush: 1,
      close
    };
    s.rt.i.underFire[man] = hot;
    const c = Tactics.context(s.rt, man);
    assert.equal(act('cover').score(c) > 0, covers);
    if (hot) continue;
    // No shot from the other team yet: a rush by bounds waits for one, and going in does not.
    s.rt.i.move[man] = 0;
    act('bound').run(c);
    assert.equal(!!s.rt.i.move[man], !!close);
  }
}
console.log(
  'Clear objective: flag chain, attack standing on its goal, missing and leaving squads, encirclement, cost, nearest enemy, search, houses and going in passed'
);
