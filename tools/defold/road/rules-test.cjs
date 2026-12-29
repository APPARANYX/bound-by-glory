'use strict';
// Run with node rules-test.cjs. No browser, game build, or working directory required.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const source = ['history.js', 'rules.js'].map(file => readFileSync(join(__dirname, file), 'utf8')).join('\n');
const { missions, blank, active, resolve } = runInNewContext(
  source + '\n;({missions, blank, active, resolve})'
);

// A digit is the number of crews sent to that site. Space separates turns.
// Each pair of scripts finishes at exactly par or runs out of time with work left.
const routes = [
  ['020 200 004', '010 020 200 100'],
  ['200 100 003 032', '200 100 001 002 001'],
  ['110 410 001 002', '110 210 110 110 002'],
  ['100 200 002 003 050', '100 100 100 001 002 001'],
  ['120 120 120 104', '120 110 120 110 102 101'],
  ['020000 320000 000200 003000 000003 000030', '020000 010000 010000 100000 100000 000100 000100 001000']
];

function play(m, script) {
  let state = blank(m);
  for (const turn of script.split(' ')) {
    const crews = Array.from(turn, Number);
    const count = crews.reduce((sum, n) => sum + n, 0);
    const before = JSON.stringify(state);
    const next = resolve(m, state, crews, count > 3);
    assert.equal(JSON.stringify(state), before, 'forecast mutated game state');
    assert.ok(
      next.work.some((n, i) => n > state.work[i]),
      m.title + ': UI blocks no-progress turns'
    );
    assert.equal(next.spent, state.spent + count);
    assert.equal(next.reserve, state.reserve && count <= 3);
    state = next;
  }
  return state;
}

assert.equal(missions.length, 6);
for (const [i, m] of missions.entries()) {
  for (const list of [m.steps, m.groups, m.paths]) assert.equal(list.length, 3, m.title);
  assert.ok(m.steps.every(s => s.trim()));
  assert.ok(m.paths.every(beat => beat.length && beat.every(d => /^M\d/.test(d))));
  assert.deepEqual([...new Set(m.groups.flat())].sort(), [...m.loc.keys()]);
  assert.ok(m.loc.every(([x, y]) => x >= 0 && x <= 800 && y >= 0 && y <= 500));
  for (const list of [m.tasks, m.names, m.marks, m.goalPts]) assert.equal(list.length, m.loc.length);
  for (const [j, route] of routes[i].entries()) {
    const end = play(m, route);
    assert.equal(end.turn - 1, j ? m.limit : m.par);
    assert.equal(end.over, true);
    assert.equal(end.won, j === 0, m.title);
    if (end.won) assert.deepEqual([...end.work], [...m.goalPts]);
    else assert.ok(end.work.some((n, site) => n < m.goalPts[site]));
    assert.throws(() => resolve(m, end, Array(m.loc.length).fill(0), false), /Unavailable order/);
  }
  console.log(m.title + ' — win in ' + m.par + ', timeout in ' + m.limit);
}

const [beach, exit, retreat, roads, tank, banks] = missions;
for (const invalid of [[1], [-1, 0, 0], [0.5, 0, 0], [3, 0, 0], [0, 0, 1], [2, 2, 0]]) {
  assert.throws(() => resolve(beach, blank(beach), invalid, false), /Unavailable order/);
}
const junction = play(roads, '300');
assert.throws(() => resolve(roads, junction, [0, 3, 3], true), /Unavailable order/);
assert.throws(() => resolve(roads, play(roads, '300 032'), [0, 2, 2], true), /Unavailable order/);

// Incoming fire, shelling on even turns, and loss of unattended road work.
assert.equal(play(exit, '200').work[0], 1);
assert.equal(play(exit, '300 003 020').work[2], 2);
assert.equal(play(exit, '300 003 020 010').work[2], 1);
assert.equal(play(roads, '300 003 010').work[2], 2);
assert.equal(play(roads, '300 004 010').work[2], 4);

// The orchard guard, a broken hold, continuous infantry cover, and sequential banks.
assert.equal(resolve(retreat, blank(retreat), [3, 0, 0], false).work[0], 0);
const holding = play(retreat, '110 410 001');
assert.equal(holding.work[2], 1);
assert.equal(resolve(retreat, holding, [0, 0, 1], false).work[2], 0);
assert.equal(resolve(tank, blank(tank), [0, 3, 0], false).work[1], 0);
assert.equal(resolve(tank, play(tank, '120 120 120'), [0, 0, 3], false).work[2], 0);
assert.deepEqual([...active(banks, play(banks, '020000 320000'))], [2, 3]);
assert.throws(() => resolve(banks, blank(banks), [0, 0, 1, 0, 0, 0], false), /Unavailable order/);
console.log('Passed all six missions, briefing data, reserve, and order checks.');
