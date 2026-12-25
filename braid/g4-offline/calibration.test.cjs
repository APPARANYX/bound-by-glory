'use strict';
// Independent synthetic observer. Never imported by the decision code.
const assert = require('node:assert/strict');
const {picture,on}=require('./score.test.cjs');
const {score}=require('./score.cjs');
const run=p=>score(on,p);
const chosen=p=>run(p).choice;
const row=(p,key)=>run(p).rows.find(r=>r.key===key);
const clone=structuredClone;

// Eligibility and observer follow-ups fixed independently of the winning plan.
const opportunities=[
  ['shift',20,15,150,false],['open',70,0,60,true],
  ['shift',130,22,80,false],['open',180,16,35,false],
  ['shift',110,0,150,false]
];
const shifts=[];
for (const [course,distance,metres,after,captured] of opportunities) {
  const p=picture(), b=p.axes[1], c=p.plans[2];
  b.active=course==='shift';
  b.distance=distance;
  c.course=course;
  if(distance===110) Object.assign(c,{chance:.15,loss:4,seconds:140});
  for(const field of ['hiddenEnemy','hiddenTerrain','unseenOwnForce']){
    const q=clone(p);
    q[field]=[{strength:999,blocked:true}];
    assert.deepEqual(run(q),run(p));
    Object.defineProperty(q,field,{get(){throw Error(field)}});
    assert.deepEqual(run(q),run(p));
  }
  if(chosen(p)===c.key) shifts.push({from:'A',to:'B',at:p.now,end:600,
    events:[{axis:'B',time:p.now+after,metres,captured}]});
}
function productivity(changes,n){
  const failures=changes.filter(s=>!s.events.some(e=>e.axis===s.to && e.time>=s.at &&
    e.time<=Math.min(s.end,s.at+150) && (e.metres>=15 || e.captured===true))).length;
  if(failures) return 'FAIL';
  if(changes.length<4 || n<4) return 'PENDING';
  return changes.length/n>=.5 && 1-failures/changes.length>=.5 ? 'PASS':'FAIL';
}
assert.equal(shifts.length,4);
assert.equal(productivity(shifts,5),'PASS');
assert.equal(productivity(shifts,9),'FAIL');
assert.equal(productivity(shifts.slice(1),5),'PENDING');
for(const mutate of [s=>s.end=349,s=>s.events[0].time++,s=>s.events[0].axis='A']){
  const bad=clone(shifts);
  mutate(bad[0]);
  assert.equal(productivity(bad,5),'FAIL');
}

// Retain the prior focus in the ledger after transfer. Even a better proposal
// must clear dwell, the old-axis exclusion and a positive balance change.
const q=picture();
assert.equal(chosen(q),'shift');
q.focus='B';
q.since=200;
for(const s of q.squads) if(s.role==='line') s.axis='B';
q.plans[0].axis=q.plans[1].axis='B';
q.plans[2].axis='A';
for(const plan of q.plans) for(const t of plan.tasks)
  if(t.key!=='r') t.axis=plan.axis;
const a=q.axes[0];
a.culminated=false;
a.closedAt=200;
for(const now of [201,259,260,359,360,370]){
  q.now=now;
  for(const r of [...q.axes,...q.squads,...q.plans]) r.observedAt=r.receivedAt=now;
  for(const x of q.axes) x.contactAt=x.terrain.observedAt=now;
  assert.equal(chosen(q),'hold');
}
a.changedFor=200;
assert.equal(chosen(q),'shift');
for(const delta of [-.001,0,.001]){
  q.plans[2].chance=.15+delta;
  q.plans[2].loss=3;
  q.plans[2].seconds=100;
  assert.equal(chosen(q),'hold');
}

