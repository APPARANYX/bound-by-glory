#!/usr/bin/env node
/* Offline fixtures for the #905 phase 2 movement and grenade rules, each
 * with its off flag: cornerWait, pressOn, breakDrop, goToGround, boundOnFire,
 * windowThrow, wallGrenade, downedClear, arrivedHold, dropNotBack, roomEdge,
 * rushKneel, isolatedDrop, medicOnWay, clearOfCasualty, trackBack, haulDone,
 * dragFollow, casualtyKeep, careCommit, patchQuiet, nadeWait, towardHeld,
 * haulStraight, haulClear, boundPast, hopTest, boundLateral, panic, stepPast, clearNerve, claimPass and rushRoom (settleSafe: braid-presentation and the
 * combat audit's post-throw ingress). Run: node scripts/probes/braid-phase2-check.js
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
  assert.equal(
    run({ pressOn: false, dropNotBack: false }),
    1,
    'pressOn:false, dropNotBack:false: back to the crater'
  );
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
  // No cover in reach here: the move breakDrop holds back is the crawl to the point 6 m back (goToGround:false).
  const on = run({ goToGround: false }),
    off = run({ breakDrop: false, goToGround: false });
  assert.equal(on.move, 0, 'he holds');
  assert.equal(on.stance, 2, 'flat');
  assert.equal(off.move, 1, 'breakDrop:false: he crawls off at once');
});

check('goToGround: broken, with no cover in reach, he goes prone where he is and holds', () => {
  // The threat 50 m north; the only cover near, the crater at (250, 170), is toward it.
  const run = opts => {
    const { b, man } = field(opts);
    const f = b.rt.f,
      i = man.idx;
    f.actionStart[i] = b.time - 2; // past the 1.5 s drop
    f.coverSetAt[i] = 0; // no spot of his own
    const c = ctx(b, man, {
      contact: true,
      underFire: true,
      isolated: false,
      threat: { sub: -2, src: 0, x: 250, z: 200, d: 50, conf: 1, seen: b.time },
      threatDist: 50
    });
    b.rt.i.move[i] = 1;
    action('break').run(c);
    return {
      move: b.rt.i.move[i],
      stance: b.rt.i.desiredStance[i],
      spot: f.coverSetAt[i] > 0 ? { x: f.coverX[i], z: f.coverZ[i], kind: b.rt.i.coverKind[i] } : null
    };
  };
  const on = run(),
    off = run({ goToGround: false });
  assert.equal(on.move, 0, 'he holds where he is');
  assert.equal(on.stance, 2, 'prone');
  assert.equal(on.spot, null, 'no point in the open is committed');
  assert.equal(off.move, 1, 'goToGround:false: he crawls');
  assert.ok(off.spot && off.spot.kind === 1, 'goToGround:false: to a point in the open');
  assert.equal(+(150 - off.spot.z).toFixed(1), 6, 'goToGround:false: 6 m straight back');
});

check(
  'panic: pinned under fire, he swears, hits the dirt, then scrambles flat to the nearest cover in reach',
  () => {
    // Trying to go north to (250, 200), 5 s and not a metre on, rounds from the south;
    // the crater at (250, 170) is 8 m on, away from the fire; an enemy 17 m off hears him.
    const run = (opts, sinceStart) => {
      const { b, man, all } = field(opts);
      const f = b.rt.f,
        I = b.rt.i,
        i = man.idx,
        ear = all.find(m => m.side === 1);
      man.z = 162;
      f.z[i] = 162;
      ear.x = 262;
      ear.z = 150;
      f.x[ear.idx] = 262;
      f.z[ear.idx] = 150;
      I.move[i] = 1;
      f.intentX[i] = 250;
      f.intentZ[i] = 200;
      // His trail: 5 s of trying, and still within a metre of where he was.
      b.rt.pinTrail = b.rt.pinTrail || [];
      b.rt.pinTrail[i] = [0, 1, 2, 3, 4, 5].map(k => ({ t: b.time - 5 + k, x: 250, z: 162 - (k % 2) * 0.6 }));
      f.coverSetAt[i] = 0;
      const heard = () => {
        let n = 0;
        for (let k = 0; k < 8; k++)
          if (b.rt.tr.sub[ear.idx * 8 + k] !== -1 && b.rt.tr.src[ear.idx * 8 + k] === 2) n++;
        return n;
      };
      const extra = {
          contact: true,
          underFire: true,
          isolated: false,
          threat: { sub: -2, src: 0, x: 250, z: 110, d: 52, conf: 1, seen: b.time },
          threatDist: 52
        },
        eligible = action('panic').when(ctx(b, man, extra)),
        calm = action('panic').when(ctx(b, man, Object.assign({}, extra, { underFire: false }))),
        before = heard();
      b.rt.actionName[i] = 'panic';
      f.actionStart[i] = b.time - sinceStart;
      action('panic').run(ctx(b, man, extra));
      return {
        eligible,
        calm,
        panics: b.rt.metrics.panics,
        heardBy: heard() - before,
        move: I.move[i],
        mode: I.moveMode[i],
        stance: I.desiredStance[i],
        to: I.move[i] ? { x: f.intentX[i], z: f.intentZ[i] } : null
      };
    };
    const drop = run({}, 0),
      scramble = run({}, 2),
      off = run({ panic: false }, 0);
    assert.equal(drop.eligible, true, 'pinned 5 s under fire: panic is eligible');
    assert.equal(drop.calm, false, 'not under fire: no panic');
    assert.equal(drop.panics, 1, 'one spell, one shout');
    assert.ok(drop.heardBy >= 1, 'the enemy 17 m off hears him');
    assert.equal(drop.move, 0, 'first he hits the dirt');
    assert.equal(drop.stance, 2, 'flat');
    assert.equal(scramble.move, 1, 'after the drop he scrambles');
    assert.equal(scramble.mode, 2, 'a dash: the cover is over 6 m off');
    assert.ok(scramble.to && Math.abs(scramble.to.z - 170) < 3, 'to the crater, away from the fire');
    assert.equal(scramble.stance, 2, 'flat');
    assert.equal(off.eligible, false, 'panic:false: never');
  }
);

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
  assert.equal(run({}, 1.5, true), 0, 'up in his rush, 1.5 s without a shot: he stops (rushKneel)');
  assert.equal(run({ rushKneel: false }, 1.5, true), 1, 'rushKneel:false: a 1.5 s pause, he runs on');
  assert.equal(run({ rushKneel: false }, 3, true), 0, 'rushKneel:false: 3 s without a shot, he gets down');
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

check('rushKneel: stopped for his base, he kneels 2 s, then goes flat', () => {
  const run = (opts, waited, underFire) => {
    const { b, man, all } = field(opts);
    const sq = b.rt.i.parent[man.idx];
    all.forEach(m => {
      if (b.rt.i.parent[m.idx] === sq) b.rt.f.lastFiredAt[m.idx] = 0;
    });
    const task = { roleCode: 2, x: 250, z: 200, boundX: 250, boundZ: 190, rush: true, dx: 0, dz: 1 };
    b.rt.tasks[man.idx] = task;
    b.rt.actionName[man.idx] = 'bound';
    const threat = { sub: -2, src: 0, x: 250, z: 260, d: 110, conf: 1, seen: b.time };
    b.rt.i.move[man.idx] = 1;
    b.rt.i.moveMode[man.idx] = 2;
    action('bound').run(ctx(b, man, { contact: true, task, threat, threatDist: 110 }));
    if (b.rt.rushWait) b.rt.rushWait[man.idx] = b.time - waited;
    b.rt.i.stance[man.idx] = 1;
    b.rt.f.stanceAt[man.idx] = b.time - 5;
    Tactics.post(ctx(b, man, { contact: true, task, threat, threatDist: 110, underFire: !!underFire }));
    return b.rt.i.stance[man.idx];
  };
  assert.equal(run({}, 0.5), 1, '0.5 s: on one knee');
  assert.equal(run({}, 2.5), 2, '2.5 s: flat');
  assert.equal(run({}, 0.5, true), 2, 'under fire: flat at once');
  assert.equal(run({ rushKneel: false }, 0.5), 2, 'rushKneel:false: flat at once');
});

check('arrivedHold: a move to where he stands is a hold', () => {
  const run = (opts, off) => {
    const { b, man } = field(opts);
    b.rt.i.move[man.idx] = 0;
    // A task whose formation point for him lies `off` m north of where he stands.
    const task = { roleCode: 1, x: 250, z: 300, r: 0, dx: 0, dz: 1 };
    const fp = Tactics.formationPoint(ctx(b, man, { task }));
    task.x += man.x - fp.x;
    task.z += man.z - fp.z + off;
    action('advance').run(ctx(b, man, { contact: false, task }));
    return b.rt.i.move[man.idx];
  };
  assert.equal(run({}, 0.5), 0, '0.5 m from his place: he holds');
  assert.equal(run({ arrivedHold: false }, 0.5), 1, 'arrivedHold:false: a move to it');
  assert.equal(run({}, 5), 1, '5 m off: he moves');
});

check(
  'dropNotBack: seen, not under fire, cover behind him: he drops where he is; under fire he takes it',
  () => {
    const run = (opts, uf) => {
      const { b, man } = field(opts);
      man.z = 182;
      b.rt.f.z[man.idx] = 182;
      b.rt.f.coverSetAt[man.idx] = 0;
      b.rt.i.move[man.idx] = 0;
      action('cover').run(
        ctx(b, man, {
          contact: true,
          underFire: !!uf,
          task: { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 },
          threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
          threatDist: 60
        })
      );
      return { move: b.rt.i.move[man.idx], stance: b.rt.i.desiredStance[man.idx] };
    };
    const on = run();
    assert.equal(on.move, 0, 'he does not run back');
    assert.equal(on.stance, 2, 'prone');
    assert.equal(run({ dropNotBack: false }).move, 1, 'dropNotBack:false: back to the crater');
    assert.equal(run({}, true).move, 1, 'under fire: back to the crater');
  }
);

check('breakDrop: a man cut off from his squad drops too', () => {
  const run = opts => {
    const { b, man } = field(opts);
    b.rt.f.actionStart[man.idx] = b.time;
    b.rt.i.move[man.idx] = 1;
    action('break').run(
      ctx(b, man, {
        contact: true,
        underFire: true,
        isolated: true,
        threat: { sub: -2, src: 0, x: 250, z: 200, d: 50, conf: 1, seen: b.time },
        threatDist: 50
      })
    );
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'isolated: he drops first');
  assert.equal(run({ isolatedDrop: false }), 1, 'isolatedDrop:false (the old exemption): he does not');
});

check('roomEdge: a man clearing a house, 0.4 m inside its wall, is in the room', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'meeting', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
      info = b.rt.adapter.houseAt(B.x, B.z),
      man = b.order.map(id => b.bodies[id]).find(m => m.side === 0 && m.role === 0);
    // Just inside the south wall, half way along it.
    const l = { x: 0, z: -info.hd + 0.4 },
      co = Math.cos(info.a),
      si = Math.sin(info.a);
    man.x = info.x + l.x * co - l.z * si;
    man.z = info.z + l.x * si + l.z * co;
    b.rt.f.x[man.idx] = man.x;
    b.rt.f.z[man.idx] = man.z;
    b.rt.i.move[man.idx] = 0;
    action('clear').run(
      ctx(b, man, {
        contact: false,
        task: { roleCode: 7, bld: info.id, door: 0, slot: 0, x: info.x, z: info.z, dx: 0, dz: 1 }
      })
    );
    const it = b.rt.intent(man.idx);
    return !it.move || !!b.rt.adapter.houseAt(it.x, it.z);
  };
  assert.equal(run(), true, 'he stays in the room');
  assert.equal(run({ roomEdge: false }), false, 'roomEdge:false: sent round to the stack outside');
});

check('rushKneel: a man already down when his base falls silent stays down (no kneel)', () => {
  const { b, man, all } = field();
  const sq = b.rt.i.parent[man.idx];
  all.forEach(m => {
    if (b.rt.i.parent[m.idx] === sq) b.rt.f.lastFiredAt[m.idx] = 0;
  });
  const task = { roleCode: 2, x: 250, z: 200, boundX: 250, boundZ: 190, rush: true, dx: 0, dz: 1 };
  b.rt.tasks[man.idx] = task;
  b.rt.actionName[man.idx] = 'bound';
  b.rt.i.move[man.idx] = 0;
  action('bound').run(ctx(b, man, { contact: true, task }));
  assert.ok(!(b.rt.rushWait && b.rt.rushWait[man.idx] >= 0), 'no kneel timer for a man who was not running');
});

check('dropNotBack: the drop is kept, not re-made each think, and is no stop for the next bound', () => {
  const { b, man } = field();
  man.z = 182;
  b.rt.f.z[man.idx] = 182;
  b.rt.f.coverSetAt[man.idx] = 0;
  const task = { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 },
    threat = { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time };
  b.rt.actionName[man.idx] = 'cover';
  b.rt.f.actionStart[man.idx] = b.time - 1;
  action('cover').run(ctx(b, man, { contact: true, task, threat, threatDist: 60 }));
  const set = b.rt.f.coverSetAt[man.idx];
  assert.equal(b.rt.i.coverKind[man.idx], 3, 'a drop spot');
  action('cover').run(ctx(b, man, { contact: true, task, threat, threatDist: 60 }));
  assert.equal(b.rt.f.coverSetAt[man.idx], set, 'the same drop on the next think');
  // The next bound, 15 m ahead, with his base firing: he goes.
  const sq = b.rt.i.parent[man.idx];
  b.rt.children[sq].forEach(j => {
    if (b.rt.i.team[j] !== b.rt.i.team[man.idx]) b.rt.f.lastFiredAt[j] = b.time - 0.2;
  });
  const btask = { roleCode: 2, x: 250, z: 400, boundX: 250, boundZ: 197, rush: true, dx: 0, dz: 1 };
  b.rt.actionName[man.idx] = 'bound';
  action('bound').run(ctx(b, man, { contact: true, task: btask, threat, threatDist: 60 }));
  assert.equal(b.rt.i.move[man.idx], 1, 'he rushes on');
});

check('dropNotBack: a cover spot taken before this cover began is not run back to', () => {
  const run = opts => {
    const { b, man } = field(opts);
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    // The crater (250, 170), 12 m behind him, taken 8 s ago, before this cover began.
    b.rt.f.coverX[man.idx] = 250;
    b.rt.f.coverZ[man.idx] = 168;
    b.rt.f.coverSetAt[man.idx] = b.time - 8;
    b.rt.f.coverSince[man.idx] = b.time - 8;
    b.rt.i.coverKind[man.idx] = 0;
    b.rt.f.actionStart[man.idx] = b.time - 0.2;
    b.rt.actionName[man.idx] = 'cover';
    b.rt.i.move[man.idx] = 0;
    action('cover').run(
      ctx(b, man, {
        contact: true,
        task: { roleCode: 1, x: 250, z: 400, dx: 0, dz: 1 },
        threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
        threatDist: 60
      })
    );
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he drops where he is');
  assert.equal(run({ dropNotBack: false }), 1, 'dropNotBack:false: back to it');
});

check('dropNotBack: supporting, seen, not under fire, cover behind him: he gets down where he is', () => {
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
        threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
        threatDist: 60
      })
    );
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he holds');
  assert.equal(
    run({ dropNotBack: false }),
    1,
    'dropNotBack:false: back to the crater (a seen enemy: pressOn does not apply)'
  );
});

check('medicOnWay: under fire, 30 m from a man down, a medic takes only cover on his way', () => {
  const run = (opts, casZ) => {
    const { b, man } = field(opts);
    man.role = 4;
    b.rt.i.role[man.idx] = 4;
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    return action('cover').score(
      ctx(b, man, {
        role: 4,
        contact: true,
        underFire: true,
        task: { roleCode: 3, x: 250, z: 400, dx: 0, dz: 1 },
        threat: { sub: -2, src: 0, x: 250, z: 260, d: 78, conf: 1, seen: b.time },
        threatDist: 78,
        casualty: { sub: 3, x: 250, z: casZ, downed: true, d: Math.abs(casZ - 182) }
      })
    );
  };
  // The nearest cover, the crater at (250, 170), is behind him; the man down is 30 m ahead.
  assert.equal(run({}, 212), 0, 'cover away from the man: not taken');
  assert.ok(run({ medicOnWay: false }, 212) > 0.5, 'medicOnWay:false: taken');
  assert.ok(run({}, 152) > 0.5, 'the man down behind him, past the crater: on his way, taken');
});

check('clearOfCasualty: clearing a house, he does not stand on a friend lying wounded', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'meeting', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
      info = b.rt.adapter.houseAt(B.x, B.z),
      men = b.order.map(id => b.bodies[id]).filter(m => m.side === 0),
      man = men[0],
      down = men[1];
    man.x = info.x;
    man.z = info.z;
    b.rt.f.x[man.idx] = man.x;
    b.rt.f.z[man.idx] = man.z;
    // A friend down 0.6 m from him, in the room.
    down.x = info.x + 0.6;
    down.z = info.z;
    b.rt.f.x[down.idx] = down.x;
    b.rt.f.z[down.idx] = down.z;
    b.rt.i.alive[down.idx] = 0;
    b.rt.actionName[down.idx] = 'down';
    b.rt.i.move[man.idx] = 0;
    action('clear').run(
      ctx(b, man, {
        contact: false,
        task: { roleCode: 7, bld: info.id, door: 0, slot: 0, x: info.x, z: info.z, dx: 0, dz: 1 }
      })
    );
    const it = b.rt.intent(man.idx);
    return it.move ? Math.hypot(it.x - down.x, it.z - down.z) : -1;
  };
  const on = run();
  assert.ok(on > 1.5, 'he steps off him (' + on.toFixed(2) + ' m)');
  assert.notEqual(
    run({ clearOfCasualty: false }).toFixed(2),
    on.toFixed(2),
    'clearOfCasualty:false: to his corner as before'
  );
});

check('stepPast: in a room, a man on a friend lying wounded steps off on the side he is going', () => {
  const run = (opts, downAt) => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'meeting', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
      info = b.rt.adapter.houseAt(B.x, B.z),
      men = b.order.map(id => b.bodies[id]).filter(m => m.side === 0),
      man = men[0],
      down = men[1];
    man.x = info.x;
    man.z = info.z;
    b.rt.f.x[man.idx] = man.x;
    b.rt.f.z[man.idx] = man.z;
    if (downAt) {
      down.x = downAt.x;
      down.z = downAt.z;
      b.rt.f.x[down.idx] = down.x;
      b.rt.f.z[down.idx] = down.z;
      b.rt.i.alive[down.idx] = 0;
      b.rt.actionName[down.idx] = 'down';
    }
    b.rt.i.move[man.idx] = 0;
    action('clear').run(
      ctx(b, man, {
        contact: false,
        task: { roleCode: 7, bld: info.id, door: 0, slot: 0, x: info.x, z: info.z, dx: 0, dz: 1 }
      })
    );
    const it = b.rt.intent(man.idx);
    return { man: { x: man.x, z: man.z }, move: it.move, x: it.x, z: it.z };
  };
  // Where he is going in the room with nobody down.
  const free = run({}),
    l = Math.hypot(free.x - free.man.x, free.z - free.man.z);
  assert.ok(free.move && l > 2.5, 'his corner or post is across the room (' + l.toFixed(2) + ' m)');
  // A friend lies 0.6 m from him on the way there: he is on him.
  const O = {
    x: free.man.x + ((free.x - free.man.x) / l) * 0.6,
    z: free.man.z + ((free.z - free.man.z) / l) * 0.6
  };
  const side = r => (r.x - O.x) * (free.x - O.x) + (r.z - O.z) * (free.z - O.z),
    on = run({}, O),
    off = run({ stepPast: false }, O);
  assert.ok(on.move && Math.hypot(on.x - O.x, on.z - O.z) > 1.5, 'he steps off him');
  assert.ok(side(on) > 0, 'past him, on the side of his corner');
  assert.ok(off.move && Math.hypot(off.x - O.x, off.z - O.z) > 1.5, 'stepPast:false: he steps off him');
  assert.ok(side(off) < 0, 'stepPast:false: on his own side, back the way he came, as before');
});

check('trackBack: cover back over the ground he just made, not under fire: he drops where he is', () => {
  const run = opts => {
    const { b, man } = field(opts);
    // He walked from (250, 166) to (250, 182) in the last 8 s; the crater (250, 170) is behind him on his track.
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    b.rt.trail = [];
    b.rt.trail[man.idx] = [
      { t: b.time - 7, x: 250, z: 166 },
      { t: b.time - 3, x: 250, z: 176 }
    ];
    b.rt.f.coverSetAt[man.idx] = 0;
    b.rt.i.move[man.idx] = 0;
    // His task points south: along it, the crater is ahead of him.
    action('cover').run(
      ctx(b, man, {
        contact: true,
        task: { roleCode: 3, x: 250, z: 100, dx: 0, dz: -1 },
        threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
        threatDist: 60
      })
    );
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he drops');
  assert.equal(run({ trackBack: false }), 1, 'trackBack:false: back to the crater (ahead along his task)');
});

check('haulDone: at the end of the way he can haul (by a wall), the haul is done', () => {
  const run = opts => {
    const { b, man, all } = field(opts);
    const cas = all.find(m => m !== man && m.side === 0 && b.rt.i.parent[m.idx] === b.rt.i.parent[man.idx]);
    cas.x = 250;
    cas.z = 148.85;
    b.rt.f.x[cas.idx] = cas.x;
    b.rt.f.z[cas.idx] = cas.z;
    b.rt.i.alive[cas.idx] = 0;
    b.rt.actionName[cas.idx] = 'down';
    // His shelter point 3 m on, the point beyond it 4.2 m on, where he already stands (the world's repair).
    b.rt.dragGoal = [];
    b.rt.dragGoal[man.idx] = { sub: cas.idx, x: 250, z: 151.85, t: b.time - 5 };
    const hx = 250,
      hz = 151.85 + 1.2;
    b.rt.goalResults[man.idx] = { requestedX: hx, requestedZ: hz, status: 'accepted', x: 250, z: 150.4 };
    const c = ctx(b, man, {
      contact: true,
      threat: { sub: -2, src: 0, x: 250, z: 240, d: 90, conf: 1, seen: b.time },
      casualty: { sub: cas.idx, x: cas.x, z: cas.z, downed: true, d: 1.15 }
    });
    action('drag').run(c);
    return b.rt.i.dragDone[man.idx] === cas.idx;
  };
  assert.equal(run(), true, 'done');
  assert.equal(run({ haulDone: false }), false, 'haulDone:false: he hauls on');
});

check('dragFollow: hauled into a wall, the man slides along it; the dragger hauls on to 2.2 m', () => {
  const run = opts => {
    const { b, man, all } = field(opts);
    b.terrain.features.push({ type: 'cwall', x: 251.3, z: 150, hw: 0.4, hd: 4, a: 0, h: 1.2 });
    const cas = all.find(m => m !== man && m.side === 0);
    // The dragger 1.6 m north-east of him, round the wall's end; the straight haul cuts into it.
    man.x = 250.3;
    man.z = 154.6;
    cas.x = 250.2;
    cas.z = 152.9;
    cas.downed = true;
    cas.alive = true;
    cas.helper = man.id;
    man.dragging = cas.id;
    b.rt.f.x[man.idx] = man.x;
    b.rt.f.z[man.idx] = man.z;
    b.rt.i.drag[man.idx] = cas.idx;
    b.rt.i.move[man.idx] = 0;
    const z0 = cas.z;
    b.step();
    return +(cas.z - z0).toFixed(3);
  };
  assert.ok(run() > 0.01, 'he moves (' + run() + ')');
  const hold = opts => {
    const { b, man, all } = field(opts);
    const cas = all.find(m => m !== man && m.side === 0);
    b.rt.i.drag[man.idx] = cas.idx;
    b.rt.actionName[man.idx] = 'drag';
    b.rt.dragGoal = [];
    b.rt.dragGoal[man.idx] = { sub: cas.idx, x: 250, z: 160, t: b.time };
    action('drag').run(
      ctx(b, man, {
        contact: true,
        threat: { sub: -2, src: 0, x: 250, z: 240, d: 90, conf: 1, seen: b.time },
        casualty: { sub: cas.idx, x: 250, z: 148.2, downed: true, d: 1.8 }
      })
    );
    const it = b.rt.intent(man.idx);
    return it.z > 150;
  };
  assert.equal(hold(), true, 'at 1.8 m he hauls on toward the shelter');
  assert.equal(hold({ dragFollow: false }), false, 'dragFollow:false: back to him first');
});

check('casualtyKeep: a medic keeps going to the man he had, a step nearer another', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'duel', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const us = b.order.map(id => b.bodies[id]).filter(m => m.side === 0),
      medic = us.find(m => m.role === 4) || us[3],
      [a, c] = us.filter(m => m !== medic);
    b.order
      .map(id => b.bodies[id])
      .forEach(m => {
        if (m.side === 1) m.z = 480;
      });
    medic.role = 4;
    medic.x = 250;
    medic.z = 150;
    [a, c].forEach((m, k) => {
      m.x = 250 + (k ? 1 : -1) * 10;
      m.z = 150;
      m.downed = true;
      m.hp = 10;
      m.bleedMajor = 0.3;
    });
    a.x = 239.5; // A 10.5 m off, C 10 m
    medic.casKeep = { id: a.id, t: 0 };
    b.step();
    return b.rt.i.casSub[medic.idx] === a.idx;
  };
  assert.equal(run(), true, 'he stays with A');
  assert.equal(run({ casualtyKeep: false }), false, 'casualtyKeep:false: to C, the nearer');
});

check('roomOne: one test of "in the room" for the action, its stack queue and its name', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'meeting', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const B = b.terrain.features.find(f => f.type === 'building' && f.x === 120 && f.z === 250),
      info = b.rt.adapter.houseAt(B.x, B.z),
      us = b.order.map(id => b.bodies[id]).filter(m => m.side === 0),
      [inner, outer] = us;
    const co = Math.cos(info.a),
      si = Math.sin(info.a),
      at = (m, lz) => {
        m.x = info.x - lz * si;
        m.z = info.z + lz * co;
        b.rt.f.x[m.idx] = m.x;
        b.rt.f.z[m.idx] = m.z;
      };
    at(inner, -info.hd + 0.3); // 0.3 m inside the south wall
    at(outer, -info.hd - 6);
    const task = { roleCode: 7, bld: info.id, door: 0, slot: 0, x: info.x, z: info.z, dx: 0, dz: 1 };
    // The inner man is still in the door queue; the outer man's think prunes it.
    const key = b.rt.i.side[inner.idx] + ':' + info.id + ':0';
    b.rt.entryQ = Object.create(null);
    b.rt.entryQ[key] = { list: [{ i: inner.idx, seen: b.time, go: 0 }], nextAt: 0, nadeAt: -1e9 };
    action('clear').run(ctx(b, outer, { contact: false, task }));
    const queued = b.rt.entryQ[key].list.map(e => e.i).indexOf(inner.idx) >= 0;
    return { queued, why: action('clear').why(ctx(b, inner, { task })) };
  };
  const on = run(),
    off = run({ roomOne: false });
  assert.equal(on.why, 'hold-room', 'named holding the room');
  assert.equal(off.why, 'stack-and-enter', 'roomOne:false: named stacking');
  assert.equal(on.queued, false, 'not left waiting in the stack');
  assert.equal(off.queued, true, 'roomOne:false: still in the queue');
});

check('careCommit: going for a man down to drag him, he does not break off for cover', () => {
  const run = opts => {
    const { b, man, all } = field(opts);
    const cas = all.find(m => m !== man && m.side === 0);
    man.z = 182;
    b.rt.f.z[man.idx] = 182;
    b.rt.actionName[man.idx] = 'drag';
    b.rt.i.drag[man.idx] = cas.idx;
    return action('cover').score(
      ctx(b, man, {
        contact: true,
        underFire: true,
        task: { roleCode: 3, x: 250, z: 400, dx: 0, dz: 1 },
        threat: { sub: -2, src: 0, x: 250, z: 242, d: 60, conf: 1, seen: b.time },
        threatDist: 60,
        casualty: { sub: cas.idx, x: 250, z: 190, downed: true, d: 8 }
      })
    );
  };
  assert.equal(run(), 0, 'no cover');
  assert.ok(run({ careCommit: false }) > 1, 'careCommit:false: cover outscores the drag');
});

check('patchQuiet: in contact, a medic does not go to patch a man on his feet', () => {
  const run = (opts, contact) => {
    const { b, man } = field(opts);
    return action('treat').when(
      ctx(b, man, {
        role: 4,
        contact: contact,
        underFire: false,
        casualty: { sub: 3, x: 250, z: 160, downed: false, hurt: true, bleed: 0.1, d: 10 }
      })
    );
  };
  assert.equal(run({}, true), false, 'in contact: not now');
  assert.equal(run({}, false), true, 'out of contact: he goes');
  assert.equal(run({ patchQuiet: false }, true), true, 'patchQuiet:false: not under fire is quiet enough');
});

check("nadeWait: outside a live grenade's 13 m, he does not set off across it", () => {
  const run = opts => {
    const { b, man } = field(opts);
    b.rt.f.grenBlowAt[man.idx] = b.time + 3;
    b.rt.f.grenX[man.idx] = 250;
    b.rt.f.grenZ[man.idx] = 170; // 20 m ahead of him, on his way
    b.rt.i.move[man.idx] = 0;
    const task = { roleCode: 1, x: 250, z: 300, r: 0, dx: 0, dz: 1 };
    action('advance').run(ctx(b, man, { contact: false, task }));
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he waits');
  assert.equal(run({ nadeWait: false }), 1, 'nadeWait:false: he goes');
});

check('towardHeld: a bound does not take him back to a spot he held behind him', () => {
  const run = opts => {
    const { b, man } = field(opts);
    // He holds a spot 20 m behind him (his start), committed 1 s ago; his place in the bound is 40 m ahead.
    b.rt.f.coverX[man.idx] = 250;
    b.rt.f.coverZ[man.idx] = 130;
    b.rt.f.coverSetAt[man.idx] = b.time - 1;
    b.rt.f.coverSince[man.idx] = b.time - 1;
    b.rt.i.coverKind[man.idx] = 0;
    b.rt.i.move[man.idx] = 0;
    const sq = b.rt.i.parent[man.idx];
    b.rt.children[sq].forEach(j => {
      if (b.rt.i.team[j] !== b.rt.i.team[man.idx]) b.rt.f.lastFiredAt[j] = b.time - 0.2;
    });
    const task = { roleCode: 2, x: 250, z: 300, boundX: 250, boundZ: 190, rush: false, dx: 0, dz: 1 };
    action('bound').run(ctx(b, man, { contact: false, task }));
    return b.rt.intent(man.idx).z;
  };
  assert.ok(run() > 150, 'he goes on (' + run().toFixed(1) + ')');
  assert.ok(run({ towardHeld: false }) < 150, 'towardHeld:false: back to the spot behind him');
});

check('haulStraight: a casualty is not hauled to shelter across a wall', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'duel', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const cas = b.order.map(id => b.bodies[id]).find(m => m.side === 0);
    cas.x = 250;
    cas.z = 150;
    b.terrain.features.push({ type: 'cwall', x: 250, z: 153, hw: 4, hd: 0.4, a: 0, h: 2.5 });
    const across = { x: 250, z: 156, stance: 'prone', type: 'wall' },
      beside = { x: 254, z: 148, stance: 'prone', type: 'crater' },
      orig = b.terrain.coverInfo;
    b.terrain.coverInfo = function () {
      return { sheltered: false, spots: [across, beside] };
    };
    const r = b.rt.adapter.shelterNear(cas.idx, 250, 250, 10);
    b.terrain.coverInfo = orig;
    return r.spot;
  };
  assert.equal(run().type, 'crater', 'the straight one');
  assert.equal(run({ haulStraight: false }).type, 'wall', 'haulStraight:false: across the wall');
});

check('boundPast: past his place in the bound, he does not walk back to it', () => {
  const run = opts => {
    const { b, man } = field(opts);
    b.rt.i.move[man.idx] = 0;
    // His place is 10 m behind him along the bound's direction (north).
    const task = { roleCode: 2, x: 250, z: 300, boundX: 250, boundZ: 140, rush: false, dx: 0, dz: 1 };
    action('bound').run(ctx(b, man, { contact: false, task }));
    return b.rt.i.move[man.idx];
  };
  assert.equal(run(), 0, 'he stays');
  assert.equal(run({ boundPast: false }), 1, 'boundPast:false: back to his place');
});

check('boundLateral: 50 m to the side of his bound place is not past it, for the man or the squad', () => {
  /* Bound north; the team's place (250, 200), his own within 7.5 m of it
     along the line. At (300, 204) he is 4 m ahead and over 40 m to the side. */
  const task = { roleCode: 2, x: 250, z: 300, boundX: 250, boundZ: 200, rush: false, dx: 0, dz: 1 };
  const man = (x, z, opts) => {
    const { b, man } = field(opts);
    man.x = x;
    man.z = z;
    b.rt.f.x[man.idx] = x;
    b.rt.f.z[man.idx] = z;
    b.rt.i.move[man.idx] = 0;
    action('bound').run(ctx(b, man, { contact: false, task }));
    return b.rt.i.move[man.idx];
  };
  assert.equal(man(300, 204), 1, 'he goes to his place');
  assert.equal(man(250, 255), 0, '55 m ahead on the line: he stays');
  assert.equal(man(300, 204, { boundLateral: false }), 0, 'boundLateral:false: held where he is');
  // The squad's arrival count: its moving team all at (300, 204). Still bounding = not arrived.
  const squad = opts => {
    const { b, man } = field(opts);
    const rt = b.rt,
      sq = rt.i.parent[man.idx],
      team = rt.i.team[man.idx];
    rt.i.boundState[sq] = 1;
    rt.i.boundTeam[sq] = team;
    rt.f.boundStart[sq] = b.time;
    rt.f.boundFromX[sq] = 250;
    rt.f.boundFromZ[sq] = 150;
    rt.f.boundX[sq] = 250;
    rt.f.boundZ[sq] = 200;
    rt.children[sq].forEach(j => {
      if (rt.i.team[j] !== team) return;
      rt.f.x[j] = 300;
      rt.f.z[j] = 204;
      rt.f.stress[j] = 0;
    });
    const c = Object.assign(Tactics.context(rt, sq), {
      contact: false,
      danger: true,
      order: { x: 250, z: 400, dx: 0, dz: 1, r: 30, posture: 'assault' }
    });
    Tactics.tables[1].find(a => a.id === 'bound').run(c);
    return rt.i.boundState[sq];
  };
  assert.equal(squad(), 1, 'the bound goes on: they have not arrived');
  assert.equal(squad({ boundLateral: false }), 0, 'boundLateral:false: counted arrived, the bound ends');
});

