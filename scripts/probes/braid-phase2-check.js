#!/usr/bin/env node
/* Offline fixtures for the #905 phase 2 movement and grenade rules, each
 * with its off flag: cornerWait, pressOn, breakDrop, boundOnFire,
 * windowThrow, wallGrenade and downedClear. Run: node scripts/probes/braid-phase2-check.js
 * Cognition frozen (rt.tactics = null); actions called on hand-built
 * contexts, as the care check does. No browser, CI or benchmark.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
const Tactics = require(path.join(root, 'braid', 'tactics.js'));
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const action = id => Tactics.tables[0].find(a => a.id === id);
// Open ground on the duel map, everyone far off; the man at (250, 150) facing north.
function field(opts, scenario) {
  const b = W.createBattle(
    Object.assign({ seed: 7, scenario: scenario || 'duel', duration: 600, variety: false }, opts)
  );
  b.rt.tactics = null;
  const all = b.order.map(id => b.bodies[id]);
  all.forEach((m, k) => {
    m.x = 20 + (k % 10) * 6;
    m.z = m.side ? 480 : 20;
    m.previous = null;
    b.rt.i.move[m.idx] = 0;
    b.rt.i.fire[m.idx] = 0;
  });
  for (let k = 0; k < 30; k++) b.step();
  const man = all.find(m => m.side === 0 && m.role === 0);
  man.x = 250;
  man.z = 150;
  man.heading = 0;
  b.rt.f.x[man.idx] = 250;
  b.rt.f.z[man.idx] = 150;
  return { b, man, all };
}
function ctx(b, man, extra) {
  const c = Tactics.context(b.rt, man.idx);
  return Object.assign(c, extra);
}

check('pressOn: on the attack, a heard enemy 130 m off does not send him back to cover behind him', () => {
  const run = opts => {
    const { b, man } = field(opts);
    // Just past the crater at (250, 170): the nearest cover is 12 m behind him.
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    const base = {
      contact: true,
      underFire: false,
      task: { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 },
      threat: { sub: -2, src: 2, x: 250, z: 312, d: 130, conf: 0.6, seen: b.time }
    };
    const heard = action('cover').score(ctx(b, man, base)),
      seen = action('cover').score(
        ctx(
          b,
          man,
          Object.assign({}, base, { threat: Object.assign({}, base.threat, { src: 0, d: 60, z: 242 }) })
        )
      );
    return { heard, seen };
  };
  const on = run(),
    off = run({ pressOn: false });
  assert.equal(on.heard, 0, 'heard far off: no run back');
  assert.ok(on.seen > 0.5, 'seen at 60 m: cover as before (' + on.seen + ')');
  assert.ok(off.heard > 0.5, 'pressOn:false: back to cover (' + off.heard + ')');
});

check('pressOn: withdrawing, he takes cover on the way back, not back toward the enemy', () => {
  // The crater at (250, 170). A withdrawal's direction is the line of attack (north).
  const run = (z, opts) => {
    const { b, man } = field(opts);
    man.z = z;
    b.rt.f.z[man.idx] = z;
    return action('cover').score(
      ctx(b, man, {
        contact: true,
        underFire: false,
        task: { roleCode: 4, x: 250, z: 400, dx: 0, dz: 1 },
        threat: { sub: -2, src: 2, x: 250, z: 312, d: 130, conf: 0.6, seen: b.time }
      })
    );
  };
  assert.ok(run(182) > 0.5, 'cover 12 m on the way back: taken (' + run(182) + ')');
  assert.equal(run(158), 0, 'cover 12 m toward the enemy: not taken');
  assert.ok(run(158, { pressOn: false }) > 0.5, 'pressOn:false: any cover');
});

check('pressOn: supporting, a heard enemy does not send him back to cover behind him; he gets down', () => {
  const run = opts => {
    const { b, man } = field(opts);
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    b.rt.i.move[man.idx] = 0;
    action('support').run(
      ctx(b, man, {
        contact: true,
        underFire: false,
        task: { roleCode: 3, x: 250, z: 400, dx: 0, dz: 1 },
        threat: { sub: -2, src: 2, x: 250, z: 312, d: 130, conf: 0.6, seen: b.time }
      })
    );
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he holds where he is');
  assert.equal(run({ pressOn: false }), 1, 'pressOn:false: back to the crater');
});

check('cornerWait: waiting his turn at a corner, he does not walk back to his place', () => {
  /* A corner at (250, 170) approached from the south. The first man is at
     the stop point (3 m short), the second waits 4.5 m short; ours is
     third, his place 12 m short (z 158). Returns how far short of the
     corner he walks to (0: he waits where he is). */
  const run = (z, opts) => {
    const { b, man, all } = field(opts);
    const [head, second] = all.filter(m => m !== man && m.side === 0);
    head.x = second.x = 250;
    head.z = 167;
    second.z = 165.5;
    b.rt.f.x[head.idx] = b.rt.f.x[second.idx] = 250;
    b.rt.f.z[head.idx] = 167;
    b.rt.f.z[second.idx] = 165.5;
    man.z = z;
    b.rt.f.z[man.idx] = z;
    b.rt.i.cornerId[man.idx] = 5;
    b.rt.f.cornerX[man.idx] = 250;
    b.rt.f.cornerZ[man.idx] = 170;
    b.rt.f.coverX[man.idx] = 250;
    b.rt.f.coverZ[man.idx] = 167;
    b.rt.cornerQ = Object.create(null);
    b.rt.cornerQ['0:5'] = [
      { i: head.idx, seen: b.time, head: b.time },
      { i: second.idx, seen: b.time, head: -1 }
    ];
    b.rt.i.move[man.idx] = 0;
    action('advance').run(
      ctx(b, man, { contact: false, task: { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 } })
    );
    const it = b.rt.intent(man.idx);
    return it.move ? +(170 - it.z).toFixed(1) : 0;
  };
  assert.equal(run(161), 0, '9 m short, 4.5 m behind the second man: he waits where he is');
  assert.equal(run(161, { cornerWait: false }), 12, 'cornerWait:false: back to his place 12 m short');
  assert.equal(run(163.5), 9.5, '2 m behind the second man: he steps back 3 m');
  assert.equal(run(166.5), 7.5, 'inside 4.5 m of the corner: he steps back to 7.5 m');
  assert.equal(run(150), 12, 'farther than his place: up to it, as before');
});

