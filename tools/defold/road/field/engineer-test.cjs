// Exercise the shared campaign rules with the actual mission definitions,
// terrain, soldier controller and normal 100 ms world ticks. The fixtures
// move the controlled soldier to each approach after checking A* access.
// Controlled end-state cases have defenders removed to isolate the gate.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm'),
  fs = require('node:fs');
const globals = {};
const code = require('./shared.cjs')().concat(fs.readFileSync(require.resolve('./studio/engine.js'), 'utf8'));
vm.compileFunction(code.join('\n;\n'), ['module', 'globalThis', 'window'])(undefined, globals, globals);
const E = globals.MissionEngine;
const raw = i => require('./examples/m0' + i + '.braid.json');
const start = i => E.start({ ...raw(i), campaign: true });
const point = (site, sign, margin = 0.75) => {
  const r = (site.skin === 'marker' ? 0 : site.w / 2) + margin;
  return { x: site.x - sign * r * Math.sin(site.a), z: site.z + sign * r * Math.cos(site.a) };
};
function locate(b, p, q, heading = 0) {
  Object.assign(p, q, { heading, aimHeading: heading, vx: 0, vz: 0 });
  b.rt.f.x[p.idx] = q.x;
  b.rt.f.z[p.idx] = q.z;
}
function step(b, p, held, extra = {}) {
  b.engineers.input(p, held);
  b.rt.playerInput({ move: null, stance: 0, fire: 0, aim: 0, ...extra });
  b.step();
}
const statuses = [];
let sites = 0,
  approaches = 0,
  deployments = 0,
  targets = 0;
