/* #879 3c: SC-001 episodes, and why a man with usable cover in reach is not in it 10 s later. Observe only.
   Kit's SC-001 proxy (#858): every second, an episode starts for a live man with a target, not in cover, not embarked,
   with BattleCoverPositions.candidates(man, sim, target, R) > 0, at most one per man per 60 s, at R = 26 m and 50 m.
   Keep the original one-second enrollment cadence. Follow open episodes on every simulation step
   through +10 s inclusive. On a step past the deadline use only the last in-window state. Outcomes:
     in-cover                prone cover potential at his position <= 0.88 (the soldier mind's own test)
     in-station              (#879 3d) he occupies his building firing station: behind a navigation wall, which the
                             obstacle field cannot see, so the 0.88 test reads 1.0 there; counted apart, so SC-001
                             can be read with station holders covered or excluded
     died
     bounding:<own|controller> <m to go>   still bound to a slot when the window ends
     at-slot-not-cover:<own|controller>    reached the slot he was bound to, but it fails the 0.88 test there
     left-slot:<state>       was bound to a slot (or take-cover chose one) in the window, and is no longer bound to it
                             nor at it
     search-failed:<class>   take-cover searched and every search failed (no-candidate, blocked-late, unlock-single,
                             unlock-pair, locked; the commonest)
     pre-gated:<gate>        take-cover was stopped only by its pre-gates (reloading, has-claim, state, cadence...)
     not-attempted:<held-by> take-cover never ran. (#879 3d) held-by is the commonest, over the window's samples, of
                             what kept it from running, read from the facts Engagement's runDrill and
                             BattleSoldierSkills.select use, in their order: reaction:<flee|cower|freeze|rage>,
                             withdraw, grenade, station-assigned (walking to his window), pinned (the pinned drill is
                             a moving task), bound-lease:<move|cover>, covered-maneuver (an open window claims every
                             man of the squad), regroup, follow-direction, or no-trigger:<state>. It is the probe's
                             reading, not a hook. notAttemptedStates keeps the state and reason labels.
   #879 3h, density against selections: at each episode's start, his candidates are counted and typed and the nearest
   measured; byCandidates (1, 2-3, 4-7, 8-15, 16+), byNearest (<5, 5-10, 10-15, 15-26, 26-50 m; also per side) and
   byNearestType give episodes, in cover, in station, died and missed per bin; candidateTypes sums the candidates by
   cover type. #879 3i: every byNearest and byNearestType bin (and per side) also splits its missed episodes by
   causeKind and keeps their top causes, so the ceiling at <5 m can be read by cause.
   #879 no-trigger measure: a not-attempted:no-trigger:<state> episode also names why the soldier-skill tick did not
   run take-cover, the commonest reason in his window from Engagement's observe-only BattleSoldierSkillObserver
   (chained as below): moving-task, reacting, regroup, follow-direction, take-cover-before-gates (take-cover ran and
   returned before its gates: own cover held or resumed), no-contact (no combat threat and no own cover), no-skill,
   or no-skill-tick (the tick never ran for him); noTriggerTargetM bins his target's distance at the start.
   The take-cover events come from Engagement's observe-only BattleCoverEligibilityObserver, which this probe chains
   (any observer already installed, such as the cover-eligibility probe's, keeps receiving every call). */