check('hopTest: a cover hop far to one side of the way is not taken', () => {
  const run = opts => {
    const { b, man } = field(opts);
    // The crater at (250, 170) is 7 m to his side and gains him 2.5 m on a place 81 m off.
    man.x = 245;
    man.z = 175;
    b.rt.f.x[man.idx] = 245;
    b.rt.f.z[man.idx] = 175;
    b.rt.i.move[man.idx] = 0;
    const sq = b.rt.i.parent[man.idx];
    b.rt.children[sq].forEach(j => {
      if (b.rt.i.team[j] !== b.rt.i.team[man.idx]) b.rt.f.lastFiredAt[j] = b.time - 0.2;
    });
    const task = { roleCode: 2, x: 215, z: 20, boundX: 215, boundZ: 100, rush: true, dx: 0, dz: -1 };
    action('bound').run(
      ctx(b, man, {
        contact: true,
        task,
        threat: { sub: -2, src: 0, x: 250, z: 300, d: 125, conf: 1, seen: b.time }
      })
    );
    const it = b.rt.intent(man.idx);
    return Math.hypot(it.x - 250, it.z - 170) < 1;
  };
  assert.equal(run(), false, 'not to the crater');
  assert.equal(run({ hopTest: false }), true, 'hopTest:false: to the crater');
});

