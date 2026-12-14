/* M3C meso-level squad-command owner.
   The General's mission brief (`_macroMission`) says what the squad must achieve; this module is
   the Squad Leader layer that executes it. The layer is this file plus its Squad Leader
   sub-modules (each exposes a factory on `root` that this file calls with its closure
   utilities and re-attaches as closure variables, so the layer's callers are unchanged):

     15a fire-control          - squad fire discipline (hold/precision/open), 0G1
     15b buddy-pairs           - pair state and bound cooperation, 3a
     15c scouts-forward        - recon screen ahead of the advance, 0F
     15d leaderless-intent     - what a captainless squad may finish during succession, #197
     15e morale-coa            - group break/rally thresholds and the contact COA, 3b/3c
     15f retreat-anchor        - the leased retreat endpoint; publishAnchor, the one writer
                                 of the orderAnchor/rally pair (state-ownership-check)
     15g formation             - advance geometry (forward line) and fireteam slots/placement
     15h fireteams             - the committed fireteam order publisher (locomotion intents)
     15i clear-contact         - advancing on the last-seen enemy once the picture goes quiet
     15j fire-and-movement     - assault authorization and which fireteam bounds, 0G3
     15k reconstitution        - succession, merges, fled detachment, retreat march/assembly
     15l mission-execution     - execution of the General's brief: route legs, corner pauses,
                                 doctrine holds and the objective phase
     15m cohesion-regroup      - dispersion hysteresis and the regroup lease; the
                                 cohesionAssessment analyzer stays in this file (15k's
                                 ctx consumes it and BattleRegroupHysteresis exports it)

   This file keeps the leases, the load-time flags and tuning tables, the phase machine
   (transitionPhase - still the layer's only commandPhase writer), the tactical-plan
   lifecycle, the cohesionAssessment analyzer, the per-man movement publisher, the anchor
   advance, squad status, reset/summary and the wiring above. The layer is the only runtime
   writer of the squad's commandPhase, objective point, route legs and routeIndex, and it owns:

     - mission execution: route legs, corner pauses, objective phase, doctrine holds,
     - one tactical command lease (`_engagementPlan`),
     - one cohesion/regroup state (15m cohesion-regroup),
     - one set of committed fireteam slots,
     - fire and movement: whether the squad may assault and which fireteam bounds.

   It never selects an objective. When a doctrine hold/support/regroup commitment ends it escalates to
   the General through `_macroMissionRequest`.

   It does NOT choose soldier cover, stance, physical paths or soldier.destination. Those are micro
   responsibilities. Contact may change micro combat behaviour without silently rewriting the meso
   formation plan. */
