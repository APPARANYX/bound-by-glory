#!/usr/bin/env node
'use strict';
/* #879 R (?coverSearchRange=0 off): S1 take-cover searches out to 50 m instead of 26 m. #930's census (9 battles):
   for 78% of the take-cover searches that found no candidate, the nearest sheltering slot lay 26-50 m away. Under
   the real tactical controller (General tick every 0.45 s). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The single-soldier lab with the wall `offset` m ahead of him and the target 120 m away. */
function lone(flag, offset, steps) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 120, coverOffsetM: offset });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  const outcomes = {},
    frames = [],
    all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  w.root.BattleCausalInaction = {
    coverDecision(s, b, kind, code) {
      if (s === man) outcomes[code] = (outcomes[code] || 0) + 1;
    }
  };
  let bound = null;
  for (let i = 0; i < (steps || 300); i++) {
    w.lab.advance(1);
    if (!bound && man.eng.state === 'bound')
      bound = { slot: man.eng.cover.slotId, distance: man.eng.cover.distance, reason: man.eng.moveReason };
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
    bound,
    outcomes,
    reached: w.lab.snapshot().soldier.timeline.some(r => r.reason === 'reached cover'),
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex')
  };
}

test('cover 40 m away is found and reached (fails on main: out of the 26 m search)', () => {
  const r = lone('', 40);
  assert.ok(r.bound, 'he bounds: ' + JSON.stringify(r.outcomes));
  assert.equal(r.bound.reason, 'soldier-skill:take-cover');
  assert.ok(r.bound.distance > 26 && r.bound.distance <= 50, 'a slot beyond 26 m (' + r.bound.distance + ')');
  assert.ok(r.reached, 'and he reaches it');
});

test('?coverSearchRange=0: the same cover is out of range, as before', () => {
  const r = lone('&coverSearchRange=0', 40);
  assert.equal(r.bound, null, 'no bound');
  assert.ok(r.outcomes['no-viable-cover'] > 0 && !r.outcomes.selected, JSON.stringify(r.outcomes));
});

test('cover beyond 50 m is still out of range, with or without the flag', () => {
  for (const flag of ['', '&coverSearchRange=0']) {
    const r = lone(flag, 70, 120);
    assert.equal(r.bound, null, flag + ': no bound');
  }
});

test('cover inside 26 m is taken the same way under both arms', () => {
  const on = lone('', 5.5, 200),
    off = lone('&coverSearchRange=0', 5.5, 200);
  assert.ok(on.bound && off.bound, 'he takes the near wall in both');
  assert.equal(on.bound.slot, off.bound.slot, 'the same slot');
  assert.equal(on.hash, off.hash, 'the same track: the wider search changes nothing when cover is near');
});

/* Same-seed equivalence: under ?coverSearchRange=0 the 40 m staging and the squad lab hash as on main 7beedb32,
   where the flag does not exist. Produced from a 7beedb32 worktree; never regenerate from a newer head. */
function squadHash(flag) {
  const w = range('labMode=squad' + flag, { controller: true }),
    frames = [];
  for (let i = 0; i < 300; i++) {
    w.lab.advance(1);
    if (i % 5 === 0)
      frames.push(
        w.sim._roster.us
          .concat(w.sim._roster.ge)
          .map(m => [
            m.id,
            +m.root.position.x.toFixed(4),
            +m.root.position.z.toFixed(4),
            m.eng && m.eng.state,
            m.dead ? 1 : 0,
            (m.eng && m.eng.ownCover && m.eng.ownCover.slotId) || null
          ])
      );
  }
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
test('same-seed equivalence: ?coverSearchRange=0 is main 7beedb32', () => {
  assert.deepEqual(
    { staged: lone('&coverSearchRange=0', 40).hash, squad: squadHash('&coverSearchRange=0') },
    {
      staged: '6b67d9b8787f18274930543c99e90e41e24e0e28b6ed6e7c8f1d3eec6ee0411f',
      squad: '0ddf89de58902f7572593ec035d67dc442db5aff1f6edd6f1a0a327d2de09842'
    }
  );
});

console.log('cover-search-range-check: ' + n + ' passed');
