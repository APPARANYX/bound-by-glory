#!/usr/bin/env node
/* downedMedicSight (#1056): a protected medic first seen lying wounded is made out by the same sight rule as a
 * man on his feet, and spared once he is. Before, a man lying down was never in anyone's sight record, so the
 * finish-off scan (FINISH_OFF) shot a medic the shooter had only ever seen on the ground.
 *
 *   node scripts/probes/braid-downed-medic-check.js
 *   BRAID_ROOT=<tree> node scripts/probes/braid-downed-medic-check.js    (8f486c8b-era base: the fixtures fail)
 *
 * Fixtures: the AI rifleman and the downed medic on open ground of the duel map, every other man parked far
 * off; then the Village seed 5 / nudge 13 battle from #1048's gate (one aimed round at 520.4 s before).
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
let failed = 0;
function check(name, fn) {
  try {
    const r = fn();
    console.log('PASS ' + name + (r ? ' (' + r + ')' : ''));
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const men = b => b.order.map(id => b.bodies[id]);
function place(b, m, x, z, heading) {
  const f = b.rt.f;
  m.x = f.x[m.idx] = f.safeX[m.idx] = x;
  m.z = f.z[m.idx] = f.safeZ[m.idx] = z;
  if (heading != null) m.heading = f.heading[m.idx] = m.aimHeading = heading;
  m.vx = m.vz = 0;
  m.previous = null;
}
function openSpot(b) {
  const T = b.terrain;
  for (let r = 0; r < 200; r += 5)
    for (let a = 0; a < 24; a++) {
      const x = 250 + Math.sin((a / 24) * 2 * Math.PI) * r,
        z = 250 + Math.cos((a / 24) * 2 * Math.PI) * r;
      let ok = true;
      for (let dz = -22; dz <= 22 && ok; dz += 2)
        for (let dx = -6; dx <= 6 && ok; dx += 2) if (!T.free(x + dx, z + dz, 1)) ok = false;
      if (ok && b.los(x, z - 16, x, z + 16, 'stand', 'stand')) return { x, z };
    }
  throw new Error('no open ground');
}
function lieDown(b, m) {
  m.downed = true;
  m.downedAt = b.time;
  m.stance = 'prone';
  m.hp = 40;
  m.bleedMinor = m.bleedMajor = 0; // he does not bleed out during the fixture
  m.vx = m.vz = 0;
}
/* A GE rifleman (AI) at (x, z + gap) facing the US medic, who lies at (x, z) wounded; a US rifleman beside the
   medic (lying dead, so his side is near: medicRange keeps him in range). opts.prior: the rifleman saw the
   medic on his feet for 1 s first. opts.forfeit / opts.out: the medic lost protection / is out of range.
   opts.face: the rifleman's heading (default toward him). Returns rounds he fired at the medic over `ticks`. */
