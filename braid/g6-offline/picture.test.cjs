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
