/* Offline contract fixtures for PR #905 at 0731c353.
 * Run: node scripts/probes/braid-foundation-audit.js
 * No browser, CI, benchmark, or production changes.
 * Failures are intended to reproduce the review findings until fixed.
 */
'use strict';
const assert = require('node:assert/strict');
const B = require('../../braid/braid.js');
const T = require('../../braid/tactics.js');
const W = require('../../braid/world.js');
const Terrain = require('../../braid/terrain.js');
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
function runtime() {
  const r = new B.Runtime({ seed: 7 });
  r.tactics = T;
  return r;
}
function duel() {
  const b = W.createBattle({ seed: 7, scenario: 'duel', squads: 1, enemySquads: 1, perSquad: 1 });
  // Freeze cognition to isolate the world executor under explicit inputs.
  b.rt.tactics = null;
  return b;
}
check('heard contacts remain usable', () => {
  const r = runtime(),
    i = r.spawn({ id: 'man', x: 50, z: 50 });
  r.t = 100;
  r.noise(50, 100, 1, 145, true);
  assert.ok(r.bestTrack(i), 'noise stores -2, but bestTrack returns null');
});
check('heard contacts cannot evict seen contacts', () => {
  const r = runtime(),
    i = r.spawn({ id: 'man', x: 50, z: 50 });
  r.t = 100;
  for (let j = 0; j < 8; j++) r.upsertTrack(i, j, 60 + j, 60, 0, 0, 1, B.SRC.seen);
  r.noise(50, 100, 1, 145, true);
  assert.equal([...r.tr.sub.slice(i * 8, i * 8 + 8)].filter(x => x >= 0).length, 8);
});
check('reparent rejects the former commanders delayed directive', () => {
  const r = runtime(),
    old = r.spawn({ id: 'old', kind: B.KIND.SQUAD });
  const next = r.spawn({ id: 'next', kind: B.KIND.SQUAD });
  const i = r.spawn({ id: 'man', parent: 'old' });
  r.t = 100;
  r.reparent(i, next);
  r.deliver({ from: next, to: i, kind: 'directive', data: { issuedAt: 100, x: 100, z: 100 } });
  r.deliver({ from: old, to: i, kind: 'directive', data: { issuedAt: 99, x: 0, z: 0 } });
  assert.equal(r.tasks[i].x, 100);
});
check('explain is read only', () => {
  const r = runtime(),
    i = r.spawn({ id: 'man', x: 50, z: 50 });
  r.t = 110;
  r.upsertTrack(i, 10, 60, 70, 0, 0, 1, B.SRC.seen);
  const before = JSON.stringify({
    contact: r.f.contactAt[i],
    queries: r.stats.coverQueries,
    seek: r.seekCache
  });
  r.explain(i);
  const after = JSON.stringify({
    contact: r.f.contactAt[i],
    queries: r.stats.coverQueries,
    seek: r.seekCache
  });
  assert.equal(after, before);
});
check('cover claim visible within the same tick', () => {
  const b = duel(),
    r = b.rt,
    [a, e] = b.order.map(id => b.bodies[id]);
  b.step();
  assert.equal(r.adapter.spotTaken(e.id, 400, 400), false);
  r.f.coverX[a.idx] = 400;
  r.f.coverZ[a.idx] = 400;
  r.f.coverSetAt[a.idx] = b.time;
  assert.equal(r.adapter.spotTaken(e.id, 400, 400), true);
});
check('aimed fire requires current perception', () => {
  const b = duel(),
    r = b.rt,
    [a, e] = b.order.map(id => b.bodies[id]);
  a.x = 20;
  a.z = 20;
  a.heading = 0;
  a.ammo = 8;
  a.cooldown = 0;
  e.x = 20;
  e.z = 100;
  e.heading = Math.PI;
  e.stance = 'prone';
  r.i.stance[e.idx] = 2;
  r.i.fire[a.idx] = 1;
  r.i.target[a.idx] = e.idx;
  r.i.hasAim[a.idx] = 1;
  r.f.aimHeading[a.idx] = 0;
  r.i.move[a.idx] = r.i.move[e.idx] = 0;
  b.step();
  assert.equal(a.visible.has(e.idx), false);
  assert.equal(b.stats.shots, 0, 'unseen prone target at 80m receives an aimed shot at its live position');
});
check('separation preserves clearance and tick displacement', () => {
  const b = duel(),
    r = b.rt;
  b.terrain.features.splice(
    0,
    b.terrain.features.length,
    { type: 'cwall', x: 10, z: 20, hw: 0.1, hd: 5, a: 0, h: 2 },
    { type: 'cwall', x: 12.4, z: 20, hw: 0.1, hd: 5, a: 0, h: 2 }
  );
  const [a, c] = b.order.map(id => b.bodies[id]);
  for (const [m, x] of [
    [a, 11.1],
    [c, 11.6]
  ]) {
    m.x = x;
    m.z = 20;
    r.i.move[m.idx] = r.i.fire[m.idx] = r.i.stance[m.idx] = 0;
    assert.ok(b.terrain.free(x, 20, 0.65));
  }
  b.step();
  assert.ok(
    b.terrain.free(a.x, a.z, 0.65) && Math.abs(a.x - 11.1) <= 0.47 * Math.max(1, a.dashMul || 1) + 1e-9,
    'x=' + a.x + ', displacement=' + Math.abs(a.x - 11.1)
  );
});
check('smoke requests require command delivery', () => {
  const r = runtime(),
    p = r.spawn({ id: 'sq', kind: B.KIND.SQUAD, x: 400, z: 0 });
  const i = r.spawn({ id: 'man', parent: 'sq', x: 10, z: 10, smokes: 1 });
  r.t = 101;
  r.f.smokeWant[p] = 100;
  r.f.smokeX[p] = 30;
  r.f.smokeZ[p] = 10;
  T.post(T.context(r, i));
  assert.equal(r.stats.messages, 0);
  assert.equal(r.intent(i).smoke, 0, '390m from commander, no task delivered, smoke=1');
});
check('zero-margin solid containment', () => {
  const t = Terrain.create({ features: [{ type: 'cwall', x: 20, z: 20, hw: 2, hd: 2, a: 0, h: 2 }] });
  assert.equal(t.free(20, 20, 0), false);
});
console.log(failed + ' contract failures');
process.exitCode = failed ? 1 : 0;
