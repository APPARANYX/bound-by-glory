'use strict';
const assert=require('node:assert/strict');
const {createBattle}=require('./world.js');
const Tactics=require('./tactics.js');
const {KIND}=require('./braid.js');
const Core=require('./tactics/core/tactics.js');
const flags={axisLedger:true,evidenceAge:true,ownForceReports:true,defendObserve:true,pullBackObserve:true,
  terrainIntel:true,routeCover:true,footExposure:true,shiftAccess:true,footEta:true,shiftTies:true,
  etaSources:true,reportedPower:true,singleAssault:true,courseChoice:true,reactionConfidence:true};
const opts={scenario:'meeting',seed:4,squads:5,...flags};
const observe=require('./tactics/squad/tactics.js').table.find(a=>a.id==='observe');
assert.equal(createBattle(opts).rt.flags.reactionConfidence,true);
for(const k of Object.keys(flags)) assert.equal(createBattle({...opts,[k]:false}).rt.flags.reactionConfidence,undefined,k);
assert.equal(createBattle({...opts,reactionConfidence:undefined}).rt.flags.reactionConfidence,undefined);

function fixture({contactNear=false,noHelper=false,stale=false,hidden=false,on=true,unsafe=false,holdHelper=false}={}){
  const b=createBattle({...opts,reactionConfidence:on}),{rt}=b,h=rt.idOf('us-hq'),P=rt.plans[h];
  const kids=rt.children[h],target=kids[0],helper=kids[1],other=kids[2],last=kids[4];
  assert.notEqual(helper,P.reserve);
  rt.t=40; P.steps=[]; P.step=0; P.focus=null; P.effort=[]; P.consolidate='B';
  P.consolidatedAt=20; P.lastKid=last;
  P.holdAt={[target]:{x:250,z:150}};
  if (holdHelper) P.holdAt[helper] = { x: 210, z: 150 };
  const fix=(j,{x=250,z=150,contact=null,sentAt=39,posture='defend',reaction}={})=>
    rt.deliver({kind:'sitrep',from:j,to:h,data:{
      x,z,contact,sentAt,assignedAt:1,posture,order:null,strength:0.9,size:8,stress:0,
      transit:0,reaction}});
  const threat={x:250,z:contactNear?180:240,conf:0.8,observedAt:39};
  fix(target,{contact:threat});
  fix(helper,{x:noHelper?20:210,z:noHelper?450:150,sentAt:stale?20:39});
  fix(other,{x:185,z:150}); // second legal but slower, or disqualified below
  fix(P.reserve,{x:240,z:150});
  fix(last,{x:240,z:150});
  P.garrison[last]='A';
  if(noHelper || stale) P.garrison[other]='C';
  // For an unsafe retreat, put a second reported contact behind target.
  if(unsafe) fix(other,{x:250,z:80,contact:{x:250,z:80,conf:1,observedAt:39}});
  if(hidden){
    for(const j of kids) rt.f.x[j]+=400;
    rt.f.x[rt.idOf('ge-s0')]+=200;
    for(const o of rt.objectives.values()) o.owner='ge';
    Object.defineProperty(rt,'terrain',{get(){throw Error('force read hidden terrain')}});
  }
  const sent=[],send=rt.send;
  rt.send=function(from,to,kind,data){
    if(from===h&&kind==='directive'){
      sent.push({to,data:{...data}});
      if(data.posture==='assault'){
        assert.equal(data.objectiveId,rt.plans[h].focus);
        assert.ok(rt.plans[h].effort.includes(to));
        assert.ok(!rt.plans[h].g2?.[to]||rt.plans[h].g2[to].until<=rt.t);
      }
    }
    return send.apply(this,arguments);
  };
  const run=()=>Tactics.tables[KIND.FORCE][0].run({rt,i:h,t:rt.t});
  run();
  return {b,rt,h,target,helper,other,P:rt.plans[h],fix,run,sent};
}
const direct=fixture();
const m=direct.P.g2[direct.target],hm=direct.P.g2[direct.helper];
assert.equal(m.reaction.kind,'awaitHelp');
assert.equal(m.reaction.partner,direct.rt.ext[direct.helper]);
assert.equal(hm.course,'reinforceObserve');
assert.equal(hm.reaction.confidence,2/3);
assert.ok(hm.reaction.eta>0 && hm.reaction.eta<60);
const order=direct.sent.find(o=>o.to===direct.helper && o.data.reactionKind==='helper').data;
assert.equal(order.posture,'defend');assert.equal(order.objectiveId,null); assert.equal(order.x,250);
assert.equal(order.reactionPartner,direct.rt.ext[direct.target]);
assert.equal(order.expiresAt,m.until);
const comparable=f=>({target:f.P.g2[f.target],helper:f.P.g2[f.helper],sent:f.sent});
assert.deepEqual(comparable(fixture({hidden:true})),comparable(direct));
// Consolidation hold is active duty: the holder is not a helper candidate.
const holding = fixture({ holdHelper: true });
assert.equal(holding.P.g2[holding.helper], undefined);
assert.equal(holding.P.g2[holding.target].reaction.partner, holding.rt.ext[holding.other]);
const no=fixture({noHelper:true});
assert.equal(no.P.g2[no.target].reaction.kind,'rendezvous');
assert.equal(no.P.g2[no.target].course,'pullBackObserve');
assert.equal(no.P.g2[no.target].reaction.partner,null);
const close=fixture({contactNear:true});
assert.equal(close.P.g2[close.target].reaction.kind,'rendezvous');
assert.equal(close.P.g2[close.target].course,'pullBackObserve');
assert.ok(close.P.g2[close.target].z!==150);
const stale=fixture({stale:true});
assert.equal(stale.P.g2[stale.target].reaction.kind,'rendezvous');
const blocked=fixture({noHelper:true,unsafe:true});
assert.equal(blocked.P.g2[blocked.target].reaction.kind,'observe');
const legacy=fixture({on:false});
assert.equal(legacy.P.g2[legacy.target].reaction,undefined);
assert.equal(legacy.P.g2[legacy.helper],undefined);