check('haulClear: a shelter whose straight haul passes within a body of a wall end is refused', () => {
  const run = opts => {
    const b = W.createBattle(
      Object.assign({ seed: 7, scenario: 'duel', duration: 60, variety: false }, opts)
    );
    b.rt.tactics = null;
    const cas = b.order.map(id => b.bodies[id]).find(m => m.side === 0);
    cas.x = 250;
    cas.z = 150;
    // The reviewer's case: the line clears the wall's end by 0.3 m, not by a body (0.65 m).
    b.terrain.features.push({ type: 'cwall', x: 250, z: 153, hw: 2, hd: 0.4, a: 0, h: 2.5 });
    const shelter = { x: 256.5, z: 156, stance: 'prone', type: 'crater' },
      orig = b.terrain.coverInfo;
    b.terrain.coverInfo = function () {
      return { sheltered: false, spots: [shelter] };
    };
    const r = b.rt.adapter.shelterNear(cas.idx, 250, 250, 10);
    b.terrain.coverInfo = orig;
    return r.spot;
  };
  assert.equal(run(), null, 'refused');
  assert.ok(run({ haulClear: false }), 'haulClear:false: taken (0.3 m clearance)');
});

/* moveOwner (review of ba3c7696): the lease state of Runtime.moveOwner /
   noteMover, driven directly; cognition stays frozen. */
