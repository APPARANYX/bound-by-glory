/* Spec 004 S2 (#907, Ivan's question 2): why follow-direction does or does not start in natural battles.
   Each sample, for every living man in a squad in contact or holding his own cover, the first
   follow-direction gate that does not hold for him (Engagement.followDirectionGate, a pure read):
   skill-off, flag-off, reacting, regroup, moving-task, no-own-cover, survival-movement, no-order,
   no-adopted-order, adopted-not-executing, adopt-here, no-area, cover-inside-area, not-able:*, ready,
   crossing. Also counts open-ground legs started (eng.followLeg appears), their metres moved and how
   each ended (inside the area, order changed, not able, leg cleared), and follow-direction hops to cover
   (Engagement transition reason soldier-skill:follow-direction into bound).
   Observe only: reads state, writes nothing to the sim. */
(function (root) {
  var c, legs, lastReason;
  function gateOf(s, sim) {
    var E = root.BattleEngagement;
    return E && E.followDirectionGate ? E.followDirectionGate(s, sim) : 'no-export';
  }
  function bump(map, k) {
    map[k] = (map[k] || 0) + 1;
  }
  (root.BattleProbes = root.BattleProbes || {})['follow-direction-gates'] = {
    every: 0,
    start: function () {
      c = {
        samples: 0,
        bySide: {},
        gates: {},
        gatesByRole: {},
        legsStarted: 0,
        legsEnded: {},
        legMetres: [],
        hopsToCover: 0,
        readyMen: 0
      };
      legs = new Map();
      lastReason = new Map();
    },
    sample: function (sim) {
      var men = root.BattleModules.unitsFor(sim);
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || s.dead || s.isPlayer || !s.root || !s.squad) continue;
        var e = s.eng || {};
        var leg = e.followLeg,
          open = legs.get(s),
          p = s.root.position;
        if (leg && (!open || open.since !== leg.since)) {
          if (open) bump(c.legsEnded, 'replaced');
          legs.set(s, { since: leg.since, x: p.x, z: p.z, envelopeId: leg.envelopeId });
          c.legsStarted++;
        } else if (!leg && open) {
          legs.delete(s);
          c.legMetres.push(+Math.hypot(p.x - open.x, p.z - open.z).toFixed(2));
          var gate = gateOf(s, sim);
          bump(c.legsEnded, gate === 'cover-inside-area' || gate === 'no-own-cover' ? 'ended:' + gate : gate);
        }
        var tr = e.transition && e.transition.reason;
        if (tr && tr !== lastReason.get(s)) {
          lastReason.set(s, tr);
          if (tr === 'soldier-skill:follow-direction' && e.state === 'bound') c.hopsToCover++;
        }
        if (!(s.squad.inContact || e.ownCover || leg)) continue;
        var g = gateOf(s, sim);
        c.samples++;
        bump(c.gates, g);
        var r = c.gatesByRole[s.role] || (c.gatesByRole[s.role] = {});
        bump(r, g);
        bump(c.bySide, s.faction + ':' + g);
        if (g === 'ready') c.readyMen++;
      }
    },
    report: function () {
      return c;
    }
  };
})(window);
