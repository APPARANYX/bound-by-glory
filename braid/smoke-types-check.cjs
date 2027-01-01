'use strict';
// smokeTypes (Ivan 2026-12-31): the M15 for the American attack, the AN-M8 for the men who keep one for the retreat and
// for the medics, the Nebelhandgranate 39B for every German: how long each smokes, how far it goes, what it hides.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { ROLE } = require('./tactics/core/tactics.js');

const setup = search => battleOptions({ scenario: 'meeting', seed: 4, search }).smokeTypes;
assert.equal(setup(''), true);
for (const v of ['0', 'false', 'off']) assert.equal(setup('?smokeTypes=' + v), false);

// One man throws one, 20 m out, and the world does the rest.
function throwOne(side, role, more = { smokeTypes: true }, out = 20) {
  const b = createBattle({ scenario: 'meeting', seed: 4, squads: 5, retreatSmoke: true, ...more }),
    { rt } = b,
    man = rt.children[rt.idOf(side + '-s0')].find(j => rt.i.role[j] === role),
    body = b.bodies[rt.ext[man]];
  rt.think = () => {};
  while (b.time < 3) b.step();
  const at = { x: body.x, z: body.z + (side === 'us' ? -out : out) },
    had = rt.f.smokes[man],
    from = b.time;
  rt.i.smoke[man] = 1;
  rt.f.smokeX[man] = at.x;
  rt.f.smokeZ[man] = at.z;
  rt.smokeIntents[man] = { screen: true };
  let up = null,
    gone = null,
    far = 0,
    start = null,
    hides = 0;
  while (b.time < from + 170 && gone == null) {
    b.step();
    const cloud = b.smokes[0];
    if (cloud && up == null) {
      up = b.time - from;
      start = { x: cloud.x, z: cloud.z };
    }
    if (cloud) {
      far = Math.max(far, Math.hypot(cloud.x - start.x, cloud.z - start.z));
      // How wide it stands between two men, 20 s after the first smoke.
      if (!hides && b.time - from > up + 20)
        for (let w = 0; w < 9; w += 0.25)
          if (rt.adapter.screened(cloud.x - 30, cloud.z + w, cloud.x + 30, cloud.z + w)) hides = w;
    } else if (up != null) gone = b.time - from - up;
  }
  return { thrown: had - rt.f.smokes[man], up, lasts: gone, far, hides, range: rt.adapter.smokeRange?.(man) };
}
const within = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x}, not ${a} to ${b}`);

const m15 = throwOne('us', ROLE.sergeant);
within(m15.up, 4.4, 5, 'the M15 bursts on its fuze');
within(m15.lasts, 29.9, 45.2, 'M15 seconds');
for (const role of [ROLE.rifleman, ROLE.gunner, ROLE.medic]) {
  const m8 = throwOne('us', role);
  within(m8.up, 1.5, 3, 'the AN-M8 smokes as it lands');
  within(m8.lasts, 104.9, 150.2, 'AN-M8 seconds');
  within(m8.far, 0, 14, 'a canister feeds its cloud where it lies');
  assert.ok(m8.hides > m15.hides + 1, 'thicker than the M15');
  assert.equal(m8.range, 27);
}
for (const role of [ROLE.sergeant, ROLE.rifleman, ROLE.medic]) {
  const nb = throwOne('ge', role);
  within(nb.up, 4.4, 5, 'the 39B has a slow igniter');
  within(nb.lasts, 89.9, 150.2, '39B seconds');
  assert.equal(nb.range, 35);
}

// No farther than a man throws it.
assert.equal(throwOne('us', ROLE.rifleman, undefined, 30).thrown, 0);
assert.equal(throwOne('ge', ROLE.rifleman, undefined, 30).thrown, 1);
assert.equal(throwOne('ge', ROLE.rifleman, undefined, 38).thrown, 0);

// Off: one kind, as it was.
const old = throwOne('us', ROLE.sergeant, {}, 50);
assert.equal(old.thrown, 1);
assert.equal(old.range, undefined);
within(old.lasts, 31.8, 32.2, 'plain seconds');
console.log('smoke types: ok', JSON.stringify({ m15, old }));
