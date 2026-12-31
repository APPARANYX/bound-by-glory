'use strict';
/* regroup and saveObjective (specs/018-general-regroup): the general reckons the enemy at an objective from what the men of his
 * squads have seen, and breaks off an attack that has far fewer men than that when they can do more together or elsewhere: they
 * gather out of sight and go in at once. And an objective of his that the enemy comes for with more men gets the nearest squad that can be spared. Without the
 * options nothing changes. */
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
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
for (const option of ['regroup', 'saveObjective']) {
  assert.ok(battle({ [option]: true }).rt.flags[option]);
  for (const value of [false, undefined, 1, 'on'])
    assert.ok(!battle({ [option]: value }).rt.flags[option], option + ' is off unless it is asked for');
  for (const missing of ['renewedAttack', 'axisLedger'])
    assert.ok(!battle({ [option]: true, [missing]: false }).rt.flags[option], missing + ' is a prerequisite');
}

// ---- the squad's report ------------------------------------------------------------------------------------------------
// One squad of eight that has seen nobody, and then what each test gives its men to remember.
function told(tracks, changes = { regroup: true }) {
  const { rt } = battle(changes),
    squad = rt.idOf('us-s2'),
    men = rt.children[squad],
    sent = [];
  rt.t = 50;
  for (const j of men) for (let q = j * 8; q < j * 8 + 8; q++) rt.tr.sub[q] = -1;
  const used = {};
  for (const [man, x, z, age = 1, src = 0] of tracks) {
    const q = men[man] * 8 + (used[man] = (used[man] ?? -1) + 1);
    rt.tr.sub[q] = 1000 + q;
    rt.tr.src[q] = src;
    rt.tr.conf[q] = 1;
    rt.tr.seen[q] = 50 - age;
    rt.tr.x[q] = x;
    rt.tr.z[q] = z;
  }
  const { send } = rt;
  rt.send = function (from, to, kind, d) {
    if (from === squad && kind === 'sitrep') sent.push(d);
    return send.apply(this, arguments);
  };
  rt.f.sitrepAt[squad] = 0;
  rt.think(squad);
  assert.equal(sent.length, 1);
  return { d: sent[0], rt, squad, men };
}
assert.deepEqual(told([]).d.enemies, [], 'nobody seen');
assert.deepEqual(
  told([
    [0, 300, 200],
    [1, 301, 201], // the same man, seen by another
    [2, 306, 200],
    [3, 340, 200]
  ]).d.enemies,
  [
    { x: 300, z: 200, n: 2 },
    { x: 340, z: 200, n: 1 }
  ]
);
assert.deepEqual(
  told([
    [0, 300, 200, 11], // too long ago
    [1, 320, 200, 1, 1], // told
    [2, 340, 200, 1, 2] // heard
  ]).d.enemies,
  []
);
for (const changes of [{}, { regroup: false, saveObjective: false }])
  assert.ok(!('enemies' in told([[0, 300, 200]], changes).d), 'without the options the report is as it was');
assert.equal(told([[0, 300, 200]], { saveObjective: true }).d.enemies[0].n, 1);

// ---- the general -------------------------------------------------------------------------------------------------------
// One decision at a time on the reports given. A, B and C lie at x 120, 250 and 380 on z 250. He attacks B with four squads of
// eight, and they stand 60 m short of it unless a test puts them elsewhere. `n` enemies are seen on it.
function begin(changes) {
  const b = battle(changes),
    { rt } = b,
    h = rt.idOf('us-hq'),
    sent = new Map(),
    traced = [],
    { send, trace } = rt;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.set(rt.ext[to], d);
    return send.apply(this, arguments);
  };
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(`${action}: ${why}`);
    return trace.apply(this, arguments);
  };
  const at = { 'us-s0': 220, 'us-s1': 240, 'us-s2': 260, 'us-s4': 280, 'us-s3': 340 };
  // The enemy has just taken A and C, so nobody is free to walk in there, but for what a test makes `his`.
  const his = new Set();
  function act(t, all = {}, reports = {}) {
    rt.t = t;
    for (const id of ['A', 'C']) rt.objBelief[h][id] = { owner: his.has(id) ? 'us' : 'ge', t };
    for (const j of rt.children[h]) {
      const id = rt.ext[j],
        order = rt.orders[j];
      if (!rt.i.alive[j]) continue;
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 1,
          assignedAt: 0.1,
          order: order?.objectiveId || null,
          posture: order?.posture || 'defend',
          status: 'bound',
          size: 8,
          transit: 0,
          strength: 1,
          stress: 0,
          x: at[id],
          z: id === 'us-s3' ? 60 : 160,
          contact: null,
          enemies: [],
          ...all,
          ...(reports[id] || {})
        }
      });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  const names = list => list.map(j => rt.ext[j]).sort();
  return { b, rt, h, sent, traced, act, names, his };
}
const facing = (t, n, more) => ({
  contact: { x: 250, z: 250, conf: 1, observedAt: t - 1 },
  enemies: [{ x: 250, z: 250, n }],
  ...more
});
// From t 2 on, a decision every 2 s with the same picture.
function until(c, end, all, reports, from = 2) {
  let p;
  for (let t = from; t <= end; t += 2) p = c.act(t, all(t), reports?.(t));
  return p;
}
const LINE = ['us-s0', 'us-s1', 'us-s2', 'us-s4'];

