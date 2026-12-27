'use strict';
// Deterministic simulation checks, no network or browser needed.
const assert = require('node:assert/strict');
const { createBattle } = require('../world.js');

const small = { seed: 7, scenario: 'open-cover', squads: 1, perSquad: 4, trueFlight: true };
const room = () => createBattle({ ...small, multiplayer: true });

// Keep the ordinary world and reinforcement budget unchanged. Remote control
// exists only in an explicitly opted-in room, even with space for more actors.
{
  const solo = createBattle({ ...small, respawn: true });
  assert.equal(solo.rt.cap, 256);
  assert.ok(solo.reinforce);
  assert.equal(solo.rt.claimRemote(solo.bodies['us-s0-m0'].idx), false);
  assert.throws(() => createBattle({ seed: 7, squads: 25, perSquad: 8 }), /capacity exceeded/);
}

// 400 independent claims plus 50 squads and two force commanders. Commands
// above index 255 must still reach the right soldier on the next world step.
{
  const b = createBattle({ seed: 7, squads: 25, perSquad: 8, multiplayer: true, respawn: true });
  const rt = b.rt;
  assert.equal(rt.n, 452);
  assert.equal(b.reinforce, null);
  for (const side of [0, 1]) assert.equal(b.fightingList(side).length, 200);
  for (const bad of [-1, 0, 1, 2.5, rt.n, '2', null]) assert.equal(rt.claimRemote(bad), false);
  for (const m of Object.values(b.bodies)) {
    assert.ok(rt.claimRemote(m.idx));
    assert.ok(rt.inputRemote(m.idx, { aim: m.heading, stance: m.idx % 3, steady: !!(m.idx % 2) }));
  }
  b.step();
  for (const m of Object.values(b.bodies)) {
    assert.ok(rt.isRemote(m.idx));
    assert.equal(m.stance, ['stand', 'crouch', 'prone'][m.idx % 3]);
    assert.equal(m.steady, !!(m.idx % 2));
  }
  assert.equal(rt.player, -1);
}

// Same seed, same actions through the original local path and one remote
// input. Compare each tick, including when control goes back to the AI.
{
  const solo = createBattle(small);
  const multi = room();
  const off = createBattle({ ...small, multiplayer: false });
  const i = solo.bodies['us-s0-m0'].idx;
  for (let t = 0; t < 24; t++) {
    if (t === 3) {
      assert.ok(solo.rt.possess(i));
      assert.ok(off.rt.possess(i));
      assert.ok(multi.rt.claimRemote(i));
    }
    if (t >= 3 && t < 15) {
      const p = { move: { x: 98, z: 220, mode: 'walk' }, aim: 0.2, fire: t === 6 ? 3 : 0, steady: true };
      assert.ok(solo.rt.playerInput(p));
      assert.ok(off.rt.playerInput(p));
      assert.ok(multi.rt.inputRemote(i, p));
    }
    if (t === 15) {
      assert.ok(solo.rt.release());
      assert.ok(off.rt.release());
      assert.ok(multi.rt.releaseRemote(i));
    }
    solo.step();
    for (const comparison of [off, multi]) {
      comparison.step();
      assert.deepEqual(comparison.bodies, solo.bodies);
      assert.deepEqual(comparison.effects, solo.effects);
      assert.deepEqual(comparison.summary(), solo.summary());
    }
  }
}

