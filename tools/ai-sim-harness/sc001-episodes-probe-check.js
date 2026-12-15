#!/usr/bin/env node
'use strict';
/* scripts/probes/sc001-episodes.js (#879 3c, 3d, 3h, 3i, unlock-single dig): Kit's SC-001 proxy as a probe. An episode starts for a live man with
   a target, not in cover, not embarked, with a usable slot in reach at 26 m and 50 m, and after 10 s ends in cover, at
   his building station, dead or with one cause; a man who never ran take-cover is classed by what held him. A stub
   world drives one man into each outcome and each holder; then the squad Skills Lab under the real tactical
   controller shows the probe is observe-only and still lets the cover-eligibility probe count every search. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/sc001-episodes.js'), 'utf8');
const ELIG = fs.readFileSync(path.join(__dirname, '../../scripts/probes/cover-eligibility.js'), 'utf8');

const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const HELD =
  'reaction:(flee|cower|freeze|rage)|withdraw|grenade|station-assigned|pinned|bound-lease:(move|cover)|covered-maneuver|regroup|follow-direction|no-trigger:.+';
const KNOWN = new RegExp(
  '^(bounding:(own|controller) (<5m|5-15m|15-30m|30m\\+)$|at-slot-not-cover:(own|controller)$|left-slot:|search-failed:|pre-gated:|not-attempted:(' +
    HELD +
    ')$|other$)'
);
const KINDS = ['bounding', 'at-slot-not-cover', 'left-slot', 'search-failed', 'pre-gated', 'not-attempted'];
function consistent(r, label) {
  assert.equal(
    r.inCover + r.inStation + r.died + sum(r.causes),
    r.episodes,
    label + ': every closed episode has one outcome'
  );
  assert.ok(Number.isInteger(r.openAtEnd), label + ': open episodes at the end are counted apart');
  assert.equal(sum(r.timeToCover), r.inCover, label + ': one time-to-cover bin per man in cover');
  Object.keys(r.causes).forEach(k => assert.match(k, KNOWN, label + ': known cause ' + k));
  assert.equal(sum(r.causeKind), sum(r.causes), label + ': one kind per cause');
  Object.keys(r.causeKind).forEach(k => assert.ok(KINDS.includes(k), label + ': known kind ' + k));
  assert.equal(
    sum(r.notAttemptedStates),
    r.causeKind['not-attempted'] || 0,
    label + ': one state label per not-attempted episode'
  );
  const sides = Object.values(r.bySide);
  assert.equal(
    sides.reduce((a, s) => a + s.episodes, 0),
    r.episodes,
    label + ': the sides add up to the total'
  );
  sides.forEach(s =>
    assert.equal(
      s.inCover + s.inStation + s.died + sum(s.causes),
      s.episodes,
      label + ': per side, one outcome per closed episode'
    )
  );
  /* #879 3h: every closed episode falls in one bin of each density table, and each bin's outcomes add up. */
  for (const key of ['byCandidates', 'byNearest', 'byNearestType']) {
    const bins = Object.values(r[key]);
    assert.equal(
      bins.reduce((a, b) => a + b.episodes, 0),
      r.episodes,
      label + ': ' + key + ' holds every episode'
    );
    assert.equal(
      bins.reduce((a, b) => a + b.inCover, 0),
      r.inCover,
      label + ': ' + key + ' in cover'
    );
    bins.forEach(b =>
      assert.equal(b.inCover + b.inStation + b.died + b.missed, b.episodes, label + ': ' + key + ' bin')
    );
    /* #879 3i: the nearest-candidate tables split every miss by cause kind; the top causes plus 'other' add up. */
    if (key !== 'byCandidates')
      bins.forEach(b => {
        assert.equal(sum(b.causeKind), b.missed, label + ': ' + key + ' one cause kind per miss');
        assert.equal(sum(b.causes), b.missed, label + ': ' + key + ' causes add up');
        Object.keys(b.causeKind).forEach(k => assert.ok(KINDS.includes(k), label + ': known kind ' + k));
      });
  }
  sides.forEach(s =>
    assert.equal(
      Object.values(s.byNearest).reduce((a, b) => a + b.episodes, 0),
      s.episodes,
      label + ': per side byNearest'
    )
  );
}

