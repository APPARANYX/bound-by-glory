'use strict';
const assert = require('node:assert/strict');
const {replay} = require('./replay.cjs');
const flags = {fixMission:true,dependenciesReady:true};
const prior = Object.freeze({orders:[]});
const run = data=>replay(prior,flags,()=>data);
function journal(mode='fix') {
  const effect={fix:'retain defender',feint:'divert defender',screen:'report approach'}[mode];
  const common={epoch:'E',area:'ford',squad:'S',focus:'ridge',beneficiary:'A'};
  const mission={...common,mode,effect,purpose:'protect ridge opening',
    consequence:'loss of ford access',prediction:effect,alternative:'static guard',
    exit:'consolidate',lossLimit:1,limit:90};
  const plan={key:'P',axis:'ridge',course:'hold'};
  const frames=[0,20,40,60,80,90,100].map(now=>({
    ...common,now,mode,effect,losses:[],additions:0,secondaryAssaults:0,otherFixes:0,
    g4:{choice:'P',rows:[{...plan,main:6,eligible:10,gain:.3,raw:.7}]},
    g5:{...plan,procedureLegal:true,g5:{kind:'bypass'},tasks:[
      {key:'A',effect:'seize',axis:'ridge'},
      {key:'S',effect:'observe',axis:'ford'},
      {key:'B',effect:'support',name:'protect main',axis:'ridge',focus:'ridge'}
    ]},
    report:{...common,source:'s'+now,observed:now,received:now,useful:true,
      localConsent:true,distress:false,culminated:false,stuck:false,healthyAttack:true,
      ready:true,duty:'spare',reserve:false,garrison:false,containing:false,
      protectedExit:true,access:true,profileAllows:true,capable:true,strength:5,
      credible:true,dualThreat:true}
  }));
  return {mission,frames};
}
const base=run(journal());
assert.deepEqual(base,run(journal()));
assert.equal(base.seconds,90);
assert.equal(base.events.length,2);
assert.equal(base.events[1].status,'expiry');
for (const key of ['enemy','terrain','own']) {
  const j=journal();
  for (const f of j.frames) Object.defineProperty(f,key,{get(){throw Error(key)}});
  assert.deepEqual(run(j),base);
}
for (const off of [undefined,{}, {...flags,fixMission:false},{...flags,dependenciesReady:false}])
  assert.equal(replay(prior,off,()=>assert.fail()),prior);
const faults=[
  f=>f.squad='replacement',f=>f.additions++,f=>f.effect='seize',f=>f.mode='support',
  f=>f.otherFixes++,f=>f.secondaryAssaults++,f=>f.epoch='new',
  f=>f.g4.rows[0].main=5.99,f=>f.g4.choice=null,f=>f.g5.procedureLegal=false,
  f=>f.g5.g5.kind='contain',f=>f.g5.tasks[1].effect='seize',
  f=>delete f.g5.tasks[2].name,f=>f.g5.tasks[2].axis='ford',
  ...['reserve','garrison','containing','distress','stuck','culminated'].map(k=>f=>f.report[k]=true),
  ...['localConsent','ready','healthyAttack','protectedExit','profileAllows','capable',
    'access','credible','dualThreat'].map(k=>f=>f.report[k]=false),
  f=>f.report.strength=null,f=>f.report.observed=-1,f=>f.report.received++,
  f=>f.report.duty='main',f=>f.report.epoch='old'
];
for (const fault of faults) {
  for (const i of [0,1]) {
    const j=journal('feint');
    fault(j.frames[i]);
    const row=run(j);
    assert.equal(row.events.at(-1).status,i?'abort':'refused',String(fault));
    assert.equal(row.seconds,20*i);
    assert.equal(row.events.length,i+1);
  }
}
for (const key of ['purpose','prediction','consequence','limit','lossLimit','exit']) {
  const j=journal();
  delete j.mission[key];
  assert.equal(run(j).events[0].status,'refused');
}
const casualty=journal();
const loss={id:'loss',epoch:'E',squad:'S',at:12};
casualty.frames[1].losses=[loss];
casualty.frames[2].losses=[loss,{...loss,id:'late',at:17}];
assert.equal(run(casualty).seconds,20);
assert.deepEqual(run(casualty).losses.map(l=>[l.at,l.received]),[[12,20],[17,40]]);
const relay=journal();
relay.frames[1].report.source='s0';
assert.equal(run(relay).seconds,30);
const screen=journal('screen');
screen.frames[0].report.strength=null;
screen.frames[1].report.approachObserved=true;
assert.equal(run(screen).events.at(-1).status,'success');
const feint=journal('feint'), decision=feint.frames[3];
decision.report.response=feint.mission.effect;
decision.opening={source:'a',observed:45,received:60,epoch:'E',focus:'ridge',gain:true};
assert.equal(run(feint).seconds,60);
assert.equal(run(feint).confidence,'consistent only');
decision.opening.observed=44;
assert.equal(run(feint).seconds,90);
decision.opening.observed=60;
decision.opening.source='s60';
assert.equal(run(feint).seconds,90);
console.log(faults.length,'start refusals and mid-mission stops each, 6 contract faults, 3 hidden guards, 4 off checks, screen, feint, late costs, timeout and expiry OK');
