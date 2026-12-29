'use strict';
// Extend the existing field driver's hooks. Only scenarios with a v2 schedule opt in.
exports.vehicles = function ({ after, replace }) {
  replace(
    'if(w.option.beach) {',
    `if(w.option.script && !replacement) {
   k.scenario=w.option.script.slots[side][j];
   const {x,z,angle,name}=k.scenario.u;
   k.heading=k.turret=angle*PI/180;
   if(!fits(k,x,z,k.heading)||tanks.some(o=>overlap(k,x,z,k.heading,o))) throw Error('Obstructed vehicle start '+name);
   k.x=x;k.z=z;
 }else if(w.option.beach) {`
  );
  after(
    'const shut = (cx, cz, through) => {',
    'if(k.scenario&&!k.scenario.bounds.allowed((cx+.5)*CELL,(cz+.5)*CELL))return true;'
  );
  replace(
    '&& open(sx + i, sz + j)',
    '&& (!k.scenario||k.scenario.bounds.allowed((sx+i+.5)*CELL,(sz+j+.5)*CELL,k.x,k.z)) && open(sx + i, sz + j)'
  );
  after(
    'if ((!dx && !dz) || shut(cx + dx, cz + dz, ram && !(dx && dz))) continue;',
    'if(k.scenario&&!k.scenario.bounds.allowed((cx+dx+.5)*CELL,(cz+dz+.5)*CELL,(cx+.5)*CELL,(cz+.5)*CELL))continue;'
  );
  replace(
    'if (straight(p, cells[j], shut))',
    'if ((!k.scenario||k.scenario.bounds.allowed(...cells[j],...p))&&straight(p, cells[j], shut))'
  );
  replace(
    'const inland = !k.patrol || nz <= k.patrol.limit;',
    'const inland = (!k.patrol || nz <= k.patrol.limit)&&(!k.scenario||k.scenario.bounds.allowed(nx,nz,k.x,k.z));'
  );
  after(
    'function order(k) {',
    `
 if(k.scenario?.orders.length){
   const next=k.scenario.goal;
   if(k.goal?.id!==next?.id||next&&k.arrived||!next&&!k.arrived){
     k.goal=next;k.arrived=!next;k.way=null;k.avoid=null;
   }
   return;
 }`
  );
  after(
    'if(w.option.routes) beachProgress(w.option,men,w.size);',
    `
 if(w.option.script){
   const count=w.option.script.jobs.filter(j=>j.done).length;
   if(w.option.script.cleared!==count){gridAt=-1;w.option.script.cleared=count;}
 }`
  );
  replace(
    'if(k.route && !k.wreck && !k.crossed){',
    `
 if(k.scenario&&!k.wreck){
   k.scenario.bounds.enter(k.x,k.z);
   if(k.scenario.orders.length){
     const interrupted=!!(k.falling||k.aimAt);
     if(!k.wasInterrupted && interrupted)w.option.script.interrupt(k.scenario);
     k.wasInterrupted=interrupted;
     k.scenario.interrupted=interrupted;
     order(k);
   }
 }
 if(k.route && !k.wreck && !k.crossed){`
  );
  replace('hunt(k);', 'if(!k.scenario?.orders.length)hunt(k);');
  replace('if (w.angles && !k.patrol', 'if (w.angles && !k.scenario?.orders.length && !k.patrol');
  replace(
    'if (w.support) replaceLost();',
    'if (w.support && (!w.option.script||w.option.script.policy.roster==="dynamic"&&w.option.script.policy.replacements)) replaceLost();'
  );
  after(
    'if (!k.x) return; // no room on this map\n}',
    `
 if(replacement && w.option.script)k.scenario=w.option.script.slots[side][j];`
  );
  after(
    'const x = home + sx * r * 4,\n              z = clamp(line.z + back * dz, 8, w.size - 8);',
    'if(w.option.script&&!w.option.script.slots[side][j].bounds.allowed(x,z))continue;'
  );
  after(
    'replacementDue: (side, now) => tanks.some(k => k.side === side && ready(k, now)),',
    `
 checkRoute:(k,a,b)=>{
   // Disposable preflight world only. Keep identity for route's traffic filter.
   const x=k.x,z=k.z;
   k.x=a.x;k.z=a.z;
   try{return !!route(k,b.x,b.z,b.near)}finally{k.x=x;k.z=z}
 },`
  );
};
exports.world = function ({ after, replace }) {
  after(
    'const chapter = opts.missionMap && opts.missionMap.campaign;',
    `
 const schedule=opts.missionMap?.script;
 const rules=side=>schedule?.policy[sideName(side)];
 function permitted(m,x,z,ax=m.x,az=m.z){
   const state=schedule?.bySquad.get(m.squad);
   if(!state?.zones.length)return true;
   if(!m.sectorBounds)m.sectorBounds=globalThis.ScenarioOrders.fence(state.zones);
   if(ax===m.x&&az===m.z)m.sectorBounds.enter(ax,az);
   return m.sectorBounds.allowed(x,z,ax,az);
 }
 if(schedule)rt.authoredOrders=new Map();`
  );
  replace('const engineers = chapter', 'const engineers = chapter||schedule?.jobs.length');
  replace('ROLE.medic, effects, opts.armor?.jobs)', 'ROLE.medic, effects, schedule?.jobs||opts.armor?.jobs)');
  replace(
    'if (engineers && engineers.sites.length) {',
    'if (chapter && engineers && engineers.sites.length) {'
  );
  after(
    'function sendOrder(rt, from, to, data) {',
    'if(rt.authoredOrders?.has(to))data={...rt.authoredOrders.get(to)};'
  );
  after(
    'time = +(time + dt).toFixed(6);',
    `
 if(schedule){
   const active=bodyList(null,true);
   for(const m of active)m.sectorBounds?.enter(m.x,m.z);
   schedule.tick(time, u=>{
     if(!u.squad)return armor.tanks.find(k=>!k.wreck&&k.scenario?.u===u);
     const members=active.filter(m=>m.squad===u.squad&&!m.downed);
     if(!members.length)return null;
     const state=schedule.bySquad.get(u.squad);
     const interrupted=members.some(m=>m.aboard||m.downed||m.gun||m.engineering);
     if(interrupted&&!state.interrupted)schedule.interrupt(state);
     state.interrupted=interrupted;
     return {x:members.reduce((n,m)=>n+m.x,0)/members.length,z:members.reduce((n,m)=>n+m.z,0)/members.length};
   },(side,i)=>rt.objBelief[rt.idOf(side+'-hq')]?.[objectives[i].id]?.owner);
   for(const [key,s] of schedule.bySquad){
     if(!s.orders.length||!s.at)continue;
     const to=rt.idOf(key),from=rt.idOf(s.u.side+'-hq'),g=s.goal||s.hold;
     const directive={objectiveId:null,x:g.x,z:g.z,r:g.near||5,posture:s.goal?'assault':'defend',fromX:s.at.x,fromZ:s.at.z};
     rt.authoredOrders.set(to,directive);
     globalThis.BraidTacticsCore.sendOrder(rt,from,to,directive);
   }
 }`
  );
  after(
    'function moveBody(b, it, dt) {',
    'const allowed=schedule?.bySquad.get(b.squad)?.zones.length?(x,z,ax,az)=>permitted(b,x,z,ax,az):null;'
  );
  replace(
    'b.needPath = !it.direct && terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55);',
    'b.needPath = !!(allowed&&!allowed(gx,gz))||!it.direct && terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55);'
  );
  replace('safe ? routeCost(b) : null),', 'safe ? routeCost(b) : null,allowed),');
  replace(
    'pts = terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55)',
    'pts = (allowed&&!allowed(gx,gz))||terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55)'
  );
  replace('terrain.path(b.x, b.z, gx, gz, 12000)', 'terrain.path(b.x, b.z, gx, gz, 12000,null,allowed)');
  replace(
    'b.z + ((gz - b.z) / ll) * 50,\n                  12000',
    'b.z + ((gz - b.z) / ll) * 50,\n                  12000,null,allowed'
  );
  replace(
    'return canStep(m.x, m.z, x, z) && friendlyGrenadeSafe',
    'return permitted(m,x,z)&&canStep(m.x, m.z, x, z) && friendlyGrenadeSafe'
  );
  replace(
    'if (lim >= 1 && (!shoved || canStep(px0, pz0, m.x, m.z)))',
    'if (lim >= 1 && permitted(m,m.x,m.z,px0,pz0) && (!shoved || canStep(px0, pz0, m.x, m.z)))'
  );
  replace('if (canStep(px0, pz0, cx, cz))', 'if (permitted(m,cx,cz,px0,pz0)&&canStep(px0, pz0, cx, cz))');
  replace(
    'm.x = own.x;\n            m.z = own.z;',
    'const legal=permitted(m,own.x,own.z,px0,pz0); m.x=legal?own.x:px0;m.z=legal?own.z:pz0;'
  );
  replace('pool: RF.POOL0 * perSquad,', 'pool: rules(sd)?.pool??RF.POOL0 * perSquad,');
  replace(
    'ledger.pool = Math.min(RF.CAP * perSquad - (ledger.airHeld || 0), ledger.pool + 1);',
    'if(rules(si)?.income!==false)ledger.pool = Math.min(Math.max(rules(si)?.pool||0,RF.CAP * perSquad) - (ledger.airHeld || 0), ledger.pool + 1);'
  );
  after('function canPay(side) {', 'if(rules(side)?.respawn===false)return false;');
  replace('S.due = time + RF.DELAY_S;', 'S.due = time + (rules(side)?.delay??RF.DELAY_S);');
};
