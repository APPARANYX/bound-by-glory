'use strict';
// friendSight (Ivan 2026-12-31, logic review item 6): a man knows of a friend only if he hears or sees him.
// A US rifleman; one squadmate lies 30 m ahead below his sight (no line), falling back; one is 15 m behind him.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function look(friendSight) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(friendSight == null ? {} : { friendSight })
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
  const man = b.bodies['us-s0-m3'],
    hidden = b.bodies['us-s0-m2'],
    behind = b.bodies['us-s0-m1'];
  put(man, sx, sz, a);
  put(hidden, sx + ux * 30, sz + uz * 30, a);
  hidden.stance = 'prone';
  put(behind, sx - ux * 15, sz - uz * 15, a);
  assert.ok(!b.los(sx, sz, hidden.x, hidden.z, 'stand', 'prone'), 'the man ahead is out of his sight');
  b.rt.intent = i =>
    i === hidden.idx
      ? { action: 'fallback', stance: 'prone', drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  let seen = null;
  const observe = b.rt.observe;
  b.rt.observe = function (id, o) {
    if (id === man.idx) seen = o.friends;
    return observe.apply(this, arguments);
  };
  b.step();
  const by = id => seen.find(f => f.id === id) || null;
  return { hidden: by(hidden.id), behind: by(behind.id), flag: b.rt.flags.friendSight, summary: b.summary() };
}

const omitted = look(undefined),
  off = look(false);
assert.deepEqual(off.summary, omitted.summary, 'friendSight false is the battle without it');
assert.equal(off.flag, false);
assert.ok(off.hidden && off.hidden.withdrawing, 'off: known through the ground, and his intent read');
assert.ok(off.behind && off.behind.heard);

const on = look(true);
console.log('on: hidden', on.hidden, 'behind', on.behind);
assert.equal(on.flag, true);
assert.equal(on.hidden, null, 'on: a friend he neither sees nor hears is not known');
assert.ok(on.behind && on.behind.heard && !on.behind.withdrawing, 'on: a friend 15 m behind him he hears');

// The Lab and the game turn it on; ?friendSight=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).friendSight, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?friendSight=0' }).friendSight, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-friend-sight' }).friendSight, false);
console.log('friend-sight-check ok');
