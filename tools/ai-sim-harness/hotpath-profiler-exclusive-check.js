#!/usr/bin/env node
'use strict';
/* The hot-path profiler (scripts/battle-hotpath-profiler.cjs) reports inclusive time per row and, since 1.6,
   exclusive (self) time: a sight query inside a controller dispatch counts in both inclusive rows but only
   once in self time, so the FR-006 wall split (spec 002) adds self time and states the unattributed rest. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');

/* A fake clock: each simulated call advances it by exactly its cost, so the check is exact under any load. */
let now = 0;
function busy(ms) {
  now += ms;
}
const root = { performance: { now: () => now } };
root.BattleObstacleField = { sightBlocked: () => (busy(8), false), sightBlocker: () => null };
root.BattleTacticalController = {
  dispatch: () => {
    busy(5);
    root.BattleObstacleField.sightBlocked();
    return true;
  },
  selectSoldier: () => null
};
new Function('window', fs.readFileSync(path.join(H.REPO, 'scripts/battle-hotpath-profiler.cjs'), 'utf8'))(
  root
);
const P = root.BattleHotpathProfiler;
P.reset();
root.BattleTacticalController.dispatch({}, {}, 'squadCommand');
root.BattleObstacleField.sightBlocked();
const snap = P.snapshot(0),
  row = label => snap.rows.find(r => r.label === label);
const dispatch = row('controller.dispatch.squadCommand'),
  sight = row('obstacle.sightBlocked'),
  scoped = row('obstacle.sightBlocked@controller.dispatch.squadCommand');
assert.equal(snap.version, '1.6');
assert.ok(dispatch.totalMs >= 13, 'inclusive dispatch includes its sight query');
assert.ok(
  dispatch.selfMs >= 4.5 && dispatch.selfMs < 8,
  'self time excludes the nested sight query: ' + dispatch.selfMs
);
assert.equal(sight.calls, 2);
assert.ok(sight.selfMs >= 16 && sight.selfMs < 20, 'both sight queries are self time of the sight row');
assert.equal(scoped.selfMs, 0, 'breakdown rows carry no self time, so self time never double counts');
const selfSum = snap.rows.reduce((n, r) => n + r.selfMs, 0);
assert.ok(Math.abs(selfSum - snap.attributedSelfMs) < 0.01);
assert.ok(snap.attributedSelfMs <= snap.wallMs + 0.01);
assert.ok(Math.abs(snap.wallMs - snap.attributedSelfMs - snap.unattributedMs) < 0.01);
console.log('PASS hot-path profiler: exclusive self time sums without double counting; remainder stated');
