'use strict';
/* renewedAttack: how soon an attack that failed may be begun again. The ledger shuts an axis for 160 s, and after that until
 * the enemy there is seen weaker or the general has a quarter more men than when it failed. In a long battle he has twice as many
 * squads as that quarter was meant for and loses men all the time, so he waited for two or three more, or for good. With the
 * option a fresh squad is enough, if he is no weaker than he was then, and one squad's own word that its attack got nowhere
 * stops the others no longer than the 60 s he recovers at least.
 * Omission or false changes nothing. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort freeObjective renewedAttack'.split(
    ' '
  );
function begin(changes = {}, hq = 'us-hq') {
  const b = createBattle({
    scenario: 'meeting',
    squads: 5,
    enemySquads: 5,
    seed: 4,
    dt: 0.1,
    ...Object.fromEntries(stack.map(name => [name, true])),
    ...changes
  });
  const rt = b.rt,
    h = rt.idOf(hq),
    line = rt.plans[h].effort.slice();
  // One general's decision on the reports given: five squads of 16 men and `more` in all, facing the enemy at B from 90 m.
  function act(t, more, changes = () => ({})) {
    rt.t = t;
    rt.children[h].forEach((j, n) => {
      const k = line.indexOf(j);
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 1,
          assignedAt: 0.1,
          order: null,
          posture: 'defend',
          status: 'observe',
          size: 16 + Math.floor((more + n) / 5),
          transit: 0,
          strength: 1,
          stress: 0,
          x: 250,
          z: 160 + k,
          contact: k < 0 ? null : { x: 250, z: 250, conf: 1, observedAt: t - 1 },
          ...changes(k, j)
        }
      });
    });
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  const shut = () => b.tactics.brief(rt, h).axes.B.culminated;
  return { rt, h, line, act, shut };
}
for (const missing of ['renewedAttack', 'freeObjective', 'tankEffort', 'contactAssault'])
  for (const value of [false, undefined])
    assert.ok(!begin({ [missing]: value }).rt.flags.renewedAttack, missing + ' is a prerequisite');

// Fresh squads come at the start line.
const waits = { x: 60, z: 20 },
  arrive = ({ rt }, ...ids) =>
    ids.map(id => rt.spawn({ id, kind: KIND.SQUAD, side: 0, role: 0, parent: 'us-hq', ...waits }));
// The attack on B gains no ground and loses three men, and the ledger shuts that axis. He has 80 men then, twice what he had when a
// quarter was a squad.
function fails(c, more, changes = () => null) {
  const { rt, h } = c,
    began = rt.t;
  for (let t = began + 2; t <= began + 80 && !rt.plans[h].consolidate; t += 2)
    c.act(t, more + (t < began + 40 ? 3 : 0), (k, j) => changes(k, j) || { order: 'B', posture: 'assault' });
  const p = rt.plans[h];
  assert.deepEqual([p.consolidate, p.consolidatedCulminated, rt.ledgers[h].culm.B.power], ['B', true, 80]);
  // His squads in contact first draw back and observe, which takes 60 s of its own.
  c.act(p.consolidatedAt + 2, more, changes);
  return { ...c, from: p.consolidatedAt };
}
function failed(changes) {
  const c = begin(changes);
  c.rt.t = 40;
  return fails(c, 0);
}
/* He holds A, which is not the main objective, and nothing can be attacked when his plan is weighed again, as when a squad joins
 * him: he goes on holding it. To recover at an objective of his own is over at once, and begun again, for the rest of the battle
 * (polders seed 124: some 900 plans in ten minutes, and no attack). */
