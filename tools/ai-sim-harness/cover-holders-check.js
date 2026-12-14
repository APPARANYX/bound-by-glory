#!/usr/bin/env node
'use strict';
/* #879 3e (?coverHolders=0 off): a spare base-of-fire holder may take cover near him. #944 (10 battles): 45 of the
   26 m SC-001 misses were men whose bound-lease role was `cover`, held in the open with cover in reach, because every
   lease holder counted as a moving task. Now a holder the lease's support stays met without (module 16
   controllerBound.spare; tactical-covered-maneuver-check tests it on a real lease), and who is not a named supporter
   of an open covered-maneuver window, runs S1 take-cover out to 15 m. The lone-soldier lab under the real tactical
   controller, with his lease role and spare answer stubbed. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The lone rifleman with the wall `offset` m ahead and the target 120 m away. `lease` stubs his lease role and
   whether he is spare; `supporter` names him a supporter of an open covered-maneuver window (13e names supporters
   by string id). With `late`, the lease takes him only once he is already bounding to a slot of his own. */
function lone(flag, offset, lease, supporter, steps, late) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 120, coverOffsetM: offset });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  const install = () => {
    const B = w.root.BattleSquadStability.controllerBound;
    B.role = s => (s === man ? lease.role : null);
    B.spare = s => s === man && lease.spare;
  };
  if (lease && !late) install();
  if (supporter) {
    const CM = w.root.BattleTacticalCoveredManeuver,
      summary = CM.summary;
    CM.summary = sq =>
      sq === man.squad ? { pendingCover: true, supporters: [String(man.id)] } : summary(sq);
  }
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []),
    frames = [];
  let bound = null;
  for (let i = 0; i < (steps || 300); i++) {
    w.lab.advance(1);
    if (!bound && man.eng.state === 'bound') {
      bound = { slot: man.eng.cover.slotId, distance: man.eng.cover.distance, reason: man.eng.moveReason };
      if (lease && late) install();
    }
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          (m.eng && m.eng.ownCover && m.eng.ownCover.slotId) || null
        ])
      );
  }
  return {
    bound,
    reached: w.lab.snapshot().soldier.timeline.some(r => r.reason === 'reached cover'),
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex')
  };
}
const SPARE = { role: 'cover', spare: true },
  NEEDED = { role: 'cover', spare: false };

test('a spare holder takes the wall 7 m off and reaches it (fails on main: every holder is a moving task)', () => {
  const r = lone('', 8, SPARE);
  assert.ok(r.bound, 'he bounds');
  assert.equal(r.bound.reason, 'soldier-skill:take-cover');
  assert.ok(r.bound.distance <= 15, 'inside the holder range (' + r.bound.distance + ')');
  assert.ok(r.reached, 'and he reaches it');
  assert.equal(r.bound.slot, lone('', 8).bound.slot, 'the slot a man outside any lease takes');
});

test('a holder the support needs stays held', () => {
  assert.equal(lone('', 8, NEEDED).bound, null);
});

test('a mover stays the lease mover', () => {
  assert.equal(lone('', 8, { role: 'move', spare: true }).bound, null);
});

test('a named supporter of an open covered-maneuver window stays held', () => {
  assert.equal(lone('', 8, SPARE, true).bound, null);
});

test('a spare holder searches out to 15 m only; a man outside any lease still reaches 50 m', () => {
  assert.equal(lone('', 25, SPARE, false, 150).bound, null, 'the wall 23 m off is past the holder range');
  const free = lone('', 25, null, false, 150);
  assert.ok(free.bound && free.bound.distance > 15, 'the same wall for a man outside any lease');
});

test('a man bounding to his own slot 23 m off when the lease takes him as a spare holder lets it go', () => {
  const free = lone('', 25, null, false, 150);
  assert.ok(free.reached, 'outside any lease he reaches the 23 m slot');
  const r = lone('', 25, SPARE, false, 150, true);
  assert.ok(r.bound && r.bound.distance > 15, 'he was bounding to a slot past the holder range');
  assert.equal(r.reached, false, 'as a spare holder he neither finishes that bound nor resumes it');
});

test('?coverHolders=0: the spare holder stays held, as before', () => {
  assert.equal(lone('&coverHolders=0', 8, SPARE).bound, null);
});

/* Same-seed equivalence: under ?coverHolders=0 the staged spare-holder run, the free 8 m run and the squad lab hash as
   on main 019e6b70, where the flag does not exist. Produced from a 019e6b70 worktree; never regenerate from a newer
   head. */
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
test('same-seed equivalence: ?coverHolders=0 is main 019e6b70', () => {
  assert.deepEqual(
    {
      held: lone('&coverHolders=0', 8, SPARE).hash,
      free: lone('&coverHolders=0', 8).hash,
      squad: squadHash('&coverHolders=0')
    },
    {
      held: '9c328a470b500ff2055ff9246cb9bbefd8865e281513bf95a4add939784d4483',
      free: '29d89af8c7ef59309c9481db972f17c8eeedbada122e6e5e88d31b8cd0fa8d54',
      squad: '65fad9b17d2e266d23cc7be2d300e6c4f9a133a35dbef4799e08c492beaba98c'
    }
  );
});

console.log('cover-holders-check: ' + n + ' passed');
