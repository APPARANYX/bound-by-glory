/* #879 3j measure (Kit's call): when a man breaks and flees, is there usable cover a few metres away that would shelter
   him from his trouble, and how far is the refuge he runs to instead? Observe only: reads Engagement's state, the
   man's position and the cover owner's candidate list; writes nothing and draws no random number.
   A flee start is a man entering Engagement's `flee` state. At that moment:
     trouble       his live target, else his last-seen point, else the nearest enemy ('none' when there is none)
     slot          the nearest BattleCoverPositions.candidates(man, sim, trouble, 6) slot (faces the trouble, shelter in
                   between, free, quality) that does not bring him more than 1 m closer to the trouble
     underFire     BattleEngagement.underFireNow (pinned, or incoming fire in the return-fire window)
   then, while the flee lasts, the distance from the start to his refuge (`eng.refuge`) the first time he has one, and
   whether he died within 10 s of the start.
   Reports per side and in total: starts, men, with a slot, under fire, both; the nearest slot's distance (<2, 2-4,
   4-6 m); the refuge distance for all starts and for those with a slot (<20, 20-50, 50-100, 100 m+, none); the
   trouble's source; deaths within 10 s with and without a slot. Sampled every step so no start is missed. */
(function (root) {
  'use strict';
  var REACH = 6,
    TOWARD = 1,
    DEATH_S = 10,
    c,
    inFlee,
    open;
  function bump(map, key) {
    map[key] = (map[key] || 0) + 1;
  }
  function side(f) {
    return (c.bySide[f] = c.bySide[f] || blank());
  }
  function blank() {
    return {
      starts: 0,
      men: 0,
      withSlot: 0,
      underFire: 0,
      withSlotUnderFire: 0,
      slotDist: {},
      refugeDist: {},
      refugeDistWithSlot: {},
      trouble: {},
      diedWithin10s: { withSlot: 0, without: 0 }
    };
  }
  function slotBin(m) {
    return m < 2 ? '<2m' : m < 4 ? '2-4m' : '4-6m';
  }
  function refugeBin(m) {
    return m == null ? 'none' : m < 20 ? '<20m' : m < 50 ? '20-50m' : m < 100 ? '50-100m' : '100m+';
  }
  function trouble(s, sim) {
    var t = s.target,
      e = s.eng || {};
    if (t && !t.dead && t.root) return { p: { x: t.root.position.x, z: t.root.position.z }, src: 'target' };
    if (e.lastSeen) return { p: { x: e.lastSeen.x, z: e.lastSeen.z }, src: 'last-seen' };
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
    return best ? { p: { x: best.root.position.x, z: best.root.position.z }, src: 'nearest-enemy' } : null;
  }
  function nearestSlot(s, sim, t) {
    var C = root.BattleCoverPositions,
      list = C && C.candidates ? C.candidates(s, sim, t, REACH) : [],
      me = s.root.position,
      dMe = Math.hypot(t.x - me.x, t.z - me.z),
      best = null;
    for (var i = 0; i < (list || []).length; i++) {
      var q = list[i];
      if (Math.hypot(t.x - q.x, t.z - q.z) < dMe - TOWARD) continue; // not toward the trouble
      if (!best || q.distance < best.distance) best = q;
    }
    return best;
  }
  function begin(s, sim, now) {
    var r = side(s.faction || '?'),
      tot = c.total,
      th = trouble(s, sim),
      slot = th ? nearestSlot(s, sim, th.p) : null,
      E = root.BattleEngagement,
      fire = !!(E && E.underFireNow && E.underFireNow(s, sim)),
      key = String(s.id) + ':' + s.faction;
    [r, tot].forEach(function (x) {
      x.starts++;
      bump(x.trouble, th ? th.src : 'none');
      if (fire) x.underFire++;
      if (slot) {
        x.withSlot++;
        bump(x.slotDist, slotBin(slot.distance));
        if (fire) x.withSlotUnderFire++;
      }
    });
    if (!c.menSeen[key]) {
      c.menSeen[key] = true;
      r.men++;
      tot.men++;
    }
    var p = s.root.position;
    open.set(s, { at: now, start: { x: p.x, z: p.z }, slot: !!slot, refuge: undefined, faction: s.faction });
  }
  function settleRefuge(ep, s) {
    var rf = s.eng && s.eng.refuge;
    if (ep.refuge === undefined && rf) ep.refuge = Math.hypot(rf.x - ep.start.x, rf.z - ep.start.z);
  }
  function finish(ep) {
    var r = side(ep.faction || '?');
    [r, c.total].forEach(function (x) {
      var bin = refugeBin(ep.refuge === undefined ? null : ep.refuge);
      bump(x.refugeDist, bin);
      if (ep.slot) bump(x.refugeDistWithSlot, bin);
    });
  }
  (root.BattleProbes = root.BattleProbes || {})['flee-cover'] = {
    every: 0,
    start: function () {
      c = { reachM: REACH, total: blank(), bySide: {}, menSeen: {} };
      inFlee = new Set();
      open = new Map();
    },
    sample: function (sim) {
      var men = root.BattleModules.unitsFor(sim),
        now = +sim.time || 0;
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || !s.root) continue;
        var ep = open.get(s);
        if (ep) {
          settleRefuge(ep, s);
          if (s.dead && now - ep.at <= DEATH_S && !ep.died) {
            ep.died = true;
            var r = side(ep.faction || '?');
            [r, c.total].forEach(function (x) {
              x.diedWithin10s[ep.slot ? 'withSlot' : 'without']++;
            });
          }
        }
        var fleeing = !s.dead && s.eng && s.eng.state === 'flee';
        if (fleeing && !inFlee.has(s)) {
          if (ep) finish(ep);
          inFlee.add(s);
          begin(s, sim, now);
          settleRefuge(open.get(s), s);
        } else if (!fleeing && inFlee.has(s)) inFlee.delete(s);
        /* An episode stays open while he flees, and for the death window after the start. */
        ep = open.get(s);
        if (ep && !fleeing && (s.dead || now - ep.at > DEATH_S)) {
          finish(ep);
          open.delete(s);
        }
      }
    },
    report: function () {
      open.forEach(function (ep) {
        finish(ep);
      });
      open.clear();
      var out = { reachM: c.reachM, total: c.total, bySide: c.bySide };
      return out;
    }
  };
})(window);
