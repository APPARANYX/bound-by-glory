#!/usr/bin/env node
'use strict';
/* scripts/probes/cover-gaps.js (#879, after #974): where men stand when they lack cover. A stub world drives each
   population, context field and outcome; then the squad Skills Lab under the real tactical controller shows the probe
   is observe-only and that its episodes are sc001-episodes' own 26 m episodes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/cover-gaps.js'), 'utf8');
const SC001 = fs.readFileSync(path.join(__dirname, '../../scripts/probes/sc001-episodes.js'), 'utf8');
const sum = o => Object.values(o).reduce((a, b) => a + (typeof b === 'number' ? b : b.n), 0);

/* 1. Stub world, one man per case, 100 m apart:
     open     (0, 0)    no usable cover within 26 m; a hedge 20 m off; squad A 150 m from its mission point, ahead
                        of its anchor. Stays out: missed at 10 s, then a second exposure at 60 s, open at the end.
     slot     (100, 0)  a wall 4 m off with three raw slots, a work trench 11 m and a rock 19 m off; usable; squad B
                        40 m from its point, behind its anchor. Reaches cover at 3 s.
     noslot   (200, 0)  a crater 8 m off, the nearest raw slot 25 m off; a rock too low and a tree too thin to count;
                        not usable; no squad. Dies at 4 s.
     station  (300, 0)  usable, already holding his building station: an episode ended at once, not an exposure.
     bld (ge) (400, 0)  a building turned a quarter so its long side faces him 5 m off, a defence work 19 m off;
                        usable; squad C 300 m from its point with its anchor on it. Takes his station at 5 s.
     rider, calm, covered: embarked, no target, in cover; never counted.
     runner (ge, no target) at (500, 0) breaks twice. */
{
  const foe = { id: 'f', faction: 'ge', dead: false, root: { position: { x: 0, z: 300 } } },
    gone = { id: 'g', faction: 'ge', dead: true, root: { position: { x: 0, z: 300 } } },
    circle = (type, x, r, extra) =>
      Object.assign({ type, x, z: 0, radius: r, cover: 0.5, height: 1 }, extra || {}),
    obstacles = [
      circle('hedge', 21, 1),
      circle('wall', 105, 1),
      circle('work-trench', 112, 1),
      Object.assign(circle('rock', 100, 1), { z: 20 }),
      circle('crater', 210, 2),
      circle('rock', 201, 0.5, { height: 0.3 }),
      circle('tree', 202, 0.5, { cover: 0.95 }),
      Object.assign(circle('sandbag', 400, 1, { defenseWork: 'w1' }), { z: -20 })
    ],
    coverAt = [
      [104, 0],
      [600, 0]
    ],
    calls = [],
    occupied = new Set(['station']),
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleObstacleField: {
        coverPotentialAt: (obs, x, z) => (coverAt.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.5) ? 0.5 : 1),
        horizontalDistance: (ob, x, z) => Math.max(0, Math.hypot(x - ob.x, z - ob.z) - ob.radius),
        obstacleHeight: ob => ob.height,
        nearby(obs, x, z, R) {
          return obs.filter(ob => this.horizontalDistance(ob, x, z) <= R);
        }
      },
      BattleCoverPositions: {
        candidates: (s, sim, t, R) => {
          calls.push([s.id, R, t === s.target]);
          return ['slot', 'station', 'bld', 'rider'].includes(s.id) ? [{ x: 0, z: 0 }] : [];
        },
        snapshot: () =>
          [
            [104, 0],
            [103, 2],
            [103, -2],
            [225, 0]
          ].map((p, i) => ({ id: 's' + i, x: p[0], z: p[1], status: 'free' }))
      },
      BattleTacticalPositions: { current: s => (occupied.has(s.id) ? { occupiedAt: 0 } : null) },
      BattleSquadTransport: { carrierId: s => (s.id === 'rider' ? 'truck' : null) }
    };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['cover-gaps'];
  const man = (id, x, extra) =>
    Object.assign(
      {
        id,
        faction: 'us',
        dead: false,
        target: foe,
        root: { position: { x, z: 0 } },
        eng: { state: 'engage' }
      },
      extra || {}
    );
  const M = {
      open: man('open', 0, {
        squad: { _macroMission: { point: { x: 0, z: 150 } }, orderAnchor: { x: 0, z: -10 } }
      }),
      slot: man('slot', 100, {
        squad: { _macroMission: { point: { x: 100, z: 40 } }, orderAnchor: { x: 100, z: 20 } }
      }),
      noslot: man('noslot', 200),
      station: man('station', 300),
      bld: man('bld', 400, {
        faction: 'ge',
        squad: { _macroMission: { point: { x: 400, z: 300 } }, orderAnchor: { x: 400, z: 299.5 } }
      }),
      rider: man('rider', 700),
      calm: man('calm', 800, { target: gone }),
      covered: man('covered', 600),
      runner: man('runner', 500, { faction: 'ge', target: null })
    },
    sim = {
      time: 0,
      obstacles,
      men: Object.values(M),
      scene: {
        metadata: { battleScenario: { buildings: [{ x: 400, z: 10, w: 10, d: 6, rot: Math.PI / 2 }] } }
      }
    };
  P.start(sim);
  for (let t = 0; t <= 65; t++) {
    sim.time = t;
    if (t === 2 || t === 8) M.runner.eng = { state: 'flee' };
    if (t === 6) M.runner.eng = { state: 'cower' };
    if (t === 3) M.slot.root.position.x = 104;
    if (t === 4) M.noslot.dead = true;
    if (t === 5) occupied.add('bld');
    P.sample(sim);
  }
  const r = P.report(sim),
    T = r.total,
    row = (n, o) => Object.assign({ n, 'in-cover': 0, 'in-station': 0, died: 0, missed: 0 }, o);
  assert.deepEqual(
    r.openAtEnd,
    { episodes: 0, exposures: 1 },
    "open's second exposure, 60 s after his first"
  );
  /* station and bld, both at their stations by 60 s, start a second episode then and end it at once. */
  assert.equal(T.episodes.n, 5, 'slot, station twice and bld twice');
  assert.deepEqual(T.episodes.byGap, {
    'slot-near': row(1, { 'in-cover': 1 }),
    open: row(2, { 'in-station': 2 }),
    'no-slot': row(2, { 'in-station': 2 })
  });
  assert.deepEqual(T.episodes.byObjective, {
    '<50m': row(1, { 'in-cover': 1 }),
    none: row(2, { 'in-station': 2 }),
    '200-400m': row(2, { 'in-station': 2 })
  });
  assert.equal(
    T.exposures.n,
    4,
    'open (first), slot, noslot, bld: station holders and the uncounted are not exposures'
  );
  assert.deepEqual(T.exposures.byObjectiveGap, {
    '100-200m': { open: row(1, { missed: 1 }) },
    '<50m': { 'slot-near': row(1, { 'in-cover': 1 }) },
    none: { 'no-slot': row(1, { died: 1 }) },
    '200-400m': { 'no-slot': row(1, { 'in-station': 1 }) }
  });
  assert.deepEqual(T.exposures.byNearestKind, {
    hedge: row(1, { missed: 1 }),
    wall: row(1, { 'in-cover': 1 }),
    crater: row(1, { died: 1 }),
    building: row(1, { 'in-station': 1 })
  });
  assert.deepEqual(T.exposures.byAnchor, {
    ahead: row(1, { missed: 1 }),
    behind: row(1, { 'in-cover': 1 }),
    'n/a': row(2, { died: 1, 'in-station': 1 })
  });
  assert.deepEqual(T.exposures.bySlots15, {
    0: row(3, { missed: 1, died: 1, 'in-station': 1 }),
    '3-7': row(1, { 'in-cover': 1 })
  });
  assert.deepEqual(T.exposures.bySlots26, {
    0: row(2, { missed: 1, 'in-station': 1 }),
    '1-2': row(1, { died: 1 }),
    '3-7': row(1, { 'in-cover': 1 })
  });
  assert.deepEqual(T.exposures.nearestByKind, {
    hedge: { '15-26m': 1, '26m+': 3 },
    wall: { '<6m': 1, '26m+': 3 },
    crater: { '6-15m': 1, '26m+': 3 },
    'rock-log': { '15-26m': 1, '26m+': 3 },
    tree: { '26m+': 4 },
    work: { '6-15m': 1, '15-26m': 1, '26m+': 2 },
    building: { '<6m': 1, '26m+': 3 }
  });
  assert.equal(T.ineligible.n, 2, 'open and noslot: no usable candidate within 26 m');
  assert.deepEqual(T.ineligible.byGap, { open: row(1, { missed: 1 }), 'no-slot': row(1, { died: 1 }) });
  assert.equal(T.flee.n, 2, 'runner breaks twice');
  assert.deepEqual(T.flee.byGap, { open: row(2) });
  assert.equal(r.bySide.ge.flee.n, 2);
  assert.equal(r.bySide.us.episodes.n + r.bySide.ge.episodes.n, T.episodes.n, 'the sides add up');
  assert.equal(r.bySide.ge.episodes.n, 2);
  assert.ok(
    calls.every(c => c[1] === 26 && c[2]),
    'candidates only at 26 m against his own target'
  );
  assert.ok(
    !calls.some(c => ['rider', 'calm', 'covered', 'runner'].includes(c[0])),
    'the uncounted are never queried'
  );
  /* Same 0.15 s steps as run_probe. A brief visit at 9.90 counts, entry at 10.20 does not. */
  for (const [tick, count] of [
    [66, 1],
    [68, 0]
  ]) {
    sim.men = [M.slot];
    sim.time = 0;
    P.start(sim);
    let next = 0;
    for (let i = 0; i <= 70; i++) {
      sim.time += 0.15;
      M.slot.root.position.x = (tick === 66 ? i === tick : i >= tick) ? 104 : 100;
      if (sim.time + 1e-9 < next) continue;
      P.sample(sim);
      next = sim.time + P.every;
    }
    const totals = P.report(sim).total;
    for (const name of ['episodes', 'exposures']) {
      const result = totals[name].byGap['slot-near'];
      assert.equal(result['in-cover'], count);
      assert.equal(result.missed, 1 - count);
    }
  }
}

