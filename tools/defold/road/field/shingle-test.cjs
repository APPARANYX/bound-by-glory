// Reuse the real exported worker harness. Isolate the mission gates by
// staging actor positions and occupants, never vehicle poses or job states.
'use strict';
const assert = require('node:assert/strict');
module.exports = function checkShingle(start) {
  const { b, select, step, menu } = start(true, 1, true, true);
  const player = select(0, 0),
    men = b.bodyList(0),
    enemy = b.bodyList(1);
  const tanks = b.armor.tanks.filter(k => !k.wreck),
    jobs = b.engineers.sites;
  const initial = menu();
  assert.deepEqual(initial.survivors, { alive: 48, total: 48, minimum: 25 });
  assert.equal(b.duration, Infinity);
  assert.equal(initial.jobs.length, 10);
  assert.equal(b.objectives.length, 3);
  assert.equal(tanks.length, 8);
  assert(tanks.every(k => k.spec.cls === 'light'));
  assert.equal(b.armor.tanks.filter(k => k.wreck && k.loss === 'smolder').length, 3);
  for (const s of jobs.slice(2)) assert.equal(tanks.filter(k => k.lane === s).length, 2);
  const terrain = b.terrain,
    anchor = b.objectives[0];
  for (const job of jobs) {
    const x = job.x,
      z = job.z + (job.skin === 'marker' ? 0.8 : 1.4);
    assert(terrain.free(x, z, 0.65));
    assert(
      !terrain.segmentBlocked(anchor.x, anchor.z, x, z, 0.65) ||
        terrain.path(anchor.x, anchor.z, x, z, b.size * b.size),
      'inaccessible ' + job.flag
    );
  }
  for (const e of enemy) e.alive = false;
  function tick(input = {}) {
    const before = tanks.map(k => [k.x, k.z]);
    const frame = step(input);
    tanks.forEach((k, i) => {
      const [x, z] = before[i];
      assert(Math.hypot(k.x - x, k.z - z) < 1, 'jump');
      if (!k.lane.done) assert.deepEqual([k.x, k.z], [x, z], 'premature departure');
      if (z >= k.lane.z && k.z < k.lane.z) assert(Math.abs(k.x - k.lane.x) < k.lane.length / 2);
    });
    return frame;
  }
  const first = tick();
  assert.equal(first.road.landing, 'riding');
  assert.deepEqual(first.road.survivors, initial.survivors);
  assert.equal(first.armor.t.filter(t => t[11] === 'smolder').length, 3);
  for (let i = 1; i < 214; i++) tick(i >= 148 && i < 200 ? { mz: 1 } : {});
  assert(!b.landing.has(player));
  function move(actor, x, z) {
    Object.assign(actor, { x, z, heading: Math.PI, aimHeading: Math.PI, vx: 0, vz: 0 });
    b.rt.f.x[actor.idx] = x;
    b.rt.f.z[actor.idx] = z;
  }
  function approach(s) {
    const z = s.z + (s.skin === 'marker' ? 0.8 : 1.4);
    assert(b.terrain.free(s.x, z, 0.3));
    move(player, s.x, z);
  }
  for (const o of b.objectives) o.owner = b.rt.objective(o.id).owner = 'us';
  approach(jobs[2]);
  for (let i = 0; i < 23; i++) tick({ engineer: true });
  assert(!b.ended && !jobs[2].progress);
  approach(jobs[0]);
  for (let i = 0; i < 6; i++) tick({ engineer: true });
  assert(jobs[0].progress > 0);
  tick();
  assert.equal(jobs[0].progress, 0);
  for (const j of [0, 3, 2, 1, 5, 4]) {
    const site = jobs[j];
    approach(site);
    let armed = false;
    for (let i = 0; i < 57; i++) {
      tick({ engineer: true });
      if (site.armedUntil) {
        armed = true;
        assert(tanks.filter(k => k.lane === site).every(k => !k.released));
      }
    }
    assert.equal(armed, site.kind === 'demo');
    assert(site.done && !b.ended);
    if (j === 0 || j === 1) assert.equal(tick().road.satchels, 2);
    if (j === 0) {
      approach(jobs[4]);
      assert(!b.engineers.status(player).ready);
    }
  }
  assert.equal(tick().road.phase, '0/4 sectors');
  for (let i = 0; i < 450 && tanks.some(k => !k.crossed); i++) tick();
  assert(
    tanks.every(k => k.crossed),
    'all four pairs should drive through'
  );
  for (let i = 0; i < 90 && tanks.some(k => k.goal?.id === 'shingle-exit'); i++) tick();
  assert(
    tanks.every(k => k.goal && k.goal.id !== 'shingle-exit'),
    'support orders resume after crossing'
  );
  // Leave the last task open across the old deadline using normal world ticks.
  while (b.time < 241 && !b.ended) b.step();
  assert(!b.ended && b.time >= 241);
  for (const o of b.objectives) {
    o.owner = b.rt.objective(o.id).owner = 'ge';
    o.progress.us = 0;
  }
  for (const s of b.sectors) {
    move(player, s.x, s.z);
    b.step();
    assert(s.done && !b.ended);
  }
  const sector = b.sectors[0];
  const guard = enemy[0];
  guard.alive = true;
  for (const o of [sector.works[0], sector.works.find(o => o.type === 'trench')]) {
    move(guard, o.x, o.z);
    b.step();
    assert(!sector.done, 'occupied defenses must block completion');
  }
  guard.alive = false;
  for (const m of men.slice(25)) m.alive = false;
  Object.assign(men[24], { downed: true, downedAt: b.time, bleeding: 0 });
  for (const o of b.objectives) o.owner = b.rt.objective(o.id).owner = 'us';
  b.step();
  assert(men[24].downed && men[24].alive);
  assert.equal(b.survivors().alive, 25);
  assert.equal(b.winner, 'us');
  assert.equal(menu().survivors.alive, 25);
  const fresh = start(false, 1, true, true).b;
  assert(fresh.engineers.sites.every(s => !s.done));
  assert.equal(fresh.survivors().alive, 48);
  for (const m of fresh.bodyList(0).slice(24)) m.alive = false;
  fresh.step();
  assert.equal(fresh.winner, 'ge');
  assert.equal(start(true, 1, true, false).b.duration, 240);
  assert(!start(false, 2, true, true).b.survivors);
  console.log('PASS Shingle M1: 4 pairs, 3 wrecks, supply locks, 4 sectors, 241 s, 25/24 and rollback');
};
