'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {picture} = require('./picture.cjs')
const flags = {cohesionReports:true,g2:true,g3:true,g4:true,g5:true,ca:true,kit:true}
const scope = {phase:'foot',side:'blue',squad:'A',epoch:1,axis:'west',start:0,now:10}
const stamp = {side:'blue',squad:'A',epoch:1,axis:'west',at:10,received:10}
const base = {...stamp,n:5,size:5,unknown:0,losses:0,transfers:0,isolated:0,
  supported:true,breaks:0,pressure:'pinned',band:'high',unable:false}
const inbox = [{...base,at:0},{...base,breaks:1}]
const exit = {...stamp,covered:true,safer:true,reachable:true,accepted:true,area:'rear'}
const aid = {...stamp,immobile:true,decisive:true,spent:false,legal:true,role:'line',
  free:true,main:false,reachable:true,rendezvous:'edge',ratio:1.5,stalled:false,eta:9,collapseIn:10}
const run = changes => picture(null,flags,{scope,inbox,eligiblePower:8,g2:false,
  protectedByG2:false,...changes})

test('protect, preserve denominator, separate watch and assault',()=>{
  const p=run()
  assert.deepEqual(p.g2,{distress:true,defaultCourse:'observe',review:true,alternative:null})
  assert.deepEqual(p.g4,{key:'A',axis:'west',distress:true,protected:true,eligiblePower:8,
    assaultPower:0,watchPower:4,confirmedLosses:0,recoverySeconds:0})
  assert.equal(run({previous:p.belief,scope:{...scope,now:11}}).g2.review,false)
  assert.equal(run({protectedByG2:true}).g2.review,false)
  const urgent=run({inbox:[{...base,unable:true,losses:1}]})
  assert.equal(urgent.g2.review,true)
  assert.equal(urgent.g4.watchPower,0)
  assert.equal(urgent.g4.confirmedLosses,1)
  assert.equal(run({g2:true,inbox:[]}).g2.defaultCourse,'observe')
})
test('reassignment preserves the deadline but requires new recovery evidence',()=>{
  const previous=run().belief
  const east={...scope,axis:'east',epoch:2,start:11}
  const calm=at=>({...base,axis:'east',epoch:2,at,received:at,band:'low',pressure:'none'})
  const next=(previous,now,inbox)=>run({previous,scope:{...east,now},inbox})
  const moved=next(previous,12,[calm(12)])
  assert.equal(moved.belief.protectedUntil,70)
  assert.equal(moved.g4.protected,true)
  assert.equal(moved.g4.assaultPower,0)
  assert.equal(moved.g2.review,false)
  const early=next(moved.belief,69,[calm(54),calm(69)])
  assert.equal(early.g4.recoverySeconds,15)
  assert.equal(early.g4.assaultPower,0)

  // Another assignment at 60 invalidates the earlier half of the pair.
  const old={...calm(55),received:70}
  const current={...calm(70),epoch:3,axis:'north'}
  const waiting=run({previous:moved.belief,scope:{...east,epoch:3,axis:'north',start:60,now:70},
    inbox:[old,current]})
  assert.equal(waiting.g4.recoverySeconds,0)
  assert.equal(waiting.g4.assaultPower,0)
  assert.equal(waiting.g2.review,true)
  for(const change of [{axis:'west'},{epoch:1},{side:'red'},{squad:'B'}]) {
    const mixed=next(moved.belief,70,[{...calm(55),...change},calm(70)])
    assert.equal(mixed.g4.assaultPower,0)
  }
  const ready=next(moved.belief,70,[calm(55),calm(70)])
  assert.equal(ready.belief.protectedUntil,null)
  assert.equal(ready.g4.assaultPower,5)
  assert.equal(ready.g4.eligiblePower,8)
})
test('transport and successive assignments keep the original recovery clock',()=>{
  const transit=run({previous:run().belief,scope:{...scope,phase:'transport',epoch:2,start:11,now:15}})
  const arrival=run({previous:transit.belief,scope:{...scope,epoch:3,start:17,now:20},inbox:[]})
  assert.equal(arrival.belief.protectedUntil,70)
  assert.equal(arrival.belief.sample,null)
  assert.equal(arrival.g4.protected,true)
})
test('recovery belongs to one battle, side and squad and clears on reset',()=>{
  const home={...scope,battleId:'first'}
  const reports=inbox.map(r=>({...r,battleId:'first'}))
  const previous=run({scope:home,inbox:reports}).belief
  assert.equal(previous.since,10)
  const repeated=run({scope:home,inbox:reports,exit:{...exit,battleId:'second'}})
  assert.equal(repeated.g2.alternative,null)
  for(const change of [{battleId:'second'},{side:'red'},{squad:'B'}]) {
    const other={...home,...change,now:12}
    assert.deepEqual(run({scope:other,previous,inbox:reports}),run({scope:other,inbox:[]}))
  }
  assert.equal(run({scope:home,previous:null,inbox:[]}).belief.since,null)
})
test('covered exit, local refusal and reported defensive relief',()=>{
  assert.equal(run({exit,aid}).g2.alternative.course,'pullBack')
  for(const change of [{accepted:false},{safer:false},{reachable:false},{covered:false},
      {epoch:0},{axis:'east'},{received:11},{area:null}])
    assert.equal(run({exit:{...exit,...change}}).g2.alternative,null)
  for(const pressure of ['pinned','surrounded']) {
    const result=run({aid,inbox:inbox.map(r=>({...r,pressure}))})
    assert.deepEqual(result.g2.alternative,{course:'relieve',effect:'defensive-reinforcement',area:'edge'})
  }
  for(const change of [{role:'reserve'},{role:'garrison'},{main:true},{free:false},
      {decisive:false},{stalled:true},{legal:false},{spent:true},{immobile:false},
      {reachable:false},{eta:10},{at:9},{rendezvous:''},{epoch:2},{ratio:1.49}])
    assert.equal(run({aid:{...aid,...change}}).g2.alternative,null)
})
test('last man, stale and transient evidence cannot authorize advance',()=>{
  const calm={...base,band:'low',pressure:'none'}
  assert.equal(run({inbox:[calm]}).g4.assaultPower,5)
  for(const reports of [[],[base],[{...calm,n:1,size:1,supported:false}],
      [{...calm,n:3,unknown:2}],[{...calm,unable:true}]])
    assert.equal(run({inbox:reports}).g4.assaultPower,0)
  const late=run({scope:{...scope,now:26},exit,aid})
  assert.equal(late.g2.alternative,null)
  assert.equal(late.g4.assaultPower,0)
})
test('hidden swaps and reset, no private reads',()=>{
  const expected=run({exit,aid})
  const trap=new Proxy({}, {get(){throw Error('hidden read')}})
  for (const hidden of [null,trap,99,-1]) {
    const swap={stress:hidden,x:hidden,z:hidden,men:hidden,world:hidden}
    assert.deepEqual(run({...swap,exit,aid,inbox:inbox.map(r=>({...r,...swap}))}),expected)
  }
  run({inbox:[]})
  assert.deepEqual(run({exit,aid}),expected)
})
test('disabled flags and absent dependencies do not touch evidence',()=>{
  const prior=Object.freeze({})
  const trap=new Proxy({}, {get(){throw Error('input read')}})
  for(const k of Object.keys(flags))
    assert.equal(picture(prior,{...flags,[k]:false},trap),prior)
  assert.equal(picture(prior,undefined,trap),prior)
})
test('side partition, transport and expiry are independent of strength',()=>{
  for(const p of [run({scope:{...scope,phase:'transport'}}),
      run({inbox:inbox.map(r=>({...r,side:'red'}))})]) {
    assert.equal(p.g2.distress,false)
    assert.equal(p.g4.assaultPower,0)
    assert.equal(p.g4.watchPower,0)
  }
  assert.equal(run({exit:{...exit,side:'red'}}).g2.alternative,null)
  const expired=run({previous:run().belief,scope:{...scope,now:70},inbox:[]})
  assert.equal(expired.g2.review,true)
  assert.equal(expired.g4.protected,false)
  assert.equal(expired.g4.assaultPower,0)
  assert.equal(expired.belief.protectedUntil,70)
})
test('local poll through delivered advisory and supported re-entry',()=>{
  const {poll}=require('./local.cjs')
  function deliver(at,stress,breakNow=false) {
    const meta={...base,at,pressure:'none'}
    const replies=Array.from({length:5},(_,i)=>({...meta,id:String(i),stress,
      broke:breakNow && !i,isolated:false}))
    return {...poll(meta,replies),side:scope.side,received:at}
  }
  const p=run({inbox:[deliver(0,.6),deliver(10,.7,true)]})
  assert.equal(p.g2.defaultCourse,'observe')
  const reports=[deliver(55,.4),deliver(70,.3)]
  const q=run({previous:p.belief,inbox:reports,scope:{...scope,now:70}})
  assert.equal(q.g4.assaultPower,5)
  assert.equal(q.g4.recoverySeconds,15)
  assert.equal(q.g4.eligiblePower,8)
})
