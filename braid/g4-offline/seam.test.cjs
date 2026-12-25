'use strict';
const assert=require('node:assert/strict');
const {preview,required}=require('./seam.cjs');
const {picture}=require('./score.test.cjs');
const flags=Object.fromEntries(required.map(k=>[k,true]));
const prior=Object.freeze({prior:true});
function poison(){throw Error('unexpected read')}
for(const key of required){
  for(const value of [false,undefined])
    assert.equal(preview({...flags,[key]:value},prior,poison,poison),prior);
}
assert.equal(preview(flags,prior,poison,null),prior);
function sample(){
  const p=picture();
  const scope={side:p.side,axis:'B',approach:'west',mobility:'foot',direction:'out'};
  const trip={...scope,source:'patrol',observation:'1',observedAt:195,receivedAt:198,
    kind:'traversed',complete:true,travelSeconds:10,cover:'continuous',exposedSeconds:0};
  return {picture:p,brief:'blitzkrieg',ledger:{last:{A:{},B:{}}},
    approaches:new Map([['B',{...scope,position:{...p.squads[0],x:1,z:2},
      origin:{x:0,z:2,radius:2},reports:[trip]}]])};
}
// A contract double tests the adapter without requiring the unmerged G3 branch.
function contract(flags,l,now,input){
  const {side,axis,direction,mobility}=input;
  const [{approach}]=input.approaches;
  return {last:{[axis]:{terrain:[{side,axis,direction,mobility,approach,
    assessment:{access:'reported-passable',observedAt:195,travelSeconds:10,cover:'continuous'},
    fromReportedPosition:'reported-passable',originAge:0,reason:'complete'}]}}};
}
function check(view){
  const run=s=>preview(flags,prior,()=>s,view);
  const s=sample(),before=structuredClone(s), first=run(s);
  assert.equal(first.comparison.choice,'shift');
  assert.deepEqual(s,before);
  for(const field of ['world','enemy','terrain','soldiers','alive','orders','rng'])
    Object.defineProperty(s.picture,field,{get:poison});
  Object.defineProperty(s.picture.axes[1],'terrain',{get:poison});
  Object.defineProperty(s.picture.squads[0],'liveSize',{get:poison});
  assert.deepEqual(run(s),first);
  const empty=sample();
  empty.approaches.clear();
  assert.equal(run(empty).comparison.choice,'consolidate');
  assert.deepEqual(run(sample()),first);
  for(const change of [
    s=>s.picture.axes[1].contactAt=184,
    s=>s.approaches.get('B').position.epoch=2,
    s=>s.picture.squads[0].size=undefined,
    s=>s.ledger.last.B.terrain=[],
    s=>s.picture.epochs.one=0
  ]){
    const bad=sample();
    change(bad);
    assert.notEqual(run(bad).comparison.choice,'shift');
  }
  return run;
}
check(contract);
for(const change of [t=>t.fromReportedPosition='unknown',t=>t.mobility='truck']){
  const badView=(...args)=>{
    const v=contract(...args);
    change(v.last.B.terrain[0]);
    return v;
  };
  assert.equal(preview(flags,prior,sample,badView).comparison.choice,'consolidate');
}
console.log('disabled identity, reported strength, evidence age and restart passed');
if(process.argv[2]){
  const {view}=require(require('node:path').resolve(process.argv[2]));
  const run=check(view);
  for(const change of [a=>a.position.x=3,a=>a.reports[0].mobility='truck',
    a=>a.reports[0].axis='A',a=>a.reports[0].direction='in',
    a=>a.reports[0].side='red',a=>a.reports[0].observedAt=169,
    a=>a.reports[0].receivedAt=201,a=>a.reports[0].kind='blocked']){
    const s=sample();
    change(s.approaches.get('B'));
    assert.equal(run(s).comparison.choice,'consolidate');
  }
  console.log('external G3 view passed positive and eight negative controls');
} else console.log('external #1166 comparison skipped (supply terrain-ledger.js path)');

for(const change of [
  p=>p.plans.shift(),
  p=>p.plans[2].observedAt=184,
  p=>p.axes[1].epoch=-1,
  p=>p.squads[0].healthyMain=undefined,
  p=>Object.assign(p.plans[2].tasks[0],{effect:'support',name:'flank',axis:'A',focus:'B'})
]){
  const s=sample();
  change(s.picture);
  assert.notEqual(preview(flags,prior,()=>s,contract).comparison.choice,'shift');
}
