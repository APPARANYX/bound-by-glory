'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBattle } = require('./world.js');
const source = fs.readFileSync(require.resolve('./lab.js'), 'utf8');
const scenarios = vm.runInNewContext(source.match(/var SCENARIOS = [\s\S]*?\n  };/)[0] + '\nSCENARIOS');
function options(scenario, mode) {
  const keys = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs'];
  const flags = keys.map(k => 'strongpoint' + k + '=1');
  flags.push('g5Opportunity=1');
  if (mode != null) flags.push('airRecon=' + mode);
  const page = {
    location: { search: '?' + flags.join('&') },
    PLAYER_CONE: true,
    TRUE_FLIGHT: true,
    DOCTRINES: { balanced: { doctrine: null } },
    el: k => ({ value: k === 'doctrine' ? 'balanced' : k === 'scenario' ? scenario : '', checked: false }),
    scenario: () => scenarios[scenario],
    seed: () => 4,
    BraidWorld: { createBattle: m => ({ opts: m }) }
  };
  const fn = source.match(/function makeBattle\(which, comparing\)[\s\S]*?\n  }/)[0];
  return JSON.parse(JSON.stringify(vm.runInNewContext(fn + '\nmakeBattle("A").opts;', page)));
}
const make = (mode = 1, extra = {}) => createBattle({ ...options('twin-valleys', mode), ...extra });
const hq = (b, side = 'us') => b.rt.idOf(side + '-hq');
const brief = (b, side) => b.tactics.brief(b.rt, hq(b, side));
function observe() {
  const b = make();
  assert.equal(b.rt.flags.airRecon, true);
  const sides = ['us', 'ge'];
  const spent = [0, 0];
  const reports = new Set();
  const decisions = new Set();
  for (let i = 0; i < 2400 && !b.ended; i++) {
    b.step();
    const accounts = b.stats.supportPoints;
    for (const [j, side] of sides.entries()) {
      const a = accounts[j];
      if ((a.purchases.recon || 0) > spent[j]) {
        spent[j]++;
        console.log('Purchase', side, b.time, a.points, a.cooldown);
      }
      const reading = b.rt.adapter.reconReport(hq(b, side));
      if (!reading) continue;
      const key = side + '/' + reading.observedAt;
      if (!reports.has(key) && brief(b, side).recon) {
        reports.add(key);
        console.log('Brief', side, b.time, reading);
      }
      const p = b.rt.plans[hq(b, side)];
      if (p.courseChoice?.opportunity?.reconAtDecision) decisions.add(side + '/' + p.committedAt);
    }
  }
  console.log({
    scenario: 'twin-valleys',
    seed: 4,
    time: b.time,
    spent,
    reports: reports.size,
    decisions: decisions.size
  });
}
if (process.argv.includes('--observe')) {
  observe();
  process.exit(0);
}

// Exercise the shipping HQ and account. Keep the battle small for CI.
const small = { squads: 2, enemySquads: 2, perSquad: 4, armor: 0, trucks: 0, aaSites: false };
function setup(mode, extra = {}) {
  const b = createBattle({ ...options('twin-valleys', mode), ...small, ...extra });
  for (let i = 0; i < 12; i++) b.step();
  return b;
}
const off = setup(0);
const omitted = setup(null);
for (const b of [off, omitted, setup(1, { supportPoints: false }), setup(1, { airGeneral: false })]) {
  assert(!b.rt.flags.airRecon);
  assert(!b.rt.adapter.reconReport);
  assert(!brief(b).recon);
}
const state = b =>
  JSON.stringify([b.summary(), b.stats.supportPoints, brief(b), brief(b, 'ge'), b.rt.orders]);
assert.equal(state(off), state(omitted));
const b = setup(1);
const rt = b.rt;
const us = hq(b);
const ge = hq(b, 'ge');
const account = () => b.stats.supportPoints[0];
const point = id => b.objectives.find(o => o.id === id);
const read = () => rt.adapter.reconReport(us);
const decide = () => rt.adapter.considerAir(us);
const fix = (o, src = rt.t) => ({ x: o.x, z: o.z, src, t: src });
assert(rt.flags.airRecon);
assert.equal(state(b), state(off));
assert.equal(decide(), false);
assert.equal(rt.adapter.considerAir(rt.idOf('us-s0')), false);
const a = point('A'),
  target = point('B');