// Three squads stand at B with 27 seen, 16 men against 32. The fourth, of `behind` men, is on its way, 160 m from it.
const short = (t, behind, n = 27, c = null) => [
  facing(t, n, { enemies: n ? [{ x: 245, z: 250, n }] : [] }),
  {
    'us-s0': { size: 5 },
    'us-s1': { size: 5 },
    'us-s2': { size: 6 },
    'us-s4': { x: 280, z: 90, size: behind, enemies: [], contact: null },
    'us-s3': { enemies: c == null ? [] : [{ x: 380, z: 250, n: c }], contact: null }
  }
];
const attack = (c, end, make, from = 2) => {
  let p;
  for (let t = from; t <= end; t += 2) p = c.act(t, ...make(t));
  return p;
};
// With 32 behind they are 48 together, one and a half times his: he breaks off, and all four gather out of sight and out of reach.
{
  const c = begin({ regroup: true });
  let p = attack(c, 10, t => short(t, 32));
  assert.deepEqual([p.focus, p.consolidate, c.names(p.effort)], ['B', null, LINE], 'not before 10 s');
  p = attack(c, 14, t => short(t, 32), 12);
  assert.equal(p.consolidate, 'B', c.traced.join('\n'));
  assert.ok(
    c.traced.includes('regroup: break off at B: 16 men against about 32 (27 seen)'),
    c.traced.join('\n')
  );
  const { rally } = p,
    since = rally.at;
  assert.equal(rally.use.id, 'B');
  assert.ok(Math.hypot(rally.x - 250, rally.z - 250) > 90, 'away from him');
  assert.equal(c.rt.adapter.exposure(rally.x, rally.z, [{ x: 250, z: 250 }]), 0, 'and out of his sight');
  for (const id of LINE) {
    const { away, posture, x, z, objectiveId } = c.sent.get(id);
    assert.deepEqual([away, posture, x, z, objectiveId], [1, 'defend', rally.x, rally.z, null], id);
  }
  // Nothing else reaches them on the way, however badly they are doing.
  const hard = t => {
    const [all, reports] = short(t, 32);
    return [{ ...all, stress: 0.9, strength: 0.6 }, reports];
  };
  p = attack(c, since + 30, hard, 16);
  for (const id of LINE) assert.equal(c.sent.get(id).away, 1, id + ' keeps going');
  assert.deepEqual(Object.keys(p.g2 || {}), []);
  // Three of them are there: they wait for the fourth, 90 s at most.
  const there = (t, ids) => {
    const [, reports] = short(t, 32);
    reports['us-s0'].x = 190;
    for (const id of ids)
      Object.assign((reports[id] ||= {}), { x: rally.x + 20, z: rally.z, enemies: [], contact: null });
    return [facing(t, 27), reports];
  };
  p = attack(c, since + 88, t => there(t, LINE.slice(1)), since + 32);
  assert.deepEqual([p.consolidate, !!p.rally.gone], ['B', false]);
  // Then they go in together, and the word of a squad on the attack before does not hold them back.
  p = attack(c, since + 92, t => there(t, LINE.slice(1)), since + 90);
  assert.ok(
    c.traced.some(s => /^plan: gathered, 3 of 4 squads: on to B/.test(s)),
    c.traced.join('\n')
  );
  assert.deepEqual([p.focus, p.consolidate, c.names(p.effort)], ['B', null, LINE]);
  for (const id of LINE) assert.ok(!c.sent.get(id).away, id);
}
// All there: at once.
{
  const c = begin({ regroup: true });
  const { rally } = attack(c, 14, t => short(t, 32));
  const p = attack(c, 20, t => [facing(t, 27, { x: rally.x, z: rally.z })], 16);
  assert.ok(
    c.traced.some(s => /^plan: gathered, 4 of 4 squads: on to B/.test(s)),
    c.traced.join('\n')
  );
  assert.deepEqual([p.focus, c.names(p.effort)], ['B', LINE]);
}
// 32 men in all are too few for B with 28 seen. At C 3 are seen, and he reckons 8: they gather and go there.
{
  const c = begin({ regroup: true });
  const p = attack(c, 14, t => short(t, 16, 28, 3));
  assert.equal(p.rally?.use.id, 'C', c.traced.join('\n'));
  assert.ok(p.rally.use.men >= 3 * 8);
  for (const j of p.rally.use.members) assert.equal(c.sent.get(c.rt.ext[j]).away, 1);
}
// Each condition missing in its turn: the option, hopeless odds, a count, and something better to do with the men.
for (const [why, changes, make, his] of [
  ['the option', { regroup: false }, t => short(t, 32)],
  ['the option', {}, t => short(t, 32)],
  ['numbers: 16 against 21 is over three quarters', { regroup: true }, t => short(t, 32, 16)],
  ['a count: nobody seen', { regroup: true }, t => short(t, 32, 0)],
  ['a better use: 46 men in all against 32', { regroup: true }, t => short(t, 30)],
  ['a better use: C is as strong', { regroup: true }, t => short(t, 16, 28, 28)],
  [
    'a trial: two squads of four are there, the others on their way',
    { regroup: true },
    t => {
      const [all, reports] = short(t, 32);
      return [all, { ...reports, 'us-s2': { ...reports['us-s4'], size: 6 } }];
    }
  ],
  // C is his, 12 are seen at it and nobody holds it: the two squads within 200 m of it are not free, and the others too few.
  ['squads to spare', { regroup: true }, t => short(t, 32, 27, 12), 'C']
]) {
  const c = begin(changes);
  if (his) c.his.add(his);
  const p = attack(c, 30, make);
  assert.ok(!p.rally && !c.traced.some(s => /break off|rally/.test(s)), why + '\n' + c.traced.join('\n'));
  assert.ok(
    [...c.sent.values()].every(d => !('away' in d)),
    why
  );
}
// An attack broken off for its losses gathers too when the enemy is the stronger there and it helps. With the odds even or better
// it holds where it stands, as before.
for (const [seen, behind, away] of [
  [12, 18, true],
  [12, 12, false],
  [5, 18, false]
]) {
  const c = begin({ regroup: true });
  // Three men lost in a minute and no ground gained.
  let p;
  for (let t = 2; t <= 90 && !p?.consolidate; t += 2) {
    const [all, reports] = short(t, behind, seen);
    reports['us-s4'].contact = all.contact; // in the fight too, if not there
    p = c.act(t, { ...all, order: 'B', posture: 'assault', strength: t < 45 ? 1 : 0.8 }, reports);
  }
  assert.equal(p.consolidate, 'B', seen + ' seen');
  assert.ok(!c.traced.some(s => s.startsWith('regroup: break off')), 'not hopeless');
  assert.equal(!!p.rally, away, seen + ' seen, ' + behind + ' behind');
}

