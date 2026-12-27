/* #879 cover-gaps census (after #974): where on the map men stand when they lack cover. Observe only: reads positions,
   targets, squads' missions and anchors, the obstacle field, the scenario's buildings and the cover owner's slot list;
   writes nothing and draws no random number. Enroll every 1 s and follow open episodes and exposures on each step.
   Three populations:
     episodes    Kit's SC-001 proxy at 26 m, started exactly as sc001-episodes starts it: a live man with a live
                 target, not embarked, not in cover (prone cover potential above 0.88), with
                 BattleCoverPositions.candidates(man, sim, target, 26) not empty, at most once per man per 60 s; one
                 already holding his building station ends at once as in-station. Followed 10 s to in-cover,
                 in-station, died or missed.
     exposures   every live man with a live target, not embarked, not in cover and not at his station, usable cover
                 or not, at most once per man per 60 s; followed 10 s the same way. `ineligible` is the subset with no
                 usable candidate within 26 m: the men SC-001 does not count.
     flee        a man entering Engagement's `flee` state (no outcome).
   At each start, the context:
     objective   distance to his squad's mission point (`squad._macroMission.point`): <50, 50-100, 100-200, 200-400,
                 400 m+, none; and `ahead` / `behind` his squad's order anchor along the line from the anchor to that
                 point (`n/a` with no anchor or point)
     nearest     distance to the nearest cover-eligible obstacle of each kind (the cover owner's own test: height
                 0.5 m+, cover 0.88 or less), by hedge, wall, crater, rock-log, tree, work (defence works) and
                 building (the scenario's building footprints): <6, 6-15, 15-26, 26 m+ (26 m+ includes none); and the
                 nearest kind overall ('none' with nothing within 26 m)
     gap         open (no such obstacle and no building within 15 m), no-slot (cover within 15 m but no raw cover
                 slot within 15 m), slot-near (a raw slot within 15 m)
     slots       raw cover slots of any status (BattleCoverPositions.snapshot) within 15 m and within 26 m: 0, 1-2,
                 3-7, 8+
   Reports per side and in total, for each population: count, then rows (count and outcomes) by gap, objective band,
   objective band x gap, nearest kind, slot bands and anchor side, and per kind the nearest-distance bins. */