(function (root) {
  var RADII = [26, 50],
    FOLLOW_S = 10,
    GAP_S = 60,
    USEFUL = 0.88,
    AT_SLOT_M = 1.5,
    c,
    perR,
    nextEnrollment,
    events,
    mine,
    skillEvents,
    mineSkill;
  function bump(map, key, n) {
    map[key] = (map[key] || 0) + (n == null ? 1 : n);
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
  var REACTIONS = { flee: 1, cower: 1, freeze: 1, rage: 1 };
  /* What kept take-cover from running this step, in runDrill's then select()'s order. windows caches each squad's
     covered-maneuver window for the sample. */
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
  function embarked(s) {
    var T = root.BattleSquadTransport;
    return !!(T && T.carrierId && T.carrierId(s) != null);
  }
  function classOf(tally) {
    var cc = tally && tally.cooc,
      out = (tally && tally.outcome) || '';
    if (out === 'selected' || out === 'incumbent-preferred') return 'selected';
    if (!cc) return 'unclassed';
    if (!cc.candidates) return 'no-candidate';
    if (cc.geometricPass) return 'blocked-late';
    /* #879 unlock-single dig: with the gate that held his nearest one-gate candidate. */
    if (Object.keys(cc.single || {}).length)
      return 'unlock-single' + (cc.singleBest ? ':' + cc.singleBest.gate : '');
    if (Object.keys(cc.pair || {}).length) return 'unlock-pair';
    return 'locked';
  }
  function observe(s, battle, stage, code, tally) {
    var list = events.get(s);
    if (!list) events.set(s, (list = []));
    list.push({
      t: +battle.time || 0,
      stage: String(stage),
      code: stage === 'search' ? classOf(tally) : String(code)
    });
    while (list.length && list[0].t < (+battle.time || 0) - FOLLOW_S - 2) list.shift();
  }
  /* Chain onto whatever observer is installed now; re-checked each sample in case a later probe replaced it. The
     runner starts every probe before the first step, so at most that first 0.15 s step's calls miss this one. */
  /* #879 no-trigger measure: Engagement's observe-only BattleSoldierSkillObserver reports the facts each soldier-skill
     tick gave BattleSoldierSkills.select and what it chose. Chained like the cover observer. */
  function skillReason(drill, f, id) {
    if (f.movingTask) return 'moving-task';
    if (f.reacting) return 'reacting';
    if (f.receivedRetreat) return 'regroup';
    if (id === 'follow-direction') return 'follow-direction';
    if (id === 'take-cover') return 'take-cover-before-gates';
    if (!f.personalContact && !f.ownCover) return 'no-contact';
    return 'no-skill';
  }
  function observeSkill(s, battle, drill, facts, id) {
    var list = skillEvents.get(s);
    if (!list) skillEvents.set(s, (list = []));
    list.push({ t: +battle.time || 0, reason: skillReason(drill, facts || {}, id) });
    while (list.length && list[0].t < (+battle.time || 0) - FOLLOW_S - 2) list.shift();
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
  function install() {
    attach('BattleSoldierSkillObserver', mineSkill);
    attach('BattleCoverEligibilityObserver', mine);
  }
  function stateLabel(s) {
    var e = s.eng || {},
      why = String((e.transition && e.transition.reason) || e.moveReason || '');
    return (e.state || '?') + ' ' + why.slice(0, 32);
  }
  function commonest(map) {
    var best = null;
    Object.keys(map).forEach(function (k) {
      if (best == null || map[k] > map[best]) best = k;
    });
    return best;
  }
  function bucket(m) {
    return m < 5 ? '<5m' : m < 15 ? '5-15m' : m < 30 ? '15-30m' : '30m+';
  }
  /* #879 3h: the cover a man had when his episode began, and how the episode ended against it. */
  function density(cands) {
    var d = { n: cands.length, nearest: Infinity, nearestType: '?', types: {} };
    for (var i = 0; i < cands.length; i++) {
      var t = String(cands[i].type || '?');
      bump(d.types, t);
      if (+cands[i].distance < d.nearest) {
        d.nearest = +cands[i].distance;
        d.nearestType = t;
      }
    }
    return d;
  }
  function countBin(n) {
    return n <= 1 ? '1' : n <= 3 ? '2-3' : n <= 7 ? '4-7' : n <= 15 ? '8-15' : '16+';
  }
  function nearBin(m) {
    return m < 5 ? '<5m' : m < 10 ? '5-10m' : m < 15 ? '10-15m' : m < 26 ? '15-26m' : '26-50m';
  }
  /* #879 3i: with `causes`, a bin also splits its misses by cause kind and keeps their top causes (report). */
  function tallyOutcome(map, key, outcome, causes) {
    var b = (map[key] = map[key] || { episodes: 0, inCover: 0, inStation: 0, died: 0, missed: 0 });
    if (causes && !b.causeKind) {
      b.causeKind = {};
      b.causes = {};
    }
    b.episodes++;
    if (outcome === 'in-cover') b.inCover++;
    else if (outcome === 'in-station') b.inStation++;
    else if (outcome === 'died') b.died++;
    else {
      b.missed++;
      if (causes) {
        bump(b.causeKind, outcome.split(':')[0]);
        bump(b.causes, outcome);
      }
    }
  }
  function tallyDensity(r, side, ep, outcome) {
    var d = ep.density;
    if (!d) return;
    tallyOutcome(r.byCandidates, countBin(d.n), outcome);
    tallyOutcome(r.byNearest, nearBin(d.nearest), outcome, true);
    tallyOutcome(side.byNearest, nearBin(d.nearest), outcome, true);
    tallyOutcome(r.byNearestType, d.nearestType, outcome, true);
    Object.keys(d.types).forEach(function (t) {
      bump(r.candidateTypes, t, d.types[t]);
    });
  }
  function close(r, ep, s, outcome) {
    var side = (r.bySide[s.faction] = r.bySide[s.faction] || {
      episodes: 0,
      inCover: 0,
      inStation: 0,
      died: 0,
      causeKind: {},
      causes: {},
      byNearest: {},
      noTriggerTargetM: {}
    });
    r.episodes++;
    side.episodes++;
    tallyDensity(r, side, ep, outcome);
    if (outcome === 'in-cover') {
      r.inCover++;
      side.inCover++;
      var dt = ep.coverAt - ep.at;
      bump(r.timeToCover, dt < 2 ? '<2s' : dt < 5 ? '2-5s' : '5-10s');
    } else if (outcome === 'in-station') {
      r.inStation++;
      side.inStation++;
    } else if (outcome === 'died') {
      r.died++;
      side.died++;
    } else {
      bump(r.causes, outcome);
      bump(side.causes, outcome);
      bump(r.causeKind, outcome.split(':')[0]);
      bump(side.causeKind, outcome.split(':')[0]);
      if (outcome.indexOf('not-attempted:') === 0) bump(r.notAttemptedStates, commonest(ep.states));
      /* #879 no-trigger measure: how far his target was when the episode began. */
      if (outcome.indexOf('not-attempted:no-trigger:') === 0 && ep.targetM != null) {
        var m = ep.targetM,
          mb = m < 50 ? '<50m' : m < 100 ? '50-100m' : m < 200 ? '100-200m' : '200m+';
        bump(r.noTriggerTargetM, mb);
        bump(side.noTriggerTargetM, mb);
      }
    }
  }
  function ownBound(e) {
    return String(e.moveReason || '').indexOf('soldier-skill:take-cover') === 0;
  }
  /* Snapshot the last live step. At 0.15 s the next step after +9.90 s is already too late. */
  function trackSlot(ep, s) {
    var e = s.eng || {},
      cv = e.cover;
    ep.state = e.state || '?';
    ep.bounding = e.state === 'bound' && !!cv;
    if (ep.bounding) ep.slot = { x: cv.x, z: cv.z, own: ownBound(e) };
    if (ep.slot) {
      var p = s.root.position;
      ep.remaining = Math.hypot(p.x - ep.slot.x, p.z - ep.slot.z);
    }
  }
  function cause(ep, s) {
    if (ep.slot) {
      var owner = ep.slot.own ? 'own' : 'controller';
      if (ep.bounding) return 'bounding:' + owner + ' ' + bucket(ep.remaining);
      if (ep.remaining < AT_SLOT_M) return 'at-slot-not-cover:' + owner;
      return 'left-slot:' + ep.state;
    }
    var list = (events.get(s) || []).filter(function (x) {
        return x.t >= ep.at - 1e-6 && x.t <= ep.at + FOLLOW_S + 1e-6;
      }),
      searches = {},
      gates = {},
      selected = false;
    list.forEach(function (x) {
      if (x.stage === 'search') {
        if (x.code === 'selected') selected = true;
        else bump(searches, x.code);
      } else bump(gates, x.code);
    });
    if (selected) return 'left-slot:' + ep.state;
    if (Object.keys(searches).length) return 'search-failed:' + commonest(searches);
    var real = Object.keys(gates).filter(function (k) {
      return k !== 'cadence';
    });
    if (real.length) {
      var g = {};
      real.forEach(function (k) {
        g[k] = gates[k];
      });
      return 'pre-gated:' + commonest(g);
    }
    if (gates.cadence) return 'pre-gated:cadence';
    var held = commonest(ep.held);
    /* #879 no-trigger measure: why the skill tick did not run take-cover, the commonest reason in his window. */
    if (String(held).indexOf('no-trigger:') === 0) {
      var why = {};
      (skillEvents.get(s) || []).forEach(function (x) {
        if (x.t >= ep.at - 1e-6 && x.t <= ep.at + FOLLOW_S + 1e-6) bump(why, x.reason);
      });
      held += ':' + (commonest(why) || 'no-skill-tick');
    }
    return 'not-attempted:' + held;
  }
  (root.BattleProbes = root.BattleProbes || {})['sc001-episodes'] = {
    every: 0,
    start: function () {
      nextEnrollment = 0;
      c = { followSeconds: FOLLOW_S, byRadius: {} };
      perR = RADII.map(function (R) {
        var r = (c.byRadius[R + 'm'] = {
          episodes: 0,
          inCover: 0,
          inStation: 0,
          died: 0,
          causeKind: {},
          causes: {},
          notAttemptedStates: {},
          noTriggerTargetM: {},
          timeToCover: {},
          byCandidates: {},
          byNearest: {},
          byNearestType: {},
          candidateTypes: {},
          bySide: {}
        });
        return { R: R, r: r, open: new Map(), last: new Map() };
      });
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
      perR.forEach(function (q) {
        q.open.forEach(function (ep, s) {
          var age = now - ep.at,
            outcome;
          if (age > FOLLOW_S + 1e-6) outcome = cause(ep, s);
          else if (s.dead) outcome = 'died';
          else if (inCover(s, sim)) {
            ep.coverAt = now;
            outcome = 'in-cover';
          } else if (inStation(s)) outcome = 'in-station';
          else {
            bump(ep.states, stateLabel(s));
            bump(ep.held, heldBy(s, sim, windows));
            trackSlot(ep, s);
            if (age < FOLLOW_S - 1e-6) return;
            outcome = cause(ep, s);
          }
          close(q.r, ep, s, outcome);
          q.open.delete(s);
        });
      });
      if (now + 1e-9 < nextEnrollment) return;
      nextEnrollment = now + 1;
      var all = root.BattleModules.unitsFor(sim);
      for (var i = 0; i < all.length; i++) {
        var s = all[i];
        if (!s || !s.root) continue;
        var held = null;
        for (var k = 0; k < perR.length; k++) {
          var q = perR[k];
          if (s.dead || !s.target || s.target.dead || embarked(s)) continue;
          if (q.last.has(s) && now - q.last.get(s) < GAP_S) continue;
          if (inCover(s, sim)) continue;
          var C = root.BattleCoverPositions,
            cands = C && C.candidates ? C.candidates(s, sim, s.target, q.R) : [];
          if (!cands || !cands.length) continue;
          q.last.set(s, now);
          var fresh = {
            at: now,
            states: {},
            held: {},
            density: density(cands),
            targetM: s.target.root
              ? Math.hypot(
                  s.target.root.position.x - s.root.position.x,
                  s.target.root.position.z - s.root.position.z
                )
              : null
          };
          /* The episode keeps Kit's proxy's start; a man already holding his station ends it at once. */
          if (inStation(s)) {
            close(q.r, fresh, s, 'in-station');
            continue;
          }
          bump(fresh.states, stateLabel(s));
          bump(fresh.held, held || (held = heldBy(s, sim, windows)));
          trackSlot(fresh, s);
          q.open.set(s, fresh);
        }
      }
    },
    report: function (sim) {
      perR.forEach(function (q) {
        q.r.openAtEnd = q.open.size;
        Object.keys(q.r.bySide).forEach(function (f) {
          var side = q.r.bySide[f];
          side.causes = top(side.causes, 10);
        });
        q.r.causes = top(q.r.causes, 16);
        q.r.notAttemptedStates = top(q.r.notAttemptedStates, 16);
        /* #879 3i: each density bin's top miss causes. */
        [q.r.byNearest, q.r.byNearestType]
          .concat(
            Object.keys(q.r.bySide).map(function (f) {
              return q.r.bySide[f].byNearest;
            })
          )
          .forEach(function (table) {
            Object.keys(table).forEach(function (k) {
              if (table[k].causes) table[k].causes = top(table[k].causes, 8);
            });
          });
      });
      detach('BattleCoverEligibilityObserver', mine);
      detach('BattleSoldierSkillObserver', mineSkill);
      return c;
    }
  };
  /* The k commonest labels; the rest add up under 'other', so the counts still sum to the closed episodes. */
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
