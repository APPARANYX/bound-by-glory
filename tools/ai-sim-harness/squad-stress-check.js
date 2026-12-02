#!/usr/bin/env node
'use strict';
/* The Squad Leader reads its men's stress for local execution (module 16 `fireAndMovement`, `?slStress=pick,hold,review`,
   all three on by default, `0`/`off` none; `1`/`all` is all three, a list exactly those named). This file pins:

     - the flag parse (`pick` and `hold` steered the Squad Leader's own bound rotation, deleted in Phase E E1);
     - `review`: a squad on a hold/support/regroup brief whose mean stays at or over `reviewAt` (1/3) for `reviewAfter`
       (10 s) of contact with `reviewMin` (3) living men asks for a doctrine review, once per brief; not sooner, not with
       fewer men, not on an attack brief, not after the mean dips (the clock starts again), not with the flag off;
     - module 17's accessors read stress only through the `lead` lever (`?mind=0`, `observe` or a list without `lead`
       read calm men).

   Engagement's contact report is scripted, as in coa-check.js; module 16 is loaded from its shipping source with a stub
   `location` and fire control off (its hold is a different decision with its own check). Stress is read through a
   stub with module 17's contract (the movers' mean, the squad roll-up); the real accessors are tested at the end. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness');
const { loadSquadPlan } = require('./squad-plan-fixture');
const SEED = +(process.env.HARNESS_SEED || 12345);
const log = console.log;
console.log = (...a) => (typeof a[0] === 'string' && a[0][0] === '[' ? undefined : log(...a));
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
const TEAMS = ['alpha', 'bravo', 'charlie'];

function world(flags) {
  H.resetIds();
  /* The squad is a controlled one (Phase E E1): stress review runs for it; bounds are the controller's. */
  const r = H.bootstrap({ modules: false, ownedSquads: true }),
    events = [],
    sent = [];
  r.BattleModules = {
    registerSystem() {},
    registerUnitType() {},
    registerObjectiveType() {},
    runHook() {},
    unitsFor() {
      return [];
    }
  };
  r.BattleCommanderDoctrine = {
    policyFor() {
      return { cohesionRadius: 34, captainlessCohesion: 26 };
    }
  };
  r.BattleTelemetry = {
    record(type, data) {
      events.push({ type, data });
    }
  };
  r.BattleSoldierMind = {
    teamStress(men) {
      return men.length ? men.reduce((a, s) => a + (s.mind ? s.mind.stress : 0), 0) / men.length : 0;
    },
    leadStress(sq) {
      return sq && sq.mind ? sq.mind.mean || 0 : 0;
    }
  };
  const search = '?fireControl=0' + (flags == null ? '' : '&' + flags);
  loadSquadPlan(r, {
    withFireAndMovement: true,
    stabilityConsole: { log() {}, warn() {} },
    stabilityLocation: { search }
  });
  const b = H.makeBattle(r, { seed: SEED }),
    w = {
      r,
      b,
      S: r.BattleSquadStability,
      events,
      sent,
      made: 0,
      report: { inContact: false, effective: 6, pinned: 0 }
    };
  r.BattleEngagement.updateSquad = function (sq) {
    const was = !!sq.inContact;
    sq.inContact = w.report.inContact;
    return {
      contactStarted: sq.inContact && !was,
      effective: w.report.effective,
      pinned: w.report.pinned,
      fireSupport: sq.members.filter(s => !s.dead)
    };
  };
  const order = r.BattleEngagement.orderBound;
  r.BattleEngagement.orderBound = function (movers) {
    sent.push(movers[0]._fireteamKey);
    return order.apply(this, arguments);
  };
  return w;
}
/* A ten-man squad in fireteams alpha/bravo/charlie (member i in TEAMS[i % 3]), each team's men at `stress[team]`. */
function squad(w, stress, opts) {
  opts = opts || {};
  const sq = H.addSquad(w.r, w.b, {
    id: 'us-' + w.made++,
    faction: 'us',
    x: 0,
    z: 0,
    objective: { x: 0, z: 100 }
  });
  sq.members.forEach((s, i) => {
    s._fireteamKey = TEAMS[i % 3];
    s.mind = { stress: (stress && stress[s._fireteamKey]) || 0 };
  });
  for (let i = 0; i < (opts.dead || 0); i++) sq.members[9 - i].dead = true;
  sq.mind = { mean: opts.mean || 0, n: 10 };
  w.S.initialPhase(sq, opts.phase || 'assault');
  return sq;
}
function tick(w, sq, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 0.15) {
    w.b.time += 0.15;
    w.S.fireAndMovement(sq, w.b);
  }
}
function fight(w, sq, seconds) {
  w.report.inContact = true;
  tick(w, sq, seconds);
}
const of = (w, type) => w.events.filter(e => e.type === type);

test('the flag: all three by default, 0/off none, 1/all/on all three, a list exactly those named', () => {
  const S = world('').S;
  assert.deepEqual(S.slStress(), { pick: true, hold: true, review: true }, 'absent');
  const p = q => Object.keys(S.parseSlStress(q)).sort();
  assert.deepEqual(p(''), ['hold', 'pick', 'review']);
  assert.deepEqual(p('?slStress='), ['hold', 'pick', 'review']);
  assert.deepEqual(p('?slStress=0'), []);
  assert.deepEqual(p('?slStress=off'), []);
  assert.deepEqual(p('?slStress=bogus'), []);
  assert.deepEqual(p('?slStress=1'), ['hold', 'pick', 'review']);
  assert.deepEqual(p('?slStress=all'), ['hold', 'pick', 'review']);
  assert.deepEqual(p('?slStress=pick'), ['pick']);
  assert.deepEqual(p('?x=1&slStress=hold,review'), ['hold', 'review']);
  assert.deepEqual(world('slStress=pick,hold').S.slStress(), { pick: true, hold: true });
  assert.equal(S.tuning.lead.holdAt, 0.3);
  assert.ok(Math.abs(S.tuning.lead.reviewAt - 1 / 3) < 1e-12);
});

