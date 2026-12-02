#!/usr/bin/env node
'use strict';
/* The General under the tactical controller (roadmap section 8, slices M0 to M4): the command scope in
   the capability contract, the per-side command unit in the controller (13a), and reconstitution and the
   fled pickup decided by the command policy (13j) through `command.reconstitute` / `command.pickup`
   (adapters in 13b, owner 22). Since Phase E E2 the policy is the only Macro decision path, so the scenario
   checks (reconstitution-check.js, fled-man-check.js, strategic-recovery-review-check.js) always run under
   it and assert that every group, pickup and recovery stage went through an action. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness'),
  C = require('../../battle/tactical-capability-contract.js');
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function load(r, p, search) {
  new Function('window', 'globalThis', 'console', 'location', fs.readFileSync(path.join(H.REPO, p), 'utf8'))(
    r,
    r,
    { log() {}, warn() {} },
    search == null ? undefined : { search }
  );
}
const token = {
  battleId: 'battle-1',
  generation: 0,
  faction: 'us',
  squadId: '@us',
  missionVersion: 0,
  rosterRevision: 0,
  controllerEpoch: 1,
  mode: 'new'
};
const context = Object.assign({ now: 1, actors: [] }, token);
function req(capability, params, over) {
  return Object.assign(
    {},
    token,
    { actionId: 'generalTick-1', actorId: null, capability, params },
    over || {}
  );
}

test('the contract names the command capabilities with the Macro owner', () => {
  ['command.reconstitute', 'command.pickup', 'command.recover', 'command.brief', 'command.transport'].forEach(
    cap => {
      assert.equal(C.capabilities[cap].scope, 'command');
      assert.equal(C.capabilities[cap].owner, 'Macro');
    }
  );
});
test('a command request is valid only on the side command unit, with no actor', () => {
  assert.equal(
    C.validateRequest(req('command.reconstitute', { squadIds: ['us-0', 'us-1'] }), context).ok,
    true
  );
  assert.equal(
    C.validateRequest(req('command.pickup', { fledSquadId: 'us-0-fled-3', intoSquadId: 'us-1' }), context).ok,
    true
  );
  const squadCtx = Object.assign({}, context, { squadId: 'us-0' });
  assert.equal(
    C.validateRequest(req('command.reconstitute', { squadIds: ['us-0'] }, { squadId: 'us-0' }), squadCtx)
      .reason,
    'wrong-squad',
    'a squad cannot issue a command request'
  );
  assert.equal(
    C.validateRequest(req('command.reconstitute', { squadIds: ['us-0'] }, { faction: 'ge' }), context).reason,
    'wrong-squad',
    "the US unit is not the German General's"
  );
  assert.equal(
    C.validateRequest(req('command.reconstitute', { squadIds: ['us-0'] }, { actorId: '7' }), context).reason,
    'invalid-actor'
  );
  assert.equal(
    C.validateRequest(req('mission.execute', { leg: 0, phase: 'approach', point: { x: 0, z: 0 } }), context)
      .reason,
    'wrong-squad',
    'a squad capability is never issued on the command unit'
  );
});
test('command parameters are checked', () => {
  [{ squadIds: [] }, { squadIds: ['a', 'a'] }, { squadIds: 'us-0' }, { squadIds: [3] }].forEach(p =>
    assert.equal(C.validateRequest(req('command.reconstitute', p), context).reason, 'invalid-parameters')
  );
  assert.equal(C.validateRequest(req('command.recover', { episode: '0' }), context).ok, true);
  assert.equal(
    C.validateRequest(req('command.brief', { targetSquadId: 'us-0', reason: 'initial-mission' }), context).ok,
    true
  );
  [
    { targetSquadId: 'us-0' },
    { targetSquadId: '', reason: 'x' },
    { targetSquadId: 'us-0', reason: '' }
  ].forEach(p =>
    assert.equal(C.validateRequest(req('command.brief', p), context).reason, 'invalid-parameters')
  );
  [{}, { episode: '' }, { episode: 0 }].forEach(p =>
    assert.equal(C.validateRequest(req('command.recover', p), context).reason, 'invalid-parameters')
  );
  [{ fledSquadId: 'a', intoSquadId: 'a' }, { fledSquadId: 'a' }].forEach(p =>
    assert.equal(C.validateRequest(req('command.pickup', p), context).reason, 'invalid-parameters')
  );
  const ok = C.validateRequest(req('command.reconstitute', { squadIds: ['us-0', 'us-1'] }), context);
  assert.deepEqual(ok.request.params.squadIds, ['us-0', 'us-1'], 'the id list survives normalization');
});
test('a legacy battle gains no controller state: commandUnit only reads unless the taker creates it', () => {
  const r = {};
  load(r, 'battle/modules/13a-tactical-controller.js');
  const TC = r.BattleTacticalController,
    sim = { time: 0, factions: { us: { squads: [] }, ge: { squads: [] } } };
  assert.equal(TC.commandUnit(sim, 'us'), null);
  assert.equal(TC.summary(sim).battleId, undefined, 'no battle record was made');
  assert.equal(
    TC.dispatch(sim, { faction: 'us', id: '@us', members: [], commandUnit: true }, 'generalTick'),
    false
  );
  const u = TC.commandUnit(sim, 'us', true);
  assert.equal(u.id, '@us');
  assert.equal(TC.commandUnit(sim, 'us'), u, 'one unit per side');
  assert.equal(TC.controls(sim, u), false, 'and it starts legacy');
});
test('the General policy runs every Macro decision with no off flag, and 13c always takes the command unit', () => {
  const r = {};
  load(
    r,
    'battle/modules/13j-tactical-general.js',
    '?controllerReconstitution=0&controllerRecovery=0&controllerBriefs=0&controllerTransport=0'
  );
  const G = r.BattleTacticalGeneral;
  ['on', 'reconstitution', 'recovery', 'briefs', 'transport'].forEach(k =>
    assert.equal(G[k], undefined, 'Phase E E2 deleted the Macro rollback flag ' + k)
  );
  const src13j = fs.readFileSync(path.join(H.REPO, 'battle/modules/13j-tactical-general.js'), 'utf8');
  assert.doesNotMatch(src13j, /controller(?:Reconstitution|Recovery|Briefs|Transport)=/);
  const src = fs.readFileSync(path.join(H.REPO, 'battle/modules/13c-tactical-march-provider.js'), 'utf8');
  assert.match(src, /root\.BattleTacticalGeneral && TC\.commandUnit \? TC\.commandUnit\(sim, f, true\)/);
});
test('commander-ai reaches no legacy Macro decision: the General tick is the only path (Phase E E2)', () => {
  const src = fs.readFileSync(path.join(H.REPO, 'battle/commander-ai.js'), 'utf8'),
    body = src.slice(
      src.indexOf('function updateFactionCommander('),
      src.indexOf('function updateCommander(')
    );
  assert.match(body, /TC\.dispatch\(sim, unit, 'generalTick', facts\)/);
  for (const call of [
    'reconstitute(',
    'pickUpFled(',
    'runStrategicRecovery(',
    'wakeReason(',
    'reconsiderMission(',
    'considerMission('
  ])
    assert.equal(body.includes(call), false, 'legacy Macro call left in updateFactionCommander: ' + call);
});
test('13c takes the command units back on a battle restart, before the first General tick', () => {
  const r = {},
    systems = {};
  r.BattleModules = { registerSystem: (id, h) => (systems[id] = h) };
  r.BattleTacticalCapabilityContract = C;
  r.BattleTacticalContactSkills = {};
  const q = '?tacticalController=new';
  load(r, 'battle/modules/13a-tactical-controller.js', q);
  load(r, 'battle/modules/13b-tactical-owner-adapters.js', q);
  load(r, 'battle/modules/13j-tactical-general.js', q);
  load(r, 'battle/modules/13c-tactical-march-provider.js', q);
  const TC = r.BattleTacticalController,
    hooks = systems['tactical-march-provider'],
    sim = { time: 0, factions: { us: { squads: [] }, ge: { squads: [] } } },
    owned = () => ['us', 'ge'].every(f => TC.commandUnit(sim, f) && TC.controls(sim, TC.commandUnit(sim, f)));
  hooks.onBattleStart(sim);
  assert.ok(owned(), 'taken at battle start');
  TC.beforeRestart(sim);
  assert.equal(owned(), false, 'a restart drops the command units');
  assert.equal(typeof hooks.onBattleRestart, 'function');
  hooks.onBattleRestart(sim);
  assert.ok(owned(), 'taken again before the first commander tick after the restart');
});
console.log(n + ' tactical General checks passed');