for (const renewedAttack of [true, false]) {
  const c = failed({ renewedAttack }),
    t = c.from + 20,
    inB = k => ({ z: 240 + k });
  c.rt.objBelief[c.h] = { A: { owner: 'us', t: t - 1 }, B: { owner: 'ge', t: t - 1 } };
  Object.assign(c.rt.plans[c.h], { consolidate: null, focus: 'A', held: ['A'], lastKid: c.line[0] });
  const p = c.act(t, 0, inB);
  assert.match(p.why, /^reinforced by /);
  assert.ok(
    p.considered.every(e => e.id !== 'hold' || e === p.considered.at(-1)),
    'holding was no option of its own'
  );
  assert.deepEqual([p.consolidate, p.steps, p.focus], [renewedAttack ? null : 'A', [], 'A']);
  for (const at of [t + 1, t + 2]) assert.equal(c.act(at, 0, inB) === p, renewedAttack, 'decided once');
}
// An attack that has lost nobody goes on, however little ground it gains. Without the option it is over within a minute.
for (const on of [true, false]) {
  const { act } = begin({ renewedAttack: on });
  let p, t;
  for (t = 42; t <= 300 && !p?.consolidate; t += 2) p = act(t, 0, () => ({ order: 'B', posture: 'assault' }));
  assert.deepEqual([p.steps, p.consolidate, t > 104], on ? [['B'], null, true] : [[], 'B', false]);
}
// Does he go back in with so many men more, within 14 s of that moment? His guns fire first, for 9.5 s.
function goes(c, after, more, changes) {
  for (let t = 0; t <= 14; t += 2) if (!c.act(c.from + after + t, more, changes).consolidate) return true;
  return false;
}
// A fresh squad, and he goes back in after 60 s. Not before, and not a man weaker than he was. If that fails too, he needs another.
{
  let c = failed();
  const fresh = arrive(c, 'us-r1'),
    of8 = (_, j) => (fresh.includes(j) ? { ...waits, size: 8 } : null);
  assert.equal(goes(c, 44, 0, of8), false);
  assert.equal(c.shut(), true);
  assert.equal(goes(c, 62, -9, of8), false);
  assert.equal(goes(c, 78, -8, of8), true);
  assert.deepEqual([c.rt.plans[c.h].focus, c.rt.plans[c.h].steps], ['B', ['B']]);
  c = fails(c, -8, of8);
  for (const after of [62, 144, 164]) assert.equal(goes(c, after, -8, of8), false);
  fresh.push(...arrive(c, 'us-r2'));
  assert.equal(goes(c, 182, -16, of8), true);
}
// An attack that only stopped, as one squad halted on its way, leaves no record there. The same fresh squad is enough.
for (const [renewedAttack, lost, back] of [
  [true, 8, true],
  [true, 9, false],
  [false, 8, false]
]) {
  const c = begin({ renewedAttack }),
    { rt, h } = c;
  c.act(2, 0);
  const w = rt.plans[h].wave,
    wave = halted => (_, j) => ({
      ...{ order: 'B', posture: 'assault', assignedAt: w.at, x: w.x, z: w.z },
      wave: { squad: rt.ext[j], at: w.at, axis: 'B', ready: true, halted }
    });
  c.act(5, 0, wave(false));
  c.act(10, 0, wave(true));
  let p = c.act(31, 0, wave(true));
  assert.deepEqual([p.consolidate, p.consolidatedCulminated, p.consolidatedPower], ['B', false, 80]);
  c.act(33, 0);
  const [squad] = arrive(c, 'us-r1');
  p = c.act(101, -lost, (_, j) => (j === squad ? { ...waits, size: 8 } : null));
  assert.deepEqual([p.steps, p.consolidate], back ? [['B'], null] : [[], 'B']);
}
// Without the option it takes 160 s and a quarter more men, 20 of them.
for (const value of [false, undefined]) {
  const c = failed({ renewedAttack: value });
  assert.equal(goes(c, 144, 20), false);
  assert.equal(goes(c, 164, 19), false);
  assert.equal(goes(c, 400, 19), false);
  assert.equal(goes(c, 416, 20), true);
}
// Nobody more, and the enemy as strong as he was: that way stays shut, however long he waits.
{
  const c = failed();
  for (const after of [62, 144, 164, 400]) assert.equal(goes(c, after, 0), false);
}
// He holds nothing, and all three are the enemy's. Out of contact and with A in sight he goes for that one after 60 s, with
// everybody. Without the option he stands before B for good, and at most sends somebody to look.
for (const on of [true, false]) {
  const c = failed({ renewedAttack: on });
  for (const id of ['A', 'B', 'C'])
    c.rt.deliver({
      kind: 'objective',
      from: c.line[0],
      to: c.h,
      data: { id, owner: 'ge', observedAt: c.rt.t }
    });
  let p;
  for (let t = 4; t < 400 && !p?.steps.length; t += 2)
    p = c.act(c.from + t, 0, () => ({ x: 60, z: 200, contact: null }));
  assert.deepEqual([p.focus, p.effort.length, c.rt.t - c.from < 70], on ? ['A', 5, true] : [null, 0, false]);
  if (on) assert.ok(c.rt.t - c.from >= 60);
}
// One squad says its own attack got nowhere there: that stops the others for 60 s, and without the option for 150.
for (const on of [true, false]) {
  const c = failed({ renewedAttack: on }),
    said = 170,
    word = k => (k ? {} : { culminated: { obj: 'B', t: c.from + said } });
  assert.equal(goes(c, said + 44, 20, word), false);
  assert.equal(goes(c, said + 62, 20, word), on);
  if (!on) assert.equal(goes(c, said + 152, 20, word), true);
}
// A defender stays where he is while he has what he started with. Has he lost one of them, he goes back for it, and has he
// lost all three, he goes for one of them. He used to stand there until a new squad came.
for (const on of [true, false]) {
  const c = begin({ scenario: 'strongpoint', renewedAttack: on }, 'ge-hq'),
    at = k => ({ x: [120, 250][k] ?? 300, z: 250, contact: null }),
    loses = (t, id) => {
      c.rt.t = t;
      c.rt.deliver({ kind: 'objective', from: c.line[0], to: c.h, data: { id, owner: 'us', observedAt: t } });
      return c.act(t, 0, at);
    };
  let p = c.act(10, 0, at);
  assert.deepEqual([p.steps, p.heldAtStart], [[], ['A', 'B', 'C']]);
  p = loses(12, 'C');
  assert.deepEqual(p.steps, on ? ['C'] : []);
  if (on) assert.deepEqual([p.focus, Object.values(p.garrison).sort()], ['C', ['A', 'B']]);
  loses(14, 'B');
  loses(16, 'A');
  p = c.act(18, 0, at);
  for (let t = 20; !p.steps.length && t < 400; t += 2) p = c.act(t, 0, at);
  assert.equal(p.steps.length > 0, on);
  if (on) assert.ok(p.effort.length >= 3 && !Object.keys(p.garrison).length && c.rt.t < 80);
}
// He attacks B with two squads, and the third is at the start line with A and C his. Is he still at it at the end of this?
const told = ({ rt, h, line }, t, objectives) => {
  rt.t = t;
  for (const [id, owner] of Object.entries(objectives))
    rt.deliver({ kind: 'objective', from: line[0], to: h, data: { id, owner, observedAt: t } });
};
function goesOn(renewedAttack, report, { fresh, until = 40 } = {}) {
  const c = begin({ renewedAttack, squads: 3, enemySquads: 3 }),
    now = k => (k < 0 ? waits : { order: 'B', posture: 'assault' });
  told(c, 18, { A: 'us', C: 'us' });
  assert.deepEqual([c.act(20, 0, now).steps, c.line.length], [['B'], 2]);
  if (fresh) arrive(c, 'us-r1', 'us-r2');
  let p;
  for (let t = 22; t <= until; t += 2) p = c.act(t, 0, k => ({ ...now(k), ...report(k, t) }));
  if (!p.steps.length) assert.equal(p.why, 'reported concentration unavailable at B');
  return p.steps.length > 0;
}
const men =
    (each, third = 16) =>
    k => ({ size: k < 0 ? third : each }),
  enemy = (x, z, t) => ({ contact: { x, z, conf: 1, observedAt: t - 1 } }),
  // Overrun until 54 s, with half of its men left. Then it draws back, and that takes a minute.
  overrun = t => ({ strength: Math.max(0.5, 1 - (t - 20) / 60), ...(t < 56 && enemy(60, 40, t)) });