// Real directive delivery to local squad action; refusal is delivered by
// the normal sitrep, not an HQ read of local terrain or action state.
// Control cases: two positive witnesses are enough to offer a conditional
// journey; never count a missing acknowledgement as arrival.
const timeout=fixture();
timeout.rt.t=57;
timeout.fix(timeout.target,{contact:{x:250,z:240,conf:0.8,observedAt:56},sentAt:56});
timeout.run();
assert.equal(timeout.rt.plans[timeout.h].g2[timeout.target].reaction.kind,'rendezvous');
assert.equal(timeout.rt.plans[timeout.h].g2[timeout.helper].reaction.kind,'helperStopped');
// A report for a different issue/partner cannot force a rebrief.
const wrong=fixture();
wrong.rt.t=43;
wrong.fix(wrong.helper,{x:210,z:150,sentAt:42,reaction:{
  at:1,kind:'helper',partner:wrong.rt.ext[wrong.target],observedAt:42,status:'refused'}});
wrong.run();
assert.equal(wrong.rt.plans[wrong.h].g2[wrong.target].reaction.kind,'awaitHelp');

const {rt,h,helper,target}=direct;
rt.t=41;
rt.deliver({kind:'directive',from:h,to:helper,data:order});
rt.f.x[helper]=210;rt.f.z[helper]=150;
rt.adapter.boundMember=()=>true;
rt.adapter.wayBlocked=()=>true;
const c=Core.context(rt,helper);
Object.assign(c,{contact:false,threat:null,danger:false,underFire:false,kind:KIND.SQUAD});
rt.actionName[helper]='observe';
observe.run(c);
assert.equal(rt.reactionStatus[helper].status,'refused');
const localSent=[],send=rt.send;
rt.send=function(from,to,kind,data){if(from===helper&&kind==='sitrep')localSent.push({from,to,kind,data});
 return send.apply(this,arguments)};
rt.f.sitrepAt[helper]=0;
Tactics.post(c);
assert.equal(localSent.length,1);
assert.equal(localSent[0].data.reaction.status,'refused');
assert.equal(localSent[0].data.reaction.at,order.reactionAt);
rt.deliver(localSent[0]);
assert.equal(rt.reports[h][rt.ext[helper]].reaction.status,'refused');
rt.t=43;
direct.fix(target,{contact:{x:250,z:240,conf:0.8,observedAt:42},sentAt:42});
direct.run();
assert.equal(rt.plans[h].g2[target].reaction.kind,'rendezvous');
assert.equal(rt.plans[h].g2[helper].reaction.kind,'helperStopped');
assert.equal(rt.plans[h].g2[helper].until,hm.until);
// Replayed late/expired order cannot force the squad toward its old rendezvous.
rt.t=order.expiresAt+1;
rt.orders[helper]=order;
observe.run(Object.assign(Core.context(rt,helper),{contact:false,threat:null,danger:false,underFire:false}));
assert.equal(rt.reactionStatus[helper].status,'expired');
rt.reset(4);
assert.equal(rt.reactionStatus,undefined);assert.equal(rt.plans.length,0);
Tactics.prepare(rt);
assert.equal(rt.plans[h].courseChoice.selected,'initial');
console.log('G4b3 actual protected directives, imperfect confidence, stable choice, fallback, stale/hidden guards, local refusal delivered and reset passed');
