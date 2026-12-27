'use strict';
// Run in a fresh Node process on #1224. Four Meeting 4 cells only.
// node scripts/probes/braid-g4b11-fire.js 2 1 > reference.json
// node scripts/probes/braid-g4b11-fire.js 2 1 observe > observed.json
// node scripts/probes/braid-g4b11-fire.js compare reference.json observed.json
// Arguments are truck count and respawn (0/1). Never infer local assent or a safe route.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const [lift, pool, mode] = process.argv.slice(2);
if (lift === 'compare') {
  const [baseline, audit] = [pool, mode].map(path => JSON.parse(fs.readFileSync(path, 'utf8')));
  assert.equal(baseline.rows.length, 0);
  assert(audit.rows.length > 0);
  assert.equal(audit.seconds, 600);
  assert.equal(audit.digest, baseline.digest);
  assert.equal(audit.calls, baseline.calls);
  const helpers = audit.rows.filter(r => r.kind === 'helper');
  const attacks = audit.rows.filter(r => r.kind === 'attack');
  const direct = attacks.filter(r => /in contact|movers not fresh/.test(r.veto));
  const eligible = helpers.filter(r => r.conditional && r.contact === true && r.fire === 'quiet');
  // Optimistic upper bound, never a proposed roster. Keep the full denominator.
  // Even allow individual proofs from different origins and mix in-place
  // reopeners with travellers. A real course has stricter group checks.
  const counts = { shortOrUnknown: 0, missingPassage: 0, needsReview: 0 };
  for (const r of attacks.filter(r => r.holding)) {
    const possible = r.all.filter(
      m =>
        m.fit &&
        !m.excluded &&
        m.hot &&
        !m.protected &&
        (m.contact === false || (m.contact === true && m.fire === 'quiet' && r.t - m.seen <= 15))
    );
    if (!possible.some(m => m.contact)) continue;
    const enough = group => r.total > 0 && group.reduce((n, m) => n + m.power, 0) / r.total >= 0.6;
    const routed = possible.filter(m => m.proof || (r.from === r.axis && m.inside));
    if (!enough(possible)) counts.shortOrUnknown++;
    else if (!enough(routed)) counts.missingPassage++;
    else counts.needsReview++;
  }
  console.log(
    JSON.stringify(
      {
        digest: audit.digest,
        calls: audit.calls,
        helperRows: helpers.length,
        ordinaryFit: helpers.filter(r => !r.borrow && r.fit).length,
        eligible,
        directRows: direct.length,
        directWithProof: direct.filter(r => r.proof).length,
        consolidationRows: counts
      },
      null,
      2
    )
  );
  process.exit(0);
}
assert(mode === undefined || mode === 'observe');
assert(['0', '2'].includes(lift) && ['0', '1'].includes(pool));
const root = '../../braid/';
const check = fs.readFileSync(require.resolve(root + 'measured-proximity-check.cjs'), 'utf8');
const flags = Object.fromEntries(
  [...check.split('// Drive')[0].matchAll(/(\w+): true/g)].map(m => [m[1], true])
);
assert.equal(Object.keys(flags).length, 23);
const Sim = require(root + 'braid.js');
const hash = crypto.createHash('sha256');
let calls = 0;
const reports = new Map();
const send = Sim.Runtime.prototype.send;
Sim.Runtime.prototype.send = function (from, to, kind, ...rest) {
  if (mode === 'observe' && live && kind === 'sitrep' && this.i.kind[to] === Sim.KIND.FORCE)
    reports.set(this.ext[from] + '/' + this.t, fire(from));
  if (kind === 'directive' && this.i.kind[from] === Sim.KIND.FORCE) {
    calls++;
    hash.update(JSON.stringify([this.t, this.ext[from], this.ext[to], ...rest]));
  }
  return send.call(this, from, to, kind, ...rest);
};
let live;
const rows = [];
if (mode === 'observe') observe();
const b = require(root + 'world.js').createBattle({
  scenario: 'meeting',
  seed: 4,
  squads: 5,
  enemySquads: 5,
  trucks: +lift,
  respawn: !!+pool,
  duration: 600,
  ...flags,
  measuredProximity: true
});
live = b.rt;
assert(live.flags.measuredProximity);
for (let k = 1; !b.ended; k++) {
  b.step();
  if (k % 50 === 0) hash.update(JSON.stringify([live.t, live.f.x, live.f.z, live.i.alive, live.f.hp]));
}
const s = b.summary();
hash.update(JSON.stringify(s));
console.log(
  JSON.stringify({
    digest: hash.digest('hex'),
    calls,
    kills: s.kills,
    captures: s.captures,
    seconds: s.time,
    rows
  })
);

// The squad view never goes back to a report, plan, order or judge.
function fire(j) {
  const { i, f, t } = live;
  const fresh = (x, a) => Number.isFinite(x) && x >= 0 && x <= t && t - x <= a;
  const kids = live.children[j].filter(k => i.alive[k]);
  if (i.underFire[j] || kids.some(k => i.underFire[k] || (f.lastShotAt[k] > 0 && fresh(f.lastShotAt[k], 3))))
    return 'incoming';
  return kids.length && kids.every(k => fresh(live.memberCheck?.[k], 1)) ? 'quiet' : 'unknown';
}

