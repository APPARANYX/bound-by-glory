#!/usr/bin/env node
'use strict';
/* scripts/probes/under-fire-cover.js (#879, after #983): every man under fire in the open, followed 10 s: did he start
   a move to cover, and if not, why not. A stub world drives each start kind, each end and each no-start reason; then
   the squad Skills Lab under the real tactical controller shows the probe is observe-only, chains the two Engagement
   hooks without taking a call from cover-eligibility, and every table adds up. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { range } = require('./fixtures/soldier-skills-lab-fixture');
const PROBE = fs.readFileSync(path.join(__dirname, '../../scripts/probes/under-fire-cover.js'), 'utf8');
const SC001 = fs.readFileSync(path.join(__dirname, '../../scripts/probes/sc001-episodes.js'), 'utf8');
const ELIG = fs.readFileSync(path.join(__dirname, '../../scripts/probes/cover-eligibility.js'), 'utf8');
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const OUT = ['inCover', 'inStation', 'died', 'open'];

function consistent(r, label) {
  assert.equal(
    OUT.reduce((a, k) => a + r[k], 0),
    r.episodes,
    label + ': one end each'
  );
  assert.equal(sum(r.outcomeStarted) + sum(r.outcomeNoStart), r.episodes, label + ': started or not, each');
  assert.equal(sum(r.outcomeStarted), r.started, label + ': started');
  assert.equal(r.outcomeNoStart.open + r.outcomeNoStart.died, r.noStart, label + ': no start = open or dead');
  assert.equal(sum(r.noStartCauses), r.noStart, label + ': one reason per no-start');
  assert.equal(sum(r.noStartKind), r.noStart, label + ': one kind per no-start');
  assert.equal(sum(r.noStartPinnedShare), r.noStart, label + ': one pin bin per no-start');
  assert.equal(sum(r.notStartedStates), r.noStart, label + ': one state label per no-start');
  assert.equal(sum(r.startedBy), r.started, label + ': one kind per start');
  assert.equal(sum(r.startLatency), r.started, label + ': one latency per start');
  assert.equal(sum(r.trouble), r.episodes, label + ': one trouble source each');
  assert.equal(sum(r.pinnedShare), r.episodes, label + ': one pin bin each');
  const bins = Object.values(r.bySlot);
  for (const k of ['episodes', 'started', 'noStart', 'inCover', 'inStation', 'died', 'open'])
    assert.equal(
      bins.reduce((a, b) => a + b[k], 0),
      r[k],
      label + ': bySlot ' + k
    );
  bins.forEach(b => assert.equal(sum(b.noStartCauses), b.noStart, label + ': a bin reasons each no-start'));
  assert.equal(
    sum(r.noSlotRaw),
    (r.bySlot['no-slot'] || { episodes: 0 }).episodes,
    label + ': raw bin per no-slot'
  );
  const cases = Object.values(r.byCase);
  for (const k of ['episodes', 'started', 'noStart', 'inCover', 'inStation', 'died', 'open'])
    assert.equal(
      cases.reduce((a, b) => a + b[k], 0),
      r[k],
      label + ': byCase ' + k
    );
  cases.forEach(b => assert.equal(sum(b.noStartCauses), b.noStart, label + ': a case reasons each no-start'));
  cases.forEach(b => assert.equal(sum(b.startedBy), b.started, label + ': a case kinds each start'));
  for (const b of cases) {
    const { already, fresh, unobserved } = b.outcomeByStart;
    const moving = Object.entries(b.startedBy).reduce(
      (n, [k, v]) => n + (k.startsWith('already-') ? v : 0),
      0
    );
    assert.equal(sum(already), moving, label + ': moving on entry');
    assert.equal(sum(fresh), b.started - moving, label + ': starts after entry');
    for (const k of OUT) assert.equal(already[k] + fresh[k] + unobserved[k], b[k], label + ': by start ' + k);
  }
  assert.equal(sum(r.beliefSource), r.episodes, label + ': one belief source each');
  Object.keys(r.noStartKind).forEach(k => assert.ok(['search-failed', 'pre-gated', 'held'].includes(k), k));
}

/* The runner schedules each sample from the last actual tick. With 0.15 s steps a one-second
   probe sees +9.45 s and +10.50 s, missing a brief arrival and accepting a late one. */