{
  const b = room();
  const { rt } = b;
  const a = b.bodies['us-s0-m0'],
    c = b.bodies['ge-s0-m0'],
    local = b.bodies['us-s0-m1'];
  assert.ok(rt.possess(local.idx));
  assert.equal(rt.inputRemote(local.idx, { fire: 3 }), false);
  assert.equal(rt.claimRemote(local.idx), false);
  for (const m of [a, c]) {
    assert.ok(rt.claimRemote(m.idx));
    assert.equal(rt.claimRemote(m.idx), false);
    assert.equal(rt.possess(m.idx), false);
  }
  assert.equal(rt.player, local.idx);
  rt.playerInput({ steady: true, elev: 0.35 });
  rt.inputRemote(a.idx, { aim: 0, fire: 3, steady: true, elev: -0.11 });
  rt.inputRemote(c.idx, { aim: Math.PI, fire: 3, elev: 0.23 });
  const ammoA = a.ammo,
    ammoC = c.ammo;
  while (b.time < 1 && a.ammo === ammoA && c.ammo === ammoC) b.step();
  for (const [m, ammo, elev, steady] of [
    [a, ammoA, -0.11, true],
    [c, ammoC, 0.23, false]
  ]) {
    assert.equal(m.ammo, ammo - 1);
    assert.equal(m.steady, steady);
    assert.equal(b.effects.find(e => e.player && e.from === m.id).arc.elev, elev);
  }
  assert.equal(rt.playerElev, 0.35);
  const za = a.z,
    zc = c.z;
  rt.inputRemote(a.idx, { move: { x: a.x, z: za + 10, mode: 'walk' }, aim: 0 });
  rt.inputRemote(c.idx, { move: { x: c.x, z: zc - 10, mode: 'dash' }, aim: Math.PI });
  for (let t = 0; t < 8; t++) b.step();
  assert.ok(a.z > za && c.z < zc);
  assert.equal(a.gait, 'run');
  assert.equal(c.gait, 'sprint');
  rt.inputRemote(a.idx, { throwAt: { x: a.x, z: a.z + 10 }, aim: 0, fire: 3 });
  assert.equal(rt.intent(a.idx).throw, 1);
  assert.equal(rt.intent(c.idx).throw, 0);
  assert.ok(rt.releaseRemote(a.idx));
  assert.equal(rt.releaseRemote(a.idx), false);
  assert.equal(rt.inputRemote(a.idx, { fire: 3 }), false);
  assert.equal(rt.intent(a.idx).fire, 0);
  assert.equal(rt.intent(a.idx).throw, 0);
  assert.equal(rt.intent(a.idx).direct, false);
  b.step();
  assert.notEqual(rt.actionName[a.idx], 'player');
  assert.ok(rt.claimRemote(a.idx));
  assert.equal(rt.intent(a.idx).throw, 0);
  rt.signal(a.idx, 'incapacitated');
  assert.equal(rt.isRemote(a.idx), false);
  assert.equal(rt.claimRemote(a.idx), false);
  rt.signal(a.idx, 'recovered');
  assert.equal(rt.isRemote(a.idx), false);
  assert.ok(rt.claimRemote(a.idx));
  rt.signal(a.idx, 'death');
  assert.equal(rt.isRemote(a.idx), false);
  assert.equal(rt.inputRemote(a.idx, { fire: 3 }), false);
  assert.equal(rt.claimRemote(a.idx), false);
  assert.ok(rt.isRemote(c.idx));
  assert.equal(rt.player, local.idx);
  rt.reset(7);
  assert.equal(rt.isRemote(c.idx), false);
  assert.equal(rt.intent(c.idx).move, false);
}
// A real round in an open lane takes the other soldier out of play.
// The room does not need to manufacture damage or override the casualty state.
{
  const b = createBattle({ ...small, perSquad: 1, multiplayer: true });
  const gun = b.bodies['us-s0-m0'],
    target = b.bodies['ge-s0-m0'];
  for (const m of [gun, target]) {
    b.rt.f.x[m.idx] = m.x = 50;
    b.rt.f.z[m.idx] = m.z = m === gun ? 200 : 209;
    assert.ok(b.rt.claimRemote(m.idx));
  }
  b.rt.inputRemote(gun.idx, { aim: 0, steady: true, fire: 3 });
  b.rt.inputRemote(target.idx, { aim: Math.PI });
  while (b.time < 2 && !b.ended) b.step();
  assert.ok(!target.alive || target.downed);
  assert.equal(b.rt.isRemote(target.idx), false);
  assert.equal(b.rt.inputRemote(target.idx, { fire: 3 }), false);
  assert.ok(b.rt.isRemote(gun.idx));
}
console.log('BRAID multiplayer runtime passed (400 claims, direct controls, handoff, casualties, replay)');
