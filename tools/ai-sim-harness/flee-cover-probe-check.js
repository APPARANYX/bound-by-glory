#!/usr/bin/env node
'use strict';
/* scripts/probes/flee-cover.js (#879 3j measure): at each flee start, is there usable cover within 6 m that does not
   bring him closer to his trouble, and how far is his refuge? A stub world drives each branch; then the squad Skills
   Lab under the real tactical controller shows the probe is observe-only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/flee-cover.js'), 'utf8');
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

/* 1. Stub world. The trouble sits at z = 40. 'near' has a slot 3 m off beside him; 'toward' only one 5 m closer to
   the trouble; 'none' no slot; 'lost' (the other side, no target) falls back to his nearest enemy. 'near' is under
   fire and dies 4 s in. */
{
  const foe = { id: 'f', faction: 'ge', dead: false, root: { position: { x: 0, z: 40 } } },
    calls = [],
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleEngagement: { underFireNow: s => s.id === 'near' },
      BattleCoverPositions: {
        candidates: (s, sim, t, R) => {
          calls.push([s.id, R, t.x, t.z]);
          if (s.id === 'near') return [{ x: 3, z: 0, distance: 3 }];
          if (s.id === 'toward') return [{ x: 0, z: 5, distance: 5 }];
          return [];
        }
      }
    };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['flee-cover'];
  const man = (id, extra) =>
    Object.assign(
      {
        id,
        faction: 'us',
        dead: false,
        target: foe,
        root: { position: { x: 0, z: 0 } },
        eng: { state: 'engage' }
      },
      extra || {}
    );
  const M = {
      near: man('near'),
      toward: man('toward'),
      none: man('none'),
      lost: man('lost', { target: null, faction: 'ge' }),
      calm: man('calm')
    },
    sim = { time: 0, men: [M.near, M.toward, M.none, M.lost, M.calm] };
  P.start(sim);
  for (let t = 0; t <= 30; t++) {
    sim.time = t;
    if (t === 1) for (const k of ['near', 'toward', 'none', 'lost']) M[k].eng = { state: 'flee' };
    if (t === 2) {
      M.near.eng.refuge = { x: 0, z: -15 };
      M.toward.eng.refuge = { x: 0, z: -70 };
    }
    if (t === 5) M.near.dead = true;
    /* 'none' stops fleeing and breaks again: two starts, one man. */
    if (t === 12) M.none.eng = { state: 'cower' };
    if (t === 14) M.none.eng = { state: 'flee', refuge: { x: 0, z: -130 } };
    P.sample(sim);
  }
  const r = P.report(sim),
    t = r.total;
  assert.equal(t.starts, 5, 'four men break, one twice');
  assert.equal(t.men, 4);
  assert.equal(t.withSlot, 1, 'only near has a slot that is not toward the trouble');
  assert.deepEqual(t.slotDist, { '2-4m': 1 });
  assert.equal(t.underFire, 1);
  assert.equal(t.withSlotUnderFire, 1);
  assert.deepEqual(t.trouble, { target: 4, 'nearest-enemy': 1 }, 'with no target, his nearest enemy');
  assert.deepEqual(t.diedWithin10s, { withSlot: 1, without: 0 });
  assert.deepEqual(t.refugeDistWithSlot, { '<20m': 1 });
  assert.equal(sum(t.refugeDist), t.starts, 'one refuge bin per start');
  assert.equal(t.refugeDist['50-100m'], 1, 'toward runs 70 m');
  assert.equal(t.refugeDist['100m+'], 1, 'the second break of none runs 130 m');
  assert.ok(t.refugeDist.none >= 1, 'a start with no refuge is counted as none');
  assert.ok(
    calls.every(c => c[1] === 6),
    'candidates are asked within 6 m only'
  );
  assert.equal(calls.length, 5, 'one candidate query per start with a trouble');
  assert.equal(r.bySide.us.starts + r.bySide.ge.starts, t.starts, 'the sides add up');
}

/* 2. Squad Skills Lab: the battle ends the same with and without the probe, and the lab's breaks are counted. */
function play(withProbe) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  let P = null;
  if (withProbe) {
    new Function('window', PROBE)(w.root);
    P = w.root.BattleProbes['flee-cover'];
    P.start(sim);
  }
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    if (P) P.sample(sim);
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
assert.ok(t.starts > 0, 'fixture: the lab has flee starts');
assert.equal(sum(t.refugeDist), t.starts, 'lab: one refuge bin per start');
assert.equal(sum(t.trouble), t.starts, 'lab: one trouble source per start');
assert.equal(sum(t.slotDist), t.withSlot, 'lab: one distance bin per start with a slot');
console.log('flee-cover-probe-check: OK (lab: ' + JSON.stringify(t) + ')');