// It is chosen with three in five of his men. Without the option it ends as soon as they are fewer than that, whatever the reason.
// With it only as many men free outside it as in it can end it, and no fresh squad does.
for (const [what, on, off, report, more] of [
  ['as it began', true, true, men(16)],
  ['ten men down', true, false, men(11)],
  ['as many free as in it', false, false, men(8)],
  ['one of the two on a truck', true, false, k => ({ transit: k === 1 ? 1 : 0 })],
  ['the third on a truck', true, true, k => ({ ...men(8)(k), transit: k < 0 ? 1 : 0 })],
  ['the third in contact', true, false, (k, t) => ({ ...men(8)(k), ...(k < 0 && enemy(60, 90, t)) })],
  ['the third overrun', true, false, (k, t) => (k < 0 ? overrun(t) : men(t < 56 ? 16 : 4)(k)), { until: 64 }],
  ['fresh squads at the start line', true, false, men(16), { fresh: true }]
])
  assert.deepEqual([goesOn(true, report, more), goesOn(false, report, more)], [on, off], what);
// Four squads have formed up and stepped off together, or two and a third is in contact a long way off. Without the option what stops
// one of them stops them all. With it only as many that have stopped as go on.
for (const [what, on, off, change, n = 2, squads = 5] of [
  ['as they stepped off', false, false, {}],
  ['a third of their men down', false, true, { size: 11 }, 2, 3],
  ['one on a truck', false, true, { transit: 1 }, 1],
  ['nothing heard of one', false, true, { sentAt: 4 }, 1],
  ['one has stopped', false, true, { halted: true }, 1],
  ['two have stopped', true, true, { halted: true }]
])
  for (const renewedAttack of [true, false]) {
    const c = begin({ renewedAttack, squads, enemySquads: squads });
    told(c, 1, { A: 'us', C: 'us' });
    c.act(2, 0);
    const w = c.rt.plans[c.h].wave,
      report = (t, change) => (k, j) => {
        if (k < 0) return { ...waits, ...enemy(60, 90, t) };
        const { halted = false, ...more } = k < n ? change : {};
        return {
          ...{ order: 'B', posture: 'assault', assignedAt: w.at, x: w.x, z: w.z, ...more },
          wave: { squad: c.rt.ext[j], at: w.at, axis: 'B', ready: true, halted }
        };
      };
    assert.equal(c.line.length, squads - 1);
    c.act(5, 0, report(5, {}));
    assert.ok(w.step > 5);
    c.act(22, 0, report(22, change));
    const over = w.stopped != null || !c.rt.plans[c.h].steps.length;
    assert.equal(over, renewedAttack ? on : off, what);
  }