/* 1. Stub world: cover potential is good (0.5) only at x >= 100; every man but 'far' has a slot in reach at 26 m. */
{
  let calls = 0,
    skillCalls = 0,
    summaries = 0;
  const before = () => calls++,
    occupied = new Map(),
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleObstacleField: { coverPotentialAt: (o, x) => (x >= 100 ? 0.5 : 1) },
      /* Three candidates for everyone, a shell hole 3 m off and two hedge slots; far has only a wall 40 m off. */
      BattleCoverPositions: {
        candidates: (s, sim, t, R) =>
          s.id === 'far'
            ? R < 50
              ? []
              : [{ distance: 40, type: 'wall' }]
            : [
                { distance: 12, type: 'hedge' },
                { distance: 3, type: 'crater' },
                { distance: 14, type: 'hedge' }
              ]
      },
      BattleSquadTransport: { carrierId: s => (s.id === 'rider' ? 7 : null) },
      BattleTacticalPositions: {
        current: s => (occupied.has(s.id) ? { occupiedAt: occupied.get(s.id) } : null)
      },
      BattleSquadStability: { controllerBound: { role: s => (s.id === 'holder' ? 'cover' : null) } },
      BattleTacticalCoveredManeuver: {
        summary: sq => (summaries++, { pendingCover: sq.id === 'window' })
      },
      BattleCoverEligibilityObserver: before,
      BattleSoldierSkillObserver: () => skillCalls++
    },
    foe = { dead: false },
    open = { id: 'window' },
    rallying = { id: 'rally', commandPhase: 'regroup' };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['sc001-episodes'];
  function man(id, x, eng, extra) {
    return Object.assign(
      { id, faction: 'us', dead: false, target: foe, root: { position: { x, z: 0 } }, eng },
      extra || {}
    );
  }
  const own = 'soldier-skill:take-cover',
    M = {
      runs: man('runs', 95, { state: 'engage' }),
      dies: man('dies', 0, { state: 'engage' }),
      bounding: man('bounding', 0, { state: 'bound', moveReason: own, cover: { x: 40, z: 0 } }),
      ctrl: man('ctrl', 0, { state: 'bound', moveReason: 'fireteam bound', cover: { x: 3, z: 0 } }),
      arrives: man('arrives', 0, { state: 'bound', moveReason: own, cover: { x: 10, z: 0 } }),
      leaves: man('leaves', 0, { state: 'bound', moveReason: own, cover: { x: 30, z: 0 } }),
      picks: man('picks', 0, { state: 'engage' }),
      searches: man('searches', 0, { state: 'engage' }),
      gated: man('gated', 0, { state: 'engage' }),
      held: man(
        'held',
        0,
        { state: 'move', transition: { reason: 'controller hold' } },
        { target: { dead: false, root: { position: { x: 0, z: 80 } } } }
      ),
      far: man('far', 0, { state: 'move', moveReason: 'formation' }),
      rider: man('rider', 0, { state: 'engage' }),
      covered: man('covered', 100, { state: 'engage' }),
      calm: man('calm', 0, { state: 'engage' }, { target: null }),
      /* #879 3d: building stations and the holders. */
      walks: man('walks', 0, { state: 'station', transition: { reason: 'firing station' } }),
      holds: man('holds', 0, { state: 'station', transition: { reason: 'firing station' } }),
      cowers: man('cowers', 0, { state: 'cower' }),
      backs: man('backs', 0, { state: 'withdraw' }),
      pinned: man('pinned', 0, { state: 'pinned' }),
      holder: man('holder', 0, { state: 'engage' }),
      support: man('support', 0, { state: 'engage' }, { squad: open }),
      support2: man('support2', 0, { state: 'engage' }, { squad: open }),
      regrouper: man('regrouper', 0, { state: 'advance' }, { squad: rallying }),
      legs: man('legs', 0, { state: 'advance', followLeg: { key: 1 } }),
      throws: man('throws', 0, { state: 'throw' })
    },
    sim = { time: 0, men: Object.values(M) };
  occupied.set('holds', 0);
  P.start(sim);
  assert.notEqual(root.BattleCoverEligibilityObserver, before, 'the probe installs its own observer');
  const O = (s, stage, code, tally) => root.BattleCoverEligibilityObserver(s, sim, stage, code, tally);
  for (let t = 0; t <= 10; t++) {
    sim.time = t;
    if (t === 3) M.runs.root.position.x = 100;
    if (t === 4) M.dies.dead = true;
    if (t === 5) {
      M.arrives.root.position.x = 10;
      M.arrives.eng = { state: 'engage' };
    }
    if (t === 3) M.leaves.eng = { state: 'pinned' };
    if (t === 2) O(M.picks, 'search', 'selected', { outcome: 'selected', cooc: { candidates: 1 } });
    if (t === 3) M.picks.eng = { state: 'rage' };
    if (t === 2 || t === 6)
      O(M.searches, 'search', 'none', { outcome: 'none', cooc: { candidates: 2, geometricPass: true } });
    if (t === 4) O(M.searches, 'search', 'none', { outcome: 'none', cooc: { candidates: 0 } });
    if (t >= 1 && t <= 3) O(M.gated, 'pre-gate', 'cadence');
    if (t === 5) O(M.gated, 'pre-gate', 'reloading');
    /* #879 no-trigger measure: the skill tick ran for held, saw no threat and chose nothing. */
    if (t >= 1)
      root.BattleSoldierSkillObserver(
        M.held,
        sim,
        'march',
        { personalContact: false, ownCover: false },
        null
      );
    /* He walks to his window for 6 s, then occupies it. */
    if (t === 6) occupied.set('walks', 6);
    P.sample(sim);
  }
  const rep = P.report(sim),
    r26 = rep.byRadius['26m'],
    r50 = rep.byRadius['50m'];
  assert.equal(root.BattleCoverEligibilityObserver, before, 'the report restores the observer it chained');
  assert.equal(calls, 8, 'the observer installed before keeps every call');
  assert.equal(skillCalls, 10, 'the skill observer installed before keeps every call too');
  assert.equal(typeof root.BattleSoldierSkillObserver, 'function');
  assert.equal(root.BattleSoldierSkillObserver(), 10, 'and the report restores it');
  assert.deepEqual(r26.noTriggerTargetM, { '50-100m': 1 }, "held's target was 80 m off");
  assert.deepEqual(r26.bySide.us.noTriggerTargetM, { '50-100m': 1 }, 'per side too (Kiro)');
  assert.ok(summaries <= 11 * 2, 'one covered-maneuver summary per squad per sample: ' + summaries);
  assert.equal(
    r26.episodes,
    21,
    'no episode for the rider, the man in cover, the man without a target, or far at 26 m'
  );
  assert.equal(r50.episodes, 22, 'far has a slot in reach at 50 m');
  assert.equal(r26.inCover, 1);
  assert.deepEqual(r26.timeToCover, { '2-5s': 1 });
  assert.equal(r26.inStation, 2, 'at his window from the start, and after walking to it');
  assert.equal(r26.died, 1);
  assert.deepEqual(r26.causes, {
    'bounding:own 30m+': 1,
    'bounding:controller <5m': 1,
    'at-slot-not-cover:own': 1,
    'left-slot:pinned': 1,
    'left-slot:rage': 1,
    'search-failed:blocked-late': 1,
    'pre-gated:reloading': 1,
    'not-attempted:no-trigger:move:no-contact': 1,
    'not-attempted:reaction:cower': 1,
    'not-attempted:withdraw': 1,
    'not-attempted:pinned': 1,
    'not-attempted:bound-lease:cover': 1,
    'not-attempted:covered-maneuver': 2,
    'not-attempted:regroup': 1,
    'not-attempted:follow-direction': 1,
    'not-attempted:grenade': 1
  });
  assert.deepEqual(r26.causeKind, {
    bounding: 2,
    'at-slot-not-cover': 1,
    'left-slot': 2,
    'search-failed': 1,
    'pre-gated': 1,
    'not-attempted': 10
  });
  assert.equal(r26.notAttemptedStates['move controller hold'], 1, 'the state label is kept');
  assert.equal(r50.causes['not-attempted:no-trigger:move:no-contact'], 1, 'held at 50 m');
  assert.equal(
    r50.causes['not-attempted:no-trigger:move:no-skill-tick'],
    1,
    'far at 50 m: no skill tick reached him'
  );
  assert.equal(r26.openAtEnd, 0);
  /* #879 3h: the density tables. */
  {
    const near = r26.byNearest['<5m'];
    assert.deepEqual(Object.keys(r26.byNearest), ['<5m']);
    assert.deepEqual(
      [near.episodes, near.inCover, near.inStation, near.died, near.missed],
      [21, 1, 2, 1, 17]
    );
    assert.deepEqual(near.causeKind, r26.causeKind, '#879 3i: the one bin holds every miss, split by kind');
    assert.equal(sum(near.causes), 17);
  }
  assert.deepEqual(Object.keys(r26.byCandidates), ['2-3']);
  assert.deepEqual(Object.keys(r26.byNearestType), ['crater'], 'the nearest candidate is the hole');
  assert.deepEqual(r26.candidateTypes, { hedge: 42, crater: 21 }, 'candidates summed by type');
  assert.deepEqual(r50.byNearest['26-50m'], {
    episodes: 1,
    inCover: 0,
    inStation: 0,
    died: 0,
    missed: 1,
    causeKind: { 'not-attempted': 1 },
    causes: { 'not-attempted:no-trigger:move:no-skill-tick': 1 }
  });
  assert.equal(r50.byNearestType.wall.episodes, 1);
  assert.equal(r50.byCandidates['1'].episodes, 1);
  consistent(r26, 'stub 26m');
  consistent(r50, 'stub 50m');
}

