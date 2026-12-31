'use strict';
/* g5Estimates (specs/021-g5-estimated-review): each opportunity review asked a second time on marches estimated from the map, for
 * the same squads either way, in contact or not. What the enemy has there still has to be seen. It is a record: the battle stays
 * the same. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { options } = require('./opportunity-census.cjs');

const context = { BraidTacticsCore: require('./tactics/core/tactics.js') };
const source = fs.readFileSync(require.resolve('./tactics/force/tactics.js'), 'utf8');
vm.runInNewContext(source.replace('table: force,', 'estimatedReview, table: force,'), context);
const F = context.BraidTacticsForce;

/* He holds C, where two squads stand. The main objective is B, 400 m of open field away, A 100 m, and 300 m from A to B. Two more
 * squads see one enemy group at A and two at B. */
function review(change = () => {}) {
  const seen = (x, z) => ({ x, z, conf: 0.8, observedAt: 38 });
  const squad = (x, z, contact = null) => ({
    t: 39,
    src: 38,
    transit: 0,
    size: 8,
    strength: 1,
    x,
    z,
    contact
  });
  const inbox = {
    'us-s0': squad(3, 3),
    'us-s1': squad(3, 3),
    'us-s3': squad(200, 3, seen(200, 3)),
    'us-s4': squad(150, 240, seen(150, 240)),
    'us-s5': squad(150, 240, seen(150, 200))
  };
  const places = [
    { id: 'A', x: 200, z: 3, r: 10, priority: 1 },
    { id: 'B', x: 150, z: 240, r: 10, priority: 2 },
    { id: 'C', x: 3, z: 3, r: 4, priority: 1 }
  ];
  const account = {
    side: 'us',
    at: 40,
    next: 60,
    period: 20,
    perObjective: 2,
    points: 22,
    cap: 100,
    remaining: 600,
    prices: [{ price: 30, ready: 0 }]
  };
  const ext = ['us-hq', 'us-s0', 'us-s1', 'us-s2', 'us-s3', 'us-s4', 'us-s5'];
  const ways = { 'C>A': 100, 'C>B': 400, 'A>B': 300 };
  const at = (x, z) => places.find(o => o.x === x && o.z === z).id;
  const rt = {
    t: 40,
    epoch: 1,
    flags: { ...options('twin-valleys', 4), evidenceAge: true },
    ext,
    i: { side: ext.map(() => 0), alive: ext.map(() => 1), parent: [-1, 0, 0, 0, 0, 0, 0] },
    f: { x: [], z: [], safeX: [0], safeZ: [0] },
    children: [[1, 2, 3, 4, 5, 6]],
    objectives: new Map(places.map(o => [o.id, o])),
    objBelief: [{ C: { owner: 'us' } }],
    reports: {
      0: inbox,
      account: () => structuredClone(account),
      trip: (ax, az, bx, bz) => {
        const walk = ways[at(ax, az) + '>' + at(bx, bz)];
        return walk ? { walk, drive: walk / 7 } : null;
      }
    }
  };
  const members = ['us-s0', 'us-s1'];
  const course = {
    candidates: [
      // The general's own rules have forbidden both. That is no answer to the question.
      { plan: 'A-first', axis: 'A', legal: false, veto: 'mover in contact', members },
      { plan: 'direct', axis: 'B', legal: false, veto: 'mover in contact', members }
    ]
  };
  const old = { reserve: 3, effort: [1, 2], focus: 'C' };
  const parts = { rt, inbox, account, course, old, ways, places };
  change(parts);
  const before = JSON.stringify([inbox, course, old]);
  const out = structuredClone(F.estimatedReview(rt, 0, parts.old, course));
  assert.equal(JSON.stringify([inbox, course, old]), before, 'it writes nothing');
  return out;
}
const only = out => {
  assert.equal(out.reason, null);
  assert.equal(out.rows.length, 1);
  return out.rows[0];
};