/* The off, pick and hold cases tested the Squad Leader's own bound rotation, deleted in Phase E E1; the
   controller's covered bounds (13e) read the course of action instead (covered-bounds-check). */
function brief(sq, action, version) {
  sq._macroMission = {
    version: version || 1,
    intent: action,
    action,
    point: { x: 0, z: 100 },
    status: 'executing'
  };
}
const reviews = sq => (sq._macroMissionRequest && sq._macroMissionRequest.why === 'squad stress' ? 1 : 0);

test('review: shaken in contact for reviewAfter on a hold brief asks for a doctrine review, once', () => {
  let w = world('slStress=review'),
    sq = squad(w, null, { mean: 0.4, phase: 'hold' });
  brief(sq, 'hold');
  fight(w, sq, 9.5);
  assert.equal(reviews(sq), 0, 'not before reviewAfter');
  fight(w, sq, 1);
  assert.equal(reviews(sq), 1);
  assert.equal(sq._macroMissionRequest.reason, 'doctrine-review');
  const at = sq._macroMissionRequest.at;
  fight(w, sq, 20);
  assert.equal(sq._macroMissionRequest.at, at, 'once per brief');
  assert.equal(of(w, 'decision-captain-request').length, 1);
  /* a dip restarts the clock */
  w = world('slStress=review');
  sq = squad(w, null, { mean: 0.4, phase: 'hold' });
  brief(sq, 'support');
  fight(w, sq, 6);
  sq.mind.mean = 0.2;
  fight(w, sq, 1);
  sq.mind.mean = 0.4;
  fight(w, sq, 6);
  assert.equal(reviews(sq), 0, 'the clock started again');
  fight(w, sq, 5);
  assert.equal(reviews(sq), 1);
});

test('review: not with fewer than reviewMin living men, not on an attack brief, not out of contact, not with the flag off', () => {
  const run = (flags, opts, action, inContact) => {
    const w = world(flags),
      sq = squad(w, null, Object.assign({ mean: 0.5, phase: 'hold' }, opts));
    brief(sq, action);
    w.report.inContact = inContact;
    tick(w, sq, 30);
    return reviews(sq);
  };
  assert.equal(run('slStress=review', {}, 'hold', true), 1, 'the control');
  assert.equal(run('slStress=review', { dead: 8 }, 'hold', true), 0, 'two living men');
  assert.equal(run('slStress=review', { dead: 7 }, 'hold', true), 1, 'three');
  assert.equal(run('slStress=review', {}, 'attack', true), 0, 'attack brief');
  assert.equal(run('slStress=review', {}, 'hold', false), 0, 'out of contact');
  assert.equal(run('slStress=pick,hold', {}, 'hold', true), 0, 'review not named');
  assert.equal(run('slStress=0', {}, 'hold', true), 0, 'flag off');
  assert.equal(run(null, {}, 'hold', true), 1, 'on by default');
});

test("module 17's accessors read stress through the lead lever only", () => {
  const men = [{ mind: { stress: 0.2 } }, { mind: { stress: 0.6 } }, {}],
    sq = { mind: { mean: 0.45 } };
  const read = mode => {
    const r = H.bootstrap();
    r.BattleSoldierMind.configure(mode);
    return [r.BattleSoldierMind.teamStress(men), r.BattleSoldierMind.leadStress(sq)];
  };
  const on = read('');
  assert.ok(Math.abs(on[0] - 0.8 / 3) < 1e-12, 'the movers mean, a man with no mind is calm');
  assert.equal(on[1], 0.45);
  assert.deepEqual(read('?mind=lead'), on);
  for (const m of ['?mind=0', '?mind=observe', '?mind=react,aim,hesitate,shock,morale,act'])
    assert.deepEqual(read(m), [0, 0], m);
  const r = H.bootstrap();
  assert.equal(r.BattleSoldierMind.teamStress([]), 0);
  assert.equal(r.BattleSoldierMind.teamStress(null), 0);
  assert.equal(r.BattleSoldierMind.leadStress(null), 0);
  assert.ok(r.BattleSoldierMind.LEVERS.indexOf('lead') >= 0);
});

test('review: a released no-hop stall may re-task an assault brief, once; other reasons may not', () => {
  const w = world('slStress=review'),
    sq = squad(w, null, { mean: 0.1, phase: 'assault' });
  brief(sq, 'assault');
  w.S.requestReview(w.b, sq, 'squad stress');
  assert.ok(!sq._macroMissionRequest, 'an assault brief is not reviewed for stress');
  w.S.requestReview(w.b, sq, 'stall-released:no-hop');
  assert.ok(sq._macroMissionRequest);
  assert.equal(sq._macroMissionRequest.why, 'stall-released:no-hop');
  const at = sq._macroMissionRequest.at;
  w.S.requestReview(w.b, sq, 'stall-released:no-hop');
  assert.equal(sq._macroMissionRequest.at, at, 'once per brief');
});

console.log(n + ' squad-stress checks passed');