check('breakDrop: his nerve goes and he drops flat for 1.5 s before he moves', () => {
  const run = opts => {
    const { b, man } = field(opts);
    b.rt.f.actionStart[man.idx] = b.time;
    const c = ctx(b, man, {
      contact: true,
      underFire: true,
      isolated: false,
      threat: { sub: -2, src: 0, x: 250, z: 200, d: 50, conf: 1, seen: b.time },
      threatDist: 50
    });
    b.rt.i.move[man.idx] = 1;
    action('break').run(c);
    return { move: b.rt.i.move[man.idx], stance: b.rt.i.desiredStance[man.idx] };
  };
  const on = run(),
    off = run({ breakDrop: false });
  assert.equal(on.move, 0, 'he holds');
  assert.equal(on.stance, 2, 'flat');
  assert.equal(off.move, 1, 'breakDrop:false: he crawls off at once');
});

check('boundOnFire: a man of the moving team rushes only while his base of fire is shooting', () => {
  const run = (opts, baseFired, up) => {
    const { b, man, all } = field(opts);
    const sq = b.rt.i.parent[man.idx],
      mate = all.find(
        m => m !== man && b.rt.i.parent[m.idx] === sq && b.rt.i.team[m.idx] !== b.rt.i.team[man.idx]
      );
    b.rt.f.lastFiredAt[mate.idx] = baseFired != null ? b.time - baseFired : 0;
    const c = ctx(b, man, {
      contact: true,
      task: { roleCode: 2, x: 250, z: 200, boundX: 250, boundZ: 190, rush: true, dx: 0, dz: 1 }
    });
    b.rt.i.move[man.idx] = up ? 1 : 0;
    b.rt.i.moveMode[man.idx] = up ? 2 : 0;
    action('bound').run(c);
    return b.rt.i.move[man.idx];
  };
  assert.equal(run({}, null), 0, 'base silent: he stays down');
  assert.equal(run({}, 0.3), 1, 'base fired 0.3 s ago: he goes');
  assert.equal(run({}, 1.5), 0, 'down, base last fired 1.5 s ago: he stays down');
  assert.equal(run({}, 1.5, true), 1, 'up in his rush, a 1.5 s pause in their fire: he runs on');
  assert.equal(run({}, 3, true), 0, 'up, 3 s without a shot: he gets down');
  assert.equal(run({ boundOnFire: false }, null), 1, 'boundOnFire:false: he goes anyway');
});

