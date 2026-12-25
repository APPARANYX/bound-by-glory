'use strict';

const {compareDoctrine}=require('./profiles.cjs');
const required=Object.freeze(['axisScorer','axisLedger','defendObserve','pullBackObserve',
  'terrainIntel','routeCover']);

// Future call site: one frozen comparison before Opus's commitPlan. This module
// never calls commitPlan or any order API. The injected view is Astra #1166.
// An off call returns the original comparison object without evaluating read().
function preview(flags,prior,read,view) {
  if (!required.every(k=>flags?.[k]===true) || typeof view!=='function') return prior;
  const {picture:p,brief,ledger,approaches}=read();
  const {side,now,since,focus,epochs,consolidating,plans}=p;
  const report=r=>({key:r.key,side:r.side,source:r.source,epoch:r.epoch,
    observedAt:r.observedAt,receivedAt:r.receivedAt});
  const squads=p.squads.map(s=>({
    ...report(s),size:s.size,strength:s.strength,role:s.role,axis:s.axis,
    effect:s.effect,movable:s.movable,protected:s.protected,distress:s.distress,
    healthyMain:s.healthyMain,contact:s.contact
  }));
  const routes=[];
  const axes=p.axes.map(x=>{
    const a=approaches.get(x.key);
    const {key,active,culminated,decisive,weakness,contactAt,stalled,distance,reliability,
      closedAt,reopenedAt,changedFor,changedAt,ground,cost,contactShare,held,threat,lost,
      safer,disengage,eyesDuty,rendezvous,ratio,collapseIn}=x;
    const result={...report(x),active,culminated,decisive,weakness,contactAt,stalled,
      distance,reliability,closedAt,reopenedAt,changedFor,changedAt,ground,cost,contactShare,
      held,threat,lost,safer,disengage,eyesDuty,rendezvous,ratio,collapseIn};
    // Never accept an embedded passage flag or reuse a previous overlay.
    if(!a || !Object.hasOwn(ledger.last,key) || ledger.last[key].terrain!==undefined)
      return result;
    const {position,direction,mobility,approach,origin,reports}=a;
    const originReport=squads.find(s=>s.key===position?.key);
    if(!originReport || position.side!==side || position.epoch!==epochs[position.key] ||
       position.source!==originReport.source || position.observedAt!==originReport.observedAt ||
       position.receivedAt!==originReport.receivedAt) return result;
    const overlay=view(flags,ledger,now,{side,axis:key,direction,mobility,position,
      approaches:[{approach,origin,reports}]});
    const t=overlay.last[key].terrain?.[0];
    if(!t || t.side!==side || t.axis!==key || t.direction!==direction ||
       t.mobility!==mobility || t.approach!==approach) return result;
    routes.push({key,approach,mobility,direction,source:position.source,age:t.originAge,
      observedAt:t.assessment.observedAt,access:t.fromReportedPosition,reason:t.reason});
    if(t.fromReportedPosition==='reported-passable' && t.assessment.access==='reported-passable')
      result.terrain=t.assessment;
    return result;
  });
  return {comparison:compareDoctrine(flags,{side,now,since,focus,epochs,consolidating,
    squads,axes,plans},brief),routes};
}
module.exports={preview,required};