const r=picture(), x=r.axes[0], c=r.plans[2];
c.course='reinforce';
c.axis='A';
for(const t of c.tasks) Object.assign(t,{axis:'A',effect:'seize'});
Object.assign(x,{ground:20,cost:0,contactShare:.5});
assert.equal(chosen(r),'consolidate');
x.culminated=false;
assert.equal(chosen(r),c.key);
assert.equal(row(r,c.key).trigger,'exploit');
x.ground=19;
assert.ok(row(r,c.key).reason);
x.lost=true;
for(const t of c.tasks) t.effect='hold';
assert.equal(row(r,c.key).trigger,'plug');
x.contactAt=184;
assert.ok(row(r,c.key).reason);

const d=picture(), distress=d.squads[0];
distress.distress=true;
const observe=clone(d.plans[1]);
observe.key=observe.course='observe';
Object.assign(observe.tasks[0],{effect:'observe',until:260});
d.epochs.observe=1;
d.plans.push(observe);
assert.equal(chosen(d),'observe');
const alt=d.plans[2];
alt.course='pullBack';
Object.assign(d.axes[1],{safer:true,disengage:true});
alt.tasks=clone(observe.tasks);
Object.assign(alt.tasks[0],{effect:'withdraw',axis:'B'});
assert.equal(chosen(d),alt.key);
d.axes[1].disengage=false;
assert.equal(chosen(d),'observe');
distress.movable=false;
Object.assign(d.axes[0],{culminated:false,rendezvous:'rear',ratio:1.5,collapseIn:21});
Object.assign(alt,{course:'relieve',axis:'A',partner:'one',tasks:clone(observe.tasks)});
Object.assign(alt.tasks[1],{effect:'relieve',area:'rear'});
assert.equal(chosen(d),alt.key);
alt.seconds=21;
assert.equal(chosen(d),'observe');

// Inputs are synthetic per-axis preserve totals in Sonnet's units, not battle results.
// Include every axis even when focus moved. G1 consolidation is separately matched.
function metrics(record){
  const total=key=>record.axes.reduce((n,x)=>n+x[key],0);
  return {E:total('longEpisodes')/total('episodes'),D:total('badWindows')/total('axisWindows'),
    L:100*total('lostLong')/total('manMinLong'),seconds:60*total('longMin'),
    T:total('longMin')/record.battleMin};
}
function check(base,current,g1){
  const b=metrics(base), v=metrics(current);
  if(!base.captures || !base.losses || !Object.keys(b).every(k=>b[k]>0 &&
    Number.isFinite(b[k]) && Number.isFinite(v[k]))) return 'PENDING';
  return current.captures>=.9*base.captures && current.losses<=1.1*base.losses &&
    Object.keys(b).every(k=>v[k]<=1.1*b[k]) &&
    current.consolidation<=Math.min(1.25*g1.consolidation,g1.consolidation+60) &&
    current.unresolved<=g1.unresolved ? 'PASS':'FAIL';
}
for(const trucks of [0,2]) for(const respawn of [false,true]){
  const axis={episodes:5,longEpisodes:1,badWindows:4,axisWindows:12,
    lostLong:2,manMinLong:20,longMin:2};
  const base={trucks,respawn,axes:[clone(axis),clone(axis)],battleMin:20,
    captures:10+trucks,losses:20+Number(respawn)};
  const g1={consolidation:respawn?300:100,unresolved:1};
  const candidate={...clone(base),captures:base.captures-1,losses:base.losses+1,
    consolidation:g1.consolidation+(respawn?60:25),unresolved:1};
  assert.equal(check(base,candidate,g1),'PASS');
  for(const mutate of [v=>v.captures--,v=>v.losses+=2,v=>v.consolidation++,v=>v.unresolved++,
    v=>v.axes[1].longEpisodes++,v=>v.axes[1].badWindows++,v=>v.axes[1].lostLong++,
    v=>v.axes[1].longMin+=.5]){
    const v=clone(candidate);
    mutate(v);
    assert.equal(check(base,v,g1),'FAIL',String(mutate));
  }
  base.axes=[];
  assert.equal(check(base,candidate,g1),'PENDING');
}
console.log('controlled responses 4/5, productive 4/4, 15 hidden swaps invariant');
console.log('synthetic cells 4, rejected outcome faults 32/32. Battle effects PENDING');