// 2 m/s to the edge of each: A in 45 s and on in 145, B in 195. By way of A the third payment, 60 s from now, is enough for a price of 30.
{
  const out = review(),
    row = only(out);
  assert.deepEqual([out.main, out.straight, out.engaged, out.power], ['B', 195, 0, 16]);
  assert.deepEqual([row.axis, row.reason, row.sightAge], ['A', null, 2]);
  assert.deepEqual(row.seconds, { first: 45, onward: 145 });
  assert.equal(row.extraTravel, -5);
  assert.equal(row.exposure, null, 'nobody has walked it');
  assert.deepEqual(row.sooner, [{ price: 30, via: 60, direct: 80, hold: 80 }]);
}
// In a fight they have to leave it first, for either. But not for the place where they are fighting.
{
  const fight = ({ inbox }) => (inbox['us-s0'].contact = { x: 9, z: 9, conf: 1, observedAt: 38 });
  const both = review(fight);
  assert.deepEqual([both.engaged, both.straight, only(both).seconds.first], [1, 255, 105]);
  const there = review(p => (fight(p), (p.old.focus = 'B')));
  assert.deepEqual([there.straight, only(there).seconds.first], [195, 105]);
}
// Without a straight way of his own the squads of the attack under way are asked.
assert.deepEqual(review(({ course }) => course.candidates.pop()).movers, ['us-s0', 'us-s1']);

// What is not known stays unknown, and each review and each place says why there is nothing to compare.
for (const [reason, change] of [
  ['account missing', ({ rt }) => (rt.reports.account = () => null)],
  ['opening plan', p => (p.old = null)],
  ['main objective held', ({ rt }) => (rt.objBelief[0].B = { owner: 'us' })],
  ['main objective not in sight', ({ inbox }) => (delete inbox['us-s4'], delete inbox['us-s5'])],
  ['main reported empty', ({ inbox }) => (inbox['us-s4'].contact = inbox['us-s5'].contact = null)],
  ['no squads to go', ({ course, old }) => ((course.candidates = []), (old.effort = []))],
  ['squad report stale', ({ inbox }) => (inbox['us-s1'].src = 5)],
  ['strength unknown', ({ inbox }) => delete inbox['us-s1'].strength],
  ['no way by the map', ({ ways }) => delete ways['C>B']],
  ['nothing else to take', ({ rt }) => (rt.objBelief[0].A = { owner: 'us' })]
]) {
  const out = review(change);
  assert.equal(out.reason, reason);
  assert.ok(!out.rows.some(r => !r.reason), reason);
}
for (const [reason, change] of [
  ['no current sighting', ({ inbox }) => delete inbox['us-s3']],
  ['not weaker than the main objective', ({ inbox }) => delete inbox['us-s5']],
  // As strong as the main objective is not weaker, whatever the rounding of the record makes of it.
  [
    'not weaker than the main objective',
    ({ inbox }) => {
      delete inbox['us-s5'];
      for (const s of ['us-s3', 'us-s4']) inbox[s].contact.conf = 0.8004;
    }
  ],
  ['no way by the map', ({ ways }) => delete ways['A>B']],
  ['too little time left', ({ account }) => (account.remaining = 190)]
])
  assert.equal(only(review(change)).reason, reason);

// Off unless it is asked for, on top of the G5h record. With it on, off or omitted the battle is the same.
const game = search => battleOptions({ scenario: 'twin-valleys', seed: 4, search }).g5Estimates;
assert.equal(game('?g5Opportunity=1&g5Diagnostics=1&g5Estimates=1'), true);
assert.equal(game('?g5Opportunity=1&g5Diagnostics=1'), undefined);
assert.equal(game('?g5Opportunity=1&g5Estimates=1'), undefined);
const small = { squads: 3, enemySquads: 3 };
function battle(estimates, seconds) {
  const b = createBattle({ ...options('meeting', 132), ...small, g5Estimates: estimates }),
    hash = crypto.createHash('sha256');
  assert.equal(b.rt.flags.g5Estimates, estimates === true ? true : undefined);
  while (b.time < seconds) {
    b.step();
    hash.update(
      Buffer.from(Float64Array.from(b.bodyList().flatMap(m => [m.x, m.z, m.hp ?? 0, +m.alive])).buffer)
    );
  }
  return { digest: hash.digest('hex'), logs: b.rt.opportunityLogs };
}
const on = battle(true, 90);
assert.ok(on.logs.some(l => l?.estimates.reviews > 0 && l.estimates.reviews === l.attempts));
const off = battle(false, 90);
assert.ok(off.logs.every(l => !l || !l.estimates));
assert.equal(off.digest, on.digest);
assert.equal(battle(undefined, 90).digest, on.digest);
console.log('Opportunity reviews on estimated marches: passed.');
