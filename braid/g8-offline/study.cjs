'use strict';
// Observer only. A numeric comparison cannot authorize a mission.
const id = x => typeof x === 'string' && x.trim().length > 0;
const count = x => Number.isSafeInteger(x) && x >= 0;
const complete = (a,n,valid) => Array.isArray(a) && a.length === n && Array.from(a).every(valid);

function freeze(pictures) {
  const seen = new Set();
  return Object.freeze(pictures.map(p => {
    const {battle,fork,arm,main,other,spare,horizon} = p;
    if (![battle,fork,arm,main,other,spare].every(id) || main === other ||
        !count(horizon) || horizon < 60 || horizon > 90 ||
        seen.has(battle) || seen.has(fork) ||
        !['dualThreat','protectedExit','freeNonReserve','credible','healthyMain',
          'concentrated','knownStrength','legalContrast'].every(k => p[k] === true))
      throw Error('invalid or repeated opportunity');
    seen.add(battle);
    seen.add(fork);
    return Object.freeze({battle,fork,arm,main,other,spare,horizon});
  }));
}

function valid(p,b,kind) {
  return b?.kind === kind && b.fork === p.fork && b.main === p.main &&
    b.spare === p.spare && b.complete === true && count(b.losses) &&
    Number.isFinite(b.seconds) && b.seconds >= 0 &&
    complete(b.held,p.horizon,x => x === null || id(x)) &&
    complete(b.progress,p.horizon+1,Number.isFinite) &&
    (b.capture === null || (count(b.capture) && b.capture > 0 && b.capture <= p.horizon));
}

function compare(p,{control:c,treatment:t}={}) {
  if (!valid(p,c,'observe') || !valid(p,t,'demonstration') ||
      !id(c.defender) || c.defender !== t.defender ||
      !['completed','refused','aborted','timeout','failed'].includes(t.result) ||
      c.progress[0] !== t.progress[0] ||
      !(c.arrival === null || count(c.arrival))) return null;
  let hit = false, streak = 0;
  for (let end=1; end<=p.horizon; end++) {
    streak = t.held[end-1] === c.defender ? streak+1 : 0;
    if (streak < 60 || c.arrival === null || c.arrival >= end || c.held[0] !== c.defender ||
        c.held.slice(c.arrival,end).includes(c.defender)) continue;
    const start = end-streak;
    const gain = b => b.progress[end]-b.progress[start];
    const capture = t.capture > start && t.capture <= end &&
      (c.capture === null || c.capture > end);
    if (capture || ((c.capture === null || c.capture > end) &&
        gain(t) >= 15 && gain(t) > gain(c))) hit = true;
  }
  const delta = k => t[k]-c[k];
  return {battle:p.battle,arm:p.arm,result:t.result,success:hit && t.result==='completed',
    metres:t.progress.at(-1)-c.progress.at(-1),
    captures:Number(t.capture!==null)-Number(c.capture!==null),
    men:delta('losses'),seconds:delta('seconds')};
}

function summary(rows) {
  const n = rows.length, wins = rows.filter(r=>r.success).length;
  const sum = k => rows.reduce((s,r)=>s+r[k],0);
  const z = 1.96, mid = (wins+z*z/2)/(n+z*z);
  const half = z*Math.sqrt(wins*(1-wins/n)+z*z/4)/(n+z*z);
  return {n,wins,wilson95:n ? [mid-half,mid+half] : null,
    metres:sum('metres'),captures:sum('captures'),men:sum('men'),seconds:sum('seconds')};
}

function study(manifest,records) {
  const rows = manifest.map(p=>compare(p,records.get(p.fork)));
  const total = summary(rows.filter(Boolean));
  const byArm = Object.fromEntries([...new Set(manifest.map(p=>p.arm))].map(arm=>
    [arm,summary(rows.filter(r=>r?.arm===arm))]));
  const {n,wins,metres,captures,men,seconds} = total;
  const completePairs = n===manifest.length && n>=12 && records.size===n;
  const meets = wins*2>=n && men<=0 && seconds<=0 && metres>=0 && captures>=0 &&
    (metres>0 || captures>0);
  return {eligible:manifest.length,rows,total,byArm,
    numeric:completePairs ? meets : null, causal:'pending independent provenance and controls'};
}
module.exports = {freeze,study};
