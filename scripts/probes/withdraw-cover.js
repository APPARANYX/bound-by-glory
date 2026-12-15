/* #879 withdraw measure (Kit's call): on a squad retreat, how often does a man in Engagement's `withdraw` state pass
   usable cover he could stop in, and how much of his time back is spent in the open under fire? Observe only: reads
   Engagement's state, the man's position and destination and the cover owner's candidate list; writes nothing and
   draws no random number. Sampled every 1 s.
   An episode is a man entering `withdraw`. Each second while he stays in it:
     open          prone cover potential at his position above 0.88 (the soldier mind's own test)
     underFire     BattleEngagement.underFireNow (pinned, or incoming fire in the return-fire window)
     slot          the nearest BattleCoverPositions.candidates(man, sim, trouble, 6) slot that does not take him more
                   than 1 m closer to his trouble (his target, else his last-seen point, else the nearest enemy)
     ahead         that slot lies on his way back: its projection on the line to his destination is not negative
     lease         he holds a bound-lease role (module 16 controllerBound.role), the covered retreat that exists
   Reports per side and in total: episodes, men, seconds in withdraw, in the open, in the open under fire, and of
   those with a slot and with a slot ahead; episodes with at least one second in the open under fire with a slot
   ahead (`passedCover`); the nearest such slot's distance (<2, 2-4, 4-6 m); seconds with a lease role; deaths during
   an episode, with and without a passed slot; and the episode's length and metres moved (p50, p90). */
