/* Individual engagement pipeline for the ww2fps AI lab.

   Before this file the per-soldier combat behavior was spread over four modules that each wrapped
   SquadAI.updateSoldier and each wrote soldier.destination / prone / tacticalCrouch on the same
   tick. The last writer won, so a soldier's visible behavior was "walk to a formation slot while
   pointing a rifle": nobody ever owned the decision to stop, get down and fight.

   This module owns combat STATE, stance and fire control: it executes them. Since Phase E (E3b) it
   chooses nothing tactical: the tactical controller's skills choose (march, fire, suppress, watch,
   pinned, prepare, grenade, covered bound) and Engagement runs the chosen task (controllerCombatTick),
   with physiology, stress reactions, the squad retreat, grenades in flight, firing stations and
   module 44's urgent cover run kept here. A man whose squad the controller has not taken yet makes
   no decision. It does not own the physical destination: combat movement requests go to
   BattleMovementResolver, which coalesces them and alone writes soldier.destination; squad movement
   remains owned by the squad-command path.

   Nothing here touches Babylon, so the whole pipeline runs in the headless harness under
   tools/ai-sim-harness. */
(function (root) {
  'use strict';
  /* Controller behavior; ?arrivedProneDown=0 restores the old behavior. */
  var ARRIVED_PRONE_DOWN = !/[?&]arrivedProneDown=0(?:&|#|$)/i.test(
    typeof location !== 'undefined' ? location.search || '' : ''
  );
  /* C3 correction; explicit legacy control for paired causal benchmarks. */
  var EFFECTIVE_FIRE = !(
    typeof location !== 'undefined' &&
    /[?&]effectiveFire=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );

  /* Spec 005 R2: a man in terminal flee (any fledPhase: run, wait, home) still sees the enemy, but
     that is knowledge, not combat capability. His target no longer counts as squad contact, so a
     squad of one cannot hold itself in contact and block its own at-base/reconstitution. Incoming
     fire still counts. ?fleeContact=0 restores the old contact report. */
  var FLEE_CONTACT = !(
    typeof location !== 'undefined' && /[?&]fleeContact=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );
  /* #879 item 1: a man pinned on his way to his own cover goes on to that cover once he can move (resumeOwnCover).
     ?coverResume=0 restores the old behavior: the lost claim is released and he searches afresh. */
  var COVER_RESUME = !(
    typeof location !== 'undefined' && /[?&]coverResume=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );
  /* #879: keep the reservation for a follow-direction hop. ?directionClaim=0 releases it with the old slot. */
  var DIRECTION_CLAIM = !(
    typeof location !== 'undefined' &&
    /[?&]directionClaim=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );
  /* #879 item 2 (Kit's #926 co-occurrence, 9 battles): a suppressed man already searches without the order-line test
     and takes shelter that is not a fighting position (evade); a man taking fire but not pinned searched like a calm
     one, so his candidates died on the order line and standing LOS. Under fire (the existing underFireNow: pinned, or
     incoming fire in the return-fire window) he now searches as a suppressed man does. The assault forward guard
     (module 44) is unchanged. ?coverUnderFire=0 restores the calm search for him. */
  /* #879 item 2, W1 (#926 co-occurrence: the order line alone held 455 failed searches): a calm man may take a slot up
     to ORDER_LINE_TOLERANCE_M behind him on his goal axis; further back is still refused, and the ranking still
     prefers forward slots. #928 shipped 3 m, which reached 85 of those 455 searches (#928 gate: the nearest held slot
     lay 5 m or more behind in 326), so Ivan widened it to 10 m (2026-12-13). ?coverOrderLine=0 restores allow 0. */
  var COVER_ORDER_LINE = !(
      typeof location !== 'undefined' &&
      /[?&]coverOrderLine=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
    ),
    ORDER_LINE_TOLERANCE_M = 10;
  var COVER_UNDER_FIRE = !(
    typeof location !== 'undefined' &&
    /[?&]coverUnderFire=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );
  /* #924 diagnosis (Kit, 9 battles): of the 26 pinned men who reached no cover, 15 lost it to a cower or freeze, which
     released his own cover as he went to ground. A cower or freeze is an involuntary halt like a pin, so he keeps the
     record through it and its end, and resumes when he can move. Flee and rage still release it: he leaves.
     ?coverResumeReaction=0 releases it as before (the pin resume stays); ?coverResume=0 turns both off. */
  var COVER_RESUME_REACTION =
    COVER_RESUME &&
    !(
      typeof location !== 'undefined' &&
      /[?&]coverResumeReaction=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
    );
  /* #879 (#1041 belief-case count, Kit run 50056330549: of the men under fire with a usable slot who never started a
     move, being pinned held the most, 55 of 310; Ivan 2026-12-18: a pinned man crawls to cover close by). The pin
     keeps him low, not still: pinned in the open with a usable slot within PIN_CRAWL_RANGE_M he crawls to it through
     take-cover's own search and bound (pinnedCrawl), and the pin holds him there. PIN_CRAWL_RANGE_M is what the slow
     suppressed crawl (module 11's proneFast band, 0.5-0.8 m/s) covers inside SC-001's 10 s window at its slow end
     (PIN_CRAWL_PACE). ?pinnedCrawl=0 holds a pinned man where he lies, as before. */
  var PINNED_CRAWL = !(
      typeof location !== 'undefined' &&
      /[?&]pinnedCrawl=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
    ),
    PIN_CRAWL_PACE = 0.5,
    PIN_CRAWL_RANGE_M = 6;
  function keepsOwnCoverThrough(from, next) {
    return (
      COVER_RESUME_REACTION &&
      (next === 'cower' ||
        next === 'freeze' ||
        ((from === 'cower' || from === 'freeze') && next === 'advance'))
    );
  }
  /* ?retreatPosture=0 restores the old behavior: a retreat's end does not clear a man's withdraw state
     or void a posture order adopted before it ended. */
  var RETREAT_POSTURE_ON = !(
    typeof location !== 'undefined' &&
    /[?&]retreatPosture=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
  );
  /* Seconds between acquiring a target and being allowed to shoot at it. This is recognition and
     weapon handling, not aiming accuracy - the aim cone below is a separate gate. */
  var REACT = { sergeant: 0.55, rifleman: 0.7, gunner: 0.85, scout: 0.45 };
  var AIM_CONE = 0.22; // ~12.6 deg; wider than this and the body is still turning
  var AIM_SETTLE = 0.4; // after a stance change or a major retarget
  var MOVE_FIRE_FRACTION = 0.12; // above this fraction of top speed the weapon stays down
  var ALERT_HOLD = 4.5; // hold the threat sector this long after losing sight
  var NO_LINE_GRACE = 6.0; // a held target the man cannot fire on this long is observed, not engaged
  /* On by default; `?fireLineContact=0` is the old rule (every held target is contact, however long it has been unshootable). */
  var FIRE_LINE_CONTACT = !(
    typeof location !== 'undefined' && /[?&]fireLineContact=0\b/.test(location.search || '')
  );
  var STANCE_HOLD = 4.0,
    PRONE_HOLD = 5.5,
    LOW_GAP_HOLD = 2.0;
  /* #879 R (#930 census: for 78% of the take-cover searches that found no candidate, the nearest sheltering slot lay
     26-50 m away): S1 take-cover searches out to 50 m. The ranking already scores distance, so a nearer slot still
     wins. Other cover searches keep COVER_RANGE. ?coverSearchRange=0 restores 26 m (the lab default too). */
  var COVER_SEARCH_RANGE = !(
      typeof location !== 'undefined' &&
      /[?&]coverSearchRange=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
    ),
    TAKE_COVER_RANGE = COVER_SEARCH_RANGE ? 50 : 26;
  var COVER_RANGE = 26,
    COVER_ARRIVED = 1.2,
    COVER_TUNING = {
      maxRange: TAKE_COVER_RANGE,
      searchInterval: 0.9,
      personalPaceFraction: 0.58
    },
    COVER_TUNING_DEFAULTS = {
      maxRange: TAKE_COVER_RANGE,
      searchInterval: 0.9,
      personalPaceFraction: 0.58
    };
  /* #879 3e (#944: 45 of the 26 m SC-001 misses were base-of-fire men held by their bound lease in the open, cover in
     reach): a lease holder the support stays met without (module 16 controllerBound.spare), and who is not a named
     supporter of an open covered-maneuver window, may run S1 take-cover, searching out to HOLDER_COVER_RANGE_M.
     Before the lease arms nobody is spare; when he stops being spare the lease claims him again and S1 lets go.
     ?coverHolders=0 keeps every holder a moving task. */
  var COVER_HOLDERS = !(
      typeof location !== 'undefined' &&
      /[?&]coverHolders=(?:0|off|false)(?:&|#|$)/i.test(location.search || '')
    ),
    HOLDER_COVER_RANGE_M = 15;
  var GUNNER_SETUP = 1.4;
  /* ?controllerGunner=0: a controlled machine gun on a suppress task is handed to advance every tick, so it never emplaces (the old behaviour). */
  /* ?contactActionStable=0 limits the quiet-alert hold below to a suppressing machine gun, as before. */
  var CONTACT_ACTION_STABLE = !(
    typeof location !== 'undefined' && /[?&]contactActionStable=0(?:&|#|$)/i.test(location.search || '')
  );
  var CONTROLLER_GUNNER = !(
    typeof location !== 'undefined' && /[?&]controllerGunner=0(?:&|#|$)/i.test(location.search || '')
  );
  /* A position is "in the open" when the best stance available there still leaves the soldier
     nearly fully exposed. */
  var OPEN_COVER = 0.92,
    USEFUL_COVER = 0.88;
  var PRONE_ROLES = { rifleman: 1, gunner: 1 };
  /* Which classes go prone is the soldier skill list's (13l `go-prone`, spec 004 S0); `?soldierSkills=0`
     reads this table again. Same members either way. */
  function proneRole(s) {
    var K = root.BattleSoldierSkills;
    return K && K.on() ? K.has(s, 'go-prone') : !!(s && PRONE_ROLES[s.role]);
  }
  /* Suppressing a known position. Capped per squad so it reads as suppressing fire rather than
     everyone emptying magazines into a hedge, and fired in short bursts so the sound of a
     firefight has a rhythm. */
  var MAX_SUPPRESSORS = 2,
    SUPPRESS_BURST = 3,
    SUPPRESS_PAUSE = 2.6,
    SUPPRESS_HOLD = 1.5;
  /* A man whose squad already knows where the enemy is reacts faster than the man who found them:
     he is looking the right way before his own target resolves. */
  var PREWARNED_REACT = 0.55;

  function SA() {
    return root.SquadAI;
  }
  function autonomousMobilityOn() {
    var owner = root.BattleSoldierIndividuality;
    return !!(owner && owner.autonomousOn && owner.autonomousOn());
  }
  /* Keep Micro's native movement posture until the resolver knows the actual
     winning intent. A declined autonomy override must not discard that posture;
     committing both before and after arbitration would restart aim every tick. */
  function transitStance(s, battle, stance, seconds, reason) {
    if (!autonomousMobilityOn() || !root.BattleMovementResolver) {
      commitStance(s, battle, stance, seconds, reason);
      return;
    }
    var e = state(s);
    e.transitStance = { at: battle.time, state: e.state, stance: stance, seconds: seconds, reason: reason };
  }
  function transitStanceOf(s, battle) {
    var e = s && s.eng,
      pending = e && e.transitStance;
    return pending && pending.at === battle.time && pending.state === e.state ? pending : null;
  }
  function settleTransitStance(s, battle, plan) {
    var pending = transitStanceOf(s, battle),
      fire = s && s.squad && s.squad.fireControl;
    // A movement-plan change cannot turn an active HOLD/PRECISION firing line
    // into upright transit. Keep Engagement's native preparation posture.
    /* An actually adopted native cover-bound already passed Meso, personal
       command adoption and independent support-fire gates. The squad's HOLD
       preparation applies to stationary shooters, not this committed mover.
       All other locomotion and speculative bound plans still fail closed. */
    var nativeMover = !!(
      plan &&
      plan.reason === 'native-covered-bound' &&
      pending &&
      pending.reason === 'controller:covered-bound' &&
      s.eng &&
      s.eng.state === 'bound' &&
      s._movementResolver &&
      s._movementResolver.goal &&
      s._movementResolver.goal.kind === 'cover-bound'
    );
    if (fire && (fire.state === 'hold' || fire.state === 'precision') && !nativeMover) plan = null;
    if (s.eng) s.eng.transitStance = null;
    if (plan) commitStance(s, battle, plan.stance, 0.45, 'body-autonomy:' + plan.reason);
    else if (pending) commitStance(s, battle, pending.stance, pending.seconds, pending.reason);
    return plan;
  }
  function combatThreat(unit) {
    var api = SA(),
      d = api && api.threatDisposition ? api.threatDisposition(unit) : null;
    return d ? !!d.combatThreat : !!(unit && !unit.dead);
  }
  function field() {
    return root.BattleObstacleField;
  }
  var clamp = root.GTMath.clamp;
  var dist = root.GTMath.dist4;
  function posOf(s) {
    return s.root.position;
  }
  // Optional observer: report the branch already taken, never evaluate another gate.
  function traceFireDecision(s, battle, code, actionId) {
    var tap = root.BattleCausalInaction;
    if (tap && tap.decision) {
      try {
        tap.decision(s, battle, code, 'engagement', actionId);
      } catch (_) {}
    }
  }
  function telemetry(battle, type, data) {
    if (root.BattleTelemetry) root.BattleTelemetry.record(type, data, battle);
  }
  function roleOf(s) {
    var roles = SA() && SA().ROLES;
    return (roles && roles[s.role]) || { speed: 2.9, visionRange: 140 };
  }
  function jitter(s, scale) {
    return ((+s.id || 0) % 7) * scale;
  }

  function state(s) {
    if (!s.eng)
      s.eng = {
        state: 'advance',
        since: 0,
        until: 0,
        stance: 'stand',
        stanceUntil: 0,
        stanceTrail: [],
        advanceLowUntil: 0,
        withdrawLowUntil: 0,
        withdrawPoint: null,
        fireReadyAt: 0,
        threatSector: null,
        cover: null,
        lastSeen: null,
        lastSeenAt: -999,
        contactAt: -999,
        reviewAt: 0,
        setUpSince: 0,
        suppressOrder: false,
        burstLeft: SUPPRESS_BURST,
        burstPauseUntil: 0,
        freezeStartedAt: null,
        freezeUntil: 0,
        freezeDuration: 0,
        freezeDose: null,
        freezeEndedAt: null,
        freezeExitReason: null,
        freezeBrokenSince: null,
        freezeSpentBrokenSince: null
      };
    return s.eng;
  }
  function threatSector(s, target) {
    if (!s || !target || !target.root) return null;
    var p = posOf(s),
      t = posOf(target),
      a = Math.atan2(t.z - p.z, t.x - p.x);
    return ((Math.round((a + Math.PI) / (Math.PI / 4)) % 8) + 8) % 8;
  }
  function sectorDistance(a, b) {
    if (a == null || b == null) return 8;
    var d = Math.abs(a - b) % 8;
    return Math.min(d, 8 - d);
  }
  function facingError(s, pt) {
    if (!pt) return Math.PI;
    var p = posOf(s),
      dx = pt.x - p.x,
      dz = pt.z - p.z;
    if (Math.abs(dx) + Math.abs(dz) < 1e-5) return 0;
    var diff = Math.atan2(dx, dz) - (s.root.rotation.y || 0);
    return Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)));
  }

  /* Engagement consumes the man's Perception-owned picture. With the beliefs flag off,
     soldierContact deliberately returns the legacy squad.contact, preserving the control arm. */
  function squadContact(s, battle) {
    var api = SA();
    if (api && api.soldierContact) return api.soldierContact(s, battle);
    return api && api.squadContact ? api.squadContact(s.squad, battle) : null;
  }
  /* What the fight has done to a man (module 17, `BattleSoldierMind`): numbers only. Engagement decides
     what they cost him, so stance and movement keep their one owner. Absent or off, every one is neutral. */
  function mind() {
    return root.BattleSoldierMind;
  }
  /* What his own stats are worth (module 10, `BattleSoldierStats`): a multiplier around 1, exactly 1 for an
     average man and when the module is absent or that stat's lever is off. */
  function statScale(s, effect) {
    var St = root.BattleSoldierStats;
    return St ? St.scale(s, effect) : 1;
  }
  /* Recognition takes this many times as long (1 for a steady man or with the lever off). */
  function stretch(s) {
    var M = mind();
    return M ? M.reactScale(s) : 1;
  }
  function recognition(s) {
    return (REACT[s.role] || 0.7) * stretch(s) * statScale(s, 'recognition');
  }
  /* Until when what he just saw has him frozen: no aimed fire, and no march if he was only advancing. */
  function shockUntil(s) {
    var M = mind();
    return M ? M.shockUntil(s) : 0;
  }
  /* Tell the soldier condition what a lever did to a decision made here. It counts them for the benchmark
     (module 17 `noteReact`, `noteShock`); nothing reads the count back, so no decision depends on it. */
  function noteRecognition(s, secs) {
    var M = mind();
    if (M) M.noteReact(s, secs);
  }
  function noteShock(s, kind) {
    var M = mind();
    if (M) M.noteShock(s, kind);
  }
  /* Recognition time is shortened only when this man already has prior information about the contact. */
  function reactTime(s, battle) {
    var base = ((REACT[s.role] || 0.7) + jitter(s, 0.06)) * stretch(s) * statScale(s, 'recognition'),
      contact = squadContact(s, battle),
      secs = contact && contact.seenBy !== s.id ? base * PREWARNED_REACT : base;
    noteRecognition(s, secs);
    return secs;
  }
  /* Good news for the man, told to the soldier condition (modules/08-soldier-events.js `cover`, `survived`):
     reaching cover while he is under fire, and a spell of fire on him that ended without a wound. A kind nobody reads
     is not queued, so with `?stressMem=relief` off this is a test and nothing more. */
  function relief(kind, s, battle, payload) {
    var E = root.BattleSoldierEvents;
    if (E && E.wanted(kind)) E.post(s, battle, kind, payload);
  }
  function fireSpell(s, battle) {
    var E = root.BattleSoldierEvents;
    if (!E || !E.wanted('survived')) return;
    var e = state(s),
      now = battle.time,
      wounds = (s.wounds && s.wounds.length) || 0;
    if (s.suppressedUntil > now) {
      if (!e.fireSince) {
        e.fireSince = now;
        e.fireWounds = wounds;
      }
      return;
    }
    if (!e.fireSince) return;
    var secs = now - e.fireSince;
    e.fireSince = 0;
    if (wounds === e.fireWounds) relief('survived', s, battle, { seconds: secs });
  }
  /* Where a man without his own target should be looking and shooting. */
  function knownThreat(s, battle) {
    var contact = squadContact(s, battle);
    if (contact) return { x: contact.x, z: contact.z };
    var e = state(s);
    return e.lastSeen || null;
  }

  /* ---- urgency ------------------------------------------------------------------------------ */

  /* The one writer of `_combatUrgentUntil`, until when a man moves with urgency (sprint pace, module 11).
     Engagement's assault rush and the urgent-cover drill (module 44, on the afterDrill slot) come through
     here. */
  function markUrgent(s, battle, seconds) {
    s._combatUrgentUntil = battle.time + seconds;
  }
  function clearUrgent(s) {
    s._combatUrgentUntil = 0;
  }

  /* ---- the gun ---------------------------------------------------------------------------------
     The emplaced-gun flag (`setUp`, `eng.setUpSince`) and the readiness floor (`eng.fireReadyAt`) are
     Engagement's. Other layers that interrupt the gun (a reload or stoppage, a sidearm draw, a
     released firing station) say so through these calls, never by writing the fields. */
  // The gun is not set up any more: the emplacing clock is kept, as a reload or a stoppage leaves it.
  function interruptGun(s) {
    s.setUp = false;
  }
  // The gun is taken off its mount: set-up and the emplacing clock both restart (a sidearm draw).
  function unemplaceGun(s) {
    s.setUp = false;
    state(s).setUpSince = 0;
  }
  /* ---- firing stations (module 20 claims and releases them) ---------------------------------------- */
  // A firing station was claimed: the cover and suppress order he held are dropped.
  function stationClaimed(s) {
    if (!s.eng) return;
    s.eng.cover = null;
    s.eng.suppressOrder = false;
  }
  // A firing station was released: the look direction it set goes, and the gun is no longer set up.
  function stationLeft(s) {
    s._faceHint = null;
    s.setUp = false;
  }
  /* Player camera input uses Engagement's existing facing hint instead of creating a second writer. */
  function playerFace(s, point) {
    if (!s) return false;
    s._faceHint = point && isFinite(+point.x) && isFinite(+point.z) ? { x: +point.x, z: +point.z } : null;
    return true;
  }
  // No shot before `until` (sim seconds); never brings the floor forward.
  function delayFire(s, until) {
    var e = s.eng; // a man Engagement has not met yet has no floor to raise
    if (!e) return;
    e.fireReadyAt = Math.max(+e.fireReadyAt || 0, until);
  }

  /* Is the squad on the enemy's heels: shooting at him now (`inContact`, fire control, which blinks with every gap in
     a hedge) or had eyes on him within the time a man holds his sector after losing sight (ALERT_HOLD), by the
     squad's own picture (Perception's record, with its age). An advancing man moves crouched while it is true.
     Read raw, `inContact` stood a whole squad up and knelt it again on every blink; with the reaction to a shared
     contact that was half of the stance changes left once cover was fixed. `?contactStance=0` is the raw rule,
     for a paired A/B. */
  var CONTACT_STANCE = !(
    typeof location !== 'undefined' && /[?&]contactStance=0\b/.test(location.search || '')
  );
  /* Is the squad's fight still live? This is deliberately aggregate/Meso information, not the
     personal contact view used below for a man's aim and fire-control decisions. */
  /* Fire control, stance and the firefight's ground game moved verbatim to
     battle/modules/19b-engagement-fire-stance.js: the per-soldier fire-permission layer
     (fireControlOf/fireAuthorized/fireControlPreparing, underFireNow), the stance engine
     (seesFrom/seeingStance/applyStance/commitStance/requestStance/holdStance), fire permission and suppression (movingTooFast/fireAllowed/tryFire/suppress),
     fire-control targeting and observation (fireControlTarget/firingLineClear/proneLineClear/
     crestPrepPoint/fireControlObservation/fireControlReady/prepareFireControl) and the fire
     position (PORT_ON/portTarget/
     portLines/portSolve/station/legacyStation). This file keeps the machine they serve: STATES,
     REQUESTS, transition, move and the drill, plus every constant its export's tuning reads.
     The wiring is the same reversed install as the cover and stress modules: the ctx below
     (_engagementFireStanceCtx) carries the closure utilities and those kept constants, the
     attach sink (_engagementFireStanceAttach) takes the implementation back, and until the
     module loads the delegating closures throw - a chain without the module says so on the
     first stance or fire decision instead of fielding men who neither kneel nor shoot. */
  var fireStanceApi = null;
  root._engagementFireStanceAttach = function (api) {
    if (!api || typeof api.fireAllowed !== 'function' || typeof api.commitStance !== 'function') return false;
    fireStanceApi = api;
    return true;
  };
  root._engagementFireStanceCtx = function () {
    return {
      root: root,
      SA: SA,
      state: state,
      mind: mind,
      dist: dist,
      posOf: posOf,
      field: field,
      jitter: jitter,
      statScale: statScale,
      combatThreat: combatThreat,
      facingError: facingError,
      squadContact: squadContact,
      knownThreat: knownThreat,
      noteShock: noteShock,
      shockUntil: shockUntil,
      transition: transition,
      move: move,
      holdPosition: holdPosition,
      AIM_CONE: AIM_CONE,
      AIM_SETTLE: AIM_SETTLE,
      ALERT_HOLD: ALERT_HOLD,
      ALERT_LATCH: ALERT_LATCH,
      CONTACT_STANCE: CONTACT_STANCE,
      COVER_FIRE: COVER_FIRE,
      COVER_STANCE: COVER_STANCE,
      GUNNER_SETUP: GUNNER_SETUP,
      MOVE_FIRE_FRACTION: MOVE_FIRE_FRACTION,
      PRONE_HOLD: PRONE_HOLD,
      proneRole: proneRole,
      STANCE_HOLD: STANCE_HOLD,
      SUPPRESS_BURST: SUPPRESS_BURST,
      SUPPRESS_PAUSE: SUPPRESS_PAUSE,
      USEFUL_COVER: USEFUL_COVER
    };
  };
  function fireStanceImpl() {
    if (!fireStanceApi)
      throw new Error(
        '[ENGAGE] fire/stance system missing: battle/modules/19b-engagement-fire-stance.js must load after engagement.js'
      );
    return fireStanceApi;
  }
  /* Delegating closures with the pre-split names and signatures. */
  function engagementLive(s, battle) {
    return fireStanceImpl().engagementLive(s, battle);
  }
  function squadOnHeels(s, battle) {
    return fireStanceImpl().squadOnHeels(s, battle);
  }
  function underFireNow(s, battle) {
    return fireStanceImpl().underFireNow(s, battle);
  }
  function fireAuthorized(s, battle) {
    return fireStanceImpl().fireAuthorized(s, battle);
  }
  function fireControlPreparing(s, battle) {
    return fireStanceImpl().fireControlPreparing(s, battle);
  }
  function seesFrom(pt, stance, target, battle) {
    return fireStanceImpl().seesFrom(pt, stance, target, battle);
  }
  function seeingStance(s, battle, want, at) {
    return fireStanceImpl().seeingStance(s, battle, want, at);
  }
  function applyStance(s, stance) {
    return fireStanceImpl().applyStance(s, stance);
  }
  function commitStance(s, battle, stance, seconds, reason) {
    state(s).transitStance = null;
    return fireStanceImpl().commitStance(s, battle, stance, seconds, reason);
  }
  function requestStance(s, battle, stance, seconds) {
    return fireStanceImpl().requestStance(s, battle, stance, seconds);
  }
  function commitStanceRespectHold(s, battle, stance, seconds, reason) {
    return fireStanceImpl().commitStanceRespectHold(s, battle, stance, seconds, reason);
  }
  function holdStance(s, battle) {
    return fireStanceImpl().holdStance(s, battle);
  }
  function inCover(s, battle) {
    return fireStanceImpl().inCover(s, battle);
  }
  function fightingStance(s, battle, distanceToTarget, coverValue) {
    return fireStanceImpl().fightingStance(s, battle, distanceToTarget, coverValue);
  }
  function fireAllowed(s, battle) {
    return fireStanceImpl().fireAllowed(s, battle);
  }
  function tryFire(s, battle) {
    if (root.BattleGrenades && root.BattleGrenades.on() && root.BattleGrenades.pendingOf(s, battle))
      return false;
    return fireStanceImpl().tryFire(s, battle);
  }
  function suppress(s, battle, point) {
    if (root.BattleGrenades && root.BattleGrenades.on() && root.BattleGrenades.pendingOf(s, battle))
      return false;
    return fireStanceImpl().suppress(s, battle, point);
  }
  function firingLineClear(s, target, pt, stance, battle) {
    return fireStanceImpl().firingLineClear(s, target, pt, stance, battle);
  }
  function crestPrepPoint(s, target, battle) {
    return fireStanceImpl().crestPrepPoint(s, target, battle);
  }
  function fireControlObservation(s, battle) {
    return fireStanceImpl().fireControlObservation(s, battle);
  }
  function suppressionStance(s, battle, point) {
    return fireStanceImpl().suppressionStance(s, battle, point);
  }
  function fireControlReady(s, battle) {
    return fireStanceImpl().fireControlReady(s, battle);
  }
  function prepareFireControl(s, battle) {
    return fireStanceImpl().prepareFireControl(s, battle);
  }
  function station(s, battle) {
    return fireStanceImpl().station(s, battle);
  }
  var ALERT_LATCH = !(typeof location !== 'undefined' && /[?&]alertHold=0\b/.test(location.search || ''));
  function parseCombatHandoff(search) {
    return !/[?&]combatHandoff=(?:0|off|false)(?:&|#|$)/i.test(search || '');
  }
  var COMBAT_HANDOFF_ON = parseCombatHandoff(typeof location !== 'undefined' ? location.search || '' : ''),
    COMBAT_HANDOFF_QUIET = 2.5;
  // How much of his running pace a crawl covers (module 11's gait table), 0.23 without it.
  var COVER_FIRE = !(typeof location !== 'undefined' && /[?&]coverFire=0\b/.test(location.search || ''));
  var COVER_STANCE = !(typeof location !== 'undefined' && /[?&]coverStance=0\b/.test(location.search || ''));
  /* ---- cover (battle/modules/19-engagement-cover-positions.js) ------------------------------ */

  /* Cover is a set of physical stand slots, shared by engagement and survival routes. Claims
     last for the actual bound/occupancy, never a clock lease. This owner chooses/reserves cover;
     Movement Resolver remains the only writer of physical destinations.

     The cover subsystem moved verbatim to the sub-module. Every module file loads AFTER this
     file in both chains (the page appends the discovered modules after the core scripts; the
     harness loads them after the runtime block), so - unlike 15m handing a factory to 16 - this
     file cannot call the factory at load time. It publishes the ctx the moved bodies consume
     (its closure utilities plus the COVER_* constants, which stay here: tuning reads them and
     the export reads spacing) and an attach sink, and the sub-module installs the
     implementation back into this file at its own load time. Until then every cover name
     resolves through coverImpl(), which throws: a chain that loads engagement.js without the
     cover module has no cover system and must say so, not silently field soldiers in the open. */
  var COVER_SPACING = 1.8,
    COVER_CELL = 2,
    coverApi = null;
  root._engagementCoverAttach = function (api) {
    if (!api || typeof api.findCover !== 'function' || typeof api.reserveCover !== 'function') return false;
    coverApi = api;
    return true;
  };
  root._engagementCoverCtx = function () {
    return {
      root: root,
      dist: dist,
      posOf: posOf,
      field: field,
      state: state,
      SA: SA,
      seesFrom: seesFrom,
      USEFUL_COVER: USEFUL_COVER,
      COVER_RANGE: COVER_RANGE,
      COVER_FIRE: COVER_FIRE,
      COVER_SPACING: COVER_SPACING,
      COVER_CELL: COVER_CELL
    };
  };
  function coverImpl() {
    if (!coverApi)
      throw new Error(
        '[ENGAGE] cover system missing: battle/modules/19-engagement-cover-positions.js must load after engagement.js'
      );
    return coverApi;
  }
  /* Delegating closures with the pre-split names and signatures: every internal call site and
     both export objects below keep calling exactly these. */
  function findCover(s, battle, opts) {
    return coverImpl().findCover(s, battle, opts);
  }
  function beginCoverSearch(s, battle) {
    var e = state(s);
    if (battle.time < (+e._urgentCoverSearchAt || 0)) return false;
    e._urgentCoverSearchAt = battle.time + 0.9 * statScale(s, 'coverSearch');
    return true;
  }
  function resetCoverSearch(s) {
    if (s.eng) s.eng._urgentCoverSearchAt = 0;
  }
  /* S1 has its own lab-tunable search clock so urgent cover keeps its independent timing. */
  function beginPersonalCoverSearch(s, battle) {
    var e = state(s);
    if (battle.time < (+e._personalCoverSearchAt || 0)) return false;
    e._personalCoverSearchAt = battle.time + COVER_TUNING.searchInterval * statScale(s, 'coverSearch');
    return true;
  }
  function coverTravelWindow(s, cover, personal) {
    var speed = +s.crouchRunSpeed || +s.runSpeed || +s.speed || 3;
    /* A personal move must also reach the wall in the baseline lab, where
       the native integrator applies crouch pace to the actor's base speed. */
    var pace = personal
      ? Math.min(speed, Math.max(0.5, (+s.speed || speed) * COVER_TUNING.personalPaceFraction))
      : Math.max(2.4, speed);
    return Math.max(2, cover.distance / pace + 1);
  }
  function currentCover(s, battle) {
    return coverImpl().currentCover(s, battle);
  }
  function releaseCover(s, battle, kind) {
    return coverImpl().releaseCover(s, battle, kind);
  }
  function reserveCover(s, battle, slot, kind) {
    return coverImpl().reserveCover(s, battle, slot, kind);
  }
  function coverCandidates(s, battle, threat, maxRange) {
    return coverImpl().coverCandidates(s, battle, threat, maxRange);
  }
  function coverCandidatesWhere(s, battle, threat, maxRange, keep) {
    return coverImpl().candidatesWhere(s, battle, threat, maxRange, keep);
  }
  function coverSnapshot(battle) {
    return coverImpl().coverSnapshot(battle);
  }
  function warmCover(battle) {
    return coverImpl().warm(battle);
  }

  /* ---- fire discipline --------------------------------------------------------------------- */

  var STATES = {
    advance: {
      meaning: 'Follow the squad order, upright only on a quiet march',
      enteredBy: 'initialisation, alert sector clear, station release',
      exits: 'target -> orient; authorised bound -> bound/assault; shared contact -> alert',
      rate: '0.15 s',
      next: [
        'orient',
        'bound',
        'assault',
        'alert',
        'pinned',
        'engage',
        'withdraw',
        'station',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    },
    orient: {
      meaning: 'Halt and recognise the target before firing',
      enteredBy: 'contact acquisition or a changed threat sector',
      exits: 'target lost -> alert; until elapsed -> decide; urgent cover -> bound',
      rate: '0.15 s',
      next: ['alert', 'pinned', 'engage', 'bound', 'withdraw', 'station', 'cower', 'flee', 'freeze', 'rage']
    },
    bound: {
      meaning: 'Move to chosen cover within its travel window',
      enteredBy: 'cover decision, authorised fireteam bound, urgent-cover request',
      exits: 'arrival -> engage; missing/unreachable/overdue cover -> decide',
      rate: '0.15 s',
      next: ['bound', 'alert', 'pinned', 'engage', 'withdraw', 'station', 'cower', 'flee', 'freeze', 'rage']
    },
    engage: {
      meaning: 'Hold position and stance, aim and fire',
      enteredBy: 'decide, cover arrival, assault end',
      exits: 'target lost -> alert; suppression -> pinned; review -> decide; order -> bound/assault',
      rate: '0.15 s',
      next: [
        'engage',
        'orient',
        'bound',
        'assault',
        'alert',
        'pinned',
        'withdraw',
        'station',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    },
    pinned: {
      meaning: 'Stay low and still under suppression',
      enteredBy: 'suppressed in the open during decide/engage',
      exits: 'suppression lifted -> decide/alert; changed sector -> orient; urgent cover -> bound',
      rate: '0.15 s',
      next: [
        'pinned',
        'orient',
        'alert',
        'engage',
        'bound',
        'withdraw',
        'station',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    },
    assault: {
      meaning: 'Complete one authorised short rush',
      enteredBy: 'ordered bound without cover',
      exits: 'arrival/close target/deadline/unreachable -> engage; no goal/target -> alert',
      rate: '0.15 s',
      next: ['alert', 'engage', 'bound', 'pinned', 'withdraw', 'station', 'cower', 'flee', 'freeze', 'rage']
    },
    alert: {
      meaning: 'Hold and watch the last known threat sector',
      enteredBy: 'target lost, shared-contact request',
      exits: 'reacquired -> orient; order -> bound/assault; expired quiet sector -> advance',
      rate: '0.15 s; suppressor renews until by SUPPRESS_HOLD',
      next: [
        'orient',
        'bound',
        'assault',
        'advance',
        'alert',
        'engage',
        'pinned',
        'withdraw',
        'station',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    },
    withdraw: {
      meaning:
        'Withdraw under squad retreat authority or make a local break-contact move to the squad anchor',
      enteredBy: 'squad retreat override; no-cover out-of-range break contact',
      exits: 'squad retreat ends/local threat clears or closes -> advance/orient; station claim -> station',
      rate: '0.15 s',
      next: [
        'withdraw',
        'advance',
        'station',
        'orient',
        'bound',
        'assault',
        'alert',
        'engage',
        'pinned',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    },
    cower: {
      meaning: 'Go to ground under fire and stay down: no aimed fire, no advance (rattled, ?stressAct=cower)',
      enteredBy: 'rattled and under fire',
      exits:
        'calm below rattled, or fire quiet for COWER_QUIET -> advance; broken -> flee/freeze/rage; squad retreat -> withdraw',
      rate: '0.15 s',
      next: ['advance', 'withdraw', 'station', 'flee', 'freeze', 'rage']
    },
    flee: {
      meaning:
        'Break for good: leave the weapons, run to the last safe point, wait there for a retreating squad, run home when one comes, an enemy gets near or the wait is over, and be issued a weapon at base (broken, ?stressAct=flee)',
      enteredBy: 'broken, where there is something to run from',
      exits:
        'issued a weapon at base -> advance (a man of a retreating squad again); nothing else, not even calm',
      rate: '0.15 s',
      next: ['advance']
    },
    freeze: {
      meaning: 'Break and stop: dazed, down where he is, no fire, no orders (broken, ?stressAct=freeze)',
      enteredBy: 'broken, under fire or with nowhere to go',
      exits:
        'bounded freezeUntil expires -> reassess into cower/flee/rage or advance; squad retreat -> withdraw',
      rate: '0.15 s',
      next: ['advance', 'withdraw', 'station', 'cower', 'flee', 'rage']
    },
    rage: {
      meaning:
        "Break and charge the nearest enemy, firing on the move, and strike at arm's length (broken, ?stressAct=rage)",
      enteredBy: 'broken, an enemy within RAGE_RANGE and a weapon to use',
      exits:
        'calm below broken for REACT_MIN, or no enemy within RAGE_REACH -> advance; squad retreat -> withdraw',
      rate: '0.15 s',
      next: ['advance', 'withdraw', 'station']
    },
    station: {
      meaning: 'Use the claimed building firing station',
      enteredBy: 'tactical-position override',
      exits: 'station release -> advance; squad retreat -> withdraw',
      rate: '0.15 s',
      next: [
        'station',
        'withdraw',
        'advance',
        'orient',
        'bound',
        'assault',
        'alert',
        'engage',
        'pinned',
        'cower',
        'flee',
        'freeze',
        'rage'
      ]
    }
  };
  STATES.throw = {
    meaning: 'Hold the committed grenade windup; simulation clock owns release',
    enteredBy: 'Engagement decide commits a legal carried grenade',
    exits: 'release -> engage/alert; self preservation can interrupt the drill without cancelling release',
    rate: '0.15 s; release is independent of AI ticks',
    next: ['throw', 'engage', 'alert', 'advance', 'withdraw', 'station', 'cower', 'flee', 'freeze', 'rage']
  };
  ['orient', 'bound', 'engage', 'pinned', 'alert'].forEach(function (name) {
    STATES[name].next.push('throw');
  });
  /* External requests have explicit entry effects. They formerly bypassed enter(), so applying
     normal drill resets here would change the fight. Keep their clocks and incidental fields
     exactly as before; the transition record adds provenance without changing moveReason. */
  var REQUESTS = {
    'urgent-cover': {
      from: !/[?&]firstContactResponse=0(?:&|#|$)/.test((root.location && root.location.search) || '')
        ? ['pinned', 'engage', 'orient', 'alert', 'advance']
        : ['pinned', 'engage', 'orient'],
      next: 'bound',
      reason: 'suppressed cover move'
    },
    'station-release': { from: ['station'], next: 'advance', reason: 'firing station released' }
  };
  function requestState(s, battle, request, seconds) {
    var rule = REQUESTS[request],
      e = state(s);
    if (!rule) throw new Error('Unknown Engagement state request: ' + request);
    if (rule.from.indexOf(e.state) < 0)
      throw new Error('Illegal Engagement request transition: ' + e.state + ' / ' + request);
    transition(s, battle, rule.next, seconds, rule.reason, request);
  }
  function transition(s, battle, next, seconds, why, entry) {
    var e = state(s),
      from = e.state;
    entry = entry || 'drill';
    if (!STATES[from] || !STATES[next] || STATES[from].next.indexOf(next) < 0)
      throw new Error('Illegal Engagement transition: ' + from + ' -> ' + next);
    if (
      e.ownCover &&
      ['advance', 'withdraw', 'station', 'cower', 'flee', 'freeze', 'rage', 'pinned', 'throw'].indexOf(
        next
      ) >= 0 &&
      !(next === 'pinned' && pinnedKeepsCover()) &&
      !keepsOwnCoverThrough(from, next)
    )
      releaseOwnCover(s, battle, 'transition:' + next + ' ' + (why || next));
    if (from !== next || entry !== 'drill')
      e.transition = { from: from, to: next, at: battle.time, reason: why || next, entry: entry };
    if (entry !== 'drill') {
      e.state = next;
      if (entry === 'station-release') {
        e.cover = null;
        e.setUpSince = 0;
      } else {
        e.since = battle.time;
        e.until = battle.time + seconds;
      }
      return;
    }
    if (e.state !== next) {
      if (next !== 'withdraw') e.withdrawPoint = null;
      /* A gun that leaves its firing position has to be emplaced again before it counts as set up. */
      if (next !== 'engage' && next !== 'station') e.setUpSince = 0;
      e.state = next;
      e.since = battle.time;
      e.moveReason = why || next;
      if (next !== 'assault') e.assaultGoal = null;
      e.urgentBound = false;
      if (next !== 'bound') e.pinCrawl = false;
      if (why)
        telemetry(battle, 'decision-engagement', {
          soldier: s.id,
          faction: s.faction,
          role: s.role,
          squad: s.squad && s.squad.id,
          state: next,
          why: why
        });
    }
    e.until = battle.time + (seconds || 0);
  }
  /* Engagement describes combat movement; the Movement Resolver decides whether it wins. */
  function move(s, battle, p, kind, ttl) {
    var reason = state(s).moveReason || state(s).state;
    if (root.BattleMovementResolver)
      return root.BattleMovementResolver.proposeCombat(s, p, battle, kind, ttl, {
        source: 'engagement',
        reason: reason
      });
    /* Isolated unit harness fallback: production loads the resolver before any AI tick. */
    s.destination = { x: p.x, z: p.z };
    if (root.BattleNavigation) root.BattleNavigation.invalidateNavCache(s);
    return null;
  }
  function holdPosition(s, battle) {
    var p = posOf(s);
    move(s, battle, { x: p.x, z: p.z }, 'hold');
  }
  function orderPoint(s) {
    if (s._fireteamDestination) return s._fireteamDestination;
    if (s.orderDestination) return s.orderDestination;
    return SA().formationSlot(s.squad, s, s.slotIndex);
  }
  function followOrders(s, battle, urgent) {
    /* Squad Leader already published this persistent order. Micro relinquishes combat authority;
       it must not republish the Squad Leader's point once per soldier tick. */
    if (root.BattleMovementResolver) return;
    var pt = orderPoint(s);
    SA().setDestination(s, pt, battle, !!urgent);
  }

  /* Fire-control preparation uses the live unit only when this man personally has it. If his
     direct sight just blinked (for example after HOLD FIRE puts him prone), a recent *seen* belief
     may stand in as a position-only proxy at the recorded last-known point. Told/heard beliefs never
     become a target object, so no hidden live position leaks through the readiness calculation. */

  /* ---- what stress does to a man (module 17 numbers, `?stressAct=cower,flee,freeze,rage`) ---------------------------
     On by default (`?stressAct=0` disables all; a comma list enables exactly those named). A rattled man under fire goes to ground (`cower`). A broken man stops
     fighting the way he was and does one of three things: runs (`flee`: to cover away from the threat, or the rear),
     stops where he is (`freeze`) or charges the nearest enemy (`rage`). Which one is his temper (three fixed unit
     hashes of his faction and id, module 17 `view`) weighed against the situation: running needs something to run from,
     stopping fits being under fire, charging needs an enemy within RAGE_RANGE and a weapon. Deterministic, never the
     combat RNG (a charge's blow does draw it, as a shot does: that is resolution, not the choice). They are states
     here, declared in STATES with their transitions; module 17 still writes only `mind`, and the Squad Leader hears of
     them through the squad report (`reacting`), not by reading a man. A squad that is already retreating is not
     reacted for: the retreat order outranks every drill, as it does for a man in a firefight. */
  var ACT = (function () {
    var m = /[?&]stressAct=([^&#]*)/.exec((typeof location !== 'undefined' && location.search) || ''),
      v = m ? decodeURIComponent(m[1]).toLowerCase() : 'all',
      out = { cower: false, flee: false, freeze: false, rage: false, any: false };
    if (v === '1' || v === 'on' || v === 'all') v = 'cower,flee,freeze,rage';
    if (v && v !== '0' && v !== 'off')
      v.split(',').forEach(function (k) {
        if (k in out && k !== 'any') out[k] = true;
      });
    out.any = out.cower || out.flee || out.freeze || out.rage;
    return out;
  })();
  var ACTING = { cower: 1, flee: 1, freeze: 1, rage: 1 };
  /* Rage lock (on by default since 2026-10-02; `?rageLock=0` is the old charge): the charge measures the enemy the break
     measured. Off, the break
     reads the squad's trouble and the charge his own target first, so a man whose target is past RAGE_REACH while the
     squad's contact is inside RAGE_RANGE breaks into rage and gives it up on the same tick, every tick (and each break
     renews the guard). On, the charge goes for the nearer of the two, so it cannot end on the tick it began. */
  var RAGE_LOCK = !/[?&]rageLock=0(?:&|#|$)/.test((typeof location !== 'undefined' && location.search) || '');
  /* Charge guard (on by default since 2026-10-02; `?rageGuard=0` is the old guard): the berserk guard lasts the charge,
     from the break until he is within MELEE_RANGE of the man he charges, he dies or the rage ends. Off, it lasts RAGE_GUARD_SECONDS from the
     break, whether or not the charge does. */
  var RAGE_GUARD_CHARGE = !/[?&]rageGuard=0(?:&|#|$)/.test(
    (typeof location !== 'undefined' && location.search) || ''
  );
  /* Rage trance (on by default since 2026-10-02; `?rageTrance=0` is the old rage): rage is a trance, final like a flee. Calm does not end it: only his death, or nobody left within
     RAGE_REACH to charge, and his squad's retreat does not take him back. For the whole of it he takes RAGE_TRANCE_GUARD
     of every hit, runs RAGE_SPEED faster (a leg wound does not slow him) and shoots a RAGE_AIM group. The damage the
     guard held back is a debt: when the trance ends and he is still alive, it comes due at once (`BattleWounds.succumb`),
     and if it takes him to the wound model's collapse line he dies of his wounds. Off, rage ends REACT_MIN after he calms below broken, a retreat ends it, and he moves and shoots as anyone. */
  var RAGE_TRANCE = !/[?&]rageTrance=0(?:&|#|$)/.test(
    (typeof location !== 'undefined' && location.search) || ''
  );
  var ACT_TUNING = {
    COWER_QUIET: 3, // cower: he stays down until the fire on him has been quiet this long
    REACT_MIN: 4, // a break lasts at least this long: nobody snaps out of it in a tick
    FLEE_ARRIVED: 1.5, // he is at his refuge this near it
    FLEE_REPICK: 4, // seconds without headway that count as one try ...
    FLEE_TRIES: 2, // ... after this many a man who cannot reach his refuge waits where he is
    FLED_WAIT: 180, // at his refuge a fled man waits this long for a retreating squad, then goes home on his own
    FLED_ENEMY_NEAR: 80, // an enemy known this near him sends him home at once
    FLED_SAFE: 80, // a refuge is safe when no known enemy is this near it, else he goes to his squad's home
    FLED_HOME_RADIUS: 12, // he is at base this near his squad's home point: he is issued a weapon again
    FLEE_NO_THREAT: 0.3, // running from nothing in particular: how much his temper to flee counts
    FREEZE_NOT_UNDER_FIRE: 0.7, // stopping when nobody is shooting at him: how much his temper to freeze counts
    TROUBLE_AGE: 20, // a sighting this old still counts as where the trouble is
    RAGE_RANGE: 120, // an enemy this near can set him off (about a quarter of a minute at a run)
    RAGE_REACH: 160, // and he gives up the charge when none is within this
    MELEE_RANGE: 2.2,
    MELEE_PERIOD: 1.4, // seconds between blows
    MELEE_HIT: 0.6, // chance a blow lands (the combat RNG, as a shot's roll is)
    MELEE_ENERGY: 0.8, // of a rifle round's wound
    MELEE_POWER: 0.6, // and of its chance to drop him
    RAGE_GUARD_SECONDS: 5, // a man who goes berserk takes less from every hit for this long ...
    RAGE_GUARD_SCALE: 0.25, // ... a quarter of the damage, of the chance to drop him and of the bleed
    RAGE_TRANCE_GUARD: 0.125, // ?rageTrance=1: in the trance the guard is stronger, an eighth of every hit
    RAGE_SPEED: 1.4, // ?rageTrance=1: his gait speed in the trance, against the same gait out of it
    RAGE_AIM: 0.5 // ?rageTrance=1: his shot group in the trance (a broken man's is up to 1.8 wider, a moving man's 1.55)
  };
  /* Stress reactions moved verbatim to battle/modules/19a-engagement-stress-reactions.js (the
     ACT, ACTING, RAGE and ACT_TUNING block above stays here: the export's tuning reads it). This
     file publishes the ctx the moved bodies consume plus an attach sink, and the module calls
     its own factory at ITS load time and installs the ten names back into this file - the same
     reversed wiring as the cover module, because every module file loads after this one in both
     chains. Until then the delegating closures below throw: a chain that loads engagement.js
     without the stress module says so on the first reaction instead of silently fielding men
     who cannot break. */
  var stressApi = null;
  root._engagementStressAttach = function (api) {
    if (!api || typeof api.reaction !== 'function' || typeof api.guardOnHit !== 'function') return false;
    stressApi = api;
    return true;
  };
  root._engagementStressCtx = function () {
    return {
      root: root,
      SA: SA,
      state: state,
      mind: mind,
      dist: dist,
      posOf: posOf,
      clamp: clamp,
      telemetry: telemetry,
      combatThreat: combatThreat,
      commitStance: commitStance,
      commitStanceRespectHold: commitStanceRespectHold,
      facingError: facingError,
      holdPosition: holdPosition,
      markUrgent: markUrgent,
      move: move,
      relief: relief,
      squadContact: squadContact,
      transition: transition,
      ACT: ACT,
      ACTING: ACTING,
      ACT_TUNING: ACT_TUNING,
      AIM_CONE: AIM_CONE,
      PRONE_HOLD: PRONE_HOLD,
      proneRole: proneRole,
      RAGE_GUARD_CHARGE: RAGE_GUARD_CHARGE,
      RAGE_LOCK: RAGE_LOCK,
      RAGE_TRANCE: RAGE_TRANCE
    };
  };
  function stressImpl() {
    if (!stressApi)
      throw new Error(
        '[ENGAGE] stress reactions missing: battle/modules/19a-engagement-stress-reactions.js must load after engagement.js'
      );
    return stressApi;
  }
  /* Delegating closures with the pre-split names and signatures: every internal call site and
     the export object below keep calling exactly these. */
  function reactionState(s) {
    return stressImpl().reactionState(s);
  }
  function reacting(s) {
    return stressImpl().reacting(s);
  }
  function reaction(s, battle) {
    return stressImpl().reaction(s, battle);
  }
  function guardOnHit(victim, battle, damage) {
    return stressImpl().guardOnHit(victim, battle, damage);
  }
  function entranced(s) {
    return stressImpl().entranced(s);
  }
  function noteKill(by) {
    stressImpl().noteKill(by);
  }
  function finishFreeze(s, battle, why) {
    stressImpl().finishFreeze(s, battle, why);
  }
  function fledPhase(s) {
    return stressImpl().fledPhase(s);
  }
  function fledTick(s, battle) {
    return stressImpl().fledTick(s, battle);
  }
  function releaseFled(s, battle, why) {
    return stressImpl().releaseFled(s, battle, why);
  }
  function restoreFledForceCount(s, battle, why) {
    return stressImpl().restoreFledForceCount(s, battle, why);
  }

  /* ---- per-soldier update ------------------------------------------------------------------ */

  /* Declared extension point: drills layered on the state machine attach here (see squad-ai.js
     extensionPoints) instead of replacing updateSoldier. */
  var EXT = root.BattleExtensionPoints
    ? root.BattleExtensionPoints({ afterDrill: ['combat-urgency'] })
    : { attach: function () {}, run: function () {}, order: {} };
  function updateSoldier(s, battle) {
    traceFireDecision(s, battle, 'micro-update');
    var result = runDrill(s, battle);
    /* Combat-urgency/shared-contact drills must not re-arm the facing layer after freeze() deliberately
       cleared it. Other reactions keep their existing extension behavior. */
    if (s && battle && !s.dead && reactionState(s) !== 'freeze') EXT.run('afterDrill', s, battle);
    return result;
  }
  function runDrill(s, battle) {
    var e = state(s),
      role = roleOf(s),
      now = battle.time;
    currentCover(s, battle);
    fireSpell(s, battle);
    if (ALERT_LATCH) {
      var liveFight = engagementLive(s, battle);
      if (liveFight) {
        e.handoffQuietSince = null;
        if (s.target) e.engaged = true;
      } else if (e.engaged && COMBAT_HANDOFF_ON) {
        if (e.handoffQuietSince == null) e.handoffQuietSince = now;
        if (now - e.handoffQuietSince >= COMBAT_HANDOFF_QUIET) {
          e.engaged = false;
          e.handoffQuietSince = null;
          telemetry(battle, 'decision-combat-handoff', {
            faction: s.faction,
            squad: s.squad && s.squad.id,
            soldier: s.id,
            quietSeconds: COMBAT_HANDOFF_QUIET
          });
        }
      } else {
        e.engaged = false;
        e.handoffQuietSince = null;
      }
    }

    /* If the continuous-quiet handoff just released an expired alert, do not execute one final
       alert tick and renew a low-posture hold. The release tick is the hand-back to ordinary advance. */
    /* A controlled machine gun on a suppress task stays in its alert state: handing it to advance each tick, only for
       the controller to put it back, zeroed its emplacing clock (`setUpSince`) so it never fired. */
    var gunSuppressing =
      (CONTACT_ACTION_STABLE && controllerCombatTasks.has(s)) ||
      (CONTROLLER_GUNNER &&
        SA().isMachineGun(s) &&
        controllerCombatTasks.has(s) &&
        controllerCombatTasks.get(s).drill === 'suppress');
    /* The soldier chooser (13k): the controller's for a man it holds, the same pure choice otherwise. */
    var microPolicy = root.BattleTacticalSoldierPolicy,
      handback = microPolicy.select(s, battle, 'drill.handoff', {
        enabled: ALERT_LATCH && COMBAT_HANDOFF_ON,
        engaged: !!e.engaged,
        committed: !!gunSuppressing,
        alert: e.state === 'alert',
        expired: now >= e.until
      }).value;
    if (handback) {
      e.cover = null;
      e.threatSector = null;
      e.suppressOrder = false;
      s._faceHint = null;
      transition(s, battle, 'advance', 0, 'sector clear: combat handoff');
    }

    if (s.target) {
      e.contactAt = e.state === 'advance' || e.state === 'alert' ? now : e.contactAt;
      e.lastSeen = { x: posOf(s.target).x, z: posOf(s.target).z };
      e.lastSeenAt = now;
      var sector = threatSector(s, s.target);
      if (e.threatSector != null && sectorDistance(e.threatSector, sector) > 1) {
        /* A threat from a materially different direction is a fresh problem: re-orient. */
        e.fireReadyAt = Math.max(e.fireReadyAt, now + AIM_SETTLE * statScale(s, 'settle'));
        var orientNow = microPolicy.select(s, battle, 'drill.orient', {
          changed: true,
          fighting: e.state === 'engage' || e.state === 'pinned'
        }).value;
        if (orientNow) {
          var secs = recognition(s);
          noteRecognition(s, secs);
          transition(s, battle, 'orient', secs, 'new threat sector');
        }
      }
      e.threatSector = sector;
    }

    /* Squad withdrawal and claimed building stations outrank every individual drill. Both go
       through transition() so the state is honest: the squad counters and the operator readout read it,
       and a man coming off a retreat re-decides instead of resuming a stale firefight state. */
    if (e.fledPhase) return fledTick(s, battle);
    if (entranced(s) && reaction(s, battle)) return; // the trance outranks his squad's retreat, as a flee does
    /* Spec 004 S3: his own retreat (heard, seen or cut off), worked out by module 18b this tick. */
    var PR = root.BattlePersonalRetreat,
      personal = !!(PR && PR.enabled());
    if (personal) PR.update(s, battle);
    if (
      s.squad &&
      (personal
        ? PR.retreating(s, battle) && !controllerBoundRole(s, battle)
        : (s.squad.state === 'retreat' || s.squad.commandPhase === 'retreat') &&
          !controllerBoundRole(s, battle))
    ) {
      if (reactionState(s) === 'freeze') finishFreeze(s, battle, 'squad-retreat');
      e.withdrawPoint = null;
      transition(s, battle, 'withdraw', 0, 'squad withdrawing');
      return withdraw(s, battle);
    }
    /* The retreat set this state, so the retreat's end clears it here, ahead of fire control. A
       leaderless or out-of-earshot man never hears a replacement order, and a held-over HOLD from
       before the retreat would otherwise keep him in prepareFireControl, never reaching the
       'retreat ended' exit in withdraw(). A posture order adopted before the end is void. */
    if (RETREAT_POSTURE_ON && e.state === 'withdraw' && !e.withdrawPoint) {
      e.retreatEndedAt = battle.time;
      transition(s, battle, 'advance', 0, 'retreat ended');
    }
    if (ACT.any && reaction(s, battle)) return;
    if (root.BattleGrenades && root.BattleGrenades.on() && root.BattleGrenades.pendingOf(s, battle))
      return throwing(s, battle);
    if (e.state === 'throw') {
      transition(s, battle, s.target ? 'engage' : 'alert', 0, 'grenade released');
    }
    if (root.BattleTacticalPositions && root.BattleTacticalPositions.update(s, battle)) {
      transition(s, battle, 'station', 0, 'firing station');
      return station(s, battle);
    }
    /* Physiology, reactions, retreat, grenades and stations above are retained. Ordinary cover, assault and
       withdrawal drills below belong to a replacement controller when one owns his squad. */
    var TC = root.BattleTacticalController;
    /* The structure security chain is a retained skill: a man holding one of its soldier orders adopts it
       here (facing, stance, following the order) under a replacement controller as under legacy. Without
       a current order for him this does nothing. */
    var MPS = root.BattleTacticalMarchProvider;
    if (
      TC &&
      MPS &&
      MPS.structure &&
      s.squad &&
      !s.isPlayer &&
      TC.controls(battle, s.squad) &&
      structureObservation(s, battle)
    )
      return;
    if (TC && s.squad && !s.isPlayer && TC.dispatch(battle, s.squad, 'engagement', s)) {
      /* A committed survival displacement is retained execution, including its native arrival and
         failure paths. decide() below refuses new legacy choices for controlled squads. */
      if (e.state === 'bound' && e.urgentBound) {
        traceFireDecision(s, battle, 'urgent-cover-bound');
        return bound(s, battle);
      }
      return controllerCombatTick(s, battle);
    }
    /* Phase E E3b: the legacy drill switch (ambush post, fire-control preparation, the orient/bound/engage/
       pinned/assault/alert/advance drills and decide()'s cover, assault and withdrawal choices) is gone. The
       controller takes every squad (E3c); a man whose squad it has not taken yet (its first tick, a squad
       just formed, a refused switch in backoff) only finishes a committed survival bound (module 44) and
       otherwise makes no decision, as an untaken squad makes no Meso decision (E1). */
    if (e.state === 'bound' && e.urgentBound) {
      traceFireDecision(s, battle, 'urgent-cover-bound');
      return bound(s, battle);
    }
    /* An untaken squad has no controller task, so his own skills may start here too. */
    var untakenTask = { drill: 'untaken', since: battle.time, at: battle.time, reason: 'squad-not-taken' };
    if (soldierSkillTick(s, battle, untakenTask, null)) {
      traceFireDecision(s, battle, untakenTask.reason);
      return;
    }
    traceFireDecision(s, battle, 'squad-not-taken');
  }

  /* The march executor a retreat's end hands a man back to: shock hold, march posture, published orders.
     Since Phase E E3b contact, alert and bound choices are the controller's; this makes none. */
  function advance(s, battle) {
    s.state = 'advance';
    s.setUp = false;
    /* Frozen by what he just saw (a friend down beside him, the leader falling): still and down on one
       knee for the moment it lasts. The hold is renewed each tick and lapses with the shock. */
    if (battle.time < shockUntil(s)) {
      traceFireDecision(s, battle, 'advance-shock-hold');
      noteShock(s, 'advance');
      var here = posOf(s);
      move(s, battle, { x: here.x, z: here.z }, 'hold', 0.25);
      commitStance(s, battle, 'crouch', Math.max(0.5, shockUntil(s) - battle.time));
      return;
    }
    traceFireDecision(s, battle, 'advance-no-target');
    marchPosture(s, battle);
    followOrders(s, battle, false);
  }

  function marchPosture(s, battle) {
    var e = state(s);
    /* Upright only on a quiet march. Contact can blink for one perception/commander tick (especially
       when a spoken callout refreshes the squad picture), so remember the last low-posture reason for the
       same ALERT_HOLD window used by the threat sector. Standing therefore means genuinely quiet, not
       merely "no contact on this one tick". ?contactStance=0 deliberately keeps the old raw control. */
    var lowNow = s.suppressedUntil > battle.time || squadOnHeels(s, battle);
    if (CONTACT_STANCE && lowNow)
      e.advanceLowUntil = Math.max(+e.advanceLowUntil || 0, battle.time + LOW_GAP_HOLD);
    var low = lowNow || (CONTACT_STANCE && battle.time < (+e.advanceLowUntil || 0));
    // An arrived rifleman already lies low. Prepare a crouched march once
    // movement actually has a leg to walk; a prone-hold is such a leg.
    var selectedPosture = root.BattleTacticalSoldierPolicy.select(s, battle, 'posture.march', {
      low: !!low,
      arrivedProne: !!(ARRIVED_PRONE_DOWN && e.stance === 'prone' && s._movementStopReason === 'arrived')
    }).value;
    if (selectedPosture === 'keep') return true;
    if (!holdStance(s, battle))
      transitStance(
        s,
        battle,
        selectedPosture,
        1.0,
        low ? (lowNow ? 'advance:contact-low' : 'advance:contact-hold') : 'advance:quiet'
      );
    return low;
  }

  function structureObservation(s, battle) {
    var P = root.BattleSquadStability && root.BattleSquadStability.localPlan,
      e = state(s),
      o = P && P.structureOrdersOn && P.structureSoldierOrder(s, battle);
    if (
      !o ||
      s.target ||
      squadContact(s, battle) ||
      e.suppressOrder ||
      underFireNow(s, battle) ||
      s.suppressedUntil > battle.time ||
      battle.time < shockUntil(s) ||
      ['bound', 'assault', 'pinned', 'withdraw'].indexOf(e.state) >= 0
    )
      return false;
    var C = root.BattleCommandReception;
    if (
      C &&
      C.movementEnabled &&
      C.movementEnabled() &&
      !C.executionCurrent(s, battle, 'movement', 'soldier:' + String(s.id), s._fireteamAdoptedEnvelope)
    )
      return false;
    if (e.state !== 'advance') transition(s, battle, 'advance', 0, 'adopted structure observation');
    s.state = 'advance';
    if (!holdStance(s, battle)) commitStance(s, battle, 'crouch', 0.5, 'structure observation');
    s._faceHint = Math.hypot(posOf(s).x - o.point.x, posOf(s).z - o.point.z) <= 0.7 ? o.watchPoint : null;
    followOrders(s, battle, false);
    return true;
  }

  function orientExecution(s, battle) {
    var e = state(s);
    holdPosition(s, battle);
    commitStanceRespectHold(
      s,
      battle,
      seeingStance(s, battle, 'crouch'),
      Math.max(0.8, e.until - battle.time),
      'orient'
    );
    e.fireReadyAt = Math.max(e.fireReadyAt, e.since + recognition(s));
    if (battle.time < e.until) traceFireDecision(s, battle, 'recognition-held-fire');
    return battle.time >= e.until;
  }

  /* A soldier-level execution (a bound, a pinned spell, a fire review) has ended. Since Phase E E3b the
     choice of what comes next belongs to the controller's skills; this only hands the man back to the
     engage or alert state they read. The legacy cover, assault, withdrawal and opportunistic grenade
     (module 23 `consider`) choices were deleted. */
  function decide(s, battle, why) {
    transition(s, battle, s.target ? 'engage' : 'alert', 0, 'controller:execution ended');
  }

  function throwing(s, battle) {
    var plan = root.BattleGrenades.pendingOf(s, battle);
    if (!plan) return;
    s.state = 'throw';
    s.setUp = false;
    holdPosition(s, battle);
    s._faceHint = plan.aim;
  }

  function bound(s, battle, fightOnArrival) {
    var e = state(s),
      cover = e.cover;
    s.state = 'engage';
    s.setUp = false;
    if (!cover) {
      decide(s, battle, 'bound without cover');
      return;
    }
    /* Structured recovery consumed here: repeated no-progress against this cover flags it
       unreachable, so abandon the bound and re-decide (alternate cover or fight from here)
       instead of cycling the same destination forever. */
    if (root.BattleMovementProgress && root.BattleMovementProgress.takeUnreachable(s)) {
      root.BattleMovementProgress.noteFailure(s, battle, cover, 'bound-unreachable');
      decide(s, battle, 'bound unreachable');
      return;
    }
    if (
      cover &&
      root.BattleMovementProgress &&
      !root.BattleMovementProgress.candidateAllowed(s, battle, cover)
    ) {
      decide(s, battle, 'cover suppressed');
      return;
    }
    var p = posOf(s),
      d = dist(p.x, p.z, cover.x, cover.z);
    if (d <= (cover.slotId ? 0.35 : COVER_ARRIVED)) {
      if (root.BattleMovementProgress) root.BattleMovementProgress.clearFailuresNear(s, battle, cover);
      if (s.suppressedUntil > battle.time) relief('cover', s, battle, { seconds: battle.time - e.since });
      holdPosition(s, battle);
      e.stanceUntil = 0; // the run's crouch ends here; engage picks the stance he fights in
      transition(s, battle, 'engage', 0, 'reached cover');
      if (fightOnArrival !== false) return engage(s, battle);
      return;
    }
    /* A bound is a dash with its own window (enter: distance over speed plus slack). One that
       overruns it without arriving is not getting there - blocked short of the slot by another
       body, a push, or a stronger order in the resolver - and movement progress cannot see it
       inside its 3 m near band. Treat it as the unreachable case above: mark this cover failed for
       a while and re-decide from where he stands (a live battle held men in `bound` for minutes). */
    if (battle.time >= e.until) {
      if (root.BattleMovementProgress)
        root.BattleMovementProgress.noteFailure(s, battle, cover, 'bound-overran');
      decide(s, battle, 'bound overran');
      return;
    }
    /* A short crouched run to a native cover claim. On a lab-only A/B trial a committed cover
       displacement may be a short DASH when it has a straight
       physically legal segment and enough ground to justify standing up. There is no new permission,
       supporter, or squad movement order. */
    var lab = root.PhaseCCombatLab,
      N = root.BattleNavigation,
      dash =
        !!(lab && lab.movementPace === 'purposeful') &&
        d > 6 &&
        !s.reloading &&
        !s.clearingStoppage &&
        !SA().isMachineGun(s) &&
        !!(N && N.movementClear && N.movementClear(p, { x: cover.x, z: cover.z }));
    /* Defer the native fallback. The resolver may choose a faster safe plan, or decline at final placement. */
    var crawl = e.pinCrawl && s.suppressedUntil > battle.time;
    transitStance(
      s,
      battle,
      crawl ? 'crawl' : dash ? 'stand' : 'crouch',
      Math.max(1, e.until - battle.time),
      crawl ? 'pinned crawl to cover' : dash ? 'purposeful cover dash' : 'cover-bound'
    );
    move(s, battle, { x: cover.x, z: cover.z }, 'cover-bound');
  }

  /* Fire from where he is. Since Phase E E3b the controller's skills choose cover, pinning and assault;
     the legacy re-decide review and the open-ground pin that ran here for an uncontrolled man were deleted. */
  function engage(s, battle) {
    var e = state(s),
      p = posOf(s);
    s.state = 'engage';
    if (!s.target) return;
    var suppressed = s.suppressedUntil > battle.time,
      F = field(),
      here = F ? F.coverPotentialAt(battle.obstacles, p.x, p.z) : 1;

    var d = dist(p.x, p.z, posOf(s.target).x, posOf(s.target).z);
    /* A man who sees a head he cannot hit (fireLineLive) is observing, not fighting: he proposes no hold,
       so the Squad Leader's published order (the anchor's advance, a clearing move) takes him up to a
       position with a line instead of pinning him behind the crest for the rest of the battle. */
    var fighting = fireLineLive(s, e, battle),
      /* Behind low/medium cover the existing shot may be blocked only by
         the soldier's low stance. No enemy transform is invented: a live
         personal target and a true LOS + ballistic ray from the actual
         position are required before Engagement considers standing. */
      canPeek =
        !suppressed &&
        combatThreat(s.target) &&
        dist(p.x, p.z, posOf(s.target).x, posOf(s.target).z) <= SA().engageRange(s) &&
        (firingLineClear(s, s.target, p, 'crouch', battle) ||
          firingLineClear(s, s.target, p, 'stand', battle));
    if (fighting || canPeek) holdPosition(s, battle);
    /* A blocked firing ray deliberately releases Micro's hold so the man
       can advance to a workable place. Do not repeatedly re-impose crouch
       while his autonomous transit owns both stance and gait. */
    var lastGoal = s._movementResolver && s._movementResolver.goal,
      enRoute = !!(
        autonomousMobilityOn() &&
        !fighting &&
        lastGoal &&
        lastGoal.kind === 'formation' &&
        s.destination &&
        Math.hypot(s.destination.x - p.x, s.destination.z - p.z) > 1.5
      );
    if (!enRoute && !holdStance(s, battle))
      commitStance(
        s,
        battle,
        fighting || canPeek ? seeingStance(s, battle, fightingStance(s, battle, d, here)) : 'crouch',
        undefined,
        fighting || canPeek ? undefined : 'engage:observing'
      );
    if (SA().isMachineGun(s)) {
      if (!e.setUpSince) e.setUpSince = battle.time;
      s.setUp = battle.time - e.setUpSince > GUNNER_SETUP * statScale(s, 'setup');
    } else s.setUp = false;
    tryFire(s, battle);
  }

  function pinnedExecution(s, battle) {
    s.state = 'pinned';
    s.setUp = false;
    holdPosition(s, battle);
    commitStance(s, battle, proneRole(s) ? 'prone' : 'crouch', PRONE_HOLD);
    if (s.suppressedUntil - battle.time < 0.4) tryFire(s, battle);
    else traceFireDecision(s, battle, 'suppression-held-fire');
  }

  /* The squad's retreat (Meso owns its movement). The local break-contact withdrawal that legacy decide()
     chose was deleted in Phase E E3b. */
  function withdraw(s, battle) {
    var e = state(s),
      PR = root.BattlePersonalRetreat;
    if (!(PR && PR.enabled() ? PR.retreating(s, battle, true) : s.squad && s.squad.state === 'retreat')) {
      transition(s, battle, 'advance', 0, 'retreat ended');
      return advance(s, battle);
    }
    s.state = 'retreat';
    s.setUp = false;
    e.cover = null;
    /* Retreat posture follows the broader "under fire" window and remembers the last incoming-fire
       evidence for ALERT_HOLD. Bursts separated by a short lull no longer produce stand/crouch bobbing:
       the man only stands after a real quiet interval. */
    var underFire = underFireNow(s, battle);
    if (underFire) e.withdrawLowUntil = Math.max(+e.withdrawLowUntil || 0, battle.time + LOW_GAP_HOLD);
    var withdrawLow = underFire || battle.time < (+e.withdrawLowUntil || 0);
    commitStanceRespectHold(
      s,
      battle,
      withdrawLow ? 'crouch' : 'stand',
      withdrawLow ? 1.0 : 0.5,
      withdrawLow ? 'withdraw:under-fire' : 'withdraw:clear'
    );
    followOrders(s, battle, true);
    if (s.target && dist(posOf(s).x, posOf(s).z, posOf(s.target).x, posOf(s.target).z) < 35)
      tryFire(s, battle);
    else traceFireDecision(s, battle, 'withdraw-no-close-target');
  }

  /* A window is a firing port (`station.port`, built by Navigation from the opening's own metadata; the
     Tactical Positions manager owns the assignment and the bounded pose). Here he posts up on it:
     the stance the sill fits, facing out through the aperture, and each tick the aperture is asked
     whether his eye and his bore really pass through it. When they do not, the pose is corrected inside
     the port's bounds (forward to the wall, along the sill, a stance the port lists) and the post is
     kept. Target loss, a target outside the sector and a closed line never release it: only the manager
     does that. */

  /* ---- per-squad update ------------------------------------------------------------------- */

  /* Who puts fire on the last known position. Preference order: the machine gun first (it is the
     suppressive weapon and it is already static), then whoever was doing it last tick so the job
     does not hop around the squad, then by slot. Men who can see a target of their own, men who
     are moving, pinned, withdrawing or holding a firing station are all excluded - and during a
     bound the movers never double as the base of fire. */
  function assignSuppressors(sq, battle, members, known) {
    var api = SA(),
      personal = !!(api.soldierBeliefsOn && api.soldierBeliefsOn() && api.soldierContact),
      contact = known !== undefined ? known : api.squadContact ? api.squadContact(sq, battle) : null,
      disabled = known === null,
      i,
      s,
      chosen = 0,
      priorSuppressors = [];
    for (i = 0; i < members.length; i++) {
      s = members[i];
      if (!s.dead && !s.isPlayer) {
        if (state(s).suppressOrder) priorSuppressors.push(s);
        state(s).suppressOrder = false;
      }
    }
    if (!disabled && (personal || contact)) {
      var candidates = [];
      for (i = 0; i < members.length; i++) {
        s = members[i];
        if (
          s.dead ||
          s.isPlayer ||
          s.target ||
          (root.BattleTacticalPositions && root.BattleTacticalPositions.current(s)) ||
          (root.BattleAmmunition && !root.BattleAmmunition.available(s))
        )
          continue;
        if (s.suppressedUntil > battle.time) continue;
        var es = state(s);
        if (
          es.state === 'bound' ||
          es.state === 'pinned' ||
          (es.state === 'withdraw' && sq.state === 'retreat') ||
          es.state === 'assault' ||
          ACTING[es.state] === 1
        )
          continue;
        var own = personal ? api.soldierContact(s, battle) : contact;
        if (!own || !isFinite(+own.x) || !isFinite(+own.z)) continue;
        /* A callout or gunshot is enough to orient and prepare a man, not enough to make him
           autonomously hose down a sector. Personal-mode automatic suppression requires his own
           recent visual memory; explicit area-fire / fire-control orders remain separate authority. */
        if (personal && (own.source !== 'seen' || !isFinite(+own.at) || battle.time - +own.at > ALERT_HOLD))
          continue;
        var point = { x: +own.x, z: +own.z };
        /* No job for a man who cannot reach what HE believes - he keeps advancing instead of
           inheriting another man's invisible suppressive sector. */
        if (api.canSuppress && !api.canSuppress(s, point, battle)) continue;
        candidates.push(s);
      }
      candidates.sort(function (a, b) {
        var ga = SA().isMachineGun(a) ? 0 : 1,
          gb = SA().isMachineGun(b) ? 0 : 1;
        if (ga !== gb) return ga - gb;
        var sa = priorSuppressors.indexOf(a) >= 0 ? 0 : 1,
          sb = priorSuppressors.indexOf(b) >= 0 ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return (+a.slotIndex || 0) - (+b.slotIndex || 0);
      });
      for (i = 0; i < candidates.length && chosen < MAX_SUPPRESSORS; i++) {
        state(candidates[i]).suppressOrder = true;
        chosen++;
      }
    }
    if (chosen !== (sq.suppressorCount || 0) && (chosen || sq.suppressorCount))
      telemetry(battle, 'decision-suppress', {
        faction: sq.faction,
        squad: sq.id,
        suppressors: chosen,
        contactAge: contact ? +(battle.time - contact.at).toFixed(1) : null
      });
    sq.suppressorCount = chosen;
    return chosen;
  }

  /* Whether a man's held target is a firefight or only something he can see. Perception owns who was
     seen; Engagement owns whether that is contact the Squad Leader must fight or fight around. A target
     whose sight line clears but whose round would meet the crest or an obstacle first (the trigger-time
     gate's own verdict, one definition) produces no fire, no hits and no cover to take, so counting it as
     contact held the squad's plan lease open, its anchor in place and its course of action at "defend"
     for as long as both sides could see each other's heads. Contact stays live for NO_LINE_GRACE after
     the line closes (a stance change or a step behind a bush must not flap it) and again the moment
     the line opens; incoming fire and suppressors count as contact on their own, below. */
  function fireLineLive(s, e, battle) {
    if (
      EFFECTIVE_FIRE &&
      combatThreat(s.target) &&
      dist(posOf(s).x, posOf(s).z, posOf(s.target).x, posOf(s.target).z) > SA().engageRange(s)
    )
      return false;
    var G = root.BattleDirectFireLOSGate;
    if (!FIRE_LINE_CONTACT || !G || !G.blockReason || !G.blockReason(s, battle)) {
      e.noLineSince = null;
      return true;
    }
    if (e.noLineSince == null) e.noLineSince = battle.time;
    return battle.time - e.noLineSince < NO_LINE_GRACE;
  }
  /* Capability is not the Engagement state name. Count only a personally
     acquired shot or a lawful suppression job that can actually reach its
     reported point. This is a read, never a trigger pull or a target writer. */
  function supportReady(s, battle) {
    var e = s && s.eng,
      ammo = root.BattleAmmunition,
      G = root.BattleDirectFireLOSGate;
    if (
      !s ||
      !e ||
      !battle ||
      s.dead ||
      s.hp <= 0 ||
      s.incapacitated ||
      s.isPlayer ||
      !s.weapon ||
      s.outOfAmmo ||
      s.reloading ||
      s.clearingStoppage ||
      s.weapon.stats == null ||
      s.weapon.jammed ||
      s.moving ||
      s.crawling ||
      s.suppressedUntil > battle.time ||
      reacting(s) ||
      fledPhase(s) ||
      battle.time < e.fireReadyAt ||
      battle.time < e.postureFireAt ||
      !fireAuthorized(s, battle) ||
      battle.time < shockUntil(s) ||
      (ammo && !ammo.available(s))
    )
      return false;
    var post = root.BattleTacticalPositions && root.BattleTacticalPositions.current(s);
    if (
      !(e.state === 'engage' || (e.state === 'station' && post && post.occupiedAt != null) || e.suppressOrder)
    )
      return false;
    if (SA().isMachineGun(s) && !s.setUp) return false;
    if (e.suppressOrder) {
      var point = knownThreat(s, battle);
      if (
        point &&
        SA().canSuppress &&
        SA().canSuppress(s, point, battle, true) &&
        facingError(s, point) <= AIM_CONE
      )
        return true;
    }
    var target = s.target;
    return !!(
      combatThreat(target) &&
      dist(posOf(s).x, posOf(s).z, posOf(target).x, posOf(target).z) <= SA().engageRange(s) &&
      facingError(s, posOf(target)) <= AIM_CONE &&
      SA().hasLineOfSight(s, target, battle.heightAt, battle.obstacles) &&
      !(G && G.blockReason && G.blockReason(s, battle))
    );
  }
  /* Actual recent independent rounds are the receipt for covering fire.
     Do NOT require supportReady() on the *same* tick: after a lawful shot,
     normal weapon cycling sets fireReadyAt in the future, so a firing
     supporter otherwise becomes paradoxically 'not ready'. Read only. */
  function supportDischarged(s, battle, since) {
    var A = root.BattleAmmunition,
      shot = A && A.shotEvidence && A.shotEvidence(s, battle),
      e = s && s.eng;
    return !!(
      s &&
      battle &&
      e &&
      shot &&
      Number.isFinite(shot.at) &&
      shot.at >= since &&
      shot.at <= battle.time &&
      battle.time - shot.at <= 3 &&
      !s.dead &&
      !s.isPlayer &&
      !s.incapacitated &&
      s.hp > 0 &&
      s.weapon &&
      !s.outOfAmmo &&
      !s.reloading &&
      !s.clearingStoppage &&
      !s.moving &&
      !s.crawling &&
      !(s.suppressedUntil > battle.time) &&
      !reacting(s) &&
      !fledPhase(s) &&
      fireAuthorized(s, battle) &&
      (e.state === 'engage' || e.state === 'station' || e.suppressOrder)
    );
  }
  /* Historical support receipt: a shot that genuinely happened in the recent window remains
     evidence even if the soldier has since begun reloading or handed back to march. The live
     support test above intentionally stays stricter for current holder/relocation choices. */
  function supportReceipt(s, battle, since) {
    var A = root.BattleAmmunition,
      shot = A && A.shotEvidence && A.shotEvidence(s, battle);
    return !!(
      s &&
      battle &&
      shot &&
      Number.isFinite(shot.at) &&
      shot.at >= since &&
      shot.at <= battle.time &&
      battle.time - shot.at <= 3 &&
      !s.dead &&
      !s.isPlayer &&
      !s.incapacitated &&
      s.hp > 0 &&
      s.weapon &&
      !s.outOfAmmo
    );
  }
  /* Squad contact report. Micro state flows up: who can see the enemy, who is pinned, who is
     actually putting rounds out (the base of fire). The Squad Leader (16-squad-plan-stability.js) reads
     this report to decide fire and movement; Engagement only executes a bound it is ordered to. */
  function updateSquad(sq, battle) {
    if (!sq || !battle) return null;
    var members = sq.members || [],
      contact = 0,
      effective = 0,
      pinnedCount = 0,
      underFireCount = 0,
      fireSupport = [],
      i,
      s;
    /* Suppression is assigned off the shared contact, not off current visibility, so it keeps
       working in the gap where nobody can see anyone - which is exactly when a squad used to fall
       silent. Assigning before the counting below means a suppressor counts toward this tick's
       base of fire rather than the previous one's. */
    var known = SA().squadContact ? SA().squadContact(sq, battle) : null,
      controlled = !!(sq.fireControl && sq.fireControl.state !== 'open'),
      preparingContact = !!(
        controlled &&
        known &&
        known.unit &&
        combatThreat(known.unit) &&
        (SA().hasFirstHandMemory
          ? SA().hasFirstHandMemory(known, battle)
          : !known.heard && !known.relayedFrom)
      );
    /* A hold/precision order is silent preparation. Clear old suppressor jobs while it is active;
       otherwise a stale suppressOrder would make the squad look like a base of fire before permission. */
    /* Suppressor jobs are the controller's (13d); Phase E E1 deleted the automatic assignment for uncontrolled
       squads. assignSuppressors stays as the cleanup a controller switch runs. */
    var TC = root.BattleTacticalController,
      suppressing = members.filter(function (s) {
        return s && !s.dead && !s.isPlayer && state(s).suppressOrder;
      }).length,
      broken = [],
      fled = [];
    if (TC && TC.controls(battle, sq)) sq.suppressorCount = suppressing;
    for (i = 0; i < members.length; i++) {
      s = members[i];
      if (s.dead) continue;
      /* A possessed soldier can contribute contact/under-fire facts upward, but squad Micro must not
         write or interpret his Engagement state while the human owns him. */
      if (s.isPlayer) {
        if (s.target) contact++;
        if (underFireNow(s, battle)) underFireCount++;
        continue;
      }
      var e = state(s);
      if (ACTING[e.state] === 1) broken.push(s);
      if (e.fledPhase === 'run' || e.fledPhase === 'wait') fled.push(s); // for the Squad Leader to let go from the roster
      if (FLEE_CONTACT && e.fledPhase) e.noLineSince = null;
      else if (s.target && fireLineLive(s, e, battle)) contact++;
      else if (!s.target) e.noLineSince = null;
      if (underFireNow(s, battle)) underFireCount++;
      if (e.state === 'pinned' || s.suppressedUntil > battle.time) pinnedCount++;
      /* A man putting rounds on the known position IS the base of fire - that is the entire point
         of him doing it. Counting only men with a visible target meant a squad whose line of sight
         kept blinking could never satisfy the bound requirement and simply stopped advancing. */ else if (
        !s.reloading &&
        !s.clearingStoppage &&
        (!root.BattleAmmunition || root.BattleAmmunition.available(s))
      ) {
        var position = root.BattleTacticalPositions && root.BattleTacticalPositions.current(s);
        if (
          e.state === 'engage' ||
          (e.state === 'station' && position && position.occupiedAt != null) ||
          e.suppressOrder
        ) {
          if (!EFFECTIVE_FIRE || supportReady(s, battle)) {
            effective++;
            fireSupport.push(s);
          }
        }
      }
    }
    sq.contactCount = contact;
    sq.pinnedCount = pinnedCount;
    sq.effectiveCount = effective;
    var wasInContact = !!sq.inContact;
    /* Contact means a current target, a real suppressor, or somebody presently taking fire. Bare
       remembered knowledge still does not count. Fire-control preparation is the other deliberate exception:
       going prone behind a crest can make every current target blink out for a tick, and that must not cancel
       the Squad Leader's live hold/precision/reposition order. Recent first-hand contact keeps that preparation
       alive; heard/relayed word alone cannot freeze a squad in place. Incoming fire must keep contact live so
       the Squad Leader can escalate HOLD FIRE to OPEN FIRE instead of clearing the command before reading it. */
    sq.inContact = contact > 0 || suppressing > 0 || underFireCount > 0 || preparingContact;
    var started = sq.inContact && !wasInContact;
    if (started) {
      sq.contactSince = battle.time;
      telemetry(battle, 'decision-contact', {
        faction: sq.faction,
        squad: sq.id,
        phase: sq.commandPhase || '',
        contacts: contact
      });
    }
    if (!sq.inContact) sq.contactSince = null;
    return {
      contactStarted: started,
      effective: effective,
      pinned: pinnedCount,
      underFire: underFireCount,
      fireSupport: fireSupport,
      reacting: broken,
      fled: fled
    };
  }
  function resetSoldier(s) {
    controllerCombatTasks.delete(s);
    s.eng = null;
    s._faceHint = null;
    s.prone = false;
    s.crawling = false;
    s.tacticalCrouch = false;
    s.setUp = false;
  }
  function resetSquad(sq) {
    sq.inContact = false;
    sq.contactSince = null;
    sq.contactCount = 0;
    sq.contact = null;
    sq.suppressorCount = 0;
  }

  /* Explicit native contact execution for 13b. This owner never chooses a role, target or cover.
     Recognition, stance, personal fire permission, ammo and geometry remain the shipping services.
     Handles live outside soldiers; ending one clears only the proposal that task actually made. */
  var controllerCombatTasks = new WeakMap();
  /* Only an unadopted controller command has a delivery deadline. A personally adopted
     physical bound remains event-driven, with no clock-based movement cancellation.
     ?controllerBoundRecovery=0 retains the old indefinitely pending publication. */
  var CONTROLLER_BOUND_RECOVERY = !/[?&]controllerBoundRecovery=0(?:&|#|$)/i.test(
    (root.location && root.location.search) || ''
  );
  var BOUND_DELIVERY_WAIT = 8;
  function controllerBoundRole(s, battle) {
    var Q = root.BattleSquadStability;
    return Q && Q.controllerBound && Q.controllerBound.role(s, battle);
  }
  function controllerBoundStart(s, battle, point, actionId) {
    var Q = root.BattleSquadStability,
      C = root.BattleCoverPositions;
    if (
      controllerBoundRole(s, battle) !== 'move' ||
      controllerCombatTasks.has(s) ||
      !Q.controllerBound.arm(s.squad, battle)
    )
      return null;
    var threats = C.boundThreats(s, battle),
      contactRoute = root.BattleTacticalContactRoute,
      flexible = !!(
        contactRoute &&
        (root.BattleSquadStability.controllerBound.current(s.squad, battle).moverId ||
          root.BattleSquadStability.controllerBound.current(s.squad, battle).moverIds)
      ),
      maxHop = flexible ? contactRoute.tuning.maxHop : C.boundTuning().maxDistance,
      choices = C.candidates(s, battle, threats[0], maxHop),
      candidate = choices.find(function (p) {
        return Math.hypot(p.x - point.x, p.z - point.z) < 0.01;
      });
    if (!candidate) return null;
    var route = flexible
      ? contactRoute.evaluate(
          s,
          battle,
          candidate,
          threats,
          (s.suppressedUntil || 0) > battle.time || underFireNow(s, battle)
        )
      : C.boundRoute(s, battle, candidate, threats);
    if (!route.eligible) return null;
    var claim = C.reserve(s, battle, candidate.slot, 'controller');
    if (!claim) return null;
    var order = Q.controllerMovement.publish(s.squad, battle, s, point, actionId);
    if (!order) {
      C.release(s, battle);
      return null;
    }
    var task = {
      battle: battle,
      drill: 'bound',
      since: battle.time,
      at: battle.time,
      reason: 'published:await-personal-adoption',
      point: { x: point.x, z: point.z },
      claim: claim,
      order: order
    };
    controllerCombatTasks.set(s, task);
    var e = state(s);
    e.cover = { x: point.x, z: point.z, slotId: candidate.slotId };
    return task;
  }
  function controllerBoundAdopted(s, battle, task) {
    var CR = root.BattleCommandReception;
    return (
      !(CR && CR.movementEnabled()) ||
      (s._fireteamPublishKey === task.order.key &&
        CR.executionCurrent(s, battle, 'movement', 'soldier:' + String(s.id), s._fireteamAdoptedEnvelope))
    );
  }
  /* The actual personal envelope owns delivery. A transient unreachable receipt is not
     terminal: Meso may reissue that same envelope and Command Reception can retry it
     after the leader/relay comes back into range. Only a delivery wait exceeding the
     grace window may end a still-unheard bound. Never time out an adopted physical hop. */
  function controllerBoundDeliveryFailure(s, battle, task) {
    var CR = root.BattleCommandReception;
    if (
      !CONTROLLER_BOUND_RECOVERY ||
      !CR ||
      !CR.movementEnabled ||
      !CR.movementEnabled() ||
      controllerBoundAdopted(s, battle, task)
    )
      return null;
    var rec = CR.peek && CR.peek(s, battle, 'movement', 'soldier:' + String(s.id)),
      same = !!(rec && rec.data && String(rec.data.publishKey || '') === task.order.key);
    if (same && rec.unreachable) {
      return battle.time >= task.since + BOUND_DELIVERY_WAIT ? 'bound-command-unreachable' : null;
    }
    /* Receipt, processing and orientation are legitimate delays. This deadline is
       ONLY for adoption, and never interrupts an adopted B→C physical hop. */
    var expected = same && Number.isFinite(rec.adoptedAt) ? rec.adoptedAt + 2 : 0;
    if (battle.time >= Math.max(task.since + BOUND_DELIVERY_WAIT, expected)) return 'bound-adoption-overdue';
    return null;
  }
  function controllerCombatStart(s, battle, drill, reportedPoint) {
    var TC = root.BattleTacticalController;
    if (
      ['march', 'prepare', 'fire', 'suppress', 'watch', 'pinned', 'grenade'].indexOf(drill) < 0 ||
      (drill === 'suppress' &&
        (!reportedPoint || !Number.isFinite(reportedPoint.x) || !Number.isFinite(reportedPoint.z))) ||
      !s ||
      s.dead ||
      s.isPlayer ||
      !s.squad ||
      !TC ||
      !TC.controls(battle, s.squad) ||
      /* Spec 004 S3 (Kiro K5): only a man who has heard the retreat (or is falling back) stops taking new
         controller tasks; 18b answers, and off it is the squad-state read. */
      ((root.BattlePersonalRetreat
        ? root.BattlePersonalRetreat.retreating(s, battle)
        : s.squad.state === 'retreat' || s.squad.commandPhase === 'retreat') &&
        !controllerBoundRole(s, battle)) ||
      reacting(s) ||
      controllerCombatTasks.has(s)
    )
      return null;
    var task = {
      battle: battle,
      drill: drill,
      reportedPoint: drill === 'suppress' ? { x: reportedPoint.x, z: reportedPoint.z } : null,
      since: battle.time,
      at: battle.time,
      reason: 'owner-accepted',
      proposal: null
    };
    controllerCombatTasks.set(s, task);
    return task;
  }
  function controllerCombatEnd(s, battle, task) {
    if (controllerCombatTasks.get(s) !== task) return true;
    controllerCombatTasks.delete(s);
    var e = state(s),
      R = root.BattleMovementResolver;
    if (task.proposal && s._movementResolver && s._movementResolver.combat === task.proposal && R)
      R.clearCombat(s);
    e.suppressOrder = false;
    if (task.drill === 'bound') {
      root.BattleSquadStability.controllerMovement.end(s, task.order);
      if (root.BattleCoverPositions.current(s, battle) === task.claim)
        root.BattleCoverPositions.release(s, battle);
      if (e.cover && e.cover.slotId === task.claim.slot.id) e.cover = null;
    }
    /* Cancellation can be nested inside module 44's emergency-cover transition. Release the task,
       not the Engagement state that the interrupting owner is in the middle of consuming. */
    return true;
  }
  function controllerCombatStage(s, battle, task) {
    if (s.dead || s.isPlayer || task.battle !== battle || controllerCombatTasks.get(s) !== task)
      return {
        stage: 'cancelled',
        reason: s.dead ? 'actor-dead' : s.isPlayer ? 'player-owned' : 'owner:ended',
        at: battle.time
      };
    if (task.drill === 'bound') {
      if (controllerBoundRole(s, battle) !== 'move')
        return { stage: 'cancelled', reason: 'bound-window-ended', at: battle.time };
      if (task.failed) {
        /* Recheck the live receipt before reporting a terminal stage: the same
           command may have become reachable between soldier and commander ticks. */
        var outstanding = controllerBoundDeliveryFailure(s, battle, task);
        if (outstanding) return { stage: 'cancelled', reason: outstanding, at: task.at };
        task.failed = null;
        task.reason = 'published:await-personal-adoption';
      }
      return {
        stage: task.arrived
          ? 'arrived'
          : task.executed
            ? 'executing'
            : controllerBoundAdopted(s, battle, task)
              ? 'adopted'
              : 'published',
        reason: task.reason,
        at: task.at
      };
    }
    return { stage: task.executed ? 'executing' : 'accepted', reason: task.reason, at: task.at };
  }
  /* S2 (#907 Q3): pinned in his own cover, he keeps the claim; the pinned drill holds him where he is, so the
     order he holds resumes from that cover when the pin lapses. Off under ?orderDirections=0 (module 16). */
  function pinnedKeepsCover() {
    var Q = root.BattleSquadStability;
    return !!(Q && Q.orderDirections && Q.orderDirections());
  }
  /* #879 diagnosis (Ivan's call (b) on #924): an observe-only hook for probes, absent on the page. Engagement reports
     why a man's own cover was released and what the resume decided. Nothing is recomputed for it, and without a
     probe nothing runs. */
  function coverResumeObserved(s, battle, event, detail) {
    var O = root.BattleCoverResumeObserver;
    if (typeof O === 'function') O(s, battle, event, detail);
  }
  function releaseOwnCover(s, battle, why, replacementReserved) {
    var e = state(s);
    if (e.ownCover) coverResumeObserved(s, battle, 'released', why || 'other');
    if (e.cover === e.ownCover) {
      if (!replacementReserved) releaseCover(s, battle, 'engagement');
      e.cover = null;
    }
    e.ownCover = null;
  }
  /* Spec 004 S2: the area of the order he has personally adopted and is executing, or null. The
     order is heard once (Command Reception); how he gets there is his own. ?orderDirections=0 (16). */
  function adoptedOrderArea(s, battle) {
    var Q = root.BattleSquadStability,
      CR = root.BattleCommandReception;
    if (!Q || !Q.orderDirections || !Q.orderDirections() || !CR || !CR.adoptedView) return null;
    if (!s._fireteamPublishKey || !s._fireteamDestination || s._survivalMovementKey) return null;
    var rec = CR.adoptedView(s, battle, 'movement', 'soldier:' + String(s.id));
    if (!rec || !rec.data || !(+rec.data.area > 0) || rec.envelopeId !== s._fireteamAdoptedEnvelope)
      return null;
    return { point: s._fireteamDestination, radius: +rec.data.area, envelopeId: rec.envelopeId };
  }
  function insideArea(area, p) {
    return !!(area && p && Math.hypot(p.x - area.point.x, p.z - area.point.z) <= area.radius);
  }
  /* Able to start a move on his own: not pinned, reloading, clearing, throwing, reacting or mid-dash.
     Being under fire but not pinned does not stop him (FR-007). */
  function ableToMove(s, battle) {
    var e = state(s);
    return !(
      s.reloading ||
      s.clearingStoppage ||
      e.state === 'bound' ||
      pinnedNow(s, battle, e) ||
      reacting(s) ||
      grenadePending(s, battle)
    );
  }
  /* Pinned stops him only while his pin clock runs. On the tick it lapses he is still in the `pinned` state until the
     controller's next drill moves him out; reading that as not able let the drill (march: advance) take him before
     follow-direction, dropping his cover claim (Kit, #907 round 2, lab case b). */
  function pinnedNow(s, battle, e) {
    return e.state === 'pinned' && s.suppressedUntil > battle.time;
  }
  /* A pure read for skill facts: a committed grenade he has not released yet. Never the throwing()
     executor, which commits the throw stance, hold and face hint (Kiro, #907). */
  function grenadePending(s, battle) {
    var G = root.BattleGrenades;
    return !!(G && G.pendingOf && G.pendingOf(s, battle));
  }
  /* follow-direction: he fights from his own cover outside the area of the order he adopted. When able,
     hop to the next cover toward the area through take-cover's own search, with the order point as the
     forward goal; with none that gains ground, leave the cover and let the adopted order carry him. */
  /* An open-ground leg he started (no cover gained ground) keeps its own record, so the next tick's holding
     task does not stop him where he stood: he goes on until he is inside the area, the order changes, or
     another skill takes him (Kit, #907 live lab: a controller recognize/fire hold parked him at 0.00 m).
     While he is not able (pinned, reloading) the leg pauses and resumes when he is able again. */
  /* His leg belongs to the order, not to one delivery of it: a re-adoption of the same order (same publish key, a
     new envelope; Kit, #907 round 3: cmd-13 -> cmd-15 mid-crossing on contact) keeps it. A new key is a new order. */
  function legHolds(s, battle, leg, area) {
    return !!(
      leg &&
      area &&
      (leg.envelopeId === area.envelopeId || (leg.key && leg.key === s._fireteamPublishKey)) &&
      !insideArea(area, posOf(s))
    );
  }
  function crossing(s, battle, e, area) {
    return legHolds(s, battle, e.followLeg, area) && ableToMove(s, battle);
  }
  /* Observe-only: the first follow-direction gate that does not hold for him, or 'ready' / 'crossing'
     (scripts/probes/follow-direction-gates.js; Ivan's #907 question 2). Reads only. */
  function followDirectionGate(s, battle) {
    var e = state(s),
      Q = root.BattleSquadStability,
      CR = root.BattleCommandReception,
      K = root.BattleSoldierSkills;
    if (!K || !K.on() || !K.has(s, 'follow-direction')) return 'skill-off';
    if (!Q || !Q.orderDirections || !Q.orderDirections()) return 'flag-off';
    if (reacting(s)) return 'reacting';
    if (s.squad && s.squad.commandPhase === 'regroup') return 'regroup';
    if (controllerMovementTask(s, battle)) return 'moving-task';
    var area = adoptedOrderArea(s, battle),
      task = controllerCombatTasks.get(s),
      own = e.ownCover && isFinite(e.ownCover.x);
    if (crossing(s, battle, e, area)) return 'crossing';
    if (!own && !openFollowOn()) return 'no-own-cover';
    if (!own && !openFollowDrill(task && task.battle === battle ? task.drill : null))
      return 'open:not-holding';
    if (s._survivalMovementKey) return 'survival-movement';
    if (!s._fireteamPublishKey || !s._fireteamDestination) return 'no-order';
    var rec = CR && CR.adoptedView && CR.adoptedView(s, battle, 'movement', 'soldier:' + String(s.id));
    if (!rec) return 'no-adopted-order';
    if (rec.envelopeId !== s._fireteamAdoptedEnvelope) return 'adopted-not-executing';
    if (!rec.data || !(+rec.data.area > 0)) return rec.data && rec.data.adoptHere ? 'adopt-here' : 'no-area';
    if (own && insideArea(area, e.ownCover)) return 'cover-inside-area';
    if (!own && insideArea(area, posOf(s))) return 'open:inside-area';
    if (s.reloading || s.clearingStoppage) return 'not-able:reloading';
    if (e.state === 'bound') return 'not-able:bound';
    if (pinnedNow(s, battle, e)) return 'not-able:pinned';
    if (grenadePending(s, battle)) return 'not-able:grenade';
    return own ? 'ready' : 'open:ready';
  }
  /* S2 widened (#907 round 4): with no cover of his own he follows the direction only while one of the controller's
     holding drills (fire, watch, suppress, prepare) would keep him where he is. With no combat task the adopted order
     already carries him (squad intent, Movement Resolver), and the march drill and every moving task carry him too,
     so those are left alone (Kiro, #907: the no-drill case is out by design). ?orderDirectionsOpen=0 (module 16). */
  var OPEN_FOLLOW_DRILLS = ['fire', 'watch', 'suppress', 'prepare'];
  function openFollowOn() {
    var Q = root.BattleSquadStability;
    return !!(Q && Q.orderDirectionsOpen && Q.orderDirectionsOpen());
  }
  function openFollowDrill(drill) {
    return openFollowOn() && OPEN_FOLLOW_DRILLS.indexOf(drill) >= 0;
  }
  function orderAhead(s, battle, e, drill) {
    var area = adoptedOrderArea(s, battle);
    if (crossing(s, battle, e, area)) return true;
    if (!area || !ableToMove(s, battle)) return false;
    if (e.ownCover && isFinite(e.ownCover.x)) return !insideArea(area, e.ownCover);
    return openFollowDrill(drill) && !insideArea(area, posOf(s));
  }
  function followDirection(s, battle, drill, threat) {
    var e = state(s),
      area = adoptedOrderArea(s, battle),
      here =
        e.ownCover && isFinite(e.ownCover.x)
          ? { x: e.ownCover.x, z: e.ownCover.z }
          : openFollowDrill(drill)
            ? posOf(s)
            : null;
    if (crossing(s, battle, e, area)) {
      if (e.state !== 'advance') {
        if (e.state !== 'alert') transition(s, battle, 'alert', 0, 'soldier-skill:follow-direction');
        transition(s, battle, 'advance', 0, 'soldier-skill:follow-direction');
      }
      s.state = 'advance';
      s.setUp = false;
      marchPosture(s, battle); // a man down prone (go-prone in the open) gets up to walk the leg, as on a march
      followOrders(s, battle, false);
      return true;
    }
    e.followLeg = null;
    if (!area || !here || insideArea(area, here) || !ableToMove(s, battle)) return false;
    var p = posOf(s),
      dx = area.point.x - p.x,
      dz = area.point.z - p.z,
      length = Math.hypot(dx, dz),
      forward = length > 0 ? { x: dx / length, z: dz / length } : null,
      gap = Math.hypot(here.x - area.point.x, here.z - area.point.z),
      next =
        threat && forward && beginPersonalCoverSearch(s, battle)
          ? findCover(s, battle, {
              threat: threat,
              personalTarget: threat === s.target,
              maxRange: COVER_TUNING.maxRange,
              forward: forward,
              notBehind: { axis: forward, allow: 0 },
              evade: false,
              preferFire: threat === s.target && SA().isMachineGun(s)
            })
          : null;
    /* findCover already swapped the soldier's single reservation. Retire the old record without
       releasing its replacement. Only a declined hop gives the new reservation back. */
    var replacementReserved = DIRECTION_CLAIM && !!next;
    releaseOwnCover(s, battle, 'follow-direction', replacementReserved);
    if (!next || Math.hypot(next.x - area.point.x, next.z - area.point.z) > gap - COVER_SPACING) {
      if (replacementReserved) releaseCover(s, battle, 'engagement');
      /* No cover gains ground: the order drives him straight. advance ("follow the squad order") is
         reached through alert, the same legal path the controller's march drill takes. */
      if (e.state !== 'advance') {
        if (e.state !== 'alert') transition(s, battle, 'alert', 0, 'soldier-skill:follow-direction');
        transition(s, battle, 'advance', 0, 'soldier-skill:follow-direction');
      }
      s.state = 'advance';
      s.setUp = false;
      e.followLeg = { envelopeId: area.envelopeId, key: s._fireteamPublishKey, since: battle.time };
      marchPosture(s, battle);
      followOrders(s, battle, false);
      return true;
    }
    e.followLeg = null;
    e.cover = e.ownCover = next;
    e.ownCoverEnvelope = area.envelopeId;
    e.suppressOrder = false;
    transition(s, battle, 'bound', coverTravelWindow(s, next, true), 'soldier-skill:follow-direction');
    bound(s, battle, !drill || drill === 'fire' || drill === 'march');
    return true;
  }
  /* #879 item 1 (measured on #922: pins broke 68 of the 95 interrupted S1 bounds in 9 battles, and 23 of those men
     reached no cover within 30 s). A pin keeps his own cover (pinnedKeepsCover), but the registry drops the claim,
     since he is neither bound nor at the slot. The fresh search then has to pass every choice gate again (forward
     guard, order line, leader anchor, ranking) and needs a live threat. He already chose this slot, so once he can
     move he only re-checks that it still serves: it lies within reach of the search range, faces the threat (or
     where he last saw it) with its shelter in between, is free, and is not marked unreachable. Then the same bound
     restarts toward it, timed from where he stands. Returns 'go' (bounding again), 'wait' (he cannot move yet; keep
     the record) or null (the slot no longer serves: the caller releases it). */
  function resumeOwnCover(s, battle, threat, fight, range) {
    var e = state(s),
      own = e.ownCover,
      against = threat || e.lastSeen,
      reach = range || COVER_TUNING.maxRange;
    function out(code, value) {
      if (root.BattleCoverResumeObserver)
        coverResumeObserved(s, battle, 'resume', typeof code === 'function' ? code() : code);
      return value;
    }
    if (!own || !own.slotId) return out('declined:no-slot', null);
    if (!against) return out('declined:no-threat', null);
    if (!ableToMove(s, battle) || STATES[e.state].next.indexOf('bound') < 0)
      return out(function () {
        return (
          'wait:' +
          (s.reloading
            ? 'reloading'
            : s.clearingStoppage
              ? 'stoppage'
              : pinnedNow(s, battle, e)
                ? 'pinned'
                : reacting(s)
                  ? 'reacting'
                  : grenadePending(s, battle)
                    ? 'grenade'
                    : 'state ' + e.state)
        );
      }, 'wait');
    var list = coverCandidatesWhere(s, battle, against, reach, function (slot) {
        return slot.id === own.slotId;
      }),
      fresh = null;
    for (var i = 0; i < list.length && !fresh; i++) if (list[i].slotId === own.slotId) fresh = list[i];
    if (!fresh) {
      /* For the probe only: the first candidate condition the slot now fails, read from the same geometry. */
      var why = 'declined:not-candidate';
      if (root.BattleCoverResumeObserver && own.slot) {
        var p = posOf(s),
          t = against.root ? posOf(against) : against,
          sl = own.slot;
        why +=
          dist(p.x, p.z, sl.x, sl.z) > reach
            ? ':out-of-range'
            : (t.x - sl.x) * sl.normalX + (t.z - sl.z) * sl.normalZ >= 0
              ? ':faces-away'
              : ':held-unsheltered-or-poor';
      }
      return out(why, null);
    }
    var MP = root.BattleMovementProgress;
    if (MP && !MP.candidateAllowed(s, battle, fresh)) return out('declined:unreachable', null);
    if (!reserveCover(s, battle, fresh.slot, 'engagement')) return out('declined:reserve-failed', null);
    e.cover = e.ownCover = fresh;
    e.suppressOrder = false;
    transition(s, battle, 'bound', coverTravelWindow(s, fresh, true), 'soldier-skill:take-cover:resume');
    bound(s, battle, fight);
    return out('go', 'go');
  }
  function takeCover(s, battle, drill, threat, holder) {
    var e = state(s),
      fight = !drill || drill === 'fire' || drill === 'march',
      /* #879 3e: a spare holder's reach, for a fresh search, a resume and a slot he already holds alike. */
      range = holder ? Math.min(HOLDER_COVER_RANGE_M, COVER_TUNING.maxRange) : COVER_TUNING.maxRange;
    if (e.ownCover && holder) {
      var here = posOf(s);
      if (dist(here.x, here.z, e.ownCover.x, e.ownCover.z) > range) {
        releaseOwnCover(s, battle, 'holder-range ' + e.state);
        if (e.state === 'bound' && !e.urgentBound) decide(s, battle, 'personal cover out of holder range');
      }
    }
    if (e.ownCover) {
      var claim = e.cover === e.ownCover && currentCover(s, battle);
      /* A stress reaction clears e.cover as it starts and ends (19a); his own record is what he resumes. */
      if (
        !claim &&
        COVER_RESUME &&
        (e.cover === e.ownCover || (COVER_RESUME_REACTION && !e.cover)) &&
        e.state !== 'bound'
      ) {
        var resumed = resumeOwnCover(s, battle, threat, fight, range);
        if (resumed === 'go') return true;
        if (resumed === 'wait') return false;
      }
      if (claim) {
        if (e.state === 'bound') {
          e.suppressOrder = false;
          bound(s, battle, fight);
          if (e.state !== 'bound' && e.transition.reason !== 'reached cover')
            releaseOwnCover(s, battle, 'bound-ended ' + e.transition.reason);
          return true;
        }
        if (s.target && fireAuthorized(s, battle) && (!drill || drill === 'march' || drill === 'watch')) {
          /* A watch assignment cannot supply a fire role while the soldier
             is below the wall. Let the native fighting posture test the
             muzzle line from his slot, then allow the controller to reclassify him. */
          if (e.state !== 'engage') transition(s, battle, 'engage', 0, 'holding personal cover');
          holdPosition(s, battle);
          engage(s, battle);
          return true;
        }
        if (
          !s.target &&
          e.lastSeen &&
          e.lastSeenAt + ALERT_HOLD > battle.time &&
          (!drill || drill === 'march' || drill === 'watch')
        ) {
          /* Check the last observed bearing while Perception reacquires.
             The recorded point never serves as an aimed-fire target. */
          holdPosition(s, battle);
          s._faceHint = e.lastSeen;
          if (!holdStance(s, battle)) commitStance(s, battle, 'stand', 0.6, 'checking sightline from cover');
          return true;
        }
        if (threat || e.lastSeenAt + ALERT_HOLD > battle.time) return false;
        /* S2: inside the area of the order he took this cover under, he keeps it rather than
           shuffling to the exact slot. A newer adopted order ends this. */
        var area = adoptedOrderArea(s, battle);
        if (area && area.envelopeId === e.ownCoverEnvelope && insideArea(area, posOf(s))) {
          holdPosition(s, battle);
          return true;
        }
      }
      releaseOwnCover(s, battle, (claim ? 'cover-held-idle ' : 'claim-lost ') + e.state);
      if (e.state === 'bound' && !e.urgentBound) decide(s, battle, 'personal cover lost');
    }
    /* The search's pre-gates, in order; the first that fails names itself. #879 item 2: with the observe-only
       BattleCoverEligibilityObserver attached (absent on the page), that name goes to the probe. */
    var E = root.BattleCoverEligibilityObserver,
      gate = !threat
        ? 'no-threat'
        : inCover(s, battle)
          ? 'in-cover'
          : currentCover(s, battle)
            ? 'has-claim'
            : s.reloading
              ? 'reloading'
              : s.clearingStoppage
                ? 'stoppage'
                : STATES[e.state].next.indexOf('bound') < 0
                  ? 'state'
                  : !beginPersonalCoverSearch(s, battle)
                    ? 'cadence'
                    : null;
    if (gate) {
      if (typeof E === 'function')
        E(s, battle, 'pre-gate', gate === 'state' ? 'state ' + e.state : gate, null);
      return false;
    }
    var p = posOf(s),
      pinned = s.suppressedUntil > battle.time,
      /* Pinned, or under fire with ?coverUnderFire on: any shelter, no order-line test (see COVER_UNDER_FIRE). */
      pressed = pinned || (COVER_UNDER_FIRE && underFireNow(s, battle)),
      goal = s._fireteamDestination || s.orderDestination || posOf(threat),
      dx = goal.x - p.x,
      dz = goal.z - p.z,
      length = Math.hypot(dx, dz);
    if (length <= 1) {
      goal = posOf(threat);
      dx = goal.x - p.x;
      dz = goal.z - p.z;
      length = Math.hypot(dx, dz);
    }
    var forward = !pressed && length > 0 ? { x: dx / length, z: dz / length } : null,
      /* For the probe: was he under fire without being pinned (the men COVER_UNDER_FIRE is for)? */
      tally = typeof E === 'function' ? { underFire: !pinned && underFireNow(s, battle) } : null,
      cover = findCover(s, battle, {
        threat: threat,
        personalTarget: threat === s.target,
        maxRange: range,
        forward: forward,
        notBehind: forward && { axis: forward, allow: COVER_ORDER_LINE ? ORDER_LINE_TOLERANCE_M : 0 },
        evade: pressed,
        preferFire: threat === s.target && SA().isMachineGun(s),
        tally: tally
      });
    if (tally) E(s, battle, 'search', cover ? 'selected' : 'none', tally);
    if (!cover) return false;
    e.cover = e.ownCover = cover;
    var claimedUnder = adoptedOrderArea(s, battle);
    e.ownCoverEnvelope = claimedUnder ? claimedUnder.envelopeId : null;
    e.suppressOrder = false;
    transition(s, battle, 'bound', coverTravelWindow(s, cover, true), 'soldier-skill:take-cover');
    bound(s, battle, fight);
    return true;
  }
  var SOLDIER_SKILL_RUNNERS = { 'follow-direction': followDirection, 'take-cover': takeCover };
  /* A controller movement claim outranks a self-started soldier skill. The bound lease names
     active movers and holders; an open covered-maneuver window also claims the supporters
     whose cover posts the hop needs. Without both, S1 can steal a planned mover or a
     supporter's slot and break the squad's covered window. */
  function controllerMovementTask(s, battle) {
    var Q = root.BattleSquadStability,
      role = Q && Q.controllerBound && Q.controllerBound.role(s, battle);
    if (role) return true;
    var CM = root.BattleTacticalCoveredManeuver,
      summary = CM && CM.summary && s.squad ? CM.summary(s.squad) : null;
    return !!(summary && summary.pendingCover);
  }
  /* #879 3e: a spare base-of-fire holder (see COVER_HOLDERS). */
  function spareHolder(s, battle) {
    var B = COVER_HOLDERS && root.BattleSquadStability && root.BattleSquadStability.controllerBound;
    if (!B || !B.spare || B.role(s, battle) !== 'cover' || !B.spare(s, battle)) return false;
    var CM = root.BattleTacticalCoveredManeuver,
      summary = CM && CM.summary && s.squad ? CM.summary(s.squad) : null;
    /* 13e names its supporters by string id; soldier ids are numbers. */
    return !(summary && summary.pendingCover && (summary.supporters || []).indexOf(String(s.id)) >= 0);
  }
  /* What take-cover shelters him from: his combat target, else the point his own incoming-fire belief names. */
  function shelterThreat(s, battle) {
    var contact = !s.target && SA().soldierContact(s, battle);
    return combatThreat(s.target)
      ? s.target
      : contact && contact.source === 'incoming' && underFireNow(s, battle)
        ? { root: { position: { x: contact.x, z: contact.z } } }
        : null;
  }
  /* What a pinned man's crawl shelters him from (#1058 census, Kit 7856183449): take-cover's own threat when it has
     one, else the fire that pins him. take-cover's shelterThreat reads his incoming-fire belief only when he has no
     target, and only while under fire now; a man pinned by someone other than his target (his target no combat
     threat) had no threat on most pinned ticks, so the crawl never searched (census: 'no-threat' on most pinned
     samples). The pin is itself the evidence of incoming fire: his incoming contact, else the squad's known threat. */
  function pinThreat(s, battle) {
    var t = shelterThreat(s, battle);
    if (t || !(s.suppressedUntil > battle.time)) return t;
    var c = SA().soldierContact(s, battle),
      k = c && c.source === 'incoming' ? c : knownThreat(s, battle);
    return k && isFinite(k.x) && isFinite(k.z) ? { root: { position: { x: k.x, z: k.z } } } : null;
  }
  /* PINNED_CRAWL: the pinned drill's own move. A crawl he is on goes on (bound reads e.pinCrawl for the crawl
     stance); otherwise, pinned in the open, he takes the nearest usable slot take-cover's search finds within
     PIN_CRAWL_RANGE_M (any shelter, no order line, as a pressed man searches), or crawls on to his own cover when it
     lies that close. True while he crawls; false leaves him to pinnedExecution. */
  function pinnedCrawl(s, battle) {
    if (!PINNED_CRAWL) return false;
    var e = state(s);
    if (e.pinCrawl && e.state === 'bound' && e.cover && e.cover === e.ownCover) {
      if (!currentCover(s, battle)) {
        releaseOwnCover(s, battle, 'crawl-claim-lost');
        return false;
      }
      bound(s, battle, false);
      if (e.state === 'bound') return true;
      if (e.transition.reason !== 'reached cover')
        releaseOwnCover(s, battle, 'crawl-ended ' + e.transition.reason);
      return false;
    }
    if (
      s.reloading ||
      s.clearingStoppage ||
      reacting(s) ||
      grenadePending(s, battle) ||
      inCover(s, battle) ||
      STATES[e.state].next.indexOf('bound') < 0
    )
      return false;
    /* A claim another owner holds (a controller or route slot) is not his to trade. His own live claim within crawl
       reach he crawls to; past it, or a record whose claim has dropped (Kiro, #1058), he searches afresh, and a slot
       the search reserves replaces the old claim (the registry keeps one per man). */
    var p = posOf(s),
      own = e.ownCover,
      claim = currentCover(s, battle),
      ownClaim = !!(claim && own && e.cover === own && claim.slot && claim.slot.id === own.slotId);
    if (claim && !ownClaim) return false;
    if (ownClaim) {
      var d = dist(p.x, p.z, own.x, own.z);
      if (d <= COVER_ARRIVED) return false;
      if (d <= PIN_CRAWL_RANGE_M) {
        transition(s, battle, 'bound', d / PIN_CRAWL_PACE + 1, 'soldier-skill:take-cover pinned-crawl');
        e.pinCrawl = true;
        bound(s, battle, false);
        return true;
      }
    }
    var threat = pinThreat(s, battle);
    if (!threat || !beginPersonalCoverSearch(s, battle)) return false;
    var cover = findCover(s, battle, {
      threat: threat,
      personalTarget: threat === s.target,
      maxRange: PIN_CRAWL_RANGE_M,
      forward: null,
      notBehind: null,
      evade: true,
      preferFire: false
    });
    if (!cover) return false;
    e.cover = e.ownCover = cover;
    e.ownCoverEnvelope = null;
    e.suppressOrder = false;
    transition(
      s,
      battle,
      'bound',
      cover.distance / PIN_CRAWL_PACE + 1,
      'soldier-skill:take-cover pinned-crawl'
    );
    e.pinCrawl = true;
    e.moveReason = 'soldier-skill:take-cover pinned-crawl'; // also when he was already bound to his old slot
    bound(s, battle, false);
    return true;
  }
  function soldierSkillTick(s, battle, task, drill) {
    var K = root.BattleSoldierSkills;
    if (!K || !K.on()) return false;
    var e = state(s),
      threat = shelterThreat(s, battle);
    /* #879 3e: a spare base-of-fire holder is not a moving task, and only take-cover may take him (no order leg). */
    var holder = false,
      facts = {
        movingTask:
          drill === 'bound' ||
          drill === 'grenade' ||
          drill === 'pinned' ||
          drill === 'station' ||
          (controllerMovementTask(s, battle) && !(holder = spareHolder(s, battle))),
        reacting: reacting(s),
        receivedRetreat: s.squad && s.squad.commandPhase === 'regroup',
        personalContact: !!threat,
        ownCover: !!e.ownCover,
        orderAhead: orderAhead(s, battle, e, drill) && !holder
      },
      id = K.select(s, facts);
    /* #879 no-trigger measure: with the observe-only BattleSoldierSkillObserver attached (absent on the page), the
       facts select saw and what it chose go to the probe. */
    var SO = root.BattleSoldierSkillObserver;
    if (typeof SO === 'function') SO(s, battle, drill, facts, id || null);
    var run = id && SOLDIER_SKILL_RUNNERS[id],
      area = e.followLeg ? adoptedOrderArea(s, battle) : null;
    /* S2: a pin, a reload or a controller hold pauses his open-ground leg; it ends when the order changes (a new key),
       he is inside its area, or another skill takes him (below). A man pinned in his own cover keeps the
       claim (the pinned drill holds him there), so an order that reaches him during the pin resumes from
       that cover when it lapses (Ivan, #907 Q3). Neither applies under ?orderDirections=0. */
    if (e.followLeg && !legHolds(s, battle, e.followLeg, area)) e.followLeg = null;
    else if (e.followLeg) e.followLeg.envelopeId = area.envelopeId; // the same order, delivered again
    if (!run) {
      if (e.ownCover && !(drill === 'pinned' && (pinnedKeepsCover() || e.pinCrawl)))
        releaseOwnCover(s, battle, 'no-skill ' + (drill || 'none') + (id ? ' ' + id : ''));
      return false;
    }
    if (!run(s, battle, drill, threat, holder)) return false;
    if (id !== 'follow-direction') e.followLeg = null; // another skill took him: his open-ground leg is over
    if (task) {
      task.reason = 'soldier-skill:' + id;
      task.at = battle.time;
    }
    return true;
  }
  function controllerCombatTick(s, battle) {
    var task = controllerCombatTasks.get(s),
      e = state(s);
    if (!task || task.battle !== battle) {
      traceFireDecision(
        s,
        battle,
        soldierSkillTick(s, battle, null, null) ? 'soldier-skill:take-cover' : 'controller-no-combat-task'
      );
      return;
    }
    if (task.drill === 'march' && fireControlPreparing(s, battle)) {
      if (soldierSkillTick(s, battle, task, 'prepare')) return;
      task.reason = 'blocked:requires-contact-resource';
      traceFireDecision(s, battle, 'preparation-held-fire');
      task.at = battle.time;
      return;
    }
    /* A bound already authorized by the controller must finish or report a failure;
       a fresh HOLD/PRECISION preparation cannot hide its delivery state. */
    var drill = task.drill,
      before = s._movementResolver && s._movementResolver.combat;
    if (drill !== 'bound' && fireControlPreparing(s, battle)) drill = 'prepare';
    e.suppressOrder = drill === 'suppress';
    /* A holding drill yields to a personal skill. A moving task keeps its precedence. */
    if (soldierSkillTick(s, battle, task, drill)) return;
    if (drill === 'bound') {
      if (controllerBoundRole(s, battle) !== 'move') return;
      if (task.failed) {
        if (controllerBoundDeliveryFailure(s, battle, task)) {
          /* Keep the native hold live until the commander acknowledges the
             cancelled stage or the owner releases the action. */
          holdPosition(s, battle);
          return;
        }
        task.failed = null;
      }
      if (!controllerBoundAdopted(s, battle, task)) {
        var failure = controllerBoundDeliveryFailure(s, battle, task);
        if (failure) {
          /* Command loss is not impassable terrain. Report failure through the
             native stage; Covered Maneuver releases just this personal action.
             Do not poison the navigation owner's failed-cover memory. */
          task.failed = task.reason = failure;
          task.at = battle.time;
          holdPosition(s, battle);
        } else {
          holdPosition(s, battle);
          task.reason = 'published:await-personal-adoption';
          traceFireDecision(s, battle, 'bound-await-adoption', task.order.key);
        }
      } else {
        var reached = Math.hypot(posOf(s).x - task.point.x, posOf(s).z - task.point.z) <= 0.45;
        if (reached) {
          holdPosition(s, battle);
          if (e.state === 'bound') transition(s, battle, 'engage', 0, 'controller:physical-arrival');
          task.arrived = true;
          task.reason = 'physical-arrival';
        } else {
          if (e.state !== 'bound') transition(s, battle, 'bound', 0, 'controller:covered-bound');
          /* Only Engagement commits the stance. Certify the native B→C physical
             route at standing height once, from the mover's OWN reported contacts.
             A threatened/uncertified route stays a crouch-run, never an unsafe
             standing sprint. This does not create a movement/speed writer. */
          if (!task.transitGait) {
            var reports = root.BattleCoverPositions.boundThreats(s, battle),
              route = root.BattleTacticalContactRoute,
              unsafe = (s.suppressedUntil || 0) > battle.time || underFireNow(s, battle);
            task.transitGait =
              s.prone && (s.crawling || unsafe)
                ? 'fastCrawl'
                : !unsafe &&
                    reports.length &&
                    route &&
                    route.evaluate(s, battle, task.point, reports, false, 'stand').eligible
                  ? 'sprint'
                  : 'crouchSprint';
          }
          transitStance(
            s,
            battle,
            task.transitGait === 'sprint' ? 'stand' : task.transitGait === 'fastCrawl' ? 'crawl' : 'crouch',
            1,
            'controller:covered-bound'
          );
          move(s, battle, task.point, 'cover-bound');
          s.state = 'engage';
          s.setUp = false;
          task.reason = 'moving:adopted-covered-bound';
        }
        task.executed = true;
      }
    } else if (drill === 'march') {
      if (e.state !== 'advance') {
        if (e.state !== 'alert') transition(s, battle, 'alert', 0, 'controller:march');
        transition(s, battle, 'advance', 0, 'controller:march');
      }
      s.state = 'advance';
      s.setUp = false;
      task.reason = marchPosture(s, battle) ? 'march:contact-low' : 'march:quiet';
      traceFireDecision(s, battle, 'march-drill-no-fire-path');
    } else if (drill === 'prepare') {
      prepareFireControl(s, battle);
      task.reason = 'preparing:personal-fire-order';
    } else if (drill === 'fire') {
      if (e.state === 'bound' && !e.urgentBound) transition(s, battle, 'alert', 0, 'controller:bound-ended');
      var firePhase = root.BattleTacticalSoldierPolicy.select(s, battle, 'drill.fire', {
        hasTarget: !!s.target,
        recognizing: e.state === 'orient',
        engaging: e.state === 'engage',
        expired: battle.time >= e.until
      }).value;
      if (firePhase !== 'lost') {
        if (firePhase === 'recognize')
          transition(s, battle, 'orient', reactTime(s, battle), 'controller:recognize');
        if (firePhase === 'recognize' || firePhase === 'orient') {
          orientExecution(s, battle);
          task.reason = 'recognizing';
        } else {
          if (e.state !== 'engage') transition(s, battle, 'engage', 0, 'controller:fire');
          engage(s, battle);
          task.reason = supportReady(s, battle) ? 'firing-line-ready' : 'blocked:personal-fire-gate';
        }
      } else task.reason = 'blocked:no-personal-target';
    } else if (drill === 'grenade') {
      var G = root.BattleGrenades,
        CS = root.BattleTacticalContactSkills,
        plan = G && G.assaultThrow(s, battle, !!(CS && CS.grenadePolicy));
      if (plan) {
        if (['orient', 'bound', 'engage', 'pinned', 'alert'].indexOf(e.state) < 0)
          transition(s, battle, 'alert', 0, 'controller:grenade-ready');
        transition(s, battle, 'throw', G.TUNING.WINDUP, 'controller:covered-assault-grenade');
        throwing(s, battle);
        task.reason = 'grenade-committed:await-native-release';
      } else task.reason = 'blocked:grenade-owner-gates';
    } else if (drill === 'pinned') {
      if (pinnedCrawl(s, battle)) task.reason = 'pinned:crawl-to-cover';
      else {
        if (e.state !== 'pinned') transition(s, battle, 'pinned', 0, 'controller:pinned');
        pinnedExecution(s, battle);
        task.reason = 'pinned';
      }
    } else {
      if (e.state !== 'alert') transition(s, battle, 'alert', 0, 'controller:' + drill);
      s.state = drill === 'suppress' ? 'suppress' : 'alert';
      s.setUp = false;
      var aim = drill === 'suppress' ? task.reportedPoint : knownThreat(s, battle);
      holdPosition(s, battle);
      if (drill === 'suppress' && aim) {
        var post = root.BattleEngagement.suppressionStance(s, battle, aim);
        if (post) commitStanceRespectHold(s, battle, post, 0.55, 'controller:reported-sector-suppress');
        else if (!holdStance(s, battle))
          commitStance(s, battle, 'crouch', 0.8, 'reported-sector-line-blocked');
      } else if (!holdStance(s, battle))
        commitStance(s, battle, seeingStance(s, battle, 'crouch', aim && { root: { position: aim } }), 2);
      s._faceHint = aim;
      /* Native fire-control, ammo, muzzle, shock and ballistic gates still
         decide whether a real area round may leave this cover post. */
      var emitted = drill === 'suppress' && aim ? suppress(s, battle, aim) : false;
      if (drill !== 'suppress') traceFireDecision(s, battle, 'watch-drill-no-fire-path');
      task.reason = !aim
        ? 'blocked:no-fresh-reported-sector'
        : drill === 'suppress'
          ? emitted
            ? 'reported-sector-suppression'
            : 'reported-sector:shot-not-authorized'
          : drill;
    }
    var after = s._movementResolver && s._movementResolver.combat;
    if (after && after !== before) task.proposal = after;
    if (task.drill !== 'bound') task.executed = true;
    task.at = battle.time;
  }

  function coverTuningSnapshot() {
    return {
      maxRange: COVER_TUNING.maxRange,
      searchInterval: COVER_TUNING.searchInterval,
      personalPaceFraction: COVER_TUNING.personalPaceFraction
    };
  }
  function validateCoverTuning(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      return { ok: false, error: 'patch object required' };
    var limits = {
      maxRange: [5, 300],
      searchInterval: [0.1, 10],
      personalPaceFraction: [0.1, 2]
    };
    for (var key in patch) {
      if (!Object.hasOwn(limits, key)) return { ok: false, error: 'unknown tunable ' + key };
      var value = patch[key],
        range = limits[key];
      if (typeof value !== 'number' || !isFinite(value) || value < range[0] || value > range[1])
        return { ok: false, error: key + ' must be a number in [' + range[0] + ', ' + range[1] + ']' };
    }
    return { ok: true };
  }
  function applyCoverTuning(patch) {
    var valid = validateCoverTuning(patch);
    if (!valid.ok) return valid;
    Object.keys(patch).forEach(function (key) {
      COVER_TUNING[key] = patch[key];
    });
    return { ok: true, tuning: coverTuningSnapshot() };
  }
  function resetCoverTuning() {
    COVER_TUNING.maxRange = COVER_TUNING_DEFAULTS.maxRange;
    COVER_TUNING.searchInterval = COVER_TUNING_DEFAULTS.searchInterval;
    COVER_TUNING.personalPaceFraction = COVER_TUNING_DEFAULTS.personalPaceFraction;
    return coverTuningSnapshot();
  }

  root.BattleCoverPositions = {
    beginSearch: beginCoverSearch,
    resetSearch: resetCoverSearch,
    travelWindow: coverTravelWindow,
    warm: warmCover,
    candidates: coverCandidates,
    candidatesWhere: coverCandidatesWhere,
    reserve: reserveCover,
    release: releaseCover,
    current: currentCover,
    snapshot: coverSnapshot,
    shields: function (slot, threat) {
      return coverImpl().shields(slot, threat);
    },
    boundThreats: function (s, battle) {
      return coverImpl().boundThreats(s, battle);
    },
    boundRoute: function (s, battle, point, threats, stance) {
      return coverImpl().boundRoute(s, battle, point, threats, stance);
    },
    maskedPost: function (battle, point, threats) {
      return coverImpl().maskedPost(battle, point, threats);
    },
    maskedApproach: function (s, battle, point, threats) {
      return coverImpl().maskedApproach(s, battle, point, threats);
    },
    coveredBoundsOn: function () {
      return coverImpl().coveredBoundsOn();
    },
    boundTuning: function () {
      return coverImpl().boundTuning;
    },
    spacing: COVER_SPACING
  };

  root.BattleEngagement = {
    states: STATES,
    stateRequests: REQUESTS,
    requestState: requestState,
    extend: EXT.attach,
    extensionOrder: EXT.order,
    updateSoldier: updateSoldier,
    updateSquad: updateSquad,
    /* Read-only: the follow-direction skill fact (Spec 004 S2) as the soldier-skill tick computes it. */
    followDirectionGate: followDirectionGate,
    /* Read-only: the follow-direction fact as his skill tick reads it, with his current controller drill. */
    orderAhead: function (s, battle) {
      var task = controllerCombatTasks.get(s);
      return orderAhead(s, battle, state(s), task && task.battle === battle ? task.drill : null);
    },
    coveredBoundTelemetry: function (battle) {
      var maneuver = root.BattleTacticalCoveredManeuver,
        controller = maneuver && maneuver.telemetry(battle);
      if (!coverImpl().coveredBoundsOn()) return controller ? { controller: controller } : null;
      var out = { attempts: 0, accepted: 0, rejected: 0, candidates: 0, samples: 0 },
        rosters = battle._roster || {};
      ['us', 'ge'].forEach(function (f) {
        (rosters[f] || []).forEach(function (s) {
          var c = s.eng && s.eng.coveredBound;
          if (c)
            Object.keys(out).forEach(function (key) {
              out[key] += c[key] || 0;
            });
        });
      });
      if (controller) out.controller = controller;
      return out;
    },
    reacting: reacting,
    reactionState: reactionState,
    fledPhase: fledPhase,
    releaseFled: releaseFled,
    restoreFledForceCount: restoreFledForceCount,
    guardOnHit: guardOnHit,
    entranced: entranced,
    noteKill: noteKill,
    decide: decide,
    suppress: suppress,
    assignSuppressors: assignSuppressors,
    reactTime: reactTime,
    knownThreat: knownThreat,
    findCover: findCover,
    threatSector: threatSector,
    sectorDistance: sectorDistance,
    facingError: facingError,
    fireAllowed: fireAllowed,
    fireAuthorized: fireAuthorized,
    supportReady: supportReady,
    supportDischarged: supportDischarged,
    supportReceipt: supportReceipt,
    coverTuning: {
      get: coverTuningSnapshot,
      validate: validateCoverTuning,
      apply: applyCoverTuning,
      reset: resetCoverTuning,
      defaults: {
        maxRange: COVER_TUNING_DEFAULTS.maxRange,
        searchInterval: COVER_TUNING_DEFAULTS.searchInterval,
        personalPaceFraction: COVER_TUNING_DEFAULTS.personalPaceFraction
      }
    },
    effectiveFireOn: function () {
      return EFFECTIVE_FIRE;
    },
    underFireNow: underFireNow,
    fireControlReady: fireControlReady,
    fireControlPreparing: fireControlPreparing,
    controllerCombat: {
      start: controllerCombatStart,
      bound: controllerBoundStart,
      end: controllerCombatEnd,
      stage: controllerCombatStage
    },
    fireControlObservation: fireControlObservation,
    suppressionStance: suppressionStance,
    firingLineClear: firingLineClear,
    crestPrepPoint: crestPrepPoint,
    commitStance: commitStance,
    transitStanceOf: transitStanceOf,
    settleTransitStance: settleTransitStance,
    requestStance: requestStance,
    markUrgent: markUrgent,
    clearUrgent: clearUrgent,
    interruptGun: interruptGun,
    stationClaimed: stationClaimed,
    stationLeft: stationLeft,
    playerFace: playerFace,
    unemplaceGun: unemplaceGun,
    delayFire: delayFire,
    applyStance: applyStance,
    resetSoldier: resetSoldier,
    resetSquad: resetSquad,
    stateOf: state,
    parseCombatHandoff: parseCombatHandoff,
    tuning: {
      REACT: REACT,
      AIM_CONE: AIM_CONE,
      ALERT_HOLD: ALERT_HOLD,
      COVER_RANGE: COVER_RANGE,
      USEFUL_COVER: USEFUL_COVER,
      OPEN_COVER: OPEN_COVER,
      MAX_SUPPRESSORS: MAX_SUPPRESSORS,
      SUPPRESS_BURST: SUPPRESS_BURST,
      SUPPRESS_PAUSE: SUPPRESS_PAUSE,
      PREWARNED_REACT: PREWARNED_REACT,
      STANCE_HOLD: STANCE_HOLD,
      PRONE_HOLD: PRONE_HOLD,
      LOW_GAP_HOLD: LOW_GAP_HOLD,
      AIM_SETTLE: AIM_SETTLE,
      COVER_FIRE: COVER_FIRE,
      CONTACT_STANCE: CONTACT_STANCE,
      COVER_STANCE: COVER_STANCE,
      ALERT_LATCH: ALERT_LATCH,
      COMBAT_HANDOFF_ON: COMBAT_HANDOFF_ON,
      COMBAT_HANDOFF_QUIET: COMBAT_HANDOFF_QUIET,
      ACT: ACT,
      RAGE_LOCK: RAGE_LOCK,
      RAGE_GUARD_CHARGE: RAGE_GUARD_CHARGE,
      RAGE_TRANCE: RAGE_TRANCE,
      ACT_TUNING: ACT_TUNING
    }
  };
  if (typeof console !== 'undefined')
    root.GTLog('[ENGAGE] state/fire owner loaded; combat locomotion proposed to the Movement Resolver');
})(typeof window !== 'undefined' ? window : globalThis);
