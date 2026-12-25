'use strict';
// One complete decision journal for ONE main opening, including late receipts.
// No order construction. A closed row cannot be reopened by a later frame.
const id = x => typeof x === 'string' && x.trim().length > 0;
const positive = x => Number.isFinite(x) && x>0;
const modes = new Map([
  ['screen','report approach'],
  ['fix','retain defender'],
  ['feint','divert defender']
]);

// G4 #1167 selected row, with the corresponding G5 #1174 constrained plan.
// Additional normalized reports are required even when the score was legal.
function check(f,r) {
  const {g4,g5,report:q,now} = f;
  if (!id(r.epoch) || !id(r.squad) || !id(r.area) || !id(r.focus) ||
      r.area===r.focus || !id(r.beneficiary) || !id(r.purpose) ||
      !modes.has(r.mode) || modes.get(r.mode)!==r.effect ||
      !id(r.consequence) || !id(r.prediction) || !id(r.alternative) ||
      !['withdraw','consolidate'].includes(r.exit) ||
      !positive(r.limit) || r.limit>90 || r.lossLimit!==1 ||
      r.limit < (r.mode==='screen'?1:60)) return 'invalid mission';
  if (now>=r.expires) return 'expiry';
  if (f.squad!==r.squad || f.mode!==r.mode || f.area!==r.area ||
      f.effect!==r.effect || f.epoch!==r.epoch || f.secondaryAssaults!==0 ||
      f.otherFixes!==0 || f.additions!==0) return 'assignment changed or feeding';
  const selected = g4?.rows?.filter(x=>x.key===g4.choice);
  const a = selected?.[0];
  if (selected?.length!==1 || !id(a.key) || !Number.isFinite(a.raw) ||
      a.axis!==r.focus || !positive(a.gain) || !positive(a.eligible) ||
      !positive(a.main) || a.main>a.eligible || a.main<.6*a.eligible ||
      !['open','shift','reinforce','hold'].includes(a.course)) return 'main unavailable';
  if (g5?.key!==a.key || g5.procedureLegal!==true ||
      !['bypass','candidate'].includes(g5.g5?.kind)) return 'procedure or containment';
  const tasks = g5.tasks;
  if (!Array.isArray(tasks) || g5.axis!==a.axis || g5.course!==a.course ||
      !tasks.some(t=>t.key===r.beneficiary && t.effect==='seize' && t.axis===a.axis) ||
      !tasks.some(t=>t.key===r.squad && t.effect==='observe' && t.axis===r.area) ||
      new Set(tasks.map(t=>t.key)).size!==tasks.length ||
      tasks.some(t=>t.effect==='seize' && t.axis!==a.axis ||
        t.effect==='support' && (!id(t.name) || t.axis!==a.axis || t.focus!==a.axis)))
    return 'incompatible main or support tasks';
  if (!id(q?.source) || q.epoch!==r.epoch || q.area!==r.area ||
      q.focus!==r.focus || q.squad!==r.squad || q.beneficiary!==r.beneficiary ||
      ![q.observed,q.received].every(Number.isFinite) ||
      q.observed<0 || q.observed>q.received || q.received>now ||
      now-q.observed>30) return 'report unavailable';
  if (q.localConsent!==true) return 'local veto';
  if (q.distress!==false || q.culminated!==false || q.stuck!==false ||
      q.healthyAttack!==true || q.ready!==true) return 'protect or consolidate';
  if (q.duty!=='spare' || q.reserve!==false || q.garrison!==false ||
      q.containing!==false || q.protectedExit!==true || q.access!==true ||
      q.profileAllows!==true || q.capable!==true) return 'no protected spare';
  if (r.mode!=='screen' && (!positive(q.strength) || q.credible!==true ||
      q.dualThreat!==true)) return 'unverified threat';
  return null;
}

function replay(prior,flags,read) {
  if (flags?.fixMission!==true || flags.dependenciesReady!==true) return prior;
  const {mission:m,frames} = read();
  const start = frames[0]?.now;
  if (!Number.isFinite(start) || start<0) throw Error('missing decision');
  const {epoch,squad,mode,area,focus,beneficiary,purpose,effect,consequence,
    prediction,alternative,exit,limit,lossLimit} = m;
  const row = {epoch,squad,mode,area,focus,beneficiary,purpose,effect,consequence,
    prediction,alternative,exit,limit,lossLimit,start,expires:start+limit,
    evidence:[],losses:[],events:[],confidence:'unconfirmed'};
  let last = -1, useful = start;
  const sources = new Set(), losses = new Set();
  function close(at,reason) {
    const status = !row.events.length ? 'refused' :
      reason==='expiry' ? 'expiry' : reason==='effect reported' ? 'success' : 'abort';
    row.events.push({status,at,reason});
    row.seconds = at-start;
    row.handback = status==='refused' ? 'none' : exit;
  }
  for (const f of frames) {
    const {now,report:q} = f;
    if (!Number.isFinite(now) || now<=last) throw Error('unordered decision');
    last=now;
    for (const l of f.losses) {
      if (l.epoch!==epoch || l.squad!==squad || losses.has(l.id)) continue;
      if (!id(l.id) || !Number.isFinite(l.at) || l.at<start || l.at>now)
        throw Error('invalid casualty');
      losses.add(l.id);
      row.losses.push({id:l.id,at:l.at,received:now});
    }
    if (row.handback) continue;
    if (row.events.length && now>useful+30 && useful+30<row.expires) {
      close(useful+30,'report timeout');
      continue;
    }
    const veto = check(f,row);
    if (veto || losses.size) {
      row.stopEvidence = {decision:now,source:q?.source,observed:q?.observed,
        received:q?.received,lossCount:losses.size};
      close(veto==='expiry'?row.expires:now,veto || 'casualty');
      continue;
    }
    if (!row.events.length) row.events.push({status:'start',at:now});
    const fresh = !sources.has(q.source) && q.observed>useful && q.useful===true;
    sources.add(q.source);
    const chosen = f.g4.rows.find(a=>a.key===f.g4.choice);
    row.evidence.push({source:q.source,observed:q.observed,received:q.received,
      main:f.g4.choice,share:chosen.main/chosen.eligible,expectedGain:chosen.gain,fresh});
    if (fresh) {
      useful=q.observed;
      const o = f.opening;
      if (mode==='screen' && q.approachObserved===true) {
        close(now,'effect reported');
      } else if (mode!=='screen' && q.response===effect && now-q.observed<=15 &&
          id(o?.source) && !sources.has(o.source) && o.focus===focus &&
          o.epoch===epoch && o.gain===true && Number.isFinite(o.observed) &&
          Number.isFinite(o.received) && o.observed>start && o.observed<=o.received &&
          o.received<=now && now-o.observed<=15) {
        row.confidence='consistent only';
        row.opening={source:o.source,observed:o.observed,received:o.received};
        close(now,'effect reported');
      }
    }
    if (!row.handback && now>=useful+30) close(useful+30,'report timeout');
  }
  if (!row.handback) row.pending=true;
  return row;
}
module.exports = {replay};
