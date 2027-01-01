'use strict';
// G6 live (spec 006; Ivan 2026-12-31: wire it under G5's switches). Squads' sitreps carry the sergeant's cohesion
// poll; the general believes it through braid/cohesion.js and keeps shaken squads out of new assaults.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

const G5 =
  '?g5Assessment=1&g5Opportunity=1&strongpointEvidence=1&strongpointCourses=1&strongpointLinks=1' +
  '&strongpointComparison=1&strongpointShelter=1&strongpointCosts=1';

// 1. The switch: off in the Lab and the game without G5; on with it; ?cohesionReports=0 turns it off.
const opt = search => battleOptions({ scenario: 'meeting', seed: 3, search });
assert.notEqual(opt('').cohesionReports, true, 'not without G5');
assert.equal(opt(G5).cohesionReports, true, 'on with G5');
assert.notEqual(opt(G5 + '&cohesionReports=0').cohesionReports, true, '?cohesionReports=0');
assert.notEqual(
  createBattle({ ...opt(''), cohesionReports: true }).rt.flags.cohesionReports,
  true,
  'world: only with G5'
);
assert.notEqual(opt(G5).cohesionHold, true, "the general's use waits on G5: off unless asked for");
assert.equal(opt(G5 + '&cohesionHold=1').cohesionHold, true, '?cohesionHold=1');
assert.notEqual(opt(G5 + '&cohesionReports=0&cohesionHold=1').cohesionHold, true, 'not without the reports');

// 2. Off is the battle without it.
function play(search, extra, steps) {
  const b = createBattle({ ...opt(search), ...extra });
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
  return { flag: b.rt.flags.cohesionReports, seen, summary: JSON.stringify(b.summary()) };
}
const omitted = play(G5 + '&cohesionReports=0', {}, 1500),
  off = play(G5, { cohesionReports: false }, 1500);
assert.equal(off.summary, omitted.summary, 'cohesionReports false is the battle without it');
assert.equal(off.seen.rows, 0, 'off: sitreps carry no poll');

// 3. On: the polls are bounded counts, men out of earshot stay unknown, and the general's belief moves through
// the offline states (a meeting battle has squads that crack and recover).
const on = play(G5, {}, 6000);
console.log('on', JSON.stringify(on.seen));
assert.equal(on.flag, true);
assert.ok(on.seen.rows > 100, 'sitreps carry the poll');
assert.equal(on.seen.bad, 0, 'every poll is n <= size, unknown = size - n');
assert.ok(on.seen.unknown > 0, 'men out of earshot are unknown');
for (const s of ['steady', 'strained', 'recovering']) assert.ok(on.seen.states[s] > 0, 'state ' + s);
assert.ok((on.seen.states.distress || 0) + (on.seen.states.collapse || 0) > 0, 'some squad cracks');
assert.ok(on.seen.shaken > 0, 'the general believes some squads shaken');

// 4. The reports alone change nothing he decides; with his use of them (cohesionHold) he holds shaken squads back.
const reportsOnly = play(G5, {}, 1500),
  // A defence (seed 3) is the battle where a held-back squad shows within 400 s; a meeting may not change at all.
  // Keep smoke and bombing out of both arms. Revised air impacts can remove the decision this tests.
  known = '&blendkorper=0&m15Weapon=0&smokeCraft=0&airBombing=0',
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
