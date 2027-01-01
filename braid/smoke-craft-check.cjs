'use strict';
// smokeCraft (Ivan 2027-01-01): an M15 as full as the plain smoke was and a thicker AN-M8; the M15 burns only the enemy
// it is thrown at, not the ground in front of its own side; and nobody spends his smoke on the sand of a landing.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const Core = require('./tactics/core/tactics.js');
const { ROLE } = Core;

const setup = search => battleOptions({ scenario: 'landing', seed: 4, search }).smokeCraft;
assert.equal(setup(''), true);
for (const v of ['0', 'false', 'off']) assert.equal(setup('?smokeCraft=' + v), false);

const real = { smokeTypes: true, retreatSmoke: true, m15Weapon: true };
/* One American throws one 20 m out, for `intent`; a German and an American stand 3 m from where it lands. */
function throwOne(role, intent, more) {
  const b = createBattle({ scenario: 'meeting', seed: 4, squads: 5, ...real, ...more }),
    { rt } = b,
    man = rt.children[rt.idOf('us-s0')].find(j => rt.i.role[j] === role),
    body = b.bodies[rt.ext[man]];
  rt.think = () => {};
  while (b.time < 3) b.step();
  const at = { x: body.x, z: body.z - 20 },
    foe = Object.values(b.bodies).find(m => m.side === 1);
  rt.i.smoke[man] = 1;
  rt.f.smokeX[man] = at.x;
  rt.f.smokeZ[man] = at.z;
  rt.smokeIntents[man] = intent;
  rt.f.squadSmokeAt[rt.i.parent[man]] = -1e9;
  let cloud = null,
    lasts = 0,
    hides = 0,
    hp = 0;
  while (b.time < 170 && !(cloud && !b.smokes.length)) {
    b.step();
    if (cloud) lasts += b.smokes.length ? 0.1 : 0;
    else if (b.smokes.length) cloud = { ...b.smokes[0], from: b.time };
    else {
      const g = b.grenades[0];
      if (g) {
        foe.x = rt.f.x[foe.idx] = g.tx + 3;
        foe.z = rt.f.z[foe.idx] = g.tz;
        hp = foe.hp;
      }
    }
    if (cloud && !hides && b.smokes[0] && b.time - cloud.from > 20) {
      const s = b.smokes[0];
      for (let w = 0; w < 9; w += 0.1)
        if (rt.adapter.screened(s.x - 30, s.z + w, s.x + 30, s.z + w)) hides = w / s.r;
    }
  }
  return { lasts: b.time - cloud.from, hides, burned: foe.hp < hp - 5 };
}
const near = (x, y, e, what) => assert.ok(Math.abs(x - y) <= e, `${what}: ${x}, not ${y}`);

const plain = throwOne(ROLE.sergeant, { screen: true }, { smokeTypes: false }),
  m15 = throwOne(ROLE.sergeant, { screen: true }, { smokeCraft: true }),
  m8 = throwOne(ROLE.rifleman, { screen: true }, { smokeCraft: true });
near(m15.lasts, plain.lasts, 0.2, 'the M15 smokes as long as the plain one');
near(m15.hides, plain.hides, 0.03, 'and hides as much');
assert.ok(m8.hides > m15.hides + 0.1, `the AN-M8 is thicker: ${m8.hides}, ${m15.hides}`);
assert.ok(m8.lasts > 100, 'and keeps its two minutes');

// Its fire: on the enemy he throws it at, and not where it screens his own. Off: wherever it lands.
assert.equal(m15.burned, false, 'a screen only smokes');
assert.equal(throwOne(ROLE.sergeant, { weapon: true }, { smokeCraft: true }).burned, true, 'a weapon burns');
assert.equal(throwOne(ROLE.sergeant, { screen: true }, {}).burned, true, 'off: every M15 burns');

