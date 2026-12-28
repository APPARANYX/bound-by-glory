'use strict';
// The observer may add fresh evidence to a brief. Reading it must not change the battle.
const assert = require('node:assert/strict');
const path = require('node:path');
const world = require('./world.js');
const stack =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort'.split(
    ' '
  );
const options = {
  scenario: 'strongpoint',
  seed: 4,
  squads: 5,
  enemySquads: 5,
  armor: 0,
  trucks: 0,
  dt: 0.1,
  duration: 120,
  ...Object.fromEntries(stack.map(name => [name, true]))
};

// Controlled delivery through the real voice and radio payloads.
function stage(side = 'us') {
  const b = world.createBattle({ ...options, scenario: 'meeting', strongpointEvidence: true });
  const { rt, tactics } = b;
  const h = rt.idOf(side + '-hq'),
    s = rt.idOf(side + '-s0'),
    m = rt.children[s][0];
  const enemy = rt.idOf((side === 'us' ? 'ge' : 'us') + '-s0-m0');
  const sites = () => tactics.brief(rt, h).strongpoints.sites;
  function order(at, objectiveId, posture = 'assault', to = s) {
    rt.t = at;
    const data = { objectiveId, posture, issuedAt: at, x: 250, z: 250, r: 34 };
    rt.send(h, to, 'directive', data, 'radio');
    rt.plans[h].sent[to] = objectiveId;
    return data;
  }
  const cmd = order(1, 'B');
  rt.t = 3;
  rt.deliver({ from: h, to: s, kind: 'directive', data: cmd });
  rt.t = 4;
  rt.upsertTrack(m, enemy, 250, 250, 0, 9, 1, 0);
  rt.t = 5;
  const threat = rt.bestTrack(m);
  assert.equal(threat.z, 259);
  const work = rt.sightedWork(m, threat);
  assert.equal(work.kind, 'trench');
  assert.equal(work.axis, 'B');
  assert.equal(rt.workAt(250, 259), null);
  const contact = {
    from: m,
    to: s,
    kind: 'contact',
    data: { sub: enemy, x: 250, z: 259, observedAt: 4, sentAt: 5, conf: 1, work }
  };
  const hear = () => {
    rt.t = 6;
    rt.deliver(contact);
  };
  const relay = () => {
    rt.t = 7;
    tactics.post(tactics.context(rt, s));
    return rt.mailHeap.a.find(v => v.kind === 'sitrep' && v.from === s);
  };
  const deliver = (report, at = 8) => {
    rt.t = at;
    rt.deliver(report);
    return sites();
  };
  return { b, rt, h, s, m, enemy, sites, order, threat, contact, hear, relay, deliver };
}
for (const side of ['us', 'ge']) {
  const { b, rt, h, s, m, enemy, sites, order, threat, hear, relay, deliver } = stage(side);
  assert.deepEqual(sites(), []);
  hear();
  const report = relay();
  assert.equal(report.data.works.length, 1);
  assert.deepEqual(sites(), [], 'radio not delivered');
  const rows = deliver(report);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    site: rt.workAt(250, 250).site,
    kind: 'trench',
    axis: 'B',
    source: rt.ext[s],
    assignedAt: 1,
    observedAt: 4,
    sentAt: 5,
    heardAt: 6,
    reportedAt: 7,
    receivedAt: 8,
    onFocus: rt.plans[h].focus === 'B'
  });
  // Neither private movement nor the live map or flag owner may change the assessment.
  rt.f.z[enemy] = 99;
  rt.f.x[s] = 99;
  rt.objectives.get('B').owner = side;
  b.covers.find(f => f.type === 'trench' && f.z === 250).z = 100;
  assert.equal(rt.workAt(250, 250).kind, 'trench');
  rt.orders[s] = null;
  assert.deepEqual(sites(), rows);
  // A retry preserves the epoch. The boundary is inclusive and re-relay
  // cannot purchase more time.
  order(9, 'B');
  assert.deepEqual(sites(), rows);
  deliver({ ...report, data: { ...report.data, sentAt: 17 } }, 18);
  rt.t = 19;
  assert.equal(sites().length, 1);
  rt.t = 19.01;
  assert.deepEqual(sites(), []);
  rt.reset(4);
  b.tactics.prepare(rt);
  assert.equal(rt.workOrders, undefined);
  assert.equal(rt.workSightings, undefined);
  assert.deepEqual(sites(), []);
  order(1, 'B');
  assert.deepEqual(deliver(report), [], 'other battle');
}
{
  const { rt, m, threat, enemy } = stage();
  for (const src of [1, 2]) assert.equal(rt.sightedWork(m, { ...threat, src }), null);
  rt.upsertTrack(m, enemy, 250, 259, 0, -9, 1, 0);
  rt.t = 6;
  assert.equal(rt.bestTrack(m).z, 250);
  assert.equal(rt.sightedWork(m, rt.bestTrack(m)), null, 'prediction into a trench');
  assert.equal(rt.workAt(220, 250).kind, 'trench');
  assert.equal(rt.workAt(95, 215), null, 'outside the objective');
}
for (const change of [
  x => (x.contact.from = x.rt.idOf('ge-s0-m0')),
  x => (x.contact.from = x.rt.idOf('us-s1-m0')),
  x => (x.contact.data.sub = -2),
  x => (x.contact.data.work.axis = 'C'),
  x => x.contact.data.work.epoch++,
  x => x.contact.data.work.site++,
  x => (x.contact.data.work.z = 259),
  x => (x.contact.data.sentAt = 7),
  x => (x.contact.data.observedAt = 0.5),
  x => (x.contact.data.observedAt = NaN)
]) {
  const x = stage();
  change(x);
  x.hear();
  assert.equal(x.relay().data.works, undefined, String(change));
}
for (const change of [
  w => (w.axis = 'C'),
  w => (w.source = 'ge-s0'),
  w => (w.kind = 'foxhole'),
  w => (w.assignedAt = 2),
  w => w.epoch++,
  w => (w.heardAt = 8),
  w => (w.observedAt = 6),
  w => (w.observedAt = null),
  w => (w.x = NaN)
]) {
  const x = stage();
  x.hear();
  const report = x.relay();
  change(report.data.works[0]);
  assert.deepEqual(x.deliver(report), [], String(change));
}
// Jointly changing both fields is still not an assignment HQ issued.
{
  const x = stage();
  x.hear();
  const report = x.relay();
  report.data.assignedAt = report.data.works[0].assignedAt = 2;
  assert.deepEqual(x.deliver(report), [], 'unissued assignment');
}
{
  const x = stage();
  x.order(2, 'B');
  x.hear();
  const report = x.relay();
  report.data.assignedAt = report.data.works[0].assignedAt = 2;
  assert.equal(x.deliver(report).length, 1, 'a real retry can be the first order received');
}
for (const [axis, posture] of [
  ['C', 'assault'],
  ['B', 'defend']
]) {
  const x = stage();
  x.hear();
  const report = x.relay();
  assert.equal(x.deliver(report).length, 1);
  x.order(9, axis, posture);
  x.order(10, 'B');
  assert.deepEqual(x.sites(), [], 'previous assignment revived');
  assert.deepEqual(x.deliver(report, 11), []);
}
{
  const x = stage();
  x.hear();
  const report = x.relay();
  const other = x.rt.idOf('us-s1');
  const copy = structuredClone(report);
  copy.from = other;
  copy.data.works[0].source = x.rt.ext[other];
  copy.data.works.push({ ...copy.data.works[0] });
  x.order(1, 'B', 'assault', other);
  assert.deepEqual(
    x.deliver(copy).map(row => row.source),
    ['us-s1']
  );
  assert.equal(x.deliver(report).length, 1, 'one site across relays and multiple squads');
  assert.equal(x.sites()[0].source, 'us-s0');
  copy.data.works[0].observedAt = 4.5;
  copy.data.sentAt = 8;
  assert.equal(x.deliver(copy, 9)[0].source, 'us-s1', 'newer sighting wins');
  // Superseded fixes must not become current on out-of-order delivery.
  for (const msg of [report, copy])
    x.deliver({ ...msg, data: { ...msg.data, sentAt: 9, works: undefined } }, 10);
  assert.deepEqual(x.deliver(report, 11), []);
}
for (const key of [...stack, 'strongpointEvidence', 'intention']) {
  const b = world.createBattle({ ...options, strongpointEvidence: true, [key]: false });
  assert.equal(b.rt.flags.strongpointEvidence, undefined, key);
  assert.equal(b.rt.workAt, undefined);
}
for (const key of ['axisLedger', 'defendObserve', 'pullBackObserve', 'strongpointEvidence']) {
  const b = world.createBattle({ ...options, strongpointEvidence: true, [key]: 'false' });
  assert.equal(b.rt.flags.strongpointEvidence, undefined, key);
}
console.log('Strongpoint report scope, provenance, timing, reset and opt-in passed');

