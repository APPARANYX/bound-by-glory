'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Tactics = require('./tactics.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true,
  footEta: true,
  shiftTies: true,
  etaSources: true,
  reportedPower: true,
  singleAssault: true,
  courseChoice: true,
  reactionConfidence: true,
  jointRendezvous: true,
  holderRelease: true,
  mutualSupport: true,
  selectiveCommitment: true,
  assemblyIntel: true,
  boundedProbe: true,
  openingCommitment: true,
  measuredProximity: true
};
// Feed the real general a minute of stalled assault reports, with
// three casualties. The game world is exercised in barrage-world-check.
function caseOf(opts = {}) {
  const b = createBattle({
    scenario: 'meeting',
    seed: 4,
    squads: 5,
    enemySquads: 5,
    ...flags,
    recoveryBarrage: true,
    ...opts
  });
  const rt = b.rt,
    h = rt.idOf('us-hq'),
    start = rt.plans[h],
    reserve = start.reserve;
  const line = start.effort.slice(),
    children = rt.children[h];
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') sent.push([rt.ext[to], data.posture, data.objectiveId]);
    return send.apply(this, arguments);
  };
  function act(t, report, hidden) {
    rt.t = t;
    sent.length = 0;
    for (const j of children) {
      const k = line.indexOf(j),
        changes = report(k, j);
      if (!changes) continue;
      rt.deliver({
        kind: 'sitrep',
        from: j,
        to: h,
        data: {
          sentAt: t - 1,
          assignedAt: 1,
          order: null,
          posture: 'defend',
          size: 8,
          transit: 0,
          strength: 1,
          stress: 0,
          x: 120,
          z: 250,
          contact: null,
          ...changes
        }
      });
    }
    if (hidden) {
      for (const j of children) rt.f.x[j] = 480;
      rt.f.z[rt.idOf('ge-s0')] = 450;
      for (const o of rt.objectives.values()) o.owner = 'us';
    }
    Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t });
    return Tactics.brief(rt, h);
  }
  assert.equal(start.focus, 'B');
  assert.equal(line.length, 4);
  for (const t of [42, 46, 50, 54, 58, 62, 66, 70, 74, 78, 82, 86, 90, 94, 97, 100]) {
    act(t, k =>
      k < 0
        ? {}
        : {
            posture: 'assault',
            order: 'B',
            x: 250,
            z: 160 + k,
            strength: t === 100 && k > 0 ? 7 / 8 : 1,
            contact: t >= 62 ? { x: 250, z: 250, conf: 1, observedAt: t - 1 } : null
          }
    );
    assert.equal(b.stats.barrages?.length || 0, 0);
  }
  assert.equal(rt.plans[h].consolidate, 'B');
  assert.equal(rt.plans[h].consolidatedAt, 100);
  assert.ok(sent.every(r => r[1] === 'defend'));
  return { b, rt, h, line, sent, reserve, act };
}
const sight = (t, x = 250, conf = 1) => ({ x, z: 250, conf, observedAt: t - 1 });
function regroup({ change, hidden, ...opts } = {}) {
  const c = caseOf(opts);
  // The last of the four physical protection assignments may expire
  // independently. The 60 second hold must still be honoured.
  const reports = t => k => {
    const r = { x: 120, z: 250, contact: k === 0 ? sight(t) : null };
    if (change === 'friendly' && k === 2) r.x = 240;
    if (change === 'no fix' && k === 2) return null;
    if (change === 'old sighting' && k === 0) r.contact.observedAt = t - 16;
    if (change === 'future' && k === 0) r.contact.observedAt = t;
    if (change === 'bad point' && k === 0) r.contact.x = NaN;
    if (change === 'no contact') r.contact = null;
    return r;
  };
  if (change === 'owned') (c.rt.objBelief[c.h] ||= {}).B = { owner: 'us', t: 158 };
  c.act(159, reports(159), hidden);
  assert.equal(c.b.stats.barrages?.length || 0, 0);
  const br = c.act(160, reports(160), hidden);
  return { ...c, br };
}
const c = regroup();
assert.equal(c.br.barrage.axis, 'B');
assert.equal(c.br.barrage.at, 160);
assert.equal(c.br.barrage.end, 169.5);
assert.equal(c.br.barrage.before, 1);
assert.equal(c.b.stats.barrages.length, 1);
assert.deepEqual(regroup({ hidden: true }).br.barrage, c.br.barrage);
for (const change of ['friendly', 'no fix', 'old sighting', 'future', 'bad point', 'owned', 'no contact'])
  assert.equal(regroup({ change }).br.barrage, undefined, change);