function episode(step, update) {
  const foe = { root: { position: { x: 0, z: 40 } } },
    man = { id: 1, faction: 'us', target: foe, root: { position: { x: 0, z: 0 } }, eng: { state: 'pinned' } },
    sim = { time: 0 },
    root = {
      BattleModules: { unitsFor: () => [man] },
      BattleObstacleField: { coverPotentialAt: (o, x) => (x ? 0.8 : 1) },
      BattleEngagement: { underFireNow: s => !!s.target },
      BattleCoverPositions: { candidates: () => [{ distance: 3 }] },
      BattleTacticalPositions: { current: s => s.station }
    };
  new Function('window', SC001)(root);
  new Function('window', PROBE)(root);
  const probes = Object.values(root.BattleProbes).map(p => ({ p, next: 0 }));
  probes.forEach(({ p }) => p.start(sim));
  for (let i = 0; i * step <= 11; i++) {
    sim.time += step;
    update(i, man, root, sim, foe);
    for (const q of probes)
      if (sim.time + 1e-9 >= q.next) {
        q.p.sample(sim);
        q.next = sim.time + (+q.p.every || 0);
      }
  }
  const sc = root.BattleProbes['sc001-episodes'].report(sim).byRadius;
  return [root.BattleProbes['under-fire-cover'].report(sim).total, sc['26m'], sc['50m']];
}
for (const [step, tick, expected, brief] of [
  [0.15, 68, 0],
  [0.15, 66, 1],
  [0.1, 100, 1],
  [0.15, 2, 1, true]
]) {
  const reports = episode(step, (i, s) => {
    s.root.position.x = +(brief ? i === tick : i >= tick);
  });
  for (const r of reports) {
    assert.equal(r.episodes, 1);
    assert.equal(r.inCover, expected, 'first arrival at +' + tick * step + ' s');
  }
}
{
  const [r, ...radii] = episode(0.15, (i, s) => {
    if (i === 67) s.eng = { state: 'bound', cover: { x: 3, z: 0 } };
  });
  assert.equal(r.started, 0, 'no start after the deadline');
  for (const q of radii) assert.deepEqual(q.causes, { 'not-attempted:pinned': 1 });
}
/* A controller move, crawl or dive may already be sheltering on the first observed movement
   tick. None requires a personal search event. Dead actors can keep stale movement state. */
for (const [kind, eng] of [
  ['controller-bound', { state: 'bound', cover: { x: 1, z: 0 } }],
  [
    'own-take-cover',
    { state: 'bound', cover: { x: 1, z: 0 }, moveReason: 'soldier-skill:take-cover pinned-crawl' }
  ],
  ['flee-to-cover', { state: 'flee', fleeCover: { x: 1, z: 0 } }]
]) {
  const [r] = episode(0.15, (i, s) => {
    if (i === 2) {
      s.eng = eng;
      s.root.position.x = 1;
    }
  });
  assert.equal(r.startedBy[kind], 1, 'arrival step records ' + kind);
  assert.equal(r.byCase.target.outcomeByStart.fresh.inCover, 1);
}
{
  const [r] = episode(0.15, (i, s) => {
    if (i === 2) {
      s.dead = true;
      s.eng = { state: 'bound', cover: { x: 1, z: 0 } };
    }
  });
  assert.equal(r.byCase.target.outcomeByStart.unobserved.died, 1);
}
for (const end of ['inCover', 'died', 'inStation']) {
  const [r, ...radii] = episode(0.15, (i, s, root, sim) => {
    if (i !== 2) return;
    root.BattleCoverEligibilityObserver(s, sim, 'search', 'selected', { outcome: 'selected' });
    if (end === 'inCover') s.root.position.x = 1;
    if (end === 'died') s.dead = true;
    if (end === 'inStation') s.station = { occupiedAt: sim.time };
  });
  for (const q of [r, ...radii]) assert.equal(q[end], 1, end);
  assert.equal(r.outcomeStarted[end], 1, 'selection before ' + end + ' on the same tick');
  assert.equal(r.byCase.target.outcomeByStart.fresh[end], 1);
}
{
  const [r, ...radii] = episode(0.15, (i, s, root, sim) => {
    if (i === 67) {
      root.BattleCoverEligibilityObserver(s, sim, 'search', 'selected', { outcome: 'selected' });
      s.dead = true;
    }
  });
  assert.equal(r.byCase.target.outcomeByStart.unobserved.open, 1);
  for (const q of [r, ...radii]) assert.equal(q.died, 0, 'ignore death after +10 s');
}
for (const tick of [2, 7]) {
  const reports = episode(0.15, (i, s, root, sim, foe) => {
    s.target = i === tick ? foe : null;
  });
  for (const r of reports)
    assert.equal(r.episodes + r.openAtEnd, tick === 7 ? 1 : 0, 'enrollment stays on the one-second cadence');
}

