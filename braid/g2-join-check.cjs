'use strict';
// Exercise internal readers in the production closure without adding public runtime hooks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
const context = { BraidTacticsCore: require('./tactics/core/tactics.js') };
const src = fs.readFileSync(require.resolve('./tactics/force/tactics.js'), 'utf8');
vm.runInNewContext(
  src.replace(
    'table: force,',
    'table:force, axisReserve, hotThreat, opposition, knownContacts, routeContacts, saferArea, awayFromContacts, ledgerUpdate, eyesOn, eyesReport, consolidationHold, destination, axisStats, distressOf,'
  ),
  context
);
const F = context.BraidTacticsForce;
const on = {
  axisLedger: true,
  defendObserve: true,
  pullBackObserve: true,
  evidenceAge: true,
  ownForceReports: true
};
const { rt } = createBattle({ scenario: 'meeting', seed: 7, ...on });
const h = rt.idOf('us-hq'),
  j = rt.children[h][0],
  key = rt.ext[j],
  o = rt.objectives.get('A');
const P = { trigger: 'now', why: 'lost A', steps: [] };
const news = observedAt =>
  rt.deliver({ from: j, to: h, kind: 'objective', data: { id: 'A', owner: 'ge', observedAt } });
rt.t = 51;
for (const invalid of [18, 52, undefined, null, NaN, -1]) {
  news(invalid);
  assert.equal(rt.objBelief[h]?.A, undefined);
}
news(51);
news(47);
assert.equal(rt.objBelief[h].A.t, 51);
for (const age of [-1, 0, 15, 15.001]) {
  rt.t = 51 + age;
  const valid = age >= 0 && age <= 15;
  assert.equal(!!F.axisReserve(rt, h, P), valid);
  assert.equal(F.evidence.fresh(rt, { src: 51, t: 51 }, true), valid);
}
rt.t = 80;
const r = {
  src: 79,
  t: 80,
  order: 'A',
  assignedAt: 1,
  posture: 'assault',
  strength: 1,
  size: 8,
  x: o.x + 500,
  z: o.z
};
rt.reports[h] = { [key]: r };
for (const seen of [undefined, 81, 79, 65, 64.999, 50, 49.999]) {
  rt.ledgers = undefined;
  r.contact = { x: o.x, z: o.z, conf: 1, observedAt: seen };
  const ok = seen >= 50 && seen <= 79,
    hot = ok && seen >= 65;
  F.ledgerUpdate(rt, h);
  assert.equal(F.knownContacts(rt, h).length, +ok);
  assert.ok(F.routeContacts(rt, h).length, 'a recently received contact can still veto');
  assert.equal(F.hotThreat(rt, h, o), +hot);
  assert.equal(F.eyesOn(rt, h, o), ok ? 80 - seen : Infinity);
  assert.equal(F.eyesReport(rt, h, o)?.at, ok ? seen : undefined);
  assert.equal(!!rt.ledgers[h].hist[key][0].contact, ok);
  r.x = o.x;
  assert.equal(F.opposition(rt, h, o), ok ? 1 : null);
  r.x = o.x + 500;
}
const hold = { consolidate: 'A', consolidatedAt: 64, holdAt: { [j]: true } };
r.posture = 'defend';
for (const seen of [64, 65, 79]) {
  r.contact.observedAt = seen;
  assert.equal(!!F.consolidationHold(rt, h, hold, j), seen > 64);
}
r.posture = 'assault';
r.x = o.x;
const D = { ...o, id: 'A' };
for (const seen of [25, 79]) {
  r.contact.observedAt = seen;
  assert.equal(F.destination(rt, h, D, o, 'B', [j]).ok, false);
}
r.contact = null;
assert.equal(F.destination(rt, h, D, o, 'B', [j]).ok, true);
r.contact = { observedAt: 79, x: o.x, z: o.z, conf: 1 };
const book = rt.ledgers[h];
book.sq[key] = [20, 40, 60, 79].map(t => ({
  t,
  seen: t,
  contact: true,
  obj: 'A',
  men: 8,
  x: o.x,
  z: o.z,
  epoch: 1
}));
assert.equal(F.axisStats(rt, h, o).contact, 1);
book.sq[key][3].seen = 60;
assert.equal(F.axisStats(rt, h, o).contact, 0);
assert.equal(F.evidence.fresh({ t: 0 }, { src: 51 }, true), false);

