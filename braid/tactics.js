/* BRAID tactics public facade. Internal implementation is split by echelon and concern. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('./tactics/core/tactics.js'),
      require('./tactics/soldier/tactics.js'),
      require('./tactics/squad/tactics.js'),
      require('./tactics/force/tactics.js'),
      require('./tactics/post/tactics.js'),
      require('./tactics/force/terrain-ledger.js'),
      require('./cohesion.js')
    );
  else
    root.BraidTactics = factory(
      root.BraidTacticsCore,
      root.BraidTacticsSoldier,
      root.BraidTacticsSquad,
      root.BraidTacticsForce,
      root.BraidTacticsPost,
      root.BraidTerrainLedger,
      root.BraidCohesion
    );
})(
  typeof globalThis !== 'undefined' ? globalThis : this,
  function (Core, Soldier, Squad, Force, Post, Land, Cohesion) {
    'use strict';

    // Only map coordinates from deployment. Never consult the live spawn
    // queue, objective ownership, post availability or actual squad positions.
    function assemblyMap(side, line, slots, hq) {
      const name = side ? 'ge' : 'us';
      const areas = [];
      function add(key, point, radius) {
        if (areas.some(a => a.x === point.x && a.z === point.z)) return;
        areas.push(Object.freeze({ id: '@' + name + '/' + key, side: name, x: point.x, z: point.z, radius }));
      }
      add('line', line, Force.holdRadius);
      slots.forEach((p, i) => add('slot-' + i, p, Force.holdRadius));
      const reserve = Force.reserveArea(hq.x, hq.z, side);
      add('reserve', reserve, reserve.r);
      return Object.freeze(areas);
    }

    /* G5h. Every opportunity review of this battle, not only the one the brief still shows: one decision can commit several
     plans, each replacing the last. Counters for the whole battle, traces for the newest, each eligible one and the one
     that came nearest. The force hands a review over and never sees the record. */
    const TRACES = 16;
    // g5Estimates (spec 021): the reading on estimated marches, counted apart so that no estimate is taken for a report.
    function noteEstimate(log, estimate, add) {
      const e = (log.estimates ||= {
        reviews: 0,
        stops: 0,
        compared: 0,
        reviewsCompared: 0,
        sooner: 0,
        engaged: 0,
        reasons: {},
        stopReasons: {},
        traces: []
      });
      const rows = estimate.rows.filter(r => !r.reason);
      e.reviews++;
      e.stops += estimate.rows.length;
      e.compared += rows.length;
      if (rows.length) e.reviewsCompared++;
      if (rows.length && estimate.engaged) e.engaged++;
      e.sooner += rows.filter(r => r.sooner.length).length;
      if (estimate.reason) add(e.reasons, estimate.reason);
      for (const r of estimate.rows) if (r.reason) add(e.stopReasons, r.reason);
      if (rows.length) {
        e.traces.push(estimate);
        if (e.traces.length > TRACES) e.traces.shift();
      }
    }
    function noteOpportunity(rt, hq, audit, estimate) {
      const logs = rt.opportunityLogs || (rt.opportunityLogs = []);
      let log = logs[hq];
      if (!log || log.epoch !== rt.epoch)
        log = logs[hq] = {
          epoch: rt.epoch,
          attempts: 0,
          objectives: 0,
          candidates: 0,
          legal: 0, // stops the general's own rules allowed
          onlyWalks: 0, // stops with everything but proof of the three walks
          eligible: 0,
          stops: {},
          reasons: {},
          decisionBlockers: {},
          directBlockers: {},
          rowBlockers: {},
          soleBlockers: {},
          missing: {},
          sightings: {},
          funding: {},
          traces: [],
          examples: [],
          closest: null
        };
      const add = (into, key) => (into[key] = (into[key] || 0) + 1);
      log.attempts++;
      log.objectives += audit.objectives.length;
      log.candidates += audit.rows.length;
      log.eligible += audit.eligible;
      if (audit.reason) add(log.stops, audit.reason);
      for (const b of audit.blockers) add(log.decisionBlockers, b);
      for (const b of audit.direct?.blockers || []) add(log.directBlockers, b);
      for (const row of audit.rows) {
        if (row.veto == null) log.legal++;
        if (row.onlyWalks) log.onlyWalks++;
        if (row.reason) add(log.reasons, row.reason);
        for (const b of row.blockers) add(log.rowBlockers, b);
        if (row.blockers.length === 1 && !audit.blockers.length) add(log.soleBlockers, row.blockers[0]);
        const { first, onward, sightAge } = row.evidence;
        if (first.reason) add(log.missing, 'first crossing: ' + first.reason);
        if (onward.reason) add(log.missing, 'onward crossing: ' + onward.reason);
        const hot = sightAge <= Force.evidence.HOT;
        add(log.sightings, sightAge == null ? 'none in 30 s' : hot ? 'up to 15 s' : '15 to 30 s');
        add(log.funding, row.funding);
      }
      // The attempt that came nearest: the fewest conditions failing, for its best stop.
      const short = audit.blockers.length + Math.min(...audit.rows.map(r => r.blockers.length));
      if (audit.rows.length && !(log.closest?.short <= short)) log.closest = { short, audit };
      if (estimate) noteEstimate(log, estimate, add);
      log.traces.push(audit);
      if (log.traces.length > TRACES) log.traces.shift();
      if (audit.eligible && log.examples.length < TRACES) log.examples.push(audit);
    }

    /* G6 live (spec 006, cohesionReports; on only with G5, Ivan 2026-12-31). The HQ keeps the polls its squads'
     sitreps delivered (30 s, the offline belief's window), and each review asks Cohesion.picture for every squad
     it has a report from: distress, protection and the power it may put into a new assault. The switch is only
     set when G2, the coordinated assault (CA), G3, G4 and G5 are all on, so the picture's own gate is passed as
     met; kit stands for this switch. A belief carries from review to review, and nothing here issues an order. */
    var COHESION_GATE = {
      cohesionReports: true,
      g2: true,
      ca: true,
      g3: true,
      g4: true,
      g5: true,
      kit: true
    };
    function cohesionView(rt, hq, inbox) {
      var books = rt.cohesionBooks || (rt.cohesionBooks = []),
        book =
          books[hq] || (books[hq] = { log: [], last: Object.create(null), previous: Object.create(null) });
      if (book.at === rt.t) return book.out;
      var side = rt.i.side[hq] === 0 ? 'us' : 'ge',
        id,
        r;
      for (id in inbox) {
        r = inbox[id];
        if (!r || !r.cohesion || !(r.cohesion.at > (book.last[id] ?? -1))) continue;
        book.last[id] = r.cohesion.at;
        book.log.push(Object.assign({}, r.cohesion, { battleId: 'live', side: side, received: r.t }));
      }
      book.log = book.log.filter(e => rt.t - e.at <= 30);
      var out = Object.create(null);
      for (id in inbox) {
        r = inbox[id];
        if (!r || book.last[id] == null) continue;
        var start = r.assignedAt != null && r.assignedAt >= 0 && r.assignedAt <= rt.t ? r.assignedAt : 0,
          scope = {
            battleId: 'live',
            side: side,
            squad: id,
            epoch: rt.epoch,
            axis: r.order != null ? String(r.order) : 'none',
            start: start,
            now: rt.t,
            phase: r.transit > 0.5 ? 'transport' : 'foot'
          },
          size = r.cohesion ? r.cohesion.size : 0,
          p = Cohesion.picture(null, COHESION_GATE, {
            scope: scope,
            inbox: book.log,
            previous: book.previous[id],
            g2: false,
            eligiblePower: size,
            protectedByG2: false
          });
        book.previous[id] = p.belief;
        // The protection timer may expire while HQ is still waiting for recovery evidence.
        out[id] = Object.assign({ state: p.belief.state, awaitingRecovery: p.belief.since !== null }, p.g4);
      }
      book.at = rt.t;
      book.out = out;
      return out;
    }

    // The force gets squad fixes from its own reports. Before a fix, the known
    // HQ rally point is the planning origin. No soldier positions or survivor
    // lists participate in the unreported squad centroid fallback.
    function forceView(rt, hq) {
      var x = [],
        z = [],
        alive = [],
        squads = rt.children[hq],
        inbox = rt.reports[hq] || {},
        reports = Object.create(null),
        picture = [],
        assignments = [];
      picture[hq] = reports;
      if (rt.flags.logisticsFlow) {
        picture.logistics = rt.adapter.logisticsReport(hq);
        if (rt.flags.logisticsTiming) picture.logisticsEpoch = rt.epoch;
        if (rt.flags.logisticsEstimates)
          picture.liftQuotes = (squad, axis, since, pace) =>
            rt.adapter.liftQuotes(hq, picture.logistics, squad, axis, reports[squad], since, pace);
      }
      if (rt.flags.airRecon) picture.recon = rt.adapter.reconReport(hq);
      // nextMove: he has the map, and knows how many trucks he was given.
      if (rt.flags.nextMove || rt.flags.g5Estimates) picture.trip = rt.adapter?.trip;
      if (rt.flags.g5Opportunity) picture.account = () => rt.adapter.opportunityAccount(hq);
      if (rt.flags.g5Diagnostics)
        picture.noteOpportunity = (audit, estimate) => noteOpportunity(rt, hq, audit, estimate);
      // G6 live (cohesionReports): what this HQ believes of each squad's cohesion, from the polls its sitreps carried.
      if (rt.flags.cohesionReports) picture.cohesion = cohesionView(rt, hq, inbox);
      // Issued radio propagation allowance plus a squad decision interval.
      if (rt.flags.coordinatedAssault)
        picture.stepLead = rt.cfg.radioDelay + 0.4 + rt.cfg.think[Core.K.SQUAD];
      // Allow for the next squad report, ordinary radio delivery and HQ review.
      // Loss or a runner can take longer. Only delivered reports count.
      if (rt.flags.logisticsRelief)
        picture.reportLead = rt.cfg.sitrepEvery + picture.stepLead + rt.cfg.think[Core.K.FORCE];
      if (rt.flags.boundedProbe) picture.probeEpoch = rt.epoch;
      if (rt.flags.openingCommitment || rt.flags.nextMove) picture.issuedLifts = rt.cfg.issuedLifts;
      if (rt.flags.terrainIntel && rt.reports.ground) {
        picture.ground = [];
        picture.ground[hq] = rt.reports.ground[hq];
      }
      if (rt.flags.shiftAccess) {
        const issued = Array.from(rt.objectives.values(), o => ({ id: o.id, x: o.x, z: o.z, radius: o.r }));
        const delivered = picture.ground?.[hq] || [];
        const side = rt.i.side[hq] === 0 ? 'us' : 'ge';
        const flags = rt.flags,
          now = rt.t;
        const rear = flags.assemblyIntel ? rt.assemblyAreas?.[hq] : undefined;
        picture.shiftAccess = (axis, movers) =>
          Land.shift(flags, now, side, axis, issued, reports, delivered, movers, rear);
        if (flags.strongpointComparison)
          picture.legReference = leg => Land.legReference(flags, now, side, leg, delivered);
        if (flags.strongpointLinks)
          picture.objectiveLink = (origin, axis) =>
            origin !== axis && issued.some(o => o.id === origin) && issued.some(o => o.id === axis)
              ? Land.objectiveLink(flags, now, side, origin, axis, delivered)
              : { access: 'unknown', reason: 'unissued endpoints' };
      }
      // The HQ report picture has two uses. Fresh squad fixes support planning.
      // The last delivered warning may still veto a route after the squad is gone.
      // Build it from this HQ's inbox, independent of the current roster.
      if (rt.flags.evidenceAge) {
        var warnings = [];
        picture.routeWarnings = [];
        picture.routeWarnings[hq] = warnings;
        for (var id in inbox) {
          var report = inbox[id];
          if (report && report.contact)
            warnings.push({
              t: report.t,
              src: report.src,
              contact: { x: report.contact.x, z: report.contact.z }
            });
        }
      }
      alive[hq] = rt.i.alive[hq];
      for (var k = 0; k < squads.length; k++) {
        var j = squads[k],
          r = inbox[rt.ext[j]];
        if (rt.flags.evidenceAge && !Force.evidence.fresh(rt, r)) r = null;
        if (r) {
          reports[rt.ext[j]] = r;
          // The squad reports what it obeyed. HQ cannot inspect its live inbox.
          if (r.order != null || r.posture != null)
            assignments[j] = { objectiveId: r.order, posture: r.posture };
        }
        alive[j] = rt.i.alive[j];
        x[j] = r ? r.x : rt.f.safeX[hq];
        z[j] = r ? r.z : rt.f.safeZ[hq];
      }
      var positions = { x: x, z: z, safeX: rt.f.safeX, safeZ: rt.f.safeZ },
        roster = Object.create(rt.i);
      roster.alive = alive;
      // Only decision inputs change. Writes (including first-use order keys)
      // go to the same runtime. Transport and tracing retain their real receiver.
      return new Proxy(rt, {
        get: function (target, key) {
          if (key === 'orders' && rt.flags.evidenceAge) return assignments;
          if (key === 'reports') return picture;
          if (key === 'f') return positions;
          if (key === 'i') return roster;
          if (key === 'send' || key === 'trace') return target[key].bind(target);
          return target[key];
        }
      });
    }

    function prepare(rt) {
      if (!rt.cfg || rt.cfg.ownForceReports !== true) return Force.prepare(rt);
      for (var h = 0; h < rt.n; h++)
        if (rt.i.kind[h] === Core.K.FORCE && rt.i.alive[h]) Force.prepare(forceView(rt, h));
    }
    var forceTable = Force.table.map(function (action) {
      var entry = Object.assign({}, action);
      entry.run = function (c) {
        if (!c.rt.cfg || c.rt.cfg.ownForceReports !== true) return action.run(c);
        const plan = { rt: forceView(c.rt, c.i), i: c.i, t: c.t };
        // A write-only support request for this force. The world acknowledges
        // the schedule, never an impact, casualty, cancellation or occupancy.
        if (c.rt.flags.recoveryBarrage && c.rt.adapter?.requestBarrage)
          plan.requestBarrage = (x, z) => c.rt.adapter.requestBarrage(c.i, x, z);
        if (c.rt.adapter?.considerAir) plan.considerAir = () => c.rt.adapter.considerAir(c.i);
        if (c.rt.adapter?.landedSquads) plan.landedSquads = () => c.rt.adapter.landedSquads(c.i);
        return action.run(plan);
      };
      return entry;
    });

    return {
      assemblyMap,
      vehicleDemand: Force.vehicleDemand,
      reconNeed: (rt, hq) => Force.reconNeed(forceView(rt, hq), hq),
      // G5h, for the offline census and the Lab. Neither is read by a decision.
      opportunityEvidence: (rt, hq) => Force.opportunityEvidence(forceView(rt, hq), hq),
      assemblyAt: (areas, x, z) => Land.assemblyAt(areas, x, z),
      ROLE: Core.ROLE,
      TASK: Core.TASK,
      defaults: Core.defaults,
      doctrine: Core.doctrine,
      context: Core.context,
      prepare: prepare,
      brief: function (rt, hq) {
        var view = rt.cfg && rt.cfg.ownForceReports === true ? forceView(rt, hq) : rt;
        var brief = Force.brief(view, hq);
        if (brief && view.flags.terrainIntel && brief.axes && view.ledgers && view.ledgers[hq]) {
          var fixes = view.reports[hq] || {};
          var origins = Array.from(view.objectives.values(), function (o) {
            return { id: o.id, x: o.x, z: o.z, radius: o.r };
          });
          var delivered = (view.reports.ground && view.reports.ground[hq]) || [];
          const ledger = view.ledgers[hq];
          const terrainFor = axis =>
            Land.approaches(view.flags, ledger, view.t, brief.side, axis, origins, fixes, delivered);
          for (var axis in ledger.last) brief.axes[axis].terrain = terrainFor(axis);
          // Forecasts are geography. A report can precede the first assault
          // on its destination. Never invent a row in the combat ledger.
          if (view.flags.footEta) {
            brief.footEtas = [];
            // Separate from the three objective approaches. A completed walk
            // remains evidence of travel even without a subsequent mover at
            // the origin. A forecast still needs a fresh, matched foot fix.
            if (view.flags.assemblyIntel) {
              brief.assembly = [];
              const areas = view.assemblyAreas?.[hq] || [];
              for (const area of areas) {
                for (const { id } of origins) {
                  if (!delivered.some(r => r.approach === area.id && r.axis === id)) continue;
                  const row = Land.assemblyReport(view.flags, view.t, brief.side, id, area, delivered);
                  brief.assembly.push(row);
                  for (const key of Object.keys(fixes).sort()) {
                    const fix = fixes[key];
                    if (Land.assemblyAt(areas, fix.x, fix.z) !== area) continue;
                    const proof = view.reports.shiftAccess(id, [key]);
                    if (proof.origin === area.id && proof.footEta) {
                      brief.footEtas.push(proof.footEta);
                      break;
                    }
                  }
                }
              }
            }
            for (const { id } of origins) {
              if (!delivered.some(r => r.axis === id)) continue;
              const rows = brief.axes[id]?.terrain || terrainFor(id);
              for (const row of rows) if (row.footEta) brief.footEtas.push(row.footEta);
            }
          }
        }
        if (brief && rt.flags.logisticsFlow) brief.logistics = view.reports.logistics;
        if (brief && rt.flags.g5Diagnostics) brief.opportunityLog = rt.opportunityLogs?.[hq] ?? null;
        return brief;
      },
      noteOpportunity,
      record: Post.record,
      VERDICT: Core.VERDICT,
      post: Post.post,
      coverFor: Soldier.coverFor,
      formationPoint: Soldier.formationPoint,
      moveKeepTier: Soldier.moveKeepTier,
      tables: [Soldier.table, Squad.table, forceTable]
    };
  }
);