/* 2. Squad Skills Lab: the battle ends the same with and without the probes; cover-eligibility, installed second,
   replaces the hook, and the episode probe chains it again, so it reports exactly what it reports alone. */
function play(withEpisodes, withElig) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  let P = null,
    E = null;
  if (withEpisodes) {
    new Function('window', PROBE)(w.root);
    P = w.root.BattleProbes['sc001-episodes'];
    P.start(sim);
  }
  if (withElig) {
    new Function('window', ELIG)(w.root);
    E = w.root.BattleProbes['cover-eligibility'];
    E.start(sim);
  }
  let acc = 0;
  for (let i = 0; i < 600; i++) {
    w.lab.advance(1);
    acc += 0.15;
    if (acc >= 1 - 1e-9) {
      acc -= 1;
      if (P) P.sample(sim);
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
  return {
    episodes: P && P.report(sim),
    elig: E && E.report(sim),
    end,
    observer: w.root.BattleCoverEligibilityObserver
  };
}
const both = play(true, true),
  alone = play(true, false),
  eligAlone = play(false, true),
  none = play(false, false);
assert.deepEqual(both.end, none.end, 'observe only: both probes');
assert.deepEqual(alone.end, none.end, 'observe only: the episode probe alone');
assert.deepEqual(
  both.elig,
  eligAlone.elig,
  'cover-eligibility counts every search with the episode probe chained'
);
assert.ok(both.elig.total && both.elig.total.searches > 0, 'fixture: the lab searches for cover');
assert.deepEqual(
  both.episodes,
  alone.episodes,
  'the episode probe sees the same calls with cover-eligibility'
);
assert.equal(both.observer, null, 'the hook is detached at report');
assert.equal(alone.observer, null, 'the hook is detached at report, alone');
const lab = both.episodes.byRadius['50m'];
assert.ok(lab.episodes > 0 && lab.inCover > 0, 'fixture: episodes, some in cover: ' + JSON.stringify(lab));
consistent(lab, 'lab 50m');
consistent(both.episodes.byRadius['26m'], 'lab 26m');
/* #879 unlock-single dig: an episode that ends search-failed:unlock-single carries the gate that held his nearest
   one-gate candidate (the lone lab man staged 6 m past his wall, as in cover-eligibility-probe-check). */
{
  const w = range('labMode=soldier&labRole=rifleman', { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  man.root.position.z = -6;
  w.root.BattleModules.unitsFor = s => [].concat(s.rosterOf('us') || [], s.rosterOf('ge') || []);
  new Function('window', PROBE)(w.root);
  const P = w.root.BattleProbes['sc001-episodes'];
  P.start(w.sim);
  let acc = 0;
  for (let i = 0; i < 400; i++) {
    w.lab.advance(1);
    acc += 0.15;
    if (acc >= 1 - 1e-9) {
      acc -= 1;
      P.sample(w.sim);
    }
  }
  const r = P.report(w.sim).byRadius['26m'];
  assert.ok(
    r.causes['search-failed:unlock-single:behind-order-line'] > 0,
    'the gate is named: ' + JSON.stringify(r.causes)
  );
  consistent(r, 'staged 26m');
}
/* #879 no-trigger measure, Engagement's side: BattleSoldierSkillObserver receives, each soldier-skill tick, the facts
   object select saw and select's choice, and attaching it changes nothing in the squad lab. */
{
  function labRun(withHook) {
    const w = range('labMode=squad', { controller: true }),
      seen = { calls: 0, keys: null, ids: {} };
    if (withHook)
      w.root.BattleSoldierSkillObserver = (s, b, drill, facts, id) => {
        seen.calls++;
        seen.keys = Object.keys(facts).sort();
        seen.ids[id || 'none'] = (seen.ids[id || 'none'] || 0) + 1;
      };
    for (let i = 0; i < 300; i++) w.lab.advance(1);
    const end = w.sim._roster.us
      .concat(w.sim._roster.ge)
      .map(m => [
        m.id,
        +m.root.position.x.toFixed(6),
        +m.root.position.z.toFixed(6),
        m.eng && m.eng.state,
        m.hp
      ]);
    return { seen, end };
  }
  const hooked = labRun(true),
    bare = labRun(false);
  assert.deepEqual(hooked.end, bare.end, 'the skill observer is observe-only');
  assert.ok(hooked.seen.calls > 0, 'it is called');
  assert.deepEqual(hooked.seen.keys, [
    'movingTask',
    'orderAhead',
    'ownCover',
    'personalContact',
    'reacting',
    'receivedRetreat'
  ]);
  assert.ok(
    hooked.seen.ids['take-cover'] > 0,
    'it sees take-cover chosen: ' + JSON.stringify(hooked.seen.ids)
  );
}
console.log(
  'sc001-episodes-probe-check: OK (lab 50 m: ' +
    lab.episodes +
    ' episodes, ' +
    lab.inCover +
    ' in cover; causes ' +
    JSON.stringify(lab.causes) +
    ')'
);
