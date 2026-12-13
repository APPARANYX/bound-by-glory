#!/usr/bin/env node
'use strict';
/* #879 item 2, W1 (?coverOrderLine=0 off): a calm man may take a slot up to 10 m behind him on his goal axis; further
   back is still refused. Kit's #926 co-occurrence (9 battles): the order line alone held 455 failed searches. #928
   shipped 3 m; its gate found the nearest held slot 5 m or more behind in 326 of them, so Ivan widened it to 10 m.
   Under the real tactical controller (General tick every 0.45 s). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

/* The main snapshot predates later behaviour changes, so their flags go off too (#879 R: ?coverSearchRange). */
const LATER_OFF = '&coverSearchRange=0';
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The single-soldier lab with the wall level with his start (coverOffsetM 0), the man staged at `startZ`, past the
   wall toward the enemy, calm (no fire on him), so every slot behind the wall is behind him on his goal axis. */
function staged(flag, startZ, steps) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  man.root.position.z = startZ;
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
  let bound = null;
  for (let i = 0; i < (steps || 200); i++) {
    w.lab.advance(1);
    if (!bound && man.eng.state === 'bound')
      bound = { slot: man.eng.cover.slotId, z: man.eng.cover.z, behind: startZ - man.eng.cover.z };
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

test('calm, a slot a step behind him is taken (fails on 71aeabe9)', () => {
  const r = staged('', -15.5);
  assert.ok(r.bound, 'he bounds: ' + JSON.stringify(r.outcomes));
  assert.ok(
    r.bound.behind > 0 && r.bound.behind <= 10,
    'to a slot behind him, within 10 m (' + r.bound.behind + ')'
  );
  assert.ok(r.reached, 'and reaches it');
});

test('?coverOrderLine=0: the same slot is refused on the order line, as before', () => {
  const r = staged('&coverOrderLine=0', -15.5);
  assert.equal(r.bound, null, 'no bound');
  assert.ok(r.outcomes['rejected:behind-order-line'] > 0 && !r.outcomes.selected, JSON.stringify(r.outcomes));
});

test('calm, a slot 5-10 m behind him is taken (fails on a6823753, the 3 m tolerance)', () => {
  const r = staged('', -12);
  assert.ok(r.bound, 'he bounds: ' + JSON.stringify(r.outcomes));
  assert.ok(
    r.bound.behind > 3 && r.bound.behind <= 10,
    'to a slot 3-10 m behind him (' + r.bound.behind + ')'
  );
  assert.ok(r.reached, 'and reaches it');
  const off = staged('&coverOrderLine=0', -12);
  assert.equal(off.bound, null, '?coverOrderLine=0: refused');
});

test('further back than 10 m is still refused, with or without the flag', () => {
  for (const flag of ['', '&coverOrderLine=0']) {
    const r = staged(flag, -6);
    assert.equal(r.bound, null, flag + ': no bound');
    assert.ok(r.outcomes['rejected:behind-order-line'] > 0, flag + ': ' + JSON.stringify(r.outcomes));
  }
});

/* Same-seed equivalence: under ?coverOrderLine=0 the staging and the squad lab hash as on main 71aeabe9, where the
   flag does not exist. Produced from a 71aeabe9 worktree; never regenerate from a newer head. */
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
test('same-seed equivalence: ?coverOrderLine=0 is main 71aeabe9', () => {
  assert.deepEqual(
    {
      staged: staged('&coverOrderLine=0' + LATER_OFF, -15.5).hash,
      squad: squadHash('&coverOrderLine=0' + LATER_OFF)
    },
    {
      staged: 'ec1f3e0b661560855a06956039796ccf14cc9e368146e42f091864b59622be9d',
      squad: 'efc4e8da1b73b2b019b398ec69af91d64e8832c3614be485e0bee27a5315ff64'
    }
  );
});

console.log('cover-order-line-check: ' + n + ' passed');
