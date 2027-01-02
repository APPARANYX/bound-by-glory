'use strict';

// G5h part A: the paper study of sending men elsewhere (shift-study.cjs). Controlled cases, then one short battle.
const assert = require('node:assert/strict');
const {
  record,
  believed,
  march,
  openings,
  judge,
  losses,
  breakOffs,
  PACE,
  RALLY_M
} = require('./shift-study.cjs');
const { options } = require('./opportunity-census.cjs');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');

const places = { A: { x: 0, z: 0, r: 30 }, B: { x: 180, z: 0, r: 30 }, C: { x: 360, z: 0, r: 30 } };
const squad = (name, x, more = {}) => ({
  squad: name,
  role: 'main effort',
  objective: 'B',
  known: true,
  x,
  z: 0,
  contact: true,
  ...more
});
// Ivan's case: three squads in front of B against two enemy groups. A is reported empty and nobody has looked at C.
const his = (change = {}) => ({
  focus: 'B',
  consolidating: false,
  held: [],
  believed: { A: { groups: 0, opposition: 0 }, B: { groups: 2, opposition: 1.4 }, C: null },
  squads: [squad('s0', 100), squad('s1', 120), squad('s2', 140)],
  ...change
});
const one = (change, to) => openings(places, his(change)).filter(o => o.kind === 'one squad' && o.to === to);

// The way by the map, and first back out of the fight.
assert.equal(march({ x: 180, z: 0 }, places.A), 150 / PACE);
assert.equal(march({ x: 180, z: 0, contact: true }, places.A), (150 + RALLY_M) / PACE);
assert.equal(march({ x: 10, z: 0 }, places.A), 0);

const [spare] = one({}, 'A');
assert.deepEqual([spare.squad, spare.breaksOff, spare.standing], ['s0', true, 'seen empty']);
assert.equal(
  one({}, 'C')[0].standing,
  'not seen',
  'He has a map: an objective nobody looked at can be weighed'
);
const refused = {
  'two squads against two groups': { squads: his().squads.slice(1) },
  'front not in sight': { believed: { ...his().believed, B: null } },
  'two groups reported there': { believed: { ...his().believed, A: { groups: 2, opposition: 1 } } },
  'a squad of his unheard': { squads: [...his().squads.slice(1), squad('s0', 100, { known: false })] },
  'already on its way': { squads: [...his().squads, squad('s3', 90, { objective: 'A' })] },
  'his already': { held: ['A'] },
  'no attack': { held: ['B'] }
};
for (const [why, change] of Object.entries(refused)) assert.deepEqual(one(change, 'A'), [], why);
const three = his().squads.slice(1);
assert.deepEqual(
  one({ squads: [...three, squad('s0', 100, { role: 'garrison' })] }, 'A'),
  [],
  'A garrison is not a spare squad'
);
const whole = openings(places, his({ squads: three })).filter(o => o.kind === 'whole attack');
assert.deepEqual(
  whole.map(o => o.to),
  ['A', 'C']
);
assert.equal(whole[0].seconds, march(three[1], places.A), 'The attack arrives with its last squad');
console.log('Who could go, how long it takes, and who has to stay: passed.');

// Graded by what was true when the squad would have arrived. A is 27 s and a rally of 40 s away for s0.
const notes = (men, owner = () => 'neutral', until = 400) =>
  Array.from({ length: until / 5 + 1 }, (_, i) => ({
    t: i * 5,
    owner: { A: owner(i * 5), B: 'neutral', C: 'neutral' },
    men: { A: { us: [0, 0, 0], ge: men(i * 5) }, B: { us: [0, 0, 20], ge: [12, 12, 12] }, C: null },
    squads: { s0: 8 },
    sides: { us: his({ believed: { ...his().believed, C: { groups: 3, opposition: 2 } } }) }
  }));
const grade = (...args) =>
  judge({ scenario: 'x', seed: 1, places, notes: notes(...args) }).cases.find(c => c.kind === 'one squad');
const gone = t => (t < 60 ? [9, 9, 9] : [0, 0, 0]);
assert.equal(grade(gone).found, 'open', 'Judged on arrival, not on departure');
assert.equal(grade(gone).sooner, null);
assert.equal(grade(gone, t => (t >= 300 ? 'us' : 'neutral')).sooner, 300 - Math.round(grade(gone).arrival));
assert.equal(grade(() => [0, 3, 3]).found, 'lightly held');
assert.equal(grade(() => [0, 9, 9]).found, 'held');
assert.equal(grade(gone, () => 'us').found, 'already his');
assert.equal(grade(gone, t => (t >= 20 ? 'us' : 'neutral')).found, 'taken by then');
assert.equal(grade(gone, undefined, 40).found, 'battle over', 'No verdict after the end');
assert.deepEqual(grade(gone).front100, [12, 12], 'The squad that left no longer counts at the front');
const all = judge({ scenario: 'x', seed: 1, places, notes: notes(gone) });
assert.equal(
  all.cases.filter(c => c.kind === 'one squad').length,
  1,
  'One opening is one case, however long'
);
console.log('What stood there on arrival, one case per opening: passed.');

// A was his and falls at 200 s, reported under threat from 60 s. s0 needs 67 s to break off and get back.
const fall = (change = {}, squads = his().squads) =>
  notes(
    () => [6, 6, 6],
    t => (t < 200 ? 'us' : 'ge')
  ).map(n => {
    const threat = { groups: n.t < 60 ? 0 : 1, opposition: 0.5 };
    n.sides.us = his({ held: ['A'], squads, believed: { ...his().believed, A: threat }, ...change });
    n.men.A.us = [2, 2, 2];
    n.squads.s0 = 8;
    return n;
  });
const [loss, ...more] = losses({ places, notes: fall() });
assert.equal(more.length, 0);
assert.deepEqual(
  [loss.id, loss.warned, loss.relief, loss.breaksOff, loss.balance],
  ['A', 140, 140 - Math.round(march(squad('s0', 100), places.A)), true, 'as many with it']
);
assert.equal(
  losses({ places, notes: fall() }, 3)[0].relief,
  null,
  'Too late if the march takes three times as long'
);
assert.equal(losses({ places, notes: fall({}, three) })[0].relief, null, 'No spare squad, no relief');
assert.equal(losses({ places, notes: fall({ held: [] }) })[0].warned, null, 'Only what he was told counts');
console.log('Objectives lost, warned of and in reach of a spare squad: passed.');

// A real battle: the study reads an objective as the general does, and leaves the battle as it was.
const plain = createBattle(options('bocage', 132));
let read = 0;
while (plain.time < 90) {
  plain.step();
  if (Math.round(plain.time * 10) % 20) continue;
  for (const side of ['us', 'ge']) {
    const hq = plain.rt.idOf(side + '-hq');
    for (const stop of Tactics.opportunityEvidence(plain.rt, hq).stops) {
      const seen = believed(plain.rt, hq, plain.rt.objectives.get(stop.axis));
      assert.equal(seen === null, stop.opposition === null);
      if (!seen) continue;
      read++;
      assert.ok(Math.abs(seen.opposition - stop.opposition) < 1e-9);
    }
  }
}
assert.ok(read > 5, 'The battle reached a sighting');
const raw = record('bocage', 132, { until: 90 });
const men = {};
for (const m of plain.fightingList(null)) {
  const name = plain.rt.ext[plain.rt.i.parent[m.idx]];
  men[name] = (men[name] || 0) + 1;
}
assert.deepEqual(raw.notes[raw.notes.length - 1].squads, men);
assert.throws(() => record('countryside', 3), /held out/);
console.log('Reads an objective as the general does and refuses held-out seeds: passed.');
