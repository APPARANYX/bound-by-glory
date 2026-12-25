'use strict';

// Offline, pure comparison of complete proposals supplied by the existing arbiter.
const mobile = Object.freeze([22, 10, 10, 18, 12, 14, 6, 8]);
const unit = x => Number.isFinite(x) && x >= 0 && x <= 1;
const amount = x => Number.isFinite(x) && x >= 0;
const id = x => typeof x === 'string' && x.length > 0;
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
const power = s => s.size * s.strength;
const attacking = a => a.effect === 'seize';
const free = s => s.role === 'line' && s.movable && !s.protected;
const courses = ['hold','shift','open','consolidate','observe','relieve','reinforce','pullBack'];
const effects = ['seize','hold','observe','reserve','relieve','withdraw','support'];

function score(flags, p, weights = mobile) {
  if (flags?.axisScorer !== true) return undefined;
  const {now, squads, axes, plans, focus, since, epochs} = p;
  const fresh = (r, limit = 30) => r && id(r.source) && r.side === p.side &&
    amount(r.observedAt) && amount(r.receivedAt) && r.observedAt <= r.receivedAt && r.receivedAt <= now &&
    now - r.observedAt <= limit && Number.isInteger(r.epoch) && r.epoch >= 0 && r.epoch === epochs[r.key];
  const unique = xs => new Set(xs.map(x => x.key)).size === xs.length;
  if (!amount(now) || !amount(since) || since > now || !id(p.side) ||
      !id(focus) || !epochs || !unique([...squads,...axes,...plans]) || !squads.length ||
      !weights.every(amount) || weights.length !== 8 || !weights.some(Boolean) ||
      !squads.every(s => id(s.key) && fresh(s) && amount(s.size) && unit(s.strength) &&
        ['line','reserve','garrison'].includes(s.role) && typeof s.movable === 'boolean' &&
        id(s.axis) && effects.includes(s.effect) && typeof s.healthyMain === 'boolean' &&
        typeof s.protected === 'boolean' && typeof s.distress === 'boolean'))
    return {choice:null, reason:'incomplete picture'};
  const eligible = sum(squads.filter(free), power);
  const reserve = sum(squads.filter(s => s.role === 'reserve'), power);
  const distress = squads.filter(s => s.distress);
  const axis = key => axes.find(x => x.key === key);
  const spent = x => !x || x.culminated !== false ||
    distress.filter(s => s.axis === x.key).length >= 2 ||
    (x.closedAt != null && !(amount(x.closedAt) && now - x.closedAt >= 160 &&
      (x.reopenedAt === x.closedAt || (x.changedFor === x.closedAt &&
        fresh(x,15) && x.observedAt > x.closedAt))));
  function compare(c) {
    const veto = reason => ({key:c.key, course:c.course, reason});
    const k = c.course, x = axis(c.axis), tasks = c.tasks;
    const move = k === 'open' || k === 'shift';
    const help = k === 'relieve', back = k === 'pullBack', reinforce = k === 'reinforce';
    const protect = back || help || k === 'observe';
    if (!id(c.key) || !courses.includes(k) || c.procedureLegal !== true ||
        !fresh(c) || !x || !fresh(x) || !Array.isArray(tasks) ||
        tasks.length !== squads.length || !unique(tasks)) return veto('picture/procedure');
    const attack = tasks.some(attacking);
    const hot = fresh(x,15) && amount(x.contactAt) && x.contactAt <= x.observedAt &&
      now - x.contactAt <= 15;
    const exploit = hot && x.key === focus && amount(x.ground) && x.ground >= 20 && amount(x.cost) &&
      x.cost < 1 && unit(x.contactShare) && x.contactShare >= .5;
    const plug = hot && (x.lost === true || (x.held === true && amount(x.threat) && x.threat >= 1));
    if ((move || attack || back || reinforce || help) && !fresh(c,15)) return veto('stale forecast');
    if (distress.length && !protect) return veto('protect first');
    if (protect && !(distress.length || (k === 'observe' && x.eyesDuty === true)))
      return veto('no protected duty');
    if ((k === 'hold' || k === 'consolidate') && x.key !== focus) return veto('incumbent');
    if (move && (!attack || x.key === focus || x.active !== (k === 'shift')))
      return veto('destination');
    if (attack && (!(move || ((reinforce || k === 'hold') && x.key === focus)) ||
        spent(x) || x.decisive !== true || !hot || !unit(x.weakness) || !x.weakness))
      return veto('no viable attack');
    if (reinforce && (spent(x) || (attack ? !exploit : !plug))) return veto('no gain/plug');
    if (back && (!hot || x.safer !== true || x.disengage !== true)) return veto('withdrawal');
    if (help && (!hot || spent(x) || x.decisive !== true || !id(x.rendezvous) ||
        !distress.some(s => s.key === c.partner && s.axis === x.key && !s.movable) ||
        !amount(x.ratio) || !amount(x.collapseIn) || !(x.ratio >= (x.stalled ? 2 : 1.5)) || !(c.seconds < x.collapseIn)))
      return veto('relief');
    if ((move || reinforce || help) && (now-since < 60 && !(plug && !attack)))
      return veto('dwell');
    if (p.consolidating && (attack || reinforce) &&
        !(hot && amount(x.changedAt) && x.changedAt > since && x.changedAt <= x.observedAt))
      return veto('clock-only exit');

    let main = 0, committed = 0, used = 0, helpers = 0, additions = 0;
    for (const s of squads) {
      const a = tasks.find(t => t.key === s.key);
      if (!a || !effects.includes(a.effect) || !id(a.axis)) return veto('assignment');
      const changed = a.axis !== s.axis || a.effect !== s.effect;
      const released = s.role === 'reserve' && a.effect !== 'reserve';
      if ((released || a.effect === 'relieve') &&
          (!s.movable || s.contact !== false || !fresh(s,15) || power(s) <= 0)) return veto('unavailable helper');
      if (k === 'hold' && changed) return veto('changed incumbent');
      if (a.effect === 'reserve' && (s.role !== 'reserve' || changed)) return veto('reserve task');
      if (changed && a.axis !== s.axis && !(move || reinforce || help || back)) return veto('unplanned movement');
      if (attacking(a) && (a.axis !== x.key || s.distress || s.protected ||
          (!free(s) && !released))) return veto('secondary or unavailable');
      if (a.effect === 'support' && (!attack || !id(a.name) || a.focus !== x.key ||
          a.axis !== x.key || x.stalled !== false)) return veto('support');
      if ((changed && (s.protected || s.role === 'garrison' ||
          (s.healthyMain && !s.distress && (help || reinforce) && !attacking(a)))) ||
          (a.axis !== s.axis && !s.distress &&
            (!s.movable || s.contact !== false || !fresh(s,15) || a.axis !== x.key)))
        return veto('unreleased');
      if (released) {
        if (!reinforce && !help || (attack ? !exploit : !plug) ||
            a.axis !== x.key || a.effect !== (attack ? 'seize' : help ? 'relieve' : 'hold'))
          return veto('reserve');
        used += power(s);
      }
      if (s.distress && (!fresh(s,15) || a.effect !== (back ? 'withdraw' : 'observe') ||
          (!back && a.axis !== s.axis) || !changed || !(a.until >= now+60))) return veto('distress assignment');
      if (a.effect === 'withdraw' && (!back || !s.distress || a.axis !== x.key))
        return veto('withdrawal task');
      if (a.effect === 'relieve') {
        if (!help || s.healthyMain || s.distress || s.protected || !s.movable ||
            s.role === 'garrison' || a.area !== x.rendezvous || a.axis !== x.key)
          return veto('helper');
        helpers++;
      }
      if (attacking(a) && free(s)) main += power(s);
      if (changed && a.axis === x.key && a.effect === (attack ? 'seize' : 'hold')) additions++;
      if ((a.axis === x.key || (k === 'consolidate' && s.axis === focus)) && a.effect !== 'reserve') committed += power(s);
    }
    if (attack && (!eligible || main < .6*eligible)) return veto('share');
    if (k === 'observe' && !tasks.some(a=>a.effect==='observe' && a.axis===x.key && a.until>=now+60))
      return veto('no observation');
    if ((help && !helpers) || (reinforce && !additions) || !committed) return veto('no effect');
    if (![c.value,c.chance,c.ceded,c.uncertainty].every(unit) ||
        !amount(c.loss) || c.loss > 4 || !amount(c.seconds) || c.seconds > 150)
      return veto('estimates/ceiling');
    const travel = attack || back || help || reinforce;
    let access = .5, cover = .5;
    if (travel) {
      const g = x.terrain;
      if (g?.access !== 'reported-passable' || !amount(g.observedAt) ||
          g.observedAt > now || now-g.observedAt > (back ? 15 : 30) ||
          !amount(g.travelSeconds) || g.travelSeconds > c.seconds ||
          !amount(x.distance) || !unit(x.reliability)) return veto('access');
      access = x.reliability / (1+x.distance/300);
      cover = ({none:0,partial:.5,continuous:1})[g.cover] ?? 0;
    }
    const gain = Math.max(0,c.value*c.chance-c.ceded);
    const perMan = gain/Math.max(1,committed);
    const age = now-Math.min(x.observedAt,c.observedAt,travel ? x.terrain.observedAt : now,
      ...squads.map(s=>s.observedAt));
    const uncertainty = Math.max(c.uncertainty,age/30,attack ? (now-x.contactAt)/15 : 0);
    const terms = [gain,Math.min(1,perMan*eligible),1-c.loss/4,1-c.seconds/150,
      access,attack ? x.weakness : 0,cover,reserve ? 1-used/reserve : .5];
    const raw = sum(terms.map((v,i)=>v*weights[i]),v=>v)/sum(weights,v=>v)-.15*uncertainty;
    return {key:c.key,course:k,axis:x.key,raw,terms,uncertainty,age,committed,main,eligible,
      gain,perMan,perLoss:gain/Math.max(1,c.loss),loss:c.loss,seconds:c.seconds,
      trigger:used ? (attack ? 'exploit' : 'plug') : null,
      evidence:[c,x,...squads].map(r=>[r.source,r.epoch,r.observedAt])};
  }
  const rows = plans.map(compare);
  const ranked = rows.filter(r=>Number.isFinite(r.raw))
    .sort((a,b)=>b.raw-a.raw || (a.key<b.key ? -1 : 1));
  const best = k => ranked.find(r=>r.course===k);
  const stay = best('hold'), stop = best('consolidate'), watch = best('observe');
  const baseline = distress.length ? watch : stay || stop;
  if (!distress.length && !plans.some(c=>c.course==='hold'))
    return {choice:null,reason:'missing incumbent',rows};
  if (!baseline || (!distress.length && !stop)) return {choice:null,reason:'missing comparator',rows};
  const floor = Math.max(baseline.raw,stop?.raw ?? -Infinity);
  const winner = ranked[0].raw >= floor+.15 ? ranked[0] :
    stop && stop.raw >= baseline.raw+.15 ? stop : baseline;
  return {choice:winner.key, floor, margin:winner.raw-floor, runner:ranked.find(r=>r!==winner)?.key, rows};
}
module.exports = {score};