/* A landing: who threw a smoke with his feet on the sand, for himself or for his squad's lane. */
function landing(smokeCraft) {
  const b = createBattle({
      ...battleOptions({ scenario: 'landing', seed: 183, search: '' }),
      smokeCraft
    }),
    { rt } = b,
    water = b.terrain.watercourse,
    seen = new Set();
  let sand = 0,
    all = 0;
  while (b.time < 120) {
    b.step();
    for (const g of b.grenades) {
      if (g.kind !== 'smoke' || seen.has(g)) continue;
      seen.add(g);
      const man = b.bodies[g.from];
      if (man.side !== 0 || rt.i.role[man.idx] === ROLE.medic || g.request?.slot) continue;
      all++;
      if (/surf|sand/.test(water.surface(g.sx, g.sz))) sand++;
    }
  }
  return { sand, all };
}
/* The assault load: two M15 more for the American sergeant and scout where houses, trenches or a beach are attacked, and
   those are never a screen. */
function load(scenario, side, role, smokeCraft = true) {
  const b = createBattle({ scenario, seed: 4, squads: 3, ...real, smokeCraft }),
    { rt } = b,
    man = rt.children[rt.idOf(side + '-s0')].find(j => rt.i.role[j] === role);
  // Whoever keeps one for the retreat has the rest for an attack, and no more.
  assert.equal(Core.spareSmokes(rt, man), Core.screenSmokes(rt, man) - rt.f.smokeReserve[man]);
  return [rt.f.smokes[man], Core.screenSmokes(rt, man)];
}
for (const map of ['landing', 'urban-town', 'strongpoint']) {
  assert.deepEqual(load(map, 'us', ROLE.sergeant), [4, 2], map);
  assert.deepEqual(load(map, 'us', ROLE.scout), map === 'landing' ? [4, 2] : [3, 1], map);
  assert.deepEqual(load(map, 'us', ROLE.sergeant, false), [2, 2], map);
  const each = map === 'landing' ? 2 : 1;
  for (const role of [ROLE.rifleman, ROLE.gunner]) {
    assert.deepEqual(load(map, 'us', role), [each, each], map);
    assert.deepEqual(load(map, 'ge', role), [1, 1], map);
  }
  assert.deepEqual(load(map, 'ge', ROLE.sergeant), [2, 2], map);
}
assert.deepEqual(load('meeting', 'us', ROLE.sergeant), [2, 2], 'an open field: as ever');

// On the beach the sergeant hides behind his two AN-M8 and throws his two M15 at the enemy. Then he has nothing left.
{
  const b = createBattle({ scenario: 'landing', seed: 4, squads: 3, ...real, smokeCraft: true }),
    { rt } = b,
    man = rt.children[rt.idOf('us-s0')].find(j => rt.i.role[j] === ROLE.sergeant),
    body = b.bodies[rt.ext[man]],
    thrown = [];
  rt.think = () => {};
  while (b.time < 3) b.step();
  for (const intent of ['weapon', 'screen', 'screen', 'weapon', 'weapon']) {
    const had = new Set(b.grenades);
    rt.f.smokeAt[man] = 0;
    rt.f.squadSmokeAt[rt.i.parent[man]] = -1e9;
    b.smokes.length = 0;
    rt.i.smoke[man] = 1;
    rt.f.smokeX[man] = body.x;
    rt.f.smokeZ[man] = body.z + 20;
    rt.smokeIntents[man] = { [intent]: true };
    b.step();
    thrown.push(b.grenades.find(g => !had.has(g) && g.from === body.id)?.type.label);
    if (thrown.length === 1) assert.deepEqual([rt.f.smokes[man], Core.screenSmokes(rt, man)], [3, 2]);
  }
  assert.deepEqual(thrown, ['M15', 'AN-M8', 'AN-M8', 'M15', undefined]);
}

const before = landing(false),
  now = landing(true);
assert.ok(before.sand > 0, 'off: they smoke the sand');
assert.equal(now.sand, 0, 'on: nobody does');
assert.equal(
  createBattle({ scenario: 'meeting', seed: 4, squads: 2, ...real, smokeCraft: true }).rt.adapter.onBeach,
  undefined
);
console.log('smoke craft: ok', JSON.stringify({ plain, m15, m8, before, now }));