// ---- an objective of his ---------------------------------------------------------------------------------------------------
// He holds A with us-s3 on it, and 11 of the enemy are seen coming for it: 8 men against about 16. The other four squads attack
// B, where 5 are seen, and have three times his men there without it. us-s0 is the nearest of them to A, 135 m off.
const at = (x, z, t, n) => ({
  enemies: n ? [{ x, z, n }] : [],
  contact: n ? { x, z, conf: 1, observedAt: t - 1 } : null
});
function saving({
  option = { saveObjective: true },
  coming = 11,
  there = 5,
  end = 6,
  others = () => ({}),
  spot = [100, 270],
  his = ['A']
} = {}) {
  const c = begin(option);
  for (const id of his) c.his.add(id);
  const step = (t, seen = coming, more = others(t)) =>
    c.act(t, at(270, 250, t, there), {
      ...more,
      'us-s3': { x: 120, z: 240, order: 'A', posture: 'defend', ...at(...spot, t, seen), ...more['us-s3'] }
    });
  let p;
  for (let t = 2; t <= end; t += 2) p = step(t);
  const errands = () =>
    Object.fromEntries(Object.entries(c.rt.plans[c.h].errand || {}).map(([j, e]) => [c.rt.ext[j], e.id]));
  return { ...c, p, step, errands };
}
{
  const c = saving();
  assert.deepEqual(c.errands(), { 'us-s0': 'A' });
  assert.ok(
    c.traced.includes('errand: us-s0 to save A (135 m) from the attack on B: 8 men against about 16'),
    c.traced.join('\n')
  );
  const { objectiveId, posture, away } = c.sent.get('us-s0');
  assert.deepEqual([objectiveId, posture, away], ['A', 'defend', 1]);
  assert.deepEqual(
    [c.p.focus, c.names(c.p.effort)],
    ['B', ['us-s1', 'us-s2', 'us-s4']],
    'the attack goes on without it'
  );
  // It keeps going, whatever plan is made meanwhile and however it fares, until it is there.
  const hard = { 'us-s0': { stress: 0.9, ...at(262, 170, 40, 6) } };
  for (let t = 8; t <= 40; t += 2) c.step(t, 11, hard);
  assert.deepEqual([c.errands(), c.sent.get('us-s0').away], [{ 'us-s0': 'A' }, 1]);
  // There, and nobody seen any more for the 30 s a count holds and 60 s more: it is free again.
  const home = { 'us-s0': { x: 120, z: 250, ...at(0, 0, 0, 0) } };
  for (let t = 42; t <= 120; t += 2) c.step(t, 0, home);
  assert.deepEqual(c.errands(), { 'us-s0': 'A' });
  for (let t = 122; t <= 140; t += 2) c.step(t, 0, home);
  assert.deepEqual(c.errands(), {});
}
{
  // Lost before it is there: it does not go on alone.
  const c = saving();
  c.his.delete('A');
  c.step(8);
  assert.deepEqual(c.errands(), {});
  assert.ok(c.traced.includes('errand: us-s0 at A: lost'));
}
// Nobody goes: without the option, without need, too far, past the enemy, spent, when the attack would fall short of the enemy
// without it, and when he would be hopeless with it as well.
for (const [why, set] of [
  ['the option', { option: {} }],
  ['the option', { option: { regroup: true } }],
  ['nobody comes', { coming: 0 }],
  ['sixteen men against 16 are enough', { others: () => ({ 'us-s3': { size: 16 } }) }],
  ['farther than 200 m', { others: () => Object.fromEntries(LINE.map(id => [id, { x: 330, z: 160 }])) }],
  ['past the enemy', { others: t => ({ 'us-s4': at(170, 205, t, 6) }), there: 16 }],
  ['spent', { others: () => Object.fromEntries(LINE.map(id => [id, { strength: 0.29 }])) }],
  ['riding', { others: () => Object.fromEntries(LINE.map(id => [id, { transit: 0.5 }])) }],
  ['the attack has not three to one without it, 32 against 11', { there: 6 }],
  ['the attack is short of men but not hopeless, 40 against 53', { there: 48 }],
  ['hopeless there', { coming: 60 }]
]) {
  const c = saving(set);
  assert.deepEqual(c.errands(), {}, why);
}
// Nor from another objective of his that needs it as much: all four squads are at C, 32 men, and one goes only if 24 are enough.
for (const [seen, goes] of [
  [10, 1],
  [24, 0]
]) {
  const near = t => {
    const reports = Object.fromEntries(LINE.map((id, k) => [id, { x: 308 + k, z: 232 }]));
    Object.assign(reports['us-s4'], at(400, 260, t, seen));
    return reports;
  };
  assert.equal(
    Object.keys(saving({ his: ['A', 'C'], there: 0, others: near }).errands()).length,
    goes,
    seen + ' seen at C'
  );
}
// A hopeless attack gives one up, and so does one that has not met the enemy yet.
assert.deepEqual(saving({ there: 49 }).errands(), { 'us-s0': 'A' });
const far = {
  ...Object.fromEntries(LINE.map((id, k) => [id, { x: 220 + 20 * k, z: 100 }])),
  'us-s3': { x: 108, z: 240 }
};
assert.deepEqual(saving({ there: 6, others: () => far }).errands(), { 'us-s0': 'A' });
// One squad is no attack: of two he takes none.
const two = { ...far, 'us-s2': { strength: 0.2 }, 'us-s4': { strength: 0.2 } };
assert.deepEqual(saving({ there: 6, others: () => two }).errands(), {});