function leased(opts, scenario) {
  const f = field(opts, scenario),
    rt = f.b.rt,
    i = f.man.idx,
    k = Tactics.tables[0].findIndex(a => a.id === 'advance');
  rt.tactics = Tactics; // moveOwner reads moveKeepTier
  rt.i.action[i] = k;
  rt.i.taskRole[i] = Tactics.TASK.advance;
  return Object.assign(f, {
    rt,
    i,
    k,
    owner: () => rt.moveOwner(i, k, Tactics.tables[0][k]),
    moveAndNote: (x, z) => {
      rt.move(i, x, z, 'walk');
      if (rt.noteMover) rt.noteMover(i, k);
      // Before noteMover (ba3c7696), think() did this inline after the action ran.
      else if (rt.i.mover[i] !== k) {
        rt.i.mover[i] = k;
        rt.f.moverAt[i] = rt.t;
        rt.i.moverTask[i] = rt.i.taskRole[i];
      }
    }
  });
}

/* The take-only rule (Kit, #905 7669108727, 7670183229): a new task role
   suspends the lease and the action carrying on under the new order is not
   leased again; the next action that takes him, or a hold, starts afresh. */
check('moveOwner: a new task role suspends the lease; the same action carrying on is not re-leased', () => {
  const L = leased();
  L.moveAndNote(250, 200);
  assert.ok(L.owner() >= 0, 'leased under his first role');
  L.rt.i.taskRole[L.i] = Tactics.TASK.support;
  assert.equal(L.owner(), -1, 'a new task role suspends it');
  L.moveAndNote(250, 210);
  assert.equal(L.owner(), -1, 'the same action moving him on under the new role: still no lease');
  L.rt.hold(L.i);
  L.rt.noteMover(L.i, L.k);
  L.moveAndNote(250, 220);
  assert.equal(L.rt.i.moverTask[L.i], Tactics.TASK.support, 'after a hold, taken afresh under the new role');
  assert.ok(L.owner() >= 0, 'and leased');
  assert.equal(leased({ moveOwner: false }).owner(), -1, 'moveOwner:false: no lease');
});