for (const recoveryBarrage of [false, undefined])
  assert.equal(regroup({ recoveryBarrage }).br.barrage, undefined);
c.act(166, k => ({}));
assert.equal(c.rt.plans[c.h].consolidate, 'B');
assert.equal(c.b.stats.barrages.length, 1);
const recycled = c.act(172, k => ({ contact: sight(169) }));
assert.equal(recycled.barrage.observedAt, undefined);
assert.equal(c.act(173, k => ({ x: 250, z: 190 })).barrage.observedAt, 173);
assert.equal(c.rt.plans[c.h].consolidate, 'B');
c.rt.reset(4);
assert.equal(c.rt.ledgers, undefined);
assert.deepEqual(c.b.stats.barrages, []);
console.log(
  'Recovery barrage: failed attack, regroup, reports, friendlies, hidden swaps, reset and rollback passed'
);
// A single fit squad with a documented approach and enough reported
// strength can be the counterattack. Two others are in transit. The
// remaining observer is in contact and cannot be ordered to leave.
function reconsider({ omit = false, low = false, unseen = false } = {}) {
  const d = regroup();
  const { act, rt, h, line, sent, reserve } = d;
  const report = t => (k, j) => {
    const r = { x: 120, z: 250 };
    if (k === 0) {
      r.x = 190;
      r.contact = sight(t, 250, 0.4);
      if (unseen) {
        r.x = 120;
        r.contact = null;
      }
      r.strength = low ? 1 : 0.5;
    }
    if (k === 2 || k === 3) r.transit = 1;
    if (k === 1 && !omit && t === 261)
      r.ground = [
        {
          side: 'us',
          axis: 'B',
          approach: 'A',
          direction: 'inbound',
          mobility: 'foot',
          source: rt.ext[j] + '-m0',
          observation: 'to-B',
          kind: 'traversed',
          complete: true,
          observedAt: t - 5,
          travelSeconds: 20,
          reference: { x: 120, z: 250, observedAt: t - 28 },
          cover: 'partial',
          exposedSeconds: 2
        }
      ];
    return r;
  };
  act(259, report(259));
  assert.equal(rt.plans[h].consolidate, 'B');
  const after = act(261, report(261));
  return { d, after, sent, solo: rt.ext[line[1]], reserve: rt.ext[reserve] };
}
const solo = reconsider();
assert.equal(solo.after.focus, 'B');
assert.equal(solo.after.barrage.review.reason, 'eligible');
assert.deepEqual(
  solo.sent.filter(r => r[1] === 'assault'),
  [[solo.solo, 'assault', 'B']]
);
assert.ok(!solo.after.reserveOut);
for (const test of [{ omit: true }, { low: true }, { unseen: true }])
  assert.equal(reconsider(test).after.consolidate, 'B');
console.log(
  'Recovery counterattack passed weaker opposition, route, strength, local follow-up and reserve checks'
);
// The general can support another objective with a reported approach.
// C has a smaller reported force. A is unknown, not an empty target.
for (const [access, expected] of [
  [true, 'C'],
  [false, 'B']
]) {
  const { act, rt, b } = caseOf();
  // Keep the approach distinct and its traversal within the terrain evidence window.
  Object.assign(rt.objectives.get('C'), { x: 120, z: 330 });
  const brief = act(160, (k, j) => ({
    x: 120,
    z: 250,
    contact: k === 0 ? sight(160) : k === 1 ? { ...sight(160, 120, 0.5), z: 331 } : null,
    ground:
      k === 2 && access
        ? [
            {
              side: 'us',
              axis: 'C',
              approach: 'A',
              direction: 'inbound',
              mobility: 'foot',
              source: rt.ext[j] + '-m0',
              observation: 'to-C',
              kind: 'traversed',
              complete: true,
              observedAt: 156,
              travelSeconds: 20,
              reference: { x: 120, z: 250, observedAt: 133 },
              cover: 'partial',
              exposedSeconds: 12
            }
          ]
        : undefined
  }));
  assert.equal(brief.barrage.axis, expected);
  assert.equal(b.stats.barrages[0].x, access ? 120 : 250);
  assert.equal(brief.consolidate, 'B');
}
console.log('Recovery artillery passed comparison of reported opposition with and without a known approach');
