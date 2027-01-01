'use strict';
// m15Weapon (Ivan 2026-12-31: "so the m15 is also an offensive tool?"): white phosphorus drives men out of a hole or a
// house, and burns who stays. The American sergeant and scout throw it at men dug in.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { ROLE } = require('./tactics/core/tactics.js');

const setup = search => battleOptions({ scenario: 'meeting', seed: 4, search }).m15Weapon;
assert.equal(setup(''), true);
for (const v of ['0', 'false', 'off']) assert.equal(setup('?m15Weapon=' + v), false);

// A German in a foxhole, an American sergeant 20 m from it, and everybody else far off.
function field(more = {}) {
  const b = createBattle({
      scenario: 'defense',
      seed: 4,
      squads: 5,
      smokeTypes: true,
      retreatSmoke: true,
      m15Weapon: true,
      ...more
    }),
    { rt } = b,
    men = side => Object.values(b.bodies).filter(m => m.side === side),
    put = (m, x, z) => {
      m.x = rt.f.x[m.idx] = x;
      m.z = rt.f.z[m.idx] = z;
    };
  const hole = b.covers.find(
    f =>
      f.type === 'foxhole' &&
      [-20, 20].some(
        d => b.terrain.free(f.x, f.z + d, 1) && !b.terrain.segmentBlocked(f.x, f.z + d, f.x, f.z, 0.3)
      )
  );
  assert.ok(hole, 'a foxhole with open ground before it');
  const side = [-20, 20].find(
      d =>
        b.terrain.free(hole.x, hole.z + d, 1) &&
        !b.terrain.segmentBlocked(hole.x, hole.z + d, hole.x, hole.z, 0.3)
    ),
    thrower = men(0).find(m => m.role === ROLE.sergeant),
    dug = men(1).find(m => m.role === ROLE.rifleman);
  for (const m of Object.values(b.bodies)) if (m !== thrower && m !== dug) m.hp = 1e6;
  put(thrower, hole.x, hole.z + side);
  put(dug, hole.x, hole.z);
  return { b, rt, put, men, hole, thrower, dug };
}
function throwIt({ b, rt, hole, thrower }) {
  rt.f.smokeAt[thrower.idx] = 0;
  rt.i.smoke[thrower.idx] = 1;
  rt.f.smokeX[thrower.idx] = hole.x;
  rt.f.smokeZ[thrower.idx] = hole.z;
  rt.smokeIntents[thrower.idx] = { weapon: true };
  rt.f.squadSmokeAt[rt.i.parent[thrower.idx]] = -1e9;
  const had = rt.f.smokes[thrower.idx],
    think = rt.think;
  rt.think = () => {};
  b.step();
  rt.think = think;
  assert.equal(rt.f.smokes[thrower.idx], had - 1, 'thrown');
}
const still = rt => (rt.think = () => {});

// He who stays is burned, hole or no hole; with the switch off it only smokes.
for (const [m15Weapon, burns] of [
  [true, true],
  [false, false]
]) {
  const f = field({ m15Weapon }),
    { b, dug } = f;
  still(f.rt);
  const hp = dug.hp;
  throwIt(f);
  while (b.time < 4.3) b.step();
  assert.equal(dug.hp, hp, 'not before its fuze');
  while (b.time < 8 && !dug.downed && dug.alive) b.step();
  assert.ok(
    b.smokes.some(s => Math.hypot(s.x - dug.x, s.z - dug.z) < 8),
    'it smokes either way'
  );
  assert.equal(dug.hp < hp - 5, burns, `hp ${hp} to ${dug.hp}`);
}

// A man left to himself gets out of his hole, and nobody walks into the fire after that.
{
  const f = field(),
    { b, rt, put, men, hole, dug } = f;
  throwIt(f);
  let far = 0;
  while (b.time < 11 && dug.alive && !dug.downed) {
    b.step();
    far = Math.max(far, Math.hypot(dug.x - hole.x, dug.z - hole.z));
  }
  assert.ok(far > 6 || dug.downed || !dug.alive, `out of his hole: ${far} m`);
  const friend = men(1).find(m => m !== dug && m.role === ROLE.rifleman);
  still(rt);
  put(friend, hole.x + 9, hole.z);
  rt.move(friend.idx, hole.x - 9, hole.z, 'walk');
  let near = 99;
  while (b.time < 16) {
    b.step();
    near = Math.min(near, Math.hypot(friend.x - hole.x, friend.z - hole.z));
  }
  assert.ok(near > 5 && near < 9.5, `he keeps out of the fire: ${near} m`);
}
console.log('m15 weapon: ok');