function scene(opts) {
  opts = opts || {};
  const shots = [];
  let vic = null;
  const b = W.createBattle(
    Object.assign(
      {
        seed: 7,
        scenario: 'duel',
        squads: 1,
        enemySquads: 1,
        perSquad: 5,
        duration: 600,
        onShot: (sh, t) => t && t === vic && shots.push({ t: b.time, from: sh.id })
      },
      opts.world || {}
    )
  );
  for (let k = 0; k < 3; k++) b.step();
  const all = men(b),
    foe = all.find(m => m.side === 1 && m.role === 0),
    mate = all.find(m => m.side === 0 && m.role === 0),
    // opts.rifleman: another US soldier (not a medic) lies there instead of the medic (same setup, same ticks).
    med = opts.rifleman
      ? all.find(m => m.side === 0 && m.role !== 4 && m !== mate)
      : all.find(m => m.side === 0 && m.role === 4);
  vic = med;
  const s = opts.spot || openSpot(b),
    gap = opts.gap || 10,
    toward = Math.atan2(0, -1);
  all.forEach((m, k) => {
    if (m === med || m === foe || m === mate) return;
    place(b, m, m.side ? 470 - k * 3 : 30 + k * 3, m.side ? 470 : 30);
  });
  place(b, mate, s.x + 2, s.z - 1, 0);
  mate.alive = false;
  mate.hp = 0;
  const face = opts.face != null ? opts.face : toward;
  const hold = () => {
    place(b, foe, s.x, s.z + gap, face);
    b.rt.f.ammo[foe.idx] = Math.max(b.rt.f.ammo[foe.idx], 5);
  };
  place(b, med, s.x, s.z, 0);
  if (opts.prior) {
    for (let k = 0; k < 10; k++) {
      hold();
      place(b, med, s.x, s.z, 0);
      b.step();
    }
  }
  if (opts.forfeit) med.protectedMedic = false;
  lieDown(b, med);
  if (opts.out) {
    // His side far off: past 50 m from anyone of his.
    place(b, mate, s.x + 2, s.z - 90, 0);
  }
  for (let k = 0; k < (opts.ticks || 40); k++) {
    hold();
    place(b, med, s.x, s.z);
    lieDown(b, med);
    b.step();
  }
  const spares = b.rt.adapter.spares ? b.rt.adapter.spares(foe.idx, med.idx) : false;
  return { shots: shots.length, firstAt: shots.length ? +shots[0].t.toFixed(2) : null, spares, b, med, foe };
}

