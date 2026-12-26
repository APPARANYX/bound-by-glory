'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { SRC } = require('./braid.js');
const options = {
  scenario: 'meeting',
  seed: 7,
  axisLedger: true,
  pullBackObserve: true,
  defendObserve: true,
  evidenceAge: true,
  ownForceReports: true,
  terrainIntel: true,
  routeCover: true
};

// Stage the G3a walk. Supply a controlled local track after each think,
// leaving real movement, sampling, message transport and the brief intact.
function walk(mode, footExposure = true) {
  const b = createBattle({ ...options, footExposure });
  const { rt } = b;
  const m = b.bodies['us-s0-m0'];
  const h = rt.idOf('us-hq');
  const enemy = rt.idOf('ge-s0-m0');
  while (b.time < 2.5) b.step();
  for (const [id, x, z] of [
    ['A', 65.6, 35.1],
    ['B', 67.68, 37.54]
  ])
    Object.assign(rt.objectives.get(id), { x, z, r: 0.42 });
  const step = rt.step;
  const best = rt.bestTrack;
  const protectedAt = b.terrain.protectedAt;
  const samples = [];
  rt.step = function (t) {
    rt.bestTrack = best;
    step.call(rt, t);
    rt.bestTrack = function (id) {
      if (id !== m.idx) return best.call(rt, id);
      if (mode === 'missing' && t === 3.3) return null;
      return {
        sub: mode === 'changed' && t === 3.3 ? enemy + 1 : enemy,
        x: mode === 'moved' && t === 3.3 ? 211 : 210,
        z: 178,
        src: mode === 'relay' ? SRC.told : SRC.seen,
        vx: mode === 'moving' ? 1 : 0,
        vz: 0,
        seen: mode === 'future' ? t + 1 : 2
      };
    };
  };
  b.terrain.protectedAt = function (x, z, stance, tx, tz, ...args) {
    if (tx !== 210 || tz !== 178 || x !== m.x || z !== m.z) return protectedAt(x, z, stance, tx, tz, ...args);
    assert.equal(stance, m.stance);
    samples.push(rt.t);
    if (mode === 'real') return protectedAt(x, z, stance, tx, tz, ...args);
    return mode === 'covered' || (mode === 'mixed' && rt.t !== 3.3);
  };
  while (b.time < 3.1) b.step();
  if (mode === 'gap') rt.footFix[m.idx].t -= b.dt;
  while (b.time < 4) b.step();
  assert.equal(rt.reports.ground, undefined);
  rt.bestTrack = best;
  rt.step = step;
  b.terrain.protectedAt = protectedAt;
  while (b.time < 7) b.step();
  assert.equal(rt.reports.ground?.[rt.idOf('ge-hq')], undefined);
  if (mode === 'gap') return assert.equal(rt.reports.ground?.[h]?.length ?? 0, 0);
  const trip = rt.reports.ground[h][0];
  assert.ok(trip.receivedAt > trip.observedAt);
  rt.ledgers[h].last.B = { men: 6 };
  const read = () => b.tactics.brief(rt, h).axes.B.terrain.find(r => r.approach === 'A').assessment;
  const a = read();
  assert.equal(a.access, 'reported-passable');
  rt.f.x[enemy] += 100;
  rt.f.x[m.idx] += 100;
  assert.deepEqual(read(), a);
  if (a.cover) {
    const saved = trip.reference;
    trip.reference = { ...saved, observedAt: trip.observedAt };
    assert.equal(read().cover, null, 'reference cannot start at arrival');
    trip.reference = saved;
    const seconds = trip.exposedSeconds;
    trip.exposedSeconds = a.cover === 'continuous' ? trip.travelSeconds : 0;
    assert.equal(read().exposedSeconds, null, 'contradictory sample summary');
    trip.exposedSeconds = seconds;
  }
  rt.t = 32;
  assert.deepEqual(read(), a);
  rt.t += 0.01;
  assert.equal(read().cover, null);
  assert.equal(read().exposedSeconds, null);
  assert.equal(read().access, 'reported-passable');
  rt.reset(7);
  for (const key of ['footFix', 'pendingGround', 'ledgers']) assert.equal(rt[key], undefined);
  assert.equal(rt.reports.ground, undefined);
  return { a, samples };
}
const full = walk('covered').a;
assert.equal(full.cover, 'continuous');
assert.equal(full.exposedSeconds, 0);
assert.deepEqual(full.reference, { x: 210, z: 178, observedAt: 2 });
const bare = walk('open').a;
assert.equal(bare.cover, 'none');
assert.equal(bare.exposedSeconds, bare.travelSeconds);
const part = walk('mixed').a;
assert.equal(part.cover, 'partial');
assert.ok(Math.abs(part.exposedSeconds - 0.2) < 1e-6);
const real = walk('real');
assert.ok(real.samples.length > 1);
assert.ok(real.a.cover);
for (const mode of ['changed', 'moved', 'missing', 'relay', 'moving', 'future']) {
  const { a } = walk(mode);
  assert.equal(a.cover, null, mode);
  assert.equal(a.exposedSeconds, null);
  assert.equal(a.reference, undefined);
}
walk('gap');
const off = walk('covered', false);
assert.equal(off.a.cover, null);
assert.equal(off.samples.length, 0);
assert.ok(!createBattle({ ...options, terrainIntel: false, footExposure: true }).rt.flags.footExposure);
console.log(
  'G3c controlled cover, exposure, unknowns, expiry, delivery, hidden swaps and reset passed',
  real.a
);
// Optional predecessor checkout. A short, single-seed deterministic regression,
// separate from Kit's full identity, calibration and physical procedure tests.
if (process.argv[2]) {
  const path = require('node:path');
  const base = require(path.resolve(process.argv[2], 'braid/world.js'));
  function run(create, opts) {
    const battle = create(opts);
    const { rt } = battle;
    const messages = require('node:crypto').createHash('sha256');
    const send = rt.send;
    rt.send = function (...args) {
      messages.update(JSON.stringify(args) + '\n');
      return send.apply(this, args);
    };
    while (battle.time < 60 && !battle.ended) battle.step();
    const keys = ['orders', 'tasks', 'plans', 'traces', 'metrics', 'rng', 'ledgers', 'reports', 'i', 'f'];
    const behavior = JSON.stringify([
      rt.orders,
      rt.tasks,
      rt.plans,
      rt.traces,
      rt.metrics,
      rt.rng,
      rt.ledgers,
      rt.i,
      rt.f,
      battle.bodies,
      battle.summary()
    ]);
    return {
      behavior,
      exact: JSON.stringify([
        messages.digest('hex'),
        ...keys.map(key => rt[key]),
        battle.bodies,
        battle.summary()
      ])
    };
  }
  for (const trucks of [0, 2]) {
    for (const respawn of [false, true]) {
      const opts = { ...options, seed: 4, trucks, respawn, squads: 5, enemySquads: 5, dt: 0.1 };
      const expected = run(base.createBattle, opts);
      assert.ok(run(createBattle, opts).exact === expected.exact, 'absent');
      assert.ok(run(createBattle, { ...opts, footExposure: false }).exact === expected.exact, 'false');
      assert.ok(
        run(createBattle, { ...opts, footExposure: true }).behavior === expected.behavior,
        'enabled behavior'
      );
      console.log('Exact #1200 absent and false, enabled behavior unchanged', { trucks, respawn });
    }
  }
}
