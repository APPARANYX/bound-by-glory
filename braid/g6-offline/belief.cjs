'use strict'

// One scope per assignment. Timestamps are simulation seconds. Never spread
// incoming objects into a picture. A relay retains its original observation.
const fields = ['at','size','n','unknown','losses','transfers','breaks','isolated',
  'supported','unable','pressure','band']
const count = x => Number.isSafeInteger(x) && x >= 0
function valid(r) {
  return [r.size,r.n,r.unknown,r.losses,r.transfers,r.breaks,r.isolated].every(count) &&
    r.n > 0 && r.n <= r.size && r.unknown === r.size-r.n &&
    r.breaks <= r.n && r.isolated <= r.n &&
    typeof r.supported === 'boolean' && (!r.supported || (!r.isolated && r.n > 1)) &&
    typeof r.unable === 'boolean' && ['none','close','pinned','surrounded'].includes(r.pressure) &&
    ['low','mid','high'].includes(r.band)
}
function history({battleId,side,squad,epoch,axis,start,now}, inbox) {
  const samples = new Map()
  for (const r of inbox) {
    if (r.battleId !== battleId || r.side !== side || r.squad !== squad || r.epoch !== epoch ||
        (r.axis !== undefined && r.axis !== axis) || !Number.isFinite(r.at) ||
        !Number.isFinite(r.received) || r.at < start || r.at > r.received ||
        r.received > now || now-r.at > 30) continue
    const row = Object.fromEntries(fields.map(k => [k,r[k]]))
    const old = samples.get(r.at)
    if (!valid(row) || old === null || (old && fields.some(k => old[k] !== row[k])))
      samples.set(r.at,null)
    else samples.set(r.at,row)
  }
  const rows = []
  for (const [,r] of [...samples].sort(([a],[b]) => a-b)) {
    if (!r) rows.length = 0
    else rows.push(r)
  }
  return rows
}

function assess(scope, inbox, previous, g2 = false) {
  const {battleId,side,squad,epoch,start,now} = scope
  if (typeof squad !== 'string' || !squad || !count(epoch) || !Number.isFinite(start) ||
      start < 0 || !Number.isFinite(now) || now < start) throw Error('invalid scope')
  // Only the episode clock follows the squad. Rebuild all evidence for this
  // assignment. Callers without battle IDs reset by dropping previous and inbox.
  const sameSquad = previous && previous.battleId === battleId &&
    previous.side === side && previous.squad === squad
  if (sameSquad && previous.now > now) throw Error('reset before rewind')
  let since = sameSquad ? previous.since : null
  const rows = history(scope,inbox)
  const last = rows.at(-1)
  const fresh = !!last && now-last.at <= 15
  const high = fresh && last.band === 'high'
  const urgent = fresh && last.unable && last.pressure !== 'none' && last.losses > 0
  // A gap in reporting strength alone cannot prove deterioration.
  let sustained = false, failing = false
  if (high) for (let i=rows.length-2; i>=0; i--) {
    const a = rows[i]
    if (a.band !== 'high') break
    if (last.at-a.at < 10) continue
    const worse = last.losses > 0 || last.breaks > a.breaks || last.isolated > a.isolated
    if (worse) sustained = true
    if (worse && !last.supported && last.n < a.n && last.losses && !last.transfers)
      failing = true
  }
  const trigger = g2 === true || urgent || sustained
  if (trigger && since === null) since = now

  let recoveryAge = 0
  if (since !== null && fresh && !trigger) {
    for (let i=rows.length-1; i>=0; i--) {
      const a = rows[i]
      if (a.at <= since || a.band !== 'low' || !a.supported || a.unable || a.breaks ||
          a.losses || a.transfers || a.unknown || a.n !== last.n || a.pressure !== 'none') break
      recoveryAge = last.at-a.at
    }
    if (now >= since+60 && recoveryAge >= 15) since = null
  }
  const strained = fresh && (high || last.losses || last.breaks || !last.supported || last.unable)
  const state = g2 === true ? 'g2' : urgent || failing ? 'collapse' : sustained ? 'distress' :
    !fresh ? 'unknown' : since !== null ? 'recovering' : strained ? 'strained' : 'steady'
  const first = rows[0]
  const trend = rows.length < 2 || !fresh ? 'unknown' :
    Math.sign(['low','mid','high'].indexOf(last.band)-['low','mid','high'].indexOf(first.band))
  return Object.freeze({ battleId,side,squad,epoch,start,now,state,since,trigger,trend,recoveryAge,
    protectedUntil: since === null ? null : since+60,
    sample: fresh ? Object.freeze(last) : null })
}
module.exports = { assess }