// Two squads form up. The third joins them before or after they step off, or one of the two gets on a truck, or both do. Whoever is
// not in the line goes straight in. The line waits for nobody and does not form up again.
for (const [what, line, changes] of [
  ['as they formed up', 2, {}],
  ['joined before the step-off', 2, { third: 5 }],
  ['joined after it', 2, { third: 22 }],
  ['one on a truck', 1, { truck: 1 }],
  ['both on a truck', 0, { truck: 2 }]
]) {
  const { third = Infinity, truck = 0 } = changes,
    c = begin({ squads: 3, enemySquads: 3 }),
    { send } = c.rt,
    orders = Object.create(null);
  c.rt.send = function (from, to, kind, d) {
    if (from === c.h && kind === 'directive') orders[to] = d;
    return send.apply(this, arguments);
  };
  told(c, 1, { A: 'us', C: 'us' });
  c.act(2, 0);
  const w = c.rt.plans[c.h].wave,
    report = t => (k, j) =>
      k < 0
        ? { x: 250, z: third < Infinity ? 80 : 40, size: t >= third ? 24 : 16, ...enemy(250, 140, t) }
        : {
            ...{
              order: 'B',
              posture: 'assault',
              assignedAt: w.at,
              x: w.x,
              z: w.z,
              transit: k < truck ? 1 : 0
            },
            wave: { squad: c.rt.ext[j], at: w.at, axis: 'B', ready: true, halted: false }
          };
  let p;
  for (const t of [5, 22]) p = c.act(t, 0, report(t));
  assert.equal(p.wave, w, what);
  assert.equal(w.step ? w.members.length : 0, line, what);
  for (const j of p.effort) {
    assert.equal(orders[j].posture, 'assault', what);
    assert.equal(!!orders[j].wave, w.members.includes(c.rt.ext[j]), what);
  }
  assert.equal(p.effort.length, third < Infinity ? 3 : 2, what);
}
// The attack is short of men, and the third squad is in contact. Beside the attack it goes in with it, also when that has gained no
// ground for a minute. Facing somebody else a long way off it stays there.
// Without the option such an attack is over.
for (const [z, went, renewedAttack = true] of [
  [80, 3],
  [40, 2],
  [80, 0, false]
])
  for (const until of renewedAttack ? [24, 100] : [24]) {
    const c = begin({ renewedAttack, squads: 3, enemySquads: 3 }),
      at = (t, size) => k => ({
        ...(k < 0 ? { x: 250, z, size } : { order: 'B', posture: 'assault' }),
        ...enemy(250, k < 0 ? z + 60 : 250, t)
      });
    told(c, 18, { A: 'us', C: 'us' });
    let p;
    for (let t = 20; t < until; t += 2) p = c.act(t, 0, at(t, 16));
    assert.deepEqual([p.steps, p.effort.length], [['B'], 2]);
    p = c.act(until, 0, at(until, 24));
    assert.deepEqual([p.steps, p.effort.length], [went ? ['B'] : [], went], [z, until].join());
  }