(function (root) {
  'use strict';
  if (!root.BattleModules || !root.SquadAI || root.BattleSquadStability) return;
  var L = root.BattleLeases,
    ROUTE_TRANSITION_ON = !/[?&]routeTransition=(?:0|off|false)(?:&|#|$)/i.test(
      typeof location !== 'undefined' ? location.search || '' : ''
    );
  var LEASE_CONFLICTS_ON = /[?&]leaseConflicts=(?:1|on|true)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* The Squad Leader's lease kinds. Priority orders them when several are live (what is holding the
     squad most); timer kinds are pure clocks that prune() may end once expired; progress tests are
     read-only answers to "is this hold getting anywhere?" for diagnostics and the AI Graph. */
  function num(v) {
    return isFinite(+v) ? Math.round(+v) : null;
  }
  L.define('succession', {
    priority: 95,
    progress: function (sq, l, t) {
      var intent = l && l.data && l.data.intent,
        action = intent && intent.lastAction;
      return {
        ok: null,
        detail:
          'leaderless ' +
          (t - l.since).toFixed(1) +
          ' s' +
          (action ? '; ' + action : intent && intent.phase ? '; inherited ' + intent.phase : '')
      };
    }
  });
  L.define('retreat-anchor', {
    priority: 92,
    progress: function (sq, l, t) {
      var d = l && l.data,
        best = d && isFinite(+d.bestDistance) ? +d.bestDistance : null,
        now = d && isFinite(+d.distance) ? +d.distance : null,
        quiet = d && isFinite(+d.lastProgressAt) ? Math.max(0, t - d.lastProgressAt) : null;
      return {
        ok: now == null || best == null ? null : now <= best + 0.5,
        detail:
          'retreat anchor ' +
          (now == null ? '?' : now.toFixed(1)) +
          ' m away; no-progress ' +
          (quiet == null ? '?' : quiet.toFixed(1)) +
          ' s'
      };
    }
  });
  L.define('regroup', {
    priority: 90,
    progress: function (sq, l) {
      var now = sq._cohesionAssessment && sq._cohesionAssessment.coreSpread,
        start = l.data && l.data.startSpread;
      if (!isFinite(+now) || !isFinite(+start)) return null;
      return { ok: +now < +start, detail: 'core spread ' + num(start) + ' → ' + num(now) + ' m' };
    }
  });
  L.define('tactical-plan', {
    priority: 70,
    progress: function (sq) {
      var p = sq._engagementPlan;
      return p ? { ok: p.status === 'active' ? true : null, detail: p.phase + ' plan ' + p.status } : null;
    }
  });
  L.define('bound', {
    priority: 60,
    timer: true,
    progress: function (sq, l) {
      return { ok: null, detail: 'fireteam ' + ((l.data && l.data.team) || '?') + ' moving' };
    }
  });
  /* Scouts Forward is one Squad Leader-owned command commitment. It deliberately is not a timer
     lease: the owner ends it with an explicit reason (contact, observation complete, timeout,
     command invalidation), so expiry can never silently leave the main body held. */
  L.define('recon', {
    priority: 68,
    progress: function (sq, l, t) {
      var task = sq && sq._reconTask,
        moved = task ? reconDistance(task) : 0;
      return {
        ok: task ? true : null,
        detail:
          'scouts ' +
          ((task && task.scoutIds && task.scoutIds.length) || 0) +
          '; ' +
          moved.toFixed(1) +
          ' m; ' +
          Math.max(0, t - l.since).toFixed(1) +
          ' s'
      };
    }
  });
  L.define('corner-hold', { priority: 30, timer: true });
  L.define('regroup-cooldown', { priority: 20, timer: true });
  L.define('bound-cycle', { priority: 15, timer: true });
  L.define('regroup-bypass', { priority: 10, timer: true });
  /* B2: an observer lease, never an execution hold. Its owner records every end
     explicitly; the existing strategic no-progress budget supplies its deadline. */
  L.define('route-transition', {
    priority: 5,
    diagnostic: true,
    progress: function (sq, l, t) {
      var d = l.data;
      return {
        ok: d.distance < d.startDistance,
        leg: d.leg,
        missionVersion: d.missionVersion,
        distanceRemaining: d.distance,
        distanceMoved: d.traveled,
        elapsed: Math.max(0, t - l.since),
        noProgress: Math.max(0, t - d.lastProgressAt),
        pausedBy: d.pausedBy || null,
        detail: 'leg ' + d.from + ' -> ' + d.leg + '; ' + d.distance.toFixed(1) + ' m remaining'
      };
    }
  });
  L.define('rally-recovery', {
    priority: 88,
    progress: function (sq, lease, t) {
      var d = (lease && lease.data) || {};
      return {
        ok: d.stableSince == null ? null : true,
        detail: 'post-retreat reform ' + Math.max(0, t - lease.since).toFixed(1) + ' s'
      };
    }
  });

  /* One Meso policy. A tactical plan owns its child bounds; a corner pause is a
     mission-route hold, never permission to cancel a committed firefight. */
  function boundLeaseBlocker(sq) {
    if (!sq || sq.state === 'retreat' || leaderlessActive(sq)) return null;
    var version = missionVersion(sq),
      regroup = L.get(sq, 'regroup'),
      recon = L.get(sq, 'recon'),
      task = sq._reconTask;
    if (regroup && regroup.data && regroup.data.missionVersion === version) return 'regroup';
    if (recon && task && task.missionVersion === version) return 'recon';
    return null;
  }
  function leaseConflictDecision(sq, t) {
    if (!sq || sq.state === 'retreat' || leaderlessActive(sq)) return [];
    var decisions = [],
      bound = L.get(sq, 'bound'),
      blocker = boundLeaseBlocker(sq),
      plan = sq._engagementPlan,
      corner = L.get(sq, 'corner-hold');
    if (blocker && bound && t < bound.until)
      decisions.push({
        winner: blocker,
        loser: 'bound',
        action: 'release-bound',
        missionVersion: missionVersion(sq),
        loserSince: bound.since
      });
    if (
      corner &&
      t < corner.until &&
      L.get(sq, 'tactical-plan') &&
      plan &&
      (plan.status === 'active' || plan.status === 'quiet') &&
      plan.missionVersion === missionVersion(sq)
    )
      decisions.push({
        winner: 'tactical-plan',
        loser: 'corner-hold',
        action: 'defer-route-hold',
        missionVersion: missionVersion(sq),
        loserSince: corner.since,
        planSerial: plan.serial
      });
    return decisions;
  }
  function resolveLeaseConflicts(sim, sq) {
    if (!LEASE_CONFLICTS_ON || !sim || !sq) return [];
    var decisions = leaseConflictDecision(sq, sim.time),
      out = [];
    for (var i = 0; i < decisions.length; i++) {
      var d = decisions[i];
      if (d.action === 'release-bound' && !L.end(sq, 'bound', sim.time, d.winner + ' owns movement'))
        continue;
      var table = sq._leases,
        history = table.conflicts || (table.conflicts = []),
        last = history[history.length - 1];
      if (
        last &&
        last.winner === d.winner &&
        last.loser === d.loser &&
        last.action === d.action &&
        last.missionVersion === d.missionVersion &&
        last.loserSince === d.loserSince &&
        last.planSerial === d.planSerial
      )
        continue;
      var record = Object.assign({ at: +sim.time || 0 }, d);
      history.push(record);
      if (history.length > 8) history.shift();
      telemetry(sim, 'decision-lease-conflict', Object.assign({ faction: sq.faction, squad: sq.id }, record));
      out.push(record);
    }
    return out;
  }
  var ASSAULT_LEASE = 26,
    DEFENSE_LEASE = 38,
    QUIET_CLOSE = 9,
    TEAM_LEASE = 12;
  var REGROUP_ENTER = 1.35,
    REGROUP_RELEASE = 0.78,
    REGROUP_MIN = 2.4,
    /* If a regroup has been active this long without the rally quorum being met (a stuck
       straggler behind a wall keeps rallyInside below rallyRequired), release the squad
       back to mission execution rather than holding it indefinitely. The squad leaves
       with a regroup-stuck lease-bypass so the cohered majority is not immediately
       yanked back into a new regroup by the rawSpread > operatingLimit gate. */
    REGROUP_ESCALATION_SECS = 7.2,
    REENTRY = 4;
  var STRAGGLER_BYPASS = 2.8,
    URBAN_ARRIVAL_COHESION = 0.5;
  var BOUND_CYCLE = 7.0,
    BOUND_DURATION = 4.5,
    BOUND_TEAMS = ['alpha', 'bravo', 'charlie'],
    ASSAULT_PHASES = { assault: 1, capture: 1, 'clear-town': 1 };
  var ASSEMBLY_HOME_RADIUS = 20,
    SUCCESSION_DELAY = 6;
  function parseRallyRecovery(search) {
    return !/[?&]rallyRecovery=(?:0|off|false)(?:&|#|$)/i.test(search || '');
  }
  var RALLY_RECOVERY_ON = parseRallyRecovery(typeof location !== 'undefined' ? location.search || '' : ''),
    RALLY_RECOVERY_DWELL = 4,
    RALLY_RECOVERY_ARRIVE = 5;
  /* Execution report (`?executionReport=0` restores the old stride gate): a man whose order is current and
     whom Movement Execution has found physically blocked, with both of its recovery rounds spent, cannot
     arrive. The Squad Leader reads that outcome (BattleExecutionOutcome, derived from the records at
     each handoff): the stride does not wait for him, and a squad most of whose men cannot carry out the
     order reports that to the General once per brief. */
  var EXEC_REPORT_ON = !/[?&]executionReport=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* Avoid waiting for an undeliverable *current* order, independently of physical blocking. */
  var UNREACHABLE_ANCHOR_ON = !/[?&]unreachableAnchor=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* Retreat movement is a retained Squad Leader service under any controller (13a handoff matrix:
     retreat-anchor and rally-recovery stay with their owners). Its urgent fireteam orders take the men to
     the retreat anchor, to the morale rally point a recovering squad must physically reform on, and to a
     reconstitution rally. Without them each man fell back to `sq.home`: rally recovery never found its
     squad reformed and a reconstitution group never converged (#339). A controller covered bound keeps
     a retreat in contact. Controller only; ?controllerRetreat=0 restores the old
     controlled path. */
  var CONTROLLER_RETREAT_ON = !/[?&]controllerRetreat=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* A released controller movement order is never recommitted by another publisher (see
     publishPersonalMovement). ?controllerReleaseFinal=0 restores the old fall-through. */
  var CONTROLLER_RELEASE_FINAL_ON = !/[?&]controllerReleaseFinal=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* R5 receipt contract: an adopted order survives until its replacement or release is received.
     With this on, release clears only its own applied key; a pending replacement does not retire
     the adopted order the man is still executing. ?orderLifetime=0 restores the old
     identity-only release. */
  var ORDER_LIFETIME = !/[?&]orderLifetime=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* R4: a transient contact stand-down keeps the adopted movement identity and resolver
     authority; it does not release and recreate the order. contact-skill is a real locomotion
     handoff and still releases. ?stableStandDown=0 restores the old finish/re-publish behavior. */
  var STABLE_STAND_DOWN = !/[?&]stableStandDown=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* ?controllerAnchorUpdate=0: an anchor stride finishes and re-asks the movement action as
     before. With it on, 16 updates the live order point under the same action/order key, so the
     old adopted order remains until the replacement is received. */
  var CONTROLLER_ANCHOR_UPDATE = !/[?&]controllerAnchorUpdate=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* Spec 004 S2: a personal movement order names an area (its point plus a radius from the
     formation layout), not only a coordinate. ?orderDirections=0 publishes the bare point as before. */
  var ORDER_DIRECTIONS = !/[?&]orderDirections=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* S2 widened (Ivan, #907 round 4, "get to that window"): a man outside the area of his adopted order with no
     cover of his own also moves toward it when able, while a holding drill would keep him in place.
     ?orderDirectionsOpen=0 keeps follow-direction to men in their own cover (S2 as first specified). */
  var ORDER_DIRECTIONS_OPEN =
    ORDER_DIRECTIONS &&
    !/[?&]orderDirectionsOpen=(?:0|off|false)(?:&|#|$)/i.test(
      typeof location !== 'undefined' ? location.search || '' : ''
    );
  /* Spec 005 receipt-gated controller release (#863 follow-up, Ivan's call on #885): when the
     controller ends a man's movement action, the order he is executing stays live until he hears
     either its replacement or the release itself through Command Reception. Without this the old
     order ended at once and he stood or fell back to formation while the replacement was still in
     the air. ?receiptRelease=0 restores the instant release. */
  var RECEIPT_RELEASE =
    ORDER_LIFETIME &&
    !/[?&]receiptRelease=(?:0|off|false)(?:&|#|$)/i.test(
      typeof location !== 'undefined' ? location.search || '' : ''
    );
  /* Spec 004 S3 cleanup (b2, Ivan #863 B1a-B4): under personal retreat a remnant's extraction home goes through Command
     Reception like any order, so each man moves once he has heard it; a man it cannot reach is left to his own cut-off
     check (18b), which sends him to the extraction home. Lost-contact retreat (#437) stays a direct commit (B2).
     ?survivalReception=0 (or ?personalRetreat=0) keeps the direct commit for remnant extraction. */
  var SURVIVAL_RECEPTION_FLAG = !/[?&]survivalReception=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  function survivalReception() {
    var PR = root.BattlePersonalRetreat,
      CR = root.BattleCommandReception;
    return !!(
      SURVIVAL_RECEPTION_FLAG &&
      PR &&
      PR.enabled &&
      PR.enabled() &&
      CR &&
      CR.movementEnabled &&
      CR.movementEnabled()
    );
  }
  function retainedRetreat(sq) {
    /* The provider stands down on either, as the resolver does; so the Squad Leader carries either. */
    return (
      CONTROLLER_RETREAT_ON &&
      (sq.state === 'retreat' || sq.commandPhase === 'retreat') &&
      !L.get(sq, 'bound')
    );
  }
  var ORDER_STRIDE = 13,
    ORDER_ARRIVAL_RADIUS = 8,
    ORDER_COHESION = 0.55,
    ORDER_PUBLISH_EPS = 0.05,
    FOLLOW_LAG = 2,
    /* Retreat anchor stability: keep one useful Meso endpoint while the men are making progress.
       The lease slides on progress; arrival, a materially changed retreat goal, a blocked/unsafe
       endpoint, or measured no-progress may replace it. Movement Resolver still legalizes each man's
       physical destination. */
    RETREAT_ANCHOR_LEASE = 6,
    RETREAT_ANCHOR_ARRIVE = 5,
    RETREAT_PROGRESS_EPS = 0.75,
    RETREAT_GOAL_EPS = 6,
    RETREAT_NO_PROGRESS = 6,
    RETREAT_BLOCKED_MIN = 2,
    RETREAT_DANGER_MARGIN = 5,
    RETREAT_RECOVERY_STRIDE = 0.5;

  /* Scouts Forward is on by default after PR #196's deterministic checks and 36-pair full-battle
     benchmark (run 37117876560); ?scoutsForward=0/off/false is the stable legacy arm. The slice
     depends on the per-man belief and tactical-callout channels: without them there is no legitimate
     way for the leader/main body to learn what a scout saw. */
  function parseScoutsForward(search) {
    return !/[?&]scoutsForward=(?:0|off|false)(?:&|#|$)/i.test(search || '');
  }
  var SCOUTS_FORWARD_ON = parseScoutsForward(typeof location !== 'undefined' ? location.search || '' : '');
  var RECON_TUNING = {
    /* Distances scaled to the restored 140-175 m spotting envelope. Scouts must physically crest
       terrain rather than relying on the former 450-575 m vision override. */
    lookAhead: 80,
    objectiveApproach: 110,
    minGoalDistance: 20,
    advance: 50,
    pastScreen: 12,
    arrive: 4.5,
    observe: 2.2,
    timeout: 28,
    reportWatch: 5,
    /* Maximum grace for the main body to close the deliberate scout lead after a no-contact
       release. The existing regroup-bypass lease ends early as soon as the scouts are back inside
       the normal release band; this is a ceiling, not a blind hold timer. */
    rejoin: 12,
    pictureAge: 8,
    pictureConfidence: 0.45,
    terrainSamples: 20,
    eye: 1.55,
    /* Outcome-ledger equivalence (#393): two observation points within pointCell metres are one
       investigation of the same ground; retryCap bounds re-dispatches of a point whose scouts
       never produced a report (timeout / blocked / scouts lost). */
    pointCell: 12,
    retryCap: 2
  };
  var RECON_PHASES = { approach: 1, assault: 1, flank: 1, defend: 1 };
  /* Recon outcome ledger (#393): defender reconnaissance follows observed ground — an outcome
     ledger keyed to the standing missionVersion — instead of a signature quantized from the
     whole-squad centroid, which scouts walking out moved across 12 m buckets and turned the same
     defended objective into a new task after every completion. ?reconLedger=0/off/false is the
     legacy control arm (centroid-derived defender goal, last-signature duplicate check). */
  var RECON_LEDGER_ON = !/[?&]reconLedger=(?:0|off|false)(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );

  /* Leaderless intent continuation is on by default after PR #197's deterministic checks and
     full-battle paired benchmark (run 37121639099); ?leaderlessIntent=0/off/false is the stable legacy
     arm. During the existing six-second succession lease there is no substitute Squad Leader: Meso
     command evolution freezes and the men may only finish already-published movement, keep valid local
     cover/buddy behavior, react through Engagement, retreat for survival, and report through existing
     Perception/Callouts channels. The new leader resumes ordinary ownership after succession. */
  function parseLeaderlessIntent(search) {
    return !/[?&]leaderlessIntent=(?:0|off|false)(?:&|#|$)/i.test(search || '');
  }
  var LEADERLESS_INTENT_ON = parseLeaderlessIntent(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  var LEADERLESS_TUNING = {
    successionSeconds: SUCCESSION_DELAY
  };

  /* Buddy pairs are a Squad Leader / fireteam execution aid, not a command layer. They are on by
     default after standard benchmark #272; ?buddyPairs=0/off/false is the legacy control. Pair state
     is owned here. Runtime readers are this module's fire-and-movement selector only; diagnostics and
     probes read snapshots. A pair never writes a destination and never calls the Movement Resolver. */
  function parseBuddyPairs(search) {
    return !/[?&]buddyPairs=(?:0|off|false)(?:&|$)/i.test(search || '');
  }
  var BUDDY_PAIRS_ON = parseBuddyPairs(typeof location !== 'undefined' ? location.search : '');
  var BUDDY_TUNING = {
    maxSeparation: 16,
    reformSeparation: 10,
    maxRouteGap: 8,
    reformRouteGap: 5,
    reformDelay: 1.5
  };
  /* 3b: group morale. On by default (owner decision, 2026-10-01); ?morale=0 is the flat 60% rule. Replaces the flat 60% casualty retreat with a
     squad-level break/rally model driven by the squad.mind roll-up (module 17). The break
     threshold is breakBase for calm men (the flat 60% rule) and moves down by breakSlope per
     unit of mean stress, never below breakMin. A retreating squad rallies once its men are calm
     (mean stress < rallyStress) and it sits rallyGap of a casualty fraction below where it would
     break at that stress, so a squad that broke early on stress can come back, one the flat rule
     breaks (60%) never can, and none can break again on the next tick. */
  var MORALE_ON = !(typeof location !== 'undefined' && /[?&]morale=0\b/.test(location.search || ''));
  var MORALE_TUNING = {
    breakBase: 0.6,
    breakSlope: 0.3,
    breakMin: 0.25,
    rallyStress: 0.15,
    rallyGap: 0.05
  };
  /* 3c: course of action on contact. On by default; ?coa=0/off is the legacy no-COA control. The Squad Leader (the one COA owner) scores the
     declared COAs against declared inputs on every tick the squad is in contact and keeps the winner as
     sq.coa, so a squad whose casualties, stress or leader change inside a contact changes its COA inside it,
     and a contact that blinks is not a new decision. Scoring is deterministic: weighted sum, no RNG; ties
     break by COA name order, so the choice is a pure function of squad state at that tick. There is no
     margin or latch: a margin was measured (Part B of the 3b/3c work) and, because casualties never heal and
     stress only falls, it latched squads in defend (fewer bounds, more battles still open at 600 s). The
     COA gates bounding through fireAndMovement: defend holds (no bounds), assault bounds if the phase
     allows. COAs only restrict, never expand. */
  var COA_ON = !(typeof location !== 'undefined' && /[?&]coa=(?:0|off|false)\b/.test(location.search || ''));
  var COAS = {
    assault: { label: 'assault', bounds: true },
    defend: { label: 'defend', bounds: false }
  };
  var COA_INPUTS = {
    casualtyFrac: function (sq) {
      var living = 0,
        m = sq.members || [];
      for (var i = 0; i < m.length; i++) if (m[i] && !m[i].dead) living++;
      return 1 - living / root.SquadAI.establishment(sq);
    },
    stress: function (sq) {
      return squadStress(sq);
    },
    leaderDown: function (sq) {
      return root.SquadAI.leaderOf(sq) ? 0 : 1;
    }
  };
  var COA_WEIGHTS = {
    assault: { base: 1.0, casualtyFrac: -2.0, stress: -1.0, leaderDown: -1.5 },
    defend: { base: 0.0, casualtyFrac: 0.5, stress: 0.5, leaderDown: 0.5 }
  };
  var COA_TUNING = { weights: COA_WEIGHTS };

  /* Fire discipline. A sighting is a request to the Squad Leader, not permission to shoot.
     ?fireControl=0 is the old immediate-fire control for paired A/B work. The state is squad-owned:
       hold      everybody prepares prone and stays silent;
       precision one designated marksman may fire, the rest stay prepared;
       open      ordinary Engagement fire/suppression is allowed.
     Incoming fire always escalates to open and an individual under fire may return it immediately. */
  var FIRE_CONTROL_ON = !(
    typeof location !== 'undefined' && /[?&]fireControl=(?:0|off|false)\b/.test(location.search || '')
  );
  /* Phase 0G3: fireteam split on multi-contact. A squad with active contacts in 2+
     threat sectors (via squadContactsMap) suppresses bounding and holds position to deal with
     both threats before continuing the advance. Default-on after the current-main 100-seed #342
     gate; ?fireteamSplit=0/off/false is the legacy single-contact control for paired A/B work. */
  var FIRETEAM_SPLIT_ON = !(
    typeof location !== 'undefined' && /[?&]fireteamSplit=(?:0|off|false)\b/i.test(location.search || '')
  );
  var FIRE_CONTROL_TUNING = {
    prepMin: 1.2,
    readyFraction: 0.7,
    minReady: 3,
    longRange: 140,
    closeRange: 85,
    minStrength: 0.55,
    minMarksmanship: 0.42,
    precisionMarksmanship: 0.62,
    maxHold: 6,
    repositionTimeout: 12,
    crestStep: 0.75,
    crestMax: 6,
    returnFireWindow: 3
  };
  /* Fire-control functions are extracted to 15a-squad-leader-fire-control.js.
     The factory is called after the shared utilities (telemetry, dist, average,
     commanded, leaderAlive) are defined below. The returned functions are attached
     as closure variables so all callers see the same functions as before. */
  var TACTICAL = {
    assault: 1,
    flank: 1,
    capture: 1,
    defend: 1,
    hold: 1,
    'support-hold': 1,
    'clear-town': 1
  };
  var DEFENSIVE = { capture: 1, defend: 1, hold: 1, 'support-hold': 1 };

  function point(p) {
    return p && isFinite(+p.x) && isFinite(+p.z) ? { x: +p.x, z: +p.z } : null;
  }
  function copy(p) {
    return p ? { x: +p.x || 0, z: +p.z || 0 } : null;
  }
  var dist = root.GTMath.dist;
  function telemetry(sim, type, data) {
    if (root.BattleTelemetry) root.BattleTelemetry.record(type, data, sim);
  }
  function signature(sq) {
    var p = (sq && sq.objective) || {};
    return [
      String((sq && sq.commandPhase) || ''),
      String((sq && sq.targetObjective) || ''),
      Math.round((+p.x || 0) / 4),
      Math.round((+p.z || 0) / 4)
    ].join('|');
  }
  function leaderAlive(sq) {
    return !!root.SquadAI.leaderOf(sq);
  }
  function alive(sq) {
    return ((sq && sq.members) || []).filter(function (s) {
      return s && !s.dead && s.root && s.root.position;
    });
  }
  /* The men this squad commands: the living, bar one who has fled (Engagement `fledPhase`). A fled man is on his own
     until he is at base, running to his refuge, waiting or going home, so where he is says nothing about whether the
     squad is scattered, and a squad that took him in and rallied must not regroup, or wait to advance, on his account
     (the regroup order outranks his flee: he was pulled back every ~10 s and never got home). */
  function commanded(sq) {
    var E = root.BattleEngagement;
    return alive(sq).filter(function (s) {
      return !(E && E.fledPhase && E.fledPhase(s));
    });
  }
  function average(sq) {
    var a = alive(sq),
      x = 0,
      z = 0;
    if (!a.length) return null;
    for (var i = 0; i < a.length; i++) {
      x += +a[i].root.position.x || 0;
      z += +a[i].root.position.z || 0;
    }
    return { x: x / a.length, z: z / a.length };
  }
  /* Fire-control factory: extract the fire-control functions from the extracted sub-module
     (15a-squad-leader-fire-control.js) with the shared utilities as closure deps. */
  var _fc = root._squadLeaderFireControl
    ? root._squadLeaderFireControl({
        root: root,
        telemetry: telemetry,
        dist: dist,
        average: average,
        commanded: commanded,
        leaderAlive: leaderAlive,
        FIRE_CONTROL_ON: FIRE_CONTROL_ON,
        FIRETEAM_SPLIT_ON: FIRETEAM_SPLIT_ON,
        FIRE_CONTROL_TUNING: FIRE_CONTROL_TUNING
      })
    : null;
  var mkm = _fc
      ? _fc.mkm
      : function () {
          return 0.5;
        },
    firstHandContact = _fc
      ? _fc.firstHandContact
      : function () {
          return null;
        },
    fireControlRange = _fc
      ? _fc.fireControlRange
      : function () {
          return Infinity;
        },
    precisionShooter = _fc
      ? _fc.precisionShooter
      : function () {
          return null;
        },
    fireControlTelemetry = _fc ? _fc.fireControlTelemetry : function () {},
    fireControlTrailEntry = _fc
      ? _fc.fireControlTrailEntry
      : function () {
          return {};
        },
    pushFireControlTrail = _fc
      ? _fc.pushFireControlTrail
      : function () {
          return [];
        },
    fireControlCounts = _fc
      ? _fc.fireControlCounts
      : function () {
          return { ready: 0 };
        },
    setFireControl = _fc
      ? _fc.setFireControl
      : function () {
          return null;
        },
    clearFireControl = _fc ? _fc.clearFireControl : function () {};
  /* Leaderless-intent functions are extracted to 15d-squad-leader-leaderless-intent.js.
     The factory is called after the shared utilities and the LEADERLESS_INTENT_ON flag are
     in scope; teamKeyFor and missionVersion are hoisted function declarations, so passing
     them here is safe. The returned functions are attached as closure variables so all
     callers see the same functions as before. */
  var _ll = root._squadLeaderLeaderlessIntent
    ? root._squadLeaderLeaderlessIntent({
        root: root,
        telemetry: telemetry,
        alive: alive,
        leaderAlive: leaderAlive,
        point: point,
        copy: copy,
        teamKeyFor: teamKeyFor,
        missionVersion: missionVersion,
        LEADERLESS_INTENT_ON: LEADERLESS_INTENT_ON
      })
    : null;
  var leaderlessActive = _ll
      ? _ll.leaderlessActive
      : function () {
          return false;
        },
    leaderlessStats = _ll
      ? _ll.leaderlessStats
      : function () {
          return null;
        },
    leaderlessTelemetry = _ll
      ? _ll.leaderlessTelemetry
      : function () {
          return null;
        },
    captureLeaderlessIntent = _ll
      ? _ll.captureLeaderlessIntent
      : function () {
          return null;
        },
    noteLeaderlessAction = _ll ? _ll.noteLeaderlessAction : function () {},
    endLeaderlessIntent = _ll
      ? _ll.endLeaderlessIntent
      : function () {
          return null;
        },
    controllerSuccession = _ll
      ? _ll.controllerSuccession
      : function () {
          return false;
        };
  /* Morale + COA functions are extracted to 15e-squad-leader-morale-coa.js.
     The factory is called after the flags and the declared tables are in scope.
     The returned functions are attached as closure variables so all callers
     (updateSquadState, fireAndMovement, recoverFromRetreat, the public API
     export) see the same functions as before. */
  var _mc = root._squadLeaderMoraleCoa
    ? root._squadLeaderMoraleCoa({
        root: root,
        MORALE_TUNING: MORALE_TUNING,
        COAS: COAS,
        COA_INPUTS: COA_INPUTS,
        COA_WEIGHTS: COA_WEIGHTS
      })
    : null;
  var squadStress = _mc
      ? _mc.squadStress
      : function () {
          return 0;
        },
    moraleBreakAt = _mc
      ? _mc.moraleBreakAt
      : function () {
          return 0.6;
        },
    moraleRallies = _mc
      ? _mc.moraleRallies
      : function () {
          return false;
        },
    coaInputsOf = _mc
      ? _mc.coaInputsOf
      : function () {
          return {};
        },
    coaScore = _mc
      ? _mc.coaScore
      : function () {
          return 0;
        },
    decideCOA = _mc
      ? _mc.decideCOA
      : function () {
          return 'assault';
        },
    updateCOA = _mc
      ? _mc.updateCOA
      : function () {
          return null;
        };
  /* Retreat-anchor + publishAnchor functions are extracted to
     15f-squad-leader-retreat-anchor.js. The factory is called after the shared utilities
     and the RETREAT_* tuning are in scope (averageMembers is a hoisted function
     declaration). The returned functions are attached as closure variables so all callers
     (advanceSquadAnchor, updateCohesion, reform, the public API export) see the same
     functions as before. publishAnchor is still the one writer of orderAnchor/rally;
     state-ownership-check.js now holds the pair to this sub-module's file. */
  var _ra = root._squadLeaderRetreatAnchor
    ? root._squadLeaderRetreatAnchor({
        root: root,
        telemetry: telemetry,
        dist: dist,
        copy: copy,
        commanded: commanded,
        average: average,
        averageMembers: averageMembers,
        movementExecutionCurrent: movementExecutionCurrent,
        ORDER_STRIDE: ORDER_STRIDE,
        ORDER_ARRIVAL_RADIUS: ORDER_ARRIVAL_RADIUS,
        RETREAT_ANCHOR_LEASE: RETREAT_ANCHOR_LEASE,
        RETREAT_ANCHOR_ARRIVE: RETREAT_ANCHOR_ARRIVE,
        RETREAT_PROGRESS_EPS: RETREAT_PROGRESS_EPS,
        RETREAT_GOAL_EPS: RETREAT_GOAL_EPS,
        RETREAT_NO_PROGRESS: RETREAT_NO_PROGRESS,
        RETREAT_BLOCKED_MIN: RETREAT_BLOCKED_MIN,
        RETREAT_DANGER_MARGIN: RETREAT_DANGER_MARGIN,
        RETREAT_RECOVERY_STRIDE: RETREAT_RECOVERY_STRIDE
      })
    : null;
  var retreatCenter = _ra
      ? _ra.retreatCenter
      : function () {
          return null;
        },
    retreatBlocked = _ra
      ? _ra.retreatBlocked
      : function () {
          return false;
        },
    retreatUnsafe = _ra
      ? _ra.retreatUnsafe
      : function () {
          return false;
        },
    retreatPoint = _ra
      ? _ra.retreatPoint
      : function () {
          return null;
        },
    grantRetreatAnchor = _ra
      ? _ra.grantRetreatAnchor
      : function () {
          return null;
        },
    stableRetreatAnchor = _ra
      ? _ra.stableRetreatAnchor
      : function () {
          return null;
        },
    /* No-write fallback: the pair is published only by the owner function in 15f
       (state-ownership-check.js holds orderAnchor/rally to that file). The sub-module is
       always loaded before 16 (PHP glob sort and every harness load chain), so this arm
       is a load-order safety net, never a publisher. */
    publishAnchor = _ra
      ? _ra.publishAnchor
      : function () {
          return null;
        };
  /* Reconstitution functions are extracted to 15k-squad-leader-reconstitution.js.
     The factory is called after the leaderless, morale/COA and retreat-anchor re-attaches
     (recoverFromRetreat reads the morale functions, reform publishes through publishAnchor)
     and BEFORE the fire-and-movement one, whose ctx consumes detachFled. The returned
     functions are attached as closure variables so updateSquadState, fireAndMovement and
     the public API export see the same functions as before. */
  var _rk = root._squadLeaderReconstitution
    ? root._squadLeaderReconstitution({
        root: root,
        telemetry: telemetry,
        copy: copy,
        dist: dist,
        alive: alive,
        average: average,
        cfg: cfg,
        cohesionAssessment: cohesionAssessment,
        initialPhase: initialPhase,
        publishAnchor: publishAnchor,
        moraleRallies: moraleRallies,
        moraleBreakAt: moraleBreakAt,
        captureLeaderlessIntent: captureLeaderlessIntent,
        endLeaderlessIntent: endLeaderlessIntent,
        LEADERLESS_INTENT_ON: LEADERLESS_INTENT_ON,
        SUCCESSION_DELAY: SUCCESSION_DELAY,
        MORALE_TUNING: MORALE_TUNING,
        RALLY_RECOVERY_ON: RALLY_RECOVERY_ON,
        RALLY_RECOVERY_DWELL: RALLY_RECOVERY_DWELL,
        RALLY_RECOVERY_ARRIVE: RALLY_RECOVERY_ARRIVE,
        ASSEMBLY_HOME_RADIUS: ASSEMBLY_HOME_RADIUS
      })
    : null;
  var updateSuccession = _rk ? _rk.updateSuccession : function () {},
    leaderDown = _rk ? _rk.leaderDown : function () {},
    assignSlots = _rk ? _rk.assignSlots : function () {},
    reform = _rk ? _rk.reform : function () {},
    disband = _rk ? _rk.disband : function () {},
    noteSafePoint = _rk ? _rk.noteSafePoint : function () {},
    detachFled = _rk ? _rk.detachFled : function () {},
    absorb = _rk
      ? _rk.absorb
      : function () {
          return false;
        },
    endUnstick = _rk ? _rk.endUnstick : function () {},
    acknowledgeRequest = _rk ? _rk.acknowledgeRequest : function () {},
    endRallyRecovery = _rk ? _rk.endRallyRecovery : function () {},
    recoverFromRetreat = _rk
      ? _rk.recoverFromRetreat
      : function () {
          return false;
        },
    updateAssembly = _rk ? _rk.updateAssembly : function () {};
  function median(a) {
    if (!a.length) return 0;
    var b = a.slice().sort(function (x, y) {
        return x - y;
      }),
      m = Math.floor(b.length / 2);
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) * 0.5;
  }
  function cfg(sim, sq) {
    try {
      return root.BattleCommanderDoctrine.policyFor(sim, sq.faction) || {};
    } catch (_) {
      return {};
    }
  }
  /* Command-phase machine. The Squad Leader owns every live entry. Mission execution and cohesion
     evaluate on the 0.45 s commander tick; initial placement enters through initialPhase before it.
     These are execution phases, not the squad's advance/engaged/retreat combat status. Retreat stays
     in sq.state and suspends execution without assigning a new commandPhase.

     A replacement brief can select any mission phase, and cohesion can interrupt any of them.
     Thus every declared phase can reach every other one: the guards are the mission/route/lease
     facts in executeMission and updateCohesion, not the previous phase. A phase alone cannot tell
     whether a new mission has arrived. The data records that full adjacency explicitly rather than
     inventing restrictions on the existing execution logic. Same-phase calls change nothing. */
  var PHASE_NAMES = [
    'approach',
    'reserve',
    'hold',
    'support-hold',
    'corner-check',
    'assault',
    'capture',
    'defend',
    'flank',
    'clear-town',
    'regroup'
  ];
  function phaseDefinition(meaning, enteredBy, exits) {
    return {
      meaning: meaning,
      enteredBy: enteredBy,
      exits: exits,
      rate: '0.45 s commander tick; setup may enter before the first tick',
      next: PHASE_NAMES.slice()
    };
  }
  var PHASE_STATES = {
    approach: phaseDefinition(
      'Follow the approach route',
      'mission execution or route setup',
      'route/area progress, new brief or regroup'
    ),
    reserve: phaseDefinition(
      'Hold the reserve route endpoint',
      'reserve brief, role or route setup',
      'reserve commitment/new brief or regroup'
    ),
    hold: phaseDefinition(
      'Hold the mission endpoint or accepted hold point',
      'hold brief or doctrine hold/regroup action',
      'doctrine review/new brief or regroup'
    ),
    'support-hold': phaseDefinition(
      'Hold while supporting the assault',
      'support delay or doctrine support action',
      'assault commitment, support delay expiry, new brief or regroup'
    ),
    'corner-check': phaseDefinition(
      'Pause after an urban route leg',
      'mission execution at an urban corner',
      'corner-hold lease expiry, new brief or regroup'
    ),
    assault: phaseDefinition(
      'Approach the assigned objective',
      'mission execution outside the commit radius',
      'capture/defend radius reached, new brief or regroup'
    ),
    capture: phaseDefinition(
      'Commit inside the capture area',
      'capture brief inside its commit radius',
      'leaving the commit radius, objective completion/new brief or regroup'
    ),
    defend: phaseDefinition(
      'Defend the assigned objective',
      'defend brief inside its radius or with a defense request; garrison setup',
      'leaving the radius without a request, changed control/new brief or regroup'
    ),
    flank: phaseDefinition(
      'Complete the flank approach leg',
      'flank action at the approach-axis endpoint',
      'route progress, new brief or regroup'
    ),
    'clear-town': phaseDefinition(
      'Execute an approach route inside the town',
      'mission execution inside the town area',
      'leaving the area, route progress, new brief or regroup'
    ),
    regroup: phaseDefinition(
      'Re-form on the committed rally point',
      'Squad Leader cohesion assessment',
      'cohesion restored after REGROUP_MIN, contact, retreat, new mission or no survivors'
    )
  };
  function transitionPhase(sim, sq, next, why, entry) {
    if (!sq || sq.commandPhase === next) return;
    var from = sq.commandPhase || null;
    entry = entry || 'mission';
    if (!PHASE_STATES[next] || (PHASE_STATES[from] && PHASE_STATES[from].next.indexOf(next) < 0))
      throw new Error('Illegal Squad Leader phase transition: ' + from + ' -> ' + next);
    if (['mission', 'setup', 'regroup'].indexOf(entry) < 0)
      throw new Error('Unknown Squad Leader phase entry: ' + entry);
    sq.commandPhase = next;
    sq._commandPhaseTransition = {
      from: from,
      to: next,
      at: sim && isFinite(+sim.time) ? +sim.time : null,
      reason: why || '',
      entry: entry
    };
    if (entry === 'mission')
      telemetry(sim, 'decision-phase', { faction: sq.faction, squad: sq.id, phase: next, why: why || '' });
  }
  /* Setup and regroup were silent phase writes; preserve their existing distinct telemetry. */
  function initialPhase(sq, phase) {
    transitionPhase(null, sq, phase, 'initial placement', 'setup');
  }
  function setPhase(sim, sq, next, why) {
    transitionPhase(sim, sq, next, why);
  }
  function publishStats(battle) {
    return (
      battle._squadCommandPublishStats ||
      (battle._squadCommandPublishStats = { intentChecks: 0, intentPublishes: 0, intentCoalesced: 0 })
    );
  }

  /* Phase 0C: Meso still computes each fireteam slot, but an opted-in soldier does not receive a
     replacement slot until Command Reception says that exact personal envelope was adopted.
     Command Reception remains information-only; this Squad Leader module is still the only writer
     of _fireteamDestination and Movement Resolver remains the only physical endpoint arbiter. */
  function movementAdoptionOn() {
    var CR = root.BattleCommandReception;
    return !!(CR && CR.movementEnabled && CR.movementEnabled());
  }
  function movementScope(s) {
    return 'soldier:' + String(s && s.id);
  }
  function movementExecutionCurrent(s, battle) {
    var CR = root.BattleCommandReception;
    /* A survival fallback is locally authoritative while it is active. It is not an unreceived
       tactical command, so there is no Command Reception envelope that can be "current" for it. */
    if (s && s._survivalMovementKey) return true;
    return (
      !movementAdoptionOn() ||
      CR.executionCurrent(s, battle, 'movement', movementScope(s), s._fireteamAdoptedEnvelope)
    );
  }
  function movementSignature(publishKey, next) {
    return (
      String(publishKey || 'movement') +
      '|' +
      Math.round((+next.x || 0) / ORDER_PUBLISH_EPS) +
      '|' +
      Math.round((+next.z || 0) / ORDER_PUBLISH_EPS)
    );
  }
  function commitPersonalMovement(s, next, publishKey, battle, urgent, stats, envelopeId) {
    s._fireteamDestination = copy(next);
    s._fireteamPublishKey = publishKey;
    if (envelopeId !== undefined) s._fireteamAdoptedEnvelope = envelopeId;
    stats.intentPublishes++;
    if (root.BattleMovementResolver)
      root.BattleMovementResolver.proposeOrder(
        s,
        s._fireteamDestination,
        battle,
        !!urgent,
        'squad-stability'
      );
    else s.orderDestination = copy(s._fireteamDestination);
    return true;
  }
  /* The publish key of this man's movement record while he is still processing it, else null.
     pendingKey reads the one slot in place; without it (?pendingKeyRead=0) the slot comes from a
     full snapshot copy of all his records, which gives the same answer. */
  /* The Command Reception signature of a personal movement publication. Under personal retreat (S3) the action and
     urgency are part of it, so a retreat on an unchanged key and point is a new delivery (Kiro K6). */
  function deliverySignature(publishKey, next, action, urgent) {
    var PRD = root.BattlePersonalRetreat;
    return (
      movementSignature(publishKey, next) +
      (PRD && PRD.enabled && PRD.enabled() ? '|' + (action || 'formation') + (urgent ? '!' : '') : '')
    );
  }
  function pendingMovementKey(CR, s, battle, scope) {
    if (CR.pendingKey) return CR.pendingKey(s, battle, 'movement', scope);
    var view = CR.snapshot && CR.snapshot(s, battle),
      pending = view && view.records && view.records['movement|' + scope];
    return pending && pending.phase !== 'adopted' && pending.phase !== 'unreachable' && pending.data
      ? String(pending.data.publishKey || '')
      : null;
  }
  function orderAreaData(sq, data) {
    if (ORDER_DIRECTIONS && !data.adoptHere && _fm && _fm.orderArea) data.area = _fm.orderArea(sq);
    return data;
  }
  function publishPersonalMovement(sq, battle, s, next, publishKey, urgent, kind, reason, stats, options) {
    var CR = root.BattleCommandReception,
      opt = options || {};

    /* Remnant extraction is continuation of an already-entered survival state, not a fresh tactical
       instruction a scattered soldier must hear from his leader. Once a retreating squad falls to
       1-4 men, each survivor independently falls back to home even if voice/visual command links are
       gone. Keep this path narrow and self-validating: callers cannot use it for ordinary movement.
       The previous adopted tactical envelope is intentionally retained as history; _survivalMovementKey
       keeps it from becoming live again while a later real command (the reconstitution rally) is pending. */
    if (opt.survivalFallback) {
      /* Issue #437: a stranded soldier who personally heard the earlier RETREAT may
         independently continue to his known base after that order has run out. This
         is not a new command from the distant Squad Leader: Command Reception still
         reports the replacement as unreachable. Do not give him the current rally,
         and keep every physical destination going through the Movement Resolver. */
      var lostContact = false;
      if (opt.lostContactRetreat && sq.state === 'retreat' && sq.baseHome && !s.dead && !s.isPlayer) {
        var recent = CR && CR.peek && CR.peek(s, battle, 'movement', movementScope(s)),
          heard = CR && CR.adoptedView && CR.adoptedView(s, battle, 'movement', movementScope(s));
        lostContact = !!(
          recent &&
          recent.unreachable &&
          heard &&
          heard.action === 'retreat' &&
          heard.envelopeId === s._fireteamAdoptedEnvelope &&
          dist(next, sq.baseHome) <= ORDER_PUBLISH_EPS
        );
      }
      /* Spec 004 S3: a man who saw his squad pull back or found himself cut off falls back on his own to the
         last safe point he knew. The personal retreat owner (18b) must hold that fall-back for him. */
      var PR = root.BattlePersonalRetreat,
        personal = !!(
          opt.personalFallBack &&
          PR &&
          PR.fallingBack(s, battle) &&
          PR.fallBackPoint(s, battle) &&
          dist(next, PR.fallBackPoint(s, battle)) <= ORDER_PUBLISH_EPS
        );
      if (!(urgent && (root.SquadAI.isExtractionToHome(sq) || lostContact || personal)))
        throw new Error(
          'Survival movement is restricted to remnant extraction or a disconnected retreat to a known base'
        );
      /* (b2): remnant extraction is an order he has to hear. It falls through to the ordinary publication below as an
         urgent retreat, and commits only once he has adopted it. */
      if (lostContact || personal || !survivalReception()) {
        s._survivalMovementKey = String(publishKey || 'survival');
        return commitPersonalMovement(s, next, publishKey, battle, true, stats);
      }
    }

    if (!(CR && CR.movementEnabled && CR.movementEnabled())) {
      s._survivalMovementKey = null;
      return commitPersonalMovement(s, next, publishKey, battle, urgent, stats);
    }

    /* Spec 004 S3 (Kiro K6): under personal retreat a man hears a retreat only through an envelope whose
       action says so, so the same key and point with a new action or urgency is a new delivery, both for
       Command Reception's signature dedupe and for the pending-envelope freeze. Off: as before. */
    var PRD = root.BattlePersonalRetreat,
      byAction = !!(PRD && PRD.enabled && PRD.enabled()),
      action = kind || 'formation',
      scope = movementScope(s),
      pendingNow = byAction && CR.peek ? CR.peek(s, battle, 'movement', scope) : null,
      samePending =
        pendingMovementKey(CR, s, battle, scope) === String(publishKey || '') &&
        !(
          byAction &&
          pendingNow &&
          (pendingNow.action !== action || !!(pendingNow.data && pendingNow.data.urgent) !== !!urgent)
        ),
      adopted = CR.adoptedView && CR.adoptedView(s, battle, 'movement', scope);

    /* Freeze one replacement while this man is still processing it. Fireteam geometry may keep
       sliding with the formation every Meso tick; that must not continuously replace the pending
       envelope and make adoption impossible. A genuinely different publish key may supersede it. */
    if (!samePending) {
      CR.publish(sq, battle, 'movement', [s], {
        scope: scope,
        action: kind || 'formation',
        signature: deliverySignature(publishKey, next, action, urgent),
        reason: reason || 'fireteam order',
        spatial: opt.reference === 'none' ? false : true,
        reference: opt.reference || 'point',
        point: next,
        data: orderAreaData(sq, {
          publishKey: String(publishKey || ''),
          urgent: !!urgent,
          kind: kind || 'formation',
          adoptHere: !!opt.adoptHere,
          missionVersion: missionVersion(sq)
        })
      });
      adopted = CR.adoptedView && CR.adoptedView(s, battle, 'movement', scope);
    }

    /* Spec 004 S3: his own fall-back (18b) holds until 18b ends it, which it does when he adopts a newer
       order or a squadmate is back. Re-committing the order he adopted before it would write over the
       fall-back while 18b still holds it (#916 first-contact writer ping-pong). The envelope above is still
       published, so he can hear and adopt the new order. ?personalRetreat=0 never falls back. */
    var PRH = root.BattlePersonalRetreat;
    if (s._survivalMovementKey === 'personal-fall-back' && PRH && PRH.fallingBack(s, battle)) return false;

    /* If survival fallback replaced the last adopted tactical order, do not resurrect that stale
       order while the first post-extraction command is still pending. Only the newest personally
       adopted envelope may take authority back from survival movement. */
    if (
      s._survivalMovementKey &&
      (!adopted || !CR.executionCurrent(s, battle, 'movement', scope, adopted.envelopeId))
    )
      return false;
    if (!adopted || !adopted.point || !adopted.data) return false;

    /* A non-spatial HOLD means stop when the order reaches the man, not return to the coordinate
       where he happened to be when the leader spoke. This matters only for commands that explicitly
       opt in (currently recon main-body holds); fixed spatial orders still execute their published point. */
    var appliedPoint = adopted.data.adoptHere ? point(s.root && s.root.position) : adopted.point,
      adoptedKey = String(adopted.data.publishKey || ''),
      previous = point(s._fireteamDestination);
    if (!appliedPoint) return false;
    /* A controller order its owner has ended stays ended. While a later publisher's order is still
       pending, the man's last adopted envelope can be that released controller order; committing it
       here brought it back under the publisher's name (a one-tick defend or regroup phase in contact
       made Squad Command and the prepared post ping-pong over orderDestination). The controller is the
       senior writer for its squads: only its live order may use its key. ?controllerReleaseFinal=0. */
    if (
      CONTROLLER_RELEASE_FINAL_ON &&
      adoptedKey.indexOf('controller:') === 0 &&
      !(_controllerMoves.get(s) && _controllerMoves.get(s).key === adoptedKey)
    )
      return false;
    /* Receipt contract: an adopted order stays live until its replacement is received. CR's
       adopted view advances only on receipt/adoption, so dedupe against it keeps the old order
       driving until then and never shadows a newer pending envelope: the pending envelope is
       not the adopted view, and the old one is only replaced when its own key/point changes. */
    if (
      !s._survivalMovementKey &&
      s._fireteamAdoptedEnvelope === adopted.envelopeId &&
      previous &&
      dist(previous, appliedPoint) <= ORDER_PUBLISH_EPS &&
      s._fireteamPublishKey === adoptedKey
    )
      return false;

    s._survivalMovementKey = null;
    return commitPersonalMovement(
      s,
      appliedPoint,
      adoptedKey,
      battle,
      !!adopted.data.urgent,
      stats,
      adopted.envelopeId
    );
  }

  /* Controller movement (13b `movement.move`): a replacement controller's personal order to one man.
     It goes through publishPersonalMovement like a fireteam slot, so Command Reception adoption and
     the resolver's arbitration are unchanged. Under the controller updateFireteams does not run for
     the squad, so Squad Command carries these orders on its own tick until the controller ends them.
     Orders live here, keyed by the man; no soldier field, timer or second writer is added. */
  var _controllerMoves = new WeakMap();
  function controllerMovementOwner(reason, fn) {
    var P = root.BattleOrderProvenance;
    /* These are Meso owner services even when a station-selection hook calls
       controller cleanup. Attribute the real publication/release here, where
       it happens, rather than to that unrelated outer caller. */
    return P && P.withOwner ? P.withOwner('squad-stability', reason, fn) : fn();
  }
  function carryControllerMove(sq, battle, s, order) {
    if (s.dead || s.isPlayer || s.squad !== sq) return false;
    /* A transient stand-down keeps the adopted order and its key, but does not drive the man.
       The resolver holds the explicit stable authority until resume. */
    if (STABLE_STAND_DOWN && order.standDown) return false;
    if (
      order.options &&
      order.options.adoptHere &&
      s._fireteamPublishKey === order.key &&
      movementExecutionCurrent(s, battle)
    )
      return false;
    return controllerMovementOwner('Meso controller personal movement', function () {
      var applied = publishPersonalMovement(
        sq,
        battle,
        s,
        order.point,
        order.key,
        !!order.urgent,
        order.kind || 'controller',
        order.reason || 'controller order',
        publishStats(battle),
        order.options
      );
      /* A recon HOLD takes effect where the recipient actually heard it. Keep the native
         task's receipt point, so the next planning pass cannot order him back to its premise. */
      if (order.skill === 'recon' && order.options && order.options.adoptHere && applied && sq._reconTask)
        sq._reconTask.holdPoints[String(s.id)] = copy(s._fireteamDestination);
      if (s._fireteamPublishKey === order.key && s._movementResolver)
        order.proposal = s._movementResolver.order;
      return applied;
    });
  }
  function controllerMove(sq, battle, s, next, key, skill) {
    var p = point(next);
    if (!sq || !battle || !s || !p || !key || s.dead || s.isPlayer || s.squad !== sq) return null;
    var planned = skill && controllerSkillOrder(sq, battle, s, skill, p);
    if (skill && !planned) return null;
    if (s._survivalMovementKey && !(planned && planned.options && planned.options.survivalFallback))
      return null;
    var order = { squad: sq, point: p, key: 'controller:' + String(key), publishedAt: +battle.time || 0 };
    if (planned) {
      order.skill = skill;
      order.nativeKey = planned.key;
      order.kind = planned.kind;
      order.reason = planned.reason;
      order.urgent = planned.urgent;
      order.options = planned.options;
    }
    _controllerMoves.set(s, order);
    carryControllerMove(sq, battle, s, order);
    return order;
  }
  function carryControllerMoves(sq, battle) {
    var a = sq.members || [];
    for (var i = 0; i < a.length; i++) {
      var order = a[i] && _controllerMoves.get(a[i]);
      if (order && order.squad === sq) carryControllerMove(sq, battle, a[i], order);
    }
    settleControllerReleases(sq, battle);
  }
  /* Receipt-gated release. An ended controller order the man is still executing waits here, keyed
     by the man, until his adopted movement envelope moves past the one that carried it: the
     replacement or the release was heard. A replacement that commits first takes his fields, which
     ends the wait without a release. Nothing else drives him: this only delays the retirement. */
  var _pendingReleases = new WeakMap();
  function settleControllerRelease(s, battle) {
    var wait = s && _pendingReleases.get(s);
    if (!wait) return false;
    var order = wait.order;
    if (s._fireteamPublishKey !== order.key) {
      _pendingReleases.delete(s);
      return false;
    }
    var CR = root.BattleCommandReception,
      adopted =
        !s.dead &&
        !s.isPlayer &&
        s.squad === order.squad &&
        CR &&
        CR.movementEnabled &&
        CR.movementEnabled() &&
        CR.adoptedView &&
        CR.adoptedView(s, battle, 'movement', movementScope(s));
    if (adopted && adopted.envelopeId === wait.envelopeId) {
      /* Still waiting. A release he was out of reach of is presented again each Squad Command tick, as a
         live order is carried, so he hears it once a link exists (#902 Kit MIXED: an unreachable release
         was published once and never retried, leaving him on the ended order for the rest of the battle).
         A replacement in the air is not touched. */
      if (!_controllerMoves.get(s) && unreachableRelease(CR, s, battle, order))
        presentControllerRelease(CR, s, order.squad, battle, order);
      return false;
    }
    _pendingReleases.delete(s);
    return controllerMovementOwner('Meso controller movement release heard', function () {
      return retireControllerOrder(s, order);
    });
  }
  function unreachableRelease(CR, s, battle, order) {
    var rec = CR.peek && CR.peek(s, battle, 'movement', movementScope(s));
    return !!(rec && rec.unreachable && rec.data && rec.data.publishKey === 'release:' + order.key);
  }
  function settleControllerReleases(sq, battle) {
    var a = (sq && sq.members) || [];
    for (var i = 0; i < a.length; i++)
      if (a[i] && _pendingReleases.get(a[i])) settleControllerRelease(a[i], battle);
  }
  /* Tell the man his controller order is over. A live replacement is already the newer pending
     envelope and ends the old order on its own receipt, so no release goes out over it. */
  function publishControllerRelease(s, order, battle) {
    var CR = root.BattleCommandReception,
      sq = order.squad;
    if (
      !RECEIPT_RELEASE ||
      !battle ||
      !sq ||
      !s ||
      s.dead ||
      s.isPlayer ||
      s.squad !== sq ||
      order.standDown ||
      s._survivalMovementKey ||
      s._fireteamPublishKey !== order.key ||
      !(CR && CR.movementEnabled && CR.movementEnabled() && CR.adoptedView)
    )
      return false;
    var scope = movementScope(s),
      adopted = CR.adoptedView(s, battle, 'movement', scope);
    if (!adopted || adopted.envelopeId !== s._fireteamAdoptedEnvelope) return false;
    var live = _controllerMoves.get(s);
    if (!live || live.squad !== sq) presentControllerRelease(CR, s, sq, battle, order);
    _pendingReleases.set(s, { order: order, envelopeId: adopted.envelopeId });
    return true;
  }
  /* Present the release envelope. Unless it is already in the air, this publishes it; presenting the same
     signature again is how Command Reception retries a man who was out of reach, with the delivery clock
     starting now. */
  function presentControllerRelease(CR, s, sq, battle, order) {
    var scope = movementScope(s),
      key = 'release:' + order.key;
    if (pendingMovementKey(CR, s, battle, scope) === key) return false;
    CR.publish(sq, battle, 'movement', [s], {
      scope: scope,
      action: 'release',
      signature: key,
      reason: 'controller order released',
      spatial: false,
      reference: 'none',
      data: { publishKey: key, release: true, kind: 'release', missionVersion: missionVersion(sq) }
    });
    return true;
  }
  /* Anchor-stride replacement: keep the same controller action and order key, update the slot
     point, and let the normal Meso publication/adoption path carry it. The old adopted order stays
     live until the replacement is received. Returns false if the action/order no longer matches,
     so 13c can fall back to its finish/re-ask path. */
  function updateControllerMove(sq, battle, s, actionId, next) {
    var p = point(next),
      order = s && _controllerMoves.get(s);
    if (
      !sq ||
      !battle ||
      !s ||
      !p ||
      !order ||
      order.squad !== sq ||
      order.key !== 'controller:' + String(actionId) ||
      !s._movementResolver ||
      !s._movementResolver.order ||
      s._fireteamPublishKey !== order.key
    )
      return false;
    order.point = copy(p);
    /* carryControllerMove may decline the immediate write while the replacement is pending or the
       man is parked; the point is already updated and the normal carry path applies it on receipt
       or resume. Returning true keeps 13c from finishing/re-asking the action. */
    carryControllerMove(sq, battle, s, order);
    return true;
  }
  /* Clear the applied movement fields only when they belong to this order. Receipt contract: a
     pending replacement is not the applied order, so releasing it must not retire the adopted
     order the man is still executing. The adopted order ends only when its own key is released
     or its replacement is received. */
  function retireControllerOrder(s, order) {
    if (!s || !order) return false;
    var retired = false;
    if (s._survivalMovementKey === order.key) {
      s._survivalMovementKey = null;
      retired = true;
    }
    if (s._fireteamPublishKey === order.key) {
      s._fireteamDestination = null;
      s._fireteamPublishKey = null;
      s._fireteamAdoptedEnvelope = null;
      if (root.BattleMovementResolver) root.BattleMovementResolver.endOrder(s, order.proposal);
      retired = true;
    }
    return retired;
  }
  function endControllerMove(s, order, battle) {
    return controllerMovementOwner('Meso controller movement release', function () {
      if (ORDER_LIFETIME) {
        if (!s || !order) return true;
        if (_controllerMoves.get(s) === order) _controllerMoves.delete(s);
        if (!publishControllerRelease(s, order, battle)) retireControllerOrder(s, order);
        /* The action ended while parked. Its token-bearing stable hold must end with it;
           otherwise it holds the man forever. */
        if (order.standDown && root.BattleMovementResolver && root.BattleMovementResolver.resume)
          root.BattleMovementResolver.resume(s, order.key);
        return true;
      }
      if (s && _controllerMoves.get(s) === order) {
        _controllerMoves.delete(s);
        if (s._survivalMovementKey === order.key) s._survivalMovementKey = null;
        if (s._fireteamPublishKey === order.key) {
          s._fireteamDestination = null;
          s._fireteamPublishKey = null;
          s._fireteamAdoptedEnvelope = null;
        }
        if (root.BattleMovementResolver) root.BattleMovementResolver.endOrder(s, order.proposal);
      }
      if (order && order.standDown && root.BattleMovementResolver && root.BattleMovementResolver.resume)
        root.BattleMovementResolver.resume(s, order.key);
      return !s || _controllerMoves.get(s) !== order;
    });
  }
  /* R4: transient stand-down of the controller's personal movement. The action, adopted key and
     resolver order stay; only physical authority is parked. */
  function controllerStandDown(s, actionId, reason) {
    if (!STABLE_STAND_DOWN || !s) return false;
    var order = _controllerMoves.get(s);
    if (!order || order.key !== 'controller:' + String(actionId)) return false;
    if (order.standDown) return true;
    order.standDown = reason || true;
    var R = root.BattleMovementResolver;
    if (R && R.standDown) R.standDown(s, 'squad-stability', reason || 'stand-down', null, order.key);
    return true;
  }
  function controllerResume(s, actionId) {
    if (!STABLE_STAND_DOWN || !s) return false;
    var order = _controllerMoves.get(s);
    if (!order || order.key !== 'controller:' + String(actionId)) return false;
    if (!order.standDown) return true;
    order.standDown = null;
    var R = root.BattleMovementResolver;
    if (R && R.resume) R.resume(s, order.key);
    return true;
  }
  /* The selected controller chooses a team and direction. Meso alone leases a finite window;
     the resolver and Engagement ask this owner before retaining a role during retreat. */
  var _controllerBounds = new WeakMap();
  function boundRoster(sq) {
    return (sq.members || []).filter(function (s) {
      return s && !s.dead;
    });
  }
  function boundRosterKey(sq) {
    return boundRoster(sq)
      .map(function (s) {
        return String(s.id) + ':' + !!s.isPlayer + ':' + (+(s.eng && s.eng.possessionEpoch) || 0);
      })
      .join(',');
  }
  function boundMember(s, battle) {
    var E = root.BattleEngagement,
      P = root.BattleTacticalPositions;
    return (
      s &&
      !s.dead &&
      !s.isPlayer &&
      !s.incapacitated &&
      s.hp > 0 &&
      s.weapon &&
      !s.reloading &&
      !s.clearingStoppage &&
      !s.outOfAmmo &&
      !(s.suppressedUntil > battle.time) &&
      !(E && E.reacting(s)) &&
      !(s.eng && s.eng.urgentBound) &&
      !(P && P.current(s)) &&
      !s._survivalMovementKey &&
      !(root.BattleGrenades && root.BattleGrenades.pendingOf(s, battle)) &&
      !(root.BattleAmmunition && !root.BattleAmmunition.available(s))
    );
  }
  /* Where a forward controller window may open and stay open: an assault phase, a personal mover in a
     defence or an assault approach, or a controller flank or assault (13i, ?controllerAssault=0 off) that
     names its own team and goal. One rule for begin and for every later check. */
  function controllerBoundForward(sq, p) {
    var personal = !!(p.moverId || p.moverIds),
      X = root.BattleTacticalFlankAssault;
    return !!(
      ASSAULT_PHASES[sq.commandPhase] ||
      (personal && sq._macroMission.action === 'defend' && sq._macroMission.point) ||
      (personal && sq.commandPhase === 'approach' && sq._macroMission.action === 'assault') ||
      (personal && X && X.on && X.goal(sq))
    );
  }
  function currentControllerBound(sq, battle) {
    var h = sq && _controllerBounds.get(sq);
    if (!h) return null;
    var TC = root.BattleTacticalController,
      A = root.SquadAI,
      leader = sq && A.leaderOf(sq),
      back = sq && (sq.state === 'retreat' || sq.commandPhase === 'retreat');
    if (
      !h ||
      h.battle !== battle ||
      !TC ||
      !TC.controls(battle, sq) ||
      L.get(sq, 'bound') !== h.lease ||
      !L.holds(sq, 'bound', battle.time) ||
      h.mission !== sq._macroMission ||
      h.version !== missionVersion(sq) ||
      !sq._macroMission ||
      sq._macroMission.status !== 'executing' ||
      h.scene !== battle.scene ||
      h.navigationVersion !== (root.BattleNavigation && root.BattleNavigation.version) ||
      h.roster !== boundRosterKey(sq) ||
      h.leader !== leader ||
      !leader ||
      leader.dead ||
      leader.isPlayer ||
      boundRoster(sq).length < 4 ||
      !sq.inContact ||
      !!back !== (h.direction === 'back') ||
      (back ? A.isExtractionToHome(sq) : !controllerBoundForward(sq, h))
    )
      return null;
    /* A confirmed live shot arms the bounded movement window. Do not cancel
       an underway physical hop every 3s solely because the supporter's rifle
       cycles; loss of all physically capable supporters still interrupts. */
    if (h.armed && (h.moverId || h.moverIds)) {
      if (
        !h.holders.some(function (s) {
          return s && !s.dead && !s.incapacitated && s.hp > 0 && s.weapon && !s.outOfAmmo;
        })
      )
        return null;
    } else if (h.armed && controllerBoundSupport(h, battle) < 2) return null;
    return h;
  }
  function controllerBoundSupport(h, battle, without) {
    var E = root.BattleEngagement,
      M = root.BattleAmmunition;
    return h.holders.filter(function (s) {
      if (without && s === without) return false;
      var shot = M && M.shotEvidence && M.shotEvidence(s, battle);
      return (
        (!h.coverTeam || teamKeyFor(s) === h.coverTeam) &&
        (h.moverId || h.moverIds
          ? !!(s && !s.dead && !s.incapacitated && s.hp > 0 && s.weapon && !s.outOfAmmo)
          : boundMember(s, battle)) &&
        (h.moverId || h.moverIds
          ? E.supportDischarged(s, battle, h.lease.since - 3)
          : E.supportReady(s, battle) &&
            shot &&
            shot.at >= h.lease.since &&
            battle.time >= shot.at &&
            battle.time - shot.at <= BOUND_DURATION)
      );
    }).length;
  }
  function controllerBoundNeed(h) {
    return h.supportRelocation ? 2 : h.moverId || h.moverIds ? 1 : 2;
  }
  /* #879 3e: a holder is spare when the lease has armed and the support it arms on stays met without him (Kit: before
     arming nobody is spare, so the base of fire forms first). Read only; Engagement asks it so that a spare
     base-of-fire man may take cover near him (?coverHolders=0 never asks). */
  function controllerBoundSpare(s, battle) {
    var h = s && currentControllerBound(s.squad, battle);
    return !!(
      h &&
      h.armed === true &&
      h.holders.indexOf(s) >= 0 &&
      controllerBoundSupport(h, battle, s) >= controllerBoundNeed(h)
    );
  }
  function controllerBoundArm(sq, battle) {
    var h = currentControllerBound(sq, battle);
    if (!h || controllerBoundSupport(h, battle) < controllerBoundNeed(h)) return false;
    h.armed = true;
    return true;
  }
  /* A gunner or squad leader may displace only after a pair of forward
     riflemen has physically moved ahead and recently fired independently.
     The squad must keep its ordinary Meso lease and owner receipts. */
  function forwardSupportForRelocation(sq, battle, man) {
    var A = root.SquadAI,
      E = root.BattleEngagement,
      legs = sq.route || [],
      goal = (sq._macroMission && sq._macroMission.point) || legs[legs.length - 1];
    if (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.z)) return [];
    var remaining = Math.hypot(man.root.position.x - goal.x, man.root.position.z - goal.z);
    return boundRoster(sq).filter(function (s) {
      return (
        s !== man &&
        s !== A.leaderOf(sq) &&
        !A.isMachineGun(s) &&
        boundMember(s, battle) &&
        Math.hypot(s.root.position.x - goal.x, s.root.position.z - goal.z) <= remaining - 24 &&
        Math.hypot(s.root.position.x - man.root.position.x, s.root.position.z - man.root.position.z) >= 20 &&
        E.supportDischarged(s, battle, battle.time - 3)
      );
    });
  }
  function controllerBoundBegin(sq, battle, params) {
    var A = root.SquadAI,
      TC = root.BattleTacticalController,
      back = sq && (sq.state === 'retreat' || sq.commandPhase === 'retreat'),
      leader = sq && A.leaderOf(sq),
      a = sq && boundRoster(sq),
      C = root.BattleCoverPositions,
      special = params.supportRelocation === true,
      supportMan =
        special &&
        a &&
        a.find(function (s) {
          return String(s.id) === params.moverId;
        });
    if (
      !TC ||
      !TC.controls(battle, sq) ||
      !a ||
      a.length < 4 ||
      a.length > 32 ||
      !leader ||
      leader.dead ||
      leader.isPlayer ||
      !sq.inContact ||
      !sq._macroMission ||
      sq._macroMission.status !== 'executing' ||
      !!back !== (params.direction === 'back') ||
      (back ? A.isExtractionToHome(sq) : !controllerBoundForward(sq, params)) ||
      ['alpha', 'bravo', 'charlie'].indexOf(params.team) < 0 ||
      currentControllerBound(sq, battle) ||
      !C ||
      !C.boundThreats ||
      !C.boundThreats(leader, battle).length ||
      (special &&
        (back ||
          !params.moverId ||
          params.moverIds ||
          !supportMan ||
          !(supportMan === leader || A.isMachineGun(supportMan)) ||
          !boundMember(supportMan, battle) ||
          forwardSupportForRelocation(sq, battle, supportMan).length < 2))
    )
      return null;
    /* Optional flexible selection: Meso still validates the exact live actor and
       owns the sole bound lease. Legacy team requests retain their old semantics. */
    var movers = a.filter(function (s) {
      return (
        (params.moverIds
          ? params.moverIds.indexOf(String(s.id)) >= 0
          : params.moverId
            ? String(s.id) === params.moverId
            : teamKeyFor(s) === params.team) &&
        (special ? s === supportMan : !A.isMachineGun(s)) &&
        boundMember(s, battle)
      );
    });
    var holders = a.filter(function (s) {
      return (
        movers.indexOf(s) < 0 &&
        (params.moverId || params.moverIds
          ? !!(s && !s.dead && !s.incapacitated && s.hp > 0 && s.weapon && !s.outOfAmmo)
          : boundMember(s, battle))
      );
    });
    if (params.moverId && (movers.length !== 1 || (!special && teamKeyFor(movers[0]) !== params.team)))
      return null;
    if (
      params.moverIds &&
      (movers.length !== params.moverIds.length ||
        !movers.some(function (s) {
          return teamKeyFor(s) === params.team;
        }))
    )
      return null;
    if (
      movers.length < (params.moverId || params.moverIds ? 1 : 2) ||
      holders.length < (params.moverIds ? 2 : params.moverId ? 1 : 2)
    )
      return null;
    var lease = L.grant(
      sq,
      'bound',
      'squad-leader',
      battle.time,
      params.moverId || params.moverIds ? Infinity : battle.time + BOUND_CYCLE + BOUND_DURATION,
      'controller covered ' + params.direction,
      params.moverId || params.moverIds
        ? 'last physical arrival/check-in or genuine interruption (never timeout)'
        : 'physical arrival, support lost, interruption or finite window expiry',
      { team: params.team, back: !!back, controller: true }
    );
    var h = {
      battle: battle,
      squad: sq,
      direction: params.direction,
      team: params.team,
      coverTeam: params.coverTeam,
      supportRelocation: special,
      moverId: params.moverId || null,
      moverIds: params.moverIds ? params.moverIds.slice() : null,
      mission: sq._macroMission,
      version: missionVersion(sq),
      scene: battle.scene,
      navigationVersion: root.BattleNavigation && root.BattleNavigation.version,
      roster: boundRosterKey(sq),
      leader: leader,
      lease: lease,
      movers: movers,
      holders: holders
    };
    _controllerBounds.set(sq, h);
    return h;
  }
  /* Native arrivals return individual movers to the authorized support pool.
     An incapacitated mover is removed without being counted as a shooter. */
  function controllerBoundResolveMover(sq, battle, man) {
    var h = currentControllerBound(sq, battle);
    if (!h || !h.moverIds || h.movers.indexOf(man) < 0) return false;
    h.movers.splice(h.movers.indexOf(man), 1);
    h.moverIds = h.movers.map(function (s) {
      return String(s.id);
    });
    if (
      man &&
      !man.dead &&
      !man.isPlayer &&
      !man.incapacitated &&
      man.hp > 0 &&
      man.weapon &&
      !man.outOfAmmo &&
      h.holders.indexOf(man) < 0
    )
      h.holders.push(man);
    return true;
  }
  /* A freed movement slot can be adopted only with two capable supporters
     still available and an actual recent supporting shot, not a fabricated
     receipt or a renewed squad timer. */
  function controllerBoundEnroll(sq, battle, man) {
    var h = currentControllerBound(sq, battle),
      A = root.SquadAI,
      E = root.BattleEngagement;
    if (
      !h ||
      !h.armed ||
      !h.moverIds ||
      h.movers.length >= 3 ||
      !man ||
      A.isMachineGun(man) ||
      !boundMember(man, battle)
    )
      return false;
    var index = h.holders.indexOf(man);
    if (index < 0) return false;
    var remaining = h.holders.filter(function (s) {
      return s !== man && !s.dead && !s.incapacitated && s.hp > 0 && s.weapon && !s.outOfAmmo;
    });
    if (
      remaining.length < 2 ||
      !remaining.some(function (s) {
        return E.supportDischarged(s, battle, h.lease.since);
      })
    )
      return false;
    h.holders.splice(index, 1);
    h.movers.push(man);
    h.moverIds.push(String(man.id));
    return true;
  }
  function controllerBoundEnd(sq, battle, h) {
    if (_controllerBounds.get(sq) === h) _controllerBounds.delete(sq);
    if (L.get(sq, 'bound') === h.lease) L.end(sq, 'bound', battle.time, 'controller:ended');
    return _controllerBounds.get(sq) !== h;
  }
  function controllerBoundRole(s, battle) {
    var h = s && currentControllerBound(s.squad, battle);
    if (!h) return null;
    if (h.movers.indexOf(s) >= 0) return boundMember(s, battle) ? 'move' : null;
    if (h.holders.indexOf(s) >= 0)
      return h.moverId || h.moverIds
        ? s && !s.dead && !s.incapacitated && s.hp > 0 && s.weapon && !s.outOfAmmo
          ? 'cover'
          : null
        : boundMember(s, battle)
          ? 'cover'
          : null;
    return null;
  }

  function teamKeyFor(s) {
    var i = +s.slotIndex || 0;
    if (i <= 1) return 'command';
    if (i === 2 || i === 4 || i === 5) return 'alpha';
    if (i === 3 || i === 6 || i === 7) return 'bravo';
    /* A re-formed squad can carry more than ten men: the extras are dealt round the three fireteams. */
    if (i >= 10) return ['alpha', 'bravo', 'charlie'][(i - 10) % 3];
    return 'charlie';
  }
  function syncTasks(sq, plan) {
    var tasks = (plan && plan.tasks) || null,
      a = (sq && sq.members) || [];
    for (var i = 0; i < a.length; i++) {
      var s = a[i],
        key = s._fireteamKey || teamKeyFor(s);
      s._engagementTask = tasks && key ? tasks[key] || null : null;
      s._engagementPlanSerial = plan ? plan.serial : null;
    }
    sq._engagementTasks = tasks ? JSON.parse(JSON.stringify(tasks)) : null;
  }
  function planSnapshot(p) {
    return p
      ? {
          serial: p.serial,
          status: p.status,
          phase: p.phase,
          targetObjective: p.targetObjective,
          objective: copy(p.objective),
          createdAt: p.createdAt,
          activatedAt: p.activatedAt,
          lastContactAt: p.lastContactAt,
          tasks: p.tasks
        }
      : null;
  }
  function closePlan(sim, sq, reason) {
    var p = sq && sq._engagementPlan;
    if (!p) return false;
    sq._lastEngagementPlan = planSnapshot(p);
    sq._lastEngagementPlan.closedAt = sim.time;
    sq._lastEngagementPlan.closeReason = reason || 'closed';
    L.end(sq, 'tactical-plan', sim.time, reason || 'closed');
    sq._engagementPlan = null;
    sq._stablePlan = null;
    syncTasks(sq, null);
    return true;
  }
  function missionVersion(sq) {
    return sq && sq._macroMission ? +sq._macroMission.version || 0 : 0;
  }
  /* A doctrine hold/support/regroup is a bounded commitment, not a new objective. When the Squad Leader's
   plan for it ends (lease or contact closes) the Squad Leader reports back once instead of the General
   re-evaluating doctrine on a timer. */
  var REVIEW_ACTIONS = { hold: 1, support: 1, regroup: 1 },
    /* The covered maneuver found no hop for a bounded time (13e): an assault squad may then be re-tasked too. */
    NO_HOP_WHY = 'stall-released:no-hop';
  function requestReview(sim, sq, why) {
    var m = sq && sq._macroMission;
    if (!m || !(REVIEW_ACTIONS[m.action] || (m.action === 'assault' && why === NO_HOP_WHY))) return;
    var r = sq._macroMissionRequest;
    if (r && r.missionVersion === m.version) return;
    sq._macroMissionRequest = {
      missionVersion: m.version,
      reason: 'doctrine-review',
      why: why,
      at: sim.time
    };
    telemetry(sim, 'decision-captain-request', {
      faction: sq.faction,
      squad: sq.id,
      version: m.version,
      reason: 'doctrine-review',
      why: why
    });
  }

  /* Cohesion is directional. A lagging man may be temporarily excluded so nine men do not march
   backwards to fetch one casualty-delayed rifleman. A man who ran AHEAD is never an ignorable
   straggler: he expands the core, forcing the Squad Leader to restore cohesion instead of allowing two
   scouts to sprint into the next fight alone. Lateral outliers are also non-trimmable. */
  function cohesionAssessment(sq, limit) {
    var m = commanded(sq),
      n = m.length;
    if (!n)
      return {
        center: copy(sq.rally) || { x: 0, z: 0 },
        rawSpread: 0,
        coreSpread: 0,
        stragglers: [],
        outrunners: [],
        members: [],
        dispersed: false,
        allowed: 0
      };
    var xs = [],
      zs = [],
      i;
    for (i = 0; i < n; i++) {
      xs.push(+m[i].root.position.x || 0);
      zs.push(+m[i].root.position.z || 0);
    }
    var med = { x: median(xs), z: median(zs) },
      /* Scale the trim allowance with squad size so a merged 4-man squad is not paralyzed
         by one stuck straggler. Cap at 2 (the original ceiling) so large squads do not
         over-trim and produce a degenerate small core. */
      allowed = Math.max(0, Math.min(2, Math.floor(n / 4))),
      far = [],
      lagging = [],
      blocking = [],
      f = commandForward(sq);
    for (i = 0; i < n; i++) {
      var p = m[i].root.position,
        d = dist(p, med);
      if (d <= limit) continue;
      var along = ((+p.x || 0) - med.x) * f.x + ((+p.z || 0) - med.z) * f.z,
        row = { s: m[i], d: d, along: along };
      far.push(row);
      if (along < -Math.max(2, limit * 0.1)) lagging.push(row);
      else blocking.push(row);
    }
    lagging.sort(function (a, b) {
      return b.d - a.d;
    });
    var trim = lagging.slice(0, Math.min(allowed, lagging.length)),
      ids = {};
    for (i = 0; i < trim.length; i++) ids[String(trim[i].s.id)] = 1;
    var core = m.filter(function (s) {
        return !ids[String(s.id)];
      }),
      cx = 0,
      cz = 0;
    for (i = 0; i < core.length; i++) {
      cx += +core[i].root.position.x || 0;
      cz += +core[i].root.position.z || 0;
    }
    var center = { x: cx / Math.max(1, core.length), z: cz / Math.max(1, core.length) },
      coreSpread = 0;
    for (i = 0; i < core.length; i++) coreSpread = Math.max(coreSpread, dist(core[i].root.position, center));
    var all = {
        x:
          xs.reduce(function (a, b) {
            return a + b;
          }, 0) / n,
        z:
          zs.reduce(function (a, b) {
            return a + b;
          }, 0) / n
      },
      raw = 0;
    for (i = 0; i < n; i++) raw = Math.max(raw, dist(m[i].root.position, all));
    return {
      center: center,
      rawSpread: raw,
      coreSpread: coreSpread,
      stragglers: trim.map(function (x) {
        return String(x.s.id);
      }),
      outrunners: blocking.map(function (x) {
        return String(x.s.id);
      }),
      members: trim.map(function (x) {
        return x.s;
      }),
      dispersed: blocking.length > 0 || lagging.length > allowed || coreSpread > limit,
      allowed: allowed
    };
  }
  /* Buddy-pairs functions are extracted to 15b-squad-leader-buddy-pairs.js.
     The factory is called after teamKeyFor, point, dist, telemetry, and the
     BUDDY_PAIRS_ON/BUDDY_TUNING declarations are in scope. */
  var _bp = root._squadLeaderBuddyPairs
    ? root._squadLeaderBuddyPairs({
        root: root,
        telemetry: telemetry,
        dist: dist,
        point: point,
        teamKeyFor: teamKeyFor,
        BUDDY_PAIRS_ON: BUDDY_PAIRS_ON,
        BUDDY_TUNING: BUDDY_TUNING
      })
    : null;
  var aliveTeam = _bp
      ? _bp.aliveTeam
      : function () {
          return [];
        },
    buddyStats = _bp
      ? _bp.buddyStats
      : function () {
          return null;
        },
    buddyIncReason = _bp ? _bp.buddyIncReason : function () {},
    buddyHistory = _bp ? _bp.buddyHistory : function () {},
    buddyBrokenState = _bp
      ? _bp.buddyBrokenState
      : function () {
          return false;
        },
    buddyTransition = _bp ? _bp.buddyTransition : function () {},
    buddyMember = _bp
      ? _bp.buddyMember
      : function () {
          return null;
        },
    buddyTaskKey = _bp
      ? _bp.buddyTaskKey
      : function () {
          return '';
        },
    buddyPairId = _bp
      ? _bp.buddyPairId
      : function () {
          return '';
        },
    buddyRetireReason = _bp
      ? _bp.buddyRetireReason
      : function () {
          return 'roster-changed';
        },
    syncBuddyPairs = _bp
      ? _bp.syncBuddyPairs
      : function () {
          return null;
        },
    buddyIncompatible = _bp
      ? _bp.buddyIncompatible
      : function () {
          return null;
        },
    buddyStillBroken = _bp
      ? _bp.buddyStillBroken
      : function () {
          return false;
        },
    buddyRecover = _bp ? _bp.buddyRecover : function () {},
    updateBuddyPairState = _bp ? _bp.updateBuddyPairState : function () {},
    updateBuddyPairs = _bp
      ? _bp.updateBuddyPairs
      : function () {
          return null;
        },
    buddyBoundPreview = _bp
      ? _bp.buddyBoundPreview
      : function () {
          return { movers: [], cooperation: [] };
        },
    commitBuddyCooperation = _bp ? _bp.commitBuddyCooperation : function () {},
    buddySnapshot = _bp
      ? _bp.buddySnapshot
      : function () {
          return null;
        },
    buddyTelemetry = _bp
      ? _bp.buddyTelemetry
      : function () {
          return null;
        };
  /* Formation + forward-line functions are extracted to 15g-squad-leader-formation.js.
     The factory is called right after the buddy-pairs re-attach so aliveTeam (spawn
     placement) is in scope. The returned functions are attached as closure variables so
     all callers (cohesion, the anchor advance, fireteam publishing, the public API
     export) see the same functions as before. */
  var _fm = root._squadLeaderFormation
    ? root._squadLeaderFormation({
        root: root,
        alive: alive,
        teamKeyFor: teamKeyFor,
        aliveTeam: aliveTeam,
        FOLLOW_LAG: FOLLOW_LAG
      })
    : null;
  var commandForward = _fm
      ? _fm.commandForward
      : function () {
          return { x: 0, z: 0 };
        },
    forwardMajority = _fm
      ? _fm.forwardMajority
      : function () {
          return null;
        },
    publishForwardLine = _fm ? _fm.publishForwardLine : function () {},
    teamFrame = _fm
      ? _fm.teamFrame
      : function () {
          return { x: 0, z: 0 };
        },
    desiredAnchor = _fm
      ? _fm.desiredAnchor
      : function () {
          return null;
        },
    forward = _fm
      ? _fm.forward
      : function () {
          return { x: 0, z: 0 };
        },
    teamSlot = _fm
      ? _fm.teamSlot
      : function () {
          return null;
        },
    spawnForward = _fm
      ? _fm.spawnForward
      : function () {
          return { x: 0, z: 0 };
        },
    placeAtSlots = _fm ? _fm.placeAtSlots : function () {},
    placeForce = _fm ? _fm.placeForce : function () {},
    followTeamForward = _fm ? _fm.followTeamForward : function () {};
  /* Cohesion + regroup functions are extracted to 15m-squad-leader-cohesion-regroup.js.
     cohesionAssessment stays here: it is a hoisted declaration consumed by the
     reconstitution factory ctx above (15k) and exported as
     BattleRegroupHysteresis.assessment. The factory is called after the retreat-anchor
     and formation re-attaches (updateCohesion publishes through publishAnchor and scores
     men along commandForward/forwardMajority). The returned functions are attached as
     closure variables so commanderTick and the public API export see the same functions
     as before. */
  var _cg = root._squadLeaderCohesionRegroup
    ? root._squadLeaderCohesionRegroup({
        root: root,
        telemetry: telemetry,
        dist: dist,
        copy: copy,
        commanded: commanded,
        alive: alive,
        leaderAlive: leaderAlive,
        cfg: cfg,
        missionVersion: missionVersion,
        averageMembers: averageMembers,
        cohesionAssessment: cohesionAssessment,
        leaderlessActive: leaderlessActive,
        commandForward: commandForward,
        forwardMajority: forwardMajority,
        publishAnchor: publishAnchor,
        transitionPhase: transitionPhase,
        REGROUP_ENTER: REGROUP_ENTER,
        REGROUP_RELEASE: REGROUP_RELEASE,
        REGROUP_MIN: REGROUP_MIN,
        REGROUP_ESCALATION_SECS: REGROUP_ESCALATION_SECS,
        REENTRY: REENTRY,
        STRAGGLER_BYPASS: STRAGGLER_BYPASS
      })
    : null;
  var cohesionState = _cg
      ? _cg.cohesionState
      : function () {
          return {};
        },
    markCatchup = _cg ? _cg.markCatchup : function () {},
    endRegroup = _cg
      ? _cg.endRegroup
      : function () {
          return false;
        },
    updateCohesion = _cg ? _cg.updateCohesion : function () {};
  function averageMembers(m) {
    var x = 0,
      z = 0,
      n = 0;
    for (var i = 0; i < m.length; i++)
      if (m[i].root) {
        x += +m[i].root.position.x || 0;
        z += +m[i].root.position.z || 0;
        n++;
      }
    return n ? { x: x / n, z: z / n } : null;
  }
  function start(sim) {
    reset(sim);
    placeForce(sim);
  }

  function executionBlocked(s, battle) {
    var O = root.BattleExecutionOutcome;
    return !!(EXEC_REPORT_ON && O && O.blockedForBrief(s, battle) && movementExecutionCurrent(s, battle));
  }
  function movementUnreachable(s, battle) {
    /* Read the common version-bound execution contract, not a second hand-written blocked definition. */
    var O = root.BattleExecutionOutcome,
      outcome = UNREACHABLE_ANCHOR_ON && O && O.man(s, battle);
    return !!(outcome && outcome.current && outcome.state === 'pending' && outcome.why === 'undeliverable');
  }
  function orderCanAdvance(sq, battle) {
    var living = commanded(sq),
      arrived = 0,
      blocked = 0,
      unreachable = 0;
    if (!living.length) return true;
    for (var i = 0; i < living.length; i++) {
      var s = living[i];
      /* Men who cannot receive this brief cannot acknowledge it. The outcome is distinct from
         a physically terminal blocked order, which the General may need to reconsider. */
      if (movementUnreachable(s, battle)) {
        unreachable++;
        continue;
      }
      /* Arrival acknowledges the latest issued movement, not a previous destination
         that the man still holds while hearing its replacement. Otherwise the same
         old arrival advances another stride on every command tick during reception. */
      if (!movementExecutionCurrent(s, battle)) continue;
      if (s.orderDestination && dist(s.root.position, s.orderDestination) <= ORDER_ARRIVAL_RADIUS) arrived++;
      else if (executionBlocked(s, battle)) blocked++;
    }
    /* A reachable recipient still processing an order remains owed. No able men means no phantom stride. */
    var owed = living.length - blocked - unreachable;
    return owed > 0 && arrived / owed >= ORDER_COHESION;
  }
  /* The General is told once per brief when most of the squad cannot carry the order out. The request
     rides the existing Squad Leader to General channel (`_macroMissionRequest`, bound to the brief's
     version, so a report about a replaced brief never wakes its successor); the once-only mark lives on
     the Squad Leader's own execution record, which a new brief replaces. */
  function reportBlockedExecution(sim, sq) {
    var m = sq._macroMission,
      ex = sq._missionExecution;
    if (!EXEC_REPORT_ON || !m || !ex || ex.mission !== m || ex.blockedReported) return;
    if (m.status !== 'issued' && m.status !== 'executing') return;
    /* A brief the General issued in answer to this report is its one reassessment: men still blocked under it are
       a physical problem the objective did not cure, and asking again would only swap objectives. */
    if (m.reason === 'execution-blocked') return;
    var r = sq._macroMissionRequest;
    if (r && r.missionVersion === m.version) return;
    var men = commanded(sq),
      n = 0;
    for (var i = 0; i < men.length; i++) if (executionBlocked(men[i], sim)) n++;
    if (!n || n * 2 <= men.length) return;
    ex.blockedReported = true;
    sq._macroMissionRequest = {
      missionVersion: m.version,
      reason: 'execution-blocked',
      why: n + ' of ' + men.length + ' men physically blocked',
      at: sim.time
    };
    telemetry(sim, 'decision-captain-request', {
      faction: sq.faction,
      squad: sq.id,
      version: m.version,
      reason: 'execution-blocked',
      why: sq._macroMissionRequest.why
    });
  }

  /* Scouts-forward functions are extracted to 15c-squad-leader-scouts-forward.js.
     The factory is called after the tactical-plan and buddy-pairs functions are in scope. */
  var _sf = root._squadLeaderScoutsForward
    ? root._squadLeaderScoutsForward({
        root: root,
        telemetry: telemetry,
        dist: dist,
        point: point,
        copy: copy,
        commanded: commanded,
        localReconAllowed: function (sq, sim) {
          var task = _lp && _lp.update(sim, sq);
          return !(_lp && _lp.on) || !!(task && task.reconAllowed);
        },
        average: average,
        leaderAlive: leaderAlive,
        teamKeyFor: teamKeyFor,
        publishPersonalMovement: publishPersonalMovement,
        movementExecutionCurrent: movementExecutionCurrent,
        publishStats: publishStats,
        ORDER_PUBLISH_EPS: ORDER_PUBLISH_EPS,
        syncTasks: syncTasks,
        missionVersion: missionVersion,
        buddyMember: buddyMember,
        updateBuddyPairs: updateBuddyPairs,
        BUDDY_PAIRS_ON: BUDDY_PAIRS_ON,
        SCOUTS_FORWARD_ON: SCOUTS_FORWARD_ON,
        RECON_TUNING: RECON_TUNING,
        RECON_PHASES: RECON_PHASES,
        RECON_LEDGER_ON: RECON_LEDGER_ON
      })
    : null;
  var reconStats = _sf
      ? _sf.reconStats
      : function () {
          return null;
        },
    reconInc = _sf ? _sf.reconInc : function () {},
    reconDistance = _sf
      ? _sf.reconDistance
      : function () {
          return 0;
        },
    reconTelemetry = _sf
      ? _sf.reconTelemetry
      : function () {
          return null;
        },
    leaderPictureAdequate = _sf
      ? _sf.leaderPictureAdequate
      : function () {
          return false;
        },
    reconScreen = _sf
      ? _sf.reconScreen
      : function () {
          return null;
        },
    reconSignature = _sf
      ? _sf.reconSignature
      : function () {
          return '';
        },
    reconCandidate = _sf
      ? _sf.reconCandidate
      : function () {
          return null;
        },
    reconEligible = _sf
      ? _sf.reconEligible
      : function () {
          return false;
        },
    selectReconScouts = _sf
      ? _sf.selectReconScouts
      : function () {
          return null;
        },
    syncReconTasks = _sf ? _sf.syncReconTasks : function () {},
    startRecon = _sf ? _sf.startRecon : function () {},
    updateReconDistance = _sf ? _sf.updateReconDistance : function () {},
    scoutDirectContact = _sf ? _sf.scoutDirectContact : function () {},
    startReconReportWatch = _sf ? _sf.startReconReportWatch : function () {},
    updateReconReportWatch = _sf ? _sf.updateReconReportWatch : function () {},
    endRecon = _sf ? _sf.endRecon : function () {},
    updateRecon = _sf ? _sf.updateRecon : function () {},
    publishReconOrders = _sf
      ? _sf.publishReconOrders
      : function () {
          return false;
        };
  /* Fireteam publishing functions are extracted to 15h-squad-leader-fireteams.js.
     The factory is called right after the scouts-forward re-attach (publishReconOrders)
     so every dependency is in scope. The returned functions are attached as closure
     variables so the squadCommand slot and the public API export see the same functions
     as before. */
  var _ft = root._squadLeaderFireteams
    ? root._squadLeaderFireteams({
        root: root,
        point: point,
        dist: dist,
        copy: copy,
        aliveTeam: aliveTeam,
        averageMembers: averageMembers,
        signature: signature,
        cfg: cfg,
        publishStats: publishStats,
        publishPersonalMovement: publishPersonalMovement,
        movementExecutionCurrent: movementExecutionCurrent,
        executionBlocked: executionBlocked,
        DEFENSIVE: DEFENSIVE,
        REGROUP_RELEASE: REGROUP_RELEASE,
        TEAM_LEASE: TEAM_LEASE,
        ORDER_PUBLISH_EPS: ORDER_PUBLISH_EPS,
        BUDDY_PAIRS_ON: BUDDY_PAIRS_ON,
        updateBuddyPairs: updateBuddyPairs,
        publishReconOrders: publishReconOrders,
        leaderlessActive: leaderlessActive,
        desiredAnchor: desiredAnchor,
        teamSlot: teamSlot,
        forward: forward,
        followTeamForward: followTeamForward,
        localPlan: function () {
          return _lp;
        }
      })
    : null;
  var holdPost = _ft
      ? _ft.holdPost
      : function () {
          return null;
        },
    fireteamSignature = _ft
      ? _ft.fireteamSignature
      : function () {
          return '';
        },
    updateFireteams = _ft ? _ft.updateFireteams : function () {};

  /* The legacy SquadAI issueOrders() both advanced the Squad Leader's anchor AND published an individual
   formation point for every soldier every squad tick. M3C keeps the useful anchor cadence here and
   deletes that redundant individual producer entirely: only committed fireteam slots publish Meso
   locomotion. */
  /* Clearing the last contact (`?alertAdvance=0` is the old hold). Once a squad has seen the enemy its alerted men
     hold their sector until the engagement is won, lost or the contact is gone, and the anchor is held while the
     squad is in contact. Nothing moved them on when the enemy simply dropped out of sight: a hold-fire preparation
     on a contact nobody could see, or a suppressor firing on a remembered position, kept them in their cover for as
     long as the picture lasted. When nobody in the squad has seen anyone or been shot at for CLEAR_AFTER seconds
     and the squad still holds its own (first-hand) picture of the enemy, the Squad Leader orders it to move up on
     the last place the enemy was seen (`sq.clearContact`): the anchor advances on that point instead of the
     objective, and Engagement lets an alerted man who is not suppressing follow his order, crouched and watching
     it. Fire control is opened (a hold-fire order still waiting, or none) and stays open while the order stands,
     so the man who finds the enemy again shoots instead of the squad going prone for a new volley. The order ends
     when anyone sees an enemy or is shot at (the fight resumes), when the squad has reached the point (cleared),
     after CLEAR_MAX seconds, in a holding phase, in retreat or when the battle is over; a newer first-hand
     sighting moves the point. */
  var ALERT_ADVANCE = !(
    typeof location !== 'undefined' && /[?&]alertAdvance=(?:0|off|false)\b/.test(location.search || '')
  );
  var CLEAR_AFTER = 6;
  var CLEAR_MAX = 90;
  var CLEAR_ARRIVED = 4;
  var CLEAR_HOLD_PHASES = {
    regroup: 1,
    'support-hold': 1,
    hold: 1,
    reserve: 1,
    defend: 1,
    'corner-check': 1
  };
  /* Clear-contact functions are extracted to 15i-squad-leader-clear-contact.js.
     The factory is called after the flags, constants and the fire-control re-attach are
     in scope. The returned functions are attached as closure variables so the anchor
     advance and the fire-and-movement selector see the same functions as before. */
  var _cc = root._squadLeaderClearContact
    ? root._squadLeaderClearContact({
        root: root,
        telemetry: telemetry,
        dist: dist,
        orderCanAdvance: orderCanAdvance,
        setFireControl: setFireControl,
        ALERT_ADVANCE: ALERT_ADVANCE,
        CLEAR_AFTER: CLEAR_AFTER,
        CLEAR_MAX: CLEAR_MAX,
        CLEAR_ARRIVED: CLEAR_ARRIVED,
        CLEAR_HOLD_PHASES: CLEAR_HOLD_PHASES,
        FIRE_CONTROL_ON: FIRE_CONTROL_ON
      })
    : null;
  var endClearContact = _cc ? _cc.endClearContact : function () {},
    updateClearContact = _cc ? _cc.updateClearContact : function () {};
  /* Mission-execution functions are extracted to 15l-squad-leader-mission-execution.js.
     The factory is called after the scouts-forward re-attach (reconCandidate, startRecon,
     endRecon) so every dependency is in scope. The returned functions are attached as
     closure variables so the commander tick and the public API export see the same
     functions as before. */
  function resumeTransportFormation(sq, pos) {
    // Carrier travel invalidates the old formation frame. Meso owns the new
    // anchor and personal orders; Reception must deliver those orders normally.
    publishAnchor(sq, pos);
    sq._fireteamOrders = {};
    sq._orderGoal = null;
  }
  var _me = root._squadLeaderMissionExecution
    ? root._squadLeaderMissionExecution({
        root: root,
        telemetry: telemetry,
        dist: dist,
        copy: copy,
        alive: alive,
        average: average,
        cfg: cfg,
        leaderAlive: leaderAlive,
        leaderlessActive: leaderlessActive,
        missionVersion: missionVersion,
        setPhase: setPhase,
        closePlan: closePlan,
        resumeTransportFormation: resumeTransportFormation,
        reconCandidate: reconCandidate,
        startRecon: startRecon,
        endRecon: endRecon,
        RECON_LEDGER_ON: RECON_LEDGER_ON,
        ROUTE_TRANSITION_ON: ROUTE_TRANSITION_ON,
        localPlan: function () {
          return _lp;
        },
        URBAN_ARRIVAL_COHESION: URBAN_ARRIVAL_COHESION
      })
    : null;
  var inTown = _me
      ? _me.inTown
      : function () {
          return false;
        },
    missionLegs = _me
      ? _me.missionLegs
      : function () {
          return [];
        },
    assaultCommitted = _me
      ? _me.assaultCommitted
      : function () {
          return false;
        },
    objectivePhase = _me
      ? _me.objectivePhase
      : function () {
          return 'assault';
        },
    executeMission = _me ? _me.executeMission : function () {};
  function advanceSquadAnchor(sq, battle, goalOverride) {
    var anchor = sq.orderAnchor || publishAnchor(sq, sq.rally);
    if (sq.state === 'retreat') {
      if (root.SquadAI.isExtractionToHome(sq)) {
        /* A tiny remnant is no longer maneuvering as a formation. The immutable extraction base is
           the sole Squad Leader anchor until Macro legitimately reconstitutes it; a prepared defender's
           tactical `home` may be a sector fallback and must not strand the remnant in the field. */
        var extraction = root.SquadAI.extractionHome ? root.SquadAI.extractionHome(sq) : sq.home;
        if (L.get(sq, 'retreat-anchor'))
          L.end(sq, 'retreat-anchor', battle.time, 'remnant extraction uses base');
        sq._regroupRecovery = null;
        publishAnchor(sq, extraction);
        sq._orderGoal = copy(extraction);
        if (leaderlessActive(sq)) noteLeaderlessAction(sq, battle, 'retreat', 'remnant extraction continues');
        return;
      }
      stableRetreatAnchor(sq, battle);
      if (leaderlessActive(sq)) noteLeaderlessAction(sq, battle, 'retreat', 'survival retreat continues');
      return;
    }
    if (leaderlessActive(sq)) return;
    reportBlockedExecution(battle, sq);
    if (L.get(sq, 'retreat-anchor')) L.end(sq, 'retreat-anchor', battle.time, 'retreat ended');
    /* The main-body anchor is the hold line during recon. Scouts receive individual fireteam-order
       intents below; the squad itself does not creep after them. */
    if (L.get(sq, 'recon')) return;
    var x = anchor.x,
      z = anchor.z,
      mission = goalOverride || sq.objective || sq.home,
      goalChanged = !sq._orderGoal || dist(mission, sq._orderGoal) > 3,
      /* Clearing heads for the last contact; its point moves with what is heard, so it never forces a stride. */
      goal = sq.clearContact || mission;
    var form = root.SquadAI.formationFor(sq),
      formChanged = form !== sq.formation,
      phase = sq.commandPhase || '',
      hold = ['regroup', 'support-hold', 'hold', 'reserve', 'defend', 'corner-check'].indexOf(phase) >= 0,
      force = false;
    if (goalChanged) {
      sq._orderGoal = copy(mission);
      force = true;
    }
    if (formChanged) {
      sq.formation = form;
      force = true;
    }
    /* The first stride of a clearing order is taken at once, so the men in cover get a point ahead to move up
       to; after that the anchor advances as they arrive, as on any march. */
    if (sq.clearContact && sq._clearStride !== sq.clearContact.since) {
      sq._clearStride = sq.clearContact.since;
      force = true;
    }
    var bounding = L.holds(sq, 'bound', battle.time),
      clearing = !!sq.clearContact,
      held = !!sq.inContact && !bounding && !clearing,
      dx = goal.x - x,
      dz = goal.z - z,
      len = Math.hypot(dx, dz),
      mayAdvance = !hold && !held && (sq.state === 'advance' || sq.state === 'engaged');
    if ((force || orderCanAdvance(sq, battle)) && mayAdvance && len > 2) {
      var stride = bounding
        ? ORDER_STRIDE * 0.5
        : sq.state === 'engaged'
          ? ORDER_STRIDE * 0.62
          : ORDER_STRIDE;
      x += (dx / len) * Math.min(stride, len);
      z += (dz / len) * Math.min(stride, len);
      sq._orderVersion = (+sq._orderVersion || 0) + 1;
    }
    publishAnchor(sq, { x: x, z: z });
  }
  /* Stress in local execution (`?slStress=pick,hold,review`, all three on by default; `0`/`off` is none, `1`/`all` is all
     three, a list exactly those named). The Squad Leader reads its men's stress through the soldier condition's `lead` lever and changes only its own
     decisions: `pick` sends the calmest fireteam that can bound instead of the next in rotation (a tie keeps the rotation);
     `hold` skips a bound cycle when every team that could go is at the shaken band; `review` asks the General for a new
     task (the existing doctrine-review request, on a hold/support/regroup brief) once the squad's mean has stayed at or
     over reviewAt for reviewAfter seconds of contact with reviewMin or more living men. Deterministic, no RNG. */
  var SL_STRESS_PARTS = ['pick', 'hold', 'review'];
  function parseSlStress(search) {
    var m = /[?&]slStress=([^&#]*)/.exec(search || ''),
      out = {},
      v = m ? decodeURIComponent(m[1]).toLowerCase() : 'all';
    if (v === '' || v === '1' || v === 'on' || v === 'all')
      SL_STRESS_PARTS.forEach(function (k) {
        out[k] = true;
      });
    else if (v && v !== '0' && v !== 'off')
      v.split(',').forEach(function (k) {
        if (SL_STRESS_PARTS.indexOf(k) >= 0) out[k] = true;
      });
    return out;
  }
  var SL_STRESS = parseSlStress(typeof location !== 'undefined' ? location.search : '');
  var LEAD_TUNING = { holdAt: 0.3, reviewAt: 1 / 3, reviewAfter: 10, reviewMin: 3 };
  /* Fire-and-movement functions are extracted to 15j-squad-leader-fire-and-movement.js.
     The factory is called after the clear-contact re-attach so every dependency is in
     scope. The returned functions are attached as closure variables so updateSquadState
     and the public API export see the same functions as before. */
  var _lp = root._squadLeaderLocalPlan
    ? root._squadLeaderLocalPlan({
        root: root,
        commanded: commanded,
        missionVersion: missionVersion,
        leaderlessActive: leaderlessActive,
        telemetry: telemetry
      })
    : null;
  var _fa = root._squadLeaderFireAndMovement
    ? root._squadLeaderFireAndMovement({
        root: root,
        detachFled: detachFled,
        updateRecon: updateRecon,
        localPlan: _lp,
        controllerSuccession: controllerSuccession,
        updateClearContact: updateClearContact,
        updateCOA: updateCOA,
        requestReview: requestReview,
        SL_STRESS: SL_STRESS,
        LEAD_TUNING: LEAD_TUNING,
        COA_ON: COA_ON
      })
    : null;
  var teamStress = _fa
      ? _fa.teamStress
      : function () {
          return 0;
        },
    leadStress = _fa
      ? _fa.leadStress
      : function () {
          return 0;
        },
    stressReview = _fa ? _fa.stressReview : function () {},
    fireAndMovement = _fa ? _fa.fireAndMovement : function () {};
  function updateSquadState(sq, battle) {
    var living = 0,
      anyEngaged = false;
    for (var i = 0; i < sq.members.length; i++) {
      var s = sq.members[i];
      if (!s.dead) living++;
      if (s.target) anyEngaged = true;
    }
    sq.aliveCount = living;
    var casualtyFrac = 1 - living / root.SquadAI.establishment(sq);
    if (MORALE_ON) {
      var stress = squadStress(sq);
      if (sq.state === 'retreat') {
        /* Psychological recovery is not physical recovery. Keep retreat authority until the men stop
           at a local rally point and reform, then hand the old mission back to ordinary command. */
        if (
          battle ? recoverFromRetreat(sq, battle, casualtyFrac, stress) : moraleRallies(casualtyFrac, stress)
        )
          sq.state = anyEngaged ? 'engaged' : 'advance';
      } else {
        if (battle) endRallyRecovery(sq, battle, 'not retreating');
        if (casualtyFrac >= moraleBreakAt(stress)) sq.state = 'retreat';
        else sq.state = anyEngaged ? 'engaged' : 'advance';
      }
    } else if (casualtyFrac >= 0.6) sq.state = 'retreat';
    else {
      if (battle) endRallyRecovery(sq, battle, 'morale disabled');
      sq.state = anyEngaged ? 'engaged' : 'advance';
    }
    if (battle) updateSuccession(sq, battle);
    if (battle) updateAssembly(sq, battle);
    noteSafePoint(sq, battle);
    fireAndMovement(sq, battle);
  }
  /* The Squad Leader skills a replacement controller reuses rather than replaces. Each is a lease,
     so at most one owns the squad's movement at a time. The provider asks this and also yields on any defensive phase (a covered bound is then the sole mover, see 13e). */
  /* `sim` lets the structure security chain count: while its orders for the leg are current, those fireteam
     orders (published by updateFireteams) are the squad's only movement, as for recon and regroup. */
  function retainedSkill(sq, sim) {
    return L.get(sq, 'recon')
      ? 'recon'
      : L.get(sq, 'regroup')
        ? 'regroup'
        : sim && _lp && _lp.structureOrdersOn && _lp.currentStructureOrders(sim, sq)
          ? 'structure'
          : DEFENSIVE[sq.commandPhase] && sq.state !== 'retreat' && !L.get(sq, 'bound')
            ? 'defense'
            : null;
  }
  /* S1b-f share the existing skill logic, but select it under the provider and publish every personal
     intent as movement.move. Phase E E1 deleted the per-skill legacy rollbacks (?controllerDefensivePosts,
     ?controllerRegroup, ?controllerRecon, ?controllerStructureClearing, ?controllerRetreatSkill). */
  var _skillPlans = new WeakMap();
  function controllerSkillEnabled() {
    return true;
  }
  function controllerSkillKind(sq, battle) {
    if (sq.state === 'retreat' || sq.commandPhase === 'retreat')
      return retainedRetreat(sq) ? 'retreat' : null;
    return retainedSkill(sq, battle);
  }
  function planControllerSkill(sq, battle, kind) {
    if (!controllerSkillEnabled(kind) || controllerSkillKind(sq, battle) !== kind) return [];
    var TC = root.BattleTacticalController;
    if (!TC || !TC.controls(battle, sq)) return [];
    var plan = {
      battle: battle,
      at: battle.time,
      mission: missionVersion(sq),
      kind: kind,
      orders: new Map()
    };
    _skillPlans.set(sq, plan);
    advanceSquadAnchor(sq, battle);
    updateFireteams(sq, battle, function (q, b, s, next, key, urgent, orderKind, reason, stats, options) {
      if (!s || s.dead || s.isPlayer || s.squad !== sq) return false;
      var current = _controllerMoves.get(s);
      plan.orders.set(String(s.id), {
        man: s,
        point: copy(next),
        key: key,
        urgent: !!urgent,
        kind: orderKind,
        reason: reason,
        options: options || null
      });
      return !!(
        current &&
        current.skill === kind &&
        current.nativeKey === key &&
        s._fireteamPublishKey === current.key &&
        movementExecutionCurrent(s, battle)
      );
    });
    publishForwardLine(sq, battle);
    return Array.from(plan.orders.values()).map(function (order) {
      return {
        man: order.man,
        point: copy(order.point),
        key: order.key,
        options: order.options && order.options.adoptHere ? { adoptHere: true } : null
      };
    });
  }
  function controllerSkillOrder(sq, battle, s, kind, p) {
    var plan = _skillPlans.get(sq),
      order = plan && plan.orders.get(String(s.id));
    return plan &&
      plan.battle === battle &&
      plan.at === battle.time &&
      plan.mission === missionVersion(sq) &&
      plan.kind === kind &&
      controllerSkillEnabled(kind) &&
      controllerSkillKind(sq, battle) === kind &&
      order &&
      order.man === s &&
      dist(order.point, p) <= ORDER_PUBLISH_EPS
      ? order
      : null;
  }
  /* The Squad Leader is SquadAI's squadCommand owner: status, fire and movement, anchor, fireteam slots. */
  root.SquadAI.extend('squadCommand', 'squad-leader', function (sq, battle) {
    updateSquadState(sq, battle);
    if (!battle) return;
    /* Casualties, succession, assembly and retreat above are retained services. Under a replacement
       controller the anchor, fireteam and forward-line policy below is the provider's. */
    var TC = root.BattleTacticalController;
    /* Phase E E1: a squad no controller has taken yet gets no Meso anchor, slot or forward-line decision. */
    if (!TC || !TC.dispatch(battle, sq, 'squadCommand')) {
      /* A man still waiting to hear his ended controller order released hears it here too. */
      settleControllerReleases(sq, battle);
      return;
    }
    {
      carryControllerMoves(sq, battle);
      var skill = controllerSkillKind(sq, battle);
      /* A refusal stays a controller refusal; it must never reactivate legacy publication. */
      var provider = root.BattleTacticalMarchProvider;
      if (skill && provider && provider.ownsSkill && provider.ownsSkill(sq, battle)) return;
      /* Recon and regroup are retained Squad Leader skills: while either lease holds, the provider
         has stood down and this skill's own fireteam orders are the squad's only movement. So is
         retreat movement (the provider stands down on retreat): see retainedRetreat. */
      if (!retainedSkill(sq, battle) && !retainedRetreat(sq)) {
        /* The march is paced by the Squad Leader's own anchor stride (advanceSquadAnchor), as on any
           legacy march: men follow an anchor that waits for the squad, not the far end of the leg. */
        var MP = root.BattleTacticalMarchProvider,
          leg = MP && MP.leg ? MP.leg(sq) : null;
        if (leg) advanceSquadAnchor(sq, battle, leg.point);
        return;
      }
    }
    advanceSquadAnchor(sq, battle);
    updateFireteams(sq, battle);
    publishForwardLine(sq, battle);
  });

  function summary(sim) {
    var out = {
      plans: 0,
      active: 0,
      quiet: 0,
      regroups: 0,
      fireteams: 0,
      leases: {},
      missionHeldBy: {},
      orderPublishing: Object.assign(
        {},
        sim._squadCommandPublishStats || { intentChecks: 0, intentPublishes: 0, intentCoalesced: 0 }
      )
    };
    ['us', 'ge'].forEach(function (f) {
      var a = (sim && sim.factions && sim.factions[f] && sim.factions[f].squads) || [];
      for (var i = 0; i < a.length; i++) {
        var q = a[i],
          p = q._engagementPlan;
        if (p) {
          out.plans++;
          if (p.status === 'active') out.active++;
          if (p.status === 'quiet') out.quiet++;
        }
        if (L.get(q, 'regroup')) out.regroups++;
        out.fireteams += Object.keys(q._fireteamOrders || {}).length;
        L.active(q, sim.time).forEach(function (l) {
          out.leases[l.kind] = (out.leases[l.kind] || 0) + 1;
        });
        if (q._missionHold) out.missionHeldBy[q._missionHold] = (out.missionHeldBy[q._missionHold] || 0) + 1;
      }
    });
    sim._squadCommandSummary = out;
    sim._engagementPlanSummary = { live: out.plans, active: out.active, quiet: out.quiet };
    sim._regroupHysteresisSummary = {
      active: out.regroups,
      enterGrace: REGROUP_ENTER,
      exitRatio: REGROUP_RELEASE
    };
    return out;
  }
  function reset(sim) {
    sim._squadCommandPublishStats = { intentChecks: 0, intentPublishes: 0, intentCoalesced: 0 };
    if (BUDDY_PAIRS_ON) sim._buddyPairStats = null;
    sim._scoutsForwardStats = null;
    sim._leaderlessIntentStats = null;
    ['us', 'ge'].forEach(function (f) {
      var a = (sim && sim.factions && sim.factions[f] && sim.factions[f].squads) || [];
      for (var i = 0; i < a.length; i++) {
        var q = a[i];
        if (_lp) _lp.reset(q);
        q._engagementPlan = null;
        q._stablePlan = null;
        q._engagementPlanSerial = 0;
        q._planDormantSignature = null;
        q._missionExecution = null;
        q._macroMissionRequest = null;
        q._regroupHysteresis = null;
        q._regroupRecovery = null;
        q._regroupRecoverySerial = 0;
        q._fireteamOrders = {};
        q._reconTask = null;
        q._reconLast = null;
        q._reconLedger = null;
        q._reconReportMonitor = null;
        q._leaderlessIntent = null;
        if (BUDDY_PAIRS_ON) {
          q._buddyPairs = {};
          q._buddyUnpaired = [];
          q._buddyPairHistory = [];
        }
        L.clear(q);
        q.fireControl = null;
        (q.members || []).forEach(function (s) {
          s._regroupUnstick = null;
          s._fireteamDestination = null;
          s._fireteamPublishKey = null;
          s._fireteamAdoptedEnvelope = null;
          s._fireteamKey = null;
          s._defensePost = null;
          s._engagementTask = null;
        });
      }
    });
    summary(sim);
  }
  function commanderTick(sim, payload) {
    var town = (payload && payload.town) || null,
      TC = root.BattleTacticalController;
    ['us', 'ge'].forEach(function (f) {
      var a = (sim.factions && sim.factions[f] && sim.factions[f].squads) || [];
      for (var i = 0; i < a.length; i++) {
        var q = a[i];
        /* A completed embark grants the carrier sole movement/post ownership;
           do not rewrite fireteam and soldier destinations during road travel.
           Boarding still runs this Meso loop to accept the Macro brief. */
        if (q._transport && q._transport.phase === 'embarked') continue;
        /* Local plan, posture, regroup and engagement-plan choices are policy; mission acceptance and
           transport adoption (inside executeMission) and lease expiry stay with their owners. */
        /* Phase E E1 deleted the uncontrolled branch here (local plan, postures, cohesion, lease conflicts,
           engagement plan): a squad no controller has taken yet still accepts its mission. */
        var controlled = !!(TC && TC.dispatch(sim, q, 'commanderTick'));
        /* Cohesion review for a provider that does not run the regroup skill itself (13c runs it as its own
           commander-tick review). */
        var skills = root.BattleTacticalMarchProvider;
        if (controlled && (!skills || !skills.skillOn || !skills.skillOn('regroup'))) updateCohesion(sim, q);
        executeMission(sim, q, town);
        L.prune(q, sim.time);
      }
    });
    summary(sim);
  }

  root.BattleModules.registerSystem('squad-command', {
    version: '1.7-m3c-leaderless-intent',
    onBattleStart: start,
    beforeBattleRestart: reset,
    onBattleRestart: start,
    onCommanderTick: commanderTick
  });
  /* Spec 004 S3: the one entry for a man's own fall-back (module 18b), through the survival publication.
     18b decides inside Engagement's per-soldier update, but the publication and its destination writes are
     Squad Command's, so they are attributed here, as controllerMovementOwner does for controller orders.
     Under the Engagement context module 36 read his fall-back and the next controller order as two owners
     (A > B > A writer ping-pong; #916 first-contact, mini-meeting-676-002 half). */
  function personalFallBack(s, battle, next) {
    var sq = s && s.squad;
    if (!sq || !battle || s.dead || s.isPlayer || !point(next)) return false;
    return controllerMovementOwner('Meso personal fall-back', function () {
      return publishPersonalMovement(
        sq,
        battle,
        s,
        point(next),
        'personal-fall-back',
        true,
        'retreat',
        'soldier initiative: fall back to the last safe point he knew',
        publishStats(battle),
        { survivalFallback: true, personalFallBack: true }
      );
    });
  }

  /* (b2, B3): his own fall-back is over (18b ended it: arrived, a squadmate back, an order heard). The survival key
     clears, so the next order he adopts commits; until then he stays where the fall-back left him. */
  function endPersonalFallBack(s) {
    if (!survivalReception() || !s || s._survivalMovementKey !== 'personal-fall-back') return false;
    return controllerMovementOwner('Meso personal fall-back ended', function () {
      s._survivalMovementKey = null;
      return true;
    });
  }

  root.BattleSquadStability = {
    version: '1.9-m3c-leaderless-intent',
    survivalReception: survivalReception,
    endPersonalFallBack: endPersonalFallBack,
    /* Read-only: the delivery signature a personal movement publication carries (pure). */
    deliverySignature: deliverySignature,
    personalFallBack: personalFallBack,
    /* The owner entry for a controller's personal movement order (13b); see controllerMove above. */
    /* The Squad Leader asks the General for a new task (hold, support and regroup missions only). */
    requestReview: requestReview,
    /* Recon, regroup or a defensive phase (prepared posts, hold posts), when one of these retained skills holds the squad; a provider yields to it. */
    retainedSkill: retainedSkill,
    controllerSkills: {
      enabled: controllerSkillEnabled,
      kind: controllerSkillKind,
      plan: planControllerSkill,
      review: updateCohesion,
      epsilon: ORDER_PUBLISH_EPS
    },
    /* A defensive phase: its men hold prepared and hold posts (15h), which a provider's movers must not override. */
    defensivePhase: function (sq) {
      return !!DEFENSIVE[sq.commandPhase] && sq.state !== 'retreat';
    },
    /* Meso's formation layout as a pure function (15g slotsAt); a replacement controller reuses it. */
    orderDirections: function () {
      return ORDER_DIRECTIONS;
    },
    orderDirectionsOpen: function () {
      return ORDER_DIRECTIONS_OPEN;
    },
    /* Read-only: the S2 order-area radius for a squad and formation (15g orderArea). */
    orderArea: function (sq, formation) {
      return _fm && _fm.orderArea ? _fm.orderArea(sq, formation) : 0;
    },
    formationSlots: function (sq, anchor, forward, formation) {
      return _fm && _fm.slotsAt ? _fm.slotsAt(sq, anchor, forward, formation) : [];
    },
    controllerBound: {
      begin: controllerBoundBegin,
      end: controllerBoundEnd,
      current: currentControllerBound,
      role: controllerBoundRole,
      spare: controllerBoundSpare,
      arm: controllerBoundArm,
      resolveMover: controllerBoundResolveMover,
      enroll: controllerBoundEnroll
    },
    controllerMovement: {
      publish: controllerMove,
      /* ?controllerAnchorUpdate=0 restores the old finish/re-ask path for anchor strides. */
      update: function (sq, battle, s, actionId, next) {
        if (!CONTROLLER_ANCHOR_UPDATE || !STABLE_STAND_DOWN) return false;
        return updateControllerMove(sq, battle, s, actionId, next);
      },
      nativeCurrent: function (s, skill, key) {
        var order = s && _controllerMoves.get(s);
        return !!(
          order &&
          order.skill === skill &&
          order.nativeKey === key &&
          s._fireteamPublishKey === order.key
        );
      },
      current: function (s, order) {
        return !!(s && order && _controllerMoves.get(s) === order);
      },
      /* The skill re-keyed a man's order without moving his point (a structure stage or sector change): the
         live controller order takes this tick's native key, so the man keeps his adopted publication and
         his native effector sees the new key at once, with no second publish and no second adoption. */
      renew: function (sq, battle, s, actionId, skill, nativeKey) {
        var order = s && _controllerMoves.get(s),
          planned = order && order.skill === skill && controllerSkillOrder(sq, battle, s, skill, order.point);
        if (
          !planned ||
          order.key !== 'controller:' + String(actionId) ||
          planned.key !== nativeKey ||
          !!planned.urgent !== !!order.urgent ||
          !!(planned.options && planned.options.adoptHere) !== !!(order.options && order.options.adoptHere)
        )
          return false;
        order.nativeKey = planned.key;
        order.kind = planned.kind;
        order.reason = planned.reason;
        order.options = planned.options;
        return true;
      },
      end: endControllerMove,
      standDown: controllerStandDown,
      resume: controllerResume
    },
    planSeconds: { assault: ASSAULT_LEASE, defense: DEFENSE_LEASE },
    teamOrderSeconds: TEAM_LEASE,
    boundCycle: BOUND_CYCLE,
    boundDuration: BOUND_DURATION,
    tuning: {
      morale: MORALE_TUNING,
      buddyPairs: BUDDY_TUNING,
      coa: COA_TUNING,
      fireControl: FIRE_CONTROL_TUNING,
      lead: LEAD_TUNING,
      boundCycle: BOUND_CYCLE,
      retreatAnchor: {
        lease: RETREAT_ANCHOR_LEASE,
        arrive: RETREAT_ANCHOR_ARRIVE,
        progressEps: RETREAT_PROGRESS_EPS,
        goalEps: RETREAT_GOAL_EPS,
        noProgress: RETREAT_NO_PROGRESS,
        recoveryStride: RETREAT_RECOVERY_STRIDE
      },
      scoutsForward: RECON_TUNING,
      leaderlessIntent: LEADERLESS_TUNING
    },
    leaderlessIntentOn: function () {
      return LEADERLESS_INTENT_ON;
    },
    parseLeaderlessIntent: parseLeaderlessIntent,
    leaderlessActive: leaderlessActive,
    leaderlessTelemetry: leaderlessTelemetry,
    /* A controlled squad in succession: its skills start no new Meso command (15d). */
    controllerSuccession: controllerSuccession,
    noteControllerSuccession: _ll
      ? _ll.noteControllerSuccession
      : function () {
          return null;
        },
    scoutsForwardOn: function () {
      return SCOUTS_FORWARD_ON;
    },
    parseScoutsForward: parseScoutsForward,
    reconCandidate: reconCandidate,
    selectReconScouts: selectReconScouts,
    startRecon: startRecon,
    updateRecon: updateRecon,
    endRecon: endRecon,
    closePlan: closePlan,
    endRegroup: function (sim, sq, reason) {
      return endRegroup(sim, sq, reason);
    },
    reconTelemetry: reconTelemetry,
    slStress: function () {
      return Object.assign({}, SL_STRESS);
    },
    parseSlStress: parseSlStress,
    buddyPairsOn: function () {
      return BUDDY_PAIRS_ON;
    },
    parseBuddyPairs: parseBuddyPairs,
    updateBuddyPairs: updateBuddyPairs,
    buddyFor: function (s) {
      var sq = s && s.squad,
        pairs = sq && sq._buddyPairs;
      if (!BUDDY_PAIRS_ON || !pairs || !s) return null;
      var ids = Object.keys(pairs);
      for (var i = 0; i < ids.length; i++) {
        var p = pairs[ids[i]];
        if (String(p.aId) === String(s.id) || String(p.bId) === String(s.id))
          return {
            pair: p.id,
            buddy: String(p.aId) === String(s.id) ? p.bId : p.aId,
            team: p.team,
            state: p.state,
            reason: p.reason,
            since: p.since,
            separation: p.separation,
            routeGap: p.routeGap,
            moving: p.movingId,
            covering: p.coveringId
          };
      }
      return null;
    },
    buddySnapshot: buddySnapshot,
    buddyTelemetry: buddyTelemetry,
    moraleOn: function () {
      return MORALE_ON;
    },
    rallyRecoveryOn: function () {
      return RALLY_RECOVERY_ON;
    },
    parseRallyRecovery: parseRallyRecovery,
    rallyRecoveryTuning: { dwell: RALLY_RECOVERY_DWELL, arrive: RALLY_RECOVERY_ARRIVE },
    fireControlOn: function () {
      return FIRE_CONTROL_ON;
    },
    fireteamSplitOn: function () {
      return FIRETEAM_SPLIT_ON;
    },
    alertAdvanceOn: function () {
      return ALERT_ADVANCE;
    },
    fireControl: function (sq) {
      return sq && sq.fireControl ? Object.assign({}, sq.fireControl) : null;
    },
    /* Publication only. The selected controller decides; 15a remains the single writer and
       Command Reception still decides when each man adopts the posture/fire order. */
    controllerFireControl: {
      publish: function (sq, battle, order) {
        var TC = root.BattleTacticalController,
          E = root.BattleEngagement,
          contact = firstHandContact(sq, battle);
        if (
          !TC ||
          !TC.controls(battle, sq) ||
          sq.state === 'retreat' ||
          sq.commandPhase === 'retreat' ||
          ['hold', 'precision', 'open'].indexOf(order.state) < 0
        )
          return null;
        if (order.state !== 'open' && (!contact || String(contact.unit.id) !== order.targetId)) return null;
        if (order.state === 'precision') {
          var shooter = commanded(sq).find(function (s) {
            return !s.isPlayer && String(s.id) === order.shooterId;
          });
          if (
            !shooter ||
            !shooter.weapon ||
            root.SquadAI.isMachineGun(shooter) ||
            !E ||
            !E.fireControlReady(shooter, battle)
          )
            return null;
        }
        return setFireControl(sq, battle, sq.fireControl, order.state, 'controller:' + order.state, order);
      },
      end: function (sq, battle, order) {
        if (sq.fireControl === order) clearFireControl(sq, battle, 'controller:ended');
        return sq.fireControl !== order;
      }
    },
    clearFireControl: clearFireControl,
    advanceSquadAnchor: advanceSquadAnchor,
    updateFireteams: updateFireteams,
    /* The formation services the controller's skill plans run (planControllerSkill), callable by the checks. */
    publishForwardLine: function (sq, battle) {
      publishForwardLine(sq, battle);
    },
    updateCohesion: updateCohesion,
    coaOn: function () {
      return COA_ON;
    },
    coas: function () {
      return Object.keys(COAS);
    },
    /* True when the squad's course of action holds (defend): no new bounds. COAs only restrict. */
    coaHolds: function (sq) {
      return !!(COA_ON && sq && sq.coa && COAS[sq.coa] && !COAS[sq.coa].bounds);
    },
    /* Read-only views of the two decisions, for the checks and the probes (nothing in the runtime calls them). */
    moraleBreakAt: moraleBreakAt,
    moraleRallies: moraleRallies,
    coaInputs: coaInputsOf,
    coaDecide: function (inputs) {
      var scores = {};
      Object.keys(COAS).forEach(function (n) {
        scores[n] = coaScore(n, inputs);
      });
      return { winner: decideCOA(inputs), scores: scores };
    },
    boundPhases: function () {
      return Object.keys(ASSAULT_PHASES);
    },
    fireAndMovement: fireAndMovement,
    states: PHASE_STATES,
    transitionPhase: transitionPhase,
    initialPhase: initialPhase,
    publishAnchor: publishAnchor,
    leaderDown: leaderDown,
    reform: reform,
    disband: disband,
    detachFled: detachFled,
    absorb: absorb,
    acknowledgeRequest: acknowledgeRequest,
    endUnstick: endUnstick,
    teamKeyFor: teamKeyFor,
    placeAtSlots: placeAtSlots,
    executeMission: executeMission,
    controllerMission: _me && _me.controllerMission,
    leaseConflictsOn: function () {
      return LEASE_CONFLICTS_ON;
    },
    leaseConflictDecision: leaseConflictDecision,
    resolveLeaseConflicts: resolveLeaseConflicts,
    localPlanOn: function () {
      return !!(_lp && _lp.on);
    },
    localPlan: _lp,
    localPlanTelemetry: function (sim) {
      return _lp ? _lp.summary(sim) : null;
    },
    routeTransitionOn: function () {
      return ROUTE_TRANSITION_ON;
    },
    observeRouteTransition: _me && _me.observeRouteTransition
  };
  root.BattleEngagementPlans = {
    version: '1.5-m3c-mission-execution',
    current: function (sq) {
      return planSnapshot(sq && sq._engagementPlan);
    },
    summary: function (sim) {
      return sim && sim._engagementPlanSummary
        ? JSON.parse(JSON.stringify(sim._engagementPlanSummary))
        : null;
    }
  };
  root.BattleRegroupHysteresis = {
    version: '1.5-m3c-mission-execution',
    enterGrace: REGROUP_ENTER,
    exitRatio: REGROUP_RELEASE,
    minRegroup: REGROUP_MIN,
    reentryCooldown: REENTRY,
    assessment: cohesionAssessment,
    summary: function (sim) {
      return sim && sim._regroupHysteresisSummary
        ? JSON.parse(JSON.stringify(sim._regroupHysteresisSummary))
        : null;
    }
  };
  root.GTLog('[M3C] meso squad-command owner: stable Squad Leader plan + coalesced fireteam publishing');
})(typeof window !== 'undefined' ? window : globalThis);
