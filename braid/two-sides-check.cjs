'use strict';
/* twoSides (specs/025-two-sides): the place a flight has won is a second side from which to attack the main objective. The
 * squads that need not hold it join that attack at once, and it has not failed before they are there. */
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');

const setup = (search, scenario = 'countryside', seed = 7) =>
  battleOptions({ scenario, seed, search: '?radioMan=0' + search });
assert.equal(setup('').twoSides, true, 'on since 2027-01-01');
assert.equal(setup('&twoSides=0').twoSides, undefined);
assert.equal(setup('&twoSides=0').sizedDrop, true);
assert.equal(setup('&sizedDrop=0').twoSides, undefined);
assert.equal(createBattle(setup('')).rt.flags.twoSides, true);
assert.ok(!createBattle({ ...setup(''), sizedDrop: false }).rt.flags.twoSides, 'with sizedDrop only');

/* He attacks B with his first squads, and his last two came down at A. The reports are the test's. */
function battle(search, advancing = false) {
  const b = createBattle(setup(search)),
    { rt } = b,
    owners = {},
    traced = [],
    told = Object.create(null);
  b.step();
  const h = rt.idOf('us-hq'),
    { trace, send } = rt,
    kids = rt.children[h].slice(),
    down = kids.slice(-2),
    names = down.map(j => rt.ext[j]);
  rt.trace = function (who, action, why) {
    if (who === h) traced.push(action + ': ' + why);
    return trace.apply(this, arguments);
  };
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') told[rt.ext[to]] = data;
    return send.apply(this, arguments);
  };
  rt.adapter.considerAir = () => false;
  // `lost`: men the attack on B has lost; `word`: one of its squads says its attack has failed.
  const act = (at, { lost = 0, word = false, closure = false, travel = null } = {}) => {
    rt.t = at;
    for (const o of rt.objectives.values()) rt.objBelief[h][o.id] = { owner: owners[o.id] || 'ge', t: 1 };
    for (const j of kids) {
      const o = rt.objectives.get(down.includes(j) ? 'A' : 'B'),
        near = !down.includes(j);
      const data = {
        x: o.x + o.r + (near ? 60 + (advancing ? Math.max(0, 70 - at) : 0) : 0),
        z: o.z,
        size: near ? 8 - lost : 8,
        strength: near ? 1 - lost / 8 : 1,
        stress: 0.1,
        transit: 0,
        status: 'bound',
        posture: 'assault',
        sentAt: at - 1,
        assignedAt: 0.1,
        order: near ? 'B' : 'A',
        contact: near ? { x: o.x, z: o.z, conf: 0.9, observedAt: at - 1 } : null
      };
      if (closure && j === down[1]) {
        data.x = o.x;
        data.ground = [
          {
            side: 'us',
            axis: 'B',
            approach: 'A',
            direction: 'inbound',
            mobility: 'foot',
            source: 'us-s0-m0',
            observation: 'shut',
            kind: 'blocked',
            observedAt: at - 2
          }
        ];
      }
      if (travel != null && j === down[1]) {
        data.x = o.x;
        data.ground = [
          {
            side: 'us',
            axis: 'B',
            approach: 'A',
            direction: 'inbound',
            mobility: 'foot',
            source: 'us-s0-m0',
            observation: 'crossed',
            kind: 'traversed',
            complete: true,
            observedAt: at - 2,
            travelSeconds: travel,
            cover: 'partial',
            exposedSeconds: 5,
            reference: { x: o.x, z: o.z, observedAt: at - 2 - travel }
          }
        ];
      }
      if (word && j === kids[0]) data.culminated = { obj: 'B', t: at - 1 };
      rt.deliver({ kind: 'sitrep', from: j, to: h, data });
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: at });
  };
  for (let t = 20; t <= 60; t += 5) act(t);
  rt.adapter.landedSquads = () => ({ id: 'flight', axis: 'A', squads: names });
  act(65);
  return {
    rt,
    h,
    act,
    names,
    down,
    owners,
    traced,
    told,
    plan: () => rt.plans[h],
    ledger: () => rt.ledgers[h]
  };
}

// Original G5 scenarios supply neither arrival receipts nor passage. Keep
// exercising those expectations on rollback, then run the default below.
const priorBattle = query => battle('&logisticsFlow=0' + query);
for (const on of [true, false]) {
  const w = priorBattle(on ? '' : '&twoSides=0'),
    focus = w.plan().focus;
  assert.ok(!w.plan().effort.some(j => w.down.includes(j)), 'they take A first');
  w.owners.A = 'us';
  w.act(70);
  const [stays, goes] = w.down;
  assert.equal(w.plan().garrison[stays], 'A', 'one of them holds it');
  assert.equal(w.plan().garrison[goes], undefined);
  assert.equal(w.ledger().second?.axis, on ? focus : undefined);
  if (!on) continue;
  assert.ok(w.plan().effort.includes(goes), 'the other is in the main attack in the same breath');
  assert.equal(w.told[w.names[1]].objectiveId, focus);
  assert.equal(w.ledger().freshAt, 70, 'as a fresh squad');
}

