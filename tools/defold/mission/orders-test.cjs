'use strict';
const assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs');
const exported = require('../export.cjs');
const source = process.argv[2]
  ? fs.readFileSync(process.argv[2], 'utf8')
  : require('../live.cjs').bundle({
      ...exported.labOptions(),
      scenario: 'meeting',
      seed: 7,
      trueFlight: true,
      destruction: true
    });
const factory = require('../road/field/build.cjs')(source);
const make = vm.compileFunction(
  'return ' +
    factory.replace('  return tick;', '  tick.api=globalThis;tick.b=b;tick.opts=options;return tick;')
)();
const demo = require('./crossings.json');
const boot = m => make(JSON.stringify({ mission: JSON.stringify(m), scenario: 'mission' }));
const run = boot(demo),
  b = run.b,
  script = run.opts.missionMap.script;
assert.equal(JSON.parse(run('{"peek":true}')).men.length, 80);
assert.equal(b.armor.tanks.length, 8);
assert(!run.opts.missionMap.campaign && !run.opts.supportPoints && !run.opts.airSupport && !run.opts.respawn);
assert(!b.survivors && !b.landing && !b.engineers);
const gates = [106, 198, 306, 395],
  visits = new Map(),
  crossed = new Set();
const fullBattle = process.env.BRAID_FULL_ORDERS === '1';
// Real World start, then isolate navigation from changing combat outcomes.
// No position, waypoint or event is injected into the vehicle controller.
for (let i = 1; i <= 2410; i++) {
  if (fullBattle || i <= 3) b.step();
  else {
    script.tick(
      i / 10,
      u => b.armor.tanks.find(k => k.scenario.u === u),
      () => null
    );
    b.armor.step(i / 10);
  }
  b.armor.tanks.forEach((k, j) => {
    const s = k.scenario,
      gate = gates[Math.floor(j / 2)];
    if (k.z <= 203 && !crossed.has(j)) {
      assert(Math.abs(k.x - gate) < 10, 'crossed own gate ' + j);
      crossed.add(j);
    }
    if (crossed.has(j)) assert(k.z <= 203, 'no reverse crossing');
    if (i / 10 < s.orders[0].when[0].seconds) assert.equal(k.z, s.u.z);
    if (s.goal) {
      if (!visits.has(j)) visits.set(j, new Set());
      visits.get(j).add(s.goal.id);
    }
  });
}
assert.equal(crossed.size, 8);
b.armor.tanks.forEach((k, j) => {
  const s = k.scenario;
  assert.equal(s.index, 2, k.id);
  assert.equal(visits.get(j).size, 6);
  const end = s.orders[1].points[2];
  assert(k.arrived && !k.way && !k.v && Math.hypot(k.x - end.x, k.z - end.z) < 8, k.id);
  assert(s.bounds.locks.size === 1);
});
console.log(
  'Four gaps, 8 independent starts, 48 stops including 24 patrol stops, 8 inland holds at 241 seconds.'
);
const E = run.api.MissionEngine,
  S = run.api.ScenarioOrders;
function reject(fn, pattern) {
  const raw = structuredClone(demo);
  fn(raw.plan);
  assert.match(E.validate(raw).join(' '), pattern);
}
reject(p => (p.orders[1].when[0].ref = 'missing'), /reference/);
reject(p => (p.orders[0].when = [{ event: 'previous', ref: p.orders[1].id }]), /Circular/);
reject(p => (p.zones[0].mode = 'inside'), /Boundary/);
reject(p => (p.orders[1].points[0].z = 240), /Unreachable/);
reject(p => (p.orders[0].target = 'missing'), /Unknown/);
reject(p => (p.orders[1].points[0].x = 0), /Unreachable/);
const m = E.sanitize({
  format: 'braid-mission',
  version: 2,
  name: 'Signal',
  size: 250,
  seed: 7,
  perSquad: 4,
  objects: [
    { type: 'us', x: 45, z: 35, uid: 'a' },
    { type: 'ge', x: 190, z: 200, uid: 'b' },
    { type: 'objective', x: 110, z: 130, uid: 'flag' }
  ],
  plan: {
    groups: [{ id: 'g', members: ['a'] }],
    zones: [
      {
        id: 'bay',
        mode: 'watch',
        targets: [],
        points: [
          { x: 0, z: 0 },
          { x: 70, z: 0 },
          { x: 70, z: 60 },
          { x: 0, z: 60 }
        ]
      }
    ],
    jobs: [{ id: 'job', name: 'Clear road', x: 125, z: 70 }],
    policy: {
      air: true,
      roster: 'dynamic',
      replacements: true,
      us: { respawn: true, pool: 12, delay: 9 },
      ge: { respawn: false }
    },
    orders: [
      {
        id: 'go',
        target: 'g',
        mode: 'move',
        points: [{ id: 'p', x: 90, z: 90 }],
        when: [{ event: 'start' }, { event: 'enter', unit: 'a', ref: 'bay' }, { event: 'time', seconds: 2 }],
        delay: 1
      },
      {
        id: 'check',
        target: 'g',
        mode: 'wait',
        when: [
          { event: 'leave', unit: 'a', ref: 'bay' },
          { event: 'reach', unit: 'a', ref: 'p' },
          { event: 'capture', ref: 'flag' },
          { event: 'engineer', ref: 'job' },
          { event: 'removed', ref: 'job' }
        ]
      },
      {
        id: 'back',
        target: 'g',
        mode: 'home',
        logic: 'any',
        when: [
          { event: 'loss', ref: 'flag' },
          { event: 'time', seconds: 99 }
        ]
      }
    ]
  }
});
const test = boot(m),
  t = test.opts.missionMap.script,
  s = t.states.get('a');