/* Suspend and resume (#905 7670061838): his role coming back to the one the
   lease was taken under resumes it on its original clock, never longer. */
check(
  'moveOwner: role A -> B -> A resumes the lease on its first clock, and it still ends 6 s after the take',
  () => {
    const L = leased();
    L.moveAndNote(250, 200);
    const took = L.rt.f.moverAt[L.i];
    L.rt.i.taskRole[L.i] = Tactics.TASK.support;
    assert.equal(L.owner(), -1, 'B: suspended');
    L.moveAndNote(250, 205);
    L.rt.i.taskRole[L.i] = Tactics.TASK.advance;
    assert.ok(L.owner() >= 0, 'A again within 6 s: resumed');
    assert.equal(L.rt.f.moverAt[L.i], took, 'on the clock of the take, not re-armed');
    L.rt.t = took + 6;
    assert.equal(L.owner(), -1, '6 s after the take: over');
  }
);

check('moveOwner: indoors, a man 0.5 m short of his post is not there yet (0.2 m)', () => {
  const run = (indoors, opts) => {
    const L = leased(opts, 'village'),
      B = L.b.covers.find(c => c.type === 'building'),
      gx = indoors ? B.x : 250,
      gz = indoors ? B.z : 150;
    assert.equal(
      !!L.rt.adapter.houseAt(gx, gz),
      indoors,
      'fixture: goal ' + (indoors ? 'in' : 'out of') + ' a house'
    );
    L.rt.f.x[L.i] = gx + 0.5;
    L.rt.f.z[L.i] = gz;
    L.moveAndNote(gx, gz);
    return L.owner();
  };
  assert.ok(run(true) >= 0, 'indoors at 0.5 m: still his lease');
  assert.equal(run(false), -1, 'out of doors at 0.5 m: arrived (0.9 m)');
  assert.equal(run(true, { windowPosts: false }), -1, 'windowPosts:false: 0.9 m indoors too');
});

