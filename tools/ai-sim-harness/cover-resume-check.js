#!/usr/bin/env node
'use strict';
/* #879 item 1: a man pinned on his way to his own cover goes on to it once he can move (Engagement
   resumeOwnCover, reason 'soldier-skill:take-cover:resume'). ?coverResume=0 restores the old release and fresh
   search. Kit's measurement on #922 (9 battles): pins broke 68 of 95 interrupted S1 bounds; 23 of those men
   reached no cover within 30 s. All cases run under the real tactical controller (General tick every 0.45 s). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

const RESUME = 'soldier-skill:take-cover:resume';
/* The main snapshots below predate later behaviour changes, so those flags go off too (#879 U ?coverUnderFire,
   W1 ?coverOrderLine). */
const LATER_OFF = '&coverUnderFire=0&coverOrderLine=0&coverSearchRange=0';
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* The single-soldier lab with a far slot: reserved about 98 m away at 0.15 s. After a mid-bound pin the fresh
   search refuses every slot (leader-anchor-limit; docs/agents/testing/skills-lab.md), so on main he never goes on. */
function lone(query, opts) {
  opts = opts || {};
  const w = range('labMode=soldier&labRole=rifleman' + query, { controller: true });
  w.lab.configure({ targetDistanceM: 120, coverOffsetM: 100 });
  w.lab.applyTunables({ 'take-cover.maxRange': 120 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0],
    other = w.sim.rosterOf('ge')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  const reasons = new Set(),
    track = [];
  let slot = null;
  for (let i = 0; i < (opts.steps || 500); i++) {
    if (opts.onStep) opts.onStep(w, man, other, i);
    w.lab.advance(1);
    const e = man.eng;
    if (e.moveReason) reasons.add(e.moveReason);
    if (!slot && e.cover && e.cover.slotId) slot = { id: e.cover.slotId, x: e.cover.x, z: e.cover.z };
    track.push([
      +w.sim.time.toFixed(2),
      +man.root.position.x.toFixed(4),
      +man.root.position.z.toFixed(4),
      e.state
    ]);
  }
  const reached = w.lab
    .snapshot()
    .soldier.timeline.some(r => r.reason === 'reached cover' && r.cover && r.cover.id === slot.id);
  return { w, man, reasons, track, slot, reached, end: man.root.position };
}

test('pinned mid-bound, he goes on to the same slot when the pin lapses (fails on main)', () => {
  const r = lone('&labPin=4&labPinAt=20');
  assert.equal(r.slot.id, 'cover:0:3', 'fixture: the far slot');
  assert.ok(r.reasons.has(RESUME), 'the bound restarts as a resume');
  assert.ok(r.reached, 'he reaches the slot he was pinned on the way to');
  assert.ok(gap(r.end, r.slot) < 0.5, 'and ends there (' + gap(r.end, r.slot).toFixed(2) + ' m)');
});

test('?coverResume=0 is the old behavior: he fights from where the pin caught him', () => {
  const r = lone('&labPin=4&labPinAt=20&coverResume=0');
  assert.ok(!r.reasons.has(RESUME), 'no resume');
  assert.ok(!r.reached, 'he never reaches the slot');
  assert.ok(gap(r.end, r.slot) > 50, 'he ends far short (' + gap(r.end, r.slot).toFixed(1) + ' m)');
});

test('an uninterrupted bound is unchanged by the flag (same track, no resume)', () => {
  const on = lone(''),
    off = lone('&coverResume=0');
  assert.ok(on.reached && !on.reasons.has(RESUME), 'fixture: he arrives without a resume');
  assert.deepEqual(on.track, off.track);
});

test('he does not resume to a slot another man holds by then', () => {
  let held = false;
  const r = lone('&labPin=4&labPinAt=20', {
    /* While he is pinned (21 s), the stationary GE man takes the slot with a route claim of his own. */
    onStep(w, man, other) {
      if (held || w.sim.time < 21) return;
      const C = w.root.BattleCoverPositions,
        slot = C.candidatesWhere(man, w.sim, other, 120, s => s.id === 'cover:0:3').find(
          c => c.slotId === 'cover:0:3'
        );
      assert.ok(slot, 'fixture: the slot is still a candidate during the pin');
      other._tacticalRoute = { coverSlotId: 'cover:0:3' };
      assert.ok(C.reserve(other, w.sim, slot.slot, 'route'), 'fixture: the other man holds it');
      held = true;
    }
  });
  assert.ok(held, 'fixture: the slot was taken during the pin');
  assert.ok(!r.reasons.has(RESUME), 'no resume to a held slot');
  assert.ok(!r.reached, 'and he does not end up there');
});

test('same seed, same resume', () => {
  const a = lone('&labPin=4&labPinAt=20'),
    b = lone('&labPin=4&labPinAt=20');
  assert.deepEqual(a.track, b.track);
});

/* The squad lab (20 v 10): five non-leaders pinned 3 s, two seconds into their S1 bounds. On main three go back
   through the fresh search and two are taken by the controller's march drill. */
function squad(query) {
  const w = range('labMode=squad' + query, { controller: true }),
    sim = w.sim,
    pinned = new Map();
  for (let i = 0; i < 300; i++) {
    w.lab.advance(1);
    for (const m of sim._roster.us) {
      const e = m.eng || {},
        p = pinned.get(m);
      if (
        !p &&
        e.state === 'bound' &&
        e.moveReason === 'soldier-skill:take-cover' &&
        sim.time - e.since > 2 &&
        !w.root.SquadAI.isLeader(m)
      ) {
        w.root.SquadAI.pin(m, sim, 3);
        pinned.set(m, { slot: e.cover.slotId, resumed: false, reached: false });
      } else if (p) {
        if (e.moveReason === RESUME) p.resumed = true;
        if (
          e.state === 'engage' &&
          e.transition.reason === 'reached cover' &&
          e.cover &&
          e.cover.slotId === p.slot
        )
          p.reached = true;
      }
    }
  }
  return [...pinned.values()];
}

test('squad lab: every man pinned on his way goes on to his own slot', () => {
  const on = squad(''),
    off = squad('&coverResume=0' + LATER_OFF);
  assert.equal(on.length, 5, 'fixture: five men pinned mid-bound');
  assert.ok(
    on.every(p => p.resumed && p.reached),
    'all five resume and arrive: ' + JSON.stringify(on)
  );
  assert.ok(
    off.every(p => !p.resumed),
    'no resume under ?coverResume=0'
  );
  assert.equal(
    off.filter(p => p.reached).length,
    3,
    'off: three get back through the fresh search, as on main'
  );
});

/* #924 diagnosis (Kit, 9 battles): 15 of the 26 pinned men who reached no cover lost it to a cower or freeze. The
   lone far-slot case again, under ?stressAct=cower: at 20 s he is rattled (stress 0.6) and under fire (a 2 s pin), so
   he cowers mid-bound. Returns his track hash, his own-cover slot through the reaction, and whether he arrived. */
function cowered(flag) {
  const w = range('labMode=soldier&labRole=rifleman&stressAct=cower' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 120, coverOffsetM: 100 });
  w.lab.applyTunables({ 'take-cover.maxRange': 120 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []),
    frames = [],
    reasons = new Set(),
    duringCower = new Set();
  let staged = false;
  for (let i = 0; i < 500; i++) {
    if (!staged && w.sim.time >= 20 && man.eng.state === 'bound') {
      const m = w.root.BattleSoldierMind.of(man);
      m.stress = m.pub = 0.6;
      m.at = w.sim.time;
      w.root.SquadAI.pin(man, w.sim, 2);
      staged = true;
    }
    w.lab.advance(1);
    if (man.eng.state === 'cower') duringCower.add((man.eng.ownCover && man.eng.ownCover.slotId) || null);
    if (man.eng.moveReason) reasons.add(man.eng.moveReason);
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          m.target ? m.target.id : null,
          (m.eng && m.eng.ownCover && m.eng.ownCover.slotId) || null
        ])
      );
  }
  return {
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex'),
    reasons,
    duringCower,
    reached: w.lab
      .snapshot()
      .soldier.timeline.some(r => r.reason === 'reached cover' && r.cover && r.cover.id === 'cover:0:3'),
    end: man.root.position
  };
}
const SLOT = { x: 3.1667, z: 38.175 };
test('cowered mid-bound, he keeps his own cover through it and goes on when it ends (fails on f76b6813)', () => {
  const r = cowered('');
  assert.ok(r.reasons.has('rattled under fire'), 'fixture: he cowered');
  assert.deepEqual([...r.duringCower], ['cover:0:3'], 'he keeps the record while he cowers');
  assert.ok(r.reasons.has(RESUME) && r.reached, 'he resumes when the cower ends and reaches the slot');
  assert.ok(gap(r.end, SLOT) < 0.5, 'and ends there (' + gap(r.end, SLOT).toFixed(2) + ' m)');
});
test('?coverResumeReaction=0: the cower releases it, as on main; ?coverResume=0 too', () => {
  for (const flag of ['&coverResumeReaction=0', '&coverResume=0']) {
    const r = cowered(flag + LATER_OFF);
    assert.ok(r.reasons.has('rattled under fire'), flag + ': fixture: he cowered');
    assert.deepEqual([...r.duringCower], [null], flag + ': released as he went to ground');
    assert.ok(!r.reasons.has(RESUME) && !r.reached, flag + ': no resume, no arrival');
    /* Track hash as on main c196b391, where neither flag exists (produced from a c196b391 worktree). */
    assert.equal(
      r.hash,
      '1c1638abaa0cde2fb495ba343c414e3da2631923ee364fa16b67006948346b3c',
      flag + ': = main'
    );
  }
});

