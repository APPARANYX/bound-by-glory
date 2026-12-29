(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./terrain-intel.js'));
  else root.BraidTerrainLedger = factory(root.BraidTerrainIntel);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (intel) {
  'use strict';
  // The arbiter supplies the current epoch's delivered sitrep and up to
  // three preselected issued-map approaches per axis/class/direction.
  // No retained reports: rebuilding from L.last after reset clears the view.
  function view(flags, ledger, now, input) {
    if (flags?.terrainIntel !== true || flags.axisLedger !== true) return ledger;
    const { axis } = input;
    if (!Object.hasOwn(ledger.last, axis)) return ledger;
    const terrain = terrainRows(flags, now, input);
    return { ...ledger, last: { ...ledger.last, [axis]: { ...ledger.last[axis], terrain } } };
  }

  // Delivered geography does not require a combat window on this axis.
  function terrainRows(flags, now, input, witnesses) {
    const { side, axis, direction, mobility, position, approaches } = input;
    if (!Array.isArray(approaches) || approaches.length > 3)
      throw RangeError('expected up to three approaches');
    return approaches.map(({ approach, origin, reports }) => {
      const scope = { side, axis, direction, mobility, approach };
      const { assessment, reason, evidence } = intel.explain(flags, now, scope, reports);
      if (witnesses) witnesses.push(evidence);
      // Access from a reported origin is distinct from passage on the approach.
      // Being outside the origin does not establish a blocked route.
      const fresh =
        Number.isFinite(now) &&
        Number.isFinite(position?.receivedAt) &&
        position.receivedAt <= now &&
        position.side === side &&
        Number.isFinite(position.observedAt) &&
        position.observedAt >= 0 &&
        position.observedAt <= position.receivedAt &&
        now - position.observedAt <= 30 &&
        Number.isFinite(position.x) &&
        Number.isFinite(position.z);
      const located =
        fresh &&
        Number.isFinite(origin?.x) &&
        Number.isFinite(origin.z) &&
        Number.isFinite(origin.radius) &&
        origin.radius >= 0 &&
        Math.hypot(position.x - origin.x, position.z - origin.z) <= origin.radius;
      return {
        ...scope,
        assessment,
        reason,
        originAge: fresh ? now - position.observedAt : null,
        fromReportedPosition: located ? assessment.access : 'unknown'
      };
    });
  }
  // Duration from departure on a subsequent matching crossing. Never an
  // arrival promise for a unit still waiting for orders. No scoring input.
  function forecast(now, side, origin, axis, assessment, oldestFix) {
    const { access, observedAt, travelSeconds } = assessment;
    if (access !== 'reported-passable' || !(travelSeconds > 0 && travelSeconds <= observedAt)) return null;
    return {
      side,
      origin,
      axis,
      direction: 'inbound',
      mobility: 'foot',
      issuedAt: now,
      observedAt,
      validUntil: Math.min(observedAt, oldestFix) + 30,
      secondsFromDeparture: travelSeconds
    };
  }

  // The assessment already resolved scope, closure, conflicts and relay
  // duplicates. One matching trip suffices to witness the duration. Pick
  // the earliest receipt, then stable IDs, independent of inbox order.
  function sourced(estimate, evidence, fixes) {
    if (!estimate) return null;
    let trip = null;
    for (const row of evidence) {
      if (
        row.reading !== 'complete' ||
        row.observedAt !== estimate.observedAt ||
        row.facts.travelSeconds !== estimate.secondsFromDeparture
      )
        continue;
      if (
        !trip ||
        row.receivedAt < trip.receivedAt ||
        (row.receivedAt === trip.receivedAt &&
          (row.source < trip.source || (row.source === trip.source && row.observation < trip.observation)))
      )
        trip = row;
    }
    if (!trip) return null;
    const { source, observation, observedAt, receivedAt } = trip;
    const sources = {
      crossing: { source, observation, observedAt, receivedAt },
      fixes,
      oldestAt: Math.min(observedAt, ...fixes.map(f => f.observedAt)),
      receivedAt: Math.max(receivedAt, ...fixes.map(f => f.receivedAt))
    };
    return { ...estimate, sources };
  }

  // A derived view only. Scope by issued origin, never by a route guessed
  // from a centroid. Use the newest delivered squad fix in each origin.
  // inbox is the force view's already age-checked position picture.
  function approaches(flags, ledger, now, side, axis, issued, inbox, reports) {
    if (!flags?.terrainIntel || !flags.axisLedger) return undefined;
    var origins = issued
      .filter(function (o) {
        return o.id !== axis;
      })
      .slice(0, 3);
    return origins.map(function (o) {
      var fix = null,
        source = null;
      for (var key in inbox) {
        var r = inbox[key];
        if (
          !r ||
          !Number.isFinite(r.src) ||
          r.src < 0 ||
          !Number.isFinite(r.t) ||
          r.src > r.t ||
          r.t > now ||
          now - r.src > 30 ||
          r.transit !== 0 ||
          !Number.isFinite(r.x) ||
          !Number.isFinite(r.z) ||
          Math.hypot(r.x - o.x, r.z - o.z) > o.radius ||
          (fix && fix.observedAt >= r.src)
        )
          continue;
        fix = { side: side, observedAt: r.src, receivedAt: r.t, x: r.x, z: r.z };
        source = key;
      }
      const witnesses = flags.etaSources ? [] : null;
      var rows = terrainRows(
        flags,
        now,
        {
          side: side,
          axis: axis,
          direction: 'inbound',
          mobility: 'foot',
          position: fix,
          approaches: [{ approach: o.id, origin: o, reports: reports }]
        },
        witnesses
      );
      var entry = rows[0];
      entry.positionSource = source;
      if (
        flags.footEta === true &&
        flags.shiftAccess === true &&
        fix &&
        entry.fromReportedPosition === 'reported-passable'
      ) {
        const areas = issued.filter(a => a.radius > 0 && Math.hypot(fix.x - a.x, fix.z - a.z) <= a.radius);
        if (areas.length === 1 && areas[0] === o) {
          let estimate = forecast(now, side, o.id, axis, entry.assessment, fix.observedAt);
          if (witnesses)
            estimate = sourced(estimate, witnesses[0], [
              { source, observedAt: fix.observedAt, receivedAt: fix.receivedAt }
            ]);
          if (estimate) entry.footEta = estimate;
        }
      }
      return entry;
    });
  }
  // A fixed partition of friendly, issued rear areas. Objectives take
  // precedence at both sampling and query time. Never join overlapping
  // circles into a larger area or extrapolate to the nearest distant origin.
  function assemblyAt(areas, x, z) {
    let picked = null,
      nearest = Infinity;
    for (const a of areas || []) {
      const d = (a.x - x) ** 2 + (a.z - z) ** 2;
      if (!(d <= a.radius ** 2)) continue;
      if (d < nearest) {
        nearest = d;
        picked = a;
      } else if (d === nearest) picked = null;
    }
    return picked;
  }
  // A G1 shift can target an axis with no prior combat window. Use the same
  // delivered geography, but locate every proposed mover, never a bystander.
  function shift(flags, now, side, axis, issued, inbox, reports, movers, assembly) {
    if (flags?.shiftAccess !== true || flags.terrainIntel !== true) return undefined;
    const unknown = reason => ({ access: 'unknown', reason });
    if (!movers.length) return unknown('no movers');
    const fixes = flags.etaSources ? [] : null;
    let origin = null,
      oldestFix = now;
    for (const key of movers) {
      const r = inbox[key];
      if (
        !r ||
        r.transit !== 0 ||
        !Number.isFinite(r.x) ||
        !Number.isFinite(r.z) ||
        !Number.isFinite(r.src) ||
        !Number.isFinite(r.t) ||
        r.src < 0 ||
        r.src > r.t ||
        r.t > now ||
        now - r.src > 30
      )
        return unknown('no foot fix');
      const areas = issued.filter(o => o.radius > 0 && Math.hypot(r.x - o.x, r.z - o.z) <= o.radius);
      if (!areas.length && flags.assemblyIntel) {
        const a = assemblyAt(assembly, r.x, r.z);
        if (a && a.side === side) areas.push(a);
      }
      if (areas.length !== 1 || areas[0].id === axis) return unknown('no distinct origin');
      if (origin !== null && origin !== areas[0].id) return unknown('mixed origins');
      origin = areas[0].id;
      if (fixes) fixes.push({ source: key, observedAt: r.src, receivedAt: r.t });
      oldestFix = Math.min(oldestFix, r.src);
    }
    const scope = { side, axis, direction: 'inbound', mobility: 'foot', approach: origin };
    const { assessment, reason, evidence } = intel.explain(flags, now, scope, reports);
    const result = { ...assessment, reason, origin };
    if (flags.footEta === true) {
      let estimate = forecast(now, side, origin, axis, assessment, oldestFix);
      if (fixes) estimate = sourced(estimate, evidence, fixes);
      if (estimate) result.footEta = estimate;
    }
    return result;
  }
  // Historical geometry only. A completed leg between two objectives supplies
  // no evidence that today's movers are at its origin or safe along it.
  function objectiveLink(flags, now, side, origin, axis, reports) {
    const scope = { side, axis, direction: 'inbound', mobility: 'foot', approach: origin };
    const { assessment, reason, evidence } = intel.explain(flags, now, scope, reports);
    const eta = sourced(forecast(now, side, origin, axis, assessment, now), evidence, []);
    if (!eta || !Number.isFinite(assessment.exposedSeconds))
      return { access: assessment.access === 'blocked' ? 'blocked' : 'unknown', reason };
    return {
      access: assessment.access,
      reportedSeconds: assessment.travelSeconds,
      exposedSeconds: assessment.exposedSeconds,
      crossing: eta.sources.crossing
    };
  }
  // The duration witness selected by sourced can differ from the observer
  // whose exposure G3 retained on a tie. Credit only a joint measurement.
  function legReference(flags, now, side, leg, reports) {
    const scope = { side, axis: leg.to, approach: leg.from, direction: 'inbound', mobility: 'foot' };
    const { assessment, evidence } = intel.explain(flags, now, scope, reports);
    const point = assessment.reference;
    const trip = leg.crossing;
    if (
      !point ||
      !trip ||
      assessment.access !== 'reported-passable' ||
      assessment.observedAt !== trip.observedAt ||
      assessment.travelSeconds !== leg.reportedSeconds ||
      assessment.exposedSeconds !== leg.exposedSeconds
    )
      return null;
    // A relay cannot turn a single observation into two different legs.
    if (
      reports.some(
        r =>
          Number.isFinite(r?.receivedAt) &&
          r.receivedAt >= 0 &&
          r.receivedAt <= now &&
          r.side === side &&
          r.source === trip.source &&
          r.observation === trip.observation &&
          (r.axis !== leg.to || r.approach !== leg.from || r.direction !== 'inbound' || r.mobility !== 'foot')
      )
    )
      return null;
    const witness = evidence.find(
      r =>
        r.reading === 'complete' &&
        r.source === trip.source &&
        r.observation === trip.observation &&
        r.observedAt === trip.observedAt &&
        r.receivedAt === trip.receivedAt
    );
    const facts = witness?.facts;
    if (
      facts?.reference?.x !== point.x ||
      facts.reference.z !== point.z ||
      facts.reference.observedAt !== point.observedAt ||
      facts.travelSeconds !== leg.reportedSeconds ||
      facts.exposedSeconds !== leg.exposedSeconds
    )
      return null;
    return point;
  }
  function assemblyReport(flags, now, side, axis, area, reports) {
    const scope = { side, axis, approach: area.id, direction: 'inbound', mobility: 'foot' };
    const { assessment, reason } = intel.explain(flags, now, scope, reports);
    return { ...scope, assessment, reason };
  }
  return Object.freeze({ view, approaches, shift, assemblyAt, assemblyReport, objectiveLink, legReference });
});