rt.ledgers = undefined;
F.ledgerUpdate(rt, h);
rt.t = 109.001;
assert.equal(F.knownContacts(rt, h).length, 0);
assert.ok(F.routeContacts(rt, h).length);
rt.t = 119;
assert.ok(F.routeContacts(rt, h).length);
rt.t = 119.001;
assert.equal(F.routeContacts(rt, h).length, 0);

// Opus #1183. The current sitrep may have aged out of the force view.
// Only a veto may still use the contact at the 30 m point on the HQ line.
Object.assign(context, { BraidTacticsSoldier: {}, BraidTacticsSquad: {}, BraidTacticsPost: {} });
const facade = fs.readFileSync(require.resolve('./tactics.js'), 'utf8');
vm.runInNewContext(facade.replace('ROLE: Core.ROLE,', 'forceView, ROLE: Core.ROLE,'), context);
const view = () => context.BraidTactics.forceView(rt, h);
const x = rt.f.safeX[h],
  z = rt.f.safeZ[h];
const d = { x: x - 150, z, cx: x - 160, cz: z };
rt.ledgers = undefined;
Object.assign(r, { src: 277, t: 278.2, contact: { x: x - 120, z, observedAt: 275.7 } });
// The reporter died after delivery and before the next ledger update.
const otherHQ = rt.idOf('ge-hq');
rt.i.alive[j] = 0;
rt.reports[otherHQ] = { other: { ...r, contact: { x: x - 99, z } } };
for (const t of [309.6, 313.2, 313.201]) {
  rt.t = t;
  const v = view();
  assert.equal(v.reports[h][key], undefined);
  assert.equal(v.routeWarnings, undefined);
  assert.equal(v.reports.routeWarnings[otherHQ], undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(v.reports.routeWarnings[h])), [
    { t: 278.2, src: 277, contact: { x: x - 120, z } }
  ]);
  assert.equal(F.routeContacts(v, otherHQ).length, 0);
  assert.equal(F.knownContacts(v, h).length, 0);
  const result = F.saferArea(v, h, d, [], j);
  assert.equal(result.ok, t > 313.2, 'receipt veto at ' + t);
  if (!result.ok) assert.match(result.why, /line to the HQ/);
}
rt.i.alive[j] = 1;
rt.reports[otherHQ] = null;
// Superseded contact with an old sighting survives only in the veto history.
rt.t = 320;
Object.assign(r, { src: 319, t: 320 });
F.ledgerUpdate(view(), h);
r.contact = null;
assert.equal(F.knownContacts(view(), h).length, 0);
assert.equal(F.distressOf(view(), h, j, []), null);
rt.t = 326;
assert.equal(F.awayFromContacts(view(), h, j, d.x, z, x, z), false);
rt.t = 326.001;
assert.equal(F.awayFromContacts(view(), h, j, d.x, z, x, z), true);
rt.t = 359;
assert.equal(F.saferArea(view(), h, d, [], j).ok, false);
rt.t = 359.001;
assert.equal(F.saferArea(view(), h, d, [], j).ok, true);
rt.culminated[j] = { obj: 'A', t: 100 };
o.garrison = j;
rt.i.boundTeam[j] = 1;
rt.f.sitrepAt[j] = 98;
rt.reset(7);
assert.equal(F.axisReserve(rt, h, P), null);
assert.ok(!rt.objBelief[h] && !rt.plans[h] && !rt.reports[h] && !rt.ledgers && !rt.culminated[j]);
assert.equal(o.garrison, -1);
assert.equal(rt.i.boundTeam[j], -1);
assert.equal(rt.f.sitrepAt[j], 0);
const def = createBattle({ scenario: 'defense', seed: 7, ...on }).rt;
const ge = def.idOf('ge-hq');
const prior = JSON.stringify(def.objBelief[ge]);
assert.match(prior, /ge/);
def.objBelief[ge].A = { owner: 'us', t: 44 };
def.reset(7);
assert.equal(JSON.stringify(def.objBelief[ge]), prior);
function sample(flags) {
  const b = createBattle({ scenario: 'meeting', seed: 7, ...flags });
  const x = b.rt;
  const i = x.idOf('us-hq');
  Tactics.tables[KIND.FORCE][0].run({ rt: x, i, t: 0 });
  return JSON.stringify([x.plans, x.ledgers, x.traces, x.mailHeap, x.rng]);
}
const off = Object.fromEntries(Object.keys(on).map(k => [k, false]));
assert.equal(sample({}), sample(off));
assert.equal(sample(on), sample(on));
console.log('G2 joined readers, reset, priors, initial repeat and rollback OK');