rt.reports[us] = { 'us-s0': fix(a) };
const need = () => b.tactics.reconNeed(rt, us);
assert.equal(need(), 'B');
rt.reports[us]['us-s0'].x += a.r + 25;
assert.equal(need(), null, 'a distant opening fix alone cannot spend');
rt.reports[us]['us-s0'] = fix(a);
rt.reports[us]['us-s1'] = fix(target);
assert.notEqual(need(), 'B', 'ground already covers B');
delete rt.reports[us]['us-s1'];
rt.ledgers[us].barrage = { end: rt.t + 3 };
assert.equal(decide(), false);
delete rt.ledgers[us].barrage;
assert.equal(account().points, 80);
const hidden = b.fightingList(1)[0];
hidden.x = target.x;
hidden.z = target.z;
for (const w of b.fightingList(0)) w.visible.clear();
const flights = b.stats.airSupport;
const at = rt.t;
assert.equal(decide(), true);
assert.equal(decide(), false);
assert.deepEqual(b.stats.airSupport, { ...flights, budget: [70, 80] });
assert.deepEqual(account().purchases, { recon: 1 });
assert.deepEqual(account().cooldown, { recon: 120 });
assert.equal(account().points, 70);
assert.equal(b.stats.supportPoints[1].points, 80);
assert.equal(read(), null);
target.owner = 'ge';
rt.t = at + 4.9;
assert.equal(read(), null);
assert.equal(brief(b).recon, undefined);
rt.t = at + 5;
const expected = { axis: 'B', owner: 'neutral', activity: 'unknown', observedAt: at, confidence: 1 - 5 / 60 };
assert.deepEqual(read(), expected);
assert.deepEqual(brief(b).recon, expected);
assert.equal(rt.adapter.reconReport(ge), null);
assert.equal(rt.adapter.reconReport(rt.idOf('us-s0')), null);
assert.equal(brief(b, 'ge').recon, undefined);
read().owner = 'us';
assert.deepEqual(read(), expected);
const fields = {};
const ui = { el: id => (fields[id] ??= { classList: { toggle() {}, contains: () => true } }), row: () => '' };
vm.runInNewContext(
  source.slice(source.indexOf('var briefSide ='), source.indexOf('function objectiveText(')),
  ui
);
ui.renderBrief(b);
assert.match(fields.brief.innerHTML, /Air recon.*B at .*flag neutral.*activity unknown.*92%/);
ui.briefSide = 1;
ui.renderBrief(b);
assert.doesNotMatch(fields.brief.innerHTML, /Air recon/);
console.log('Demand, authorization, pending support, charge, frozen report, fog and both Lab briefs passed.');

// Probe the existing scorer and G5g observer without adding another callable gameplay path.
const context = { BraidTacticsCore: require('./tactics/core/tactics.js') };
const code = fs.readFileSync(require.resolve('./tactics/force/tactics.js'), 'utf8');
vm.runInNewContext(
  code.replace('table: force,', 'scorePlan, opposition, opportunity, table: force,'),
  context
);
const force = context.BraidTacticsForce;
const view = Object.create(rt);
view.reports = { [us]: rt.reports[us], account: () => rt.adapter.opportunityAccount(us) };
const score = () => force.scorePlan(view, us, { steps: ['B'] }, []).score;
const baseline = score();
view.reports.recon = read();
assert.equal(score(), baseline);
view.reports.recon.owner = 'ge';
assert(score() < baseline, 'an unexpected opposing flag adds caution');
view.reports.recon.owner = 'neutral';
view.reports.recon.activity = 'observed';
const diff = baseline - score();
assert(Math.abs(diff - 0.5 * expected.confidence) < 1e-9);
assert.equal(force.opposition(view, us, target), null);
const review = force.opportunity(
  view,
  us,
  {},
  { candidates: [{ plan: 'direct', axis: 'B', legal: true }] },
  [],
  0
);
assert.equal(review.reason, 'Main opposition unknown');
assert.equal(review.reconAtDecision.activity, 'observed');
assert.equal(review.captureProbability, null);
assert.equal(review.retentionProbability, null);
rt.reports[us]['us-s1'] = fix(target);
assert.equal(brief(b).recon, undefined);
assert.equal(score(), baseline);
delete rt.reports[us]['us-s1'];
rt.t = at + 30;
assert.equal(read().confidence, 0.5);
rt.t = at + 60;
assert.equal(read(), null);
assert.equal(brief(b).recon, undefined);
rt.reset(4);
b.tactics.prepare(rt);
rt.t = at + 6;
assert.equal(read(), null);
assert.equal(account().points, 80);
assert.deepEqual(account().cooldown, {});
console.log(
  'Bounded caution, unchanged unknown opposition, G5g veto, ground priority, fading, expiry and reset passed.'
);

const visible = setup(1);
const v = visible.rt,
  h = hq(visible);
const marker = visible.objectives.find(o => o.id === 'B');
v.reports[h] = {
  'us-s0': fix(
    visible.objectives.find(o => o.id === 'A'),
    v.t
  )
};
const avatar = visible.fightingList(1)[0];
avatar.x = marker.x;
avatar.z = marker.z;
visible.fightingList(0)[0].visible.add(avatar.idx);
assert(v.adapter.considerAir(h));
v.t += 5;
assert.equal(v.adapter.reconReport(h).activity, 'observed');
assert.equal(v.adapter.reconReport(h).axis, 'B');
v.reset(4);
v.t = 7;
assert.equal(v.adapter.reconReport(h), null);
console.log('Visible activity is coarse. Opt-out and omitted settings matched.');

// Isolate the actual account to exercise exact clock boundaries without a long battle in CI.
const world = fs.readFileSync(require.resolve('./world.js'), 'utf8');
const accountSource = world.match(/function createSupport\(\) \{[\s\S]*?\n      }/)[0];
const clock = {
  rt: { flags: { airRecon: true }, epoch: 1 },
  stats: {},
  opts: {},
  time: 177.6,
  incomePeriod: 20,
  reinforce: null,
  objectives: []
};
const bank = vm.runInNewContext(accountSource + '\ncreateSupport()', clock);
assert(bank.pay(0, 'recon'));
assert.equal(clock.stats.supportPoints[0].cooldown.recon, 120);
assert(bank.available(0, 'truck'));
assert(bank.available(1, 'recon'));
clock.time = 297.599999;
assert(!bank.pay(0, 'recon'));
clock.time = 297.6;
assert(bank.pay(0, 'recon'));
assert.equal(bank.balance(0), 60);
clock.time += 120;
for (let i = 0; i < 6; i++) assert(bank.pay(0, 'truck'));
assert(!bank.pay(0, 'recon'));
assert.equal(bank.balance(0), 0);
assert.equal(clock.stats.supportPoints[0].purchases.recon, 2);
console.log('Exact 120 second boundary, independent spending and insufficient balance passed.');
