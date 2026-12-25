// The generals' axis ledger (axisLedger, #905 8048023265; off by default). Headless battles, as the momentum
// census ran them (createBattle defaults, 600 s cap):
// 1. off (the default, or axisLedger:false): no ledger is kept and the brief has no axes;
// 2. on, meeting seed 3 for 340 s: an axis is called culminated on cost without progress; while it is, no plan
//    is committed with it as its first step and no main-effort squad is sent to it;
// 3. on: the reserve goes in only on a named trigger (exploit, plug, the main effort on or taking its objective,
//    the enemy at an objective held, a counterattack), never "held up", "below 60%" or the 4-min backstop;
// 4. on: the brief carries each axis as the ledger has it.
// The census itself (stall windows, reinforcing failure, shifting weight) is Sonnet's; this checks the mechanism.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const cp = require('node:child_process');
const { createBattle } = require(path.join(__dirname, 'world.js'));

function run(opts, until, each) {
  const b = createBattle({ scenario: 'meeting', seed: 3, duration: 600, ...opts });
  const rt = b.rt,
    events = [];
  const trace = rt.trace.bind(rt);
  rt.trace = function (i, action, why, score) {
    if (rt.i.kind[i] === 2 && (action === 'plan' || action === 'axis' || action === 'reserve'))
      events.push({ t: rt.t, side: rt.ext[i], action, why });
    return trace(i, action, why, score);
  };
  while (!b.ended && b.time < until) {
    b.step();
    if (each) each(b);
  }
  return { b, rt, events };
}

// 1. Off: nothing of the ledger.
for (const opts of [{}, { axisLedger: false }]) {
  const { rt, events } = run(opts, 120);
  assert.equal(rt.flags.axisLedger, false);
  assert.equal(rt.ledgers, undefined, 'off: no ledger kept');
  assert.ok(!events.some(e => e.action === 'axis'), 'off: no axis events');
  for (let f = 0; f < rt.n; f++) {
    const brief =
      rt.plans && rt.plans[f] ? require(path.join(__dirname, 'tactics/force/tactics.js')).brief(rt, f) : null;
    if (brief) assert.equal(brief.axes, undefined, 'off: the brief has no axes');
  }
}
console.log('axis ledger: off by default; off, no ledger, no axis events, no axes in the brief');

// 2-4. On.
const Force = require(path.join(__dirname, 'tactics/force/tactics.js'));
let violations = [],
  briefs = 0;
const on = run({ axisLedger: true }, 340, b => {
  const rt = b.rt;
  for (let f = 0; f < rt.n; f++) {
    if (rt.i.kind[f] !== 2 || !rt.plans || !rt.plans[f]) continue;
    const br = Force.brief(rt, f);
    if (!br) continue;
    briefs++;
    assert.ok(br.axes && typeof br.axes === 'object', 'on: the brief has the axes');
    for (const o of br.orders)
      if (o.role === 'main effort' && o.objective && br.axes[o.objective] && br.axes[o.objective].culminated)
        violations.push(`${rt.t.toFixed(1)} ${br.side} ${o.squad} main effort on culminated ${o.objective}`);
    const first = br.steps[0] && br.axes[br.steps[0]];
    if (first && first.culminated && br.committedAt > first.at)
      violations.push(
        `${rt.t.toFixed(1)} ${br.side} plan ${br.plan} committed at ${br.committedAt} on culminated ${br.steps[0]}`
      );
  }
});
const culm = on.events.filter(e => e.action === 'axis' && /^culminated at /.test(e.why));
const breaks = on.events.filter(e => e.action === 'plan' && /culminated at /.test(e.why));
assert.ok(culm.length >= 1, 'on: an axis is called culminated by 340 s');
assert.ok(breaks.length >= 1, 'on: a plan broken off a culminated attack by 340 s');
assert.deepEqual(violations, [], 'on: no plan on, and no main-effort squad sent to, a culminated axis');
const reserve = on.events.filter(e => e.action === 'reserve').map(e => e.why);
for (const why of reserve)
  assert.ok(
    /^(exploit: |plug: |main effort on |main effort took |enemy at |counterattack: )/.test(why),
    'on: the reserve only on a named trigger, not "' + why + '"'
  );
console.log(
  `axis ledger: on, meeting-3 to 340 s: ${culm.length} axes culminated, ${breaks.length} plan breaks off them ` +
    `(${breaks.map(e => `${e.t.toFixed(0)} s ${e.side} ${e.why}`).join('; ')}); reserve in on ${reserve.join(', ') || 'none'}; ` +
    `${briefs} briefs checked`
);
// The held-out runner must not pass without running its battles.
{
  const runner = path.join(
    __dirname,
    '..',
    'scripts',
    'braid-handoff',
    'census',
    'generals',
    'momentum-heldout.cjs'
  );
  const r = cp.spawnSync(process.execPath, [runner, '--jobs', '0'], { encoding: 'utf8', timeout: 20000 });
  assert.notEqual(r.status, 0, '--jobs 0 runs no battles');
  assert.ok(/positive/.test(r.stderr), 'and says why');
}
console.log('axis-ledger-check: ok');