check('moveOwner: Runtime.reset leaves no lease state', () => {
  const L = leased();
  L.moveAndNote(250, 200);
  assert.ok(L.owner() >= 0, 'leased');
  L.rt.reset(7);
  assert.deepEqual(
    [L.rt.i.mover[L.i], L.rt.f.moverAt[L.i], L.rt.i.moverTask[L.i]],
    [-1, 0, -1],
    'mover, moverAt, moverTask cleared'
  );
});

/* routeShout: a friendly grenade 25 m off, thrown from beside him, his way
   through its 13 m: he hears the shout. Out of earshot, or his way clear
   of it, or routeShout:false: not (only within 16 m of it). */
check(
  'routeShout: within earshot of the thrower, a man whose way crosses a friendly grenade hears of it',
  () => {
    const run = (opts, o) => {
      const { b, man, all } = field(opts);
      const thrower = all.find(m => m.side === 0 && m !== man);
      thrower.x = man.x + (o.throwerOff || 4);
      thrower.z = man.z;
      const gx = man.x,
        gz = man.z + 25;
      b.rt.move(man.idx, man.x, man.z + (o.goal || 40), 'walk');
      b.grenades.push({
        fuse: 4.5,
        side: man.side,
        from: thrower.id,
        x: gx,
        z: gz,
        sx: thrower.x,
        sz: thrower.z,
        ix: gx,
        iz: gz,
        tx: gx,
        tz: gz,
        H: 0,
        s1: 1,
        h: 0,
        bounced: false,
        flightA: 0,
        flight: 0,
        landed: true,
        t: 0.4
      });
      b.step();
      return b.rt.f.grenBlowAt[man.idx] > b.time;
    };
    assert.equal(run({}, {}), true, 'his way crosses it, thrower 4 m off: told');
    assert.equal(run({}, { throwerOff: 45 }), false, 'thrower 45 m off: out of earshot');
    assert.equal(run({}, { goal: 5 }), false, 'his way stops 20 m short of it: not told');
    assert.equal(run({ routeShout: false }, {}), false, 'routeShout:false: only within 16 m');
  }
);

