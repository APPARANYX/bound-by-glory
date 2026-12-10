#!/usr/bin/env node
'use strict';
/* Spec 004 S2 (T014): an adopted order is a direction, not a leash. In the skills lab a sergeant in
   contact takes cover, then personally adopts a movement order (he is his own sender, so Command
   Reception delivers it). Checked:
   1. the envelope names an area (data.area, from the formation layout) and ?orderDirections=0 drops it;
   2. when able he leaves his cover toward the order's area on his own and gets inside it, with no new
      order; on the S1 baseline (and under ?orderDirections=0) he stays parked in the cover forever;
   3. while he is not able (reloading) he waits, and when he is able again he goes, on the same order;
   4. when his cover is already inside the area he keeps it rather than shuffling to the exact point.
   The controller carries no lab squad, so the order is republished each step under one key, as the
   Squad Leader's persistent order would be. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

const COVER_SETTLE = 30; // lab steps (about 0.15 s each)

function run(query, target, opts) {
  opts = opts || {};
  const w = range('labMode=soldier&labRole=sergeant' + (query || ''));
  const man = w.sim.rosterOf('us')[0];
  w.lab.advance(COVER_SETTLE);
  assert.ok(man.eng.ownCover, 'fixture: he holds his own cover before the order');
  const cover = { x: man.root.position.x, z: man.root.position.z };
  const Q = w.root.BattleSquadStability,
    CR = w.root.BattleCommandReception;
  const track = [];
  for (let i = 0; i < (opts.steps || 120); i++) {
    if (opts.busyUntil && i < opts.busyUntil) man.reloading = true;
    else if (opts.busyUntil && i === opts.busyUntil) man.reloading = false;
    Q.controllerMovement.publish(man.squad, w.sim, man, target, 'order-directions-check');
    w.lab.advance(1);
    track.push({ x: man.root.position.x, z: man.root.position.z, key: man._fireteamPublishKey });
  }
  const rec = CR.adoptedView(man, w.sim, 'movement', 'soldier:' + String(man.id));
  return { man, cover, track, rec, last: track[track.length - 1] };
}
const gap = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

/* The order point lies across the open ground from his cover. */
const FAR = { x: 0, z: 5 };
const on = run('', FAR);
assert.ok(on.rec && on.rec.data && on.rec.data.area > 3 && on.rec.data.area < 5, 'envelope names an area');
const area = on.rec.data.area;
assert.ok(gap(on.cover, FAR) > area * 2, 'fixture: his cover is well outside the area');
assert.ok(
  gap(on.last, FAR) <= area,
  'he leaves his cover toward the area on his own and gets inside it (ended ' +
    gap(on.last, FAR).toFixed(1) +
    ' m from the point, area ' +
    area.toFixed(1) +
    ' m)'
);
assert.ok(
  on.track.every(t => t.key === undefined || t.key === 'controller:order-directions-check'),
  'one order the whole time (adopted from the second step): no new order moved him'
);

const off = run('&orderDirections=0', FAR);
assert.ok(
  off.rec && off.rec.data && !('area' in off.rec.data),
  '?orderDirections=0 publishes the bare point'
);
assert.ok(gap(off.last, off.cover) < 0.5, '?orderDirections=0: he stays in his cover as before');

/* Not able (reloading) for 40 lab steps (about 6 s): he waits; able again: he goes, on the same order. */
const busy = run('', FAR, { busyUntil: 40, steps: 160 });
assert.ok(gap(busy.track[36], busy.cover) < 0.5, 'while reloading he does not start the move');
assert.ok(gap(busy.last, FAR) <= area, 'able again, he goes on the same order without a new one');

/* His cover is already inside the area: no shuffle to the exact point. */
const NEAR = { x: on.cover.x + area * 0.6, z: on.cover.z };
const near = run('', NEAR);
assert.ok(
  near.track.every(t => gap(t, near.cover) < 0.5),
  'inside the area he keeps his cover rather than shuffling to the exact point'
);

/* Same-seed equivalence: under ?orderDirections=0 every man's position, state, life and target, every
   5 lab steps over 230 steps (the order from step 30), hash as on main e792916c, where the flag does
   not exist. Produced from an e792916c worktree; never regenerate it from a newer head. */
function offSnapshot() {
  const w = range('labMode=soldier&labRole=sergeant&orderDirections=0');
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  const man = w.sim.rosterOf('us')[0];
  const frames = [];
  for (let i = 0; i < 230; i++) {
    if (i >= 30) w.root.BattleSquadStability.controllerMovement.publish(man.squad, w.sim, man, FAR, 'eq');
    w.lab.advance(1);
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          m.target ? m.target.id : null
        ])
      );
  }
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
const offHash = offSnapshot();
if (process.env.PRINT_ORDER_DIRECTIONS_SNAPSHOT) console.log('SNAPSHOT ' + offHash);
else
  assert.equal(
    offHash,
    '79876a0303e87ddbb337730967939987e5b2f182728e0e2839c772335dcb8160',
    '?orderDirections=0 diverged from main e792916c'
  );

console.log(
  'order-directions-check: OK (area ' +
    area.toFixed(2) +
    ' m; on ended ' +
    gap(on.last, FAR).toFixed(2) +
    ' m from the point; off stayed in cover; reloading waited; inside area held)'
);