function clearTerrain(t, s) {
  const p = point(s, 1, 1.1),
    q = point(s, -1, 1.1);
  return t.free(s.x, s.z, 0.65) && !t.segmentBlocked(p.x, p.z, q.x, q.z, 0.25);
}
for (let i = 1; i <= 6; i++) {
  const before = JSON.stringify(raw(i));
  const b = start(i),
    t = b.terrain,
    F = b.engineers;
  const base = E.start(raw(i));
  assert.equal(base.engineers, null);
  assert.equal(base.terrain.solids.length, 0);
  assert.equal(base.duration, b.duration);
  assert.deepEqual(
    base.bodyList().map(p => [p.id, p.side, p.role, p.x, p.z]),
    b.bodyList().map(p => [p.id, p.side, p.role, p.x, p.z])
  );
  assert.deepEqual(
    base.objectives.map(o => [o.id, o.x, o.z, o.r, o.owner]),
    b.objectives.map(o => [o.id, o.x, o.z, o.r, o.owner])
  );
  const p = b.fightingList(0)[0];
  assert(b.rt.possess(p.idx));
  const anchor = b.objectives[0];
  function route(q) {
    assert(t.free(q.x, q.z, 0.65));
    assert(
      !t.segmentBlocked(anchor.x, anchor.z, q.x, q.z, 0.65) ||
        t.path(anchor.x, anchor.z, q.x, q.z, b.size * b.size),
      'No route ' + i + ' ' + q.x + ' ' + q.z
    );
  }
  for (const man of b.fightingList(0)) {
    route(man);
    deployments++;
  }
  for (const o of b.objectives) {
    route(o);
    targets++;
  }
  for (const s of F.sites) {
    assert.equal(clearTerrain(t, s), s.skin === 'marker', s.id + ' blocked before work');
    for (const sign of [1, -1]) {
      const at = point(s, sign);
      route(at);
      approaches++;
      const state = F.status({ ...p, ...at });
      assert.equal(state.site, s);
      assert(state.ready);
      assert(Math.abs(state.distance - s.w / 2) < 1.1);
      assert(!F.status({ ...p, ...point(s, sign, 1.15) }).ready, 'working at a distance');
      assert(!F.status({ ...p, ...at, role: 4 }).ready, 'medic role');
      assert(!F.status({ ...p, ...at, side: 1 }).ready, 'opposition');
      assert(!F.status({ ...p, ...at, gun: {} }).ready, 'mounted');
    }
  }
  if (i === 3) {
    assert.equal(F.sites.length, 0);
    for (const o of b.objectives) o.owner = 'ge';
    b.step();
    assert.equal(b.winner, 'ge');
    console.log('PASS M03 unchanged rear guard rule');
    continue;
  }
  // Remove the defenders from this test copy only. Holding all flags after
  // elimination still cannot bypass a cut, repair or armed charge.
  for (const enemy of b.fightingList(1)) enemy.alive = false;
  for (const o of b.objectives) o.owner = 'us';
  b.step();
  assert(!b.ended, 'bypassed work');
  for (const [n, s] of F.sites.entries()) {
    sites++;
    const sign = n % 2 ? -1 : 1;
    const at = point(s, sign),
      required = Math.atan2(s.x - at.x, s.z - at.z);
    locate(b, p, at, required + Math.PI);
    step(b, p, true);
    assert(!p.engineering && !s.progress, 'working while turned away');
    let samples = 0;
    for (let tick = 0; tick < 135 && !s.done; tick++) {
      if (s.armedUntil !== null) assert(!F.status(p).ready && !p.engineering && !clearTerrain(t, s));
      step(b, p, s.armedUntil === null);
      if (p.engineering) {
        const aim = Math.atan2(s.x - p.x, s.z - p.z);
        assert(Math.cos(aim - p.heading) > 0.99999);
        assert.equal(p.engineering.kind, s.kind);
        assert.equal(p.stance, 'crouch');
        assert.equal(F.status(p).working, true);
        assert.equal(p.engineering.progress, s.progress);
        assert.equal(p.x, at.x);
        assert.equal(p.z, at.z);
        samples++;
      }
      assert.equal(b.ended, s.done && n === F.sites.length - 1, 'wrong end tick');
    }
    assert.equal(samples, Math.round(s.seconds / b.dt), 'animation duration ' + s.id);
    assert(s.done && s.progress === 1 && s.completedAt === b.time);
    assert(!p.engineering);
    assert(clearTerrain(t, s), 'route still blocked ' + s.id);
    assert.equal(s.blastAt !== null, s.kind === 'demo');
    if (s.kind === 'demo') {
      assert(b.effects.some(e => e.kind === 'explosion' && e.x === s.x && e.z === s.z));
      assert(Math.abs(Math.hypot(s.charge.x - at.x, s.charge.z - at.z) - 62 / 80) < 1e-6);
      assert(Math.abs(s.completedAt - s.charge.at - 10) < 1e-6);
      assert(Math.cos(s.charge.heading - required) > 0.99999);
    } else assert.equal(s.charge, null);
    statuses.push(s.id + ' ' + s.label + ' ' + samples + ' ticks');
  }
  assert(F.complete && b.ended && b.winner === 'us');
  assert.equal(JSON.stringify(raw(i)), before);
  assert.equal(start(i).engineers.status(null).done, 0, 'shared mutable site state');
}
console.log(
  'PASS',
  deployments,
  'US positions,',
  targets,
  'objectives and',
  approaches,
  'worksite approaches connected to flag A'
);
console.log('PASS', sites, 'sites face targets throughout the action. Each crossing is passable after work.');
console.log(statuses.join('\n'));
{
  // Use a live M01 deployment, then stand near the wire. A hold can be
  // canceled without consuming or permanently damaging the site.
  const b = start(1),
    p = b.fightingList(0)[0],
    F = b.engineers,
    s = F.sites[0];
  assert(b.rt.possess(p.idx));
  const at = point(s, 1),
    heading = Math.atan2(s.x - at.x, s.z - at.z);
  locate(b, p, at, heading);
  for (let i = 0; i < 5; i++) step(b, p, true);
  assert(s.progress > 0);
  step(b, p, false);
  assert(!s.progress && !p.engineering && !s.done);
  locate(b, p, at, heading);
  step(b, p, true);
  step(b, p, true);
  assert(s.progress > 0);
  step(b, p, true, { move: { x: p.x, z: p.z + 9, mode: 'walk' } });
  assert(!p.engineering && !s.progress);
  locate(b, p, at, heading);
  step(b, p, true);
  assert(p.engineering);
  p.hitFlash = 0.2;
  step(b, p, true);
  assert(!p.engineering && !s.progress);
  p.hitFlash = 0;
  locate(b, p, at, heading);
  step(b, p, true);
  const other = b.fightingList(0)[1];
  assert(b.rt.possess(other.idx));
  step(b, other, true);
  assert(!p.engineering && !s.progress);
  assert(b.rt.possess(p.idx));
  locate(b, p, at, heading);
  const cover = {
    type: 'cwall',
    x: (p.x + s.x) / 2,
    z: (p.z + s.z) / 2,
    hw: 0.1,
    hd: 0.04,
    h: 2,
    a: s.a,
    reach: 0.3
  };
  b.terrain.solids.push(cover);
  assert(!F.status(p).ready, 'through solid cover');
  b.terrain.solids.pop();
  p.bleedMinor = 0.06;
  for (let j = 0; j < 30 && !s.done; j++) step(b, p, true);
  assert(s.done && F.complete && !b.ended, 'flag control still required');
  console.log('PASS M01 live release, movement, hit, switch, cover, passive wound retry and flag gate');
}
{
  const b = E.start({ ...raw(1), campaign: true, duration: 60 });
  for (const e of b.fightingList(1)) e.alive = false;
  for (const o of b.objectives) o.owner = 'us';
  while (!b.ended) b.step();
  assert.equal(b.time, 60);
  assert.equal(b.winner, 'ge');
  assert(!b.engineers.complete);
  console.log('PASS uncompleted order on timeout cannot record a campaign win');
}