const off = world.createBattle(options);
const on = world.createBattle({ ...options, strongpointEvidence: true });
// Set BRAID_CONTROL to a baseline checkout's braid/ directory to compare across revisions.
// Each world exposes its own tactics module so the control also uses its original brief reader.
const baseline = process.env.BRAID_CONTROL
  ? require(path.resolve(process.env.BRAID_CONTROL, 'world.js')).createBattle(options)
  : null;
const brief = (b, id) => b.tactics.brief(b.rt, b.rt.idOf(id));
const men = b =>
  b.order.map(id => {
    const m = b.bodies[id];
    return [id, m.x, m.z, m.alive, m.downed, m.hp, m.ammo];
  });
// Evidence can travel on ordinary reports. Compare routing, clock and every pending order.
const mail = b =>
  b.rt.mailHeap.a.map(m => [m.seq, m.at, m.from, m.to, m.kind, m.kind === 'directive' && m.data]);

let sightings = 0;
function compare(b) {
  for (const id of ['us-hq', 'ge-hq']) {
    const prior = brief(off, id);
    assert.ok(!('strongpoints' in prior), 'no evidence by default');
    const { strongpoints, ...rest } = brief(b, id);
    if (b === baseline) assert.equal(strongpoints, undefined);
    assert.deepEqual(rest, prior, id + ' brief at ' + b.time);
    const seen = new Set();
    for (const site of strongpoints?.sites ?? []) {
      assert.ok(Number.isInteger(site.site) && !seen.has(site.site), 'expected a unique mapped position');
      seen.add(site.site);
      const { assignedAt, observedAt, sentAt, heardAt, reportedAt, receivedAt } = site;
      const times = [0, assignedAt, observedAt, sentAt, heardAt, reportedAt, receivedAt, b.rt.t];
      assert.ok(
        times.every((t, i) => Number.isFinite(t) && (!i || times[i - 1] <= t)),
        'report clocks'
      );
      assert.ok(b.rt.t - observedAt <= 15, 'stale evidence in ' + id + ' brief');
      sightings++;
    }
  }
  assert.deepEqual(b.rt.orders, off.rt.orders, 'orders at ' + b.time);
  assert.deepEqual(mail(b), mail(off), 'messages at ' + b.time);
  assert.deepEqual(b.rt.traces, off.rt.traces, 'traces at ' + b.time);
  assert.deepEqual(b.metrics(), off.metrics(), 'metrics at ' + b.time);
  assert.deepEqual(men(b), men(off), 'soldiers at ' + b.time);
  assert.deepEqual(b.summary(), off.summary(), 'battle at ' + b.time);
}

const runs = baseline ? [on, baseline] : [on];
for (const b of runs) compare(b);
for (let step = 1; step <= options.duration / options.dt && !off.ended; step++) {
  const active = off.step();
  for (const b of runs) {
    assert.equal(b.step(), active, 'battle duration');
    if (step % 10 === 0 || off.ended) compare(b);
  }
}
assert.ok(off.ended, 'expected a completed battle');
assert.ok(sightings > 0, 'expected fresh strongpoint evidence in at least one HQ brief');
console.log('Strongpoint replay passed at %d s with %d site samples', on.time, sightings);