check('windowThrow: from a window post a lob goes out through the window', () => {
  const run = opts => {
    const b = W.createBattle(
        Object.assign({ seed: 7, scenario: 'meeting', duration: 60, variety: false }, opts)
      ),
      B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
      w = B.posts.find(p => p.kind === 'window' && p.nz < -0.5),
      man = b.order.map(id => b.bodies[id]).find(m => m.side === 0);
    man.x = w.x;
    man.z = w.z;
    const land = b.rt.adapter.grenadeLands(man.id, w.x, w.z - 20);
    return Math.hypot(land.x - w.x, land.z - (w.z - 20));
  };
  assert.ok(run() < 3, 'lands by the target (' + run().toFixed(1) + ' m off)');
  assert.ok(run({ windowThrow: false }) > 15, 'windowThrow:false: it strikes the house at his feet');
  // At a man in the same house: the roof stops it, as before.
  const b = W.createBattle({ seed: 7, scenario: 'meeting', duration: 60, variety: false }),
    B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
    w = B.posts.find(p => p.kind === 'window' && p.nz < -0.5),
    man = b.order.map(id => b.bodies[id]).find(m => m.side === 0);
  man.x = w.x;
  man.z = w.z;
  const inRoom = b.rt.adapter.grenadeLands(man.id, B.x, B.z);
  assert.ok(inRoom.bounced, 'a throw within the house strikes its roof');
});

check('wallGrenade: within 30 m a man believed behind a wall is bombed on a heard fix', () => {
  const run = (opts, wallZ, round) => {
    const { b, man } = field(opts);
    b.terrain.features.push(
      round
        ? { type: 'wall', x: 250, z: wallZ, r: 3, h: 1.15 }
        : { type: 'cwall', x: 250, z: wallZ || 172, hw: 4, hd: 0.4, a: 0, h: 1.2 }
    );
    b.rt.f.throwAt[man.idx] = 0;
    b.rt.f.squadGrenadeAt[b.rt.i.parent[man.idx]] = -1e9;
    b.rt.actionName[man.idx] = 'cover';
    const c = ctx(b, man, {
      contact: true,
      threat: { sub: -2, src: 2, x: 250, z: 174, d: 24, conf: 0.4, seen: b.time }
    });
    Tactics.post(c);
    return b.rt.i.throw[man.idx];
  };
  assert.equal(run(), 1, 'he throws at the wall line');
  assert.equal(run({}, 176.5), 0, 'the wall beyond the man, nothing between: not on a heard fix');
  assert.equal(run({}, 170, true), 1, 'a round wall between them: he throws');
  assert.equal(run({}, 178, true), 0, 'a round wall beyond the man: not on a heard fix');
  assert.equal(run({ wallGrenade: false }), 0, 'wallGrenade:false: not on a heard fix');
});

check('downedClear: no grenade within 13 m of a friend lying wounded', () => {
  const run = opts => {
    const { b, man, all } = field(opts);
    const mate = all.find(m => m !== man && m.side === 0);
    mate.x = 250;
    mate.z = 179; // 11 m past the man he throws at
    b.rt.f.x[mate.idx] = 250;
    b.rt.f.z[mate.idx] = 179;
    b.rt.i.alive[mate.idx] = 0;
    b.rt.actionName[mate.idx] = 'down';
    b.rt.f.throwAt[man.idx] = 0;
    b.rt.f.squadGrenadeAt[b.rt.i.parent[man.idx]] = -1e9;
    b.rt.actionName[man.idx] = 'cover';
    Tactics.post(
      ctx(b, man, {
        contact: true,
        threat: { sub: -2, src: 0, x: 250, z: 168, d: 18, conf: 1, seen: b.time }
      })
    );
    return b.rt.i.throw[man.idx];
  };
  assert.equal(run(), 0, 'he does not throw');
  assert.equal(run({ downedClear: false }), 1, 'downedClear:false: he throws');
});

console.log(failed + ' phase 2 contract failures');
process.exitCode = failed ? 1 : 0;
