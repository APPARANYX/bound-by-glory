'use strict';
const assert = require('node:assert/strict');
const B = require('../../braid/braid.js');
const T = require('../../braid/tactics.js');
const r = new B.Runtime({seed:7}); r.tactics=T;
const sq=r.spawn({id:'sq',kind:B.KIND.SQUAD});
const man=r.spawn({id:'man',parent:'sq'});
r.t=10;
r.deliver({from:man,to:sq,kind:'contact',data:{sub:100,x:20,z:30,conf:.8,observedAt:2,sentAt:5}});
assert.equal(r.bestTrack(sq).seen,2);
assert.ok(Math.abs(r.bestTrack(sq).conf-.72*Math.exp(-5/r.cfg.halfLife))<1e-12);
r.t=11;
r.deliver({from:man,to:sq,kind:'contact',data:{sub:100,x:90,z:90,conf:1,observedAt:1,sentAt:10}});
assert.equal(r.bestTrack(sq).x,20,'older reports cannot overwrite newer knowledge');
r.t=12;
r.upsertTrack(sq,100,25,35,0,0,1,B.SRC.seen);
assert.equal(r.bestTrack(sq).seen,12,'fresh observations still use simulation time');
// Run actual private planning helpers, isolated only to expose their inputs.
const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../../braid/tactics.js'),'utf8');
const c={rt:r, Braid:B, dist:B.dist, livingChildren:(rt,i)=>rt.children[i], insideB:()=>true};
vm.createContext(c);
for(const [start,end] of [['  function enemyInside(', '  /* Clearing'],['  function enemyPoints(', '  /* Choose where']])
 vm.runInContext(src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start))),c);
r.tr.sub.fill(-1);r.upsertTrack(man,101,40,50,0,0,1,B.SRC.seen);
assert.equal(c.enemyPoints(r,sq).length,0,'commander cannot read undelivered child knowledge');
assert.equal(c.enemyInside({rt:r,i:sq},{}),false,'clearing agent cannot read sibling knowledge');
console.log('PASS report age, transit decay, stale rejection, fresh sighting and owned-belief planning');