/* 2. Squad Skills Lab: with cover-gaps and sc001-episodes attached, the battle ends as it does with neither, and
   cover-gaps' episodes are sc001-episodes' 26 m episodes, outcome for outcome. */
function play(withProbe) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  let P = null,
    S = null;
  if (withProbe) {
    new Function('window', PROBE)(w.root);
    new Function('window', SC001)(w.root);
    P = w.root.BattleProbes['cover-gaps'];
    S = w.root.BattleProbes['sc001-episodes'];
    P.start(sim);
    S.start(sim);
  }
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    if (P) {
      P.sample(sim);
      S.sample(sim);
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
  return { report: P && P.report(sim), sc001: S && S.report(sim), end };
}
const on = play(true),
  off = play(false),
  T = on.report.total,
  sc = on.sc001.byRadius['26m'];
assert.deepEqual(on.end, off.end, 'observe only: the battle ends the same without the probes');
assert.ok(T.episodes.n > 0, 'fixture: the lab has episodes');
assert.equal(T.episodes.n, sc.episodes, "lab: sc001-episodes' own 26 m episodes");
assert.equal(on.report.openAtEnd.episodes, sc.openAtEnd, 'lab: the same episodes still open at the end');
const outs = k => Object.values(T.episodes.byGap).reduce((a, r) => a + r[k], 0);
assert.equal(outs('in-cover'), sc.inCover, 'lab: the same in-cover count');
assert.equal(outs('in-station'), sc.inStation, 'lab: the same in-station count');
assert.equal(outs('died'), sc.died, 'lab: the same deaths');
for (const name of ['episodes', 'exposures', 'ineligible', 'flee']) {
  const t = T[name];
  for (const key of ['byGap', 'byObjective', 'byNearestKind', 'bySlots15', 'bySlots26', 'byAnchor'])
    assert.equal(sum(t[key]), t.n, `lab: ${name} ${key} has one row per start`);
  assert.equal(
    Object.values(t.byObjectiveGap).reduce((a, g) => a + sum(g), 0),
    t.n,
    `lab: ${name} objective x gap has one cell per start`
  );
  for (const k of Object.keys(t.nearestByKind))
    assert.equal(sum(t.nearestByKind[k]), t.n, `lab: ${name} one ${k} distance bin per start`);
}
assert.ok(T.ineligible.n <= T.exposures.n, 'lab: the ineligible are a subset of exposures');
console.log(
  'cover-gaps-probe-check: OK (lab: ' +
    JSON.stringify({
      episodes: T.episodes.n,
      exposures: T.exposures.n,
      ineligible: T.ineligible.n,
      flee: T.flee.n,
      byGap: T.episodes.byGap
    }) +
    ')'
);
