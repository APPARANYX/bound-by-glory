/* TEMPORARY pilot probe (#976 four-arm pilot; runner branch only, never merged): the tick timeline of near-cover
   exposures. Observe only: reads positions, targets, Engagement's cover target (s.eng.cover), the 0.88 cover test and
   BattleCoverPositions.candidates (the read SC-001's proxy uses); writes nothing, draws no random number, and never
   calls BattleCoverPositions.current (which drops a dead claim). Sampled on every AI tick (`every: 0`).
   An exposure starts as Kit's SC-001 proxy starts one (a live man with a live target, not embarked, not in cover,
   candidates within 26 m, at most once per man per 60 s) and is near-cover when its nearest candidate is within 15 m.
   For each near-cover exposure it records the AI tick (and sim.time) of: the start; the first tick he holds a cover
   target (`requested`: s.eng.cover set, or already set at the start); the first tick after that he is 0.3 m or more
   from where he stood when it was set (`moved`); the first tick he is in cover by the 0.88 test or within 0.45 m of
   his cover target (`arrived`); and how it ended within 20 s: arrived, left (his cover target cleared or changed
   before he arrived), blocked (still holding it at 20 s), no-request (never held one) or died. `within10s` marks an
   arrival in SC-001's 10 s window. Kept per side; the pilot reads the defenders (us). Open exposures are followed on
   every tick; new starts are looked for once per game second, as SC-001's proxy samples, so the candidate queries cost
   the same per game second at every speed. */
(function (root) {
  'use strict';
  var USEFUL = 0.88,
    GAP_S = 60,
    NEAR_M = 15,
    FOLLOW_S = 20,
    MOVED_M = 0.3,
    AT_M = 0.45,
    tick,
    nextStart,
    open,
    last,
    done;
  function inCover(s, sim) {
    var F = root.BattleObstacleField,
      p = s.root.position;
    return !!(F && F.coverPotentialAt(sim.obstacles, p.x, p.z) <= USEFUL);
  }
  function embarked(s) {
    var T = root.BattleSquadTransport;
    return !!(T && T.carrierId && T.carrierId(s) != null);
  }
  function mark(e, k, sim) {
    if (e[k] == null) e[k] = { tick: tick, time: +(+sim.time).toFixed(3) };
  }
  function close(e, outcome) {
    e.outcome = outcome;
    e.within10s = !!(e.arrived && e.arrived.time - e.start.time <= 10 + 1e-6);
    done.push(e);
  }
  (root.BattleProbes = root.BattleProbes || {})['cover-timeline'] = {
    every: 0,
    start: function () {
      tick = 0;
      nextStart = 0;
      open = new Map();
      last = new Map();
      done = [];
    },
    sample: function (sim) {
      var men = root.BattleModules.unitsFor(sim),
        now = +sim.time || 0,
        C = root.BattleCoverPositions,
        starts = now + 1e-9 >= nextStart;
      if (starts) nextStart = now + 1;
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || !s.root) continue;
        var e = open.get(s),
          p = s.root.position,
          cov = s.eng && s.eng.cover;
        if (e) {
          if (s.dead) {
            close(e, 'died');
            open.delete(s);
            continue;
          }
          if (e.requested && !e.arrived) {
            if (!cov || (cov.slotId || null) !== e.slotId) {
              close(e, 'left');
              open.delete(s);
              continue;
            }
            if (!e.moved && Math.hypot(p.x - e.reqAt.x, p.z - e.reqAt.z) >= MOVED_M) mark(e, 'moved', sim);
            if (inCover(s, sim) || Math.hypot(p.x - cov.x, p.z - cov.z) <= AT_M) {
              mark(e, 'arrived', sim);
              close(e, 'arrived');
              open.delete(s);
              continue;
            }
          } else if (!e.requested) {
            if (inCover(s, sim)) {
              mark(e, 'arrived', sim);
              close(e, 'arrived');
              open.delete(s);
              continue;
            }
            if (cov) {
              mark(e, 'requested', sim);
              e.slotId = cov.slotId || null;
              e.reqAt = { x: p.x, z: p.z };
            }
          }
          if (now - e.start.time >= FOLLOW_S - 1e-6) {
            close(e, e.requested ? 'blocked' : 'no-request');
            open.delete(s);
          }
          continue;
        }
        if (!starts || s.dead || !s.target || s.target.dead || embarked(s)) continue;
        if (last.has(s) && now - last.get(s) < GAP_S) continue;
        if (inCover(s, sim)) continue;
        var cands = C && C.candidates ? C.candidates(s, sim, s.target, 26) : [];
        if (!cands || !cands.length) continue;
        last.set(s, now);
        var nearest = Infinity;
        for (var k = 0; k < cands.length; k++) if (cands[k].distance < nearest) nearest = cands[k].distance;
        if (!(nearest <= NEAR_M)) continue;
        var ep = { id: s.id, side: s.faction, nearestM: +nearest.toFixed(1) };
        mark(ep, 'start', sim);
        if (cov) {
          mark(ep, 'requested', sim);
          ep.slotId = cov.slotId || null;
          ep.reqAt = { x: p.x, z: p.z };
        }
        open.set(s, ep);
      }
      tick++;
    },
    report: function () {
      var out = { episodes: done.slice(), openAtEnd: open.size, bySide: {} };
      done.forEach(function (e) {
        var b = (out.bySide[e.side] = out.bySide[e.side] || { n: 0, outcomes: {}, within10s: 0 });
        b.n++;
        b.outcomes[e.outcome] = (b.outcomes[e.outcome] || 0) + 1;
        if (e.within10s) b.within10s++;
        delete e.reqAt;
      });
      return out;
    }
  };
})(window);
