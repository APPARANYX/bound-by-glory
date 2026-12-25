// The generals' distress relief (distressRelief with axisLedger, #905 8053018361; Ivan's Art of War framework
// 8053585893; terms predeclared in 8053625191). Off by default. Headless, defense seed 7 (5 v 5), 600 s:
// 1. off (the default, or distressRelief without axisLedger): no distress decision is taken;
// 2. on: squads in distress are pulled back or held in place, and every relief sent passes the predeclared tests:
//    C >= 1.5 (2.0 on a culminated or stalled axis), arrival no later than collapse and within 120 s;
// 3. on: no relieving squad is in the main effort when it is sent.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { createBattle } = require(path.join(__dirname, 'world.js'));

function run(opts) {
  const b = createBattle({ scenario: 'defense', seed: 7, squads: 5, enemySquads: 5, duration: 600, ...opts });
  const rt = b.rt,
    events = [],
    bad = [];
  const trace = rt.trace.bind(rt);
  rt.trace = function (i, action, why, score) {
    if (rt.i.kind[i] === 2 && action === 'distress') {
      events.push({ t: rt.t, why });
      const m =
        /^relief of \S+ by (\S+): \w+, C ([\d.]+), arrive (\d+) s, collapse (\d+) s(, stalled axis)?/.exec(
          why
        );
      if (m) {
        const P = rt.plans[i],
          h = Object.keys(P.helper || {}).find(k => rt.ext[k] === m[1]);
        if (h != null && P.effort.indexOf(+h) >= 0) bad.push('main-effort helper: ' + why);
        if (+m[2] < (m[5] ? 2 : 1.5)) bad.push('does not concentrate: ' + why);
        if (+m[3] > +m[4] || +m[3] > 120) bad.push('does not reach: ' + why);
      }
    }
    return trace(i, action, why, score);
  };
  while (!b.ended && b.time < 600) b.step();
  return { events, bad };
}

for (const opts of [{}, { distressRelief: false }, { distressRelief: true }]) {
  const { events } = run(opts);
  assert.equal(events.length, 0, 'off (' + JSON.stringify(opts) + '): no distress decision');
}
console.log('distress relief: off by default, and off without the ledger');

const on = run({ axisLedger: true, distressRelief: true });
const kinds = on.events.map(e => e.why.split(':')[0].split(' ')[0]);
assert.ok(kinds.includes('pull'), 'on: a squad pulled back');
assert.ok(kinds.includes('hold'), 'on: a squad held in place');
assert.deepEqual(on.bad, [], 'on: every relief concentrates, reaches and leaves the main effort alone');
console.log(
  `distress relief: on, defense-7 600 s: ${on.events.length} decisions (` +
    ['pull', 'hold', 'relief'].map(k => `${k} ${kinds.filter(x => x === k).length}`).join(', ') +
    '); every relief passed the predeclared tests'
);
console.log('distress-relief-check: ok');
