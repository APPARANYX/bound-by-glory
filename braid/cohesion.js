/* G6 reported cohesion (spec 006): the squad's local poll, the HQ's belief over delivered reports, and the
   advisory picture for G2/G4. Astra's offline modules (braid/g6-offline/*.cjs), moved here unchanged so the live
   game can load them; the offline files re-export from here, so their tests run against this code. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidCohesion = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---- local.cjs: the squad's own reports ----
  // Events are ordered locally. The release instant is a conservative replay fence.
  function flight(state, event, at) {
    if (!Number.isFinite(at) || at < 0 || at < (state?.at ?? 0)) throw Error('event time');
    if (event === 'flee') return { silent: true, at };
    if (state?.silent && ['recovered', 'back', 'pickedUp'].includes(event) && at > state.at)
      return { silent: false, at };
    return state;
  }

  function canSight(state, observed, now) {
    return (
      !state?.silent &&
      Number.isFinite(now) &&
      Number.isFinite(observed) &&
      observed > (state?.at ?? -1) &&
      observed <= now
    );
  }

  function reunion({ alone, cutOff, knowsRally, accepts }) {
    if (!(alone && cutOff)) return null;
    return knowsRally && accepts ? 'return-to-unit' : 'seek-contact-when-safe';
  }

  // One synchronous local poll. No world or roster traversal. Counts refer to
  // reporting men only. Breaks are new episodes, not repeated panic ticks.
  function poll({ squad, epoch, at, size, losses, transfers, pressure, unable }, replies) {
    const seen = new Set();
    let total = 0,
      breaks = 0,
      isolated = 0,
      support = 0;
    for (const r of replies) {
      if (r.squad !== squad || r.epoch !== epoch || r.at !== at) continue;
      if (
        !r.id ||
        seen.has(r.id) ||
        !Number.isFinite(r.stress) ||
        r.stress < 0 ||
        r.stress > 1 ||
        ![r.broke, r.isolated, r.supported].every(v => typeof v === 'boolean')
      )
        return null;
      seen.add(r.id);
      total += r.stress;
      breaks += Number(r.broke);
      isolated += Number(r.isolated);
      support += Number(r.supported && !r.isolated);
    }
    const n = seen.size;
    if (!n || !Number.isSafeInteger(size) || n > size) return null;
    const mean = Number((total / n).toFixed(12));
    return {
      squad,
      epoch,
      at,
      size,
      n,
      unknown: size - n,
      losses,
      transfers,
      pressure,
      unable,
      breaks,
      isolated,
      supported: support === n && n > 1,
      band: mean >= 0.6 ? 'high' : mean <= 0.4 ? 'low' : 'mid'
    };
  }

  // ---- belief.cjs: what the HQ believes from delivered reports ----
  // One scope per assignment. Timestamps are simulation seconds. Never spread
  // incoming objects into a picture. A relay retains its original observation.
  const fields = [
    'at',
    'size',
    'n',
    'unknown',
    'losses',
    'transfers',
    'breaks',
    'isolated',
    'supported',
    'unable',
    'pressure',
    'band'
  ];
  const count = x => Number.isSafeInteger(x) && x >= 0;
  function valid(r) {
    return (
      [r.size, r.n, r.unknown, r.losses, r.transfers, r.breaks, r.isolated].every(count) &&
      r.n > 0 &&
      r.n <= r.size &&
      r.unknown === r.size - r.n &&
      r.breaks <= r.n &&
      r.isolated <= r.n &&
      typeof r.supported === 'boolean' &&
      (!r.supported || (!r.isolated && r.n > 1)) &&
      typeof r.unable === 'boolean' &&
      ['none', 'close', 'pinned', 'surrounded'].includes(r.pressure) &&
      ['low', 'mid', 'high'].includes(r.band)
    );
  }
  function history({ battleId, side, squad, epoch, axis, start, now }, inbox) {
    const samples = new Map();
    for (const r of inbox) {
      if (
        r.battleId !== battleId ||
        r.side !== side ||
        r.squad !== squad ||
        r.epoch !== epoch ||
        (r.axis !== undefined && r.axis !== axis) ||
        !Number.isFinite(r.at) ||
        !Number.isFinite(r.received) ||
        r.at < start ||
        r.at > r.received ||
        r.received > now ||
        now - r.at > 30
      )
        continue;
      const row = Object.fromEntries(fields.map(k => [k, r[k]]));
      const old = samples.get(r.at);
      if (!valid(row) || old === null || (old && fields.some(k => old[k] !== row[k])))
        samples.set(r.at, null);
      else samples.set(r.at, row);
    }
    const rows = [];
    for (const [, r] of [...samples].sort(([a], [b]) => a - b)) {
      if (!r) rows.length = 0;
      else rows.push(r);
    }
    return rows;
  }

  function assess(scope, inbox, previous, g2 = false) {
    const { battleId, side, squad, epoch, start, now } = scope;
    if (
      typeof squad !== 'string' ||
      !squad ||
      !count(epoch) ||
      !Number.isFinite(start) ||
      start < 0 ||
      !Number.isFinite(now) ||
      now < start
    )
      throw Error('invalid scope');
    // Only the episode clock follows the squad. Rebuild all evidence for this
    // assignment. Callers without battle IDs reset by dropping previous and inbox.
    const sameSquad =
      previous && previous.battleId === battleId && previous.side === side && previous.squad === squad;
    if (sameSquad && previous.now > now) throw Error('reset before rewind');
    let since = sameSquad ? previous.since : null;
    const rows = history(scope, inbox);
    const last = rows.at(-1);
    const fresh = !!last && now - last.at <= 15;
    const high = fresh && last.band === 'high';
    const urgent = fresh && last.unable && last.pressure !== 'none' && last.losses > 0;
    // A gap in reporting strength alone cannot prove deterioration.
    let sustained = false,
      failing = false;
    if (high)
      for (let i = rows.length - 2; i >= 0; i--) {
        const a = rows[i];
        if (a.band !== 'high') break;
        if (last.at - a.at < 10) continue;
        const worse = last.losses > a.losses || last.breaks > a.breaks || last.isolated > a.isolated;
        if (worse) sustained = true;
        if (worse && !last.supported && last.n < a.n && last.losses && !last.transfers) failing = true;
      }
    const trigger = g2 === true || urgent || sustained;
    if (trigger && since === null) since = now;

    let recoveryAge = 0;
    if (since !== null && fresh && !trigger) {
      for (let i = rows.length - 1; i >= 0; i--) {
        const a = rows[i];
        if (
          a.at <= since ||
          a.band !== 'low' ||
          !a.supported ||
          a.unable ||
          a.breaks ||
          // Each poll carries total losses on this assignment. A repeated total is not another loss.
          a.losses !== last.losses ||
          a.transfers ||
          a.unknown ||
          a.n !== last.n ||
          a.pressure !== 'none'
        )
          break;
        recoveryAge = last.at - a.at;
      }
      // Waiting for a review or a delayed radio message cannot establish recovery.
      if (last.at >= since + 60 && recoveryAge >= 15) since = null;
    }
    const strained =
      fresh &&
      (high || last.losses > (rows.at(-2)?.losses ?? 0) || last.breaks || !last.supported || last.unable);
    const state =
      g2 === true
        ? 'g2'
        : urgent || failing
          ? 'collapse'
          : sustained
            ? 'distress'
            : !fresh
              ? 'unknown'
              : since !== null
                ? 'recovering'
                : strained
                  ? 'strained'
                  : 'steady';
    const first = rows[0];
    const trend =
      rows.length < 2 || !fresh
        ? 'unknown'
        : Math.sign(['low', 'mid', 'high'].indexOf(last.band) - ['low', 'mid', 'high'].indexOf(first.band));
    return Object.freeze({
      battleId,
      side,
      squad,
      epoch,
      start,
      now,
      state,
      since,
      trigger,
      trend,
      recoveryAge,
      protectedUntil: since === null ? null : since + 60,
      sample: fresh ? Object.freeze(last) : null
    });
  }

  // ---- picture.cjs: one advisory picture for G2 and G4 ----
  const amount = x => Number.isFinite(x) && x >= 0;
  const named = x => typeof x === 'string' && x.length > 0;
  function current(r, s) {
    return (
      r &&
      r.battleId === s.battleId &&
      r.side === s.side &&
      r.squad === s.squad &&
      r.epoch === s.epoch &&
      r.axis === s.axis &&
      amount(r.at) &&
      r.at >= s.start &&
      r.at <= r.received &&
      amount(r.received) &&
      r.received <= s.now &&
      s.now - r.at <= 15
    );
  }

  // G3 and G2c own route and feasibility judgements. A candidate still has to
  // beat observation and pass all G4 gates at commitPlan. No helper selection.
  function alternative(scope, sample, exit, aid) {
    if (
      current(exit, scope) &&
      exit.covered === true &&
      exit.safer === true &&
      exit.reachable === true &&
      exit.accepted === true &&
      named(exit.area)
    )
      return { course: 'pullBack', effect: 'relief-at-rally', area: exit.area };
    if (
      !['pinned', 'surrounded'].includes(sample?.pressure) ||
      !current(aid, scope) ||
      aid.immobile !== true ||
      aid.decisive !== true ||
      aid.spent !== false ||
      aid.legal !== true ||
      aid.role !== 'line' ||
      aid.free !== true ||
      aid.main !== false ||
      aid.reachable !== true ||
      !named(aid.rendezvous) ||
      !amount(aid.ratio) ||
      typeof aid.stalled !== 'boolean' ||
      aid.ratio < (aid.stalled ? 2 : 1.5) ||
      !amount(aid.eta) ||
      !amount(aid.collapseIn) ||
      aid.eta + scope.now - aid.at >= aid.collapseIn
    )
      return null;
    return { course: 'relieve', effect: 'defensive-reinforcement', area: aid.rendezvous };
  }

  // Delivery stamps side, receipt time and battleId when used by the scope.
  // Preserve the caller's snapshot of predecision G4 eligibility.
  function picture(prior, flags, input) {
    if (
      flags?.cohesionReports !== true ||
      !['g2', 'ca', 'g3', 'g4', 'g5', 'kit'].every(k => flags[k] === true)
    )
      return prior;
    const { scope, inbox, previous, g2, eligiblePower, protectedByG2 } = input;
    if (
      !named(scope.side) ||
      !named(scope.axis) ||
      !['foot', 'transport'].includes(scope.phase) ||
      !amount(eligiblePower) ||
      typeof g2 !== 'boolean' ||
      typeof protectedByG2 !== 'boolean'
    )
      throw Error('incomplete picture');
    const foot = scope.phase === 'foot';
    const belief = assess(scope, foot ? inbox : [], previous, g2);
    const r = belief.sample;
    const hold = protectedByG2 || belief.since !== null;
    const expired = belief.protectedUntil !== null && scope.now >= belief.protectedUntil;
    const viable =
      foot &&
      !hold &&
      belief.state === 'steady' &&
      r.n > 1 &&
      eligiblePower > 1 &&
      !r.unknown &&
      r.pressure === 'none';
    const needsResponse = belief.trigger && !protectedByG2 && belief.since === scope.now;
    return {
      belief,
      g2: {
        distress: belief.trigger,
        defaultCourse: hold ? 'observe' : null,
        review: needsResponse || (expired && !protectedByG2),
        alternative: foot && belief.trigger && r ? alternative(scope, r, input.exit, input.aid) : null
      },
      g4: {
        key: scope.squad,
        axis: scope.axis,
        distress: belief.trigger,
        protected: protectedByG2 || (hold && !expired),
        eligiblePower,
        assaultPower: viable ? Math.min(eligiblePower, r.n) : 0,
        watchPower: r && !r.unable ? Math.max(0, r.n - r.breaks) : 0,
        confirmedLosses: r?.losses ?? null,
        recoverySeconds: belief.recoveryAge
      }
    };
  }

  return { flight, canSight, reunion, poll, assess, picture };
});
