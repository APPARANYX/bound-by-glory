'use strict';
// squadReports (Ivan 2026-12-31, logic review item 8): a squad counts a man lost only once a squadmate knows it.
// An MG 42 puts a US rifleman out 100 m from the rest of his squad, who have their backs to him.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function fall(squadReports, watched) {
  const b = createBattle({
    scenario: 'open-cover',
    seed: 7,
    squads: 2,
    perSquad: 4,
    ...(squadReports == null ? {} : { squadReports })
  });
  const put = (m, x, z, heading) => {
    b.rt.f.x[m.idx] = m.x = x;
    b.rt.f.z[m.idx] = m.z = z;
    if (heading != null) m.heading = heading;
  };
  for (const m of Object.values(b.bodies)) put(m, m.side ? 400 : 30, m.side ? 450 : 30, 0);
  const victim = b.bodies['us-s0-m3'],
    gun = b.bodies['ge-s0-m1'];
  put(victim, 100, 200, Math.PI / 2);
  put(gun, 160, 200, -Math.PI / 2);
  victim.hp = 1;
  const mates = ['us-s0-m0', 'us-s0-m1', 'us-s0-m2'].map(id => b.bodies[id]);
  // Watched: the nearest squadmate 15 m off. Otherwise all 100 m back, backs turned.
  mates.forEach((m, k) => put(m, 100 + k * 3, watched ? 185 - k * 40 : 100, Math.PI));
  b.rt.intent = i =>
    i === gun.idx
      ? { fire: 1, target: victim.id, aim: -Math.PI / 2, stance: 'prone', drag: -1, treat: -1 }
      : { stance: 'stand', drag: -1, treat: -1 };
  for (let t = 0; t < 600 && victim.alive && !victim.downed; t++) b.step();
  assert.ok(!victim.alive || victim.downed, 'the gun put him out');
  const squad = b.rt.i.parent[mates[0].idx];
  b.step();
  b.rt.syncGroup(squad);
  const after = b.rt.f.strength[squad];
  // A squadmate walks up to where he lies.
  put(mates[0], 100, 190, 0);
  b.step();
  b.step();
  b.rt.syncGroup(squad);
  const called = b.sounds.some(
    e => e.kind === 'callout' && e.event === 'foundBody' && e.from === mates[0].idx
  );
  return {
    after,
    found: b.rt.f.strength[squad],
    called,
    flag: !!b.rt.flags.squadReports,
    summary: b.summary()
  };
}

const omitted = fall(undefined, false),
  off = fall(false, false);
assert.deepEqual(off.summary, omitted.summary, 'squadReports false is the battle without it');
assert.equal(off.flag, false);
assert.equal(off.after, 0.75, 'off: the squad knows at once, 100 m off and unseen');

const unseen = fall(true, false),
  seen = fall(true, true);
console.log('on, unseen:', unseen.after, 'then found:', unseen.found, '| on, seen:', seen.after);
assert.equal(unseen.flag, true);
assert.equal(unseen.after, 1, 'on: nobody saw him fall; the squad still counts him');
assert.equal(unseen.found, 0.75, 'on: a squadmate comes upon him; now the squad knows');
assert.ok(unseen.called, 'on: he calls it ("Over here! One of ours is down!")');
assert.ok(!off.called, 'off: no such call');
assert.equal(seen.after, 0.75, 'on: a squadmate 15 m off heard him go down');

// The Lab and the game turn it on; ?squadReports=0 and the token turn it off.
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).squadReports, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?squadReports=0' }).squadReports, false);
assert.equal(
  battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-squad-reports' }).squadReports,
  false
);
console.log('squad-reports-check ok');
