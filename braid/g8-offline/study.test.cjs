'use strict';
const assert = require('node:assert/strict');
const {freeze,study} = require('./study.cjs');
const pictures = Array.from({length:12},(_,i)=>({
  battle:'b'+i,fork:'f'+i,arm:i%2?'foot':'truck',main:'hill',other:'ford',
  spare:'s',horizon:90,dualThreat:true,protectedExit:true,freeNonReserve:true,
  credible:true,healthyMain:true,concentrated:true,knownStrength:true,legalContrast:true
}));
const manifest = freeze(pictures);
assert.throws(()=>freeze([...pictures,pictures[0]]));
assert.throws(()=>freeze([{...pictures[0],knownStrength:false}]));
function trial(change=()=>{}) {
  const records = new Map();
  for (const [i,p] of manifest.entries()) {
    const branch = (kind,distance,until)=>({
      fork:p.fork,main:p.main,spare:p.spare,kind,complete:true,defender:'d',
      losses:1,seconds:110,capture:null,held:Array.from({length:90},(_,t)=>t<until?'d':null),
      progress:Array.from({length:91},(_,t)=>t>=60?distance:0)
    });
    const control = {...branch('observe',0,10),arrival:30};
    const treatment = {...branch('demonstration',i<6?15:0,i<6?60:0),
      result:i<6?'completed':['refused','aborted','failed','timeout'][i%4]};
    change(treatment,control,i);
    records.set(p.fork,{control,treatment});
  }
  return study(manifest,records);
}
const base = trial();
assert.equal(base.total.wins,6);
assert.equal(base.numeric,true);
assert.deepEqual(base,trial());
assert.equal(base.byArm.foot.n,6);
for (const mutate of [
  (t,c)=>{c.held=t.held;c.arrival=null},
  t=>{t.held[30]=null},t=>{t.held[59]='other'},
  t=>{[t.progress[60],t.progress[61]]=[0,15]},
  (t,c)=>{c.progress=t.progress},(t,c)=>{c.arrival=60}
]) assert.equal(trial(mutate).total.wins,0);
assert.equal(trial(t=>{t.progress.fill(0);t.capture=60}).total.wins,6);
for (const k of ['seconds','losses']) assert.equal(trial(t=>t[k]++).numeric,false);
for (const k of ['fork','complete','defender','progress'])
  assert.equal(trial((t,c,i)=>{if (!i) delete t[k]}).numeric,null);
assert.equal(study([],new Map()).numeric,null);
console.log('Synthetic only',base.total,'6 negative controls rejected',base.causal);
