'use strict';
// Development fixtures only. No browser and no movement or order override in ordinary play.
const assert = require('node:assert/strict');
const { createBattle } = require('./world');
const flags = {
  scenario: 'meeting',
  seed: 4,
  squads: 2,
  enemySquads: 2,
  perSquad: 4,
  airSupport: true,
  airBombing: true,
  airStrafe: true,
  airDrop: true,
  respawn: true,
  destruction: true,
  supportPoints: true,
  axisLedger: true,
  ownForceReports: true,
  evidenceAge: true,
  aaSites: true,
  aaMemory: true
};
function battle(extra = {}) {
  const w = createBattle({ ...flags, ...extra });
  w.step();
  return w;
}
const read = (w, i = 0) => w.aaReports(i);
const request = (w, id, x = 250, z = 250, kind = 'bomb', side = 'us') =>
  w.rt.adapter.requestAirSupport(w.rt.idOf(side + '-hq'), { x, z, id, kind, epoch: w.rt.epoch });
const w = battle();
assert.deepEqual(read(w), []);
assert.equal(request(w, 'invalid', 250, 250, 'bogus'), null);
assert.deepEqual(read(w), []);
const before = JSON.stringify(w.stats.supportPoints);
assert.equal(request(w, 'first'), null);
const [warning] = read(w);
assert.equal(warning.status, 'suspected');
assert.equal(warning.source, 'command');
assert.equal(warning.owner, undefined);
assert.deepEqual([warning.x, warning.z], [250, 250]);
assert(warning.radius > warning.uncertainty && warning.uncertainty >= 62);
assert.equal(JSON.stringify(w.stats.supportPoints), before);
assert.deepEqual(read(w, 1), []);
assert.equal('row' in warning || 'hp' in warning, false);
warning.x = 0;
assert.equal(read(w)[0].x, 250);
assert.equal(request(w, 'again', 250, 250, 'drop'), null);
assert.equal(read(w).length, 1);
assert(request(w, 'outside', 120, 120));
assert.equal(request(w, 'cooldown', 110, 110), null);
assert.equal(read(w).length, 1);
w.rt.reset(4);
assert.deepEqual(read(w), []);
assert.equal(battle({ aaSites: false }).aaReports, undefined);
const old = battle({ aaMemory: undefined }),
  off = battle({ aaMemory: false });
assert.equal(off.aaReports, undefined);
for (const b of [old, off]) {
  request(b, 'one');
  for (let i = 0; i < 20; i++) b.step();
}
assert.deepEqual(old.summary(), off.summary());
assert.deepEqual(old.aaSites(), off.aaSites());
console.log('Command warning, isolated snapshots, rollback, reset and accounting passed.');

// A real air mission outside the denied area passes both sites during playback.
// Neither the receipt nor sampling the render snapshot can produce a report.
const fly = battle({ armor: 1 });
const pair = fly.aaSites().filter(s => s.side === 1);
assert.equal(request(fly, 'restricted'), null);
const ticket = request(fly, 'flight', pair[0].x - 64, pair[0].z);
assert(ticket);
assert.deepEqual(request(fly, 'flight', pair[0].x - 64, pair[0].z), ticket);
while (fly.time < ticket.launch) fly.step();
assert.deepEqual(
  read(fly).map(r => r.status),
  ['suspected']
);
while (fly.time < ticket.end) fly.step();
assert.deepEqual(
  read(fly).map(r => [r.source, r.status]),
  [
    ['aircraft', 'confirmed'],
    ['aircraft', 'confirmed']
  ]
);
assert(
  read(fly).every(
    r => r.x % 10 === 0 && r.z % 10 === 0 && r.uncertainty < warning.uncertainty && r.radius < warning.radius
  )
);
assert.deepEqual(read(fly, 1), []);
assert(read(fly).every(r => r.side === 'us' && r.owner === 'ge'));
function destroy(s) {
  fly.grenades.push({
    kind: 'satchel',
    x: s.x,
    z: s.z,
    tx: s.x,
    tz: s.z,
    side: 0,
    flightA: 0,
    flight: 0,
    fuse: 0,
    t: 0,
    on: null
  });
  fly.step();
  assert.equal(fly.aaSites().find(t => t.row === s.row).hp, 0);
  assert.equal(read(fly).find(r => r.x === Math.round(s.x / 10) * 10).status, 'confirmed');
  const observer = fly.fightingList(0)[0];
  for (let i = 0; i < 12; i++) {
    observer.x = s.x;
    observer.z = s.z - 3;
    fly.step();
  }
  assert.equal(read(fly).find(r => r.x === Math.round(s.x / 10) * 10).status, 'cleared');
}
destroy(pair[0]);
assert.equal(request(fly, 'still-closed', 250, 250, 'strafe'), null);
assert.equal(read(fly).filter(r => r.status === 'confirmed').length, 1);
destroy(pair[1]);
assert(request(fly, 'open', 250, 250, 'strafe'));
assert(read(fly).every(r => r.status === 'cleared' && r.radius === 0 && r.source === 'ground'));
console.log('In-flight sightings, delayed witness, overlapping restrictions and release passed.');

