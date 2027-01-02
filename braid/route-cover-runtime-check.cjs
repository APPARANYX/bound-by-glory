'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Core = require('./tactics/core/tactics.js');
const Tactics = require('./tactics.js');
const observe = require('./tactics/squad/tactics.js').table.find(a => a.id === 'observe');
const options = {
  scenario: 'meeting',
  seed: 4,
  axisLedger: true,
  pullBackObserve: true,
  defendObserve: true,
  evidenceAge: true,
  ownForceReports: true,
  terrainIntel: true
};

// Stage both teams inside the long trench. Supply candidate spots, but use
// real terrain, task publication and body positions for all proof queries.
function fixture(routeCover = true, useQuery = false) {
  const b = createBattle({ ...options, routeCover });
  const { rt } = b;
  const s = rt.idOf('us-s0');
  const kids = rt.children[s];
  const body = j => b.bodies[rt.ext[j]];
  function place(j, x, z = 215) {
    const m = body(j);
    m.x = rt.f.x[j] = x;
    m.z = rt.f.z[j] = z;
    m.stance = 'crouch';
    m.moving = false;
    rt.i.move[j] = 0;
  }
  kids.forEach((j, i) => place(j, 101 + i * 3));
  rt.f.x[s] = 111;
  rt.f.z[s] = 215;
  rt.t = 10;
  rt.orders[s] = {
    x: 205,
    z: 215,
    r: 10,
    dx: -1,
    dz: 0,
    posture: 'defend',
    observe: 1,
    mission: 'pullBackObserve',
    expiresAt: 100
  };
  const sent = [];
  const send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === s && kind === 'directive') sent.push([to, data.roleCode, data.rallyX, data.rallyZ]);
    return send.apply(this, arguments);
  };
  const spots = [126, 129, 132, 135].map(x => ({ x, z: 215 }));
  if (!useQuery) rt.adapter.cover = () => ({ spots });
  rt.coverState = [];
  function decide(change = {}) {
    sent.length = 0;
    for (const j of kids) {
      rt.coverState[j] = { t: rt.t, sheltered: true, spots: [] };
      if (rt._taskKeys) delete rt._taskKeys[j];
    }
    const c = Core.context(rt, s);
    c.contact = true;
    c.threat = { x: 50, z: 250, seen: rt.t, conf: 1 };
    observe.run(Object.assign(c, change));
    assert.equal(sent.length, kids.filter(j => rt.i.alive[j]).length);
    return sent
      .map(([j, role, x, z]) => {
        if (role === Core.TASK.hold) return '-';
        assert.equal(role, Core.TASK.withdraw);
        assert.deepEqual([x, z], routeCover ? [rt.f.boundX[j], rt.f.boundZ[j]] : [205, 215]);
        return rt.i.team[j];
      })
      .join('');
  }
  function arrive() {
    for (const j of kids) if (rt.i.team[j] === 0) place(j, rt.f.boundX[j], rt.f.boundZ[j]);
    spots.forEach(p => (p.x += 8));
  }
  return { b, rt, s, kids, body, place, spots, decide, arrive };
}
const moving = '0-0-0-0-';
const holding = '--------';
// With one survivor in each element, use the actual query for the proposal
// too. A new threat down the trench takes away the covering man's shelter.
const pair = fixture(true, true);
for (const j of pair.kids.slice(2)) pair.rt.i.alive[j] = 0;
assert.equal(pair.decide(), '0-');
assert.equal(pair.decide({ threat: { x: 98, z: 215, seen: 10 } }), '--');
const live = fixture();
assert.equal(live.decide(), moving);
live.rt.t += 1;
assert.equal(live.decide(), moving);
live.arrive();
live.rt.t += 3;
assert.equal(live.decide(), '-1-1-1-1');
assert.equal(live.decide({ contact: false }), holding);
assert.equal(live.decide(), '-1-1-1-1');
live.rt.reset(4);
assert.equal(live.rt.i.boundTeam[live.s], -1);
for (const j of [live.s, ...live.kids]) {
  assert.equal(live.rt.f.boundStart[j], 0);
  assert.equal(live.rt.f.boundX[j], 0);
  assert.equal(live.rt.f.boundZ[j], 0);
}

