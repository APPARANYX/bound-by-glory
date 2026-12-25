'use strict';
const assert = require('node:assert/strict');
const {score} = require('./score.cjs');
const on = {axisScorer:true};
function picture() {
  const report = key => ({key,side:'blue',source:'report-'+key,observedAt:200,receivedAt:200,epoch:1});
  const axes = ['A','B'].map(key=>({...report(key),active:true,culminated:key==='A',
    decisive:true,weakness:1,contactAt:200,stalled:false,distance:20,reliability:1,
    terrain:{access:'reported-passable',cover:'continuous',observedAt:200,travelSeconds:10}}));
  const squads = ['one','two','three','r'].map(key=>({...report(key),size:8,strength:1,
    axis:'A',role:key==='r'?'reserve':'line',effect:key==='r'?'reserve':'seize',
    protected:false,movable:true,distress:false,contact:false,healthyMain:false}));
  const plans = ['hold','consolidate','shift'].map((course,i)=>({
    ...report(course),course,procedureLegal:true,axis:i===2?'B':'A',
    value:1,chance:i===2?.95:.1,ceded:0,loss:i===2?1:2,seconds:i===2?20:80,uncertainty:0,
    tasks:squads.map(({key,effect})=>({key,axis:i===2&&key!=='r'?'B':'A',
      effect:i===1&&key!=='r'?'hold':effect}))}));
  return {now:200,side:'blue',since:100,focus:'A',axes,squads,plans,
    epochs:Object.fromEntries([...axes,...squads,...plans].map(x=>[x.key,1]))};
}
function run() {
  const trap = new Proxy({},{get(){throw Error('off read')}});
  for (const flags of [undefined,{}, {axisScorer:false}]) assert.equal(score(flags,trap),undefined);
  const p = picture(), prior = structuredClone(p);
  const result = score(on,p);
  assert.equal(result.choice,'shift');
  assert.deepEqual(p,prior);
  assert.deepEqual(score(on,p),result);
  const cases = [
    x=>x.terrain=null, x=>x.terrain.access='blocked', x=>x.terrain.observedAt=169,
    x=>x.weakness=null, x=>x.epoch=0, x=>x.contactAt=184, x=>x.receivedAt=201,
    x=>x.observedAt=169, x=>x.culminated=true, x=>x.closedAt=39,
    (x,c)=>c.loss=4.01, (x,c)=>c.seconds=151, (x,c)=>c.procedureLegal=false,
    (x,c)=>c.tasks[0].axis='A', (x,c)=>c.tasks[0].key='two',
    (x,c)=>c.tasks[3]={key:'r',axis:'B',effect:'seize'},
    (x,c,p)=>p.squads[0].contact=true, (x,c,p)=>p.since=141,
    (x,c,p)=>p.consolidating=true,
    (x,c)=>{c.tasks[0].effect=c.tasks[1].effect='hold'}
  ];
  for (const change of cases) {
    const q=picture();
    change(q.axes[1],q.plans[2],q);
    const r=score(on,q);
    assert.equal(r.choice,'consolidate',String(change));
    assert.ok(r.rows[2].reason,String(change));
  }
  console.log('shift',result.rows[2].raw,'consolidate',result.floor,'vetoes',cases.length);
}
if (require.main===module) run();
module.exports={picture,on};
