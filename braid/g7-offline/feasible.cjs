'use strict';

const { fresh, replay, id, seconds } = require('./flow.cjs');
const positive = x => seconds(x) && x > 0;
const count = x => Number.isSafeInteger(x) && x > 0;
const veto = reason => ({ eligible: false, reason });

// One projected proposal, never a choice among squads or axes. Time values
// are seconds. Compare upper bounds against remaining budgets at this instant.
function assess(enabled, prior, ctx, p) {
  if (enabled !== true) return prior;
  if (!ctx || !p || !id(p.squad) || !id(p.epoch) || !id(p.area) ||
      !id(p.mission) || !['effort','stage','garrison','relief'].includes(p.kind))
    return veto('proposal');
  const flow = replay(ctx, p.rf);
  if (!flow || flow.missingTick || flow.overdue) return veto('RF uncertainty');
  const scoped = (r, age = 30) => fresh(ctx, r, age) &&
    ['squad','epoch','area','mission'].every(k => p[k] === r[k]);
  const { roster: r, terrain: t, axis: a, distress: d, mobility: m } = p;
  if (!scoped(r) || !count(r.men) || r.ready !== true || r.released !== true ||
      r.reserve !== false || r.main !== false || r.protected !== false ||
      r.supportConfirmed !== true) return veto('unavailable');
  let arrivalAge = null;
  if (p.arrival !== null) {
    const arrival = flow.arrivals.find(x => x.id === p.arrival);
    if (!arrival || arrival.squad !== p.squad || arrival.epoch !== p.epoch ||
        r.at < arrival.at || t?.at < arrival.at || a?.at < arrival.at) return veto('arrival');
    // Keep a missed deadline visible without permanently excluding a late squad.
    arrivalAge = ctx.now - arrival.at;
  } else if (flow.arrivals.some(x => x.squad === p.squad && x.epoch === p.epoch)) {
    return veto('arrival omitted');
  }
  if (!scoped(a) || a.procedureLegal !== true || a.dwellClear !== true ||
      !seconds(a.lossUpper) || !seconds(a.lossRemaining) || !positive(a.timeRemaining) ||
      !count(a.viableFloor) || !count(a.availableMen) || a.lossUpper > a.lossRemaining ||
      a.availableMen - a.lossUpper < a.viableFloor || a.lossUpper >= r.men)
    return veto('procedure or losses');
  if (!scoped(t) || t.passable !== true || t.safeFinish !== true ||
      !positive(t.footUpper)) return veto('approach');
  if (!positive(p.expiresAt) || p.expiresAt <= ctx.now) return veto('expiry');

  const relief = p.kind === 'relief';
  const collapse = scoped(d, 15) && d.collapse === true && id(d.trace) &&
    positive(d.collapseAt) && d.collapseAt > ctx.now;
  if (r.garrison !== null) {
    const h = p.handover;
    if (!id(r.garrison) || !scoped(h) || h.objective !== r.garrison ||
        !id(h.successor) || h.successor === p.squad || h.ack !== true ||
        h.viable !== true || h.at < r.at) return veto('handover');
  }
  if (r.leaving !== null && !id(r.leaving)) return veto('position unknown');
  const abandon = flow.protectedIds.includes(r.leaving);
  if (abandon && !(collapse && d.lostPosition === r.leaving &&
      d.collapseAt <= flow.tick)) return veto('imminent receipt');

  if (p.kind === 'effort' && (a.singleMain !== true || a.productive !== true ||
      a.decisive !== true || !seconds(a.share) || a.share < 0.6 || a.share > 1 ||
      a.stalled !== false || a.culminated !== false)) return veto('axis');
  if (p.kind === 'stage' && (t.protectedArea !== true || !id(p.purpose) ||
      p.expiresAt - ctx.now > a.timeRemaining)) return veto('staging');
  if (p.kind === 'garrison' && (a.gap !== true || a.viableOnArrival !== true ||
      !positive(a.gapAt))) return veto('garrison');
  let deadline = Math.min(p.expiresAt, ctx.now + a.timeRemaining);
  if (p.kind === 'garrison') deadline = Math.min(deadline, a.gapAt);
  let eta = t.footUpper, mobility = 'foot';
  if (relief) {
    // Only preservation at a rendezvous. Never create a new assault.
    if (!collapse || d.rendezvous !== p.area || d.immobile !== true ||
        d.decisive !== true || d.beatsObserve !== true || !id(d.partner) ||
        d.partner === p.squad || typeof a.stalled !== 'boolean' ||
        typeof a.culminated !== 'boolean' || !positive(a.concentration) ||
        a.concentration < (a.stalled || a.culminated ? 2 : 1.5)) return veto('distress');
    deadline = Math.min(deadline, d.collapseAt);
    // A failed or active delivery cannot silently become a fresh foot start.
    if (!scoped(m, 15) || !['available','unavailable'].includes(m.status))
      return veto('await fresh local reassessment');
    if (m.status === 'available' && m.feasible === true &&
        m.quietPickup === true && m.exposedRoute === false && t.motorPassable === true &&
        count(m.capacity) && m.capacity >= r.men && m.dropShort === true) {
      const legs = [m.fetch, m.load, m.transit, m.dismount, m.footFinish];
      if (legs.every(seconds) && positive(m.footFinish) && positive(m.transit)) {
        const lift = legs.reduce((sum, leg) => sum + leg, 0);
        if (lift < eta) { eta = lift; mobility = 'urgentRelief'; }
      }
    }
  }
  if (ctx.now + eta >= deadline) return veto('late');
  return { eligible: true, kind: p.kind, area: p.area, mobility, etaUpper: eta,
    deadline, arrivalAge, lateAssignment: arrivalAge !== null && arrivalAge > 30,
    lossUpper: a.lossUpper, collapseTrace: abandon || relief ? d.trace : null };
}

module.exports = { assess };
