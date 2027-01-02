'use strict';
// closeQuarters (Ivan 2026-12-31, logic review item 13): close in, a fight is decided close in.
// (1) A German rifleman fires at a US rifleman at 3 m and at 60 m: his share of hits (the target is kept alive).
// (2) A US rifleman with an empty rifle stands 1.5 m from a German he sees: he goes for him.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function setup(closeQuarters) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(closeQuarters == null ? {} : { closeQuarters })
  });
  const put = (m, x, z, heading) => {
    b.rt.f.x[m.idx] = m.x = x;
    b.rt.f.z[m.idx] = m.z = z;
    if (heading != null) m.heading = heading;
  };
  for (const m of Object.values(b.bodies)) put(m, m.side ? 400 : 30, m.side ? 450 : 30, 0);
  return { b, put };
}

function shots(closeQuarters, d) {
  const { b, put } = setup(closeQuarters);
  const target = b.bodies['us-s0-m3'],
    rifle = b.bodies['ge-s0-m3'];
  put(target, 100, 200, Math.PI / 2);
  put(rifle, 100 + d, 200, -Math.PI / 2);
  b.rt.intent = i =>
    i === rifle.idx
      ? { fire: 1, target: target.id, aim: -Math.PI / 2, stance: 'stand', drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  for (let t = 0; t < 1500; t++) {
    target.hp = 100;
    target.bleed = 0;
    rifle.ammo = Math.max(rifle.ammo, 5);
    b.step();
    if (!target.alive || target.downed) break;
  }
  const sum = b.summary();
  return Math.round((100 * sum.hits) / Math.max(sum.shots, 1));
}

function brawl(closeQuarters) {
  const { b, put } = setup(closeQuarters);
  const man = b.bodies['us-s0-m3'],
    foe = b.bodies['ge-s0-m3'];
  put(man, 100, 200, Math.PI / 2);
  put(foe, 101.5, 200, -Math.PI / 2);
  b.rt.intent = () => ({ stance: 'stand', drag: -1, treat: -1 });
  for (let t = 0; t < 1200; t++) {
    man.ammo = 0;
    man.reload = 0;
    b.step();
    if (!foe.alive || foe.downed) break;
  }
  return { foeHp: foe.hp, flag: b.rt.flags.closeQuarters, summary: b.summary() };
}

const omitted = brawl(undefined),
  off = brawl(false);
assert.deepEqual(off.summary, omitted.summary, 'closeQuarters false is the battle without it');
assert.equal(off.flag, false);
assert.equal(off.foeHp, 100, 'off: an empty rifle does nothing');
const on = brawl(true);
console.log('brawl: foe hp off', off.foeHp, 'on', on.foeHp);
assert.equal(on.flag, true);
assert.ok(on.foeHp < 100, 'on: he goes for him with the butt or the bayonet');

const far = { off: shots(false, 60), on: shots(true, 60) },
  near = { off: shots(false, 3), on: shots(true, 3) };
console.log('hit % at 60 m', far, 'at 3 m', near);
assert.equal(far.on, far.off, 'beyond 8 m nothing changes');
assert.ok(near.on > near.off, 'point blank: more of his rounds hit');

assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).closeQuarters, true);
assert.equal(
  battleOptions({ scenario: 'meeting', seed: 1, search: '?closeQuarters=0' }).closeQuarters,
  false
);
assert.equal(
  battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-close-quarters' }).closeQuarters,
  false
);
console.log('close-quarters-check ok');
