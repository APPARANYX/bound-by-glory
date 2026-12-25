'use strict';
const assert = require('node:assert/strict');
const { assess } = require('./feasible.cjs');
const ctx = { now: 100, side: 0, battle: 'A' };
const stamp = { side: 0, battle: 'A', at: 100, received: 100 };
const scope = { squad: 'S', epoch: 'E', mission: 'M', area: 'creek' };
const base = { ...scope, ...stamp };
function fixture(respawn = true, trucks = 2) {
  const events = [20,40,60,80,100].map((at,i) =>
    ({ seq: i+1, kind: 'income', id: 't'+at, held: ['hill'], at }));
  return { ...scope, kind: 'relief', expiresAt: 150, arrival: null,
    rf: { ...stamp, enabled: respawn, held: ['hill'], events, through: 5, size: 8, pool: 21 },
    roster: { ...base, men: 7, ready: true, released: true, main: false, reserve: false,
      protected: false, garrison: null, leaving: null, supportConfirmed: true },
    terrain: { ...base, passable: true, safeFinish: true, footUpper: 24, motorPassable: true },
    axis: { ...base, dwellClear: true, procedureLegal: true, availableMen: 18, viableFloor: 12,
      lossUpper: 2, lossRemaining: 3, timeRemaining: 40, stalled: false, culminated: false,
      concentration: 1.5, singleMain: true, productive: true, decisive: true, share: 0.6 },
    distress: { ...base, partner: 'D', rendezvous: 'creek', collapse: true, trace: 'episode',
      collapseAt: 130, immobile: true, decisive: true, beatsObserve: true },
    mobility: { ...base, status: trucks ? 'available' : 'unavailable', capacity: 8, feasible: true,
      quietPickup: true, exposedRoute: false, dropShort: true,
      fetch: 2, load: 3, transit: 6, dismount: 2, footFinish: 4 }
  };
}
const run = p => assess(true, null, ctx, p);
let vetoes = 0;
function reject(p) { assert.equal(run(p).eligible, false); vetoes++; }
for (const respawn of [false,true]) for (const trucks of [0,2]) {
  const p = fixture(respawn, trucks);
  const prior = Object.freeze({});
  for (const flag of [undefined,false,0]) assert.equal(assess(flag, prior, null, null), prior);
  const before = structuredClone(p), expected = run(p);
  assert.equal(expected.mobility, trucks ? 'urgentRelief' : 'foot');
  assert.deepEqual(run(p), expected);
  assert.deepEqual(p, before);
  for (const secret of ['world','trucks','respawn','soldiers','enemySupply']) {
    for (const value of [0,999]) assert.deepEqual(run({ ...p, [secret]:value }), expected);
    const altered = structuredClone(p);
    for (const obj of [altered, altered.rf, altered.roster, altered.mobility, altered.terrain]) {
      Object.defineProperty(obj, secret, { get() { throw Error(secret); } });
    }
    assert.deepEqual(run(altered), expected);
  }
}
for (const footUpper of [8,12,15,16,17,18,19,22,27,35]) {
  const p = fixture();
  p.terrain.footUpper = footUpper;
  assert.equal(run(p).mobility, footUpper <= 17 ? 'foot' : 'urgentRelief');
  assert.equal(run(p).etaUpper, Math.min(footUpper,17));
}
for (const [key,patches] of Object.entries({
  roster: [{ reserve:true },{ main:true },{ protected:true },{ released:false },{ ready:false },
    { supportConfirmed:false },{ leaving:'hill' },{ garrison:'hill' },{ at:69 }],
  terrain: [{ passable:false },{ safeFinish:false },{ epoch:'old' },{ side:1 }],
  axis: [{ lossUpper:4 },{ timeRemaining:17 },{ viableFloor:17 },{ procedureLegal:false },
    { concentration:1.49 },{ stalled:true },{ culminated:true },{ dwellClear:false }],
  distress: [{ collapseAt:117 },{ at:84 },{ rendezvous:'objective' },{ immobile:false },
    { partner:'S' },{ beatsObserve:false },{ trace:'' }],
  mobility: [{ status:'halted' },{ status:'moving' },{ at:84 },{ mission:'old' }]
})) for (const patch of patches) {
  const p = fixture();
  Object.assign(p[key],patch);
  reject(p);
}
for (const patch of [{ exposedRoute:true },{ quietPickup:false },{ capacity:6 },
  { dropShort:false },{ transit:NaN },{ feasible:false }]) {
  const p = fixture();
  Object.assign(p.mobility,patch);
  assert.equal(run(p).mobility,'foot');
  p.terrain.footUpper = 30;
  reject(p);
}
const p = fixture();
p.roster.leaving = 'hill';
p.distress.lostPosition = 'hill';
p.distress.collapseAt = 120;
assert.equal(run(p).collapseTrace,'episode');
p.roster.garrison = 'hill';
reject(p);
p.handover = { ...base, objective:'hill', successor:'H', ack:true, viable:true };
assert.ok(run(p).eligible);
p.handover.ack = false;
reject(p);
const q = fixture();
q.kind = 'effort';
assert.ok(run(q).eligible);
for (const patch of [{ stalled:true },{ culminated:true },{ productive:false },{ share:0.59 }])
  reject({ ...q, axis:{ ...q.axis, ...patch } });
q.kind = 'stage';
reject(q);
q.terrain.protectedArea = true;
q.purpose = 'await handover';
q.expiresAt = 140;
assert.ok(run(q).eligible);
q.kind = 'garrison';
Object.assign(q.axis, { gap:true, viableOnArrival:true, gapAt:125 });
assert.ok(run(q).eligible);
q.axis.gapAt = 124;
reject(q);
q.axis.gapAt = 125;
q.rf.events.splice(2,0,{ kind:'pending', at:40, id:'R' });
q.rf.events.splice(4,0,{ kind:'arrival', at:70, id:'R', squad:'S', epoch:'E', area:'HQ', post:null });
q.rf.events.forEach((e,i) => { e.seq = i+1; });
q.rf.through = 7;
q.rf.pool -= 8;
reject(q);
q.arrival = 'R';
q.axis.gapAt = 130;
assert.ok(run(q).eligible);
assert.equal(run(q).lateAssignment, false);
assert.equal(assess(true,null,{ ...ctx, now:101 },q).lateAssignment, true);
const slow = fixture();
slow.mobility.footFinish = 12;
assert.equal(run(slow).mobility, 'foot');
slow.terrain.footUpper = 30;
assert.equal(run(slow).etaUpper, 25);
slow.mobility.footFinish = 17;
reject(slow);
console.log('10/10 modes (5 foot, 5 lift), 4 arms, 20 hidden probes, '+vetoes+' vetoes, arrival 30/31 OK');