// A later fresh report through the existing HQ must not spend another request.
function retry(aaMemory) {
  const g = battle({ airGeneral: true, aaMemory, airBearing: true, airBattery: true });
  const { rt } = g,
    h = rt.idOf('us-hq');
  while (g.time < 20) g.step();
  let requests = 0;
  const submit = rt.adapter.requestAirSupport;
  rt.adapter.requestAirSupport = (...args) => {
    requests++;
    return submit(...args);
  };
  for (let i = 0; i < 2; i++) {
    rt.plans[h].focus = 'B';
    (rt.objBelief[h] ??= {}).B = { owner: null, t: rt.t };
    for (const [n, from] of rt.children[h].entries())
      rt.deliver({
        kind: 'sitrep',
        from,
        to: h,
        data: {
          x: 130,
          z: 250,
          size: 4,
          strength: 0.75,
          transit: 0,
          posture: 'assault',
          sentAt: rt.t - 1,
          assignedAt: 1,
          order: 'B',
          contact: { x: 250 + 20 * n, z: 250 + 10 * n, conf: 0.8, observedAt: rt.t - 2 }
        }
      });
    rt.adapter.considerAir(h);
    assert.equal(rt.ledgers[h].air.status, 'rejected');
    if (!i) while (g.time < 23) g.step();
  }
  assert.equal(g.stats.supportPoints[0].points, 80);
  return requests;
}
assert.equal(retry(false), 2);
assert.equal(retry(true), 1);
console.log(
  'Fresh HQ reports in one restricted area caused two requests with memory off and one with it on.'
);

const { bundle } = require('../tools/defold/live.cjs');
// Capture the fixture's world only inside this VM to arrange sightings without a game debug hook.
let world;
const source = bundle({
  ...flags,
  armor: 1,
  airDemo: true,
  supportScene: 'T1',
  airDrop: false,
  airStrafe: false
});
const tick = require('node:vm').runInNewContext(
  source.replace('const b = BraidWorld.createBattle(options);', '$& capture(b);'),
  { capture: b => (world = b) }
)('{}');
const frame = pl => JSON.parse(tick(JSON.stringify({ packet: 2, pl })));
const icons = (f, id) => (f.squads || []).filter(q => q[1] === id);
const map = frame();
assert.equal(read(world)[0].status, 'suspected');
assert.equal(map.aaReports, undefined);
assert.equal(icons(map, 'aa-site').length, 0);
assert.deepEqual(
  icons(map, 'armor')
    .map(q => q[2])
    .sort(),
  [0, 1]
);
const expected = [];
for (const s of world.aaSites()) {
  const witness = world.fightingList(1 - s.side)[s.row % 2];
  witness.x = s.x;
  witness.z = s.z - 3;
  expected.push([s.side, Math.round(s.x / 10) * 10, Math.round(s.z / 10) * 10]);
}
let sighted = frame();
while (world.time < 2 && !icons(sighted, 'aa-site').length) sighted = frame();
assert.equal(sighted.aaReports, undefined);
assert.equal(expected.length, 4);
assert.deepEqual(
  icons(sighted, 'aa-site')
    .map(q => q.slice(2))
    .sort(),
  expected.sort()
);
for (const side of [0, 1]) {
  assert(map.symbols.some(([key, art]) => key === 'armor|' + side && art.length));
  assert(sighted.symbols.some(([key, art]) => key === 'aa-site|' + side && art.length));
}
world.armor.tanks[0].wreck = true;
assert.equal(icons(frame(), 'armor').length, 1);
const soldier = frame({ now: 200, next: true, id: 'us-s0-m1' });
assert(soldier.player > 0);
assert.equal(soldier.aaReports, undefined);
assert.equal(icons(soldier, 'aa-site').length + icons(soldier, 'armor').length, 0);
console.log('Defold confirmed AA ownership, live tank icons and soldier privacy passed.');
