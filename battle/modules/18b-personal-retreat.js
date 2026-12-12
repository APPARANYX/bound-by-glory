/* Personal retreat (spec 004, slice S3: the cut-off man). On by default; `?personalRetreat=0` restores
   the squad-state readers exactly (a retreat or regroup reaches every man on the Squad Leader's tick).

   A squad's retreat or regroup reaches a man only in one of three ways:
   - he hears it: he has personally adopted a movement order whose action is `retreat` (or `regroup`)
     from Command Reception, while his squad is still in that retreat or regroup;
   - he sees it: a squadmate withdrawing comes into his sight (visual range and line of sight, as
     Command Reception's visual channel), and he takes it in after his own recognition and processing
     time (Command Reception's visual-channel numbers, scaled by his stats and stress);
   - he realizes he is alone ("oh no, I'm alone"): a checklist of cues he perceives himself, never a
     timer. He checks only when he is able to look around (not pinned, suppressed, running, throwing or
     reacting to stress), and only once an order addressed to him has gone out that no link could
     deliver (his squad has moved on without him). A look takes his recognition time; he is alone when
     (a) he sees no squadmate, (b) he has heard none since his last look (a squadmate within voice range,
     a squadmate's gunfire within hearing range, a same-squad callout), and (c) he calls out and nobody
     answers (a `checkIn` callout through module 09, answered only by a squadmate who hears it, with
     the answer's own travel time).

   Seen or alone, he falls back on his own to the last safe rally point he knew: his squad's
   `safePoint` as it stood when he last adopted an order (base if he knew none). The movement goes
   through module 16's survival-fallback publication (one writer) and the Movement Resolver; Engagement
   runs it as its withdraw drill. It ends when he adopts any new order (16 hands authority back), sees a
   squadmate who is not falling back, or a squadmate comes within voice range. A released controller
   order is never resurrected (16's controllerReleaseFinal rule still applies).

   Cleanup (b2, Ivan #863 B1a-B4; ?survivalReception=0): a remnant's extraction home reaches him through Command
   Reception; a man cut off from an extracting squad falls back to its extraction home, not a field safe point; a
   fall-back ends on arrival, and every end clears 16's survival key so his next adopted order takes him.

   Owns the per-man personal retreat record (a WeakMap, no soldier or squad field). Reads Command
   Reception, Engagement, the callout channel, positions and line of sight. Draws no combat RNG: spreads
   come from a hash of the soldier and the look, as Command Reception's do. */