(function (root) {
  'use strict';
  var REACH = 6,
    TOWARD = 1,
    USEFUL = 0.88,
    c,
    open;
  function bump(map, key, n) {
    map[key] = (map[key] || 0) + (n == null ? 1 : n);
  }
  function blank() {
    return {
      episodes: 0,
      men: 0,
      seconds: 0,
      openSeconds: 0,
      openUnderFire: 0,
      openUnderFireWithSlot: 0,
      openUnderFireWithSlotAhead: 0,
      openWithSlotAhead: 0,
      leaseSeconds: 0,
      passedCover: 0,
      passedSlotDist: {},
      died: { passedCover: 0, without: 0 },
      lengths: [],
      moved: []
    };
  }
  function side(f) {
    return (c.bySide[f] = c.bySide[f] || blank());
  }
  function quant(a, q) {
    if (!a.length) return null;
    var s = a.slice().sort(function (x, y) {
      return x - y;
    });
    return Math.round(s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))] * 10) / 10;
  }
  function slotBin(m) {
    return m < 2 ? '<2m' : m < 4 ? '2-4m' : '4-6m';
  }
  function trouble(s, sim) {
    var t = s.target,
      e = s.eng || {};
    if (t && !t.dead && t.root) return { x: t.root.position.x, z: t.root.position.z };
    if (e.lastSeen) return { x: e.lastSeen.x, z: e.lastSeen.z };
    var men = root.BattleModules.unitsFor(sim),
      me = s.root.position,
      best = null,
      bd = Infinity;
    for (var i = 0; i < men.length; i++) {
      var o = men[i];
      if (!o || o.dead || !o.root || o.faction === s.faction) continue;
      var d = Math.hypot(o.root.position.x - me.x, o.root.position.z - me.z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best ? { x: best.root.position.x, z: best.root.position.z } : null;
  }
  function nearestSlot(s, sim, t) {
    var C = root.BattleCoverPositions,
      list = C && C.candidates ? C.candidates(s, sim, t, REACH) : [],
      me = s.root.position,
      dMe = Math.hypot(t.x - me.x, t.z - me.z),
      best = null;
    for (var i = 0; i < (list || []).length; i++) {
      var q = list[i];
      if (Math.hypot(t.x - q.x, t.z - q.z) < dMe - TOWARD) continue;
      if (!best || q.distance < best.distance) best = q;
    }
    return best;
  }
  function aheadOf(s, slot) {
    var d = s.destination || s.orderDestination,
      me = s.root.position;
    if (!d) return false;
    var dx = d.x - me.x,
      dz = d.z - me.z,
      l = Math.hypot(dx, dz);
    if (l < 1) return false;
    return (slot.x - me.x) * dx + (slot.z - me.z) * dz >= 0;
  }
  function finish(ep, now, s, died) {
    [side(ep.faction || '?'), c.total].forEach(function (x) {
      x.lengths.push(now - ep.at);
      x.moved.push(Math.hypot(s.root.position.x - ep.start.x, s.root.position.z - ep.start.z));
      if (ep.passed) {
        x.passedCover++;
        bump(x.passedSlotDist, slotBin(ep.passedNearest));
      }
      if (died) x.died[ep.passed ? 'passedCover' : 'without']++;
    });
  }
  (root.BattleProbes = root.BattleProbes || {})['withdraw-cover'] = {
    every: 1,
    start: function () {
      c = { reachM: REACH, total: blank(), bySide: {}, menSeen: {} };
      open = new Map();
    },
    sample: function (sim) {
      var men = root.BattleModules.unitsFor(sim),
        now = +sim.time || 0,
        E = root.BattleEngagement,
        F = root.BattleObstacleField,
        B = root.BattleSquadStability && root.BattleSquadStability.controllerBound;
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || !s.root) continue;
        var ep = open.get(s),
          withdrawing = !s.dead && s.eng && s.eng.state === 'withdraw';
        if (ep && !withdrawing) {
          finish(ep, now, s, !!s.dead);
          open.delete(s);
          ep = null;
        }
        if (!withdrawing) continue;
        var r = side(s.faction || '?'),
          both = [r, c.total];
        if (!ep) {
          var p0 = s.root.position;
          open.set(s, (ep = { at: now, start: { x: p0.x, z: p0.z }, faction: s.faction, passed: false }));
          var key = String(s.id) + ':' + s.faction;
          both.forEach(function (x) {
            x.episodes++;
          });
          if (!c.menSeen[key]) {
            c.menSeen[key] = true;
            both.forEach(function (x) {
              x.men++;
            });
          }
        }
        var p = s.root.position,
          inCover = !!(F && F.coverPotentialAt(sim.obstacles, p.x, p.z) <= USEFUL),
          fire = !!(E && E.underFireNow && E.underFireNow(s, sim)),
          lease = !!(B && B.role && B.role(s, sim)),
          th = inCover ? null : trouble(s, sim),
          slot = th ? nearestSlot(s, sim, th) : null,
          ahead = !!(slot && aheadOf(s, slot));
        both.forEach(function (x) {
          x.seconds++;
          if (lease) x.leaseSeconds++;
          if (inCover) return;
          x.openSeconds++;
          if (ahead) x.openWithSlotAhead++;
          if (!fire) return;
          x.openUnderFire++;
          if (slot) x.openUnderFireWithSlot++;
          if (ahead) x.openUnderFireWithSlotAhead++;
        });
        if (fire && ahead) {
          ep.passed = true;
          ep.passedNearest = Math.min(ep.passedNearest == null ? Infinity : ep.passedNearest, slot.distance);
        }
      }
    },
    report: function (sim) {
      var now = +sim.time || 0;
      open.forEach(function (ep, s) {
        finish(ep, now, s, !!s.dead);
      });
      open.clear();
      function shape(x) {
        var o = Object.assign({}, x);
        o.lengthS = { p50: quant(x.lengths, 0.5), p90: quant(x.lengths, 0.9) };
        o.movedM = { p50: quant(x.moved, 0.5), p90: quant(x.moved, 0.9) };
        delete o.lengths;
        delete o.moved;
        return o;
      }
      var out = { reachM: c.reachM, total: shape(c.total), bySide: {} };
      Object.keys(c.bySide).forEach(function (f) {
        out.bySide[f] = shape(c.bySide[f]);
      });
      return out;
    }
  };
})(window);