/* 1. Stub world. Cover potential is good only at x >= 100. Every man is under fire but 'calm'; the trouble is his
   target at z = 40, except 'heard' (no target, an incoming-fire contact) and 'blind' (no target, no contact). */
{
  let calls = 0,
    skillCalls = 0;
  const before = () => calls++,
    station = new Map(),
    foe = { dead: false, root: { position: { x: 0, z: 40 } } },
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleObstacleField: { coverPotentialAt: (o, x) => (x >= 100 ? 0.5 : 1) },
      BattleEngagement: { underFireNow: s => s.id !== 'calm' },
      SquadAI: { soldierContact: s => (s.id === 'heard' ? { source: 'incoming', x: 5, z: 30 } : null) },
      /* 'open' men have no usable slot; their nearest raw slot is 20 m off. Everyone else has one 3 m off. */
      BattleCoverPositions: {
        candidates: (s, sim, t) =>
          s.id.indexOf('open') === 0 || s.id === 'blind' ? [] : [{ distance: 3 }, { distance: 9 }],
        snapshot: () => [{ x: 0, z: -20 }]
      },
      BattleSquadTransport: { carrierId: s => (s.id === 'rider' ? 7 : null) },
      BattleTacticalPositions: {
        current: s => (station.has(s.id) ? { occupiedAt: station.get(s.id) } : null)
      },
      BattleSquadStability: { controllerBound: { role: () => null } },
      BattleCoverEligibilityObserver: before,
      BattleSoldierSkillObserver: () => skillCalls++
    };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['under-fire-cover'];
  const man = (id, eng, extra) =>
    Object.assign(
      { id, faction: 'us', dead: false, target: foe, root: { position: { x: 0, z: 0 } }, eng },
      extra || {}
    );
  const own = 'soldier-skill:take-cover',
    M = {
      takes: man('takes', { state: 'engage' }),
      dives: man('dives', { state: 'engage' }),
      ctrl: man('ctrl', { state: 'engage' }),
      moving: man('moving', { state: 'bound', moveReason: own, cover: { x: 3, z: 0 } }),
      arrives: man('arrives', { state: 'engage' }),
      pinned: man('pinned', { state: 'pinned' }, { suppressedUntil: 99 }),
      cowers: man('cowers', { state: 'cower' }),
      searches: man('searches', { state: 'engage' }),
      gated: man('gated', { state: 'engage' }),
      heard: man('heard', { state: 'alert' }, { target: null }),
      blind: man('blind', { state: 'alert' }, { target: null }),
      openDies: man('openDies', { state: 'engage' }),
      openWalks: man('openWalks', { state: 'advance' }),
      walks: man('walks', { state: 'station' }),
      rider: man('rider', { state: 'engage' }),
      covered: man('covered', { state: 'engage' }, { root: { position: { x: 100, z: 0 } } }),
      calm: man('calm', { state: 'engage' })
    },
    sim = { time: 0, men: Object.values(M) };
  P.start(sim);
  assert.notEqual(root.BattleCoverEligibilityObserver, before, 'the probe installs its own observer');
  const O = (s, stage, code, tally) => root.BattleCoverEligibilityObserver(s, sim, stage, code, tally);
  for (let t = 0; t <= 12; t++) {
    sim.time = t;
    if (t === 2) O(M.takes, 'search', 'selected', { outcome: 'selected', cooc: { candidates: 2 } });
    if (t === 3) M.dives.eng = { state: 'flee', fleeCover: { x: 3, z: 0 } };
    if (t === 4)
      M.ctrl.eng = { state: 'bound', moveReason: 'controller:covered-bound', cover: { x: 3, z: 0 } };
    if (t === 5) M.arrives.eng = { state: 'bound', moveReason: own, cover: { x: 100, z: 0 } };
    if (t === 6) M.arrives.root.position.x = 100;
    if (t === 2 || t === 5)
      O(M.searches, 'search', 'none', { outcome: 'none', cooc: { candidates: 2, geometricPass: true } });
    if (t >= 1 && t <= 3) O(M.gated, 'pre-gate', 'cadence');
    if (t === 4) O(M.gated, 'pre-gate', 'reloading');
    if (t >= 1)
      root.BattleSoldierSkillObserver(
        M.heard,
        sim,
        'watch',
        { personalContact: true, ownCover: false },
        null
      );
    if (t === 4) M.openDies.dead = true;
    if (t === 7) station.set('walks', 7);
    /* walks into cover after the window: no new episode inside 60 s */
    if (t === 11) M.openWalks.root.position.x = 100;
    P.sample(sim);
  }
  const rep = P.report(sim),
    r = rep.total;
  assert.equal(root.BattleCoverEligibilityObserver, before, 'the report restores the observer it chained');
  assert.equal(calls, 7, 'the observer installed before keeps every call');
  assert.equal(skillCalls, 12, 'the skill observer installed before keeps every call');
  assert.equal(r.episodes, 14, 'no episode for the rider, the man in cover or the calm man');
  assert.equal(r.men, 14);
  assert.deepEqual(r.startedBy, {
    'own-take-cover': 2,
    'flee-to-cover': 1,
    'controller-bound': 1,
    'already-own-take-cover': 1
  });
  assert.deepEqual(r.startLatency, { '1.5-3.5s': 2, '3.5-10s': 2, already: 1 });
  assert.deepEqual(r.outcomeStarted, { inCover: 1, inStation: 0, died: 0, open: 4 });
  assert.deepEqual(r.outcomeNoStart, { inCover: 0, inStation: 1, died: 1, open: 7 });
  assert.deepEqual(r.noStartCauses, {
    'held:pinned': 1,
    'held:reaction:cower': 1,
    'search-failed:blocked-late': 1,
    'pre-gated:reloading': 1,
    'held:no-trigger:alert:no-skill': 1,
    'held:no-trigger:alert:no-skill-tick': 1,
    'held:no-trigger:engage:no-skill-tick': 1,
    'held:no-trigger:advance:no-skill-tick': 1
  });
  assert.deepEqual(r.trouble, { target: 12, incoming: 1, none: 1 });
  assert.deepEqual(r.noStartPinnedShare, { '>=50%': 1, '0': 7 });
  assert.equal(r.bySlot['slot<5m'].episodes, 11);
  assert.deepEqual(
    [r.bySlot['no-slot'].episodes, r.bySlot['no-slot'].noStart, r.bySlot['no-slot'].died],
    [3, 3, 1],
    'blind (no trouble) and the two open men'
  );
  assert.deepEqual(r.noSlotRaw, { '15-26m': 3 });
  assert.deepEqual(
    Object.fromEntries(Object.entries(r.byCase).map(([k, v]) => [k, v.episodes])),
    { target: 12, incoming: 1, 'no-belief': 1 },
    'cases follow take-cover: target first, then his own belief'
  );
  assert.deepEqual(r.beliefSource, { target: 12, incoming: 1, none: 1 });
  assert.equal(r.openAtEnd, 0);
  consistent(r, 'stub');
  consistent(rep.bySide.us, 'stub us');
}