check('fixture: a protected medic first seen lying wounded is made out and spared: no aimed round', () => {
  const r = scene();
  assert.equal(r.shots, 0, 'rounds at him: ' + r.shots);
  assert.equal(r.spares, true, 'spared');
  return 'spared, 0 rounds in 4 s';
});
check('downedMedicSight:false: the finish-off round, as before (the #1056 gap)', () => {
  const r = scene({ world: { downedMedicSight: false } });
  assert.ok(r.shots > 0, 'he fires at him');
  assert.equal(r.spares, false);
  return r.shots + ' rounds';
});
check('recognition takes the normal make-out time: no spare on the first sighting tick', () => {
  const r = scene({ ticks: 1 });
  assert.equal(r.spares, false, 'not yet made out after one tick');
  assert.equal(r.shots, 0, 'and he holds his aimed fire until he has');
});
check('previously recognized on his feet, then down: spared (unchanged)', () => {
  const on = scene({ prior: true }),
    off = scene({ prior: true, world: { downedMedicSight: false } });
  assert.equal(on.shots, 0);
  assert.equal(off.shots, 0, 'flag off too: recognition carried from his feet');
});
check('occlusion: a medic lying behind a wall is not made out (no recognition through it)', () => {
  // Find, on the village map, a downed spot 6-20 m from the rifleman with no line of sight, prone.
  const b0 = W.createBattle({
    seed: 7,
    scenario: 'village',
    squads: 1,
    enemySquads: 1,
    perSquad: 5,
    duration: 60
  });
  let pair = null;
  for (let x = 120; x < 380 && !pair; x += 3)
    for (let z = 120; z < 380 && !pair; z += 3) {
      if (!b0.terrain.free(x, z, 1) || !b0.terrain.free(x, z + 10, 1)) continue;
      if (!b0.los(x, z + 10, x, z, 'stand', 'prone') && b0.los(x + 30, z + 10, x + 30, z, 'stand', 'prone'))
        pair = { x, z };
    }
  assert.ok(pair, 'an occluded pair on the village map');
  const r = scene({ world: { scenario: 'village' }, spot: pair, gap: 10 });
  assert.equal(r.spares, false, 'not made out through the wall');
  const sd = r.b.rt.sight[r.foe.idx];
  assert.ok(!sd || !sd.from.has(r.med.idx), 'no ordinary sighting either');
  assert.equal(r.shots, 0, 'and no finish-off at a man he cannot see');
  return 'at ' + pair.x + ',' + pair.z;
});
check('out of his focus cone beyond 12 m: not made out', () => {
  const r = scene({ gap: 18, face: 0 }); // facing away, 18 m
  assert.equal(r.spares, false);
  assert.equal(r.shots, 0, 'not seen, no finish-off');
});
check('witnessed fire: a medic who forfeited protection is not spared lying down', () => {
  const r = scene({ forfeit: true });
  assert.equal(r.spares, false);
  assert.ok(r.shots > 0, 'finished off as any enemy');
});
check('50 m rule: a medic out of range is not spared lying down', () => {
  const r = scene({ out: true });
  assert.equal(r.med.medicOut, true, 'out of range');
  assert.equal(r.spares, false);
  assert.ok(r.shots > 0);
});
check('first-shot timing does not depend on the role he has not yet made out', () => {
  /* The make-out wait applies to anyone lying down: an out-of-range medic, a forfeited medic and a rifleman
     are first shot on the same tick as each other (with the fix on, and with it off). Only a medic who is
     still protected is then spared. (Kit 7832137782: the wait first branched on protectedMedic.) */
  const first = w => ({
    out: scene({ out: true, world: w }).firstAt,
    forfeit: scene({ forfeit: true, world: w }).firstAt,
    rifleman: scene({ rifleman: true, world: w }).firstAt,
    eligible: scene({ world: w }).firstAt
  });
  const on = first({}),
    off = first({ downedMedicSight: false });
  assert.ok(
    on.out != null && on.forfeit != null && on.rifleman != null,
    'all three are shot: ' + JSON.stringify(on)
  );
  assert.equal(on.out, on.forfeit, 'out-of-range vs forfeited: ' + JSON.stringify(on));
  assert.equal(on.rifleman, on.forfeit, 'rifleman vs forfeited: ' + JSON.stringify(on));
  assert.equal(on.eligible, null, 'the protected medic is spared');
  assert.equal(off.out, off.forfeit, 'flag off: ' + JSON.stringify(off));
  assert.equal(off.rifleman, off.forfeit, 'flag off: ' + JSON.stringify(off));
  return 'on ' + JSON.stringify(on) + ', off ' + JSON.stringify(off);
});
check('Village seed 5, nudge 13 (#1048 gate, 600 s): no aimed round at an in-range protected medic', () => {
  const run = opts => {
    const o = { inRange: 0, inRangeDowned: 0, outOfRange: 0 };
    const b = W.createBattle(
      Object.assign(
        {
          scenario: 'village',
          seed: 5,
          squads: 3,
          enemySquads: 3,
          duration: 600,
          onShot: (sh, t) => {
            if (!t || !t.protectedMedic) return;
            if (t.medicOut) o.outOfRange++;
            else {
              o.inRange++;
              if (t.downed) o.inRangeDowned++;
            }
          }
        },
        opts
      )
    );
    let nudged = false;
    while (!b.ended && b.time < 600) {
      b.step();
      if (!nudged && b.time >= 250) {
        nudged = true;
        const live = [];
        for (let i = 0; i < b.rt.n; i++) if (b.rt.i.kind[i] === 0 && b.rt.i.alive[i]) live.push(i);
        const j = live[13 % live.length];
        b.rt.f.x[j] += 0.001;
        for (const id in b.bodies) if (b.bodies[id].idx === j) b.bodies[id].x = b.rt.f.x[j];
      }
    }
    return o;
  };
  const on = run({}),
    off = run({ downedMedicSight: false });
  assert.equal(off.inRangeDowned, 1, 'flag off reproduces the gate shot (' + JSON.stringify(off) + ')');
  assert.equal(on.inRange, 0, 'in-range rounds with the fix: ' + JSON.stringify(on));
  return 'on ' + JSON.stringify(on) + ', off ' + JSON.stringify(off);
});

console.log(failed ? failed + ' downed-medic failures' : '0 downed-medic failures');
process.exitCode = failed ? 1 : 0;
