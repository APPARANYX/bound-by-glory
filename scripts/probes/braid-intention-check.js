#!/usr/bin/env node
/* Offline fixtures for the #905 force intention layer (flag intention):
 * a plan committed before the battle on beliefs only, a main effort of
 * named squads, a reserve held for a named trigger, re-planning only when
 * beliefs break the plan, and the brief. Run:
 * node scripts/probes/braid-intention-check.js
 * The force's one action is called on its own context; sitreps and
 * objective beliefs are written by hand. No browser, CI or benchmark.
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
const W = require(path.join(root, 'braid', 'world.js'));
const Tactics = require(path.join(root, 'braid', 'tactics.js'));
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const allocate = Tactics.tables[2][0];
function battle(scenario, opts) {
  return W.createBattle(
    Object.assign(
      { seed: 7, scenario: scenario || 'meeting', duration: 600, squads: 5, enemySquads: 5 },
      opts
    )
  );
}
function forceOf(b, side) {
  for (let i = 0; i < b.rt.n; i++) if (b.rt.i.kind[i] === 2 && b.rt.i.side[i] === side) return i;
  return -1;
}
function think(b, force) {
  allocate.run(Tactics.context(b.rt, force));
  return Tactics.brief(b.rt, force);
}
function sitrep(b, force, sq, extra) {
  const rt = b.rt;
  if (!rt.reports[force]) rt.reports[force] = Object.create(null);
  rt.reports[force][rt.ext[sq]] = Object.assign(
    {
      t: rt.t,
      x: rt.f.x[sq],
      z: rt.f.z[sq],
      strength: 1,
      stress: 0,
      contact: null,
      objective: null,
      status: 'advance',
      culminated: null
    },
    extra
  );
}

check('before the battle each general has committed a plan: the brief shows it', () => {
  const b = battle('meeting');
  const us = Tactics.brief(b.rt, forceOf(b, 0)),
    ge = Tactics.brief(b.rt, forceOf(b, 1));
  assert.equal(us.plan, 'direct', 'meeting, nothing known: straight for B');
  assert.deepEqual(us.steps, ['B']);
  assert.equal(us.main, 'B', 'B is the main objective (priority 1.35)');
  assert.equal(us.reserve, 'us-s3');
  assert.equal(us.reserveOut, false, 'the reserve is held');
  assert.equal(
    us.orders.filter(o => o.role === 'main effort').length,
    3,
    'main effort: 3 of the 4 squads not in reserve'
  );
  assert.ok(
    us.considered.length === 3 && us.considered[0].id === 'direct',
    'three plans weighed, direct first'
  );
  assert.equal(ge.plan, 'direct');
  const d = Tactics.brief(battle('defense').rt, forceOf(battle('defense'), 1));
  assert.equal(d.plan, 'hold', 'defense: GE believes it holds A, B and C');
  assert.equal(d.trigger, 'attacked', 'its reserve waits for the enemy at an objective it holds');
});

check('intention:false: no plan, no brief (objective allocation only)', () => {
  const b = battle('meeting', { intention: false });
  assert.equal(Tactics.brief(b.rt, forceOf(b, 0)), null);
  assert.equal(b.rt.plans.length, 0);
});

check('beliefs only: the true owner does not move the plan, a report does', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  b.rt.objectives.get('B').owner = 'us';
  b.rt.plans = [];
  assert.equal(think(b, us).plan, 'direct', 'B ours in truth, unknown to him: still direct');
  b.rt.objBelief[us] = Object.create(null);
  b.rt.objBelief[us].B = { owner: 'us', t: 0 };
  b.rt.plans = [];
  const br = think(b, us);
  assert.ok(
    ['hold', 'take-A', 'take-C'].indexOf(br.plan) >= 0,
    'B reported ours: hold it or take another (' + br.plan + ')'
  );
});

check(
  'the committed plan holds while beliefs do not break it; much stronger than believed breaks it after 30 s',
  () => {
    const twoAtB = (b, us, t) => {
      const kids = b.rt.children[us];
      b.rt.t = t;
      sitrep(b, us, kids[0], { contact: { x: 250, z: 230, conf: 0.9 } });
      sitrep(b, us, kids[1], { contact: { x: 250, z: 270, conf: 0.9 } });
    };
    let b = battle('meeting'),
      us = forceOf(b, 0);
    const first = think(b, us);
    b.rt.t = 40;
    sitrep(b, us, b.rt.children[us][0], { contact: { x: 250, z: 240, conf: 0.6 } });
    let br = think(b, us);
    assert.equal(br.rev, first.rev, 'one enemy at B, 0.6: no re-brief');
    b = battle('meeting');
    us = forceOf(b, 0);
    think(b, us);
    twoAtB(b, us, 10);
    assert.equal(think(b, us).rev, 1, 'two enemies at B at 10 s: not yet (30 s hold)');
    twoAtB(b, us, 40);
    br = think(b, us);
    assert.equal(br.why, 'stronger than believed at B');
    // The plan in hand has 0.15 over the same plan weighed fresh on the same beliefs.
    const kept = br.considered.find(p => p.kept);
    assert.ok(kept, 'the plan in hand is marked kept');
    b.rt.plans[us] = null;
    const fresh = think(b, us).considered.find(p => p.id === kept.id);
    assert.ok(
      Math.abs(kept.score - fresh.score - 0.15) < 0.002,
      'kept ' + kept.score + ' vs fresh ' + fresh.score
    );
  }
);

check('two squads reporting one enemy count him once', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0),
    kids = b.rt.children[us];
  think(b, us);
  b.rt.t = 40;
  sitrep(b, us, kids[0], { contact: { x: 250, z: 240, conf: 0.6 } });
  sitrep(b, us, kids[1], { contact: { x: 255, z: 243, conf: 0.8 } });
  assert.equal(
    think(b, us).rev,
    1,
    'the same man reported twice (0.8) does not make the enemy at B much stronger'
  );
  b.rt.plans[us] = null; // weigh again on these beliefs
  const direct = think(b, us).considered.find(p => p.id === 'direct');
  assert.equal(direct.terms[0].threat, -(0.55 * 0.8).toFixed(2), 'enemy at B counted once, at 0.8');
});

check('the main effort culminated at B: he plans again, and the trace keeps the plans that lost', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  let br = think(b, us);
  const eff = b.rt.plans[us].effort;
  b.rt.t = 50;
  sitrep(b, us, eff[0], { culminated: { obj: 'B', t: 49 }, contact: { x: 250, z: 240, conf: 0.9 } });
  br = think(b, us);
  assert.equal(br.why, 'main effort culminated at B');
  assert.ok(/-first$/.test(br.plan), 'a flank first now (' + br.plan + ')');
  const direct = br.considered.find(p => p.id === 'direct');
  assert.ok(direct && direct.terms[0].culminated < 0, 'direct is weighed, and loses on the culmination');
  assert.ok(
    b.rt.traces.some(t => t.action === 'plan' && /culminated/.test(t.why)),
    'traced'
  );
});

check('the reserve waits for its named trigger, then joins the main effort', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  let br = think(b, us);
  assert.equal(
    br.trigger,
    'onFirst',
    'direct: the reserve goes in when the main effort is on B or down to 60%'
  );
  b.rt.t = 60;
  // Contact everywhere is not the trigger (the old rule released it on any contact).
  b.rt.plans[us].effort.forEach(j =>
    sitrep(b, us, j, { contact: { x: 250, z: 200, conf: 0.3 }, strength: 0.8 })
  );
  br = think(b, us);
  assert.equal(br.reserveOut, false, 'held at 0.8 strength in contact');
  b.rt.plans[us].effort.forEach(j =>
    sitrep(b, us, j, { contact: { x: 250, z: 200, conf: 0.3 }, strength: 0.55 })
  );
  br = think(b, us);
  assert.equal(br.reserveOut, true, 'released below 60%');
  assert.equal(br.reserveWhy.why, 'main effort below 60%');
  assert.ok(
    br.orders.find(o => o.squad === 'us-s3').role === 'main effort',
    'the reserve joins the main effort'
  );
});

check('the reserve reinforces a main effort held up in contact (60 s without 15 m toward B)', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  think(b, us);
  const P = b.rt.plans[us],
    at = (t, z) => {
      b.rt.t = t;
      P.effort.forEach(j =>
        sitrep(b, us, j, { x: 250, z: z, contact: { x: 250, z: 200, conf: 0.4 }, strength: 0.9 })
      );
      return think(b, us);
    };
  assert.equal(at(20, 120).reserveOut, false);
  assert.equal(at(70, 128).reserveOut, false, '50 s, 8 m: not yet');
  assert.equal(at(80, 132).reserveOut, false, '12 m in all: the clock is still from 20 s');
  const br = at(85, 133);
  assert.equal(br.reserveOut, true, 'held up 65 s');
  assert.ok(/held up/.test(br.reserveWhy.why), br.reserveWhy.why);
  const b2 = battle('meeting'),
    us2 = forceOf(b2, 0);
  think(b2, us2);
  const P2 = b2.rt.plans[us2];
  [20, 50, 80, 110].forEach((t, k) => {
    b2.rt.t = t;
    P2.effort.forEach(j =>
      sitrep(b2, us2, j, { x: 250, z: 100 + 20 * k, contact: { x: 250, z: 200, conf: 0.4 } })
    );
    think(b2, us2);
  });
  assert.equal(Tactics.brief(b2.rt, us2).reserveOut, false, '20 m every 30 s: not held up');
});

check('held up counts contact time only: 100 s quiet, then 60 s of contact before the reserve goes', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  think(b, us);
  const P = b.rt.plans[us],
    at = (t, contact) => {
      b.rt.t = t;
      P.effort.forEach(j =>
        sitrep(b, us, j, {
          x: 250,
          z: 120,
          contact: contact ? { x: 250, z: 200, conf: 0.4 } : null,
          strength: 0.9
        })
      );
      return think(b, us).reserveOut;
    };
  assert.equal(at(0, false), false);
  assert.equal(at(100, false), false, '100 s out of contact');
  assert.equal(at(101, true), false, 'first contact: the clock starts now');
  assert.equal(at(161, true), false, '60 s of contact');
  assert.equal(at(162, true), true, '61 s of contact: the reserve goes');
  const b2 = battle('meeting', { contactClock: false }),
    us2 = forceOf(b2, 0);
  think(b2, us2);
  const P2 = b2.rt.plans[us2],
    at2 = (t, contact) => {
      b2.rt.t = t;
      P2.effort.forEach(j =>
        sitrep(b2, us2, j, {
          x: 250,
          z: 120,
          contact: contact ? { x: 250, z: 200, conf: 0.4 } : null,
          strength: 0.9
        })
      );
      return think(b2, us2).reserveOut;
    };
  at2(0, false);
  at2(100, false);
  assert.equal(at2(101, true), true, 'contactClock:false: the old clock, out after 1 s of contact');
});

check(
  'the reserve: the backstop at 4:00, the onFirst trigger, a reserve lost before it was committed',
  () => {
    let b = battle('meeting'),
      us = forceOf(b, 0);
    think(b, us);
    b.rt.t = 239;
    assert.equal(think(b, us).reserveOut, false, '3:59: held');
    b.rt.t = 241;
    let br = think(b, us);
    assert.equal(br.reserveOut, true);
    assert.equal(br.reserveWhy.why, 'at 4 min');
    b = battle('meeting');
    us = forceOf(b, 0);
    think(b, us);
    const P = b.rt.plans[us];
    P.id = 'A-first';
    P.steps = ['A', 'B'];
    P.focus = 'A';
    P.trigger = 'onFirst';
    b.rt.t = 60;
    assert.equal(think(b, us).reserveOut, false, 'main effort short of A: held');
    sitrep(b, us, P.effort[0], { x: 125, z: 245 });
    br = think(b, us);
    assert.equal(br.reserveOut, true);
    assert.equal(br.reserveWhy.why, 'main effort on A');
    b = battle('meeting');
    us = forceOf(b, 0);
    think(b, us);
    b.rt.i.alive[b.rt.plans[us].reserve] = 0;
    b.rt.plans[us].effort.forEach(j => sitrep(b, us, j, { strength: 0.5 }));
    b.rt.t = 60;
    br = think(b, us);
    assert.equal(br.reserveAlive, false);
    assert.equal(br.reserveOut, false, 'nothing to release');
  }
);

check(
  'the main effort drops a squad spent (under 30%) or culminated on its objective, and does not take it back',
  () => {
    const b = battle('meeting'),
      us = forceOf(b, 0);
    think(b, us);
    const P = b.rt.plans[us],
      [spent, culm] = P.effort;
    b.rt.t = 20;
    sitrep(b, us, spent, { strength: 0.2 });
    // Culminated before this plan was made: no re-plan, but he is not sent back to B.
    sitrep(b, us, culm, { culminated: { obj: 'B', t: -1 } });
    const br = think(b, us);
    assert.equal(br.rev, 1, 'no re-plan');
    assert.ok(b.rt.plans[us].effort.indexOf(spent) < 0, 'the spent squad is out of the main effort');
    assert.ok(b.rt.plans[us].effort.indexOf(culm) < 0, 'the culminated squad is out of it');
    assert.notEqual(b.rt.plans[us].sent[culm], 'B', 'and is sent elsewhere than B');
  }
);

check('a garrison on ground lost is free again; a small force has no reserve', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  think(b, us);
  const P = b.rt.plans[us],
    g = P.effort[0];
  b.rt.objBelief[us] = Object.create(null);
  b.rt.objBelief[us].A = { owner: 'us', t: 1 };
  P.garrison[g] = 'A';
  P.effort.splice(0, 1);
  think(b, us);
  b.rt.t = 50;
  b.rt.objBelief[us].A = { owner: 'ge', t: 50 };
  const br = think(b, us);
  assert.equal(br.why, 'lost A');
  assert.equal(b.rt.plans[us].garrison[g], undefined, 'no longer holding A');
  const v = battle('village', { squads: 3, enemySquads: 3 }),
    vb = Tactics.brief(v.rt, forceOf(v, 0));
  assert.equal(vb.reserve, null);
  assert.equal(vb.orders.filter(o => o.role === 'main effort').length, 2, '2 of 3 squads');
});

check('an objective he held reported lost: he plans again, and the reserve counterattacks', () => {
  const b = battle('defense'),
    ge = forceOf(b, 1);
  think(b, ge);
  b.rt.t = 80;
  b.rt.objBelief[ge].C = { owner: 'us', t: 80 };
  const br = think(b, ge);
  assert.equal(br.why, 'lost C');
  assert.equal(br.reserveOut, true);
  assert.ok(/counterattack/.test(br.reserveWhy.why));
});

check('a step taken (believed ours): on to the next, a squad left to hold it', () => {
  const b = battle('meeting'),
    us = forceOf(b, 0);
  think(b, us);
  const P = b.rt.plans[us];
  P.id = 'A-first';
  P.steps = ['A', 'B'];
  P.step = 0;
  P.focus = 'A';
  b.rt.objBelief[us] = Object.create(null);
  b.rt.objBelief[us].A = { owner: 'us', t: 1 };
  const br = think(b, us);
  assert.equal(br.step, 1);
  assert.equal(br.focus, 'B');
  assert.equal(
    br.orders.filter(o => o.role === 'garrison' && o.objective === 'A').length,
    1,
    'one squad holds A'
  );
});

console.log(failed + ' intention contract failures');
process.exitCode = failed ? 1 : 0;
