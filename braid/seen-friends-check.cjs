'use strict';
// seenFriends (Ivan 2026-12-31, logic review item 5): a man holds his fire only for friends he knows are there.
// A US rifleman fires at a German 60 m off; a squadmate lies on the line 30 m out, below his sight (no line to him).
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function lane(seenFriends, friendAt) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(seenFriends == null ? {} : { seenFriends })
  });
  const put = (m, x, z, heading) => {
    b.rt.f.x[m.idx] = m.x = x;
    b.rt.f.z[m.idx] = m.z = z;
    if (heading != null) m.heading = heading;
  };
  for (const m of Object.values(b.bodies)) put(m, m.side ? 400 : 300, m.side ? 450 : 450, 0);
  const a = Math.PI / 4,
    ux = Math.sin(a),
    uz = Math.cos(a),
    sx = 40,
    sz = 117;
  const shooter = b.bodies['us-s0-m3'],
    friend = b.bodies['us-s0-m2'],
    target = b.bodies['ge-s0-m1'];
  put(shooter, sx, sz, a);
  put(friend, sx + ux * friendAt, sz + uz * friendAt, a);
  friend.stance = 'prone';
  put(target, sx + ux * 60, sz + uz * 60, a + Math.PI);
  target.hp = 1e9; // he stays up: only whether the rifleman fires matters
  assert.equal(
    b.los(sx, sz, friend.x, friend.z, 'stand', 'prone'),
    friendAt <= 20,
    'the friend is out of his sight'
  );
  b.rt.intent = i =>
    i === shooter.idx
      ? { fire: 1, target: target.id, aim: a, stance: 'stand', drag: -1, treat: -1 }
      : i === friend.idx
        ? { stance: 'prone', drag: -1, treat: -1 }
        : { stance: 'stand', drag: -1, treat: -1 };
  let fired = 0,
    ammo = shooter.ammo;
  for (let t = 0; t < 60; t++) {
    b.step();
    if (shooter.ammo < ammo) fired += ammo - shooter.ammo;
    ammo = shooter.ammo;
  }
  return { fired, flag: b.rt.flags.seenFriends, summary: b.summary() };
}

const omitted = lane(undefined, 30),
  off = lane(false, 30);
assert.deepEqual(off.summary, omitted.summary, 'seenFriends false is the battle without it');
assert.equal(off.flag, false);
assert.equal(off.fired, 0, 'off: he holds fire for a friend he cannot see');
const on = lane(true, 30);
console.log('rounds fired: off', off.fired, 'on', on.fired);
assert.equal(on.flag, true);
assert.ok(on.fired > 0, 'on: he fires; he does not know the friend is there');
assert.equal(lane(true, 10).fired, 0, 'on: a friend 10 m out he hears, and holds fire for');

// The Lab and the game turn it on; ?seenFriends=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).seenFriends, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?seenFriends=0' }).seenFriends, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-seen-friends' }).seenFriends, false);
console.log('seen-friends-check ok');
