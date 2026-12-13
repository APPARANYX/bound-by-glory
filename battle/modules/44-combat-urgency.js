/* Combat urgency drills layered on Engagement.
   Two Micro reactions Engagement's state machine does not run itself: a suppressed man in the open
   bounds to nearby cover, and a man whose squad has just called a contact from a new direction
   halts and faces it. The assault forward guard also lives here: during an assault, cover behind
   the squad's axis is refused. Movement goes to the Movement Resolver like any other Engagement
   request; this module never rewrites Squad/Meso formation orders. */
(function (root) {
  'use strict';
  if (
    !root.BattleModules ||
    !root.BattleEngagement ||
    !root.BattleEngagement.extend ||
    !root.BattleMovementResolver ||
    root.BattleCombatUrgency
  )
    return;
  var MIN_COVER_FORWARD = 1.5;
  var COVER_SEARCH = 22,
    COVER_ARRIVED = 1.3,
    SHARED_REACT_AGE = 2.5,
    URGENT_TTL = 0.55,
    // On by default (Ivan 10-30); ?firstContactResponse=0 restores the old response.
    FIRST_CONTACT_RESPONSE = !/[?&]firstContactResponse=0(?:&|#|$)/.test(
      (root.location && root.location.search) || ''
    );
  function point(p) {
    return p && isFinite(+p.x) && isFinite(+p.z) ? { x: +p.x, z: +p.z } : null;
  }
  var dist = root.GTMath.dist;
  function pos(s) {
    return point(s && s.root && s.root.position);
  }
  function estate(s) {
    try {
      return root.BattleEngagement.stateOf(s);
    } catch (_) {
      return s.eng || {};
    }
  }
  function objectiveById(sim, id) {
    var a = (sim && sim._objectives) || [];
    for (var i = 0; i < a.length; i++) {
      var o = a[i];
      if (String(o && o.id) === String(id)) {
        var d = o.def || o,
          p = point(d);
        if (p) return p;
      }
    }
    return null;
  }
  function axis(sim, sq) {
    var a = point(sq && sq.orderAnchor) || point(sq && sq.rally),
      r = sq && sq.route,
      /* No objective id: the axis runs to the end of the route, not to the current leg waypoint. */
      g =
        objectiveById(sim, sq && sq.targetObjective) ||
        point(r && r.length ? r[r.length - 1] : null) ||
        point(sq && sq.objective);
    if (!a || !g) return null;
    var dx = g.x - a.x,
      dz = g.z - a.z,
      l = Math.hypot(dx, dz);
    return l < 1 ? null : { anchor: a, fx: dx / l, fz: dz / l, rx: -dz / l, rz: dx / l };
  }
  function bump(sim, field) {
    var st =
      sim._combatUrgencySummary ||
      (sim._combatUrgencySummary = {
        coverRejects: 0,
        lateralCoverRejects: 0,
        urgentCoverStarts: 0,
        urgentCoverArrivals: 0,
        suppressedCoverStarts: 0,
        unsuppressedIncomingCoverStarts: 0,
        urgentFrames: 0
      });
    st[field]++;
  }
  function request(s, p, b, kind, ttl, reason) {
    return root.BattleMovementResolver.proposeCombat(s, p, b, kind, ttl, {
      source: 'engagement',
      reason: reason
    });
  }
  /* How far forward of him along his assault squad's axis the point lies, or null when the guard does not apply
     (no assault, retreating, suppressed, no axis). Pure: allowCover and the #879 eligibility probe read it. */
  function assaultForward(s, sim, pt) {
    var q = s && s.squad;
    if (!q || q.commandPhase !== 'assault' || q.state === 'retreat' || (+s.suppressedUntil || 0) > sim.time)
      return null;
    var ax = axis(sim, q),
      here = pos(s);
    if (!ax || !here) return null;
    return (pt.x - here.x) * ax.fx + (pt.z - here.z) * ax.fz;
  }
  function allowCover(s, sim, pt) {
    var fw = assaultForward(s, sim, pt);
    if (fw == null || fw >= MIN_COVER_FORWARD) return true;
    bump(sim, 'coverRejects');
    if (fw >= -0.25) bump(sim, 'lateralCoverRejects');
    return false;
  }
  /* The same answer as allowCover without its counters (observe-only callers). */
  function forwardOk(s, sim, pt) {
    var fw = assaultForward(s, sim, pt);
    return fw == null || fw >= MIN_COVER_FORWARD;
  }
  function contact(s, b) {
    var q = s && s.squad,
      S = root.SquadAI,
      c = S && S.soldierContact ? S.soldierContact(s, b) : q && q.contact;
    if (!c || !isFinite(+c.at) || b.time - +c.at > SHARED_REACT_AGE) return null;
    return c;
  }
  function exposed(s, b) {
    try {
      var F = root.BattleObstacleField,
        p = pos(s);
      return !F || !p || F.coverPotentialAt(b.obstacles, p.x, p.z) > 0.88;
    } catch (_) {
      return true;
    }
  }
  function threatFor(s, b) {
    var D = root.SquadAI && root.SquadAI.threatDisposition,
      own = D ? D(s && s.target) : null;
    if (s && s.target && (!own || own.combatThreat)) return s.target;
    var c = contact(s, b),
      seen = D && c && c.unit ? D(c.unit) : null;
    /* In the historical-response arm, a reported contact is a recorded
       sector, never the current position of another actor's enemy unit.
       Personal visual acquisition may still use the live visible target. */
    if (FIRST_CONTACT_RESPONSE) {
      if (c && (!c.unit || !seen || seen.combatThreat) && isFinite(+c.x) && isFinite(+c.z))
        return { root: { position: { x: +c.x, y: 0, z: +c.z } } };
      return null;
    }
    if (c && c.unit && (!seen || seen.combatThreat)) return c.unit;
    /* A location-only contact is still an unknown threat sector. A known visible non-threat is not. */
    if (c && !c.unit && isFinite(+c.x) && isFinite(+c.z))
      return { root: { position: { x: +c.x, y: 0, z: +c.z } } };
    return null;
  }
  function reportCover(s, b, stage, why) {
    var O = root.BattleFirstContactObserver;
    if (FIRST_CONTACT_RESPONSE && O && O.coverDecision) O.coverDecision(s, b, stage, why);
  }
  function safeToMove(s, b) {
    return !!(
      s &&
      !s.dead &&
      !s.reloading &&
      !s.clearingStoppage &&
      s.squad &&
      s.squad.state !== 'retreat' &&
      !(root.BattleTacticalPositions && root.BattleTacticalPositions.current(s))
    );
  }
  function firstIncoming(s, b) {
    return !!(
      FIRST_CONTACT_RESPONSE &&
      root.BattleEngagement &&
      root.BattleEngagement.underFireNow &&
      root.BattleEngagement.underFireNow(s, b)
    );
  }
  function startUrgent(s, b, e, beforeCommit) {
    var suppressed = (+s.suppressedUntil || 0) > b.time,
      received = firstIncoming(s, b);
    /* Merely SEEING an opposing silhouette is not an emergency cover order.
       Incoming fire can require a protective move even when the suppression
       countdown never triggered; the usual controller policy stays intact. */
    if (!suppressed && !received) return false;
    if (!safeToMove(s, b)) {
      var reason =
        !s || s.dead
          ? 'actor-unavailable'
          : s.reloading || s.clearingStoppage
            ? 'weapon-cycle'
            : s.squad && s.squad.state === 'retreat'
              ? 'retreat'
              : 'station-or-other-owner';
      reportCover(s, b, 'blocked', reason);
      return false;
    }
    if (!exposed(s, b)) {
      reportCover(s, b, 'held', 'already-protected');
      return false;
    }
    var threat = threatFor(s, b);
    if (!threat || !root.BattleEngagement.findCover) {
      reportCover(s, b, 'blocked', 'no-credible-location-or-cover-owner');
      return false;
    }
    if (!root.BattleCoverPositions.beginSearch(s, b)) {
      reportCover(s, b, 'held', 'native-cover-search-cooldown');
      return false;
    }
    var cover = root.BattleEngagement.findCover(s, b, {
      maxRange: COVER_SEARCH,
      threat: threat,
      evade: true, // suppressed: any cover that saves him
      minEnemyDistance: 10
    });
    if (!cover) {
      reportCover(s, b, 'blocked', 'cover-owner-returned-no-destination');
      return false;
    }
    reportCover(s, b, 'selected', 'native-physical-cover');
    /* A replacement controller's competing actions for this man are cancelled before the move is published. */
    if (beforeCommit) beforeCommit();
    e.cover = cover;
    root.BattleEngagement.requestState(
      s,
      b,
      'urgent-cover',
      root.BattleCoverPositions.travelWindow(s, cover)
    );
    e._urgentCover = true;
    e.urgentBound = true;
    if (FIRST_CONTACT_RESPONSE) {
      e._urgentCoverStartedAt = b.time;
      e._urgentCoverCause = suppressed ? 'suppressed' : 'incoming-fire';
    }
    root.BattleEngagement.markUrgent(s, b, URGENT_TTL);
    root.BattleEngagement.commitStance(s, b, 'crouch', e.until - b.time);
    s.setUp = false;
    var proposal = request(s, cover, b, 'cover-bound', 0.8, 'suppressed cover move');
    reportCover(
      s,
      b,
      proposal && proposal.kind === 'cover-bound' ? 'published' : 'blocked',
      proposal && proposal.kind === 'cover-bound' ? 'engagement-cover-bound' : 'resolver-rejected'
    );
    bump(b, 'urgentCoverStarts');
    if (FIRST_CONTACT_RESPONSE)
      bump(b, suppressed ? 'suppressedCoverStarts' : 'unsuppressedIncomingCoverStarts');
    return true;
  }
  function maintainUrgent(s, b, e) {
    if (!e._urgentCover || !e.cover) return false;
    var d = dist(pos(s), e.cover);
    if (d <= COVER_ARRIVED) {
      if (FIRST_CONTACT_RESPONSE) e._urgentCoverArrivedAt = b.time;
      e._urgentCover = false;
      root.BattleEngagement.clearUrgent(s);
      reportCover(s, b, 'arrived', 'owner-confirmed-physical-cover');
      bump(b, 'urgentCoverArrivals');
      return false;
    }
    if (!safeToMove(s, b) || e.state !== 'bound') {
      reportCover(s, b, 'cancelled', !safeToMove(s, b) ? 'owner-safety' : 'engagement-state-changed');
      e._urgentCover = false;
      root.BattleEngagement.clearUrgent(s);
      return false;
    }
    root.BattleEngagement.markUrgent(s, b, URGENT_TTL);
    request(s, e.cover, b, 'cover-bound', 0.8, 'suppressed cover move');
    return true;
  }
  /* Engagement's afterDrill slot runs this once the state machine has decided the soldier's tick. */
  root.BattleEngagement.extend('afterDrill', 'combat-urgency', function (s, b) {
    var e = estate(s),
      TC = root.BattleTacticalController,
      owned = !!(TC && s.squad && TC.controls(b, s.squad));
    /* Urgent cover is emergency survival: under a replacement controller it interrupts that man's
       actions explicitly. The ordinary shared-contact halt (legacy policy) was deleted in Phase E E3b. */
    if (
      !maintainUrgent(s, b, e) &&
      ((+s.suppressedUntil || 0) > b.time || firstIncoming(s, b)) &&
      (FIRST_CONTACT_RESPONSE
        ? ['pinned', 'engage', 'orient', 'alert', 'advance'].indexOf(String(e.state || '')) >= 0
        : ['pinned', 'engage', 'orient'].indexOf(String(e.state || '')) >= 0)
    )
      startUrgent(
        s,
        b,
        e,
        owned
          ? function () {
              TC.interrupt(b, s.squad, s.id, 'emergency-cover');
            }
          : null
      );
  });
  function markUrgent(sim) {
    var t = +sim.time || 0,
      a = root.BattleModules.unitsFor(sim);
    for (var i = 0; i < a.length; i++) {
      var s = a[i];
      if (!s || s.dead || t >= (+s._combatUrgentUntil || 0)) continue;
      bump(sim, 'urgentFrames');
    }
  }
  function reset(sim) {
    sim._combatUrgencySummary = null;
    var a = root.BattleModules.unitsFor(sim);
    for (var i = 0; i < a.length; i++) {
      root.BattleEngagement.clearUrgent(a[i]);
      if (a[i].eng) {
        a[i].eng._urgentCover = false;
        root.BattleCoverPositions.resetSearch(a[i]);
        if (FIRST_CONTACT_RESPONSE) {
          a[i].eng._urgentCoverStartedAt = null;
          a[i].eng._urgentCoverArrivedAt = null;
          a[i].eng._urgentCoverCause = null;
        }
      }
    }
  }
  root.BattleModules.registerSystem('combat-urgency', {
    version: '1.4-personal-hysteresis',
    onBattleStart: reset,
    onBattleRestart: reset,
    onSimulationStep: markUrgent
  });
  root.BattleAssaultForwardGuard = {
    version: '1.4-personal-hysteresis',
    allowCover: allowCover,
    forwardOk: forwardOk
  };
  root.BattleCombatUrgency = {
    version: '1.5-first-contact-preview',
    firstContactResponseOn: FIRST_CONTACT_RESPONSE,
    summary: function (sim) {
      return sim && sim._combatUrgencySummary ? JSON.parse(JSON.stringify(sim._combatUrgencySummary)) : null;
    }
  };
  root.GTLog('[ENGAGE] combat urgency drill: suppressed cover bound');
})(typeof window !== 'undefined' ? window : globalThis);
