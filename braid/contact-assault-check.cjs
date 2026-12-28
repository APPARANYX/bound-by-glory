'use strict';
/* contactAssault: an assembled attack goes in to meet the enemy. Seeing him neither keeps a squad from the step-off nor stops
 * the squads that left, a squad that met him early leaves from where it stands, and an effort too small to spare a watch goes in
 * whole. Losses, broken nerve, a lost report and a squad's own halt still stop it. Without the option nothing changes. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault'.split(
    ' '
  );
function begin(changes = {}) {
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
    h = rt.idOf('us-hq'),
    line = rt.plans[h].effort.slice(),
    sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.push([to, d]);
    return send.apply(this, arguments);
  };
  // One general's decision on the reports given: every squad ready at the line unless `change` says otherwise.
  function cycle(t, change) {
    rt.t = t;
    sent.length = 0;
    const w = rt.plans[h].wave;
    if (w)
      for (const j of rt.children[h]) {
        const data = {
          sentAt: t - 1,
          assignedAt: w.at,
          x: w.x,
          z: w.z,
          order: w.axis,
          posture: 'assault',
          status: 'observe',
          transit: 0,
          size: 8,
          strength: 1,
          stress: 0,
          wave: { squad: rt.ext[j], at: w.at, axis: w.axis, ready: true, halted: false }
        };
        if (change && change(data, line.indexOf(j), w) === false) continue;
        rt.deliver({ kind: 'sitrep', from: j, to: h, data });
      }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h].wave;
  }
  cycle(0.1);
  return { rt, h, line, sent, cycle };
}
const seen = t => ({ x: 250, z: 250, conf: 1, observedAt: t - 1 });
const now = d => d.sentAt + 1;

for (const missing of [...stack.slice(-4), 'measuredProximity'])
  for (const value of [false, undefined])
    assert.ok(!begin({ [missing]: value }).rt.flags.contactAssault, missing + ' is a prerequisite');

// ---- the general -------------------------------------------------------------------------------------------------
// Every squad has the enemy in sight at the line, and one met him 60 m short of it.
for (const on of [true, false]) {
  const { cycle } = begin({ contactAssault: on });
  const w = cycle(20, (d, k, at) => {
    d.contact = seen(20);
    if (k === 1) d.x = at.x + 60;
  });
  assert.equal(Number.isFinite(w.step), on, 'a sighting keeps nobody from the step-off');
}
// Released: contacts on the way, the watch's own included, do not stop it. What did stop it still does.
const withdraws = (d, k) => {
  if (k === 1) d.status = 'withdraw';
};
const halts = (d, k) => {
  if (k === 1) d.wave.halted = true;
};
for (const [on, change, stopped] of [
  [true, d => void (d.contact = seen(10)), undefined],
  [false, d => void (d.contact = seen(10)), 10],
  [true, halts, 10],
  [true, withdraws, 10]
]) {
  const { cycle } = begin({ contactAssault: on });
  assert.ok(cycle(5).step > 5);
  assert.equal(cycle(10, change).stopped, stopped);
}
// He stepped off for an objective where he believed no enemy. After 15 s of reports with the enemy on it and none of his squads
// there, he breaks off. An enemy beside it, a squad of his on it, or an enemy he knew of at the step-off is no lost race.
for (const [known, change, stopped] of [
  [null, () => {}, 25],
  [null, d => void (d.contact.x += 40), undefined],
  [null, (d, k) => void (k === 1 && ((d.x = 250), (d.z = 250))), undefined],
  [null, d => void (now(d) === 20 && (d.contact = null)), 36],
  [250, () => {}, undefined],
  [290, () => {}, undefined]
]) {
  const { cycle } = begin();
  const sees = (d, k) => {
    d.contact = seen(now(d));
    change(d, k);
  };
  assert.ok(cycle(5, d => void (known && (d.contact = { ...seen(5), x: known }))).step > 5);
  let first;
  for (let t = 10; t <= 40; t += 1) if (cycle(t, sees)?.stopped != null) first ??= t;
  assert.equal(first, stopped);
}
// Hearing from nobody is not a sighting: he has lost hold of that attack, and stops it.
{
  const { cycle } = begin();
  assert.ok(cycle(5).step > 5);
  assert.equal(cycle(28, () => false).stopped, 28);
}
// A watch that is itself driven off its post ends the attack it covered.
{
  const { cycle, line, rt } = begin();
  const w = cycle(5),
    watch = line.findIndex(j => rt.ext[j] === w.observer);
  assert.ok(watch >= 0);
  const drivenOff = (d, k) => {
    if (k === watch) d.status = 'disengage';
  };
  assert.equal(cycle(10, drivenOff).stopped, 10);
}
// Three of four line squads: with one watching only half the power would move, so all three go.
for (const on of [true, false]) {
  const { rt, h, line, sent, cycle } = begin({ contactAssault: on });
  rt.plans[h].effort = line.slice(0, 3);
  assert.equal(cycle(1).members.length, 3);
  const w = cycle(5);
  assert.equal(Number.isFinite(w.step), on);
  if (!on) continue;
  assert.equal(w.observer, null);
  assert.ok(w.power.share >= 0.6);
  assert.equal(sent.filter(([, d]) => d.wave).length, 3);
  assert.ok(sent.every(([, d]) => !d.wave || !d.wave.watch));
  assert.equal(cycle(10, d => void (d.contact = seen(10))).stopped, undefined);
}
// One squad is a whole effort when the others garrison, and never when it is a quarter of the line.
for (const garrisoned of [true, false]) {
  const { rt, h, line, cycle } = begin(),
    plan = rt.plans[h];
  plan.effort = line.slice(0, 1);
  if (garrisoned) {
    rt.objBelief[h] = { A: { owner: 'us', t: 0 } };
    plan.held = ['A'];
    for (const j of line.slice(1)) plan.garrison[j] = 'A';
  }
  cycle(1);
  const w = cycle(5);
  assert.equal(!!w && Number.isFinite(w.step), garrisoned);
}

// The ledger judges an attack from its step-off: time spent at the line in sight of the enemy is no failed advance. A line
// formed again for the same assignment, because a squad dropped out, gives that attack no second clock.
for (const regrouped of [false, true]) {
  const { rt, h, line, cycle } = begin();
  let first = null,
    again = null;
  for (let t = 2; t <= 140 && !rt.ledgers[h].culm.B; t += 2) {
    const w = cycle(t, (d, k) => {
      d.assignedAt = 0.1;
      d.contact = seen(t);
      if (t < 40 && k === 1) d.wave.ready = false;
      if (regrouped && t >= 60 && k === 2) d.strength = 0.2;
    });
    if (first == null) first = w?.step ?? null;
    else if (w?.step != null && w.step !== first) again = w.step;
  }
  assert.ok(first > 40 && first < 45, 'released once the last squad is ready');
  assert.equal(again != null, regrouped);
  const judged = rt.ledgers[h].culm.B.t - first;
  assert.ok(judged >= 50 && judged < 60, 'judged ' + judged + ' s after the step-off');
  assert.ok(line.length === 4);
}

// ---- the squad ---------------------------------------------------------------------------------------------------
function squad(on, watch) {
  const { rt, h, line, sent, cycle } = begin({ contactAssault: on });
  const j = line[0],
    w = rt.plans[h].wave,
    o = rt.objectives.get(w.axis),
    brief = extra => {
      const order = {
        objectiveId: o.id,
        x: o.x,
        z: o.z,
        r: o.r,
        posture: 'assault',
        wave: {
          at: w.at,
          axis: w.axis,
          squad: rt.ext[j],
          x: w.x,
          z: w.z,
          r: w.r,
          step: null,
          watch: !!watch,
          stopped: false,
          ...extra
        }
      };
      rt.orders[j] = order;
    };
  const at = (x, z) => {
    rt.f.x[j] = x;
    rt.f.z[j] = z;
  };
  assert.ok(sent && cycle);
  return { rt, j, w, o, brief, at, look: () => Tactics.context(rt, j) };
}
// Under fire 60 m short of the line: ready where it stands, and it goes on from there.
for (const on of [true, false]) {
  const { rt, j, w, brief, at, look } = squad(on);
  brief();
  at(w.x + 60, w.z);
  rt.i.underFire[j] = 1;
  let c = look();
  assert.equal(c.order.mission, 'departureLine');
  assert.deepEqual([c.order.x, c.order.z], [w.x + 60, w.z], 'nobody walks on to the line under fire');
  assert.equal(c.lineReady, on);
  rt.t = 10;
  brief({ step: 9 });
  c = look();
  assert.equal(c.order.posture, on ? 'assault' : 'defend');
  assert.equal(!!rt.waveStatus[j].halted, !on);
}
// Out of sight again before the step-off: it closes up to the line like the others.
{
  const { rt, j, w, brief, at, look } = squad(true);
  brief();
  at(w.x + 60, w.z);
  rt.i.underFire[j] = 1;
  assert.equal(look().lineReady, true);
  rt.i.underFire[j] = 0;
  rt.f.contactAt[j] = -100;
  const c = look();
  assert.deepEqual([c.order.x, c.order.z, c.lineReady], [w.x, w.z, false]);
}
// Already past the line: it is not walked back to it.
for (const on of [true, false]) {
  const { w, o, brief, at, look } = squad(on);
  brief();
  const past = [w.x + (o.x - w.x) * 0.6, w.z + (o.z - w.z) * 0.6];
  at(...past);
  const c = look();
  assert.deepEqual([c.order.x, c.order.z], on ? past : [w.x, w.z]);
  assert.equal(c.lineReady, on);
}
// Most of its men at the line and one or two far behind: the squad is there, and the army does not wait for them.
for (const [on, there, ready] of [
  [true, 5, true],
  [true, 4, false],
  [false, 7, false]
]) {
  const { rt, j, w, brief, at, look } = squad(on);
  assert.equal(rt.children[j].length, 8);
  rt.children[j].forEach((k, n) => ([rt.f.x[k], rt.f.z[k]] = [w.x + (n < there ? 24 : 90), w.z]));
  brief();
  at(w.x + 26, w.z);
  assert.equal(look().lineReady, ready);
  rt.t = 10;
  brief({ step: 9 });
  assert.equal(look().order.posture, ready ? 'assault' : 'defend');
}
// Spent, the squad stops itself, and no later look starts it again.
for (const broken of [
  (rt, j) => (rt.f.strength[j] = 0.2),
  (rt, j) => (rt.f.morale[j] = 1),
  (rt, j) => (rt.i.isolated[j] = 1),
  (rt, j) => (rt.i.sawWithdraw[j] = 1)
]) {
  const { rt, j, w, brief, at, look } = squad(true);
  at(w.x, w.z);
  brief();
  assert.equal(look().lineReady, true);
  rt.t = 10;
  brief({ step: 9 });
  assert.equal(look().order.posture, 'assault');
  const before = [rt.f.strength[j], rt.f.morale[j]];
  broken(rt, j);
  assert.equal(look().order.posture, 'defend');
  [rt.f.strength[j], rt.f.morale[j]] = before;
  rt.i.isolated[j] = rt.i.sawWithdraw[j] = 0;
  assert.equal(look().order.posture, 'defend');
}
// The watch stays at its post with the enemy in sight.
{
  const { rt, j, w, brief, at, look } = squad(true, true);
  at(w.x, w.z);
  brief();
  look();
  rt.t = 10;
  brief({ step: 9 });
  rt.i.underFire[j] = 1;
  const c = look();
  assert.deepEqual([c.order.posture, c.order.mission, c.lineStop], ['defend', 'departureLine', false]);
}
console.log(
  'Contact assault: flag chain, step-off in contact, sightings on the way, small efforts, stragglers, own halts, the watch and a lost race passed'
);
