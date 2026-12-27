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
  reportedPower: true
};
const options = { scenario: 'meeting', seed: 4, ...flags };
const trip = (axis, exposure) => ({
  side: 'us',
  axis,
  approach: 'B',
  direction: 'inbound',
  mobility: 'foot',
  source: 'us-s0-m0',
  observation: axis,
  kind: 'traversed',
  complete: true,
  observedAt: 35,
  travelSeconds: 20,
  reference: { x: 220, z: 115, observedAt: 12 },
  cover: 'partial',
  exposedSeconds: exposure
});

function stage({
  on = true,
  mixed = false,
  missing = false,
  protectedMain = false,
  hidden = false,
  blocked = false,
  allocationFailure = false,
  missingCrossing = false
} = {}) {
  const b = createBattle({ ...options, singleAssault: true, courseChoice: on });
  const { rt } = b,
    h = rt.idOf('us-hq'),
    P = rt.plans[h];
  const kids = rt.children[h],
    main = P.effort.slice();
  assert.equal(P.focus, 'B');
  rt.t = 40;
  P.lastKid = allocationFailure ? kids[kids.length - 1] : kids[0];
  if (allocationFailure) P.effort = main.slice(0, 1);
  for (const id of ['A', 'C'])
    Object.assign(rt.objectives.get(id), { priority: 2.4, x: id === 'A' ? 175 : 325 });
  rt.objectives.get('B').priority = 2.5;
  const ground = [trip('A', 8), trip('C', 2)];
  if (blocked) ground.push({ ...ground[1], observation: 'closure', kind: 'blocked', observedAt: 38 });
  if (protectedMain)
    P.g2 = Object.fromEntries(
      main.map(j => [
        j,
        {
          course: 'defendObserve',
          axis: 'B',
          at: 35,
          until: 75,
          x: 250,
          z: 250,
          r: 25,
          lookX: 200,
          lookZ: 250
        }
      ])
    );
  for (const j of kids)
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: 39,
        order: allocationFailure ? null : 'B',
        assignedAt: 1,
        posture: 'assault',
        x: j === main[0] && mixed ? 50 : 250,
        z: missingCrossing ? 200 : 250,
        strength: 1,
        size: missing && j === main[0] ? undefined : 8,
        stress: 0,
        transit: 0,
        ground: j === main[0] ? ground : undefined
      }
    });
  if (hidden) {
    for (const j of kids) rt.f.x[j] += 300;
    rt.f.x[rt.idOf('ge-s0')] += 400;
    for (const o of rt.objectives.values()) o.owner = 'ge';
    rt.orders[main[0]] = { objectiveId: 'C', posture: 'assault' };
    for (const key of ['terrain', 'world'])
      Object.defineProperty(rt, key, {
        get() {
          throw Error('private read');
        }
      });
  }
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive') {
      sent.push({ to, data });
      if (on && data.posture === 'assault') {
        assert.equal(data.objectiveId, rt.plans[h].focus);
        assert.ok(rt.plans[h].effort.includes(to));
      }
    }
    return send.apply(this, arguments);
  };
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  const out = {
    focus: rt.plans[h].focus,
    choice: rt.plans[h].courseChoice,
    sent,
    effort: rt.plans[h].effort
  };
  rt.reset(4);
  assert.equal(rt.plans.length, 0);
  Tactics.prepare(rt);
  if (on) assert.equal(rt.plans[h].courseChoice.selected, 'initial');
  return out;
}
const enabled = { ...options, singleAssault: true, courseChoice: true };
assert.equal(createBattle(enabled).rt.flags.courseChoice, true);
for (const k of [...Object.keys(flags), 'singleAssault', 'courseChoice']) {
  const rt = createBattle({ ...enabled, [k]: false }).rt;
  assert.equal(rt.flags.courseChoice, undefined, k);
  assert.equal(rt.flags.singleAssault, undefined, k);
}
assert.equal(createBattle({ ...options, singleAssault: true }).rt.flags.singleAssault, undefined);
const normal = stage();
assert.equal(normal.focus, 'C');
assert.equal(normal.choice.selected, 'shift');
assert.ok(normal.choice.candidates.find(c => c.axis === 'C').passage.footEta.sources);
assert.deepEqual(stage({ hidden: true }), normal);
assert.equal(stage({ blocked: true }).focus, 'A');
const missing = stage({ missing: true });
assert.equal(missing.focus, 'B');
assert.ok(missing.choice.candidates.filter(c => c.course === 'shift').every(c => !c.legal));
const mixed = stage({ mixed: true });
assert.equal(mixed.focus, 'B');
assert.ok(mixed.choice.candidates.filter(c => c.course === 'shift').every(c => !c.legal));
const protectedMain = stage({ protectedMain: true });
assert.ok(protectedMain.sent.filter(x => x.data.mission === 'defendObserve').length > 0);
assert.equal(stage({ on: false }).choice, undefined);
// When B cannot keep 60% reported concentration, the same arbiter must
// still choose a proved legal alternative which beats consolidation.
const alternate = stage({ allocationFailure: true });
assert.equal(alternate.focus, 'C');
assert.equal(alternate.choice.selected, 'shift');
assert.ok(alternate.choice.candidates.find(c => c.axis === 'C').power.share >= 0.6);
assert.equal(alternate.choice.candidates.find(c => c.course === 'stay').legal, false);
const noCrossing = stage({ allocationFailure: true, missingCrossing: true });
assert.equal(noCrossing.choice.selected, 'consolidate');
assert.ok(noCrossing.choice.candidates.filter(c => c.course === 'shift').every(c => !c.legal));
console.log(
  'G4b2 course evidence, paired flag, shift, closure, incomplete power, protection, hidden swaps, reset passed'
);

// A fresh gaining main effort is the real exploit-reserve path. The
// delivered reserve fix is not enough to prove a crossing to B.
function exploitStage(enabled) {
  const { rt } = createBattle({ ...options, singleAssault: true, courseChoice: enabled });
  const h = rt.idOf('us-hq'),
    P = rt.plans[h];
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  rt.t = 60;
  const B = rt.objectives.get('B');
  for (const j of rt.children[h]) {
    if (P.effort.includes(j)) {
      rt.ledgers[h].sq[rt.ext[j]] = [
        {
          t: 5,
          x: B.x - 100,
          z: B.z,
          men: 8,
          obj: 'B',
          epoch: 1,
          contact: true,
          seen: 5
        }
      ];
    }
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: 59,
        order: 'B',
        assignedAt: 1,
        posture: 'assault',
        x: B.x - 65,
        z: B.z,
        size: 8,
        strength: 1,
        stress: 0,
        transit: 0,
        ...(P.effort.includes(j) ? { contact: { x: B.x, z: B.z, conf: 0.3, observedAt: 59 } } : {})
      }
    });
  }
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });
  assert.ok(rt.ledgers[h].last.B.ground >= 20 && rt.ledgers[h].last.B.contact >= 0.5);
  return rt.plans[h].reserveOut;
}
assert.equal(exploitStage(false), true);
assert.equal(exploitStage(true), false);
console.log('G4b2 real exploit path declines an unproven reserve crossing');
