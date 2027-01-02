'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {assess} = require('./belief.cjs')
const at = now => ({now,squad:'A',epoch:1,start:0})
const row = (at,extra={}) => ({squad:'A',epoch:1,at,received:at,size:5,n:5,unknown:0,
  losses:0,transfers:0,breaks:0,isolated:0,supported:true,unable:false,pressure:'none',
  band:'high',...extra})
const a=row(0), b=row(10,{breaks:1})
const episode=assess(at(10),[a,b])
test('sustained, urgent, weakening and G2 precedence',()=>{
  assert.equal(episode.state,'distress')
  const urgent=row(1,{unable:true,pressure:'close',losses:1})
  assert.equal(assess(at(1),[urgent]).state,'collapse')
  assert.equal(assess(at(1),[urgent],null,true).state,'g2')
  const weak=row(10,{losses:1,n:4,size:4,supported:false})
  assert.equal(assess(at(10),[weak,a]).state,'collapse')
  assert.deepEqual(assess(at(10),[b,a,b]),episode)
})
test('no manufactured distress',()=>{
  for(const rows of [[b],[b,{...b,received:11}],[a,row(9,{breaks:1})],
    [a,{...b,epoch:2}],[a,{...b,squad:'B'}],[a,{...b,received:13}],
    [a,row(5,{band:'mid'}),b],[a,b,row(10)],[a,row(10,{n:3,unknown:2})],
    [a,row(10,{transfers:1,size:4,n:4})],[a,{...b,breaks:9}]])
    assert.equal(assess(at(12),rows).trigger,false)
  assert.equal(assess(at(25),[a,b]).trigger,true)
  assert.equal(assess(at(26),[a,{...b,received:26}]).trigger,false)
  assert.equal(assess(at(31),[a,row(25,{isolated:1,supported:false})]).trigger,false)
})
test('silence, victory, survivor bias and expiry cannot clear alone',()=>{
  const low=t=>row(t,{band:'low'})
  const silent=assess(at(70),[],episode)
  assert.equal(silent.since,10)
  assert.equal(silent.state,'unknown')
  assert.equal(assess(at(69),[low(54),low(69)],episode).since,10)
  for(const rows of [[low(56),low(70)],[{...low(70),victory:true}],
    [low(55),{...low(70),breaks:1}],[low(55),{...low(70),n:4,unknown:1}],
    [low(55),row(60),low(70)]]) assert.equal(assess(at(70),rows,episode).since,10)
  assert.equal(assess(at(70),[low(55),low(70)],silent).since,null)
  const reassigned=assess({...at(70),epoch:2,start:60},[low(55),low(70)],episode)
  assert.equal(reassigned.sample,null)
  assert.equal(reassigned.since,10)
  assert.throws(()=>assess({...at(9),epoch:2},[],episode),/reset before rewind/)
})
test('round trip high and low boundaries with isolation',()=>{
  const {poll}=require('./local.cjs')
  function report(t, stress, split=false) {
    const meta=row(t)
    const replies=Array.from({length:5},(_,i)=>({ ...meta,id:String(i),stress,
      isolated:split && i===0,broke:false }))
    return {...poll(meta,replies),received:t}
  }
  const risk=assess(at(10),[report(0,.6),report(10,.6,true)])
  assert.equal(risk.trigger,true)
  const recovered=assess(at(70),[report(55,.4),report(70,.4)],risk)
  assert.equal(recovered.state,'steady')
  assert.equal(recovered.recoveryAge,15)
})

test('delayed reports cannot clear a squad before a post-deadline observation',()=>{
  const calm=(at,received)=>row(at,{received,band:'low'})
  const late=[calm(54,55),calm(69,71)]
  const pending=assess(at(71),late,episode)
  assert.equal(pending.state,'recovering')
  assert.equal(pending.protectedUntil,70)
  assert.equal(pending.recoveryAge,15)
  assert.equal(assess(at(72),[...late,calm(71,72)],pending).state,'steady')
})

test('assignment losses must stay stable through recovery and count only once',()=>{
  const hit=row(10,{losses:1,unable:true,pressure:'pinned'})
  const hurt=assess(at(10),[hit])
  const calm=(t,losses=1)=>row(t,{band:'low',losses})
  const clear=assess(at(70),[calm(55),calm(70)],hurt)
  assert.equal(clear.since,null)
  assert.equal(clear.state,'steady')
  assert.equal(clear.sample.losses,1)
  for(const changed of [0,2]){
    const pair=[calm(55),calm(70,changed)]
    const pending=assess(at(70),pair,hurt)
    assert.equal(pending.state,'recovering')
    assert.equal(pending.recoveryAge,0)
    assert.equal(assess(at(85),[...pair,calm(85,changed)],pending).state,'steady')
  }
  const high=t=>row(t,{losses:1})
  assert.equal(assess(at(20),[high(10),high(20)]).state,'strained')
  assert.equal(assess(at(20),[high(10),row(20,{losses:2})]).state,'distress')
})
