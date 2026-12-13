#!/usr/bin/env node
'use strict';
/* #879 item 2, U (?coverUnderFire=0 off): a man taking fire but not pinned searches for cover as a suppressed man
   does: no order-line test, and shelter that is not a fighting position. Kit's #926 co-occurrence (9 battles):
   behind-order-line alone held 455 failed searches and standing LOS another 437, and a suppressed man already
   skips both. Under the real tactical controller (General tick every 0.45 s). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

/* The main snapshot predates later behaviour changes, so their flags go off too (#879 W1: ?coverOrderLine). */
const LATER_OFF = '&coverOrderLine=0&coverSearchRange=0';
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The single-soldier lab with the wall level with his start (coverOffsetM 0), and the man staged 3.5 m past it,
   toward the enemy, so every slot behind the wall is behind him on his goal axis. `fire` keeps incoming fire on
   him (the soldier mind's last incoming shot, every step) without ever pinning him. */
function staged(flag, fire, steps) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  man.root.position.z = -14;
  const outcomes = {},
    frames = [],
    all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  w.root.BattleCausalInaction = {
    coverDecision(s, b, kind, code, rejected) {
      if (s !== man) return;
      outcomes[code] = (outcomes[code] || 0) + 1;
      for (const k in rejected || {})
        outcomes['rejected:' + k] = (outcomes['rejected:' + k] || 0) + rejected[k];
    }
  };
  let bound = null,
    pinnedEver = false;
  for (let i = 0; i < (steps || 200); i++) {
    if (fire && man.mind) man.mind.lastIncomingAt = w.sim.time;
    w.lab.advance(1);
    if (man.suppressedUntil > w.sim.time) pinnedEver = true;
    if (!bound && man.eng.state === 'bound')
      bound = { slot: man.eng.cover && man.eng.cover.slotId, z: man.eng.cover && man.eng.cover.z };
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
  const reached = w.lab.snapshot().soldier.timeline.some(r => r.reason === 'reached cover');
  return {
    bound,
    reached,
    outcomes,
    pinnedEver,
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex')
  };
}

test('under fire but not pinned, he takes the shelter behind him (fails on main)', () => {
  const r = staged('', true);
  assert.equal(r.pinnedEver, false, 'fixture: never pinned');
  assert.ok(r.bound, 'he bounds to cover: ' + JSON.stringify(r.outcomes));
  assert.ok(r.bound.z < -14, 'to a slot behind where he stood (z ' + r.bound.z + ')');
  assert.ok(r.reached, 'and reaches it');
});

/* The calm controls isolate U from W1 (#879, ?coverOrderLine): at 10 m the order-line tolerance alone would take the
   slots 3.5 m behind him, so W1 is off in them. */
test('calm, every slot behind him is refused on the order line, as before (W1 off)', () => {
  const r = staged('&coverOrderLine=0', false);
  assert.equal(r.bound, null, 'no bound');
  assert.ok(r.outcomes['rejected:behind-order-line'] > 0 && !r.outcomes.selected, JSON.stringify(r.outcomes));
});

test('?coverUnderFire=0: under fire he searches as a calm man again (W1 off)', () => {
  const r = staged('&coverUnderFire=0&coverOrderLine=0', true);
  assert.equal(r.bound, null, 'no bound');
  assert.ok(r.outcomes['rejected:behind-order-line'] > 0 && !r.outcomes.selected, JSON.stringify(r.outcomes));
});

/* Same-seed equivalence: under ?coverUnderFire=0, the under-fire staging and the squad lab hash as on main
   e4b5f20c, where the flag does not exist. Produced from an e4b5f20c worktree; never regenerate from a newer head. */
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
test('same-seed equivalence: ?coverUnderFire=0 is main e4b5f20c', () => {
  assert.deepEqual(
    {
      underFire: staged('&coverUnderFire=0' + LATER_OFF, true).hash,
      squad: squadHash('&coverUnderFire=0' + LATER_OFF)
    },
    {
      underFire: 'e94dd1337ff5bba0cb081d5fc39f7255d294fbd01945784e3aec0570b4778640',
      squad: 'efc4e8da1b73b2b019b398ec69af91d64e8832c3614be485e0bee27a5315ff64'
    }
  );
});

console.log('cover-under-fire-check: ' + n + ' passed');
