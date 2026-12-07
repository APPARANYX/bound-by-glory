#!/usr/bin/env node
'use strict';
/* Known gap, pinned: a squad's RETREAT (and REGROUP) reaches every man on the tick the Squad Leader decides it,
   including a man no voice or visual link can reach.

   The Command Reception contract (docs/architecture/command-reception.md) says a man keeps executing
   his last adopted order until he personally receives the replacement. Movement destinations follow
   it. The retreat itself does not: three consumers read the squad's state directly instead of the
   man's adopted order:
     - Movement Resolver choose(): `sq.state === 'retreat'` drops his combat intent and picks kind
       `retreat` (priority 100), destination his adopted order or else extraction/home; the same for
       `sq.commandPhase === 'regroup'` (kind `regroup`, priority 95);
     - Engagement runDrill: `s.squad.state === 'retreat'` transitions him to `withdraw`;
     - 19b engagementLive: `q.state === 'retreat'` ends his engagement (private to Engagement, so
       not asserted here; the withdraw transition above already covers his Engagement state).
   See docs/architecture/soldier-actions.md (the "Hears it first?" column).

   This check asserts TODAY's behavior so CI stays green and the gap stays visible. A fix that makes
   an unreached man keep his last adopted order fails it on purpose: flip each GAP assertion into the
   contract assertion beside it and rename the file. Evidence only; no gameplay change. */
const assert = require('node:assert/strict');
const H = require('./harness');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

function world() {
  H.resetIds();
  const r = H.bootstrap({ search: '?stressAct=0', controller: true });
  const b = H.makeBattle(r, { seed: 57 });
  const q = H.addSquad(r, b, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 120 },
    facing: 0
  });
  q.state = 'engaged';
  q.commandPhase = 'assault';
  q.orderAnchor = { x: 0, z: 0 };
  q.rally = { x: 0, z: 0 };
  q.objective = { x: 0, z: 120 };
  q.home = { x: 0, z: -150 };
  /* One man far beyond voice (45 m) and visual (90 m) range of his leader and every squadmate. */
  const far = q.members[q.members.length - 1];
  far.root.position.x = 240;
  far.root.position.z = 40;
  return {
    r,
    b,
    q,
    far,
    R: r.BattleMovementResolver,
    E: r.BattleEngagement,
    C: r.BattleCommandReception
  };
}

test('fixture: the far man cannot be reached by any order link', () => {
  const w = world();
  assert.equal(w.C.movementEnabled(), true, 'movement adoption is on by default');
  assert.equal(w.C.canDeliverMovement(w.q, w.b, w.far), false, 'no voice, visual or relay link reaches him');
});

test('GAP: the Movement Resolver retreats an unreached man on the decision tick', () => {
  const w = world();
  const here = { x: w.far.root.position.x, z: w.far.root.position.z };
  w.R.proposeCombat(w.far, here, w.b, 'hold', 5, {
    source: 'retreat-gap-check',
    reason: 'holding his fire position'
  });
  const before = w.R.resolve(w.far, w.b);
  assert.equal(before && before.kind, 'hold', 'he is holding his own fire position before the retreat');

  w.q.state = 'retreat'; // the Squad Leader's morale decision (16 updateSquadState), nothing published yet
  const heard = w.C.adoptedView(w.far, w.b, 'movement', 'soldier:' + String(w.far.id));
  assert.ok(!heard || heard.action !== 'retreat', 'he has adopted no retreat order');

  const after = w.R.resolve(w.far, w.b);
  /* Contract would be: after.kind === 'hold' (his last intent) until he hears it. */
  assert.equal(after && after.kind, 'retreat', 'GAP: resolver read the squad state, not his adoption');
});

test('GAP: Engagement withdraws an unreached man on the decision tick', () => {
  const w = world();
  w.q.state = 'retreat';
  w.E.updateSoldier(w.far, w.b);
  /* Contract would be: his Engagement state is unchanged until a retreat order reaches him. */
  assert.equal(w.E.stateOf(w.far).state, 'withdraw', 'GAP: Engagement read the squad state');
});

test('GAP: the Movement Resolver regroups an unreached man on the decision tick', () => {
  const w = world();
  const here = { x: w.far.root.position.x, z: w.far.root.position.z };
  w.R.proposeCombat(w.far, here, w.b, 'hold', 5, {
    source: 'retreat-gap-check',
    reason: 'holding his fire position'
  });
  assert.equal(w.R.resolve(w.far, w.b).kind, 'hold');
  w.q.commandPhase = 'regroup'; // the Squad Leader's phase, nothing published to him yet
  /* Contract would be: he keeps his hold until a regroup order reaches him. */
  assert.equal(w.R.resolve(w.far, w.b).kind, 'regroup', 'GAP: resolver read the squad phase');
});

console.log('retreat-reception-gap-check: ' + n + ' passed (known gap pinned)');
