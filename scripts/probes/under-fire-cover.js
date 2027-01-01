/* #879, after #983: why a man under fire in the open never starts a move to cover. Observe only: reads Engagement's
   state, the cover owner's lists and the two observe-only hooks sc001-episodes reads; writes nothing and draws no
   random number.
   An episode starts, every second, for a live man, not embarked, out of cover (prone cover potential above 0.88, the
   soldier mind's own test) and under fire (BattleEngagement.underFireNow: pinned, or incoming fire inside the
   return-fire window), at most one per man per 60 s. Unlike SC-001 he needs neither a target nor a usable slot, so
   the men under fire without either are counted too. At the start:
     trouble   what take-cover would shelter him from: his live target, else the incoming-fire point of his own contact
               (SquadAI.soldierContact, source 'incoming'), else his last-seen point; 'none' when there is none
     slot      BattleCoverPositions.candidates(man, sim, trouble, 26): the usable slots, binned by the nearest (<5,
               5-15, 15-26 m, 'no-slot'); with none, the nearest raw slot of any status (BattleCoverPositions.snapshot)
               is binned too (<6, 6-15, 15-26, 26 m+, none), to split "cover here but not usable" from open ground
   Open episodes are sampled every simulation step through +10 s inclusive. A move to cover starts when
   he is first seen bound to a cover slot (Engagement `bound` with
   `eng.cover`: own when its reason is soldier-skill:take-cover, else controller), diving for a flee slot
   (`eng.fleeCover`, #961), or when take-cover selects a slot (BattleCoverEligibilityObserver); `already-` marks a move
   he was making when the episode began. The episode ends at the first of died, in-cover, in-station or 10 s (open).
   An episode with no start that ends open or dead (noStart) is given the reason no move began, as sc001-episodes
   names it: search-failed:<class>, pre-gated:<gate>, or held:<what kept take-cover from running> (runDrill's and
   BattleSoldierSkills.select's facts in their order; no-trigger:<state> adds the soldier-skill tick's reason).
   pinnedShare bins the share of his window's samples in which he was pinned (suppressedUntil ahead).
   byCase (#1041, Kit's count) splits the episodes by what take-cover could shelter from: 'target'; 'incoming'
   (his own incoming-fire belief); 'belief-slot' (no target, a told, heard or seen belief from
   SquadAI.soldierContact, and a usable slot against that belief within 26 m: the men ?coverFromBelief is meant to
   move); 'belief-no-slot'; 'no-belief' (nothing to shelter from). beliefSource counts the belief's source.
   outcomeByStart partitions each case by observed movement on entry, a fresh start, or no observed start.
   The last group includes incidental arrivals. noStart still means open or dead with no observed start. */