function observe() {
  // Load a private instrumented copy in this process. Fail closed on drift.
  const Module = require('node:module');
  const path = require.resolve(root + 'tactics/force/tactics.js');
  assert(!require.cache[path]);
  let code = fs.readFileSync(path, 'utf8');
  assert.equal(
    crypto.createHash('sha256').update(code).digest('hex'),
    'e1945016add018b3c3df8fa72c5bad8df57bdc15376f9c0dcfa09e6240e47124'
  );
  const hook = (anchor, call) => {
    assert.equal(code.split(anchor).length, 2, anchor);
    code = code.replace(anchor, call + '\n' + anchor);
  };
  hook(
    '    return {\n      j,\n      ...(released ?',
    `
    if (r?.contact){
      // Call the read-only row calculator on a detached view. Retain ALL
      // reported hazards, routes, history and deadlines. No row is assigned.
      const copy=Object.create(rt);
      const view=Object.create(rt.reports);
      view[force]={...inbox,[rt.ext[j]]:{...r,contact:null}};
      Object.defineProperty(copy,'reports',{value:view});
      const isolated=reactionRow(copy,force,P,j,target,area,deadline,cs,kind,borrow);
      module.log({
      conditional:isolated.legal, witnesses:isolated.witnesses, eta:isolated.eta, seen:r.contact.observedAt,
      distance:dist(r.x,r.z,area.x,area.z),radius:OBS_R,deadline,
      kind:'helper', t:rt.t, id:rt.ext[j], target:rt.ext[target], area:{x:area.x,z:area.z}, rear:area.course==="pullBackObserve", borrow:!!borrow,
      contact:contactState(rt,r,true), src:r.src, arrived:r.t, fire:module.fire(j),
      fit, fix, reserve:P.reserve===j, garrison:P.garrison[j]!=null, holder:!!P.holdAt?.[j],
      effort:P.effort.includes(j), mission:onMission(rt,P,j), report:reactionFix(rt,r),
      targetFix:reactionFix(rt,d), holdOK:!!(P.holdAt?.[j] && P.consolidate &&
        P.holderReleased?.[j]==null && !Object.values(P.g2||{}).some(m=>m.holderRelease&&rt.t<m.until) &&
        r.src>P.consolidatedAt && r.posture==='defend' && r.order==null &&
        dist(r.x,r.z,P.holdAt[j].x,P.holdAt[j].z)<=HOLD_R &&
        cs.every(c=>dist(P.holdAt[j].x,P.holdAt[j].z,c.x,c.z)>=HOLD_R+AREA_CLEAR)),
      unsafeArea:cs.some(c=>dist(area.x,area.z,c.x,c.z)<AREA_CLEAR),
      unsafeWay:wayBlocked(r.x,r.z,area.x,area.z,cs,0,WAY_CLEAR),
      late:!(rt.t+reactionEta(r,area,OBS_R)<=deadline),
      access:areas.length===1?coursePassage(rt,areas[0].id,[j]).access:null
    });}`
  );
  hook(
    '      reinforcement.push({',
    `
        if(report?.contact) module.log({kind:'reinforce',t:rt.t,id:rt.ext[j],axis:P.focus,
          fire:module.fire(j),contact:contactState(rt,report,true),src:report.src,arrived:report.t,
          blocked,excluded:row.excluded,protected:row.protected,route:alreadyThere||!!usablePassage(route),
          reason:route.reason,power:row.power,current:coursePower(picture,rt,P.effort).share,
          needed:current.denominator>0&&(coursePower(picture,rt,P.effort).share<EFFORT_SHARE||!!gain),
          same:P.departure?.at===rt.t});`
  );
  hook(
    '      if (!veto) {\n        admitted.push(entry);',
    `
      if(!initial&&!stay&&veto){
        const all=picture.rows.map(row=>{
          const id=row.source, j=rt.ext.indexOf(id), r=rt.reports[force]?.[id];
          const access=coursePassage(rt,dest,[j]);
          const o=rt.objectives.get(dest);
          return {id,fire:module.fire(j),hot:fresh(rt,r,true),contact:r?contactState(rt,r,true):null,
            seen:r?.contact?.observedAt,src:r?.src,arrived:r?.t,excluded:row.excluded,protected:row.protected,
            power:row.power,fit:effortFit(rt,force,{...old,focus:dest},j),
            inside:!!(r&&dist(r.x,r.z,o.x,o.z)<=o.r),proof:!!usablePassage(access),reason:access.reason};
        });
        module.log({kind:'attack',t:rt.t,id:rt.ext[force],from:prior,axis:dest,plan:entry.id,
          holding:!!old.consolidate,why,veto,opp,before:oppositionBefore,share:men.share,total:men.denominator,
          members:members.map(j=>rt.ext[j]),previous:old.effort.map(j=>rt.ext[j]),
          reason:route?.reason,proof:!!(route&&usablePassage(route)),all});
      }`
  );
  const mod = new Module(path, module);
  mod.filename = path;
  mod.fire = fire;
  mod.log = row => {
    for (const member of row.all || [row])
      member.sentFire = reports.get(member.id + '/' + member.src) ?? 'unknown';
    rows.push(row);
  };
  require.cache[path] = mod;
  mod._compile(code, path);
  mod.loaded = true;
}
