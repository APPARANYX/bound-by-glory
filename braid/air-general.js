// The policy receives only delivered reports, mapped geometry and own resources.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./air-support.js'), require('./tactics/force/tactics.js'));
  else root.BraidAirGeneral = factory(root.BraidAirSupport, root.BraidTacticsForce);
})(globalThis, function (air, force) {
  'use strict';
  const { fighterLine } = air,
    { evidence } = force;
  const enabled = flags =>
    flags?.airSupport === true &&
    flags.airGeneral === true &&
    flags.axisLedger === true &&
    flags.ownForceReports === true &&
    flags.evidenceAge === true &&
    (flags.airBombing === true || flags.airStrafe === true || flags.airDrop === true);
  const inMap = (p, size) =>
    Number.isFinite(p?.x) && Number.isFinite(p.z) && p.x >= 0 && p.z >= 0 && p.x <= size && p.z <= size;
  const near = (p, a) => Math.hypot(p.x - a.x, p.z - a.z) < a.r + 50;

  // Use the same source, delivery and observation clocks as the force ledger.
  // A missing friendly fix or a stale track cannot establish clearance.
  function fixes(v) {
    if (!Array.isArray(v.squads) || !v.squads.length || !v.reports) return null;
    const clock = { t: v.t, flags: { evidenceAge: true } };
    const rows = [];
    for (const source of [...new Set(v.squads)].sort()) {
      if (
        typeof source !== 'string' ||
        !/^(us|ge)-[sr][0-9]+$/.test(source) ||
        !source.startsWith(v.side + '-') ||
        !Object.hasOwn(v.reports, source)
      )
        return null;
      const r = v.reports[source];
      if (!evidence.fresh(clock, r, true) || !inMap(r, v.size)) return null;
      const c = r.contact;
      if (
        c != null &&
        (!evidence.contactFresh(clock, r, true) ||
          !inMap(c, v.size) ||
          !Number.isFinite(c.conf) ||
          c.conf <= 0 ||
          c.conf > 1)
      )
        return null;
      rows.push({ source, r });
    }
    return rows;
  }
  function onFoot(r) {
    return (
      r.transit === 0 &&
      Number.isSafeInteger(r.size) &&
      r.size > 0 &&
      Number.isFinite(r.strength) &&
      r.strength > 0 &&
      r.strength <= 1
    );
  }

  // Clockwise radians from map north. The line has two directions, so
  // keep faction travel consistent even if the reports arrive in reverse.
  function heading(side, dx, dz) {
    if (Math.abs(dx) < 1e-10) dx = 0;
    if (dx < 0 || (dx === 0 && dz < 0)) {
      dx = -dx;
      dz = -dz;
    }
    const a = Math.atan2(dx || 0, dz);
    return side === 'us' ? a : a - Math.PI;
  }

  // Only line segments from the published scenario map. No dynamic terrain,
  // occupancy, or opponent queries. Use distance to the segment, not its centre.
  function coverLine(v, point) {
    const map = v.mappedCover;
    if (map?.epoch !== v.epoch || map.side !== v.side || !Array.isArray(map.segments)) return;
    let best;
    for (const line of map.segments) {
      if (!inMap(line, v.size)) continue;
      let dx, dz, d;
      if (line.type === 'trench') {
        if (!inMap({ x: line.x2, z: line.z2 }, v.size)) continue;
        dx = line.x2 - line.x;
        dz = line.z2 - line.z;
        const len2 = dx * dx + dz * dz;
        if (!(len2 > 0)) continue;
        const t = Math.max(0, Math.min(1, ((point.x - line.x) * dx + (point.z - line.z) * dz) / len2));
        const w = Number.isFinite(line.w) && line.w > 0 ? line.w : 0;
        d = Math.max(0, Math.hypot(point.x - line.x - t * dx, point.z - line.z - t * dz) - w);
      } else {
        if (
          !['cwall', 'bwall', 'hedgerow'].includes(line.type) ||
          !Number.isFinite(line.hw) ||
          !Number.isFinite(line.hd) ||
          line.hd <= 0 ||
          line.hw <= line.hd ||
          !Number.isFinite(line.a ?? 0)
        )
          continue;
        // Same local rectangle convention as terrain.js. Only map geometry is published.
        dx = Math.cos(line.a ?? 0);
        dz = Math.sin(line.a ?? 0);
        const x = point.x - line.x,
          z = point.z - line.z;
        d = Math.hypot(
          Math.max(0, Math.abs(x * dx + z * dz) - line.hw),
          Math.max(0, Math.abs(z * dx - x * dz) - line.hd)
        );
      }
      const bearing = heading(v.side, dx, dz);
      if (!best || d < best.d || (d === best.d && bearing < best.bearing)) best = { d, bearing };
    }
    return best?.bearing;
  }

  // Both proposal and revalidation use the same delivered HQ picture.
  function restricted(flags, v, p) {
    return (
      flags.aaMemory === true &&
      Array.isArray(v.aaReports) &&
      v.aaReports.some(
        r =>
          r?.side === v.side &&
          r.epoch === v.epoch &&
          Number.isFinite(r.at) &&
          r.at >= 0 &&
          r.at <= v.t &&
          (r.status === 'suspected' || r.status === 'confirmed') &&
          inMap(r, v.size) &&
          Number.isFinite(r.radius) &&
          r.radius > 0 &&
          Math.hypot(p.x - r.x, p.z - r.z) <= r.radius
      )
    );
  }
  // A8 considers issued objectives from this HQ's own report picture. An
  // assignment follows the squad's dated report, never a live order or roster.
  function assigned(r, id) {
    return (
      r.order === id &&
      (r.posture === 'assault' || r.posture === 'defend') &&
      Number.isFinite(r.assignedAt) &&
      r.assignedAt >= 0 &&
      r.assignedAt <= r.contact.observedAt
    );
  }

  /* sizedDrop (spec 023). The force says where it wants men, how many and why (v.wish), from its own reports. Here his own
     means decide: his points, his reserve and what he earns. A flight of the size he wants goes at once when he can have it.
     Otherwise he saves up for it, WAIT_S s at the most, or takes the biggest he can have in that time. While his men at the
     front are a squad short the reserve goes there by road, and he waits for no more of it. At the end of the wait he goes with
     what he has. Never fewer than LEAST men: eight of them took nothing (spec 022).
     Returns { squads } to send now, { squads, until } to wait for, or null. */
  const WAIT_S = 60, // two minutes lost him battles he would have won: the enemy had filled the place by then (plan.md)
    LEAST = 16,
    MOST = 32,
    FLIGHT_S = 100; // s of the battle it takes them to come down and do something there
  function flightFor(flags, v) {
    const { wish, means, flight } = v;
    if (flags.sizedDrop !== true || !wish || !means || !inMap(wish.axis ?? {}, v.size)) return null;
    if (outstanding(v.prior?.byKind.drop) || restricted(flags, v, wish.axis) || means.left < FLIGHT_S)
      return null;
    const { perSquad, period, perObjective } = means;
    const least = Math.ceil(LEAST / perSquad);
    const most = Math.min(Math.ceil(wish.men / perSquad), Math.floor(MOST / perSquad), means.room);
    const wait = squads => {
      const men = Math.max(0, squads * perSquad - means.men),
        points = Math.max(0, means.price - means.points);
      if (men && means.called) return Infinity;
      // One man and perObjective points for each objective of his, every period.
      const rounds = Math.ceil(Math.max(men, points / perObjective) / wish.held);
      return Math.max(means.ready, rounds > 0 ? means.next + (rounds - 1) * period : 0);
    };
    const saving = flight?.epoch === v.epoch ? flight : null;
    // After a wait he saves for no other flight for a while. One that he can have at once he takes.
    const patience = !saving ? WAIT_S : Math.max(0, saving.until - v.t);
    for (let squads = most; squads >= least; squads--) {
      const s = wait(squads);
      if (!s) return { squads };
      if (s <= patience) return { squads, until: saving ? saving.until : v.t + WAIT_S };
    }
    return null;
  }
  // The flight is an ordinary pick of the one support decision, with the report that shows the place as its evidence.
  function sized(flags, v) {
    const go = flightFor(flags, v);
    if (!go || go.until != null) return null;
    const { axis, source, seen } = v.wish;
    const r = source != null && v.reports?.[source];
    if (!r || !evidence.fresh({ t: v.t, flags: { evidenceAge: true } }, r) || !(seen <= v.t)) return null;
    return { kind: 'drop', squads: go.squads, source, r, seen, point: axis, axis, response: 'landing' };
  }
  // No bomb and no strafing run where his own men are coming down, or have come down and not reported yet.
  function underChutes(flags, v, p) {
    const m = flags.sizedDrop === true && v.prior?.byKind.drop;
    return !!m && m.squads != null && outstanding(m) && Math.hypot(p.x - m.x, p.z - m.z) <= 120;
  }

  function choose(flags, v, rows) {
    const flight = sized(flags, v);
    if (flight) return flight;
    if (!rows) return;
    // He saves up for a flight: the next drop is that one, not the refill of a holder.
    if (flags.sizedDrop === true && v.flight?.epoch === v.epoch && v.t < v.flight.until)
      v = { ...v, available: { ...v.available, drop: false } };
    if (!flags.airResponse || !flags.supportPoints) return chooseAt(flags, v, rows);
    if (!v.prior || !Array.isArray(v.markers) || !v.available) return;
    const available = { ...v.available };
    for (const [kind, receipt] of Object.entries(v.prior.byKind)) {
      if (outstanding(receipt)) available[kind] = false;
    }
    const options = [];
    for (const { axis, belief } of v.markers) {
      const focus = axis.id === v.axis?.id;
      const held = belief?.owner === v.side;
      const active = rows.filter(
        ({ r }) =>
          onFoot(r) &&
          r.contact &&
          r.contact.observedAt > v.prior.at &&
          (((held || focus) && near(r.contact, axis)) || assigned(r, axis.id))
      );
      if (!active.length && !focus) continue;
      // Priority within the same decision. An unavailable choice must not
      // hide a different eligible objective. Map order breaks equal ties.
      const priority = held && active.length ? 0 : focus ? 1 : 2;
      const latest = Math.max(-1, ...active.map(({ r }) => r.contact.observedAt));
      options.push({ axis, belief, held, active, priority, latest });
    }
    options.sort((a, b) => a.priority - b.priority || b.latest - a.latest);
    for (const { axis, belief, held, active } of options) {
      const pick = chooseAt(flags, { ...v, axis, belief, available }, rows, active);
      if (!pick || pick.seen <= v.prior.at) continue;
      const again = Object.values(v.prior.byKind).some(
        m => m.axis.id === axis.id && m.kind !== 'drop' && m.status === 'completed'
      );
      const response =
        pick.kind === 'drop'
          ? 'reinforce'
          : held
            ? 'defend'
            : again || axis.id !== v.axis?.id || !near(pick.r.contact, axis)
              ? 'ongoing'
              : 'focus';
      return { ...pick, axis, response };
    }
  }

  function chooseAt(flags, v, rows, active) {
    const { axis, available: a, belief } = v;
    if (
      !axis ||
      typeof axis.id !== 'string' ||
      !axis.id ||
      !inMap(axis, v.size) ||
      !Number.isFinite(axis.r) ||
      axis.r < 0 ||
      a?.side !== v.side ||
      a.epoch !== v.epoch ||
      a.at !== v.t ||
      !Number.isSafeInteger(a.budget) ||
      a.budget < 1
    )
      return;
    if (belief?.owner === v.side && !active?.length) {
      // A paid replacement can reinforce a reported depleted holder. The
      // reserve is never committed and an ordinary pending respawn wins.
      if (
        restricted(flags, v, axis) ||
        flags.airDrop !== true ||
        flags.respawn !== true ||
        a.drop !== true ||
        a.replacementAvailable !== true ||
        a.respawnPending !== false ||
        !Number.isFinite(belief.t) ||
        belief.t < 0 ||
        belief.t > v.t ||
        v.t - belief.t > evidence.HOT ||
        rows.some(({ r }) => r.contact && near(r.contact, axis))
      )
        return;
      const holder = rows.find(
        ({ r }) =>
          onFoot(r) &&
          r.order === axis.id &&
          r.posture === 'defend' &&
          Number.isFinite(r.assignedAt) &&
          r.assignedAt >= 0 &&
          r.assignedAt <= r.src &&
          r.strength < 1 &&
          r.contact === null &&
          Math.hypot(r.x - axis.x, r.z - axis.z) <= axis.r
      );
      if (holder) return { kind: 'drop', ...holder, point: axis, seen: holder.r.src };
      return;
    }
    // A8 has already grouped the same validated reports by objective.
    const contacts = active ?? rows.filter(({ r }) => onFoot(r) && r.contact && near(r.contact, axis));
    contacts.sort((a, b) => b.r.contact.observedAt - a.r.contact.observedAt);
    for (const row of contacts) {
      const point = row.r.contact;
      if (restricted(flags, v, point) || underChutes(flags, v, point)) continue;
      // Conservative game-space veto covering the authored pass and edge clamp.
      if (rows.some(({ r }) => Math.hypot(r.x - point.x, r.z - point.z) <= 65)) continue;
      const bomb = flags.airBombing === true && a.bomb === true;
      const strafe = flags.airStrafe === true && a.strafe === true;
      if (!bomb && !strafe) return;
      // Match the force's opposition rule. A second relay of the same
      // position is not a second track when choosing between available types.
      const spread = contacts.some(({ r }) => Math.hypot(r.contact.x - point.x, r.contact.z - point.z) >= 15);
      if (strafe && flags.airBearing === true) {
        // Use the force ledger's 15 m duplicate rule. A pair must fit this
        // pass, and the midpoint gets the same friendly veto as a single fix.
        const clear = (p, bearing) => {
          const centre = fighterLine(p.x, p.z, bearing, v.size, flags.airBattery === true);
          return rows.every(({ r }) => Math.hypot(r.x - centre.x, r.z - centre.z) > 65);
        };
        const span = flags.airBattery === true ? 96 : 40;
        const other = contacts.find(({ r }) => {
          const d = Math.hypot(r.contact.x - point.x, r.contact.z - point.z);
          return d >= 15 && d <= span;
        });
        if (other) {
          const q = other.r.contact;
          const mid = { x: (point.x + q.x) / 2, z: (point.z + q.z) / 2 };
          const bearing = heading(v.side, q.x - point.x, q.z - point.z);
          if (
            restricted(flags, v, mid) ||
            !clear(mid, bearing) ||
            rows.some(
              ({ r }) => Math.hypot(r.x - mid.x, r.z - mid.z) <= 65 || Math.hypot(r.x - q.x, r.z - q.z) <= 65
            )
          )
            continue;
          return {
            kind: 'strafe',
            ...row,
            point: mid,
            seen: point.observedAt,
            bearing,
            evidence: {
              second: other.source,
              secondSeen: q.observedAt,
              secondSent: other.r.src,
              secondDelivered: other.r.t
            }
          };
        }
        if (!spread) {
          const bearing = coverLine(v, point);
          if (!clear(point, bearing ?? (v.side === 'us' ? Math.PI / 2 : -Math.PI / 2))) continue;
          if (bearing != null)
            return {
              kind: 'strafe',
              ...row,
              point,
              seen: point.observedAt,
              bearing,
              evidence: { cover: true }
            };
        }
      }
      const kind = strafe && (!bomb || !spread) ? 'strafe' : 'bomb';
      return { kind, ...row, point, seen: point.observedAt };
    }
  }

  function follow(v, m, c) {
    if (m.status === 'scheduled') {
      const ack = c.airSupportResult(m.id, m.epoch);
      if (
        ack?.id !== m.id ||
        ack.epoch !== m.epoch ||
        !Number.isFinite(ack.time) ||
        ack.time < m.at ||
        ack.time > v.t ||
        !(ack.status === 'aborted' || (ack.status === 'completed' && ack.time >= m.end))
      )
        return;
      m.status = ack.status;
      m.finishedAt = ack.time;
      if (m.squads != null && ack.squads) m.landed = ack.squads.length;
    }
    // A terminal acknowledgement alone says nothing about the objective.
    if (m.status !== 'completed' || m.observedAt != null || v.t <= m.finishedAt) return;
    // A8 also accepts a new ground observation at the reported event
    // itself when an assignment was still in progress away from its flag.
    const observed = p => near(p, m.axis) || (m.response && near(p, { x: m.x, z: m.z, r: 0 }));
    const update = fixes(v)?.find(
      ({ r }) =>
        onFoot(r) &&
        r.src > m.finishedAt &&
        (r.contact
          ? r.contact.observedAt > m.finishedAt && observed(r.contact)
          : r.contact === null && observed(r))
    );
    if (update) {
      m.observedAt = update.r.contact?.observedAt ?? update.r.src;
      m.observer = update.source;
    }
  }

  function validScope(v) {
    return (
      !!v &&
      Number.isSafeInteger(v.epoch) &&
      v.epoch > 0 &&
      ['us', 'ge'].includes(v.side) &&
      Number.isFinite(v.t) &&
      v.t >= 0 &&
      Number.isFinite(v.size) &&
      v.size > 0
    );
  }

  // Recheck the submitted point against the adapter's own current, scoped input.
  // The authority supplies this view independently. Never trust a caller's roster,
  // availability, target coordinates or claim that a report is still current.
  function requestId(flags, v, kind) {
    const prefix = 'air-' + v.side + '-' + v.epoch;
    return flags.supportPoints === true ? prefix + '-' + kind + '-' + Math.round(v.t * 1e6) : prefix;
  }
  function matchesReport(flags, trusted, req) {
    if (
      !enabled(flags) ||
      !validScope(trusted) ||
      !req?.provenance ||
      req.epoch !== trusted.epoch ||
      req.id !== requestId(flags, trusted, req.kind)
    )
      return false;
    const pick = choose(flags, trusted, fixes(trusted));
    if (!pick) return false;
    const p = req.provenance;
    return (
      req.kind === pick.kind &&
      req.squads === pick.squads &&
      req.bearing === pick.bearing &&
      ['second', 'secondSeen', 'secondSent', 'secondDelivered', 'cover'].every(
        k => p[k] === pick.evidence?.[k]
      ) &&
      req.x === pick.point.x &&
      req.z === pick.point.z &&
      p.axis === (pick.axis ?? trusted.axis).id &&
      p.source === pick.source &&
      p.seen === pick.seen &&
      p.sent === pick.r.src &&
      p.delivered === pick.r.t
    );
  }

  // The world decides availability and charges resources.
  // The arbiter excludes recovery artillery while pending.
  function consider(flags, v, ledger, c) {
    if (
      !enabled(flags) ||
      !ledger ||
      !validScope(v) ||
      typeof c?.airSupportResult !== 'function' ||
      typeof c.requestAirSupport !== 'function'
    )
      return;
    const previous = ledger.air;
    const byKind = flags.supportPoints === true ? (ledger.airByKind ??= {}) : null;
    if (previous && (previous.epoch !== v.epoch || previous.side !== v.side)) return;
    if (byKind) {
      for (const m of Object.values(byKind)) follow(v, m, c);
    } else if (previous && previous.status !== 'rejected') return follow(v, previous, c);
    const barrage = ledger.barrage;
    // sizedDrop: the wait begins here, and nothing else is bought in the same breath. The world keeps the price aside from then on.
    const go = flightFor(flags, v);
    if (go?.until != null && ledger.flight?.epoch !== v.epoch) {
      ledger.flight = { epoch: v.epoch, axis: v.wish.axis.id, at: v.t, until: go.until, squads: go.squads };
      return;
    }
    if (go && ledger.flight?.epoch === v.epoch) ledger.flight.squads = go.squads;
    const flight = sized(flags, v);
    if (flight ? barrage && !(barrage.end < v.t) : awaiting(barrage, v.t)) return;
    const pick = flight || choose(flags, v, fixes(v));
    if (!pick || (previous && pick.seen <= previous.at)) return;
    const { kind, source, point, seen, r } = pick;
    if (byKind && outstanding(byKind[kind])) return;
    const { id: axis, x, z, r: radius } = pick.axis ?? v.axis;
    const id = requestId(flags, v, kind);
    const req = {
      id,
      epoch: v.epoch,
      kind,
      x: point.x,
      z: point.z,
      ...(pick.squads != null ? { squads: pick.squads } : {}),
      ...(pick.bearing != null ? { bearing: pick.bearing } : {}),
      provenance: { axis, source, seen, sent: r.src, delivered: r.t, ...pick.evidence }
    };
    // Claim the slot before calling the synchronous adapter. A malformed or
    // mismatched receipt leaves it unconfirmed, never authorizing a second spend.
    const m = (ledger.air = {
      id,
      epoch: v.epoch,
      side: v.side,
      kind,
      at: v.t,
      status: 'unconfirmed',
      ...(pick.response ? { response: pick.response } : {}),
      ...(pick.squads != null ? { squads: pick.squads } : {}),
      axis: { id: axis, x, z, r: radius },
      x: req.x,
      z: req.z,
      ...(pick.bearing != null ? { bearing: pick.bearing, ...pick.evidence } : {}),
      source,
      seen,
      sent: r.src,
      delivered: r.t
    });
    if (byKind) byKind[kind] = m;
    const receipt = c.requestAirSupport(req);
    // sizedDrop: sent or refused, he saves for no other for a while (ledger.flight is over from now on).
    if (pick.squads != null)
      ledger.flight = {
        epoch: v.epoch,
        axis,
        at: v.t,
        until: v.t,
        squads: pick.squads,
        ...(receipt === null ? { refused: true } : {})
      };
    if (receipt === null) m.status = 'rejected';
    else if (
      receipt?.accepted === true &&
      receipt.id === id &&
      receipt.epoch === v.epoch &&
      receipt.kind === kind &&
      Number.isFinite(receipt.launch) &&
      receipt.launch >= v.t &&
      Number.isFinite(receipt.end) &&
      receipt.end > receipt.launch
    ) {
      m.status = 'scheduled';
      m.launch = receipt.launch;
      m.end = receipt.end;
    }
  }

  // A salvo of his that has not ended, or that nobody has reported on since.
  function awaiting(barrage, t) {
    return (
      !!barrage &&
      !(
        Number.isFinite(barrage.end) &&
        Number.isFinite(barrage.observedAt) &&
        barrage.end < barrage.observedAt &&
        barrage.observedAt <= t
      )
    );
  }

  // Reciprocal check for the existing arbiter before it considers artillery.
  // A replan or a terminal receipt alone cannot waive the observation requirement.
  function holdsSupport(flags, ledger) {
    if (!enabled(flags)) return false;
    if (flags.supportPoints === true && ledger?.airByKind)
      return Object.values(ledger.airByKind).some(outstanding);
    return outstanding(ledger?.air);
  }
  function outstanding(m) {
    return (
      !!m &&
      (m.status === 'scheduled' ||
        m.status === 'unconfirmed' ||
        (m.status === 'completed' && m.observedAt == null))
    );
  }

  return { consider, holdsSupport, matchesReport };
});
