#!/usr/bin/env node
'use strict';
/* #879 (#1035 census, 10 battles): 313 of 591 men under fire in the open had no combat target and no incoming-fire
   belief, because only the intended victim of aimed fire learns its origin; take-cover had nothing to shelter from.
   With ?coverFromBelief on (default), a man under fire without a combat target takes cover from his best other belief:
   a callout he was told, gunfire he heard or a sighting he remembers. ?coverFromBelief=0 restores incoming fire only.
   Under the real tactical controller (General tick every 0.45 s). */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The single-soldier lab, the wall level with his start (coverOffsetM 0) and the man 6 m behind it. The German is
   moved 400 m off, out of sight and range, so the man never holds a target. `belief` is the source of the one
   contact his belief store gives him, at the German's start point (null: none); `fire` keeps incoming fire on him
   (the soldier mind's last incoming shot, every step) without pinning him. */
function staged(flag, belief, fire) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0],
    foe = w.sim.rosterOf('ge')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  const at = { x: foe.root.position.x, z: foe.root.position.z };
  foe.root.position.x += 400;
  man.root.position.z -= 6;
  const SA = w.root.SquadAI,
    own = SA.soldierContact;
  if (belief)
    SA.soldierContact = (s, b) =>
      s === man ? { source: belief, x: at.x, z: at.z, at: b.time, confidence: 0.6 } : own(s, b);
  const frames = [];
  let bound = null,
    targeted = false,
    pinnedEver = false;
  for (let i = 0; i < 200; i++) {
    if (fire && man.mind) man.mind.lastIncomingAt = w.sim.time;
    w.lab.advance(1);
    if (man.target) targeted = true;
    if (man.suppressedUntil > w.sim.time) pinnedEver = true;
    if (!bound && man.eng.state === 'bound')
      bound = { slot: man.eng.cover && man.eng.cover.slotId, why: man.eng.moveReason };
    if (i % 5 === 0)
      frames.push([
        +man.root.position.x.toFixed(4),
        +man.root.position.z.toFixed(4),
        man.eng.state,
        (man.eng.ownCover && man.eng.ownCover.slotId) || null
      ]);
  }
  const reached = w.lab.snapshot().soldier.timeline.some(r => r.reason === 'reached cover');
  return {
    bound,
    reached,
    targeted,
    pinnedEver,
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex').slice(0, 16)
  };
}
/* The squad lab, end state hashed. */
function squad(flag) {
  const w = range('labMode=squad' + flag, { controller: true });
  for (let i = 0; i < 600; i++) w.lab.advance(1);
  const end = w.sim._roster.us
    .concat(w.sim._roster.ge)
    .map(m => [
      m.id,
      +m.root.position.x.toFixed(6),
      +m.root.position.z.toFixed(6),
      m.eng && m.eng.state,
      m.hp
    ]);
  return crypto.createHash('sha256').update(JSON.stringify(end)).digest('hex').slice(0, 16);
}

test('under fire with only a told callout, he takes cover from it (fails on main)', () => {
  const r = staged('', 'told', true);
  assert.equal(r.targeted, false, 'fixture: no target');
  assert.equal(r.pinnedEver, false, 'fixture: never pinned');
  assert.ok(r.bound, 'he bounds to cover');
  assert.equal(r.bound.why, 'soldier-skill:take-cover', 'by his own take-cover');
  assert.ok(r.reached, 'and reaches it');
});
test('the same from gunfire he heard, or a sighting he remembers', () => {
  for (const src of ['heard', 'seen']) {
    const r = staged('', src, true);
    assert.ok(r.bound && r.reached, src + ': takes and reaches cover');
  }
});
test('not under fire, a told callout alone starts no move to cover', () => {
  const r = staged('', 'told', false);
  assert.equal(r.bound, null);
});
test('flag off: a told callout starts no move under fire, as on main', () => {
  const r = staged('&coverFromBelief=0', 'told', true);
  assert.equal(r.bound, null);
  assert.equal(r.reached, false);
});
test('incoming fire belief: unchanged by the flag', () => {
  const on = staged('', 'incoming', true),
    off = staged('&coverFromBelief=0', 'incoming', true);
  assert.ok(on.bound && on.reached, 'takes cover from incoming fire');
  assert.equal(on.hash, off.hash, 'identical with the flag off');
});
/* sha256 (16 hex) on main 3809a529 (before this change): the told-belief staging under fire, the incoming staging,
   and the squad lab. The flag off must reproduce them. */
const MAIN = { told: 'c7716d16f35b17df', incoming: '770643ed1a4f8f78', squad: 'd8dec43f81a34758' };
test('same-seed equivalence: ?coverFromBelief=0 is main 3809a529', () => {
  const off = {
    told: staged('&coverFromBelief=0', 'told', true).hash,
    incoming: staged('&coverFromBelief=0', 'incoming', true).hash,
    squad: squad('&coverFromBelief=0')
  };
  if (process.env.PRINT_MAIN) console.log(JSON.stringify(off));
  assert.deepEqual(off, MAIN);
});
console.log('cover-from-belief-check: ' + n + ' tests passed');
