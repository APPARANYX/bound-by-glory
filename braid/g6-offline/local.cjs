'use strict'

// Events are ordered locally. The release instant is a conservative replay fence.
function flight(state, event, at) {
  if (!Number.isFinite(at) || at < 0 || at < (state?.at ?? 0)) throw Error('event time')
  if (event === 'flee') return { silent: true, at }
  if (state?.silent && ['recovered', 'back', 'pickedUp'].includes(event) && at > state.at)
    return { silent: false, at }
  return state
}

function canSight(state, observed, now) {
  return !state?.silent && Number.isFinite(now) && Number.isFinite(observed) &&
    observed > (state?.at ?? -1) && observed <= now
}

function reunion({ alone, cutOff, knowsRally, accepts }) {
  if (!(alone && cutOff)) return null
  return knowsRally && accepts ? 'return-to-unit' : 'seek-contact-when-safe'
}

// One synchronous local poll. No world or roster traversal. Counts refer to
// reporting men only. Breaks are new episodes, not repeated panic ticks.
function poll({ squad, epoch, at, size, losses, transfers, pressure, unable }, replies) {
  const seen = new Set()
  let total = 0, breaks = 0, isolated = 0, support = 0
  for (const r of replies) {
    if (r.squad !== squad || r.epoch !== epoch || r.at !== at) continue
    if (!r.id || seen.has(r.id) || !Number.isFinite(r.stress) || r.stress < 0 || r.stress > 1 ||
        ![r.broke, r.isolated, r.supported].every(v => typeof v === 'boolean')) return null
    seen.add(r.id)
    total += r.stress
    breaks += Number(r.broke)
    isolated += Number(r.isolated)
    support += Number(r.supported && !r.isolated)
  }
  const n = seen.size
  if (!n || !Number.isSafeInteger(size) || n > size) return null
  const mean = Number((total / n).toFixed(12))
  return { squad, epoch, at, size, n, unknown: size - n, losses, transfers,
    pressure, unable, breaks, isolated, supported: support === n && n > 1,
    band: mean >= .6 ? 'high' : mean <= .4 ? 'low' : 'mid' }
}
module.exports = { flight, canSight, reunion, poll }