const refused = [
  f => (f.body(f.kids[1]).moving = true),
  f => (f.body(f.kids[1]).stance = 'stand'),
  f => (f.body(f.kids[0]).aboard = true),
  f => (f.body(f.kids[1]).x += 1),
  f => (f.spots[1].z = 220),
  f => (f.spots.length = 1),
  f => (f.rt.orders[f.s].expiresAt = f.rt.t),
  f => (f.rt.adapter.boundProof = undefined),
  f => (f.rt.adapter.boundLeg = undefined),
  f => (f.b.terrain.segmentBlocked = () => true),
  f => {
    const check = f.b.terrain.protectedAt;
    f.b.terrain.protectedAt = (x, ...args) => !(x >= 123 && x <= 124) && check(x, ...args);
  }
];
for (const fault of refused) {
  const f = fixture();
  fault(f);
  assert.equal(f.decide(), holding, String(fault));
}
for (const change of [{ threat: null }, { contact: false }, { threat: { x: 50, z: 250, seen: 11 } }]) {
  const f = fixture();
  assert.equal(f.decide(), moving);
  assert.equal(f.decide(change), holding);
}
const late = fixture();
assert.equal(late.decide(), moving);
late.rt.t += 40;
assert.equal(late.decide(), holding);
assert.equal(late.decide({ threat: { x: 50, z: 250, seen: 34 } }), holding);
late.rt.reset(4);
assert.equal(late.rt.i.boundTeam[late.s], -1);
const lost = fixture();
assert.equal(lost.decide(), moving);
for (const j of lost.kids) if (lost.rt.i.team[j]) lost.rt.i.alive[j] = 0;
assert.equal(lost.decide(), '----');
const bare = fixture();
assert.equal(bare.decide(), moving);
bare.arrive();
bare.rt.t += 4;
bare.body(bare.kids[0]).stance = 'stand';
assert.equal(bare.decide(), holding);
for (const key of ['axisLedger', 'pullBackObserve'])
  assert.ok(!createBattle({ ...options, routeCover: true, [key]: false }).rt.flags.routeCover);
const off = fixture(false);
assert.equal(off.rt.adapter.boundProof, undefined);
assert.equal(off.decide({ threat: null }), '01010101');
// A lost-track refusal records the team to retry. Squad post runs in the same think and used to clear it.
for (const [team, marker] of [[0, -5], [1, -6]]) {
  const f = fixture();
  f.rt.i.boundTeam[f.s] = team;
  const c = Core.context(f.rt, f.s);
  c.contact = false;
  c.threat = null;
  observe.run(c);
  assert.equal(f.rt.i.boundTeam[f.s], marker, 'refusal records the retry team');
  Tactics.post(c);
  assert.equal(f.rt.i.boundTeam[f.s], marker, 'post keeps the retry team');
}
console.log('G3b trench start, recheck, exchange, retry, vetoes, reset and legacy control passed');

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
    return JSON.stringify([
      messages.digest('hex'),
      ...keys.map(key => rt[key]),
      battle.bodies,
      battle.summary()
    ]);
  }
  for (const trucks of [0, 2]) {
    for (const respawn of [false, true]) {
      const opts = { ...options, trucks, respawn, squads: 5, enemySquads: 5, dt: 0.1 };
      const expected = run(base.createBattle, opts);
      assert.ok(run(createBattle, opts) === expected, 'absent');
      assert.ok(run(createBattle, { ...opts, routeCover: false }) === expected, 'false');
      console.log('Exact #1198 absent and false', { trucks, respawn });
    }
  }
}
