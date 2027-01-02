'use strict';
// Standalone design fixtures. No runtime binding, battle runner or promotion API.
const assert = require('node:assert/strict');
const early = ['evidenceAge', 'ownForceReports', 'axisLedger', 'defendObserve', 'pullBackObserve'];
const later = ['relief', 'profiles', 'ca1', 'ca2', 'ca3', 'ca4', 'terrainIntel',
  'routeCover', 'axisScorer', 'strongpoint', 'cohesion', 'logistics', 'fix'];
const keys = [...early, ...later];

function resolve(input) {
  if (Object.keys(input).some(k => !keys.includes(k) || typeof input[k] !== 'boolean')) return null;
  const effective = keys.filter(k => input[k] === true &&
    (!early.slice(3).includes(k) || input.axisLedger === true));
  for (const k of later) {
    if (input[k] && !keys.slice(0, keys.indexOf(k)).every(p => input[p])) return null;
  }
  return effective;
}

assert.deepEqual(resolve({}), []);
for (const bad of [{extra:true}, {axisLedger:'false'}, {fix:1}]) assert.equal(resolve(bad), null);
let accepted = 0;
const total = 2 ** keys.length;
for (let n = 0; n < total; n++) {
  const input = Object.fromEntries(keys.map((k,i) => [k, !!(n & (1 << i))]));
  const result = resolve(input);
  // Independent oracle: arbitrary first five bits or an uninterrupted low-bit run.
  if (n >= 32 && (n & (n + 1)) !== 0) {
    assert.equal(result, null);
    continue;
  }
  accepted++;
  const mask = n & 4 ? n : n & 3;
  assert.deepEqual(result, keys.filter((_,i) => mask & (1 << i)));
  assert.deepEqual(result, resolve(Object.fromEntries(keys.filter(k => input[k]).map(k => [k,true]))));
}
assert.equal(accepted, 32 + later.length);
console.log({total, accepted, refused: total - accepted});

const fixture = {
  now:51, observed:36, sent:40, received:51, epoch:2, side:'us',
  writer:'force', channel:'Core.sendOrder', active:1, vetoOverridden:false,
  intent:{effect:'observe', area:'A', expires:111},
  orders:['A'], hiddenSwapOrders:['A'], off:['B'], previous:['B'],
  reset:[], clean:[], procedureLegal:true, menOK:true, timeOK:true,
  study:'untouched', priorUse:false, posted:1, started:2,
  lock:'synthetic-A', resultLock:'synthetic-A', bars:1, resultBars:1, complete:true
};
// Illustrative single hot decision. The paired artifacts below are synthetic.
function consistent(x) {
  return [x.observed,x.sent,x.received,x.now].every(Number.isFinite) &&
    0 <= x.observed && x.observed <= x.sent && x.sent <= x.received &&
    x.received <= x.now && x.now - x.observed <= 15 && x.epoch === 2 && x.side === 'us' &&
    x.writer === 'force' && x.channel === 'Core.sendOrder' && x.active === 1 &&
    x.vetoOverridden === false && Object.keys(x.intent).sort().join() === 'area,effect,expires' &&
    x.intent.expires > x.now && x.intent.effect === 'observe' && x.intent.area === 'A' &&
    [['orders','hiddenSwapOrders'],['off','previous'],['reset','clean']].every(([a,b]) =>
      Array.isArray(x[a]) && JSON.stringify(x[a]) === JSON.stringify(x[b])) &&
    x.procedureLegal === true && x.menOK === true && x.timeOK === true &&
    x.study === 'untouched' && x.priorUse === false && x.posted < x.started &&
    x.lock === fixture.lock && x.resultLock === x.lock && x.bars === 1 &&
    x.bars === x.resultBars && x.complete === true;
}
assert.equal(consistent(fixture), true);
const faults = [
  {observed:35}, {observed:52}, {observed:null}, {received:52}, {epoch:1}, {side:'ge'},
  {writer:'second'}, {active:2}, {channel:'direct'}, {vetoOverridden:true},
  {intent:{...fixture.intent, cover:4}}, {hiddenSwapOrders:['B']},
  {off:['A']}, {reset:['old belief']}, {procedureLegal:false}, {menOK:false}, {timeOK:false},
  {study:'calibration'}, {priorUse:true}, {posted:2}, {resultLock:'other'},
  {resultBars:2}, {complete:false}
];
for (const fault of faults) assert.equal(consistent({...fixture,...fault}), false);
console.log({rejectedFaults:faults.length, decision:'HOLD'});

// Optional diagnostic on a separate checkout of #1150 or a future integration.
// Pass an absolute path to the trusted checkout's braid/braid.js.
if (process.argv[2]) {
  const {Runtime,KIND} = require(process.argv[2]);
  const rt = new Runtime();
  rt.spawn({id:'hq',kind:KIND.FORCE});
  rt.spawn({id:'sq',kind:KIND.SQUAD,parent:'hq'});
  rt.t = 51;
  rt.deliver({from:1,to:0,kind:'objective',data:{id:'A',owner:'ge',observedAt:18}});
  console.log('delivery', rt.objBelief[0]);
  rt.reset(1);
  assert.equal(rt.objBelief[0]?.A, undefined, 'old objective survived reset');
}