/* Same-seed equivalence: under ?coverResume=0 every man's position, state, life, target and own-cover slot, every
   5 lab steps, in the lone pinned case (500 steps) and the squad pinned case (300 steps), hash as on main c196b391,
   where the flag does not exist. Produced from a c196b391 worktree; never regenerate it from a newer head. */
function offSnapshots() {
  function frames(w, steps, onStep) {
    const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []),
      out = [];
    for (let i = 0; i < steps; i++) {
      if (onStep) onStep(w, i);
      w.lab.advance(1);
      if (i % 5 === 0)
        out.push(
          all().map(m => [
            m.id,
            +m.root.position.x.toFixed(4),
            +m.root.position.z.toFixed(4),
            m.eng && m.eng.state,
            m.dead ? 1 : 0,
            m.target ? m.target.id : null,
            (m.eng && m.eng.ownCover && m.eng.ownCover.slotId) || null
          ])
        );
    }
    return crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex');
  }
  const lone = range('labMode=soldier&labRole=rifleman&labPin=4&labPinAt=20&coverResume=0' + LATER_OFF, {
    controller: true
  });
  lone.lab.configure({ targetDistanceM: 120, coverOffsetM: 100 });
  lone.lab.applyTunables({ 'take-cover.maxRange': 120 });
  lone.lab.reset();
  if (!lone.root.BattleTacticalController.controls(lone.sim, lone.sim.rosterOf('us')[0].squad))
    lone.root.BattleModules.runHook('onBattleStart', lone.sim, {});
  const pinned = new Set(),
    sq = range('labMode=squad&coverResume=0' + LATER_OFF, { controller: true });
  return {
    lonePinned: frames(lone, 500),
    squadPinned: frames(sq, 300, w => {
      for (const m of w.sim._roster.us) {
        const e = m.eng || {};
        if (
          !pinned.has(m) &&
          e.state === 'bound' &&
          e.moveReason === 'soldier-skill:take-cover' &&
          w.sim.time - e.since > 2 &&
          !w.root.SquadAI.isLeader(m)
        ) {
          w.root.SquadAI.pin(m, w.sim, 3);
          pinned.add(m);
        }
      }
    })
  };
}
test('same-seed equivalence: ?coverResume=0 is main c196b391 in both pinned cases', () => {
  assert.deepEqual(offSnapshots(), {
    lonePinned: '083584ce2dc608c84bb4c61dd931fda43a81df3c9f389e45c79c32426ce4f78e',
    squadPinned: '28ec6dcf77c17c4b3c0c64616a99e71b4894113d6be708312a56432c90f242bd'
  });
});

console.log('cover-resume-check: ' + n + ' passed');
