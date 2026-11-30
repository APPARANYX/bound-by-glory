#!/usr/bin/env node
'use strict';
/* Movement Resolver goal coalescing for a controlled squad (`?controllerGoalOwner=0` the control): a released
   man's stale squad-orders fallback (his last formation slot) must not swallow the next real order a few metres
   away. #840 building drill: the door guard was released in the firefight, fell back to his old slot 2 m from
   the doorway post, and the post order that followed was coalesced onto that slot, so the watch never confirmed. */
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function world(search, controlled) {
  const r = H.bootstrap({ modules: false, search: search || '' });
  r.BattleModules = { registerSystem() {}, unitsFor: b => b._roster.us.concat(b._roster.ge) };
  new Function(
    'window',
    'globalThis',
    'console',
    fs.readFileSync(path.join(H.REPO, 'battle/movement-resolver.js'), 'utf8')
  )(r, r, { log() {}, warn() {} });
  const b = H.makeBattle(r),
    q = H.addSquad(r, b, { id: 'us-0', faction: 'us', x: 0, z: 0, objective: { x: 0, z: 100 } }),
    s = q.members[0];
  r.BattleTacticalController = { controls: (sim, sq) => controlled && sq === q };
  s.root.position.x = 0;
  s.root.position.z = 0;
  return { r, b, q, s, M: r.BattleMovementResolver };
}
/* The man's last formation slot is his fallback goal: no live order, only his orderDestination. */
function released(w) {
  w.s.orderDestination = { x: 10, z: 10 };
  w.M.resolve(w.s, w.b);
  assert.equal(w.s._movementResolver.last.owner, 'squad-orders');
  assert.deepEqual(w.s.destination, { x: 10, z: 10 });
  /* The post the skill orders next, 1.97 m from that slot (inside the 2.4 m deadband). */
  w.b.time = 2;
  w.s._fireteamDestination = { x: 11.44, z: 8.66 };
  w.M.proposeOrder(w.s, w.s._fireteamDestination, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  return w.s.destination;
}

test('a controlled man goes to the new owner’s post, not his stale fallback slot', () => {
  assert.deepEqual(released(world('', true)), { x: 11.44, z: 8.66 });
});
test('?controllerGoalOwner=0 coalesces the post onto the fallback slot', () => {
  assert.deepEqual(released(world('?controllerGoalOwner=0', true)), { x: 10, z: 10 });
});
test('a legacy squad is unchanged', () => {
  assert.deepEqual(released(world('', false)), { x: 10, z: 10 });
});
test('the same owner’s nearby re-request is still coalesced', () => {
  const w = world('', true);
  w.M.proposeOrder(w.s, { x: 10, z: 10 }, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  w.b.time = 2;
  w.M.proposeOrder(w.s, { x: 11, z: 9 }, w.b, false, 'squad-stability');
  w.M.resolve(w.s, w.b);
  assert.deepEqual(w.s.destination, { x: 10, z: 10 });
});

console.log(n + ' controller goal owner checks passed');
