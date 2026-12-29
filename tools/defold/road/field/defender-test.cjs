// Exercise the derived worker. Age death records to cover many lives
// without fast-forwarding either the movement or the campaign clock.
'use strict';
const assert = require('node:assert/strict');
module.exports = function checkDefenders(start) {
  const { b, step } = start(false, 1, true, true, false, true);
  const ge = b.bodyList(1),
    us = b.bodyList(0),
    count = b.rt.n;
  const tanks = b.armor.tanks.filter(k => k.lane);
  const lanes = [...new Set(tanks.map(k => k.lane))];
  assert.equal(lanes.length, 4);
  function lose(w, m, age = 30) {
    Object.assign(m, { alive: false, hp: 0, diedAt: w.time - age });
    w.rt.signal(m.idx, 'death', {});
  }
  const man = ge[0],
    wounded = ge[1];
  lose(b, us[0]);
  lose(b, man, 29.8);
  wounded.downed = true;
  wounded.downedAt = b.time;
  b.rt.signal(wounded.idx, 'incapacitated', {});
  b.step();
  assert(!man.alive);
  b.step();
  assert(man.alive && man.hp === man.maxHp && b.rt.i.alive[man.idx], 'due defender returns');
  assert(!us[0].alive && b.survivors().alive === 47);
  assert(wounded.downed && wounded.alive);
  assert.equal(man.diedAt, undefined);
  for (let n = 0; n < 10; n++) {
    for (const m of ge) lose(b, m);
    b.step();
    assert.equal(b.bodyList(1, true).length, 32);
    assert.equal(b.rt.n, count);
    assert.equal(b.order.length, 80);
    for (const m of ge) {
      assert(b.terrain.free(m.x, m.z, 0.65));
      assert(!m.downed && m.alive && b.rt.i.alive[m.idx]);
      assert(Number.isFinite(b.rt.f.thinkAt[m.idx]));
      const p = b.rt.i.parent[m.idx];
      assert(b.rt.i.alive[p] && b.rt.children[p].filter(i => i === m.idx).length === 1);
    }
  }
  assert.equal(b.defenderReturns, 321);
  for (const lane of lanes) lane.done = true;
  for (const k of tanks.slice(0, 7)) k.crossed = true;
  lose(b, man);
  b.step();
  assert(man.alive, 'last mobile tank in transit keeps replacements active');
  lose(b, man, 29.9);
  tanks[7].crossed = true;
  b.step();
  assert(!man.alive, 'last arrival cancels a due replacement');
  lose(b, ge[2]);
  step();
  assert(!ge[2].alive && !man.alive, 'cutoff persists');
  // Full squad loss also retires the squad controller. Wait the real
  // interval and make sure its returning members receive fresh decisions.
  const wipe = start(true, 1, true, true, true, true);
  wipe.select(0, 0);
  const roster = wipe.b.bodyList(1);
  for (const m of roster) lose(wipe.b, m, 0);
  for (let i = 0; i < 299; i++) wipe.b.step();
  assert.equal(wipe.b.defenderReturns, 0);
  wipe.step();
  assert.equal(wipe.b.defenderReturns, 32);
  assert.equal(wipe.b.bodyList(1, true).length, 32);
  for (let i = 0; i < 40; i++) wipe.b.step();
  assert(roster.some(m => m.alive && wipe.b.rt.actionName[m.idx] !== 'idle'));
  const other = start(false, 1, true, true, false, true).b;
  const last = other.bodyList(1)[0];
  for (const k of other.armor.tanks.filter(k => k.lane)) {
    if (k.lane.flag !== '4') k.lane.done = k.crossed = true;
    else if (k.n % 2) k.wreck = true;
    else k.tracks = false;
  }
  lose(other, last);
  other.step();
  assert(last.alive, 'an unopened lane still counts');
  other.armor.tanks[7].lane.done = true;
  lose(other, last);
  other.step();
  assert(!last.alive, 'a disabled pair cannot trap the mission');
  for (const args of [
    [false, 1, true, true, false, true, false],
    [false, 1, true, true, false, false],
    [false, 1, true, false, false, true],
    [false, 2, true, true, false, true]
  ]) {
    const w = start(...args).b;
    const m = w.bodyList(1)[0];
    lose(w, m);
    w.step();
    assert(!m.alive, 'respawn escaped mission or rollback');
  }
  console.log(
    'PASS M1: 320 repeat German replacements, fixed roster, US/wounded unchanged, cutoff and rollback'
  );
};
