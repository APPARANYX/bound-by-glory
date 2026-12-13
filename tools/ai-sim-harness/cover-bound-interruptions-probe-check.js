#!/usr/bin/env node
'use strict';
/* scripts/probes/cover-bound-interruptions.js (#879 work item 1) on the squad Skills Lab under the real tactical
   controller: it classifies S1 take-cover bounds broken by a staged pin, follows those men, and observes only
   (the battle ends the same with and without it). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(
  path.join(__dirname, '../../scripts/probes/cover-bound-interruptions.js'),
  'utf8'
);

/* 600 steps (90 s). Every non-leader is pinned for 3 s once, two seconds into his first S1 bound. */
function play(withProbe) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim,
    R = w.root,
    men = () => sim._roster.us.concat(sim._roster.ge),
    pinned = new Set();
  let P = null;
  if (withProbe) {
    R.BattleModules.unitsFor = men; // the fixture stubs the unit registry; the page lists the same men
    new Function('window', PROBE)(R);
    P = R.BattleProbes['cover-bound-interruptions'];
    P.start(sim);
  }
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    for (const m of sim._roster.us) {
      const e = m.eng || {};
      if (
        e.state === 'bound' &&
        e.moveReason === 'soldier-skill:take-cover' &&
        !pinned.has(m) &&
        sim.time - e.since > 2 &&
        !R.SquadAI.isLeader(m)
      ) {
        R.SquadAI.pin(m, sim, 3);
        pinned.add(m);
      }
    }
    if (P) P.sample(sim);
  }
  const end = men().map(m => [
    m.id,
    +m.root.position.x.toFixed(6),
    +m.root.position.z.toFixed(6),
    m.eng && m.eng.state,
    m.hp
  ]);
  return { report: P && P.report(sim), end, pinned: pinned.size };
}

const on = play(true),
  off = play(false),
  r = on.report;
assert.ok(on.pinned >= 3, 'fixture: several men were pinned mid-bound (' + on.pinned + ')');
assert.deepEqual(on.end, off.end, 'observe only: the battle ends the same without the probe');
assert.ok(r.episodes > on.pinned, 'every S1 bound is an episode');
const pin = r.byCause.pinned;
assert.ok(pin && pin.n >= on.pinned, 'each staged pin is classified as a pin');
assert.ok(
  pin.detail.some(d => d.startsWith('pinned ')),
  'with its state and reason'
);
assert.ok(pin.reboundSame >= 1 && pin.reachedSame >= 1, 'a pinned man who goes back to his slot is counted');
/* #924 diagnosis: Engagement's observe-only hook names what released his cover and what the resume decided. */
assert.ok(pin.resumed >= 1, 'a resumed bound is counted through the hook (' + pin.resumed + ')');
assert.ok(
  Array.isArray(pin.neitherWhy) && pin.neitherWhy.every(k => / x\d+$/.test(k)),
  'men who reached no cover carry their release and resume reasons: ' + JSON.stringify(pin.neitherWhy)
);
for (const [cause, row] of Object.entries(r.byCause)) {
  assert.ok(row.reachedSame + row.reachedOther <= row.n, cause + ': reached never exceeds interruptions');
  assert.ok(row.neither <= row.n, cause + ': neither never exceeds interruptions');
}
assert.ok(
  r.examples.length > 0 && r.examples.every(x => x.cause && x.slotM != null),
  'examples carry the cause and the distance to the slot'
);
console.log(
  'cover-bound-interruptions-probe-check: OK (' +
    r.episodes +
    ' bounds, pins ' +
    pin.n +
    ': rebound same ' +
    pin.reboundSame +
    ', reached same ' +
    pin.reachedSame +
    ', neither ' +
    pin.neither +
    ')'
);