(function (root) {
  'use strict';
  var USEFUL = 0.88,
    GAP_S = 60,
    FOLLOW_S = 10,
    SEARCH_M = 26,
    OPEN_M = 15,
    KINDS = ['hedge', 'wall', 'crater', 'rock-log', 'tree', 'work', 'building'],
    c,
    ep,
    ex,
    inFlee,
    nextEnrollment,
    slotsCache;
  function bump(map, key) {
    map[key] = (map[key] || 0) + 1;
  }
  function row() {
    return { n: 0, 'in-cover': 0, 'in-station': 0, died: 0, missed: 0 };
  }
  function table() {
    return {
      n: 0,
      byGap: {},
      byObjective: {},
      byObjectiveGap: {},
      byNearestKind: {},
      bySlots15: {},
      bySlots26: {},
      byAnchor: {},
      nearestByKind: {}
    };
  }
  function block() {
    return { episodes: table(), exposures: table(), ineligible: table(), flee: table() };
  }
  function side(f) {
    return (c.bySide[f] = c.bySide[f] || block());
  }
  function objBin(m) {
    return m == null
      ? 'none'
      : m < 50
        ? '<50m'
        : m < 100
          ? '50-100m'
          : m < 200
            ? '100-200m'
            : m < 400
              ? '200-400m'
              : '400m+';
  }
  function nearBin(m) {
    return m == null || m >= SEARCH_M ? '26m+' : m < 6 ? '<6m' : m < OPEN_M ? '6-15m' : '15-26m';
  }
  function slotBin(n) {
    return n === 0 ? '0' : n <= 2 ? '1-2' : n <= 7 ? '3-7' : '8+';
  }
  function kindOf(ob) {
    var t = String(ob.type || '').toLowerCase();
    if (ob.defenseWork || t.indexOf('work-') === 0) return 'work';
    if (t === 'rock' || t === 'log') return 'rock-log';
    return KINDS.indexOf(t) >= 0 ? t : 'other';
  }
  function buildings(sim) {
    var m = sim && sim.scene && sim.scene.metadata,
      sc = (m && (m.battleScenario || m.battleTown)) || null;
    return (sc && sc.buildings) || [];
  }
  /* Distance from (x, z) to a building's footprint (0 inside), in the navigation's rotation convention. */
  function buildingGap(b, x, z) {
    var cr = Math.cos(b.rot || 0),
      sr = Math.sin(b.rot || 0),
      dx = x - b.x,
      dz = z - b.z,
      lx = dx * cr - dz * sr,
      lz = dx * sr + dz * cr;
    return Math.hypot(
      Math.max(Math.abs(lx) - (+b.w || 0) / 2, 0),
      Math.max(Math.abs(lz) - (+b.d || 0) / 2, 0)
    );
  }
  function slots(sim) {
    if (!slotsCache) {
      var C = root.BattleCoverPositions;
      slotsCache = (C && C.snapshot ? C.snapshot(sim) : null) || [];
    }
    return slotsCache;
  }
  function context(s, sim) {
    var F = root.BattleObstacleField,
      p = s.root.position,
      q = s.squad || {},
      mission = q._macroMission,
      goal = mission && mission.point,
      anchor = q.orderAnchor,
      out = { nearest: {}, nearestKind: 'none', nearestM: null, anchor: 'n/a' };
    out.objective = goal ? Math.hypot(goal.x - p.x, goal.z - p.z) : null;
    if (goal && anchor) {
      var ax = goal.x - anchor.x,
        az = goal.z - anchor.z;
      if (Math.hypot(ax, az) >= 1)
        out.anchor = (p.x - anchor.x) * ax + (p.z - anchor.z) * az > 0 ? 'ahead' : 'behind';
    }
    var near = F && F.nearby ? F.nearby(sim.obstacles, p.x, p.z, SEARCH_M) : [],
      i;
    for (i = 0; i < near.length; i++) {
      var ob = near[i];
      if (F.obstacleHeight(ob) < 0.5 || (ob.cover == null ? 1 : +ob.cover) > USEFUL) continue;
      var k = kindOf(ob),
        d = F.horizontalDistance(ob, p.x, p.z);
      if (out.nearest[k] == null || d < out.nearest[k]) out.nearest[k] = d;
    }
    var bs = buildings(sim);
    for (i = 0; i < bs.length; i++) {
      var g = buildingGap(bs[i], p.x, p.z);
      if (g <= SEARCH_M && (out.nearest.building == null || g < out.nearest.building))
        out.nearest.building = g;
    }
    Object.keys(out.nearest).forEach(function (k) {
      if (out.nearestM == null || out.nearest[k] < out.nearestM) {
        out.nearestM = out.nearest[k];
        out.nearestKind = k;
      }
    });
    var list = slots(sim);
    out.slots15 = 0;
    out.slots26 = 0;
    for (i = 0; i < list.length; i++) {
      var sd = Math.hypot(list[i].x - p.x, list[i].z - p.z);
      if (sd <= SEARCH_M) out.slots26++;
      if (sd <= OPEN_M) out.slots15++;
    }
    out.gap = out.nearestM == null || out.nearestM > OPEN_M ? 'open' : out.slots15 ? 'slot-near' : 'no-slot';
    return out;
  }
  function add(map, key, outcome) {
    var r = (map[key] = map[key] || row());
    r.n++;
    if (outcome) r[outcome]++;
  }
  function tally(t, ctx, outcome) {
    t.n++;
    var band = objBin(ctx.objective);
    add(t.byGap, ctx.gap, outcome);
    add(t.byObjective, band, outcome);
    add((t.byObjectiveGap[band] = t.byObjectiveGap[band] || {}), ctx.gap, outcome);
    add(t.byNearestKind, ctx.nearestKind, outcome);
    add(t.bySlots15, slotBin(ctx.slots15), outcome);
    add(t.bySlots26, slotBin(ctx.slots26), outcome);
    add(t.byAnchor, ctx.anchor, outcome);
    KINDS.forEach(function (k) {
      bump((t.nearestByKind[k] = t.nearestByKind[k] || {}), nearBin(ctx.nearest[k]));
    });
  }
  function record(faction, names, ctx, outcome) {
    [side(faction || '?'), c.total].forEach(function (b) {
      names.forEach(function (n) {
        tally(b[n], ctx, outcome);
      });
    });
  }
  function inCover(s, sim) {
    var F = root.BattleObstacleField,
      p = s.root.position;
    return !!(F && F.coverPotentialAt(sim.obstacles, p.x, p.z) <= USEFUL);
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
  /* Match sc001-episodes, including when no tick lands exactly on +10 s. */
  function follow(q, sim, now) {
    q.open.forEach(function (e, s) {
      var age = now - e.at,
        outcome = 'missed';
      if (age <= FOLLOW_S + 1e-6) {
        if (s.dead) outcome = 'died';
        else if (inCover(s, sim)) outcome = 'in-cover';
        else if (inStation(s)) outcome = 'in-station';
        else if (age < FOLLOW_S - 1e-6) return;
      }
      record(e.faction, e.names, e.ctx, outcome);
      q.open.delete(s);
    });
  }
  (root.BattleProbes = root.BattleProbes || {})['cover-gaps'] = {
    every: 0,
    start: function () {
      nextEnrollment = 0;
      c = { total: block(), bySide: {} };
      ep = { open: new Map(), last: new Map() };
      ex = { open: new Map(), last: new Map() };
      inFlee = new Set();
    },
    sample: function (sim) {
      var now = +sim.time || 0;
      follow(ep, sim, now);
      follow(ex, sim, now);
      if (now + 1e-9 < nextEnrollment) return;
      nextEnrollment = now + 1;
      var men = root.BattleModules.unitsFor(sim),
        C = root.BattleCoverPositions;
      slotsCache = null;
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || !s.root) continue;
        var fleeing = !s.dead && s.eng && s.eng.state === 'flee';
        if (fleeing && !inFlee.has(s)) {
          inFlee.add(s);
          record(s.faction, ['flee'], context(s, sim), null);
        } else if (!fleeing) inFlee.delete(s);
        if (s.dead || !s.target || s.target.dead || embarked(s)) continue;
        var wantEp = !(ep.last.has(s) && now - ep.last.get(s) < GAP_S),
          wantEx = !(ex.last.has(s) && now - ex.last.get(s) < GAP_S);
        if ((!wantEp && !wantEx) || inCover(s, sim)) continue;
        var cands = C && C.candidates ? C.candidates(s, sim, s.target, SEARCH_M) : [],
          usable = !!(cands && cands.length),
          station = inStation(s),
          ctx = null;
        if (wantEp && usable) {
          ep.last.set(s, now);
          ctx = context(s, sim);
          /* As in sc001-episodes: a man already holding his station ends his episode at once. */
          if (station) record(s.faction, ['episodes'], ctx, 'in-station');
          else ep.open.set(s, { at: now, faction: s.faction, names: ['episodes'], ctx: ctx });
        }
        if (wantEx && !station) {
          ex.last.set(s, now);
          ex.open.set(s, {
            at: now,
            faction: s.faction,
            names: usable ? ['exposures'] : ['exposures', 'ineligible'],
            ctx: ctx || context(s, sim)
          });
        }
      }
    },
    report: function () {
      var r = {
        openAtEnd: { episodes: ep.open.size, exposures: ex.open.size },
        total: c.total,
        bySide: c.bySide
      };
      ep.open.clear();
      ex.open.clear();
      return r;
    }
  };
})(window);
