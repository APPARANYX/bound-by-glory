'use strict';
/* R1 regression: a man with a personal combat-threat target must not be diverted to
   suppression, watch, or march merely because his instantaneous shot is blocked.
   The pure policy choice and the production 13d -> 13k -> Engagement path are both
   exercised. ?contactTargetFire=0 must keep the old choice. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const H = require('./harness');
const { loadModule } = require('./module-loader');
const C = require('../../battle/tactical-capability-contract');
let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('PASS ' + name);
}
function world(extra, seed) {
  H.resetIds();
  const r = H.bootstrap({
    search: '?stressAct=0&commandRelay=0&tacticalController=new' + (extra || ''),
    stats: true
  });
  const systems = {};
  r.BattleModules.registerSystem = (id, s) => (systems[id] = s);
  r.BattleModules.unitsFor = b => b._roster.us.concat(b._roster.ge);
  r.BattleTacticalCapabilityContract = C;
  for (const f of [
    'battle/movement-resolver.js',
    'battle/modules/13a-tactical-controller.js',
    'battle/modules/13b-tactical-owner-adapters.js',
    'battle/modules/13c-tactical-march-provider.js',
    'battle/modules/13d-tactical-contact-skills.js'
  ])
    loadModule(r, f, { location: r.location });
  r.BattleCommanderAI = { policyFor: () => ({ routeArrivalRadius: 8 }) };
  const b = H.makeBattle(r, { seed: seed == null ? 77 : seed });
  b.time = 10;
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 300 },
    facing: 0
  });
  const ge = H.addSquad(r, b, {
    id: 'ge-0',
    faction: 'ge',
    x: 0,
    z: 60,
    objective: { x: 0, z: -300 },
    facing: Math.PI
  });
  q.commandPhase = 'assault';
  q.state = 'advance';
  q._macroMission = { version: 1, owner: 'force-command', intent: 'capture', status: 'executing' };
  q.route = [{ x: 0, z: 300 }];
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  systems['tactical-march-provider'].onBattleStart(b);
  return {
    r,
    b,
    q,
    ge,
    E: r.BattleEngagement,
    TC: r.BattleTacticalController,
    S: r.BattleTacticalContactSkills,
    P: r.BattleTacticalSoldierPolicy
  };
}
function see(w) {
  const target = w.ge.members[2];
  w.q.members.forEach(s => {
    s.target = target;
    s.moving = false;
    s.moveSpeed = 0;
    s.root.rotation.y = 0;
    w.r.SquadAI.rememberSeen(s, target, w.b, true, 'contact-target-fire-fixture');
  });
  w.q.contact = {
    unit: target,
    x: target.root.position.x,
    z: target.root.position.z,
    at: w.b.time,
    firstHandAt: w.b.time,
    seenBy: w.q.members[2].id,
    stance: 'stand'
  };
}
function squad(w) {
  w.TC.dispatch(w.b, w.q, 'executeMission');
  w.r.SquadAI.updateSquad(w.q, w.b);
}
function micro(w) {
  w.q.members.forEach(s => {
    w.E.updateSoldier(s, w.b);
    w.r.BattleMovementResolver.resolve(s, w.b);
  });
}
function blockLine(w) {
  w.b.obstacles = [{ shape: 'obb', x: 0, z: 30, hx: 40, hz: 0.35, y: 0, height: 2.5, type: 'wall' }];
  see(w);
}
function roleOf(w, man) {
  const row = (w.S.summary(w.q).roles || []).find(r => String(r.actorId) === String(man.id));
  return row ? row.drill : null;
}
function snapshot(seed, kind) {
  const w = world('&contactTargetFire=0', seed);
  const target = w.ge.members[2];
  if (kind === 'wall') {
    w.b.obstacles = [{ shape: 'obb', x: 0, z: 30, hx: 40, hz: 0.35, y: 0, height: 2.5, type: 'wall' }];
  } else if (kind === 'far') {
    target.root.position.x = 0;
    target.root.position.z = 600;
  } else {
    w.b.obstacles = [];
  }
  const frames = [];
  for (let i = 0; i < 24; i++) {
    see(w);
    squad(w);
    micro(w);
    frames.push({
      t: w.b.time,
      inContact: !!w.q.inContact,
      men: w.q.members.map(s => ({
        id: s.id,
        x: +s.root.position.x.toFixed(4),
        z: +s.root.position.z.toFixed(4),
        target: s.target ? s.target.id : null,
        role: roleOf(w, s),
        state: w.E.stateOf(s).state,
        prone: !!s.prone,
        crouching: !!(s.crouching || s.tacticalCrouch),
        suppressed: (s.suppressedUntil || 0) > w.b.time,
        dest: s.destination ? [s.destination.x, s.destination.z] : null
      }))
    });
    w.b.time += 0.15;
  }
  return frames;
}

test('pure contact policy lets an eligible personal target outrank suppress/watch/march', () => {
  const w = world();
  const base = {
    blocked: false,
    pinned: false,
    prepare: false,
    grenade: false,
    canFire: false,
    suppress: true,
    underFire: true
  };
  assert.equal(
    w.P.choose('drill.contact', Object.assign({}, base, { personalTarget: true })).value,
    'fire',
    'a blocked personal target must not fall through to suppression or watch'
  );
  assert.equal(
    w.P.choose('drill.contact', Object.assign({}, base, { personalTarget: false })).value,
    'suppress',
    'a man without a personal target keeps the existing suppression choice'
  );
  assert.equal(
    w.P.choose('drill.contact', Object.assign({}, base, { personalTarget: true, pinned: true })).value,
    'pinned',
    'pinning keeps its higher priority'
  );
  assert.equal(
    w.P.choose('drill.contact', Object.assign({}, base, { personalTarget: true, prepare: true })).value,
    'prepare',
    'fire-control preparation keeps its higher priority'
  );
});

test('production contact role chooses fire for a target-holder with a blocked shot', () => {
  const w = world();
  blockLine(w);
  squad(w);
  micro(w);
  const man = w.q.members[0];
  assert.ok(man.target, 'the fixture man keeps his personal target');
  assert.equal(roleOf(w, man), 'fire', 'target-holder was diverted away from the fire drill');
});

test('an out-of-range target still yields to route movement', () => {
  const w = world();
  const target = w.ge.members[2];
  target.root.position.x = 0;
  target.root.position.z = 600;
  see(w);
  squad(w);
  micro(w);
  const role = roleOf(w, w.q.members[0]);
  assert.notEqual(role, 'fire', 'a target beyond engagement range must not stop the march');
  assert.ok(role === 'march' || role === 'watch' || role === 'suppress', 'role=' + role);
});

test('the fire drill reaches orient/engage when the physical line opens', () => {
  const w = world();
  blockLine(w);
  squad(w);
  micro(w);
  w.b.obstacles = [];
  for (let i = 0; i < 12; i++) {
    w.b.time += 0.15;
    micro(w);
  }
  const state = w.E.stateOf(w.q.members[0]).state;
  assert.ok(state === 'orient' || state === 'engage', 'state=' + state);
});

test('?contactTargetFire=0 restores the old blocked-shot role', () => {
  const w = world('&contactTargetFire=0');
  blockLine(w);
  squad(w);
  micro(w);
  const role = roleOf(w, w.q.members[0]);
  assert.notEqual(role, 'fire', 'the rollback flag must not select the new fire role');
  assert.ok(role === 'march' || role === 'watch' || role === 'suppress', 'old role=' + role);
});

test('?contactTargetFire=0 matches pristine main snapshots', () => {
  const expected = {
    wall: 'e8a5a845beb0dfb06a51b2c66f873d49b116e21761faebc1c39d4a904e20dffd',
    open: '1ad964fce4f73b5a10aa5bf3db75b29d63f0c72542d01a4feca4db4bf97b4cd8',
    far: 'de2d9f297e1ff344483defabdbc481c062141e235d9f6bb78ccf91a0bcf08b93'
  };
  for (const seed of [11, 23, 57]) {
    for (const kind of ['wall', 'open', 'far']) {
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify(snapshot(seed, kind), null, 2))
        .digest('hex');
      assert.equal(hash, expected[kind], seed + ' ' + kind + ' diverged from pristine main');
    }
  }
});

console.log('contact-target-fire: ' + count + ' checks passed');
