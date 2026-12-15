/* TEST-ONLY PILOT, never merged (#976): who passes the ?coverPatch=1 patch and whether they use it. Observe only:
   reads the patch plan and placement report from BattleTerrainFeatures, positions, the 0.88 cover test and the cover
   owner's slot list; writes nothing and draws no random number. Sampled every 1 s.
   The zone is the ground within 15 m of any planned item, the same in both arms (the plan is a pure function of the
   scenario), so the off arm reports the same zone without the cover. Per side: man-seconds in the zone, of them
   in cover, and the distinct men seen there; in the on arm, the raw cover slots on placed items (within 3 m of an
   item's centre) and, per side, the seconds a patch slot was reserved or occupied and the distinct men who occupied
   one. Off the pilot's map the report says so and counts nothing. */
(function (root) {
  'use strict';
  var ZONE_M = 15,
    SLOT_M = 3,
    USEFUL = 0.88,
    c,
    plan,
    placed,
    men,
    holders;
  function side(f) {
    return (c.bySide[f] = c.bySide[f] || {
      zoneSeconds: 0,
      zoneInCoverSeconds: 0,
      zoneMen: 0,
      slotReservedSeconds: 0,
      slotOccupiedSeconds: 0,
      slotMen: 0
    });
  }
  function near(list, x, z, r) {
    for (var i = 0; i < list.length; i++) if (Math.hypot(list[i].x - x, list[i].z - z) <= r) return true;
    return false;
  }
  function scenarioOf(sim) {
    var m = sim && sim.scene && sim.scene.metadata;
    return (m && (m.battleScenario || m.battleTown)) || null;
  }
  (root.BattleProbes = root.BattleProbes || {})['cover-patch'] = {
    every: 1,
    start: function (sim) {
      var T = root.BattleTerrainFeatures,
        p = T && T.coverPatchPlan ? T.coverPatchPlan(scenarioOf(sim)) : null,
        rep = T && T.coverPatch ? T.coverPatch() : null;
      plan = p ? p.items : null;
      placed = rep && rep.plan ? rep.placed : null;
      c = {
        plan: p
          ? { scenarioId: p.scenarioId, objectiveId: p.objectiveId, roadId: p.roadId, items: p.items.length }
          : null,
        placed: rep ? { on: !!rep.on, placed: rep.placed.length, omitted: rep.omitted } : null,
        placedItems: placed
          ? placed.map(function (it) {
              return { id: it.id, kind: it.kind, x: +it.x.toFixed(1), z: +it.z.toFixed(1) };
            })
          : null,
        rawPatchSlots: null,
        bySide: {}
      };
      men = new Set();
      holders = new Set();
    },
    sample: function (sim) {
      if (!plan) return;
      var F = root.BattleObstacleField,
        all = root.BattleModules.unitsFor(sim),
        any = false;
      for (var i = 0; i < all.length; i++) {
        var s = all[i];
        if (!s || s.dead || !s.root) continue;
        var p = s.root.position;
        if (!near(plan, p.x, p.z, ZONE_M)) continue;
        any = true;
        var b = side(s.faction || '?');
        b.zoneSeconds++;
        if (F && F.coverPotentialAt(sim.obstacles, p.x, p.z) <= USEFUL) b.zoneInCoverSeconds++;
        if (!men.has(s)) {
          men.add(s);
          b.zoneMen++;
        }
      }
      if (!placed || (!any && c.rawPatchSlots != null)) return;
      var C = root.BattleCoverPositions,
        snap = (C && C.snapshot ? C.snapshot(sim) : null) || [],
        n = 0,
        seen = {};
      for (i = 0; i < snap.length; i++) {
        var q = snap[i];
        if (!near(placed, q.x, q.z, SLOT_M)) continue;
        n++;
        if (q.status === 'free' || !q.faction) continue;
        var key = q.faction + (q.status === 'occupied' ? ':o' : ':r');
        if (seen[key]) continue;
        seen[key] = true;
        var sb = side(q.faction);
        if (q.status === 'occupied') {
          sb.slotOccupiedSeconds++;
          if (!holders.has(q.soldierId)) {
            holders.add(q.soldierId);
            sb.slotMen++;
          }
        } else sb.slotReservedSeconds++;
      }
      if (c.rawPatchSlots == null) c.rawPatchSlots = n;
    },
    report: function () {
      return c;
    }
  };
})(window);
