'use strict';
/* G5i (specs/022-g5-outcome-validation): the same battle fought both ways. The tool may not change what it measures: up to the
 * moment of the review each battle is the original, and from there the general gives the orders for the way that is tried. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const T = require('./opportunity-trials.cjs');
const { createBattle } = require('./world.js');
const { options } = require('./opportunity-census.cjs');

// Which reviews are fought out: the first with a comparison, the next one 240 s later, two at most, none too late to follow.
{
  const review = (at, ...rows) => ({
    at,
    main: 'B',
    movers: ['us-s0'],
    straight: 40,
    rows: rows.map(([axis, extraTravel, reason = null]) => ({ axis, extraTravel, reason }))
  });
  const traces = [
    review(50, ['A', 10, 'no current sighting']),
    review(100, ['A', 90], ['C', 30], ['D', 5, 'too little time left']),
    review(300, ['A', 90]),
    review(340, ['A', 90]),
    review(700, ['A', 90])
  ];
  const got = T.pick(traces, 1200);
  assert.deepEqual(
    got.map(r => [r.at, r.first, r.row.extraTravel]),
    [
      [100, 'C', 30],
      [340, 'A', 90]
    ]
  );
  assert.deepEqual(
    T.pick(traces, 699).map(r => r.at),
    [100]
  );
}

// Worth: seconds an objective is his less those it is the enemy's, and the men. The last state stands when a battle ends.
{
  const note = (t, us, ge, A, B) => ({ t, men: [us, ge], owner: { A, B } });
  const run = {
    notes: [note(0, 50, 50, 'ge', 'neutral'), note(5, 48, 50, 'ge', 'us'), note(10, 47, 41, 'us', 'us')]
  };
  assert.deepEqual(T.worth(run, 'us', 0, 10), {
    lead: 10,
    lost: 3,
    killed: 9,
    reserve: 0,
    owner: { A: 'us', B: 'us' }
  });
  assert.deepEqual(T.worth(run, 'ge', 0, 10), {
    lead: -10,
    lost: 9,
    killed: 3,
    reserve: 0,
    owner: { A: 'us', B: 'us' }
  });
  assert.equal(T.worth(run, 'us', 0, 20).lead, 30, 'the end of the battle goes on');
  assert.equal(T.worth(run, 'us', 10, 10), null, 'nothing to go by');
}

// What the review promises: A from 60 s and B from 160 s, against B from 100 s.
const review = (first, onward, straight) => ({ straight, row: { seconds: { first, onward } } });
assert.equal(T.promise(review(60, 100, 100)), 300 + 200 - 260);
assert.equal(T.promise(review(300, 200, 100)), 60 - 260, 'too late to count');

// Up together, down together, and ties.
assert.equal(
  T.together([
    [1, 10],
    [2, 20],
    [3, 99]
  ]),
  1
);
assert.equal(
  T.together([
    [1, 9],
    [2, 5],
    [3, 1]
  ]),
  -1
);
assert.equal(
  T.together([
    [1, 5],
    [2, 5],
    [3, 5]
  ]),
  0
);

// Battles are drawn again, not moments: ten moments of one battle are one.
{
  const rows = Array.from({ length: 10 }, (_, i) => ({ scenario: 'meeting', seed: 1, v: i }));
  const mean = q => q.reduce((s, r) => s + r.v, 0) / q.length;
  assert.deepEqual(T.range(rows, mean, 50), [4.5, 4.5]);
  const [low, high] = T.range([...rows, { scenario: 'meeting', seed: 2, v: 100 }], mean, 200);
  assert.ok(low <= 4.5 && high === 100);
}

// All together, on two moments made up for it.
{
  const way = (lead, killed, taken, squads) => ({
    lead,
    lost: 5,
    killed,
    taken,
    arrived: { A: { squads }, B: { squads } }
  });
  const row = (seed, via, straight, there) => ({
    scenario: 'meeting',
    seed,
    main: 'B',
    first: 'A',
    straight: 100,
    row: { seconds: { first: 60, onward: 100 } },
    there,
    ways: {
      asWas: { ...way(0, 5, { A: null, B: null }), arrived: undefined },
      via,
      straight,
      committed: via,
      drop: { ...via, jump: { landed: 39 } }
    }
  });
  const got = T.judge([
    row(
      1,
      way(300, 9, { A: 70, B: null }, { a: { in: 60, nearest: 0 } }),
      way(100, 5, { A: null, B: 90 }, {}),
      { A: 3, B: 9 }
    ),
    row(
      2,
      way(100, 5, { A: 400, B: null }, { a: { in: null, nearest: 40 } }),
      way(200, 5, { A: null, B: null }, {}),
      { A: 9, B: 9 }
    )
  ]);
  assert.deepEqual([got.moments, got.battles], [2, 2]);
  assert.deepEqual(got.marches.toFirst, { squads: 2, arrived: 1, inTime: 1, ratio: [1, 1, 1], leftOver: 40 });
  assert.deepEqual([got.weaker.right, got.weaker.same, got.weaker.wrong], [1, 1, 0]);
  assert.deepEqual(
    [got.taken.firstByWay, got.taken.mainStraight, got.taken.mainByWay],
    [1, 1, 0],
    '400 s is too late'
  );
  assert.deepEqual(got.wayAgainstStraight.lead, [50, -100, 200]);
  assert.deepEqual([got.wayAgainstStraight.better, got.wayAgainstStraight.worse], [1, 1]);
  assert.equal(got.wayAgainstStraight.men[0], 2);
}

// A real one. Meeting 132 after 75 s or so: American squads in a fight at B, and C the weaker place. The moment and the names come
// from the review itself, so that a change to the battle does not fail a check of the tool.
{
  const config = ['meeting', 132, ['g5Estimates=1']];
  const state = b => {
    const hash = crypto.createHash('sha256');
    for (const m of b.bodyList()) hash.update([m.id, m.x, m.z, m.hp, m.alive, m.downed].join());
    return hash.digest('hex');
  };
  const [found] = T.pick(T.play(config, 120).traces[0], 1200);
  assert.ok(found, 'a review with a comparison');
  const { movers, main, first } = found;
  assert.ok(movers.length > 1 && main !== first);
  const later = found.at + 9;
  const end = found.at + 11;
  const at = new Map();
  const keep = name => b => {
    if (b.time < found.at - 1e-9 && b.time > found.at - 0.15) at.set(name, state(b));
    if (b.time > later && !at.has(name + ' later')) {
      const hq = b.rt.idOf('us-hq');
      at.set(name + ' later', state(b));
      at.set(
        name + ' orders',
        movers.map(s => b.rt.orders[b.rt.idOf(s)]?.objectiveId)
      );
      const { focus, effort, committedAt } = b.rt.plans[hq];
      at.set(name + ' plan', [focus, effort.map(j => b.rt.ext[j]), Math.round(committedAt)]);
    }
  };
  T.play(config, end, null, keep('base'));
  assert.ok(at.get('base') && at.get('base later'));
  const way = steps => ({ side: 'us', at: found.at, steps, squads: movers });
  const via = T.play(config, end, way([first, main]), keep('via'));
  const straight = T.play(config, end, way([main]), keep('straight'));
  const away = {};
  for (const commit of [false, true])
    T.play(config, end, { ...way([first, main]), commit }, b => {
      if (b.time > later && !away[commit]) away[commit] = movers.map(s => !!b.rt.orders[b.rt.idOf(s)].away);
    });
  assert.ok(
    away[true].every(x => x),
    'committed, they are told to leave the fight'
  );
  assert.ok(away[false].includes(false), 'by his own rule not those that are near already');
  const plain = createBattle(options(...config));
  while (plain.time <= later) plain.step();
  assert.equal(state(plain), at.get('base later'), 'looking on changes nothing');
  assert.equal(at.get('via'), at.get('base'), 'the same battle up to the review');
  assert.equal(at.get('straight'), at.get('base'));
  assert.deepEqual(
    at.get('via plan'),
    [first, movers, Math.round(found.at)],
    'asked once, and then left to him'
  );
  assert.deepEqual(at.get('straight plan'), [main, movers, Math.round(found.at)]);
  assert.deepEqual(new Set(at.get('via orders')), new Set([first]), 'by his own orders');
  assert.deepEqual(new Set(at.get('straight orders')), new Set([main]));
  assert.notEqual(at.get('via later'), at.get('straight later'));
  assert.deepEqual(Object.keys(via.arrived), [first, main]);
  assert.ok(via.there[main] > 0 && via.there[first] >= 0);
}
// A drop on it: he goes on with his own plan, pays for it and lets the squads take the place where they land.
for (const size of [1, 4]) {
  const told = new Set();
  let own = true;
  let before;
  let after;
  const how = { side: 'us', at: 48, steps: ['A'], squads: ['us-s0'], drop: size };
  const run = T.play(['landing', 132, ['g5Estimates=1']], 105, how, b => {
    const { rt } = b;
    own &&= rt.plans[rt.idOf('us-hq')]?.why !== 'trial';
    const men = b.fightingList(0).length;
    const j = rt.idOf('us-r1');
    if (j == null || j < 0) before = men;
    else {
      after ??= men;
      if (rt.orders[j]) told.add(rt.orders[j].objectiveId);
    }
  });
  assert.ok(own);
  assert.ok(run.jump.landed > 30 && run.jump.landed < 45, 'the flight and the way down');
  assert.deepEqual(run.jump.squads, size === 1 ? ['us-r1'] : ['us-r1', 'us-r2'], 'two squads are all he has');
  assert.equal(after - before, 8 * run.jump.squads.length);
  assert.equal([...told][0], 'A');
  assert.ok(run.captures.some(c => c.id === 'A' && c.owner === 'us'));
}
// Watching alone changes nothing, and held-out seeds are refused.
assert.throws(() => T.play(['meeting', 5, []], 1), /held out/);

// The game does not know it: neither its page nor any script a page can load.
const shipped = fs
  .readdirSync(__dirname, { recursive: true })
  .filter(f => f === 'index.html' || f.endsWith('.js'));
assert.ok(shipped.includes('world.js') && shipped.some(f => /force.tactics\.js$/.test(f)));
for (const file of shipped)
  assert.ok(!fs.readFileSync(__dirname + '/' + file, 'utf8').includes('opportunity-trials'), file);
console.log('Opportunity comparisons fought both ways: passed.');
