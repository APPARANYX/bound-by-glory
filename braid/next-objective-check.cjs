'use strict';
/* nextObjective: a win is followed up. HOLD_SHARE of the line stays as garrisons and the rest are the main effort on the next
 * objective, at once and from where they stand. One main effort, nobody off its axis, the reserve left where it is. After a
 * failed follow-up only squads out of contact go on, to a destination the ledger's rules allow. Without the option a plan to
 * hold outscores every attack and the offensive ends with the first objective. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective'.split(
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
    reserve = rt.plans[h].reserve,
    sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, d) {
    if (from === h && kind === 'directive') sent.push([to, d]);
    return send.apply(this, arguments);
  };
  const owned = (t, ...ids) =>
    (rt.objBelief[h] = Object.fromEntries(ids.map(id => [id, { owner: 'us', t: t - 1 }])));
  // One general's decision on the reports given: line squads 0 to 3 stand at B from the south, 10 m apart.
  function act(t, report) {
    rt.t = t;
    sent.length = 0;
    for (const j of rt.children[h]) {
      const k = line.indexOf(j),
        changes = report && report(k);
      if (changes === false) continue;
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
          size: 8,
          transit: 0,
          strength: 1,
          stress: 0,
          x: 250,
          z: k < 0 ? 100 : 240 - 10 * k,
          contact: null,
          ...changes
        }
      });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return rt.plans[h];
  }
  const name = j => rt.ext[j],
    held = p => Object.fromEntries(Object.entries(p.garrison).map(([j, id]) => [name(j), id])),
    assaults = () =>
      sent.filter(([, d]) => d.posture === 'assault').map(([j, d]) => [name(j), d.objectiveId]),
    roles = () => Object.fromEntries(Tactics.brief(rt, h).orders.map(o => [o.squad, o.role]));
  return { rt, h, line, reserve, sent, owned, act, name, held, assaults, roles };
}
// He takes B at 100 s with the four squads of the opening attack.
function won(changes, report) {
  const c = begin(changes);
  c.act(90, report);
  c.owned(100, 'B');
  const p = c.act(100, report);
  return { ...c, p };
}
for (const missing of ['nextObjective', 'resumedAssault', 'contactAssault'])
  for (const value of [false, undefined])
    assert.ok(!begin({ [missing]: value }).rt.flags.nextObjective, missing + ' is a prerequisite');

// G6. With B secured, the new assignment must pass the same readiness check as a fresh plan.
// The general may retain a squad already on B. The timer alone never clears a known episode.
function followUp(squads, g55, cohesionHold) {
  const c = begin({
    squads,
    g55,
    cohesionReports: true,
    cohesionHold,
    sizedDrop: true,
    renewedAttack: true,
    clearObjective: true,
    approachBarrage: true,
    freeMarch: true,
    tankEffort: true,
    freeObjective: true
  });
  const { rt, h, line, name, act, assaults } = c;
  assert.equal(!!rt.flags.cohesionHold, cohesionHold);
  assert.equal(!!rt.flags.g55, g55);
  const j = line.at(-1),
    squad = name(j);
  function review(t, band) {
    const p = act(t, k =>
      line[k] !== j
        ? {}
        : {
            strength: 7 / 8,
            cohesion: band
              ? {
                  squad,
                  epoch: rt.epoch,
                  at: t - 1,
                  size: 7,
                  n: 7,
                  unknown: 0,
                  losses: 1,
                  transfers: 0,
                  breaks: 0,
                  isolated: 0,
                  supported: true,
                  unable: band === 'high',
                  pressure: band === 'high' ? 'close' : 'none',
                  band
                }
              : null
          }
    );
    assert.equal(p.reserve, c.reserve);
    assert.ok(!p.reserveOut);
    return { p, orders: assaults(), belief: rt.cohesionBooks[h].out[squad] };
  }
  const active = review(90, 'high');
  assert.ok(active.p.effort.includes(j), 'existing assignment stays in place');
  c.owned(100, 'B');
  const next = review(100, 'high');
  assert.equal(next.belief.state, 'collapse');
  assert.ok(next.belief.protected);
  return { ...next, squad, review, guards: c.held(next.p) };
}
for (const g55 of [false, true]) {
  // Of the two proposed squads only one is ready. Its 8/15 share falls short of G4's 60%.
  const control = followUp(7, g55, false);
  assert.equal(control.orders.length, 2);
  assert.ok(control.orders.some(([id]) => id === control.squad));
  const held = followUp(7, g55, true);
  assert.deepEqual(held.orders, [], 'an unavailable squad stays in the denominator');
  const silent = held.review(160);
  assert.equal(silent.belief.state, 'unknown');
  assert.equal(silent.belief.protected, false, 'the protection timer was not extended');
  assert.deepEqual(silent.orders, [], 'a missing poll cannot clear the episode');
  const first = held.review(161, 'low');
  assert.equal(first.belief.state, 'recovering');
  assert.deepEqual(first.orders, []);
  const recovered = held.review(176, 'low');
  assert.equal(recovered.belief.state, 'steady');
  assert.ok(
    recovered.orders.some(([id]) => id === held.squad),
    'supported reports restore eligibility'
  );

  // With three proposed squads, 16/23 is enough. Only the two ready squads receive the new assignment.
  const full = followUp(8, g55, false),
    ready = followUp(8, g55, true);
  assert.equal(full.orders.length, 3);
  assert.deepEqual(ready.guards, full.guards);
  assert.equal(ready.orders.length, 2);
  assert.deepEqual(
    ready.orders,
    full.orders.filter(([id]) => id !== ready.squad)
  );
}

// Two squads stay and two go on, against one objective, with the reserve still in hand.
{
  const { p, h, rt, reserve, sent, name, line, held, assaults, roles, act } = won();
  assert.equal(p.steps.length, 1);
  assert.ok(['A', 'C'].includes(p.focus));
  assert.deepEqual(held(p), { [name(line[0])]: 'B', [name(line[1])]: 'B' }, 'the nearest two hold');
  assert.deepEqual(p.effort.slice().sort(), [line[2], line[3]].sort());
  assert.ok(p.effort.length >= 0.6 * (line.length - 2), 'the main effort is the whole movable force');
  assert.ok(!p.reserveOut && !p.effort.includes(reserve) && p.garrison[reserve] == null);
  assert.deepEqual(new Set(assaults().map(a => a[1])), new Set([p.focus]));
  assert.ok(!p.wave && sent.every(([, d]) => !d.wave), 'nobody walks back to a line');
  const role = roles();
  assert.deepEqual(
    line.map(j => role[name(j)]),
    ['garrison', 'garrison', 'main effort', 'main effort']
  );
  assert.equal(p.courseChoice.selected, 'next');
  // Decided once, and the attack goes on over the next reports.
  assert.equal(act(101), p);
  assert.equal(rt.plans[h].effort.length, 2);
}
// On a large map the next objective is out of sight from the last. He goes all the same, and says that it is unseen.
for (const far of [false, true]) {
  const { p, assaults } = won({}, far ? () => ({ x: 250, z: 600 }) : undefined);
  assert.match(p.why, far ? /^on to [AC] \(not seen yet\), us-s/ : /^on to [AC], us-s/);
  assert.equal(p.effort.length, 2);
  assert.equal(assaults().length, 2);
}
// Without it he holds with everybody.
for (const value of [false, undefined]) {
  const { p, act, assaults } = won({ nextObjective: value });
  assert.deepEqual([p.steps, p.focus], [[], 'B']);
  for (const t of [101, 130, 200, 400]) {
    act(t);
    assert.deepEqual(assaults(), []);
  }
}
// The weaker flank on his own beliefs, whichever it is.
for (const [strong, weak] of [
  ['A', 'C'],
  ['C', 'A']
]) {
  const { p } = won({}, k =>
    k === 0
      ? { contact: { x: strong === 'A' ? 120 : 380, z: 250, conf: 1, observedAt: 89 } }
      : k === 1
        ? { contact: { x: strong === 'A' ? 120 : 380, z: 250, conf: 1, observedAt: 89 } }
        : {}
  );
  assert.equal(p.focus, weak);
}
// An axis he has culminated on is no option, and with none left he holds.
{
  const c = begin();
  c.act(90);
  const mark = t => ({ t, threat: 1, power: 32 });
  c.rt.ledgers[c.h].culm.A = mark(80);
  c.owned(100, 'B');
  assert.equal(c.act(100).focus, 'C');
  const d = begin();
  d.act(90);
  d.rt.ledgers[d.h].culm.A = mark(80);
  d.rt.ledgers[d.h].culm.C = mark(80);
  d.owned(100, 'B');
  assert.deepEqual(d.act(100).steps, []);
  assert.deepEqual(d.assaults(), []);
}
// A side that holds only what it began with defends it.
{
  const c = begin();
  c.act(90);
  c.rt.plans[c.h].heldAtStart = ['B'];
  c.owned(100, 'B');
  assert.deepEqual(c.act(100).steps, []);
}
// The next win: a squad to each objective held before any gets a second.
{
  const c = won(),
    first = c.p.focus,
    last = first === 'A' ? 'C' : 'A',
    x = first === 'A' ? 120 : 380;
  c.owned(150, 'B', first);
  const p = c.act(150, k => (k === 2 || k === 3 ? { x, z: 245 - k } : {}));
  assert.equal(p.focus, last);
  assert.deepEqual(Object.values(c.held(p)).sort(), ['B', first].sort());
  assert.equal(p.effort.length, 2);
}
// A squad spent below 0.3 is neither counted nor sent.
{
  const { p, line } = won({}, k => (k === 3 ? { strength: 0.2 } : {}));
  assert.ok(!p.effort.includes(line[3]) && p.garrison[line[3]] == null);
  assert.equal(Object.keys(p.garrison).length, 2);
}
// The enemy there is stronger than he believed. Holding scores more, but the attack under way keeps its target and its squads.
{
  const c = won(),
    first = c.p.focus,
    x = first === 'A' ? 120 : 380,
    before = [c.held(c.p), c.p.effort.slice()];
  const p = c.act(135, k =>
    k === 2 || k === 3
      ? {
          order: first,
          posture: 'assault',
          assignedAt: 100,
          x: (x + 250) / 2,
          z: 250 + k,
          contact: { x, z: 210 + 25 * k, conf: 1, observedAt: 134 }
        }
      : {}
  );
  assert.equal(p.why, 'stronger than believed at ' + first);
  assert.deepEqual([p.focus, p.consolidate, c.held(p), p.effort], [first, null, ...before]);
  assert.deepEqual(new Set(c.assaults().map(a => a[1])), new Set([first]));
}
// The follow-up fails. For 60 s everybody holds; then squads out of contact may go on, on fresh eyes, and never while in contact.
for (const contact of [false, true]) {
  const c = won(),
    first = c.p.focus,
    last = first === 'A' ? 'C' : 'A',
    at = first === 'A' ? 160 : 340;
  const failing = t => k =>
    k === 2 || k === 3
      ? {
          order: first,
          posture: 'assault',
          assignedAt: 100,
          x: at,
          z: 250 + k,
          contact: { x: first === 'A' ? 120 : 380, z: 250, conf: 1, observedAt: t - 1 }
        }
      : {};
  let t = 102;
  for (; t <= 170 && !c.rt.plans[c.h].consolidate; t += 2) c.act(t, failing(t));
  const from = c.rt.plans[c.h].consolidatedAt;
  assert.equal(c.rt.plans[c.h].consolidate, first);
  const quiet = now => k =>
    k === 2 || k === 3
      ? {
          x: at,
          z: 250 + k,
          contact: contact ? { x: 250, z: 330, conf: 1, observedAt: now - 1 } : null
        }
      : {};
  assert.equal(c.act(from + 50, quiet(from + 50)).consolidate, first);
  const p = c.act(from + 62, quiet(from + 62));
  if (contact) {
    assert.equal(p.consolidate, first);
    assert.deepEqual(c.assaults(), []);
  } else {
    assert.deepEqual([p.consolidate, p.focus], [null, last]);
    assert.ok(c.assaults().length && c.assaults().every(a => a[1] === last));
  }
}
console.log(
  'Next objective: flag chain, garrisons and main effort, weaker flank, culminated axes, defenders, second win, stronger enemy and failed follow-up passed'
);