/* routeShout, the reaction (#905 7671540334): told only by the shout, from
   farther off, the grenade action does not take him; his own way across it
   is held until the burst (nadeWait). */
check(
  'routeShout: told only by the shout, he holds his way across it; the grenade action does not take him',
  () => {
    const { b, man, all } = field();
    const thrower = all.find(m => m.side === 0 && m !== man);
    thrower.x = man.x + 4;
    thrower.z = man.z;
    const gx = man.x,
      gz = man.z + 25;
    b.rt.move(man.idx, man.x, man.z + 40, 'walk');
    b.grenades.push({
      fuse: 4.5,
      side: man.side,
      from: thrower.id,
      x: gx,
      z: gz,
      sx: thrower.x,
      sz: thrower.z,
      ix: gx,
      iz: gz,
      tx: gx,
      tz: gz,
      H: 0,
      s1: 1,
      h: 0,
      bounced: false,
      flightA: 0,
      flight: 0,
      landed: true,
      t: 0.4
    });
    b.step();
    assert.ok(b.rt.f.grenBlowAt[man.idx] > b.time, 'told by the shout');
    const c = ctx(b, man, { task: { roleCode: Tactics.TASK.regroup, x: man.x, z: man.z + 40 } });
    assert.equal(action('grenade').when(c), false, 'the grenade action does not take him');
    action('regroup').run(c);
    assert.equal(b.rt.i.move[man.idx], 0, 'his way across it is held (nadeWait)');
  }
);

// A friendly grenade landed at (gx, gz), 0.4 s after the throw, from `from` (review of b4126041).
function frag(b, from, gx, gz) {
  b.grenades.push({
    fuse: 4.5,
    side: from.side,
    from: from.id,
    x: gx,
    z: gz,
    sx: from.x,
    sz: from.z,
    ix: gx,
    iz: gz,
    tx: gx,
    tz: gz,
    H: 0,
    s1: 1,
    h: 0,
    bounced: false,
    flightA: 0,
    flight: 0,
    landed: true,
    t: 0.4
  });
}

check('routeShout: a nearer grenade off his way does not hide the one his way crosses', () => {
  const run = opts => {
    const { b, man, all } = field(opts);
    const thrower = all.find(m => m.side === 0 && m !== man);
    thrower.x = man.x + 4;
    thrower.z = man.z;
    b.rt.move(man.idx, man.x, man.z + 40, 'walk');
    frag(b, thrower, man.x, man.z + 25); // on his way, 25 m ahead
    frag(b, thrower, man.x + 14, man.z - 2); // 14.1 m off him, 14 m off his way
    b.step();
    return {
      told: b.rt.f.grenBlowAt[man.idx] > b.time,
      z: b.rt.f.grenZ[man.idx],
      route: b.rt.i.grenRoute[man.idx]
    };
  };
  const on = run({});
  assert.equal(on.told && Math.round(on.z - 150), 25, 'he knows the one his way crosses');
  assert.equal(on.route, 1, 'from the shout');
  assert.equal(Math.round(run({ routeShout: false }).z - 150), -2, 'routeShout:false: only the nearer one');
});

check('Runtime.reset forgets the grenade he knew of (time, side, route)', () => {
  const { b, man, all } = field();
  const thrower = all.find(m => m.side === 0 && m !== man);
  thrower.x = man.x + 4;
  thrower.z = man.z;
  b.rt.move(man.idx, man.x, man.z + 40, 'walk');
  frag(b, thrower, man.x, man.z + 25);
  b.step();
  assert.ok(b.rt.f.grenBlowAt[man.idx] > 0 && b.rt.i.grenRoute[man.idx] === 1, 'fixture: told by the shout');
  b.rt.reset(7);
  assert.deepEqual(
    [b.rt.f.grenBlowAt[man.idx], b.rt.i.grenFriendly[man.idx], b.rt.i.grenRoute[man.idx]],
    [0, 0, 0],
    'grenBlowAt, grenFriendly, grenRoute cleared'
  );
});