// All his squads are in contact before A when he loses B behind them. Then B is his again, and a fresh squad reports. Each time it is
// what he means to do after A that changes, not the attack: the same squads stay in it. Without the option nobody was left in it.
for (const renewedAttack of [true, false]) {
  const c = begin({ renewedAttack, squads: 6, enemySquads: 6 }),
    all = c.rt.children[c.h].slice(),
    at = t => (_, j) =>
      all.includes(j) ? { x: 190, z: 250, order: 'A', posture: 'assault', ...enemy(120, 250, t) } : waits;
  told(c, 18, { A: 'ge', B: 'us', C: 'us' });
  let p = c.act(20, 0, at(20));
  const squads = p.effort.slice();
  assert.deepEqual([p.steps, squads.length], [['A'], 3]);
  told(c, 39, { B: 'ge' });
  p = c.act(40, 0, at(40));
  if (!renewedAttack) {
    assert.deepEqual([p.steps, p.why], [[], 'reported concentration unavailable at A']);
    continue;
  }
  assert.deepEqual([p.steps, p.effort, p.why], [['A', 'B'], squads, 'lost B']);
  told(c, 49, { B: 'us' });
  arrive(c, 'us-r1');
  p = c.act(50, 0, at(50));
  assert.deepEqual([p.steps, p.why], [['A'], 'reinforced by us-r1']);
  assert.ok(squads.every(j => p.effort.includes(j)));
}
// In his next attack the squads that were fresh in this one are his like the others. One of them held A, which is lost.
for (const renewedAttack of [true, false]) {
  const c = begin({ renewedAttack, squads: 3, enemySquads: 3 });
  told(c, 18, { A: 'us' });
  c.act(20, 0, k => (k < 0 ? waits : { order: 'B', posture: 'assault' }));
  const [held, went] = arrive(c, 'us-r1', 'us-r2'),
    there = each => (k, j) => ({
      x: j === held ? 120 : 250,
      z: k ? 270 : 250,
      contact: null,
      size: j === held ? 16 : each
    });
  told(c, 41, { B: 'us', C: 'ge' });
  let p = c.act(42, 0, there(16));
  assert.deepEqual(
    [p.steps, p.effort.length, p.effort.includes(went), p.garrison[held]],
    [['C'], 3, true, 'A']
  );
  told(c, 43, { A: 'ge' });
  assert.deepEqual(c.act(44, 0, there(6)).steps, renewedAttack ? ['C'] : []);
  p = c.act(46, 0, there(5));
  assert.deepEqual([p.steps, p.why], [[], 'reported concentration unavailable at C']);
}
console.log(
  'Renewed attack: flag chain, a fresh squad after 60 s, an attack that only stopped, one squad’s own word, nothing his, a defender who lost one and all, men lost in the attack, fresh squads, objectives lost and taken elsewhere, an attack without losses, and the option off passed'
);