assert(test.opts.airSupport && test.opts.respawn && test.b.engineers.sites.length === 1);
let at = s.u,
  owner = 'neutral';
const tick = n =>
  t.tick(
    n,
    u => (u.id === 'a' ? at : null),
    () => owner
  );
tick(0);
tick(2);
assert(!s.goal);
tick(3);
assert.equal(s.goal.id, 'p');
at = s.goal;
tick(4);
assert.equal(s.index, 1);
owner = 'us';
tick(5);
assert.equal(s.index, 1);
t.jobs[0].done = true;
tick(6);
assert.equal(s.index, 2);
owner = 'ge';
tick(7);
assert.equal(s.goal.x, 45);
at = s.u;
tick(8);
assert.equal(s.index, 3);
const live = boot(m);
for (let i = 0; i < 40; i++) live.b.step();
assert.equal(live.b.rt.authoredOrders.get(live.b.rt.idOf('us-s0')).x, 90);
m.plan.orders[1].when = [{ event: 'enter', ref: 'bay', unit: 'b' }];
assert.match(E.validate(m).join(' '), /friendly/);
const wall = S.fence([
  {
    id: 'r',
    mode: 'exclude',
    points: [
      { x: 20, z: 10 },
      { x: 21, z: 10 },
      { x: 21, z: 50 },
      { x: 20, z: 50 }
    ]
  }
]);
assert(!wall.allowed(30, 25, 15, 25));
assert(wall.allowed(30, 5, 15, 5));
console.log(
  'Validation, allied-only events, AND/OR, clock, delay, work, objective reports, return, squad directives and policy passed.'
);
// A personal loop supersedes the group default, retains (or restarts)
// the interrupted cursor and cannot satisfy a group finish prematurely.
const loop = E.sanitize(m);
loop.plan.orders = [
  { id: 'default', target: 'g', mode: 'hold' },
  {
    id: 'personal',
    target: 'a',
    mode: 'loop',
    points: [
      { id: 'one', x: 60, z: 40 },
      { id: 'two', x: 70, z: 50 }
    ]
  }
];
const lp = S.build(E.sanitize(loop)),
  a = lp.states.get('a');
assert.equal(a.orders.length, 1);
lp.tick(
  1,
  () => ({ x: 60, z: 40 }),
  () => null
);
assert.equal(a.goal.id, 'two');
lp.interrupt(a);
assert.equal(a.point, 1);
lp.tick(
  2,
  () => ({ x: 70, z: 50 }),
  () => null
);
assert.equal(a.goal.id, 'one');
lp.tick(
  3,
  () => ({ x: 60, z: 40 }),
  () => null
);
a.orders[0].resume = false;
lp.interrupt(a);
assert.equal(a.point, 0);
loop.plan.vehicles = [{ id: 'car', x: 90, z: 50, side: 'us', kind: 'M5A1 Stuart' }];
loop.plan.orders = [
  { id: 'hold', target: 'g', mode: 'hold' },
  { id: 'join', target: 'car', mode: 'wait', when: [{ event: 'group', ref: 'g' }] }
];
const join = S.build(E.sanitize(loop));
for (let n = 0; n < 2; n++)
  join.tick(
    n,
    u => u,
    () => null
  );
assert(join.states.get('car').done.has('join'));
loop.plan.general = ['a'];
assert.equal(S.build(E.sanitize(loop)).states.get('a').orders.length, 0);
console.log('Group finish, overrides, continuous patrol, interruption and general control passed.');

// Vehicle interruptions must pause the scenario cursor too. The adapter
// reports falling/gun-laying interruptions into the same state the tick uses.
const interruptedMission = {
  format: 'braid-mission',
  version: 2,
  name: 'Interrupted vehicle',
  size: 250,
  seed: 7,
  perSquad: 4,
  objects: [
    { type: 'us', x: 20, z: 20, uid: 'us' },
    { type: 'ge', x: 230, z: 230, uid: 'ge' },
    { type: 'objective', x: 125, z: 125, uid: 'flag' }
  ],
  plan: {
    vehicles: [{ id: 'car', name: 'Car', x: 50, z: 50, side: 'us', kind: 'M5A1 Stuart', angle: 0 }],
    orders: [
      {
        id: 'go',
        name: 'Go',
        target: 'car',
        mode: 'move',
        points: [{ id: 'p', x: 100, z: 50, near: 3 }],
        when: [{ event: 'start' }],
        resume: false
      }
    ]
  }
};
const interruptedRun = boot(interruptedMission),
  interruptedTank = interruptedRun.b.armor.tanks[0],
  interruptedState = interruptedTank.scenario,
  interruptedScript = interruptedRun.opts.missionMap.script,
  interruptedPosition = u =>
    u.squad ? null : interruptedRun.b.armor.tanks.find(k => k.scenario.u === u);
interruptedScript.tick(0, interruptedPosition, () => null);
assert.equal(interruptedState.goal.id, 'p');
interruptedTank.falling = { until: 999, run: 0, stuck: 0 };
interruptedRun.b.armor.step(0.1);
assert.equal(interruptedState.interrupted, true);
assert.equal(interruptedState.goal, null);
interruptedScript.tick(0.1, interruptedPosition, () => null);
assert.equal(interruptedState.goal, null);
assert.equal(interruptedState.index, 0);
interruptedTank.falling = null;
interruptedRun.b.armor.step(0.2);
assert.equal(interruptedState.interrupted, false);
interruptedScript.tick(0.2, interruptedPosition, () => null);
assert.equal(interruptedState.goal.id, 'p');
console.log('Vehicle interruption pauses and restarts the scenario cursor.');