(function (root) {
  'use strict';
  if (root.BattlePersonalRetreat) return;

  var SEARCH = typeof location !== 'undefined' ? location.search || '' : '',
    ON = !/[?&]personalRetreat=(?:0|off|false)(?:&|#|$)/i.test(SEARCH);
  var FALL_BACK_KEY = 'personal-fall-back',
    ARRIVE = 3; // metres: his fall-back has reached its point (b2, B3)

  /* Engagement states in which a man is not free to look around: down, moving under fire, reacting
     to stress, throwing or already pulling back. */
  var BUSY = { pinned: 1, bound: 1, throw: 1, withdraw: 1, flee: 1, freeze: 1, cower: 1, rage: 1 };
  var records = new WeakMap(),
    counts = new WeakMap();

  function hash01(a, b) {
    var s = String(a) + '|' + String(b),
      h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
  }
  function pos(s) {
    return s && s.root && s.root.position;
  }
  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
  function copy(p) {
    return p && isFinite(+p.x) && isFinite(+p.z) ? { x: +p.x, z: +p.z } : null;
  }
  function CR() {
    var C = root.BattleCommandReception;
    return C && C.movementEnabled && C.movementEnabled() ? C : null;
  }
  function tally(battle, key) {
    var c = counts.get(battle);
    if (!c) counts.set(battle, (c = {}));
    c[key] = (c[key] || 0) + 1;
  }
  function squadRetreat(sq) {
    return !!sq && (sq.state === 'retreat' || sq.commandPhase === 'retreat');
  }
  function teamKey(s) {
    var Q = root.BattleSquadStability;
    return (Q && Q.teamKeyFor && Q.teamKeyFor(s)) || (s && s._fireteamKey) || null;
  }
  /* The movement order he has personally adopted with this action, in his own slot or his fireteam's. */
  function heard(s, battle, action) {
    var C = CR();
    if (!C) return true; // no receipt model (?commandMovement=0): the squad's word is all there is
    var mine = C.adoptedView(s, battle, 'movement', 'soldier:' + String(s.id));
    if (mine && mine.action === action) return true;
    var key = teamKey(s),
      team = key && C.adoptedView(s, battle, 'movement', 'fireteam:' + key);
    return !!(team && team.action === action);
  }
  function record(s, battle) {
    var r = records.get(s);
    if (!r || r.battle !== battle) {
      r = {
        battle: battle,
        adopted: '',
        safePoint: null,
        look: null,
        lastLookAt: null,
        heardAt: -Infinity,
        call: null,
        seen: null,
        knownWithdrawing: {},
        looks: 0,
        fallBack: null,
        arrived: null
      };
      records.set(s, r);
    }
    return r;
  }
  function fallingBack(s, battle) {
    var r = ON && s && records.get(s);
    return !!(r && r.battle === battle && r.fallBack);
  }

  /* The readers. Off: exactly the squad-state expressions they replaced. */
  function retreating(s, battle, stateOnly) {
    var sq = s && s.squad;
    if (!ON) return !!sq && (sq.state === 'retreat' || (!stateOnly && sq.commandPhase === 'retreat'));
    if (fallingBack(s, battle)) return true;
    var squad = !!sq && (sq.state === 'retreat' || (!stateOnly && sq.commandPhase === 'retreat'));
    /* The squad's own retreat movement on him (16's survival publication, which bypasses Command Reception) is the
       retreat reaching him: the resolver already walks him home on it, so Engagement and the cover owner must read
       him as retreating too (Kit #916 round 2: men walked home in a fight stance, never entering withdraw). */
    return squad && (heard(s, battle, 'retreat') || squadSurvivalMove(s));
  }
  function regrouping(s, battle) {
    var sq = s && s.squad;
    if (!ON) return !!sq && sq.commandPhase === 'regroup';
    return !!sq && sq.commandPhase === 'regroup' && !fallingBack(s, battle) && heard(s, battle, 'regroup');
  }

  function engState(s) {
    var E = root.BattleEngagement,
      e = E && E.stateOf && E.stateOf(s);
    return (e && e.state) || '';
  }
  function ableToLook(s, battle) {
    return !BUSY[engState(s)] && !((+s.suppressedUntil || 0) > battle.time);
  }
  /* His recognition and processing time for one cue: Command Reception's numbers and scale. */
  function recognize(s, start, salt, visual) {
    var C = root.BattleCommandReception,
      T = (C && C.tuning) || {},
      scale = C && C.recognitionScale ? C.recognitionScale(s) : 1,
      id = String(s.id),
      h1 = hash01(salt, id + ':attention'),
      h2 = hash01(salt, id + ':process');
    return (
      start +
      (visual ? +T.VISUAL_SIGNAL || 0 : 0) +
      (+T.ATTENTION || 0) +
      h1 * (+T.ATTENTION_SPREAD || 0) +
      ((+T.PROCESS || 0) + h2 * (+T.PROCESS_SPREAD || 0)) * scale
    );
  }
  function visible(a, b, battle) {
    var C = root.BattleCommandReception,
      range = (C && C.tuning && C.tuning.VISUAL_RANGE) || 90,
      pa = pos(a),
      pb = pos(b);
    if (!pa || !pb || dist(pa, pb) > range) return false;
    var S = root.SquadAI;
    if (!S || typeof S.hasLineOfSight !== 'function') return true;
    try {
      return !!S.hasLineOfSight(a, b, battle && battle.heightAt, battle && battle.obstacles);
    } catch (_) {
      return false;
    }
  }
  function mates(s) {
    return ((s.squad && s.squad.members) || []).filter(function (m) {
      return m && m !== s && !m.dead && m.root;
    });
  }
  function mateById(s, id) {
    var list = mates(s);
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function voiceRange() {
    var C = root.BattleCommandReception;
    return (C && C.tuning && C.tuning.VOICE_RANGE) || 45;
  }
  function pullingBack(m, battle) {
    return engState(m) === 'withdraw' || fallingBack(m, battle);
  }

  /* An order addressed to him that no link could deliver: his squad has moved on without him. */
  function unreached(s, battle) {
    var C = CR();
    if (!C || !C.peek) return false;
    var mine = C.peek(s, battle, 'movement', 'soldier:' + String(s.id));
    if (mine && mine.unreachable) return true;
    var key = teamKey(s),
      team = key && C.peek(s, battle, 'movement', 'fireteam:' + key);
    return !!(team && team.unreachable);
  }
  /* (b): what he hears of his squad this tick, kept as the time he last heard one. */
  function hearSquad(s, battle, r, voiceOnly) {
    var p = pos(s),
      t = battle.time,
      vr = voiceRange();
    var list = mates(s);
    for (var i = 0; i < list.length; i++) {
      if (!(voiceOnly && pullingBack(list[i], battle)) && dist(pos(list[i]), p) <= vr) {
        r.heardAt = t;
        return;
      }
    }
    if (voiceOnly) {
      var K0 = root.BattleCallouts,
        d0 = K0 && K0.heardBy && K0.heardBy(battle, s);
      if (d0 && d0.sameSquad) r.heardAt = Math.max(r.heardAt, d0.at);
      return;
    }
    var S = root.SquadAI,
      P = (S && S.PERCEPTION) || {},
      hearRange = P.HEAR_RANGE || 120,
      memory = P.HEAR_MEMORY || 1.5,
      shots = battle._gunfire || [];
    for (var j = shots.length - 1; j >= 0; j--) {
      var g = shots[j];
      if (t - g.at > memory) break;
      if (
        g.unit &&
        g.unit !== s &&
        g.unit.squad === s.squad &&
        Math.hypot(g.x - p.x, g.z - p.z) <= hearRange
      ) {
        r.heardAt = Math.max(r.heardAt, g.at);
        return;
      }
    }
    var K = root.BattleCallouts,
      d = K && K.heardBy && K.heardBy(battle, s);
    if (d && d.sameSquad) r.heardAt = Math.max(r.heardAt, d.at);
  }

  function survivalReception() {
    var Q = root.BattleSquadStability;
    return !!(Q && Q.survivalReception && Q.survivalReception());
  }
  function knownSafePoint(s, r) {
    var sq = s.squad || {},
      S = root.SquadAI;
    /* (b2, B1a): a man cut off from a remnant extracting home falls back to its extraction home, which every man of
       the squad knows; a field safe point would leave him short of base and the squad could never reconstitute. */
    if (survivalReception() && S && S.isExtractionToHome && S.isExtractionToHome(sq)) {
      var home = copy(S.extractionHome ? S.extractionHome(sq) : sq.home);
      if (home) return home;
    }
    return copy(r.safePoint) || copy(sq.baseHome) || copy(sq.home);
  }
  /* Stamp the squad's safe point whenever he adopts a new movement order (the last one he received). */
  function stamp(s, battle, r) {
    var C = CR();
    if (!C) return;
    var mine = C.adoptedView(s, battle, 'movement', 'soldier:' + String(s.id)),
      key = teamKey(s),
      team = key && C.adoptedView(s, battle, 'movement', 'fireteam:' + key),
      sig = (mine ? mine.envelopeId : '') + '/' + (team ? team.envelopeId : '');
    if (sig === r.adopted) return;
    var fresh = r.adopted !== '';
    r.adopted = sig;
    if (sig === '/') return; // nothing adopted yet: he knows no safe point
    r.safePoint = copy(s.squad && s.squad.safePoint);
    r.arrived = null; // a new order: wherever he waited, he is under orders again
    /* FR-014: any new order he adopts ends his isolation. */
    if (fresh && r.fallBack) end(s, battle, r, 'new order adopted');
    /* An order heard is word from his squad, and it is newer than any withdrawal he already knew of: those
       squadmates no longer send him back on their own (#916 mini-meeting 002 re-started the fall-back
       0.45 s after he adopted an order, on the same withdrawing mate). One seen pulling back later still does. */
    r.heardAt = Math.max(r.heardAt, battle.time);
    r.knownWithdrawing = {};
    var ms = mates(s);
    /* Only a withdrawal he can see now is one he knew of (Kiro K2): one out of sight stays news for later. */
    for (var i = 0; i < ms.length; i++)
      if (pullingBack(ms[i], battle) && inCone(s, ms[i], battle) && visible(s, ms[i], battle))
        r.knownWithdrawing[ms[i].id] = true;
    r.call = null;
    r.look = null;
    r.seen = null;
  }

  /* A squad survival movement (16's retreat publication) already walks him back: one movement owner per
     man, so his own fall-back neither starts over it nor stays on once one arrives (#916 writer ping-pong). */
  function squadSurvivalMove(s) {
    return !!(s._survivalMovementKey && s._survivalMovementKey !== FALL_BACK_KEY);
  }
  function start(s, battle, r, cause, detail) {
    var point = knownSafePoint(s, r);
    if (!point) return false;
    /* (b2, B3; Kiro #917): already where he would fall back to, there is nothing to fall back to: he waits there. */
    if (survivalReception() && dist(pos(s), point) <= ARRIVE) {
      r.arrived = { point: point, at: battle.time };
      r.look = r.call = r.seen = null;
      return false;
    }
    r.fallBack = { cause: cause, since: battle.time, point: point, detail: detail || '' };
    /* The withdrawal he acts on stays known: once this fall-back ends it does not send him back again; only
       a mate who stops and then pulls back again does (Kiro K1, Kit #916: 2,752 one-tick re-triggers). */
    if (r.seen) r.knownWithdrawing[r.seen.by] = true;
    r.look = null;
    r.call = null;
    r.seen = null;
    tally(battle, cause);
    var Q = root.BattleSquadStability;
    if (Q && Q.personalFallBack) Q.personalFallBack(s, battle, point);
    return true;
  }
  function end(s, battle, r, why) {
    if (!r.fallBack) return;
    if (why === 'arrived') r.arrived = { point: copy(r.fallBack.point), at: battle.time };
    r.fallBack = null;
    r.look = null;
    r.call = null;
    r.seen = null;
    r.lastLookAt = battle.time;
    tally(battle, 'ended:' + why);
    /* (b2, B3): the survival key is 16's; it clears so his next adopted order can take him. */
    var Q = root.BattleSquadStability;
    if (Q && Q.endPersonalFallBack) Q.endPersonalFallBack(s);
  }

  /* One look around: (a) a squadmate in sight who is not pulling back. */
  function seesSquad(s, battle) {
    var list = mates(s);
    for (var i = 0; i < list.length; i++)
      if (!pullingBack(list[i], battle) && visible(s, list[i], battle)) return true;
    return false;
  }
  /* Passive sight (FR-011): inside his view cone as Perception has it (focus, peripheral for a man on
     the move, right behind him only close by), within Command Reception's visual range. A deliberate
     look around (seesSquad) turns his head, so it has no cone. */
  function inCone(s, m, battle) {
    var S = root.SquadAI,
      P = (S && S.PERCEPTION) || null;
    if (!P || !S.lookYaw) return true;
    var a = pos(s),
      b = pos(m),
      diff = Math.atan2(b.x - a.x, b.z - a.z) - S.lookYaw(s, battle),
      off = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))),
      C = root.BattleCommandReception,
      range = (C && C.tuning && C.tuning.VISUAL_RANGE) || 90,
      d = dist(a, b);
    if (off <= P.FOCUS_HALF) return true;
    if (off <= P.PERIPHERAL_HALF) return d <= range * (m.moving ? P.PERIPHERAL_MOVING : P.PERIPHERAL_RANGE);
    return d <= P.BEHIND_RANGE;
  }
  function seenWithdrawing(s, battle, known) {
    var list = mates(s);
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (!pullingBack(m, battle)) {
        if (known) delete known[m.id];
        continue;
      }
      if (known && known[m.id]) continue;
      if (inCone(s, m, battle) && visible(s, m, battle)) return m;
    }
    return null;
  }

  function update(s, battle) {
    if (!ON || !s || s.dead || s.isPlayer || !s.squad || !battle || !s.root) return;
    var r = record(s, battle),
      t = battle.time;
    stamp(s, battle, r);
    if (r.fallBack) {
      if (squadSurvivalMove(s)) return end(s, battle, r, 'squad retreat movement');
      /* (b2, B3): he has got there; he waits for orders. */
      if (survivalReception() && dist(pos(s), r.fallBack.point) <= ARRIVE)
        return end(s, battle, r, 'arrived');
      /* FR-014: a squadmate in voice range, or one in sight who is not pulling back, ends it. */
      var vr = voiceRange(),
        p = pos(s),
        list = mates(s);
      for (var i = 0; i < list.length; i++)
        if (!pullingBack(list[i], battle) && dist(pos(list[i]), p) <= vr)
          return end(s, battle, r, 'squadmate in voice range');
      /* The checklist's other hearing cues end it too (Kiro K3): a same-squad callout, and, for a man who
         fell back because he was alone, his squad's gunfire. A man who saw his squad withdraw keeps going
         on gunfire: a squad pulling back still fires. */
      var heardBefore = r.heardAt;
      hearSquad(s, battle, r, r.fallBack.cause !== 'cut-off');
      if (r.heardAt > Math.max(heardBefore, r.fallBack.since)) return end(s, battle, r, 'heard his squad');
      if (ableToLook(s, battle)) {
        if (!r.look) r.look = { at: t, doneAt: recognize(s, t, 'rejoin:' + ++r.looks, false) };
        else if (t >= r.look.doneAt) {
          r.look = null;
          if (seesSquad(s, battle)) return end(s, battle, r, 'squadmate in sight');
        }
      } else r.look = null;
      return;
    }
    /* (b2, B3; Kiro #917: 27 cut-off/arrived cycles in 20 s for a lone man at home): once he has arrived he waits for
       orders. No checklist, no callouts, no new fall-back until he adopts an order or moves away from that point. */
    if (r.arrived) {
      if (dist(pos(s), r.arrived.point) > 2 * ARRIVE) r.arrived = null;
      else {
        r.look = r.call = r.seen = null;
        return;
      }
    }
    /* Already pulling back on his squad's word, or moving in its covered retreat: nothing to work out. */
    var Q = root.BattleSquadStability;
    if (
      squadSurvivalMove(s) ||
      (squadRetreat(s.squad) &&
        (heard(s, battle, 'retreat') || (Q && Q.controllerBound && Q.controllerBound.role(s, battle))))
    ) {
      r.seen = null;
      r.call = null;
      r.look = null;
      return;
    }
    /* Q2 (Ivan, #916 round 2): a seen withdrawal sends him back only while his squad is in retreat or
       regroup; one before the squad's word is not his to act on. */
    var withdrawn = squadRetreat(s.squad) || (s.squad && s.squad.commandPhase === 'regroup');
    /* FR-011: a squadmate seen pulling back, taken in after his recognition time. */
    if (r.seen) {
      var by = mateById(s, r.seen.by);
      /* Recognition takes time: if the mate stopped pulling back or left his sight meanwhile, there is
         nothing to take in (Kiro K2). */
      if (!by || !pullingBack(by, battle) || !visible(s, by, battle)) r.seen = null;
      else if (t >= r.seen.adoptAt) {
        if (withdrawn) return void start(s, battle, r, 'seen-withdraw', 'saw ' + r.seen.by);
        r.seen = null;
      } else if (!withdrawn) r.seen = null;
    }
    if (withdrawn && !r.seen) {
      var m = seenWithdrawing(s, battle, r.knownWithdrawing);
      if (m)
        r.seen = {
          by: String(m.id),
          at: t,
          adoptAt: recognize(s, t, 'seen:' + String(m.id) + ':' + t.toFixed(2), true)
        };
    }
    /* FR-012: the cut-off checklist runs once an order for him could not be delivered (D2), or once his squad is
       in retreat or regroup and he has not heard it (Q1, Ivan, #916 round 2). The cues are the same. */
    var checking =
      unreached(s, battle) ||
      (withdrawn && !heard(s, battle, s.squad && s.squad.commandPhase === 'regroup' ? 'regroup' : 'retreat'));
    if (!checking) {
      r.look = null;
      r.call = null;
      return;
    }
    hearSquad(s, battle, r);
    if (r.call) {
      var K = root.BattleCallouts,
        a = K && K.answer ? K.answer(battle, r.call.id) : null;
      if (!a) {
        r.call = null;
        return;
      }
      if (a.answeredAt != null) {
        if (t >= a.answeredAt) {
          r.heardAt = a.answeredAt;
          r.call = null;
          r.lastLookAt = t;
        }
        return;
      }
      if (a.pending) return;
      /* (c) nobody answered: he is on his own. */
      if (r.heardAt > r.call.sentAt) {
        r.call = null;
        return;
      }
      return void start(s, battle, r, 'cut-off', 'callout ' + r.call.id + ' unanswered');
    }
    if (!ableToLook(s, battle)) {
      r.look = null;
      return;
    }
    if (r.lastLookAt == null) r.lastLookAt = t;
    if (!r.look) {
      r.look = { at: t, since: r.lastLookAt, doneAt: recognize(s, t, 'look:' + ++r.looks, false) };
      return;
    }
    if (t < r.look.doneAt) return;
    var since = r.look.since;
    r.look = null;
    r.lastLookAt = t;
    if (seesSquad(s, battle) || r.heardAt > since) return;
    var C2 = root.BattleCallouts,
      msg = C2 && C2.checkIn && C2.checkIn(battle, s);
    if (msg) r.call = { id: msg.id, sentAt: t };
    /* No call could go out (?callouts=0, a refused send): nobody can answer one, so (c) holds (Kiro K3). */ else
      start(s, battle, r, 'cut-off', 'no callout channel');
  }

  /* The fall-back destination the resolver and Engagement execute, or null. */
  function fallBackPoint(s, battle) {
    var r = ON && s && records.get(s);
    return r && r.battle === battle && r.fallBack ? copy(r.fallBack.point) : null;
  }
  function view(s, battle) {
    var r = s && records.get(s);
    if (!r || r.battle !== battle) return null;
    return {
      fallBack: r.fallBack ? Object.assign({}, r.fallBack, { point: copy(r.fallBack.point) }) : null,
      safePoint: copy(r.safePoint),
      looking: !!r.look,
      arrived: r.arrived ? { point: copy(r.arrived.point), at: r.arrived.at } : null,
      calling: r.call ? r.call.id : null,
      seen: r.seen ? Object.assign({}, r.seen) : null,
      lastLookAt: r.lastLookAt,
      heardAt: isFinite(r.heardAt) ? r.heardAt : null
    };
  }
  function telemetry(battle) {
    return Object.assign({ enabled: ON }, counts.get(battle) || {});
  }

  root.BattlePersonalRetreat = {
    version: 'S3-personal-retreat',
    enabled: function () {
      return ON;
    },
    retreating: retreating,
    regrouping: regrouping,
    fallingBack: fallingBack,
    fallBackPoint: fallBackPoint,
    update: update,
    view: view,
    telemetry: telemetry
  };
})(typeof window !== 'undefined' ? window : globalThis);
