#!/usr/bin/env node
'use strict';
/* Spec 004 S0: the soldier skill list by class (battle/modules/13l-soldier-skills.js).

   Every skill declares its classes, trigger, owner file, owner action, rank and off flag, and the
   capability contract accepts it; the ranks match the contract; every infantry class in
   SquadAI.COMPOSITION is a class; classes differ by their lists (go-prone: rifleman and gunner, not
   scout or sergeant, exactly Engagement's old PRONE_ROLES); `?soldierSkills=0` returns the gate to the
   old table with the same answer; cover requires personal contact and yields to senior tasks.
   Fails on code without the module. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
const contract = require('../../battle/tactical-capability-contract.js');
const MODULE = 'battle/modules/13l-soldier-skills.js';

function world(search) {
  H.resetIds();
  const r = H.bootstrap({ search: search || '?stressAct=0' });
  return { r, K: r.BattleSoldierSkills };
}

test('the module is loaded and on by default', () => {
  const { K } = world();
  assert.ok(K, 'BattleSoldierSkills missing: ' + MODULE);
  assert.equal(K.on(), true);
  assert.equal(world('?stressAct=0&soldierSkills=0').K.on(), false);
});

test('every skill is a complete descriptor the contract accepts', () => {
  const { K } = world();
  assert.ok(K.skills.length >= 6, 'skills: ' + K.skills.map(k => k.id).join(','));
  const ids = new Set();
  for (const k of K.skills) {
    assert.ok(!ids.has(k.id), 'duplicate skill ' + k.id);
    ids.add(k.id);
    assert.ok(contract.validateSoldierSkill(k), 'contract rejects ' + k.id);
    assert.ok(fs.existsSync(path.join(H.REPO, k.owner)), k.id + ' owner file missing: ' + k.owner);
    if (k.classes !== 'all')
      for (const c of k.classes) assert.ok(K.classes[c], k.id + ' names unknown class ' + c);
  }
  assert.equal(contract.validateSoldierSkill({ id: 'x', kind: 'retained' }), false, 'incomplete rejected');
  assert.equal(
    contract.validateSoldierSkill(Object.assign({}, K.skills[0], { rank: 'whenever' })),
    false,
    'unknown rank rejected'
  );
  assert.equal(
    contract.validateSoldierSkill(Object.assign({}, K.skill('go-prone'), { kind: 'dispatched' })),
    false,
    'a dispatched skill needs a pure trigger function'
  );
});

test('ranks match the contract and order controller tasks around soldier skills', () => {
  const { K } = world();
  assert.deepEqual(Array.from(K.ranks), Array.from(contract.soldierSkillRanks));
  assert.ok(K.outranks('controller-moving-task', 'soldier-skill'));
  assert.ok(K.outranks('soldier-skill', 'controller-holding-task'));
  assert.ok(K.outranks('received-retreat', 'soldier-skill'));
  assert.ok(K.outranks('stress-reaction', 'controller-moving-task'));
  assert.ok(!K.outranks('soldier-skill', 'survival'));
});

test('every infantry class in the squad composition is a class', () => {
  const { r, K } = world();
  for (const role of new Set(r.SquadAI.COMPOSITION)) assert.ok(K.classes[role], 'no class for ' + role);
});

test('classes differ by their lists: go-prone is exactly the old PRONE_ROLES', () => {
  const { K } = world();
  const old = { rifleman: 1, gunner: 1 };
  for (const role of ['sergeant', 'gunner', 'scout', 'rifleman', 'engineer', 'crew', undefined])
    assert.equal(K.has({ role }, 'go-prone'), !!old[role], 'go-prone for ' + role);
  assert.notDeepEqual(K.skillsOf({ role: 'gunner' }), K.skillsOf({ role: 'scout' }));
  assert.ok(K.skillsOf({ role: 'scout' }).includes('urgent-cover'), 'all-class skills reach every class');
});

test('Engagement reads go-prone from the list, and the old table when the list is off', () => {
  const src = fs.readFileSync(path.join(H.REPO, 'battle/engagement.js'), 'utf8');
  assert.match(src, /K && K\.on\(\) \? K\.has\(s, 'go-prone'\) : !!\(s && PRONE_ROLES\[s\.role\]\)/);
  for (const f of [
    'battle/modules/19a-engagement-stress-reactions.js',
    'battle/modules/19b-engagement-fire-stance.js'
  ])
    assert.doesNotMatch(
      fs.readFileSync(path.join(H.REPO, f), 'utf8'),
      /PRONE_ROLES\[/,
      f + ' reads the old table'
    );
});

test('take-cover needs personal contact and yields to a moving task, reaction or retreat', () => {
  const { K } = world();
  for (const role of Object.keys(K.classes)) {
    const soldier = { role };
    assert.equal(K.select(soldier, {}), null);
    assert.equal(K.select(soldier, { personalContact: true }), 'take-cover');
    for (const higher of ['movingTask', 'reacting', 'receivedRetreat'])
      assert.equal(K.select(soldier, { personalContact: true, [higher]: true }), null);
  }
  assert.equal(world('?soldierCover=0').K.select({ role: 'rifleman' }, { personalContact: true }), null);
});

test('the module writes no squad or soldier field and draws no RNG', () => {
  const src = fs.readFileSync(path.join(H.REPO, MODULE), 'utf8');
  assert.doesNotMatch(src, /\b(?:s|sq|soldier|squad)\.[A-Za-z_]+\s*=[^=]/);
  assert.doesNotMatch(src, /random\(/);
});

function fight(search, seed) {
  H.resetIds();
  const r = H.bootstrap({ controller: true, search });
  const b = H.makeBattle(r, { obstacles: [], seed });
  const squads = ['us', 'ge'].map((f, i) => {
    const z = i ? 35 : -35;
    const sq = H.addSquad(r, b, {
      id: f + '-0',
      faction: f,
      x: 0,
      z,
      objective: { x: 0, z: -z },
      facing: i ? Math.PI : 0,
      seed: seed + i
    });
    sq._macroMission = {
      owner: 'force-command',
      status: 'executing',
      version: 1,
      intent: 'capture',
      action: 'assault',
      point: { x: 0, z: -z }
    };
    return sq;
  });
  H.startBattle(r, b);
  H.run(r, b, 45);
  return JSON.stringify(
    squads.map(sq =>
      sq.members.map(s => [
        s.id,
        s.dead ? 1 : 0,
        +s.hp.toFixed(4),
        +s.root.position.x.toFixed(4),
        +s.root.position.z.toFixed(4),
        s.prone ? 1 : 0,
        s.eng && s.eng.state
      ])
    )
  );
}

test('same-seed equivalence: the take-cover off flag preserves the S0 fight', () => {
  for (const seed of [11, 23, 57]) {
    const on = fight('?stressAct=all&soldierCover=0', seed),
      off = fight('?stressAct=all&soldierSkills=0', seed);
    assert.equal(on, off, 'seed ' + seed + ' differs');
  }
});

console.log('soldier-skills-manifest-check: ' + n + ' passed');
