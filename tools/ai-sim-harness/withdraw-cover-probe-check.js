#!/usr/bin/env node
'use strict';
/* scripts/probes/withdraw-cover.js (#879 withdraw measure): on a squad retreat, the seconds a man in `withdraw` spends
   in the open under fire with usable cover within 6 m on his way back. A stub world drives each branch; then the squad
   Skills Lab under the real tactical controller shows the probe is observe-only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/withdraw-cover.js'), 'utf8');
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

/* 1. Stub world. The trouble sits at (0, 40); every man withdraws toward (0, -80). Prone cover is good only at
   x >= 100. 'backs' has a slot 3 m on his way back and leaves withdraw at 6 s; 'side' one beside him but not on his
   way; 'toward' only one 5 m toward the trouble; 'calm' a slot on his way and no fire on him; 'covered' is in cover;
   'leaser' holds a bound-lease role and has no slot; 'dies' has a slot 1.5 m on his way and dies at 4 s. */
{
  const foe = { id: 'f', faction: 'ge', dead: false, root: { position: { x: 0, z: 40 } } },
    calls = [],
    SLOTS = {
      backs: [{ x: 0, z: -3, distance: 3 }],
      side: [{ x: 3, z: 0.5, distance: 3.04 }],
      toward: [{ x: 0, z: 5, distance: 5 }],
      calm: [{ x: 0, z: -2, distance: 2 }],
      dies: [{ x: 0, z: -1.5, distance: 1.5 }]
    },
    FIRE = new Set(['backs', 'side', 'toward', 'dies']),
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleObstacleField: { coverPotentialAt: (o, x) => (x >= 100 ? 0.5 : 1) },
      BattleEngagement: { underFireNow: s => FIRE.has(s.id) },
      BattleSquadStability: { controllerBound: { role: s => (s.id === 'leaser' ? 'cover' : null) } },
      BattleCoverPositions: {
        candidates: (s, sim, t, R) => {
          calls.push([s.id, R]);
          return SLOTS[s.id] || [];
        }
      }
    };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['withdraw-cover'];
  const man = (id, x) => ({
    id,
    faction: 'us',
    dead: false,
    target: foe,
    root: { position: { x: x || 0, z: 0 } },
    destination: { x: x || 0, z: -80 },
    eng: { state: 'withdraw' }
  });
  const M = {
      backs: man('backs'),
      side: man('side'),
      toward: man('toward'),
      calm: man('calm'),
      covered: man('covered', 100),
      leaser: man('leaser'),
      dies: man('dies'),
      engaged: Object.assign(man('engaged'), { eng: { state: 'engage' } })
    },
    sim = { time: 0, men: Object.values(M), obstacles: [] };
  P.start(sim);
  for (let t = 0; t <= 10; t++) {
    sim.time = t;
    if (t === 6) M.backs.eng = { state: 'advance' };
    if (t === 4) M.dies.dead = true;
    P.sample(sim);
  }
  const t = P.report(sim).total;
  assert.equal(t.episodes, 7, 'every withdrawing man, not the engaged one');
  assert.equal(t.men, 7);
  assert.equal(t.seconds, 6 + 11 * 5 + 4, 'backs 6 s, dies 4 s, the rest 11 s');
  assert.equal(t.openSeconds, t.seconds - 11, 'all but the covered man in the open');
  assert.equal(t.openUnderFire, 6 + 11 + 11 + 4, 'backs, side, toward, dies');
  assert.equal(t.openUnderFireWithSlot, 6 + 11 + 4, 'the slot toward the trouble does not count');
  assert.equal(t.openUnderFireWithSlotAhead, 6 + 4, "side's slot is not on his way back");
  assert.equal(t.openWithSlotAhead, 6 + 11 + 4, 'calm counts in the open, not under fire');
  assert.equal(t.leaseSeconds, 11);
  assert.equal(t.passedCover, 2, 'backs and dies passed cover under fire');
  assert.deepEqual(t.passedSlotDist, { '2-4m': 1, '<2m': 1 });
  assert.deepEqual(t.died, { passedCover: 1, without: 0 });
  assert.ok(
    calls.every(c => c[1] === 6),
    'candidates are asked within 6 m only'
  );
  assert.ok(!calls.some(c => c[0] === 'covered'), 'no query for a man already in cover');
  assert.ok(!calls.some(c => c[0] === 'engaged'), 'no query for a man not withdrawing');
}

/* 2. Squad Skills Lab: the battle ends the same with and without the probe, and its tables hold together. */
function play(withProbe) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  let P = null;
  if (withProbe) {
    new Function('window', PROBE)(w.root);
    P = w.root.BattleProbes['withdraw-cover'];
    P.start(sim);
  }
  let acc = 0;
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    acc += 0.15;
    if (P && acc >= 1 - 1e-9) {
      acc -= 1;
      P.sample(sim);
    }
  }
  const end = sim._roster.us
    .concat(sim._roster.ge)
    .map(m => [
      m.id,
      +m.root.position.x.toFixed(6),
      +m.root.position.z.toFixed(6),
      m.eng && m.eng.state,
      m.hp
    ]);
  return { report: P && P.report(sim), end };
}
const on = play(true),
  off = play(false),
  t = on.report.total;
assert.deepEqual(on.end, off.end, 'observe only: the battle ends the same without the probe');
assert.ok(t.openSeconds <= t.seconds && t.openUnderFire <= t.openSeconds, 'lab: the open seconds nest');
assert.ok(t.openUnderFireWithSlotAhead <= t.openUnderFireWithSlot, 'lab: ahead is a subset');
assert.equal(sum(t.passedSlotDist), t.passedCover, 'lab: one distance bin per passed episode');
console.log('withdraw-cover-probe-check: OK (lab: ' + JSON.stringify(t) + ')');
