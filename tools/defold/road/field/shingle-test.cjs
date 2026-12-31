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
  const stages = tanks.map(() => []);
  const visits = tanks.map(() => []);
  let reversed = false;
  function checkPatrol(k, i) {
    if (!k.crossed) return;
    assert(k.z <= k.lane.z - 3, k.id + ' returned to the beach');
    if (i === 0 && k.z > k.lane.z - 3.5) reversed = true;
    assert(!k.way?.some(p => p[1] > k.lane.z - 3), k.id + ' routed via beach');
    if (k.arrived && k.goal && visits[i].at(-1) !== k.goal.id) {
      assert(Math.hypot(k.x - k.goal.x, k.z - k.goal.z) <= 8, 'actual patrol stop');
      visits[i].push(k.goal.id);
    }
  }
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
  // The old wire breaks let foot traffic bypass every sealed crossing.
  const inland = b.objectives[2];
  assert(!terrain.path(anchor.x, anchor.z, inland.x, inland.z, b.size * b.size), 'open shingle bypass');
  for (const lane of jobs.slice(2)) {
    assert(terrain.segmentBlocked(lane.x, lane.z + 3, lane.x, lane.z - 3, 0.3));
    for (const sign of [-1, 1]) {
      const x = lane.x + sign * 22;
      assert(terrain.segmentBlocked(lane.x, lane.z + 4, x, lane.z + 4, 0.3), 'missing U side');
      assert(!terrain.segmentBlocked(lane.x, lane.z + 11, x, lane.z + 11, 0.3), 'deep U side');
    }
  }
  // Each wire span should have a mixed second row on its inland side.
  const row = terrain.features.filter(f => f.works === 'stakes' || f.works === 'hedgehog');
  for (const wire of terrain.features.filter(f => f.works === 'wire')) {
    const half = wire.hw * Math.cos(wire.a);
    const behind = row.filter(f => {
      const dx = f.x - wire.x;
      const offset = wire.z + dx * Math.tan(wire.a) - f.z;
      return Math.abs(dx) < half && offset > 2 && offset < 6;
    });
    for (const skin of ['stakes', 'hedgehog']) {
      assert(
        behind.some(f => f.works === skin),
        'missing ' + skin + ' behind wire at ' + wire.x
      );
    }
  }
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
  let moving = false;
  function tick(input = {}) {
    const before = tanks.map(k => [k.x, k.z]);
    const frame = step(input, { sound: { at: b.time, on: true, onHim: true } });
    tanks.forEach((k, i) => {
      const [x, z] = before[i];
      if (k.lane.done && k.released && (k.x !== x || k.z !== z)) moving = true;
      assert(Math.hypot(k.x - x, k.z - z) < 1, 'jump');
      if (stages[i].at(-1) !== k.stage) {
        stages[i].push(k.stage);
        if (k.stage === 4) {
          const exit = k.route[2];
          assert(Math.hypot(k.x - exit.x, k.z - exit.z) < 4.5, 'actual arrival at exit');
          assert.equal(k.goal?.id, 'patrol-' + k.lane.flag + '-1');
          // Exercise the off-path recovery branch without moving the vehicle by hand.
          if (i === 0) k.backUntil = b.time + 6;
        }
      }
      if (!b.landing.open) assert.equal(k.stage, 0);
      if (!k.crossed) assert.equal(k.cannon, 0);
      if (!k.lane.done) assert(k.z > k.lane.z + 20 && !k.released, 'left second stop too soon');
      if (k.stage === 0) assert.deepEqual([k.x, k.z], [x, z], 'moved before landing');
      if (k.crossed) assert(k.lane.done && k.stage === 4 && k.goal?.id !== 'shingle-exit');
      checkPatrol(k, i);
      if (z >= k.lane.z && k.z < k.lane.z) assert(Math.abs(k.x - k.lane.x) < k.lane.length / 2);
    });
    assert.equal(
      frame.road.crossingMusic,
      tanks.every(k => k.crossed) ? 'across' : moving ? 'moving' : undefined
    );
    return frame;
  }
  const first = tick();
  assert(
    tanks.every(k => k.stage === 0),
    'tanks staged at the landing'
  );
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
  assert(
    tanks.every(k => k.stage === 1),
    'both parties landed'
  );
  function approach(s) {
    const z = s.z + (s.skin === 'marker' ? 0.8 : 1.4);
    assert(b.terrain.free(s.x, z, 0.3));
    move(player, s.x, z);
  }
  for (const [i, m] of men.entries()) move(m, tanks[i % 8].x, 299 + Math.floor(i / 8) * 1.3);
  for (let i = 0; i < 95 && tanks.some(k => !k.arrived); i++) tick();
  assert(
    tanks.every(k => k.stage === 1 && k.arrived),
    'hold first stop'
  );
  move(player, 128, 277);
  tick();
  assert(
    tanks.every((k, i) => k.stage === (i < 4 ? 2 : 1)),
    'only the advancing side'
  );
  move(player, 369, 271);
  tick();
  move(player, 128, 299);
  for (let i = 0; i < 750 && tanks.some(k => !k.arrived || k.stage !== 2); i++) tick();
  assert(
    tanks.every(k => k.stage === 2 && k.arrived && Math.abs(k.z - 243) < 5),
    'hold two thirds'
  );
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
    const beats = [];
    let armed = false,
      lit = false;
    for (let i = 0; i < 127; i++) {
      const frame = tick({ engineer: true });
      if (frame.sound?.tick) beats.push(frame.sound.tick[0]);
      const visual = frame.demolition?.find(d => d.x === site.x && d.z === site.z);
      assert.equal(!!visual, site.blastAt != null && b.time - site.blastAt < 2.6);
      if (visual) {
        if (!lit) assert.equal(visual.age, 0);
        assert.equal(visual.lane, Number(site.flag));
        lit = true;
      }
      if (site.armedUntil) {
        assert.equal(site.charge.x, site.x);
        assert.equal(site.charge.z, site.z);
        assert(Math.abs(site.armedUntil - site.charge.at - 10) < 1e-6);
        armed = true;
        assert(tanks.filter(k => k.lane === site).every(k => !k.released));
      }
    }
    const blasts = b.sounds.filter(e => e.demolition && e.x === site.x && e.z === site.z);
    assert.equal(blasts.length, armed ? 1 : 0);
    if (armed) {
      assert.equal(blasts[0].kind, 'explosion');
      assert.equal(blasts[0].t, site.blastAt);
    }
    assert.deepEqual(beats, armed ? [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] : []);
    assert.equal(lit, site.skin === 'teeth');
    assert.equal(armed, site.kind === 'demo');
    assert(site.done && !b.ended);
    for (const lane of jobs.slice(2)) {
      const closed = terrain.segmentBlocked(lane.x, lane.z + 3, lane.x, lane.z - 3, 0.3);
      assert.equal(closed, !lane.done, 'independent exit ' + lane.flag);
    }
    if (j === 0 || j === 1) assert.equal(tick().road.satchels, 2);
    if (j === 0) {
      approach(jobs[4]);
      assert(!b.engineers.status(player).ready);
    }
  }
  assert.equal(tick().road.phase, '0/4 sectors');
  for (let i = 0; i < 950 && tanks.some(k => !k.crossed); i++) tick();
  for (const history of stages) assert.deepEqual(history, [0, 1, 2, 3, 4]);
  assert(
    tanks.every(k => k.crossed),
    'all four pairs should drive through'
  );
  // Bring back a group after arrival. The real controller must now
  // be able to choose and fire its main gun.
  for (const [i, m] of enemy.slice(0, 6).entries()) {
    m.alive = true;
    move(m, 188 + i, 167);
  }
  for (let i = 0; i < 150 && !tanks.some(k => k.cannon); i++) tick();
  assert(
    tanks.some(k => k.cannon),
    'main gun available after clearing begins'
  );
  for (const e of enemy) e.alive = false;
  // Leave the last task open across the old deadline using normal world ticks.
  const hq = b.rt.idOf('us-hq');
  while (b.time < 241 && !b.ended) {
    // A beach order previously won over every sector once the exit was reached.
    b.rt.plans[hq].tanks = b.objectives[0];
    b.step();
    tanks.forEach(checkPatrol);
  }
  tanks.forEach((k, i) => {
    assert.deepEqual(
      visits[i],
      [1, 2, 3].map(n => 'patrol-' + k.lane.flag + '-' + n),
      k.id
    );
    assert(k.arrived && !k.way && !k.v, k.id + ' holding');
    if (i % 2) assert(Math.abs(k.x - tanks[i - 1].x) > 25, 'separate holds in sector ' + k.lane.flag);
  });
  assert(reversed, 'recovery reached the inland boundary');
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
  const rollback = start(false, 1, true, true, false, false);
  const control = rollback.b;
  control.step();
  assert(control.armor.tanks.filter(k => !k.wreck).every(k => k.z === 221 && !k.route));
  // With waypoints disabled, open the exits and let the regular driver
  // finish the crossing. The temporary exit goal must release here too.
  const pairs = control.armor.tanks.filter(k => !k.wreck);
  for (const m of control.bodyList(1)) m.alive = false;
  const actor = rollback.select(0, 0);
  for (const site of control.engineers.sites) {
    const z = site.z + (site.skin === 'marker' ? 0.8 : 1.4);
    Object.assign(actor, { x: site.x, z, heading: Math.PI, aimHeading: Math.PI, vx: 0, vz: 0 });
    control.rt.f.x[actor.idx] = site.x;
    control.rt.f.z[actor.idx] = z;
    for (let i = 0; i < 127 && !site.done; i++) rollback.step({ engineer: true });
    assert(site.done, 'rollback work site ' + site.flag);
  }
  for (let i = 0; i < 450 && pairs.some(k => !k.crossed); i++) control.step();
  assert(
    pairs.every(k => k.crossed),
    'rollback crossings'
  );
  for (let i = 0; i < 90 && pairs.some(k => k.goal?.id === 'shingle-exit'); i++) control.step();
  assert(
    pairs.every(k => k.goal && k.goal.id !== 'shingle-exit'),
    'support orders resume after crossing'
  );
  const fresh = start(false, 1, true, true, false, true, true, { beachPatrol: false }).b;
  assert(fresh.armor.tanks.filter(k => !k.wreck).every(k => k.route && k.clearance && !k.patrol));
  assert(fresh.engineers.sites.every(s => !s.done));
  assert.equal(fresh.survivors().alive, 48);
  for (const m of fresh.bodyList(0).slice(24)) m.alive = false;
  fresh.step();
  assert.equal(fresh.winner, 'ge');
  assert.equal(start(true, 1, true, false).b.duration, 240);
  assert(!start(false, 2, true, true).b.survivors);
  console.log(
    'PASS Shingle M1: 8 routes, 3 wrecks, 4 releases, 24 patrol stops, inland holds, 241 s, 25/24 and rollback'
  );
  checkFlight(start);
};