/* 1b. byCase (#1041): with no target, the belief's source and a usable slot against that belief name the case. 'told'
   and 'seen' have a slot against their belief (x < 50), 'heard' only a slot against a far belief it does not hold, 'odd'
   holds a source take-cover never reads. Nobody moves. */
{
  const beliefs = {
      told: { source: 'told', x: 10, z: 30 },
      seen: { source: 'seen', x: 20, z: 30 },
      heard: { source: 'heard', x: 80, z: 30 },
      inc: { source: 'incoming', x: 5, z: 30 },
      odd: { source: 'rumour', x: 5, z: 30 },
      nan: { source: 'told', x: NaN, z: 30 }
    },
    root = {
      BattleModules: { unitsFor: sim => sim.men },
      BattleObstacleField: { coverPotentialAt: () => 1 },
      BattleEngagement: { underFireNow: () => true },
      SquadAI: { soldierContact: s => beliefs[s.id] || null },
      BattleCoverPositions: {
        candidates: (s, sim, t) => (t && t.x < 50 ? [{ distance: 4 }] : []),
        snapshot: () => []
      },
      BattleSquadStability: { controllerBound: { role: () => null } }
    };
  new Function('window', PROBE)(root);
  const P = root.BattleProbes['under-fire-cover'],
    foe = { dead: false, root: { position: { x: 0, z: 40 } } },
    men = ['told', 'seen', 'heard', 'inc', 'odd', 'nan', 'blind', 'aimed'].map(id => ({
      id,
      faction: 'ge',
      dead: false,
      target: id === 'aimed' ? foe : null,
      root: { position: { x: 0, z: 0 } },
      eng: { state: 'alert' }
    })),
    sim = { time: 0, men };
  P.start(sim);
  for (let t = 0; t <= 11; t++) {
    sim.time = t;
    P.sample(sim);
  }
  const r = P.report(sim).total;
  assert.deepEqual(Object.fromEntries(Object.entries(r.byCase).map(([k, v]) => [k, v.episodes])), {
    'belief-slot': 2,
    'belief-no-slot': 1,
    incoming: 1,
    'no-belief': 3,
    target: 1
  });
  assert.deepEqual(r.beliefSource, {
    told: 1,
    seen: 1,
    heard: 1,
    incoming: 1,
    rumour: 1,
    none: 2,
    target: 1
  });
  assert.equal(r.byCase['belief-slot'].noStart, 2, 'nobody moved');
  consistent(r, 'cases');
}

