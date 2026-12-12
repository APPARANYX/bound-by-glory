#!/usr/bin/env node
'use strict';
/* #856 quick wins (Ivan's calls A a and C): one End battle control, and achieved-speed feedback when the
   browser cannot reach the selected speed. Presentation only; the simulation is not touched. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const REPO = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(REPO, 'battle/battle-control.js'), 'utf8');
function control(search) {
  const root = { location: { search: search || '' }, GTLog() {}, BattleSim: { start() {} } };
  new Function('window', 'globalThis', 'document', 'console', source)(root, root, undefined, {
    log() {},
    warn() {},
    error() {}
  });
  return root.BattleControl;
}
const C = control('');
const F = C.speedFeedback;

/* C: 8x selected, the sim advancing only 1.2 s per wall second (a slow cloud browser). */
let st = F(null, 0, 0, 8, true);
for (let s = 1; s <= 4; s++) st = F(st, s * 1000, s * 1.2, 8, true);
assert.equal(st.label, '', 'nothing shown before 5 s below the requested rate');
st = F(st, 5000, 6, 8, true);
st = F(st, 6000, 7.2, 8, true);
assert.equal(st.label, '\u22481.2\u00d7', 'the achieved rate is shown: ' + st.label);
/* It keeps up again: the label goes. */
st = F(st, 7000, 15.2, 8, true);
assert.equal(st.label, '', 'cleared once the speed is reached');
/* 1x is never flagged; nor is a paused battle. */
let one = F(null, 0, 0, 1, true);
for (let s = 1; s <= 8; s++) one = F(one, s * 1000, s * 0.4, 1, true);
assert.equal(one.label, '', '1x is never flagged');
let paused = F(null, 0, 0, 8, true);
for (let s = 1; s <= 8; s++) paused = F(paused, s * 1000, 0, 8, false);
assert.equal(paused.label, '', 'a paused battle is never flagged');
/* A restart (sim time goes back) restarts the measure. */
assert.equal(F(st, 8000, 0, 8, true).low, 0, 'restart resets');
console.log('PASS speed feedback (C)');

/* A: one End battle control. The operations-panel duplicate exists only under ?singleEndBattle=0. */
assert.match(
  source,
  /if \(\/\[\?&\]singleEndBattle=\(\?:0\|off\|false\)/,
  'the duplicate is gated by ?singleEndBattle=0'
);
const html = fs.readFileSync(path.join(REPO, 'battle/battle_sim.html'), 'utf8');
assert.equal((html.match(/>End battle</g) || []).length, 1, 'the HUD keeps its one End battle button');
assert.ok(
  /getElementById\('restartBtn'\)\.addEventListener\('click',endBattle\)/.test(html),
  'and it ends the battle'
);
console.log('PASS one End battle control (A)');
console.log('hud-quick-wins-check: OK');
