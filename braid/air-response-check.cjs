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
  flags.push('g5Opportunity=1', 'airRecon=1');
  if (mode != null) flags.push('airResponse=' + mode);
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

function observe(mode) {
  const b = createBattle(options('twin-valleys', mode));
  const seen = new Set();
  const events = [];
  const ids = ['us', 'ge'].map(side => b.rt.idOf(side + '-hq'));
  for (let tick = 0; tick < 3600 && !b.ended; tick++) {
    b.step();
    for (const id of ids) {
      const m = b.rt.ledgers?.[id]?.air;
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      const entry = [m.side, m.at, m.axis.id, m.response || 'focus', m.kind, m.status];
      events.push(entry);
      console.log(...entry);
    }
  }
  console.log('Twin Valleys 4', {
    mode,
    time: b.time,
    requests: events.length,
    purchases: b.stats.supportPoints.map(r => r.purchases)
  });
}
if (process.argv.includes('--observe')) {
  observe(process.argv.includes('--off') ? 0 : 1);
  process.exit(0);
}

// Controlled Meeting 4 state, delivered by the same receiver as air-hq-check.
// Let World own the real timer, receipt and payment. Drive only the decision
// pulses here so unrelated purchases cannot interfere with the expiry test.
function fixture(extra = {}) {
  const b = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 2,
    enemySquads: 2,
    perSquad: 4,
    axisLedger: true,
    ownForceReports: true,
    evidenceAge: true,
    airSupport: true,
    airGeneral: true,
    airBombing: true,
    airStrafe: true,
    airBearing: true,
    airBattery: true,
    supportPoints: true,
    airResponse: true,
    ...extra
  });
  const { rt } = b;
  const consider = rt.adapter.considerAir;
  const advance = t => {
    rt.adapter.considerAir = undefined;
    try {
      while (b.time < t && !b.ended) b.step();
    } finally {
      rt.adapter.considerAir = consider;
    }
    assert(Math.abs(b.time - t) < 1e-6);
  };
  advance(4);
  function side(name) {
    const h = rt.idOf(name + '-hq');
    const marker = rt.objectives.get('B');
    const report = ({ held = true, focus = 'A', order = 'B', contact = true, age = 2 } = {}) => {
      rt.plans[h].focus = focus;
      (rt.objBelief[h] ??= {})[marker.id] = { owner: held ? name : 'neutral', t: rt.t - 1 };
      for (const [n, from] of rt.children[h].entries()) {
        rt.deliver({
          kind: 'sitrep',
          from,
          to: h,
          data: {
            x: marker.x - 120,
            z: marker.z,
            size: 4,
            strength: 0.75,
            transit: 0,
            posture: held ? 'defend' : 'assault',
            sentAt: rt.t - 1,
            assignedAt: 1,
            order,
            contact: contact
              ? { x: marker.x + 20 * n, z: marker.z + 10 * n, conf: 0.8, observedAt: rt.t - age }
              : null
          }
        });
      }
    };
    const account = () => b.stats.supportPoints?.[name === 'us' ? 0 : 1];
    return { h, report, account, decide: () => consider(h), receipt: () => rt.ledgers?.[h]?.air };
  }
  return { b, rt, advance, side };
}

assert.equal(options('twin-valleys', 1).airResponse, true);
assert.equal(options('twin-valleys', 0).airResponse, undefined);
for (const flags of [
  { airResponse: false },
  { airResponse: undefined },
  { supportPoints: false },
  { road: 1 }
]) {
  const { side } = fixture(flags);
  const us = side('us');
  us.report();
  assert.equal(us.decide(), false);
  assert.equal(us.receipt(), undefined);
}
const defense = fixture();
for (const name of ['us', 'ge']) {
  const s = defense.side(name);
  s.report({ contact: false });
  assert.equal(s.decide(), false);
  s.report();
  assert(s.decide(), name);
  const m = s.receipt();
  assert.equal(m.status, 'scheduled');
  assert.equal(m.response, 'defend');
  assert.equal(m.axis.id, 'B');
  assert.equal(m.side, name);
  const paid = s.account();
  assert.equal(paid.cooldown[m.kind], 180);
  assert.equal(paid.purchases[m.kind], 1);
  defense.rt.plans[s.h].focus = 'C';
  s.decide();
  assert.equal(s.receipt(), m);
  assert.deepEqual(s.account(), paid);
}
console.log('Both sides supported a held B while focused on A. Replanning did not replay the request.');

const fight = fixture({ airStrafe: false });
const us = fight.side('us');
us.report({ held: false, order: null });
assert.equal(us.decide(), false);
us.report({ held: false });
assert(us.decide());
const first = us.receipt();
assert.equal(first.response, 'ongoing');
assert.equal(first.status, 'scheduled');
assert.equal(first.axis.id, 'B');
assert.equal(us.account().purchases[first.kind], 1);
fight.advance(25);
us.report({ held: false });
us.decide();
assert.equal(first.status, 'completed');
assert(first.observedAt > first.finishedAt);
fight.advance(183.9);
us.report({ held: false });
us.decide();
assert.equal(us.receipt(), first);
assert.equal(us.account().purchases[first.kind], 1);
fight.advance(184);
us.report({ held: false, age: 31 });
us.decide();
assert.equal(us.receipt(), first);
us.report({ held: false, focus: 'B' });
us.decide();
assert.equal(us.receipt().response, 'ongoing');
assert.equal(us.receipt().status, 'scheduled');
assert.notEqual(us.receipt().id, first.id);
assert.equal(us.account().purchases[first.kind], 2);
fight.rt.reset(4);
assert.deepEqual(us.account().purchases, {});
assert.equal(us.receipt(), undefined);
console.log('Ongoing assignment, observation, 180 second renewal, stale report rejection and reset passed.');

const other = fixture();
const ge = other.side('ge');
ge.report({ held: false, focus: 'B' });
ge.decide();
assert.equal(ge.receipt().response, 'focus');
assert.equal(ge.receipt().status, 'scheduled');
assert.equal(other.side('us').receipt(), undefined);
console.log('Ordinary focus and HQ isolation passed.');

// Same assignment, reported while the marker itself is elsewhere on the
// issued map. Neither the current focus nor a hidden owner supplies it.
const continuing = fixture();
const away = continuing.side('us');
away.report({ held: false, order: 'C', focus: null });
assert(away.decide());
assert.equal(away.receipt().response, 'ongoing');
assert.equal(away.receipt().axis.id, 'C');
assert.equal(away.receipt().status, 'scheduled');
continuing.advance(25);
away.report({ held: false, order: 'C', focus: null });
const original = away.receipt();
away.decide();
assert.equal(original.status, 'completed');
assert(original.observedAt > original.finishedAt);
console.log('Continuing assignment without a main focus and its observation passed.');
