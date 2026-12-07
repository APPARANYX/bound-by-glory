#!/usr/bin/env node
'use strict';
/* The soldier action chart (docs/architecture/soldier-actions.md) stays complete and true.

   Every Engagement state (BattleEngagement.states), every Movement Resolver proposal kind with its
   priority (movement-resolver.js PRIORITY, plus `hold` and `formation`) and every soldier decision
   slot (tactical-capability-contract.js SOLDIER_DECISIONS) must appear in the chart in backticks, and
   each resolver kind with the priority the code gives it. A new action fails here until its row says
   who asks for it, who decides, who carries it out and whether he must hear an order first. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));

const read = rel => fs.readFileSync(path.join(H.REPO, rel), 'utf8');
const chart = read('docs/architecture/soldier-actions.md');
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function objectKeys(source, name) {
  const m = source.match(new RegExp('var ' + name + ' = (?:frozen\\()?\\{([\\s\\S]*?)\\}'));
  assert.ok(m, name + ' block found');
  const out = {};
  for (const row of m[1].matchAll(/['"]?([a-z][a-z.-]*)['"]?\s*:\s*['"]?([^,'"\n]+)['"]?/gi))
    out[row[1]] = row[2].trim();
  return out;
}
function missing(keys) {
  return keys.filter(k => !chart.includes('`' + k + '`'));
}

test('every Engagement state has a row', () => {
  const r = H.bootstrap({ search: '?stressAct=0' });
  const states = Object.keys(r.BattleEngagement.states);
  assert.ok(states.length >= 10, 'Engagement states loaded: ' + states.join(','));
  assert.deepEqual(missing(states), [], 'Engagement states missing from soldier-actions.md');
});

test('every Movement Resolver kind has a row with its code priority', () => {
  const source = read('battle/movement-resolver.js');
  const table = objectKeys(source, 'PRIORITY');
  assert.ok(Object.keys(table).length >= 10, 'resolver PRIORITY parsed: ' + JSON.stringify(table));
  const wrong = Object.keys(table).filter(k => !chart.includes('`' + k + '` (' + table[k] + ')'));
  assert.deepEqual(wrong, [], 'resolver kinds missing or with a stale priority in soldier-actions.md');
  /* The two kinds outside the table: an ordinary hold (50, 85 while pinned or reacting) and the squad order. */
  assert.match(source, /return st === 'pinned' \|\| REACTING\[st\] === 1 \? 85 : 50;/);
  assert.match(source, /return PRIORITY\[kind\] \|\| 20;/);
  assert.ok(chart.includes('`hold` (50)') && chart.includes('`hold` (85'), 'hold priorities charted');
  assert.ok(chart.includes('`formation` (20)'), 'squad order priority charted');
});

test('every soldier decision slot has a row', () => {
  const slots = Object.keys(objectKeys(read('battle/tactical-capability-contract.js'), 'SOLDIER_DECISIONS'));
  assert.ok(slots.length >= 10, 'decision slots parsed: ' + slots.join(','));
  assert.deepEqual(missing(slots), [], 'soldier decision slots missing from soldier-actions.md');
});

test('every soldier skill and class has a row', () => {
  const r = H.bootstrap({ search: '?stressAct=0' });
  const K = r.BattleSoldierSkills;
  assert.ok(K, 'soldier skill list loaded');
  assert.deepEqual(missing(K.skills.map(k => k.id)), [], 'soldier skills missing from soldier-actions.md');
  assert.deepEqual(missing(Object.keys(K.classes)), [], 'classes missing from soldier-actions.md');
});

test('the retreat short circuit is charted beside its pinning check', () => {
  assert.ok(fs.existsSync(path.join(__dirname, 'retreat-reception-gap-check.js')));
  assert.ok(chart.includes('retreat-reception-gap-check.js'));
});

console.log('soldier-action-map-check: ' + n + ' passed');
