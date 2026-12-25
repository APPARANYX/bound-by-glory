'use strict';
const assert=require('node:assert/strict');
const {picture,on}=require('./score.test.cjs');
const {profiles,briefs,compareDoctrine}=require('./profiles.cjs');
const p=picture();
Object.assign(p.plans[1],{chance:.25,loss:1,seconds:50});
Object.assign(p.plans[2],{chance:.55,loss:4,seconds:15});
Object.assign(p.axes[1],{distance:60,reliability:.7});
p.axes[1].terrain.cover='none';
const run=name=>compareDoctrine(on,p,name);
for(const [name,weights] of Object.entries(profiles)){
  assert.equal(weights.reduce((a,b)=>a+b),100);
  assert.ok(Object.isFrozen(weights));
  const r=run(name);
  assert.equal(r.choice,name==='blitzkrieg'?'shift':'consolidate');
  assert.deepEqual(r.rows.map(x=>x.reason),run('defensive').rows.map(x=>x.reason));
  console.log(name,r.choice,r.rows[2].raw-r.floor);
}
for(const [brief,name] of Object.entries(briefs)) assert.deepEqual(run(brief),run(name));
assert.equal(run('German').choice,null);
assert.equal(compareDoctrine({},null,'unknown'),undefined);
p.plans[2].procedureLegal=false;
for(const brief of Object.keys(briefs)) assert.equal(run(brief).choice,'consolidate');
