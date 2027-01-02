'use strict';
// G6 live (spec 006). Squads' sitreps carry the sergeant's cohesion
// poll; the general believes it through braid/cohesion.js and keeps shaken squads out of new assaults.
const assert = require('node:assert/strict');
const { KIND } = require('./braid.js');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

const G5 =
  '?g5Assessment=1&g5Opportunity=1&strongpointEvidence=1&strongpointCourses=1&strongpointLinks=1' +
  '&strongpointComparison=1&strongpointShelter=1&strongpointCosts=1';

// 1. Today's general, legacy review links and partial/disabled configurations.
const opt = search => battleOptions({ scenario: 'meeting', seed: 3, search });
const flags = (search, extra) => createBattle({ ...opt(search), ...extra }).rt.flags;
const reports = '?cohesionReports=1';
const both = reports + '&cohesionHold=1';
for (const query of ['', '?cohesionHold=1', '?g55=1', '?respawn=0&trucks=0', '?airSupport=0']) {
  const f = flags(query);
  assert.ok(f.cohesionReports && f.cohesionHold, 'current general should use G6 ' + query);
}
for (const off of ['0', 'off', 'FALSE']) {
  const observe = flags('?cohesionHold=' + off);
  assert.ok(observe.cohesionReports && !observe.cohesionHold);
  const rollback = flags('?cohesionReports=' + off + '&cohesionHold=1');
  assert.ok(!rollback.cohesionReports && !rollback.cohesionHold);
}
assert.ok(!flags('?g5Assessment=1').cohesionReports);
assert.ok(!flags('?g5Opportunity=1').cohesionReports, 'incomplete review has no implicit polls');
assert.equal(flags(G5).cohesionReports, true, 'legacy review');
assert.ok(!flags(G5).cohesionHold);
assert.equal(flags(G5 + '&cohesionHold=1').cohesionHold, true);
assert.ok(!flags(G5 + '&cohesionReports=0&cohesionHold=1').cohesionReports);
const current = flags(reports);
assert.ok(current.sizedDrop && current.twoSides && !current.g5Opportunity);
assert.ok(current.cohesionReports && !current.cohesionHold);
assert.equal(flags(both).cohesionHold, true);
for (const extra of [
  { respawn: false, trucks: 0 },
  { trucks: 2 },
  { airDrop: false },
  { supportPoints: false }
])
  assert.equal(flags(reports, extra).cohesionReports, true);
for (const query of ['general=off', 'sizedDrop=0', 'routeCover=0', 'supportScene=T1', 'cohesionReports=0']) {
  for (const prefix of ['?', both + '&']) {
    const f = flags(prefix + query);
    assert.ok(!f.cohesionReports && !f.cohesionHold, prefix + query);
  }
}

function deliverPoll(rt, hq, from, order, poll) {
  const at = rt.t - 1;
  rt.deliver({
    kind: 'sitrep',
    from,
    to: hq,
    data: {
      sentAt: at,
      assignedAt: 0,
      order,
      posture: 'defend',
      status: 'observe',
      size: 5,
      transit: 0,
      strength: 1,
      stress: 0,
      x: 250,
      z: 160,
      cohesion: {
        squad: rt.ext[from],
        epoch: rt.epoch,
        at,
        size: 5,
        n: 5,
        unknown: 0,
        losses: 0,
        transfers: 0,
        breaks: 0,
        isolated: 0,
        supported: true,
        unable: false,
        pressure: 'none',
        ...poll
      }
    }
  });
}

// A radio gap after a delivered distress episode is unknown, even after the protection timer expires.
{
  const { rt, tactics } = createBattle(opt(reports));
  const hq = rt.idOf('us-hq'),
    from = rt.children[hq][0],
    squad = rt.ext[from];
  function review(t, band, breaks = 0) {
    rt.t = t;
    if (band) deliverPoll(rt, hq, from, 'B', { band, breaks });
    tactics.brief(rt, hq);
    return rt.cohesionBooks[hq].out[squad];
  }
  assert.ok(!review(2, 'high').distress);
  assert.ok(review(12, 'high', 1).distress);
  assert.ok(review(34).protected);
  assert.equal(review(74).state, 'unknown');
  assert.ok(rt.cohesionBooks[hq].previous[squad].since != null);
  assert.equal(review(75, 'low').state, 'recovering');
  assert.equal(review(90, 'low').state, 'steady');
  rt.reset(3);
  assert.equal(review(2, 'low').state, 'steady', 'a fresh epoch accepts an earlier poll');
}

// Give the current general the same empty assignment and delivered distress reports in both reviews.
function reviewHold(search) {
  const { rt, tactics } = createBattle(opt(search));
  const hq = rt.idOf('us-hq');
  rt.plans[hq].effort = [];
  rt.t = 20;
  for (const j of rt.children[hq])
    deliverPoll(rt, hq, j, null, { losses: 1, unable: true, pressure: 'close', band: 'high' });
  tactics.tables[KIND.FORCE][0].run({ rt, i: hq, t: rt.t });
  const beliefs = Object.values(rt.cohesionBooks[hq].out);
  assert.equal(beliefs.length, rt.children[hq].length);
  assert.ok(beliefs.every(c => c.distress && c.protected && c.eligiblePower === 5));
  return rt.plans[hq].effort.length;
}
assert.equal(reviewHold(''), 0, 'ordinary battles protect distressed squads');
assert.ok(reviewHold(reports) > 0, 'reports alone allow the usual assignment');
assert.equal(reviewHold(both), 0, 'the optional hold excludes new assignments');

