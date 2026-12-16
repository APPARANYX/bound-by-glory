/* Persistent positional tasks. Squad Leader/Squad Command owns the Meso job; this manager alone owns
   its reservation, lifecycle and committed ingress. Navigation supplies geometry/routes,
   Engagement supplies Micro fire control, and Movement Resolver remains the only writer of
   soldier.destination. */
(function (root) {
  'use strict';
  if (!root.BattleModules || !root.BattleNavigation) return;
  var N = root.BattleNavigation,
    CLAIM_RETRY = 2;
  var contexts = new WeakMap(),
    assignments = new WeakMap();
  var POSITION_TASKS = { 'support-by-fire': 1, 'hold-left': 1, 'hold-right': 1, secure: 1, security: 1 };
  function point(p) {
    return p ? { x: +p.x, z: +p.z } : null;
  }
  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
  function fresh() {
    return {
      assignmentsCreated: 0,
      assignmentsOccupied: 0,
      assignmentsReleased: 0,
      releaseReasons: {},
      reassignments: 0,
      claimCollisionsPrevented: 0,
      reservedStationsSkipped: 0,
      ingressRoutesCreated: 0,
      ingressRoutesInvalidated: 0,
      interiorIngressRebases: 0,
      interiorIngressMetersSaved: 0,
      structureEntryStationClaimsDeferred: 0,
      releasedLifetime: 0,
      assignmentsByRole: {},
      captainWindowAssignments: 0,
      portPoseAdjustments: 0,
      portTicksBlocked: 0,
      portTicksClear: 0
    };
  }
  function context(sim) {
    var c = contexts.get(sim);
    if (!c) {
      c = { live: new Map(), reservations: new Map(), history: [], serial: 0, revision: 0, stats: fresh() };
      contexts.set(sim, c);
    }
    return c;
  }
  function current(s) {
    var a = s && assignments.get(s);
    return a ? a.task : null;
  }
  function station(s) {
    var t = current(s);
    return t ? t.position : null;
  }
  /* Where the man stands: the station's anchor, or the bounded local pose solved at the sill. */
  function anchorOf(t) {
    return t.pose ? { x: t.pose.x, z: t.pose.z } : { x: t.position.x, z: t.position.z };
  }
  function anchor(s) {
    var t = current(s);
    return t ? anchorOf(t) : null;
  }
  /* Local firing-pose correction (Engagement asks, this owner records it). Bounded to the port: lateral
     along the sill within `maxLateral`, forward toward the wall within `maxForward`, and a stance the
     port lists. It never changes the assignment, the reservation or the route. */
  function adjustPose(s, sim, req) {
    var t = current(s),
      st = t && t.position,
      port = st && st.port;
    if (!port) return false;
    var cur = t.pose || { lat: 0, fwd: 0, stance: port.stance },
      lat = req.lat == null ? cur.lat : Math.max(-port.maxLateral, Math.min(port.maxLateral, req.lat)),
      fwd = req.fwd == null ? cur.fwd : Math.max(0, Math.min(port.maxForward, req.fwd)),
      stance = req.stance && port.stances.indexOf(req.stance) >= 0 ? req.stance : cur.stance;
    if (lat === cur.lat && fwd === cur.fwd && stance === cur.stance) return false;
    var tx = -st.normalZ,
      tz = st.normalX;
    t.pose = {
      lat: lat,
      fwd: fwd,
      stance: stance,
      x: st.x + tx * lat + st.normalX * fwd,
      z: st.z + tz * lat + st.normalZ * fwd
    };
    context(sim).stats.portPoseAdjustments++;
    return true;
  }
  /* Engagement reports what the aperture lets him do; this owner keeps it with the task for diagnostics. */
  function noteAperture(s, sim, info) {
    var t = current(s);
    if (!t) return;
    info.at = sim.time;
    t.aperture = info;
    var st = context(sim).stats;
    if (info.target != null) {
      if (info.eye && info.eye.ok && info.muzzle && info.muzzle.ok) st.portTicksClear++;
      else st.portTicksBlocked++;
    }
  }
  function eligible(s) {
    return !!(
      (
        s &&
        !s.dead &&
        s.hp > 0 &&
        !s.incapacitated &&
        (s.role === 'gunner' || s.role === 'rifleman') &&
        !(root.BattleEngagement && root.BattleEngagement.reacting(s))
      ) // not while he is down, running or charging
    );
  }
  function job(s) {
    return s._engagementTask || 'support-by-fire';
  }
  function phase(s) {
    return (s.squad && s.squad.commandPhase) || '';
  }
  function commandSignature(sq) {
    var p = (sq && sq.objective) || {},
      r = sq && sq._preparedDefenseRequest;
    return [
      String((sq && sq.commandPhase) || ''),
      String((sq && sq.commandRole) || ''),
      String((sq && sq.targetObjective) || ''),
      Math.round((+p.x || 0) / 4),
      Math.round((+p.z || 0) / 4),
      String((r && r.objectiveId) || '')
    ].join('|');
  }
  /* #879 station cover guard (Ivan's decision via Kit, 2026-12-16): a routine firing-window assignment does not take
     a man out of his own occupied, genuinely sheltering cover during active or recent contact (the pinned pair on
     #879: assigned from his wall, he was pinned crossing to the door and died). He is not offered a station while
       own cover   Engagement's cover target is his own cover (eng.cover === eng.ownCover) and he is on its slot
                   (within 0.45 m, the cover owner's occupied test);
       sheltered   the 0.88 prone-cover test reads cover where he stands, and his slot still shields him from the
                   current threat (BattleCoverPositions.shields, the cover owner's facing and shelter test);
       contact     he has had a live target, or his squad a contact, within the last 10 s.
     A real lull (no live target and no squad contact for 10 s) or a slot that no longer shields him lifts it. There is
     no elapsed-hold timer and no distance exception. It gates new assignments only (13f's selection, candidates,
     claim): a station already assigned keeps its whole decision path (update, ingress, release), and men not holding
     their own cover are assigned as before. ?stationCoverGuard=0 restores the previous behaviour. */
  var COVER_GUARD = !/[?&]stationCoverGuard=(?:0|off|false)(?:&|#|$)/i.test(
      (root.location && root.location.search) || ''
    ),
    COVER_GUARD_LULL_S = 10,
    COVER_GUARD_AT_M = 0.45,
    COVER_GUARD_USEFUL = 0.88,
    lastTargetAt = new WeakMap(),
    guardHeld = new WeakMap(),
    guardSim = null;
  function guardContact(s, sim) {
    var now = +sim.time || 0,
      seen = lastTargetAt.get(s),
      c = s.squad && s.squad.contact;
    if (s.target && !s.target.dead) {
      lastTargetAt.set(s, now);
      return true;
    }
    if (seen != null && now - seen < COVER_GUARD_LULL_S) return true;
    return !!(c && c.at != null && now - c.at < COVER_GUARD_LULL_S);
  }
  /* Why he keeps his cover ('' when the guard does not hold him): 'held', or why it lifted for a man on his own slot. */
  function guardReason(s, sim) {
    var e = s.eng,
      own = e && e.ownCover,
      slot = own && own.slot,
      p = s.root && s.root.position;
    if (!slot || e.cover !== own || !p || Math.hypot(p.x - slot.x, p.z - slot.z) > COVER_GUARD_AT_M)
      return '';
    var F = root.BattleObstacleField;
    if (!F || F.coverPotentialAt(sim.obstacles, p.x, p.z) > COVER_GUARD_USEFUL) return '';
    if (!guardContact(s, sim)) return 'lull';
    /* The current threat: the one the station skill uses, else his target, the squad's contact or his last sight of
       the enemy. With none to test against, nothing shows the slot has stopped protecting him. */
    var R = root.BattleTacticalRoute,
      c = s.squad && s.squad.contact,
      threat =
        (R && R.knownThreat && R.knownThreat(s, sim)) ||
        (s.target && !s.target.dead ? s.target : null) ||
        (c && c.at != null && +sim.time - c.at < COVER_GUARD_LULL_S ? c : null) ||
        e.lastSeen ||
        null,
      C = root.BattleCoverPositions;
    if (threat && C && C.shields && !C.shields(slot, threat)) return 'shelter-lost';
    return 'held';
  }
  function coverGuarded(s, sim) {
    sim = sim || guardSim;
    if (!COVER_GUARD || !sim || !s.eng) return false;
    var why = guardReason(s, sim),
      c = context(sim),
      g = (c.coverGuard = c.coverGuard || { holds: 0, liftedLull: 0, liftedShelterLost: 0 }),
      held = guardHeld.get(s),
      slotId = s.eng.ownCover && s.eng.ownCover.slotId;
    if (why === 'held') {
      if (held !== slotId) {
        guardHeld.set(s, slotId);
        g.holds++;
      }
      return true;
    }
    if (held != null && held === slotId && (why === 'lull' || why === 'shelter-lost')) {
      if (why === 'lull') g.liftedLull++;
      else g.liftedShelterLost++;
    }
    guardHeld.delete(s);
    return false;
  }
  function canAssign(s, sim) {
    var sq = s && s.squad;
    return (
      !s.isPlayer &&
      eligible(s) &&
      sq &&
      sq.state !== 'retreat' &&
      phase(s) !== 'retreat' &&
      phase(s) !== 'regroup' &&
      POSITION_TASKS[job(s)] &&
      (sq.state === 'engaged' || ['capture', 'defend', 'hold', 'support-hold'].indexOf(phase(s)) >= 0) &&
      !coverGuarded(s, sim)
    );
  }
  function emit(sim, type, t, extra) {
    if (root.BattleTelemetry)
      root.BattleTelemetry.record(
        'position-' + type,
        Object.assign(
          {
            assignment: t.id,
            soldier: t.assignee,
            faction: t.faction,
            role: t.role,
            station: t.station,
            building: t.building,
            status: t.status
          },
          extra || {}
        ),
        sim
      );
  }
  function snapshot(t) {
    return JSON.parse(JSON.stringify(t));
  }
  function release(s, sim, reason) {
    var a = s && assignments.get(s);
    if (!a) return false;
    sim = a.sim;
    var c = context(sim),
      t = a.task;
    reason = reason || 'explicit-task-change';
    t.status = 'released';
    t.releasedAt = sim.time;
    t.releaseReason = reason;
    t.lifetime = Math.max(0, sim.time - t.assignedAt);
    c.revision++;
    c.reservations.delete(t.station);
    c.live.delete(s);
    assignments.delete(s);
    c.stats.assignmentsReleased++;
    c.stats.releaseReasons[reason] = (c.stats.releaseReasons[reason] || 0) + 1;
    c.stats.releasedLifetime += t.lifetime;
    c.history.push(snapshot(t));
    if (c.history.length > 80) c.history.shift();
    s._nextStationClaimAt = sim.time + CLAIM_RETRY;
    if (root.BattleNavigation) root.BattleNavigation.invalidateNavPath(s);
    root.BattleEngagement.stationLeft(s);
    if (root.BattleMovementResolver) root.BattleMovementResolver.clearCombat(s);
    if (s.eng && s.eng.state === 'station') {
      root.BattleEngagement.requestState(s, sim, 'station-release');
    }
    emit(sim, 'released', t, { reason: reason, lifetime: t.lifetime });
    return true;
  }
  function invalidReason(s, sim, t) {
    if (s.isPlayer) return 'player-control';
    if (s.dead || s.hp <= 0) return 'death';
    if (s.incapacitated) return 'incapacitated';
    var sq = s.squad;
    if (!sq) return 'squad-removed';
    if (sq.state === 'retreat' || phase(s) === 'retreat') return 'retreat';
    if (phase(s) === 'regroup') return 'regroup';
    if (sim.winner || sim.manualEnded) return 'engagement-ended';
    if (N.version !== t.geometryVersion) return 'station-invalid';
    /* M3C boundary: target/contact state and engagement-plan serials are Micro state. A Squad Leader-owned
     positional order survives target loss, plan quiet/closure and target reacquisition. Only a
     materially different Meso command invalidates the assignment. */
    if (commandSignature(sq) !== t.commandSignature) return 'explicit-task-change';
    return null;
  }
  function update(s, sim) {
    var a = s && assignments.get(s);
    if (!a) return null;
    var t = a.task,
      reason = invalidReason(s, sim, t);
    if (reason) {
      if (reason === 'station-invalid') context(sim).stats.ingressRoutesInvalidated++;
      release(s, sim, reason);
      return null;
    }
    /* Genuinely unable to reach the station after graduated recovery: release so the position can
     be reassigned. Temporarily delayed soldiers never set this flag, so their assignments stay. */
    if (root.BattleMovementProgress && root.BattleMovementProgress.takeUnreachable(s)) {
      release(s, sim, 'station-unreachable');
      return null;
    }
    var R = root.BattleTacticalRoute;
    if (t.route && R && t.route.version !== R.ingressVersion(sim)) {
      context(sim).stats.ingressRoutesInvalidated++;
      t.route = R.createIngress(s, sim, t.position, t.threatSector);
      if (!t.route) {
        release(s, sim, 'station-unreachable');
        return null;
      }
      context(sim).stats.ingressRoutesCreated++;
      emit(sim, 'ingress', t, { door: t.route.door, reason: 'geometry-changed' });
    }
    /* Reconsider only an obsolete DOOR route after the man has actually
       entered his assigned building. Route geometry is supplied by the
       movement-execution owner; station reservation and task never change. */
    if (t.route && R && R.rebaseIngress) {
      var indoor = R.rebaseIngress(s, sim, t.position, t.route);
      if (indoor) {
        t.route = indoor;
        context(sim).stats.interiorIngressRebases++;
        context(sim).stats.interiorIngressMetersSaved += indoor.savedDistance;
        emit(sim, 'ingress', t, {
          door: null,
          enteredDoor: indoor.enteredDoor,
          reason: 'already-inside-shortcut',
          savedMeters: indoor.savedDistance
        });
      }
    }
    var ingressDist = distance(s.root.position, anchorOf(t));
    if (t.lastIngressDist == null || ingressDist < t.lastIngressDist - 0.2) {
      t.lastIngressDist = ingressDist;
      t.lastIngressAt = sim.time;
    }
    if (ingressDist <= 0.35) {
      if (t.occupiedAt == null) {
        t.occupiedAt = sim.time;
        t.status = 'occupying';
        context(sim).stats.assignmentsOccupied++;
        emit(sim, 'occupied', t);
      } else t.status = 'holding';
      if (root.BattleMovementProgress) root.BattleMovementProgress.clearFailuresNear(s, sim, t.position);
    }
    /* Ingress ends when the post is occupied. The old clock kept increasing for the entire successful
       station hold, making a five-minute firing position look like five minutes of failed pathfinding. */
    t.ingressStallFor =
      t.occupiedAt == null
        ? Math.max(0, sim.time - (t.lastIngressAt != null ? t.lastIngressAt : t.assignedAt))
        : 0;
    t.ingressSeconds =
      t.occupiedAt == null ? Math.max(0, sim.time - t.assignedAt) : Math.max(0, t.occupiedAt - t.assignedAt);
    t.holdFor = t.occupiedAt == null ? 0 : Math.max(0, sim.time - t.occupiedAt);
    return t;
  }
  function claim(s, sim, st, threat) {
    if (!canAssign(s, sim) || !st || !threat) return null;
    var existing = current(s);
    if (existing) return existing;
    // Use the canonical geometry, so callers cannot invent a second identity for a physical port.
    st = N.firingStations.find(function (p) {
      return p.id === st.id;
    });
    if (!st) return null;
    var c = context(sim),
      owner = c.reservations.get(st.id);
    if (owner) {
      c.stats.claimCollisionsPrevented++;
      return null;
    }
    var sq = s.squad,
      t = {
        id: ++c.serial,
        task: job(s),
        positionType: 'window',
        building: st.building,
        station: st.id,
        position: st,
        assignee: s.id,
        faction: s.faction,
        role: s.role,
        squad: sq.id,
        status: 'assigned',
        threatSector: point(threat),
        assignedAt: sim.time,
        occupiedAt: null,
        commandPhase: phase(s),
        objective: String(sq.targetObjective || ''),
        commandSignature: commandSignature(sq),
        geometryVersion: N.version,
        route: null
      };
    c.revision++;
    c.reservations.set(st.id, s);
    c.live.set(s, t);
    assignments.set(s, { sim: sim, task: t });
    c.stats.assignmentsCreated++;
    if (s._positionAssignments) c.stats.reassignments++;
    s._positionAssignments = (s._positionAssignments || 0) + 1;
    c.stats.assignmentsByRole[s.role] = (c.stats.assignmentsByRole[s.role] || 0) + 1;
    if (s.role === 'sergeant') c.stats.captainWindowAssignments++;
    if (root.BattleNavigation) root.BattleNavigation.invalidateNavPath(s);
    s._nextStationClaimAt = 0;
    if (root.BattleMovementResolver) root.BattleMovementResolver.clearCombat(s);
    root.BattleEngagement.stationClaimed(s);
    if (root.BattleTacticalRoute) root.BattleTacticalRoute.cancel(s, sim);
    emit(sim, 'assigned', t);
    var R = root.BattleTacticalRoute;
    t.route = R && R.createIngress ? R.createIngress(s, sim, st, threat) : null;
    if (!t.route) {
      c.stats.ingressRoutesInvalidated++;
      release(s, sim, 'station-unreachable');
      return null;
    }
    c.stats.ingressRoutesCreated++;
    t.status = 'ingress';
    emit(sim, 'ingress', t, { door: t.route.door });
    return t;
  }
  /* The #299 Squad Leader structure-order system and the legacy window
     station system have different jobs. If the leader has ALREADY assigned
     this man to doorway approach, observation, or security, do not let a new
     window reservation displace that Meso task merely because the station is
     geographically close. This is not a fictitious "cleared" flag: the
     current structure order is checked live and defaults off. */
  function structureEntryDuty(s, sim) {
    var route = root.BattleTacticalRoute,
      LP = root.BattleSquadStability && root.BattleSquadStability.localPlan;
    if (
      !route ||
      !route.interiorIngressOn ||
      !route.interiorIngressOn() ||
      !LP ||
      !LP.structureOrdersOn ||
      !LP.currentStructureOrders ||
      !s ||
      !s.squad
    )
      return false;
    var assignment = LP.currentStructureOrders(sim, s.squad);
    return !!(
      assignment &&
      assignment.orders &&
      assignment.orders.some(function (o) {
        return o.soldierId === String(s.id);
      })
    );
  }
  /* Owner-provided, read-only canonical station shortlist for external controllers.
     Geometry, reservation and existing structure-duty masks remain in module 20. No
     claim, ingress, tactical action, cooldown or statistics change from a query. */
  function candidates(s, sim, threat, recordStats) {
    if (!s || !s.root || !s.root.position || !threat || !canAssign(s, sim)) return [];
    var c = context(sim);
    if (structureEntryDuty(s, sim)) {
      if (recordStats) c.stats.structureEntryStationClaimsDeferred++;
      return [];
    }
    var here = s.root.position,
      range = root.SquadAI.isMachineGun(s) ? 78 : 62,
      available = N.firingStations.filter(function (st) {
        if (distance(here, st) > range) return false;
        var dx = threat.x - st.windowX,
          dz = threat.z - st.windowZ,
          len = Math.hypot(dx, dz) || 1;
        if ((dx * st.normalX + dz * st.normalZ) / len < 0.32) return false;
        if (st.port && !N.inSector(st, threat)) return false;
        if (c.reservations.has(st.id)) {
          if (recordStats) c.stats.reservedStationsSkipped++;
          return false;
        }
        return !N.lineOfSightBlocked(st, threat, 1.08, 1.45);
      });
    available.sort(function (a, b) {
      return distance(here, a) - distance(here, b);
    });
    return available;
  }
  function maintain(sim) {
    context(sim).live.forEach(function (t, s) {
      update(s, sim);
    });
  }
  function assign(sim) {
    maintain(sim);
    if (COVER_GUARD) {
      /* The station cover guard's contact clock: when each man last had a live target (bookkeeping only). */
      guardSim = sim;
      (sim._roster.us || []).concat(sim._roster.ge || []).forEach(function (s) {
        if (s && !s.dead && s.target && !s.target.dead) lastTargetAt.set(s, +sim.time || 0);
      });
    }
    ['us', 'ge'].forEach(function (f) {
      (sim.factions[f].squads || []).forEach(function (sq) {
        /* Automatic selection is tactical policy (the controller's stationSelection dispatch); maintenance above
           stays with this owner. Phase E E1 deleted the Squad Leader's own selection for uncontrolled squads. */
        var TC = root.BattleTacticalController;
        if (TC) TC.dispatch(sim, sq, 'stationSelection');
      });
    });
    publish(sim);
  }
  function waypoint(s, sim) {
    var t = update(s, sim);
    if (!t) return null;
    var r = t.route,
      here = s.root.position;
    while (
      r.index < r.steps.length - 1 &&
      distance(here, r.steps[r.index]) <= 0.85 &&
      N.movementClear(here, r.steps[r.index + 1])
    )
      r.index++;
    var last = r.index >= r.steps.length - 1;
    return {
      point: last ? anchorOf(t) : point(r.steps[r.index]),
      reason: 'position-ingress',
      intent: point(t.position),
      step: r.index,
      total: r.steps.length
    };
  }
  function summary(sim) {
    var c = context(sim),
      out = Object.assign({}, c.stats),
      live = [],
      lifetime = c.stats.releasedLifetime;
    c.live.forEach(function (t) {
      live.push(snapshot(t));
      lifetime += Math.max(0, sim.time - t.assignedAt);
    });
    out.averageAssignmentLifetime = c.stats.assignmentsCreated ? lifetime / c.stats.assignmentsCreated : 0;
    out.averageReleasedLifetime = c.stats.assignmentsReleased
      ? c.stats.releasedLifetime / c.stats.assignmentsReleased
      : 0;
    out.currentLiveAssignments = live.length;
    out.live = live;
    out.recentReleases = c.history;
    out.rejectedWindows = N.rejectedWindows || [];
    if (c.coverGuard) out.coverGuard = Object.assign({}, c.coverGuard);
    return snapshot(out);
  }
  function publish(sim) {
    sim._tacticalPositionSummary = summary(sim);
    if (sim._coordinationHealth) sim._coordinationHealth.tacticalPositions = sim._tacticalPositionSummary;
  }
  function reset(sim) {
    var c = context(sim);
    c.live.forEach(function (t, s) {
      release(s, sim, 'battle-reset');
    });
    contexts.delete(sim);
    (sim._roster.us || []).concat(sim._roster.ge || []).forEach(function (s) {
      s._positionAssignments = 0;
      s._nextStationClaimAt = 0;
    });
    publish(sim);
  }
  root.BattleTacticalPositions = {
    version: '1.3-ingress-hold-telemetry',
    revision: function (sim) {
      return context(sim).revision;
    },
    current: current,
    station: station,
    anchor: anchor,
    adjustPose: adjustPose,
    noteAperture: noteAperture,
    eligible: eligible,
    canAssign: canAssign,
    candidates: candidates,
    claim: claim,
    release: release,
    update: update,
    waypoint: waypoint,
    assign: assign,
    summary: summary
  };
  root.BattleModules.registerSystem('building-hardpoints', {
    version: '49-m3c-squad-leader-owned-posts',
    onBattleStart: reset,
    onBattleRestart: reset,
    beforeBattleRestart: reset,
    onCommanderTick: assign,
    onSimulationStep: maintain
  });
})(typeof window !== 'undefined' ? window : globalThis);
