/* The generals' brief with the simulation in a worker (?simWorker=1): the plans live in the worker's battle, so
 * the brief the Lab draws must be the one that battle has now, not the one its own copy started with.
 * Runs sim-worker.js and the Lab's own receiving code, with a structured clone between them as postMessage makes.
 *   node braid/sim-worker-check.cjs */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const World = require('./world.js');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const lab = read('lab.js');
const cut = (from, to) => {
  const a = lab.indexOf(from),
    b = lab.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `lab.js no longer has ${from}`);
  return lab.slice(a, b);
};

// Every option of the generals on: the brief then carries his barrage, his waves, his ledger and his missions.
const GENERALS = Object.fromEntries(
  `axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure
  shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence
  jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment
  measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective`
    .split(/\s+/)
    .map(name => [name, true])
);

function run(label, options, seconds) {
  const opts = { scenario: 'meeting', seed: 7, duration: 1200, ...options };
  let battle = null;
  const worker = vm.createContext({
    BraidWorld: { createBattle: o => (battle = World.createBattle(o)) },
    importScripts() {},
    postMessage() {},
    setTimeout,
    clearTimeout
  });
  worker.self = worker;
  vm.runInContext(read('sim-worker.js'), worker);
  worker.onmessage({ data: { cmd: 'init', scripts: [], opts } });
  assert.ok(battle, 'the worker made no battle');

  const page = vm.createContext({});
  vm.runInContext(
    cut('function briefOf(', 'function renderBrief(') +
      cut('function setArr(', "// The worker's battle A, this"),
    page
  );
  const copy = World.createBattle(opts),
    hqs = [...battle.rt.plans.keys()].filter(hq => battle.rt.plans[hq]),
    first = hqs.map(hq => page.briefOf(copy, hq).rev);
  assert.equal(hqs.length, 2);

  let sent = 0,
    ticks = 0;
  const same = when => {
    for (const hq of hqs) {
      const now = structuredClone(battle.tactics.brief(battle.rt, hq)),
        shown = structuredClone(page.briefOf(copy, hq));
      now.t = shown.t = 0; // a brief is not sent again for its clock alone
      assert.deepEqual(shown, now, `${label}: the brief shown at ${when} s is not the general's`);
    }
  };
  while (battle.time < seconds && !battle.ended) {
    battle.step();
    ticks++;
    const snap = structuredClone(worker.snapshot());
    sent += Object.keys(snap.briefs).length;
    page.simApply(copy, snap);
    if (ticks % 50 === 0) same(battle.time.toFixed(1));
  }
  same('the end');
  // His artillery line: a barrage on his books is on the page a tick later.
  if (options.recoveryBarrage) {
    const barrage = { axis: 'B', at: battle.time, end: battle.time + 20 };
    battle.rt.ledgers[hqs[0]].barrage = barrage;
    page.simApply(copy, structuredClone(worker.snapshot()));
    assert.deepEqual(structuredClone(page.briefOf(copy, hqs[0]).barrage), barrage);
  }
  hqs.forEach((hq, k) => assert.ok(page.briefOf(copy, hq).rev > first[k], `${label}: no new plan to show`));
  assert.ok(sent < ticks, `${label}: ${sent} briefs sent in ${ticks} ticks`);
  return { ticks, sent };
}

const shipping = run('shipping', {}, 150),
  generals = run('generals', GENERALS, 150);
console.log('ok: the Lab shows the plan each general has now, with the simulation in a worker', {
  shipping,
  generals
});