/* 2. Squad Skills Lab: the battle ends the same with and without the probe; cover-eligibility, installed second,
   replaces the hook and this probe chains it again, so cover-eligibility reports exactly what it reports alone. */
function play(withProbe, withElig) {
  const w = range('labMode=squad', { controller: true }),
    sim = w.sim;
  w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
  let P = null,
    E = null;
  if (withProbe) {
    new Function('window', PROBE)(w.root);
    P = w.root.BattleProbes['under-fire-cover'];
    P.start(sim);
  }
  if (withElig) {
    new Function('window', ELIG)(w.root);
    E = w.root.BattleProbes['cover-eligibility'];
    E.start(sim);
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
  return {
    report: P && P.report(sim),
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
assert.deepEqual(alone.end, none.end, 'observe only: this probe alone');
assert.deepEqual(both.elig, eligAlone.elig, 'cover-eligibility counts every search with this probe chained');
assert.deepEqual(both.report, alone.report, 'this probe sees the same calls with cover-eligibility');
assert.equal(both.observer, null, 'the hook is detached at report');
const lab = alone.report.total;
assert.ok(lab.episodes > 0, 'fixture: men come under fire in the lab: ' + JSON.stringify(lab));
consistent(lab, 'lab');

/* 3. Kiro on #1035: with sc001-episodes, which chains the same two hooks, in either run_probe order (start both, sample
   both each second, report both), each hook call reaches both probes and the hook installed before once, never
   recursing; the reports restore the hooks installed before, in either report order. */
for (const order of [
  ['sc001-episodes', 'under-fire-cover'],
  ['under-fire-cover', 'sc001-episodes']
])
  for (const reportOrder of [order, order.slice().reverse()]) {
    const seen = { cover: 0, skill: 0 },
      cover0 = () => seen.cover++,
      skill0 = () => seen.skill++,
      foe = { dead: false, root: { position: { x: 0, z: 40 } } },
      root = {
        BattleModules: { unitsFor: sim => sim.men },
        BattleObstacleField: { coverPotentialAt: () => 1 },
        BattleEngagement: { underFireNow: () => true },
        BattleCoverPositions: { candidates: () => [{ distance: 3 }], snapshot: () => [] },
        BattleSquadStability: { controllerBound: { role: () => null } },
        BattleCoverEligibilityObserver: cover0,
        BattleSoldierSkillObserver: skill0
      };
    new Function('window', SC001)(root);
    new Function('window', PROBE)(root);
    const man = {
        id: 'm',
        faction: 'us',
        dead: false,
        target: foe,
        root: { position: { x: 0, z: 0 } },
        eng: { state: 'engage' }
      },
      sim = { time: 0, men: [man] },
      P = order.map(n => root.BattleProbes[n]);
    P.forEach(p => p.start(sim));
    for (let t = 0; t <= 4; t++) {
      sim.time = t;
      P.forEach(p => p.sample(sim));
      root.BattleCoverEligibilityObserver(man, sim, 'search', 'none', {
        outcome: 'none',
        cooc: { candidates: 2, geometricPass: true }
      });
      root.BattleSoldierSkillObserver(man, sim, 'fire', { personalContact: true }, null);
    }
    assert.deepEqual(seen, { cover: 5, skill: 5 }, order + ': the hook installed before gets each call once');
    sim.time = 11;
    P.forEach(p => p.sample(sim));
    const reps = {};
    reportOrder.forEach(n => (reps[n] = root.BattleProbes[n].report(sim)));
    assert.equal(
      root.BattleCoverEligibilityObserver,
      cover0,
      order + ' / ' + reportOrder + ': cover hook restored'
    );
    assert.equal(
      root.BattleSoldierSkillObserver,
      skill0,
      order + ' / ' + reportOrder + ': skill hook restored'
    );
    assert.equal(
      reps['under-fire-cover'].total.noStartCauses['search-failed:blocked-late'],
      1,
      order + ': under-fire-cover saw the searches'
    );
    assert.equal(
      reps['sc001-episodes'].byRadius['26m'].causes['search-failed:blocked-late'],
      1,
      order + ': sc001-episodes saw the searches'
    );
  }

/* 4. The squad lab with both chaining probes and cover-eligibility: the battle ends the same, and sc001-episodes and
   cover-eligibility report exactly what they report without this probe. */
{
  function run(withUnder) {
    const w = range('labMode=squad', { controller: true }),
      sim = w.sim;
    w.root.BattleModules.unitsFor = s => s._roster.us.concat(s._roster.ge);
    const names = ['cover-eligibility', 'sc001-episodes'].concat(withUnder ? ['under-fire-cover'] : []);
    new Function('window', ELIG)(w.root);
    new Function('window', SC001)(w.root);
    if (withUnder) new Function('window', PROBE)(w.root);
    const P = names.map(n => w.root.BattleProbes[n]);
    P.forEach(p => p.start(sim));
    for (let i = 0; i < 600; i++) {
      w.lab.advance(1);
      P.forEach(p => p.sample && p.sample(sim));
    }
    const out = {};
    names.forEach((n, i) => (out[n] = P[i].report(sim)));
    out.end = sim._roster.us
      .concat(sim._roster.ge)
      .map(m => [
        m.id,
        +m.root.position.x.toFixed(6),
        +m.root.position.z.toFixed(6),
        m.eng && m.eng.state,
        m.hp
      ]);
    out.hooks = [w.root.BattleCoverEligibilityObserver, w.root.BattleSoldierSkillObserver];
    return out;
  }
  const withU = run(true),
    without = run(false);
  assert.deepEqual(withU.end, without.end, 'observe only, three probes');
  assert.deepEqual(
    withU['sc001-episodes'],
    without['sc001-episodes'],
    'sc001-episodes unchanged beside this probe'
  );
  assert.deepEqual(
    withU['cover-eligibility'],
    without['cover-eligibility'],
    'cover-eligibility unchanged beside it'
  );
  assert.ok(withU['under-fire-cover'].total.episodes > 0, 'lab episodes with all three');
  consistent(withU['under-fire-cover'].total, 'lab, three probes');
}
console.log('under-fire-cover-probe-check: OK (lab: ' + JSON.stringify(lab) + ')');