// 2. Off is the battle without it.
function play(search, extra, steps) {
  const b = createBattle({ ...opt(search), ...extra });
  const directives = [];
  const send = b.rt.send;
  b.rt.send = function (from, to, kind, data, channel) {
    if (kind === 'directive') directives.push(JSON.stringify([this.t, from, to, channel, data]));
    return send.apply(this, arguments);
  };
  const seen = { states: {}, shaken: 0, rows: 0, unknown: 0, bad: 0 };
  for (let i = 0; i < steps; i++) {
    b.step();
    if (i % 50 !== 49) continue;
    for (const hq in b.rt.reports) {
      const inbox = b.rt.reports[hq];
      for (const id in inbox) {
        const c = inbox[id] && inbox[id].cohesion;
        if (!c) continue;
        seen.rows++;
        if (c.unknown > 0) seen.unknown++;
        if (!(c.n > 0 && c.n <= c.size && c.unknown === c.size - c.n)) seen.bad++;
      }
    }
    for (const book of b.rt.cohesionBooks || [])
      for (const id in (book && book.out) || {}) {
        const c = book.out[id];
        seen.states[c.state] = (seen.states[c.state] || 0) + 1;
        if (c.protected || c.distress) seen.shaken++;
      }
  }
  const result = {
    flag: b.rt.flags.cohesionReports,
    seconds: b.rt.t,
    radioLost: b.rt.stats.radioLost,
    seen,
    directives,
    summary: JSON.stringify(b.summary())
  };
  if (result.flag && seen.rows) {
    assert.ok(b.rt.cohesionRoll.length && b.rt.cohesionBooks.length);
    b.rt.reset(3);
    assert.ok(!b.rt.cohesionRoll.length && !b.rt.cohesionBooks.length, 'reset clears polls and HQ history');
  }
  return result;
}
const omitted = play(G5 + '&cohesionReports=0', {}, 1500),
  off = play(G5, { cohesionReports: false }, 1500);
assert.equal(off.summary, omitted.summary, 'cohesionReports false is the battle without it');
assert.equal(off.seen.rows, 0, 'off: sitreps carry no poll');

// 3. On: the polls are bounded counts, men out of earshot stay unknown, and the general's belief moves through
// the offline states (a meeting battle has squads that crack and recover).
const on = play(reports, {}, 6000);
console.log('on', JSON.stringify(on.seen));
assert.equal(on.flag, true);
assert.ok(on.seen.rows > 100, 'sitreps carry the poll');
assert.equal(on.seen.bad, 0, 'every poll is n <= size, unknown = size - n');
assert.ok(on.seen.unknown > 0, 'men out of earshot are unknown');
for (const s of ['steady', 'strained', 'recovering']) assert.ok(on.seen.states[s] > 0, 'state ' + s);
assert.ok((on.seen.states.distress || 0) + (on.seen.states.collapse || 0) > 0, 'some squad cracks');
assert.ok(on.seen.shaken > 0, 'the general believes some squads shaken');

// 4. The reports alone change nothing he decides; with his use of them (cohesionHold) he holds shaken squads back.
// Compare the entire 600 s meeting above, including real radio losses.
const baseline = play('?cohesionReports=0', {}, 6000);
const reportsOnly = on;
assert.ok(Math.abs(reportsOnly.seconds - 600) < 1e-6);
assert.ok(reportsOnly.radioLost > 0);
assert.equal(reportsOnly.radioLost, baseline.radioLost);
assert.ok(reportsOnly.seen.rows > 0 && baseline.directives.length > 0);
assert.deepEqual(
  reportsOnly.directives,
  baseline.directives,
  'reports preserve the complete directive stream'
);
assert.equal(reportsOnly.summary, baseline.summary, 'reports preserve the battle summary');
console.log(
  'reports only',
  reportsOnly.seen.rows,
  'poll samples,',
  baseline.directives.length,
  'matching directives,',
  reportsOnly.radioLost,
  'radio losses in 600 s'
);
// Legacy defense fixture. Keep smoke and bombing off in both runs to preserve the hold opportunity.
const known = '&blendkorper=0&m15Weapon=0&smokeCraft=0&airBombing=0',
  defence = x => {
    const b = createBattle(battleOptions({ scenario: 'defense', seed: 3, search: G5 + known + x }));
    for (let i = 0; i < 4000; i++) b.step();
    return { flag: b.rt.flags.cohesionHold, summary: JSON.stringify(b.summary()) };
  },
  hold = defence('&cohesionHold=1'),
  offLong = defence('&cohesionReports=0');
assert.equal(hold.flag, true);
assert.notEqual(hold.summary, offLong.summary, 'cohesionHold: the battle changes');
console.log('cohesion-live-check ok');
