/* BRAID tactics public facade. Internal implementation is split by echelon and concern. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('./tactics/core/tactics.js'),
      require('./tactics/soldier/tactics.js'),
      require('./tactics/squad/tactics.js'),
      require('./tactics/force/tactics.js'),
      require('./tactics/post/tactics.js'),
      require('./tactics/force/terrain-ledger.js')
    );
  else
    root.BraidTactics = factory(
      root.BraidTacticsCore,
      root.BraidTacticsSoldier,
      root.BraidTacticsSquad,
      root.BraidTacticsForce,
      root.BraidTacticsPost,
      root.BraidTerrainLedger
    );
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Soldier, Squad, Force, Post, Land) {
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
    if (rt.flags.airRecon) picture.recon = rt.adapter.reconReport(hq);
    if (rt.flags.g5Opportunity) picture.account = () => rt.adapter.opportunityAccount(hq);
    // regroup: he has the map. How many of the enemies he was told of could see a man there, or null off the map.
    if (rt.flags.regroup || rt.flags.saveObjective)
      picture.exposed = (px, pz, enemy) => {
        const size = rt.mapSize || 500;
        if (px < 15 || pz < 15 || px > size - 15 || pz > size - 15) return null;
        return rt.adapter?.exposure ? rt.adapter.exposure(px, pz, enemy) : 0;
      };
    // Issued radio propagation allowance plus a squad decision interval.
    if (rt.flags.coordinatedAssault) picture.stepLead = rt.cfg.radioDelay + 0.4 + rt.cfg.think[Core.K.SQUAD];
    if (rt.flags.boundedProbe) picture.probeEpoch = rt.epoch;
    if (rt.flags.openingCommitment) picture.issuedLifts = rt.cfg.issuedLifts;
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
      return action.run(plan);
    };
    return entry;
  });

  return {
    assemblyMap,
    vehicleDemand: Force.vehicleDemand,
    reconNeed: (rt, hq) => Force.reconNeed(forceView(rt, hq), hq),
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
      return brief;
    },
    record: Post.record,
    VERDICT: Core.VERDICT,
    post: Post.post,
    coverFor: Soldier.coverFor,
    formationPoint: Soldier.formationPoint,
    moveKeepTier: Soldier.moveKeepTier,
    tables: [Soldier.table, Squad.table, forceTable]
  };
});
