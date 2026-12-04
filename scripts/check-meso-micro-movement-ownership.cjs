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
function combat(f, visible = true) {
  const { r, b, q, s, E } = f;
  q.inContact = true;
  q._assaultAuthorized = true;
  r.BattleLeases.grant(q, 'bound', 'test', 0, 10, 'test', 'test', { team: 'alpha' });
  s._fireteamKey = 'alpha';
  s.target = visible ? { id: 99, dead: false, root: { position: { x: 0, y: 0, z: 40 } } } : null;
  const e = E.stateOf(s);
  e.state = visible ? 'engage' : 'alert';
  e.until = 10;
  e.reviewAt = 100;
  return e;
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

test('assault mission alone does not authorize an individual rush', () => {
  const f = fixture(),
    e = combat(f);
  f.r.BattleLeases.end(f.q, 'bound', f.b.time, 'test');
  f.E.decide(f.s, f.b, 'test no cover');
  f.M.resolve(f.s, f.b);
  assert.equal(e.state, 'engage');
  assert.equal(f.s._movementResolver.last.kind, 'hold');
});

test('a consumed bound window cannot start another independent push', () => {
  const f = fixture(),
    e = combat(f);
  f.E.updateSoldier(f.s, f.b);
  f.M.resolve(f.s, f.b);
  assert.equal(e.state, 'engage');
  assert.equal(f.s._movementResolver.last.kind, 'hold');
});

/* Phase E E3b deleted 19b orderedBound, the Engagement bound a legacy Squad Leader's order started ('one
   authorized no-cover bound commits once through target loss and arrival'). Controlled squads bound through
   the controller's covered maneuver (tactical-covered-maneuver-check.js). */

/* Phase E E1 removed the Squad Leader's legacy bound rotation ('never calls the moving fireteam its own base of
   fire', 'a defensive mission does not issue offensive bounds'). The controller's covered bound has the same rules:
   tactical-covered-maneuver-check.js and coa-check.js. */
if (failed) process.exitCode = 1;
