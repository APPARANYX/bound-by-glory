'use strict';
// nestShield (Ivan 2026-12-31): small arms and a tank's machine gun only pin a man at a nest's gun; heavier
// weapons still kill him. A rifleman fires aimed rounds at the gunner of a manned nest, from its front or its rear.
const assert = require('node:assert/strict');
const World = require('./world.js');
const Nests = require('./nests.js');
const { battleOptions } = require('./battle-setup.js');

function duel(nestShield, from, r = 30) {
  const b = World.createBattle({
    scenario: 'bocage',
    seed: 2,
    armor: 2,
    destruction: true,
    ...(nestShield == null ? {} : { nestShield })
  });
  const rt = b.rt;
  rt.tactics = null; // fixed orders: nobody decides anything else
  const g = b.nests.guns[0];
  const side = g.side;
  const gunner = b.bodyList(side, true).find(m => m.role === 0);
  const rifle = b.bodyList(1 - side, true).find(m => m.role === 0);
  const put = (m, x, z, heading) => {
    rt.f.x[m.idx] = m.x = x;
    rt.f.z[m.idx] = m.z = z;
    m.heading = heading;
  };
  // Everyone else far off.
  for (const m of Object.values(b.bodies)) if (m !== gunner && m !== rifle) put(m, 5 + m.idx, 5, 0);
  const seat = Nests.at(g, g.heading, Nests.PLACE.gunner);
  put(gunner, seat.x, seat.z, g.a);
  // r m out along the embrasure (front), or `from` radians off it, facing the gun.
  const a = from === 'front' ? g.a : g.a + from;
  const rx = g.x + Math.sin(a) * r,
    rz = g.z + Math.cos(a) * r;
  put(rifle, rx, rz, Math.atan2(gunner.x - rx, gunner.z - rz));
  rt.intent = i =>
    i === rifle.idx
      ? {
          fire: 1,
          target: gunner.id,
          aim: Math.atan2(gunner.x - rifle.x, gunner.z - rifle.z),
          stance: 'stand',
          drag: -1,
          treat: -1
        }
      : { stance: 'crouch', drag: -1, treat: -1 };
  let ticks = 0;
  for (; ticks < 900 && gunner.alive && !gunner.downed; ticks++) {
    rt.actionName[gunner.idx] = 'man-gun';
    gunner.gunAsk = { id: g.id, role: 'gunner' };
    gunner.hp = Math.min(gunner.hp, 30); // one round that strikes him puts him out
    b.step();
  }
  assert.ok(gunner.gun || !gunner.alive || gunner.downed, 'he stayed at the gun');
  return {
    out: !gunner.alive || gunner.downed,
    saves: b.stats.nestSaves || 0,
    flag: rt.flags.nestShield,
    rounds: rt.f.shotsFired[rifle.idx]
  };
}

// Off (the world's default, or false): a rifle round puts the gunner out, from the front.
const off = duel(false, 'front'),
  omitted = duel(undefined, 'front');
assert.equal(off.flag, false);
assert.equal(off.out, true, 'off: a rifle puts the gunner out');
assert.equal(off.saves, 0);
assert.deepEqual(omitted, off, 'nestShield false is the battle without it');

// On, from the front: every round that would have struck him only pins him.
const front = duel(true, 'front');
console.log('front: out', front.out, 'rounds', front.rounds, 'kept off', front.saves);
assert.equal(front.flag, true);
assert.equal(front.out, false, 'on: the bags keep the rifle off the gunner');
assert.ok(front.saves >= 3, 'rounds that would have struck him were kept off');

// On, from behind the nest's line: no bags between, and the rifle puts him out.
const rear = duel(true, -2.4, 12); // 12 m out, 137 degrees off its embrasure: the open side of this corner
console.log('rear: out', rear.out, 'rounds', rear.rounds, 'kept off', rear.saves);
assert.equal(rear.out, true, 'from behind the nest it does not shield him');
assert.equal(duel(false, -2.4, 12).out, true);
assert.equal(rear.saves, 0);

// The Lab and the game turn it on; ?nestShield=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'bocage', seed: 1, search: '' }).nestShield, true);
assert.equal(battleOptions({ scenario: 'bocage', seed: 1, search: '?nestShield=0' }).nestShield, false);
assert.equal(battleOptions({ scenario: 'bocage', seed: 1, variant: 'no-nest-shield' }).nestShield, false);
console.log('nest-shield-check ok');
