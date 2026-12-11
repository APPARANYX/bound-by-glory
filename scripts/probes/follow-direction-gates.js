/* Spec 004 S2 (#907, Ivan's question 2): why follow-direction does or does not start in natural battles.
   Each sample, for every living man in a squad in contact or holding his own cover, the first
   follow-direction gate that does not hold for him (Engagement.followDirectionGate, a pure read):
   skill-off, flag-off, reacting, regroup, moving-task, no-own-cover, survival-movement, no-order,
   no-adopted-order, adopted-not-executing, adopt-here, no-area, cover-inside-area, not-able:*, ready,
   crossing. Also counts open-ground legs started (eng.followLeg appears), their metres moved and how
   each ended (inside the area, order changed, not able, leg cleared), and follow-direction hops to cover
   (Engagement transition reason soldier-skill:follow-direction into bound).
   Round 3 (Ivan, #907: why `no-own-cover` dominates): own-cover claims (a man gains eng.ownCover), how long
   each is held and what ended it (his Engagement state and transition reason at the first sample without it),
   and for each `no-own-cover` sample whether he has a target, is moving, is in a cover slot anyway, and whether
   he holds an adopted area order he is outside of (the men S2 could serve if they had a cover of their own).
   Observe only: reads state, writes nothing to the sim. */
(function (root) {
  var c, legs, lastReason, claims;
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
        readyMen: 0,
        ownCover: { claims: 0, heldSeconds: [], endedBy: {} },
        noOwnCover: { target: 0, moving: 0, inCoverSlot: 0, areaOrderOutside: 0, byState: {} }
      };
      claims = new Map();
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
        var claim = claims.get(s);
        if (e.ownCover && !claim) {
          claims.set(s, { at: sim.time });
          c.ownCover.claims++;
        } else if (!e.ownCover && claim) {
          claims.delete(s);
          c.ownCover.heldSeconds.push(+(sim.time - claim.at).toFixed(2));
          bump(c.ownCover.endedBy, (e.state || s.state) + ' / ' + (tr || 'none'));
        }
        if (!(s.squad.inContact || e.ownCover || leg)) continue;
        var g = gateOf(s, sim);
        if (g === 'no-own-cover') {
          var n = c.noOwnCover;
          if (s.target) n.target++;
          if (s.moving) n.moving++;
          if (e.cover) n.inCoverSlot++;
          bump(n.byState, e.state || s.state || 'none');
          var CR = root.BattleCommandReception,
            rec = CR && CR.adoptedView && CR.adoptedView(s, sim, 'movement', 'soldier:' + String(s.id)),
            d = s._fireteamDestination;
          if (
            rec &&
            rec.data &&
            +rec.data.area > 0 &&
            rec.envelopeId === s._fireteamAdoptedEnvelope &&
            d &&
            Math.hypot(p.x - d.x, p.z - d.z) > +rec.data.area
          )
            n.areaOrderOutside++;
        }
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