function checkFlight(start) {
  // Keep the AI, positions, visibility and inventory intact. Compare the
  // simulation paths with what the selected passenger actually receives.
  const { b, step, select } = start(true, 1, true, true, true, true);
  // The shallow layout puts the flight on the right. Use that landing
  // party to exercise both visible and hidden frames under normal fog.
  select(3, 0);
  const defending = b.bodyList(1).filter(m => m.rifleGrenades);
  assert.equal(defending.length, 4);
  let flight = 0,
    visible = 0,
    first = null;
  for (let i = 0; i < 600 && !b.ended; i++) {
    const frame = step({ mz: 1 });
    const p = b.armor.paths.find(p => p.ammo === 'heat');
    if (p) {
      assert(defending.some(m => m.id === p.from));
      first ??= b.time;
      flight++;
    }
    if (frame.armor.s?.some(s => s[7] === 'heat')) visible++;
    for (const k of b.armor.tanks) {
      if (!k.stage) assert.equal(k.mg, 0);
      assert.equal(k.cannon, 0);
    }
  }
  const { fired, hit } = b.armor.stats.rifleGrenades;
  console.log('M1 AI rifle grenades', { first, fired, hit, flight, visible });
  assert(b.armor.tanks.some(k => k.mg > 0));
  assert(fired && visible > 0 && visible < flight);
}