check('Runtime.reset forgets panic: the pinned trail, the spell and when it began (review on #940)', () => {
  const { b, man } = field();
  b.step();
  b.rt.pinTrail = b.rt.pinTrail || [];
  b.rt.pinTrail[man.idx] = [{ t: 100, x: 1, z: 2 }];
  b.rt.panicPlan = b.rt.panicPlan || [];
  b.rt.panicPlan[man.idx] = { t: 100, spot: null, chosen: false };
  b.rt.f.panicAt[man.idx] = 100;
  b.rt.reset(7);
  assert.equal(b.rt.pinTrail, null, 'pinTrail cleared');
  assert.equal(b.rt.panicPlan, null, 'panicPlan cleared');
  assert.equal(b.rt.f.panicAt[man.idx], 0, 'panicAt cleared');
  // After the reset he can be pinned again on the new clock.
  b.rt.notePinned(man.idx);
  assert.ok(
    !b.rt.pinTrail || !b.rt.pinTrail[man.idx] || b.rt.pinTrail[man.idx][0].t <= b.rt.t,
    'no future-dated sample'
  );
});

check(
  'clearNerve: a man who broke off clearing a house stays out of it until he is as calm as men going in',
  () => {
    const run = opts => {
      const { b, man } = field(opts, 'strongpoint');
      const B = b.rt.adapter.buildingNear(man.x, man.z, 2000),
        i = man.idx,
        f = b.rt.f;
      const task = {
        roleCode: 7,
        bld: B.id,
        door: 0,
        side: 1,
        slot: 0,
        x: B.x,
        z: B.z,
        dx: 0,
        dz: 1,
        r: 30,
        posture: 'assault',
        frag: false
      };
      // His nerve goes while he is on the clear: the break's first tick (he drops where he is).
      b.rt.actionName[i] = 'break';
      f.actionStart[i] = b.time;
      action('break').run(ctx(b, man, { task, stress: 0.95, threat: null, isolated: false }));
      const at = s => action('clear').when(ctx(b, man, { task, stress: s }));
      const out = {
        mark: b.rt.i.brokeOff[i],
        at59: at(0.59),
        at11: at(0.11),
        at09: at(0.09),
        other: action('clear').when(
          ctx(b, man, { task: Object.assign({}, task, { bld: B.id + 1 }), stress: 0.59 })
        )
      };
      // Calm, he goes back in: the mark is spent, and a fresh fright does not keep him out.
      b.rt.actionName[i] = 'clear';
      f.actionStart[i] = b.time;
      action('clear').run(ctx(b, man, { task, stress: 0.09 }));
      out.after = b.rt.i.brokeOff[i];
      out.again = at(0.59);
      return out;
    };
    const on = run({}),
      off = run({ clearNerve: false });
    assert.ok(on.mark >= 0, 'breaking on a clear marks the house he broke off');
    assert.equal(on.at59, false, 'break over (0.59): he does not go back in');
    assert.equal(on.at11, false, 'still above 0.1: he stays out');
    assert.equal(on.at09, true, 'under 0.1: he goes back in');
    assert.equal(on.other, true, 'another house: no hold on him');
    assert.equal(on.after, -1, 'once back in, the mark is spent');
    assert.equal(on.again, true, 'a later fright without a break does not keep him out');
    assert.equal(off.mark, -1, 'clearNerve:false: no mark');
    assert.equal(off.at59, true, 'clearNerve:false: straight back in at 0.59, as before');
  }
);

check('Runtime.reset forgets clearNerve: the house he broke off', () => {
  const { b, man } = field();
  b.step();
  b.rt.i.brokeOff[man.idx] = 3;
  b.rt.reset(7);
  assert.equal(b.rt.i.brokeOff[man.idx], -1, 'brokeOff cleared');
});

check("claimPass: a comrade pausing on a man's cover spot on his way to his own does not take it", () => {
  const run = (opts, setup) => {
    const { b, man, all } = field(opts);
    const f = b.rt.f,
      S = { x: 250, z: 156 };
    // He is committed to S, 6 m ahead of him.
    f.coverX[man.idx] = S.x;
    f.coverZ[man.idx] = S.z;
    f.coverSetAt[man.idx] = b.time;
    const mate = all.find(m => m.side === 0 && m !== man && m.alive),
      foe = all.find(m => m.side === 1 && m.alive);
    const other = setup === 'foe' ? foe : mate;
    other.x = S.x + 0.5;
    other.z = S.z;
    other.moving = false;
    b.rt.f.x[other.idx] = other.x;
    b.rt.f.z[other.idx] = other.z;
    // His own live claim is 5 m on, unless he has none.
    f.coverX[other.idx] = S.x + 5.5;
    f.coverZ[other.idx] = S.z;
    f.coverSetAt[other.idx] = setup === 'noClaim' ? 0 : b.time;
    return b.rt.adapter.spotTaken(man.id, S.x, S.z);
  };
  assert.equal(run({}, 'mate'), false, 'a squadmate stopped on it on his way to his own spot: still his');
  assert.equal(run({ claimPass: false }, 'mate'), true, 'claimPass:false: taken, as before');
  assert.equal(run({}, 'noClaim'), true, 'a squadmate standing on it with no spot of his own: taken');
  assert.equal(run({}, 'foe'), true, 'an enemy standing on it: taken');
});

check("rushRoom: a rush in the open does not end on a comrade's claim; the end moves across the rush", () => {
  const run = (opts, claimAt) => {
    const { b, man, all } = field(opts);
    const sq = b.rt.i.parent[man.idx],
      I = b.rt.i,
      f = b.rt.f;
    // His base of fire is shooting, so he rushes.
    b.rt.children[sq].forEach(j => {
      if (I.team[j] !== I.team[man.idx]) f.lastFiredAt[j] = b.time - 0.2;
    });
    const mate = all.find(
      m => m.side === 0 && m !== man && m.alive && I.parent[m.idx] === sq && I.team[m.idx] === I.team[man.idx]
    );
    f.coverSetAt[man.idx] = 0;
    if (claimAt) {
      f.coverX[mate.idx] = claimAt.x;
      f.coverZ[mate.idx] = claimAt.z;
      f.coverSetAt[mate.idx] = b.time;
    }
    const task = { roleCode: 2, x: 250, z: 400, boundX: 250, boundZ: 300, rush: true, dx: 0, dz: 1 };
    b.rt.actionName[man.idx] = 'bound';
    action('bound').run(ctx(b, man, { contact: true, task }));
    return { x: f.coverX[man.idx], z: f.coverZ[man.idx], kind: I.coverKind[man.idx], move: I.move[man.idx] };
  };
  const free = run({});
  assert.equal(free.kind, 1, 'no cover on the way: a rush end in the open');
  assert.ok(Math.abs(free.z - 162) < 0.5, 'the rush is 12 m');
  const on = run({}, free),
    off = run({ rushRoom: false }, free);
  assert.ok(Math.hypot(on.x - free.x, on.z - free.z) >= 3.8, "not inside the comrade's claim");
  assert.ok(Math.abs(on.z - free.z) < 0.5, 'as far forward: moved across the rush, not short of it');
  assert.equal(on.move, 1, 'he still rushes');
  assert.ok(
    Math.hypot(off.x - free.x, off.z - free.z) < 0.01,
    "rushRoom:false: on the comrade's claim, as before"
  );
});

console.log(failed + ' phase 2 contract failures');
process.exitCode = failed ? 1 : 0;
