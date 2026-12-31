'use strict'
const { assess } = require('./belief.cjs')

const amount = x => Number.isFinite(x) && x >= 0
const named = x => typeof x === 'string' && x.length > 0
function current(r, s) {
  return r && r.side === s.side && r.squad === s.squad && r.epoch === s.epoch && r.axis === s.axis &&
    amount(r.at) && r.at >= s.start && r.at <= r.received && amount(r.received) &&
    r.received <= s.now && s.now-r.at <= 15
}

// G3 and G2c own route and feasibility judgements. A candidate still has to
// beat observation and pass all G4 gates at commitPlan. No helper selection.
function alternative(scope, sample, exit, aid) {
  if (current(exit,scope) && exit.covered === true && exit.safer === true &&
      exit.reachable === true && exit.accepted === true && named(exit.area))
    return {course:'pullBack', effect:'relief-at-rally', area:exit.area}
  if (!['pinned','surrounded'].includes(sample?.pressure) || !current(aid,scope) ||
      aid.immobile !== true || aid.decisive !== true || aid.spent !== false ||
      aid.legal !== true || aid.role !== 'line' || aid.free !== true || aid.main !== false ||
      aid.reachable !== true || !named(aid.rendezvous) || !amount(aid.ratio) ||
      typeof aid.stalled !== 'boolean' || aid.ratio < (aid.stalled ? 2 : 1.5) ||
      !amount(aid.eta) || !amount(aid.collapseIn) ||
      aid.eta + scope.now-aid.at >= aid.collapseIn) return null
  return {course:'relieve', effect:'defensive-reinforcement', area:aid.rendezvous}
}

// Delivery stamps the side and receipt time. The caller supplies a single snapshot of
// predecision G4 eligibility and never replace it with the downgraded total.
function picture(prior, flags, input) {
  if (flags?.cohesionReports !== true ||
      !['g2','ca','g3','g4','g5','kit'].every(k => flags[k] === true)) return prior
  const { scope, inbox, previous, g2, eligiblePower, protectedByG2 } = input
  if (!named(scope.side) || !named(scope.axis) || !['foot','transport'].includes(scope.phase) || !amount(eligiblePower) || typeof g2 !== 'boolean' ||
      typeof protectedByG2 !== 'boolean') throw Error('incomplete picture')
  const foot = scope.phase === 'foot'
  const reports = foot ? inbox.filter(r => r.side === scope.side) : []
  const priorBelief = previous?.side === scope.side ? previous : null
  const belief = Object.freeze({ ...assess(scope,reports,priorBelief,g2), side:scope.side })
  const r = belief.sample
  const hold = protectedByG2 || belief.since !== null
  const expired = belief.protectedUntil !== null && scope.now >= belief.protectedUntil
  const viable = foot && !hold && belief.state === 'steady' && r.n > 1 && eligiblePower > 1 && !r.unknown &&
    r.pressure === 'none'
  const needsResponse = belief.trigger && !protectedByG2 && belief.since === scope.now
  return {
    belief,
    g2: {
      distress: belief.trigger, defaultCourse: hold ? 'observe' : null,
      review: needsResponse || (expired && !protectedByG2),
      alternative: foot && belief.trigger && r ? alternative(scope,r,input.exit,input.aid) : null
    },
    g4: {
      key:scope.squad, axis:scope.axis, distress:belief.trigger,
      protected:protectedByG2 || (hold && !expired), eligiblePower,
      assaultPower:viable ? Math.min(eligiblePower,r.n) : 0,
      watchPower:r && !r.unable ? Math.max(0,r.n-r.breaks) : 0,
      confirmedLosses:r?.losses ?? null, recoverySeconds:belief.recoveryAge
    }
  }
}
module.exports = {picture}
