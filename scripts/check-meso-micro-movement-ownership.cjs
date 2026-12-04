#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../tools/ai-sim-harness/harness');
function load(r, file) {
  new Function('window', 'globalThis', 'console', fs.readFileSync(path.join(H.REPO, file), 'utf8'))(r, r, {
    log() {},
    warn() {}
  });
}
function fixture() {
  const r = H.bootstrap({ modules: false }),
    systems = {};
  r.BattleModules = {
    registerSystem(id, s) {
      systems[id] = s;
    },
    unitsFor: b => b._roster.us.concat(b._roster.ge)
  };
  r.BattleCommanderAI = {
    policyFor() {
      return {};
    }
  };
  load(r, 'battle/movement-resolver.js');
  // Same load-chain repair as #325: module 16 now consumes the extracted Squad Leader
  // sub-modules (buddy pairs, formation, fireteams) before its own body runs.
  load(r, 'battle/modules/15b-squad-leader-buddy-pairs.js');
  load(r, 'battle/modules/15g-squad-leader-formation.js');
  load(r, 'battle/modules/15h-squad-leader-fireteams.js');
  load(r, 'battle/modules/16-squad-plan-stability.js');
  load(r, 'battle/modules/44-combat-urgency.js');
  const b = H.makeBattle(r),
    q = H.addSquad(r, b, {
      id: 'us-0',
      faction: 'us',
      x: 0,
      z: 0,
      objective: { x: 0, z: 100 },
      composition: ['sergeant', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman']
    });
  q.commandPhase = 'assault';
  q.orderAnchor = { x: 0, z: 0 };
  const s = q.members[2];
  s.root.position.x = 0;
  s.root.position.z = 0;
  s.destination = { x: 0, z: 0 };
  /* The Squad Leader's formation services (anchor stride, fireteam commitments), as the tactical controller's
     skill plans run them since the legacy march retired (Phase E E1). */
  r.BattleSquadStability.advanceSquadAnchor(q, b);
  r.BattleSquadStability.updateFireteams(q, b);
  return { r, b, q, s, M: r.BattleMovementResolver, E: r.BattleEngagement };
}
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log('PASS: ' + name);
  } catch (error) {
    failed++;
    console.error('FAIL: ' + name + '\n' + error.stack);
  }
}

test('Micro consumes Squad Leader formation without republishing Meso intent', () => {
  const { b, q, s, M, E } = fixture(),
    order = s._movementResolver.order;
  const before = b._movementGoalStats.bySource['squad-stability'].requests;
  for (let i = 0; i < 20; i++) {
    b.time += 0.15;
    E.updateSoldier(s, b);
    M.resolve(s, b);
  }
  assert.equal(b._movementGoalStats.bySource['squad-stability'].requests, before);
  assert.equal(s._movementResolver.order, order);
  assert.equal(M.resolve(s, b).kind, 'formation');
  q.state = 'retreat';
  E.updateSoldier(s, b);
  assert.equal(M.resolve(s, b).kind, 'retreat');
  assert.equal(b._movementGoalStats.bySource['squad-stability'].requests, before);
});

/* Phase E E3b removed the Micro side of the legacy bound: the Squad Leader's bound order (`boundOrder`, consumed by
   19b orderedBound) and decide()'s no-cover rush, with their three tests ('assault mission alone does not authorize
   an individual rush', 'a consumed bound window cannot start another independent push', 'one authorized no-cover
   bound commits once through target loss and arrival'). */

/* Phase E E1 removed the Squad Leader's legacy bound rotation ('never calls the moving fireteam its own base of
   fire', 'a defensive mission does not issue offensive bounds'). The controller's covered bound has the same rules:
   tactical-covered-maneuver-check.js and coa-check.js. */
if (failed) process.exitCode = 1;