(function (root) {
  'use strict';
  var R = 26,
    FOLLOW_S = 10,
    GAP_S = 60,
    USEFUL = 0.88,
    c,
    open,
    nextEnrollment,
    last,
    events,
    mine,
    skillEvents,
    mineSkill;
  function bump(map, key, n) {
    map[key] = (map[key] || 0) + (n == null ? 1 : n);
  }
  function commonest(map) {
    var best = null;
    Object.keys(map).forEach(function (k) {
      if (best == null || map[k] > map[best]) best = k;
    });
    return best;
  }
  function inCover(s, sim) {
    var F = root.BattleObstacleField,
      p = s.root && s.root.position;
    return !!(F && p && F.coverPotentialAt(sim.obstacles, p.x, p.z) <= USEFUL);
  }
  function inStation(s) {
    var P = root.BattleTacticalPositions,
      t = P && P.current ? P.current(s) : null;
    return !!(t && t.occupiedAt != null);
  }
  function embarked(s) {
    var T = root.BattleSquadTransport;
    return !!(T && T.carrierId && T.carrierId(s) != null);
  }
  function underFire(s, sim) {
    var E = root.BattleEngagement;
    return !!(E && E.underFireNow && E.underFireNow(s, sim));
  }
  /* What kept take-cover from running this step: sc001-episodes' reading, in runDrill's then select()'s order. */
  var REACTIONS = { flee: 1, cower: 1, freeze: 1, rage: 1 };
  function heldBy(s, sim, windows) {
    var e = s.eng || {},
      st = e.state || '?';
    if (REACTIONS[st]) return 'reaction:' + st;
    if (st === 'withdraw') return 'withdraw';
    if (st === 'throw') return 'grenade';
    if (st === 'station') return 'station-assigned';
    if (st === 'pinned') return 'pinned';
    var Q = root.BattleSquadStability,
      role = Q && Q.controllerBound && Q.controllerBound.role ? Q.controllerBound.role(s, sim) : null;
    if (role) return 'bound-lease:' + role;
    var sq = s.squad;
    if (sq) {
      if (!windows.has(sq)) {
        var CM = root.BattleTacticalCoveredManeuver,
          sum = CM && CM.summary ? CM.summary(sq) : null;
        windows.set(sq, !!(sum && sum.pendingCover));
      }
      if (windows.get(sq)) return 'covered-maneuver';
      if (sq.commandPhase === 'regroup') return 'regroup';
    }
    if (e.followLeg) return 'follow-direction';
    return 'no-trigger:' + st;
  }
  function classOf(tally) {
    var cc = tally && tally.cooc,
      out = (tally && tally.outcome) || '';
    if (out === 'selected' || out === 'incumbent-preferred') return 'selected';
    if (!cc) return 'unclassed';
    if (!cc.candidates) return 'no-candidate';
    if (cc.geometricPass) return 'blocked-late';
    if (Object.keys(cc.single || {}).length)
      return 'unlock-single' + (cc.singleBest ? ':' + cc.singleBest.gate : '');
    if (Object.keys(cc.pair || {}).length) return 'unlock-pair';
    return 'locked';
  }
  function trim(list, now) {
    while (list.length && list[0].t < now - FOLLOW_S - 2) list.shift();
  }
  function observe(s, battle, stage, code, tally) {
    var list = events.get(s),
      now = +battle.time || 0;
    if (!list) events.set(s, (list = []));
    var result = stage === 'search' ? classOf(tally) : String(code);
    list.push({ t: now, stage: String(stage), code: result });
    /* A selection can precede arrival or death in the very same step. Keep the earliest receipt. */
    var ep = open.get(s);
    if (
      ep &&
      !ep.startKind &&
      stage === 'search' &&
      result === 'selected' &&
      now >= ep.at &&
      now <= ep.at + FOLLOW_S + 1e-6
    ) {
      ep.startKind = 'own-take-cover';
      ep.startAt = now;
    }
    trim(list, now);
  }
  function skillReason(f, id) {
    if (f.movingTask) return 'moving-task';
    if (f.reacting) return 'reacting';
    if (f.receivedRetreat) return 'regroup';
    if (id === 'follow-direction') return 'follow-direction';
    if (id === 'take-cover') return 'take-cover-before-gates';
    if (!f.personalContact && !f.ownCover) return 'no-contact';
    return 'no-skill';
  }
  function observeSkill(s, battle, drill, facts, id) {
    var list = skillEvents.get(s),
      now = +battle.time || 0;
    if (!list) skillEvents.set(s, (list = []));
    list.push({ t: now, reason: skillReason(facts || {}, id) });
    trim(list, now);
  }
  /* Engagement's observe-only hooks are shared by every probe that chains them (sc001-episodes, under-fire-cover). Each
     link carries its own prev, so a probe finds itself anywhere in the chain instead of re-installing on top of another
     chaining probe (which made the two call each other forever, Kiro on #1035), and unlinks only itself at report. */
  function link(fn) {
    var node = function (a, b, c2, d, e2) {
      if (typeof node.prev === 'function') node.prev(a, b, c2, d, e2);
      fn(a, b, c2, d, e2);
    };
    node.prev = null;
    node.chainLink = true;
    return node;
  }
  function linked(name, node) {
    for (var f = root[name], n = 0; f && n < 64; f = f.chainLink ? f.prev : null, n++)
      if (f === node) return true;
    return false;
  }
  function attach(name, node) {
    if (linked(name, node)) return;
    node.prev = root[name] || null;
    root[name] = node;
  }
  function detach(name, node) {
    if (root[name] === node) {
      root[name] = node.prev || null;
      return;
    }
    for (var f = root[name], n = 0; f && f.chainLink && n < 64; f = f.prev, n++)
      if (f.prev === node) {
        f.prev = node.prev;
        return;
      }
  }
  /* Chained like sc001-episodes: any observer already installed keeps receiving every call; re-checked each sample. */
  function install() {
    attach('BattleSoldierSkillObserver', mineSkill);
    attach('BattleCoverEligibilityObserver', mine);
  }
  function inWindow(list, ep) {
    return (list || []).filter(function (x) {
      return x.t >= ep.at - 1e-6 && x.t <= ep.at + FOLLOW_S + 1e-6;
    });
  }
  /* The move to cover on this step, if any. */
  function moveKind(s) {
    var e = s.eng || {};
    if (e.state === 'flee' && e.fleeCover) return 'flee-to-cover';
    if (e.state === 'bound' && e.cover)
      return String(e.moveReason || '').indexOf('soldier-skill:take-cover') === 0
        ? 'own-take-cover'
        : 'controller-bound';
    return null;
  }
  function trouble(s, sim) {
    var t = s.target,
      e = s.eng || {};
    if (t && !t.dead && t.root) return { p: { x: t.root.position.x, z: t.root.position.z }, src: 'target' };
    var SA = root.SquadAI,
      k = SA && SA.soldierContact ? SA.soldierContact(s, sim) : null;
    if (k && k.source === 'incoming' && isFinite(k.x) && isFinite(k.z))
      return { p: { x: k.x, z: k.z }, src: 'incoming' };
    if (e.lastSeen) return { p: { x: e.lastSeen.x, z: e.lastSeen.z }, src: 'last-seen' };
    return null;
  }
  /* The case take-cover sees: a combat target, else his own belief (SquadAI.soldierContact), with the nearest usable
     slot against a told, heard or seen belief. */
  function caseOf(s, sim, C) {
    var t = s.target;
    if (t && !t.dead && t.root) return { kase: 'target', src: 'target' };
    var SA = root.SquadAI,
      k = SA && SA.soldierContact ? SA.soldierContact(s, sim) : null;
    if (!k || !isFinite(+k.x) || !isFinite(+k.z)) return { kase: 'no-belief', src: 'none' };
    var src = String(k.source || '?');
    if (src === 'incoming') return { kase: 'incoming', src: src };
    if (src !== 'told' && src !== 'heard' && src !== 'seen') return { kase: 'no-belief', src: src };
    var cands = C && C.candidates ? C.candidates(s, sim, { x: +k.x, z: +k.z }, R) || [] : [];
    return { kase: cands.length ? 'belief-slot' : 'belief-no-slot', src: src };
  }
  function slotBin(m) {
    return m == null ? 'no-slot' : m < 5 ? 'slot<5m' : m < 15 ? 'slot5-15m' : 'slot15-26m';
  }
  function rawBin(m) {
    return m == null ? 'none' : m < 6 ? '<6m' : m < 15 ? '6-15m' : m < 26 ? '15-26m' : '26m+';
  }
  function nearestRaw(s, sim) {
    var C = root.BattleCoverPositions,
      snap = (C && C.snapshot ? C.snapshot(sim) : []) || [],
      p = s.root.position,
      best = null;
    for (var i = 0; i < snap.length; i++) {
      var d = Math.hypot(snap[i].x - p.x, snap[i].z - p.z);
      if (best == null || d < best) best = d;
    }
    return best;
  }
  function latencyBin(dt) {
    return dt <= 0 ? 'already' : dt < 1.5 ? '<1.5s' : dt < 3.5 ? '1.5-3.5s' : '3.5-10s';
  }
  function pinBin(ep) {
    if (!ep.samples || !ep.pinned) return '0';
    return ep.pinned * 2 < ep.samples ? '<50%' : '>=50%';
  }
  function outcomes() {
    return { inCover: 0, inStation: 0, died: 0, open: 0 };
  }
  function blankRow() {
    return {
      episodes: 0,
      inCover: 0,
      inStation: 0,
      died: 0,
      open: 0,
      started: 0,
      noStart: 0,
      noStartCauses: {}
    };
  }
  function blank() {
    var b = blankRow();
    b.men = 0;
    b.startedBy = {};
    b.startLatency = {};
    b.outcomeStarted = outcomes();
    b.outcomeNoStart = outcomes();
    b.noStartKind = {};
    b.trouble = {};
    b.bySlot = {};
    b.noSlotRaw = {};
    b.byCase = {};
    b.beliefSource = {};
    b.pinnedShare = {};
    b.noStartPinnedShare = {};
    b.notStartedStates = {};
    return b;
  }
  function sideOf(f) {
    return (c.bySide[f] = c.bySide[f] || blank());
  }
  function row(r, outcome, started, why) {
    r.episodes++;
    r[outcome]++;
    if (started) r.started++;
    else if (why) {
      r.noStart++;
      bump(r.noStartCauses, why);
    }
  }
  /* The reason no move began, as sc001-episodes names it. */
  function why(ep, s) {
    var list = inWindow(events.get(s), ep),
      searches = {},
      gates = {};
    list.forEach(function (x) {
      if (x.stage === 'search') {
        if (x.code !== 'selected') bump(searches, x.code);
      } else bump(gates, x.code);
    });
    if (Object.keys(searches).length) return 'search-failed:' + commonest(searches);
    var real = {};
    Object.keys(gates).forEach(function (k) {
      if (k !== 'cadence') real[k] = gates[k];
    });
    if (Object.keys(real).length) return 'pre-gated:' + commonest(real);
    if (gates.cadence) return 'pre-gated:cadence';
    var held = commonest(ep.held) || 'no-trigger:?';
    if (held.indexOf('no-trigger:') === 0) {
      var r = {};
      inWindow(skillEvents.get(s), ep).forEach(function (x) {
        bump(r, x.reason);
      });
      held += ':' + (commonest(r) || 'no-skill-tick');
    }
    return 'held:' + held;
  }
  function close(ep, s, outcome) {
    var started = !!ep.startKind,
      reason = !started && (outcome === 'open' || outcome === 'died') ? why(ep, s) : null;
    [sideOf(ep.faction), c.total].forEach(function (r) {
      row(r, outcome, started, reason);
      (started ? r.outcomeStarted : r.outcomeNoStart)[outcome]++;
      if (started) {
        bump(r.startedBy, ep.startKind);
        bump(r.startLatency, latencyBin(ep.startAt - ep.at));
      } else if (reason) {
        bump(r.noStartKind, reason.split(':')[0]);
        bump(r.noStartPinnedShare, pinBin(ep));
        bump(r.notStartedStates, commonest(ep.states) || '?');
      }
      bump(r.trouble, ep.troubleSrc);
      bump(r.pinnedShare, pinBin(ep));
      row((r.bySlot[ep.slotBin] = r.bySlot[ep.slotBin] || blankRow()), outcome, started, reason);
      if (ep.slotBin === 'no-slot') bump(r.noSlotRaw, ep.rawBin);
      var cr = (r.byCase[ep.kase] = r.byCase[ep.kase] || blankRow());
      row(cr, outcome, started, reason);
      cr.startedBy = cr.startedBy || {};
      if (started) bump(cr.startedBy, ep.startKind);
      if (!cr.outcomeByStart)
        cr.outcomeByStart = { already: outcomes(), fresh: outcomes(), unobserved: outcomes() };
      var group = !started ? 'unobserved' : ep.startKind.indexOf('already-') === 0 ? 'already' : 'fresh';
      cr.outcomeByStart[group][outcome]++;
      bump(r.beliefSource, ep.beliefSrc);
    });
  }
  function stateLabel(s) {
    var e = s.eng || {},
      w = String((e.transition && e.transition.reason) || e.moveReason || '');
    return (e.state || '?') + ' ' + w.slice(0, 32);
  }
  /* Living arrivals can still show a bound or dive on the step they enter shelter.
     Record it before closing, without treating terminal steps as extra pin/hold samples. */
  function recordMove(ep, s, now) {
    if (ep.startKind) return;
    var kind = moveKind(s);
    if (
      !kind &&
      now === ep.at &&
      (events.get(s) || []).some(function (x) {
        return x.t === now && x.stage === 'search' && x.code === 'selected';
      })
    )
      kind = 'own-take-cover';
    if (!kind) return;
    ep.startKind = (now === ep.at ? 'already-' : '') + kind;
    ep.startAt = now;
  }
  function follow(ep, s, sim, now, windows) {
    ep.samples++;
    if ((+s.suppressedUntil || 0) > now) ep.pinned++;
    if (!ep.startKind) {
      bump(ep.states, stateLabel(s));
      bump(ep.held, heldBy(s, sim, windows));
    }
  }
  (root.BattleProbes = root.BattleProbes || {})['under-fire-cover'] = {
    every: 0,
    start: function () {
      nextEnrollment = 0;
      c = { radiusM: R, followSeconds: FOLLOW_S, total: blank(), bySide: {}, menSeen: {} };
      open = new Map();
      last = new Map();
      events = new Map();
      mine = link(observe);
      skillEvents = new Map();
      mineSkill = link(observeSkill);
      install();
    },
    sample: function (sim) {
      install();
      var now = +sim.time || 0,
        windows = new Map();
      open.forEach(function (ep, s) {
        var age = now - ep.at,
          end = 'open';
        if (age <= FOLLOW_S + 1e-6) {
          if (!s.dead) recordMove(ep, s, now);
          if (s.dead) end = 'died';
          else if (inCover(s, sim)) end = 'inCover';
          else if (inStation(s)) end = 'inStation';
          else {
            follow(ep, s, sim, now, windows);
            if (age < FOLLOW_S - 1e-6) return;
          }
        }
        close(ep, s, end);
        open.delete(s);
      });
      if (now + 1e-9 < nextEnrollment) return;
      nextEnrollment = now + 1;
      var all = root.BattleModules.unitsFor(sim);
      for (var i = 0; i < all.length; i++) {
        var s = all[i];
        if (!s || !s.root) continue;
        if (s.dead || embarked(s)) continue;
        if (last.has(s) && now - last.get(s) < GAP_S) continue;
        if (!underFire(s, sim) || inCover(s, sim)) continue;
        last.set(s, now);
        var th = trouble(s, sim),
          C = root.BattleCoverPositions,
          cands = th && C && C.candidates ? C.candidates(s, sim, th.p, R) || [] : [],
          near = null;
        for (var j = 0; j < cands.length; j++)
          if (near == null || +cands[j].distance < near) near = +cands[j].distance;
        var cs = caseOf(s, sim, C),
          key = String(s.id) + ':' + s.faction;
        if (!c.menSeen[key]) {
          c.menSeen[key] = true;
          sideOf(s.faction).men++;
          c.total.men++;
        }
        var ep = {
          at: now,
          faction: s.faction,
          troubleSrc: th ? th.src : 'none',
          slotBin: slotBin(near),
          rawBin: near == null ? rawBin(nearestRaw(s, sim)) : null,
          kase: cs.kase,
          beliefSrc: cs.src,
          samples: 0,
          pinned: 0,
          states: {},
          held: {},
          startKind: null,
          startAt: null
        };
        recordMove(ep, s, now);
        if (inStation(s)) {
          close(ep, s, 'inStation');
          continue;
        }
        follow(ep, s, sim, now, windows);
        open.set(s, ep);
      }
    },
    report: function () {
      [c.total]
        .concat(
          Object.keys(c.bySide).map(function (f) {
            return c.bySide[f];
          })
        )
        .forEach(function (r) {
          r.openAtEnd = 0;
          r.noStartCauses = top(r.noStartCauses, 16);
          r.notStartedStates = top(r.notStartedStates, 12);
          Object.keys(r.bySlot).forEach(function (k) {
            r.bySlot[k].noStartCauses = top(r.bySlot[k].noStartCauses, 10);
          });
          Object.keys(r.byCase).forEach(function (k) {
            r.byCase[k].noStartCauses = top(r.byCase[k].noStartCauses, 10);
          });
        });
      open.forEach(function (ep) {
        c.total.openAtEnd++;
        sideOf(ep.faction).openAtEnd = (sideOf(ep.faction).openAtEnd || 0) + 1;
      });
      open.clear();
      detach('BattleCoverEligibilityObserver', mine);
      detach('BattleSoldierSkillObserver', mineSkill);
      return { radiusM: c.radiusM, followSeconds: c.followSeconds, total: c.total, bySide: c.bySide };
    }
  };
  /* The k commonest labels; the rest add up under 'other', so the counts still sum. */
  function top(map, k) {
    var out = {};
    Object.keys(map)
      .sort(function (a, b) {
        return map[b] - map[a];
      })
      .forEach(function (key, i) {
        if (i < k) out[key] = map[key];
        else out.other = (out.other || 0) + map[key];
      });
    return out;
  }
})(window);