// An attack that bleeds: with the men on their way he goes on with it, and after JOIN_S s he judges it as ever.
const failed = (on, from) => {
  const w = priorBattle(on ? '' : '&twoSides=0');
  w.owners.A = 'us';
  w.act(70);
  const start = w.traced.length;
  for (let t = 75, lost = 0; t <= 250; t += 5)
    w.act(t, { lost: Math.min(5, (lost += 0.25)), word: t >= from });
  return w.traced.slice(start).findIndex(s => /culminated at/.test(s)) < 0
    ? null
    : w.ledger().culm[w.ledger().second?.axis ?? 'B']?.t;
};
const soon = failed(false, 1e9),
  late = failed(true, 1e9);
assert.ok(soon < 160, 'without it he gives up while they are on their way: ' + soon);
assert.ok(late >= 160, 'with it not before they can be there: ' + late);

// G5.5 exercises the full force review, including landings before the ledger.
for (const enabled of [false, true]) {
  const w = priorBattle(enabled ? '&g55=1' : '&g55=0');
  w.owners.A = 'us';
  w.act(70);
  const [guard, joiner] = w.down;
  assert.ok(w.plan().effort.includes(joiner));
  assert.equal(w.ledger().second.at, 70);
  w.rt.i.alive[joiner] = 0;
  w.act(75, { lost: 2 });
  assert.equal(w.plan().garrison[guard], 'A');
  assert.equal(!!w.ledger().second, !enabled, 'the guard cannot sustain the grace period');
  assert.equal(
    w.ledger().culm.B?.t === 75,
    enabled,
    'losses are judged on the first review without a joiner'
  );
}

for (const enabled of [false, true]) {
  const w = priorBattle(enabled ? '&g55=1' : '&g55=0');
  w.owners.A = 'us';
  w.act(70, { closure: true });
  const [guard, joiner] = w.down;
  assert.equal(w.plan().garrison[guard], 'A');
  assert.equal(w.plan().effort.includes(joiner), !enabled, 'a reported closure vetoes the map shortcut');
  assert.equal(w.told[w.names[1]]?.objectiveId === 'B', !enabled);
}
console.log('two sides: ok', JSON.stringify({ soon, late }));

// The current default needs both a confirmed arrival and a reported passage.
// Run through the full force review, including the resulting directive.
for (const mode of ['complete', 'missing', 'unknown', 'closed', 'stalled']) {
  const w = battle('', mode !== 'stalled');
  const { rt } = w;
  assert.ok(rt.flags.logisticsTiming);
  rt.adapter.logisticsReport = () => ({
    epoch: rt.epoch,
    at: rt.t,
    side: 'us',
    enabled: true,
    arrivals:
      mode === 'missing'
        ? []
        : w.names.map((squad, i) => ({
            kind: 'arrival',
            id: 'us/' + rt.epoch + '/' + (i + 1),
            squad,
            at: 60,
            area: 'airborne'
          }))
  });
  w.owners.A = 'us';
  w.act(70, {
    closure: mode === 'closed',
    travel: ['complete', 'missing', 'stalled'].includes(mode) ? 17 : null
  });
  const [guard, joiner] = w.down;
  assert.equal(w.plan().garrison[guard], 'A');
  const row = w.plan().courseChoice.allocation.reinforcement.find(r => r.squad === w.names[1]);
  const expected = {
    missing: 'unconfirmed landing',
    unknown: 'unknown passage',
    closed: 'closed',
    stalled: 'stalled'
  };
  assert.equal(row.timing.veto, expected[mode], mode);
  assert.equal(w.plan().effort.includes(joiner), mode === 'complete', mode);
  assert.equal(w.told[w.names[1]]?.objectiveId === 'B', mode === 'complete', mode);
  if (mode === 'complete') assert.equal(w.ledger().freshAt, 60);
}
console.log('G7 default full review: confirmed, missing, unknown, closed and stalled passed');

// A replacement reaches HQ in the same review that releases the second airborne squad.
// Only the latter belongs to the G5 flight. The ordinary arrival keeps its own identity.
{
  const w = battle('&logisticsFlow=1&logisticsTiming=1');
  const { rt } = w;
  rt.adapter.logisticsReport = () => ({
    epoch: rt.epoch,
    at: rt.t,
    side: 'us',
    enabled: true,
    arrivals: [
      { kind: 'arrival', id: 'us/1/2', squad: w.names[1], at: 60, area: 'airborne' },
      { kind: 'arrival', id: 'us/1/4', squad: 'regular', at: 68, area: 'start line' }
    ]
  });
  rt.spawn({ id: 'regular', kind: KIND.SQUAD, side: 0, role: 0, parent: 'us-hq', x: 10, z: 10 });
  w.owners.A = 'us';
  w.act(70);
  assert.deepEqual(w.ledger().second.squads, [w.names[1]], 'ordinary replacement counted as a flight member');
  assert.equal(w.ledger().freshAt, 68, 'use the confirmed arrival time, not the review time');
  w.act(75);
  assert.equal(w.ledger().freshAt, 68, 'a later review does not refresh the receipt');
}
