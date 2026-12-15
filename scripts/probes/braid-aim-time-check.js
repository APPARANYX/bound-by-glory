#!/usr/bin/env node
/* BRAID reaction and aim time (Ivan 2026-12-14): no soldier fires the
 * moment an enemy pops into his sight, and none snaps onto a man off to
 * his side or behind him.
 *
 *   node scripts/probes/braid-aim-time-check.js
 *
 * 1. sightReact: an aimed round goes only to a man the shooter has had in
 *    sight for his recognition time (0.7 s x SIGHT_SCALE 0.25 times his react, 0.55 of it for
 *    a man seen before); none on the tick of a fresh sighting.
 * 2. aimSettle: no AI round within AIM_SETTLE s a radian of a swing of the
 *    body of more than 60 degrees.
 * Each check fails with its own flag off, and holds with the other's off.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const W = require(path.join(root, 'braid/world.js'));

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + ': ' + (e && e.message));
  }
}

const SECONDS = 170,
  DT = 0.1,
  LOST = 1, // s out of sight that makes a sighting fresh (world.js SIGHT_LOST)
  REACT = 0.7 * 0.25 * 0.55, // the shortest recognition (world.js SIGHT_REACT_S x SIGHT_PREWARNED), before his own react multiplier
  SETTLE = 0.35, // s a radian (world.js AIM_SETTLE)
  ON = 0.2; // rad: on his aim
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/* village-7-3v3 to 170 s. Per aimed round: how long the shooter had had
   the target in sight. Per AI round: the swings of his body before it. */
function run(opts) {
  let battle = null;
  const sight = new Map(), // shooter idx -> target idx -> { from, last }
    headings = new Map(), // body idx -> [{ t, h }] over the last 1.5 s
    fresh = [],
    early = [],
    snap = [];
  let aimed = 0,
    rounds = 0;
  battle = W.createBattle(
    Object.assign(
      {
        seed: 7,
        scenario: 'village',
        squads: 3,
        enemySquads: 3,
        duration: SECONDS,
        onShot(b, target) {
          const t = battle.time;
          rounds++;
          if (target && !target.downed) {
            aimed++;
            const r = sight.get(b.idx) && sight.get(b.idx).get(target.idx);
            // Not in his sight on the last tick, or lost for over a second: he sees him fresh now.
            if (!r || r.last < t - DT - LOST - 1e-6) fresh.push(b.id + ' at ' + t.toFixed(1));
            else if (t - r.from < REACT * battle.rt.f.react[b.idx] - 1e-6)
              early.push(b.id + ' at ' + t.toFixed(1) + ' after ' + (t - r.from).toFixed(2) + ' s');
          }
          const hs = headings.get(b.idx) || [];
          for (const k of hs) {
            const th = Math.abs(wrap(k.h - b.heading));
            if (th > Math.PI / 3 && t - k.t < SETTLE * (th - ON) - 1e-6)
              snap.push(
                b.id + ' at ' + t.toFixed(1) + ': ' + th.toFixed(2) + ' rad in ' + (t - k.t).toFixed(1) + ' s'
              );
          }
        }
      },
      opts
    )
  );
  const men = battle.order.map(id => battle.bodies[id]);
  while (!battle.ended && battle.time < SECONDS - 1e-9) {
    battle.step();
    const t = battle.time;
    for (const m of men) {
      if (!m.alive) continue;
      let hs = headings.get(m.idx);
      if (!hs) headings.set(m.idx, (hs = []));
      hs.push({ t, h: m.heading || 0 });
      while (hs.length && hs[0].t < t - 1.5) hs.shift();
      if (!m.visible) continue;
      let s = sight.get(m.idx);
      if (!s) sight.set(m.idx, (s = new Map()));
      for (const v of m.visible) {
        const r = s.get(v);
        if (!r || r.last < t - LOST - 1e-6) s.set(v, { from: t, last: t });
        else r.last = t;
      }
    }
  }
  return { aimed, rounds, fresh, early, snap };
}

const on = run({}),
  noSight = run({ sightReact: false }),
  noSettle = run({ aimSettle: false });

check('sightReact: no aimed round at a man on the tick he comes into sight', () => {
  assert.ok(on.aimed > 100, 'aimed rounds: ' + on.aimed);
  assert.deepEqual(on.fresh, []);
  assert.deepEqual(on.early, []);
  assert.deepEqual(noSettle.fresh.concat(noSettle.early), [], 'holds with aimSettle off');
  assert.ok(noSight.fresh.length > 0, 'sightReact:false fires at once (' + noSight.fresh.length + ')');
});

check('aimSettle: no round within 0.35 s a radian of a swing of over 60 degrees', () => {
  assert.ok(on.rounds > 100, 'rounds: ' + on.rounds);
  assert.deepEqual(on.snap, []);
  assert.deepEqual(noSight.snap, [], 'holds with sightReact off');
  assert.ok(noSettle.snap.length > 0, 'aimSettle:false snaps (' + noSettle.snap.length + ')');
});

console.log(failures + ' aim-time failures');
process.exitCode = failures ? 1 : 0;
