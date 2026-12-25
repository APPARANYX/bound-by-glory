/* BRAID force tactics — objective allocation and committed intention. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/tactics.js'));
  else root.BraidTacticsForce = factory(root.BraidTacticsCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';

  var K = Core.K;
  var defaults = Core.defaults;
  var dist = Core.dist;
  var livingChildren = Core.livingChildren;
  var orderDir = Core.orderDir;
  var sendOrder = Core.sendOrder;

  /* ---- force table: allocation, not a global plan ---- */

  function chooseObjective(rt, force, squad, current, assigned) {
    var best = null,
      bestScore = -Infinity;
    var belief = rt.objBelief[force] || {};
    var sideName = rt.i.side[force] === 0 ? 'us' : 'ge';
    var it = rt.objectives.values();
    for (var step = it.next(); !step.done; step = it.next()) {
      var o = step.value;
      var b = belief[o.id];
      var owner = b ? b.owner : 'neutral';
      var d = dist(rt.f.x[squad], rt.f.z[squad], o.x, o.z);
      var s = o.priority * 0.35 + 1 / (1 + d / 140) + (owner === sideName ? -0.25 : 0.55);
      if (current && current.objectiveId === o.id) s += 0.35;
      /* An attack this squad reported culminated here (its running
         estimate) is not resumed for 150 s: it goes in somewhere else. */
      var rep = rt.reports[force] && rt.reports[force][rt.ext[squad]];
      if (rep && rep.culminated && rep.culminated.obj === o.id && rt.t - rep.culminated.t < 150) s -= 0.9;
      // axisLedger: nor an axis the general's ledger calls culminated (cost without progress).
      if (rt.flags.axisLedger && axisCulminated(rt, force, o.id)) s -= 0.9;
      if (assigned && assigned[o.id]) s -= 0.45 * assigned[o.id];
      if (o.garrison === squad && owner === sideName) s += 0.55;
      else if (o.garrison >= 0 && rt.i.alive[o.garrison] && owner === sideName) {
        if (dist(rt.f.x[o.garrison], rt.f.z[o.garrison], o.x, o.z) < 55) s -= 0.75;
      }
      if (s > bestScore) {
        bestScore = s;
        best = o;
      }
    }
    return best;
  }

  function forceRun(c) {
    var rt = c.rt,
      I = rt.i;
    var kids = livingChildren(rt, c.i);
    var anyContact = false;
    for (var a = 0; a < kids.length; a++) {
      var r = rt.reports[c.i] && rt.reports[c.i][rt.ext[kids[a]]];
      if (r && r.contact) anyContact = true;
    }
    var assigned = Object.create(null);
    for (var q = 0; q < kids.length; q++) {
      var existing = rt.orders[kids[q]];
      if (existing && existing.objectiveId)
        assigned[existing.objectiveId] = (assigned[existing.objectiveId] || 0) + 1;
    }
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      var reserve = I.role[j] === 1;
      var current = rt.orders[j] || null;
      if (reserve && c.t < 40 && !anyContact) {
        holdReserve(rt, c.i, j);
        continue;
      }
      if (current && current.objectiveId && assigned[current.objectiveId] > 0)
        assigned[current.objectiveId]--;
      var o = chooseObjective(rt, c.i, j, current, assigned);
      if (o) assigned[o.id] = (assigned[o.id] || 0) + 1;
      if (!o) continue;
      orderToObjective(rt, c.i, j, o);
    }
  }
  // The reserve waits by the HQ.
  function holdReserve(rt, force, j) {
    var f = rt.f;
    sendOrder(rt, force, j, {
      objectiveId: null,
      x: f.safeX[force] + 18,
      z: f.safeZ[force] + (rt.i.side[j] ? -12 : 12),
      r: 22,
      posture: 'defend',
      fromX: f.safeX[force],
      fromZ: f.safeZ[force]
    });
  }
  // Go to an objective: defend it if the force believes it ours, else assault it.
  function orderToObjective(rt, force, j, o) {
    var f = rt.f,
      I = rt.i;
    var belief = rt.objBelief[force] || {};
    var b = belief[o.id];
    var sideName = I.side[j] === 0 ? 'us' : 'ge';
    var owner = b ? b.owner : 'neutral';
    var d = orderDir({
      dx: o.x - f.x[j],
      dz: o.z - f.z[j]
    });
    sendOrder(rt, force, j, {
      objectiveId: o.id,
      x: o.x,
      z: o.z,
      dx: d.x,
      dz: d.z,
      r: o.r,
      posture: owner === sideName ? 'defend' : 'assault',
      fromX: f.x[j],
      fromZ: f.z[j],
      rallyX: f.safeX[force],
      rallyZ: f.safeZ[force]
    });
  }

  /* ---- force intention (#905): an objective graph and one committed plan ----
     Not a search tree. The plans are a few short sequences over the
     objectives: the main objective (the highest priority) straight, or a
     flank objective first as its prerequisite; with the main objective
     held, take one of the rest, or hold. Each is weighed on the force's
     beliefs only: its objective reports, its squads' sitreps (their
     contacts and culminations) and where its squads are. One plan is
     committed and fought: a main effort of named squads on the plan's
     current objective, the other squads supporting where the allocation
     sends them, and the reserve held by the HQ until the plan's named
     trigger. The force plans again only when its beliefs break the plan:
     the main effort culminated or spent there, an objective it held lost,
     the enemy believed much stronger there than when it planned, or the
     plan done. Kept, a plan has PLAN_MARGIN over a new one. Every plan
     weighed is kept with its score and its terms: the brief shows them.
     intention:false restores the allocation alone (forceRun). */
  var PLAN_MARGIN = 0.15, // the committed plan's edge over another
    PLAN_HOLD = 30, // s before "spent" or "stronger than believed" can break a plan
    RESERVE_BACKSTOP = 240, // s: the reserve goes in then, whatever its trigger
    EFFORT_SHARE = 0.6, // of the squads not in reserve, in the main effort of an attack
    HOLD_SHARE = 0.4; // and of a defence
  function sideOf(rt, i) {
    return rt.i.side[i] === 0 ? 'us' : 'ge';
  }
  function ownerOf(rt, force, id) {
    var b = (rt.objBelief[force] || {})[id];
    return b ? b.owner : 'neutral';
  }
  function objectiveList(rt) {
    var out = [],
      it = rt.objectives.values();
    for (var st = it.next(); !st.done; st = it.next()) out.push(st.value);
    return out;
  }
  function mainObjective(rt) {
    var objs = objectiveList(rt),
      main = null;
    for (var k = 0; k < objs.length; k++) if (!main || objs[k].priority > main.priority) main = objs[k];
    return main;
  }
  /* Where the force believes a squad is: its last sitrep; before its first
     (the plan made before the battle), where its men were set down. */
  function groupPos(rt, sq) {
    var p = rt.i.parent[sq],
      rep = p >= 0 && rt.reports[p] ? rt.reports[p][rt.ext[sq]] : null;
    if (rep) return { x: rep.x, z: rep.z };
    var kids = livingChildren(rt, sq),
      x = 0,
      z = 0;
    if (!kids.length) return { x: rt.f.x[sq], z: rt.f.z[sq] };
    for (var k = 0; k < kids.length; k++) {
      x += rt.f.x[kids[k]];
      z += rt.f.z[kids[k]];
    }
    return { x: x / kids.length, z: z / kids.length };
  }
  /* The enemy the force believes at an objective: the contacts its squads
     reported within 50 m of it in the last minute, by confidence, and 0.5
     if it believes the enemy holds it. Two squads reporting one enemy (the
     contacts within 15 m) count him once, at the surer report. */
  function believedThreat(rt, force, o) {
    var mine = sideOf(rt, force),
      owner = ownerOf(rt, force, o.id),
      s = owner !== 'neutral' && owner !== mine ? 0.5 : 0,
      reps = rt.reports[force],
      seen = [];
    if (reps)
      for (var key in reps) {
        var r = reps[key];
        if (!r || !r.contact || rt.t - r.t > 60) continue;
        if (dist(r.contact.x, r.contact.z, o.x, o.z) >= o.r + 50) continue;
        var conf = r.contact.conf > 0 ? r.contact.conf : 0.5,
          same = -1;
        for (var q = 0; q < seen.length && same < 0; q++)
          if (dist(seen[q].x, seen[q].z, r.contact.x, r.contact.z) < 15) same = q;
        if (same < 0) seen.push({ x: r.contact.x, z: r.contact.z, conf: conf });
        else if (conf > seen[same].conf) seen[same].conf = conf;
      }
    for (var k = 0; k < seen.length; k++) s += seen[k].conf;
    return Math.min(2.5, s);
  }
  // A squad of this force reported its attack culminated here in the last 150 s.
  function culminatedAt(rt, force, id) {
    var reps = rt.reports[force];
    if (reps)
      for (var key in reps) {
        var r = reps[key];
        if (r && r.culminated && r.culminated.obj === id && rt.t - r.culminated.t < 150) return true;
      }
    return false;
  }
  /* ---- the axis ledger (axisLedger, #905 8048023265; off: none of this runs) ----
     The general's account of each axis (an objective his squads assault),
     from his beliefs only: the objective he sent each squad to and the
     sitreps it sends him (where it is, its strength). Per squad, over the
     last AXIS_WINDOW s it has been on that axis: the men it has (strength
     x the squad's size), the men it lost, the ground it gained toward the
     objective and the share of its reports in contact. An axis is judged
     on its squads with nearly a full window there (new arrivals are not
     judged yet), on fresh reports. Cost without progress marks it
     culminated for AXIS_HOLD s: under 15 m gained and 1.5 men lost or
     more, or under 5 m while in contact three reports in four. Within
     AXIS_NEAR m of the objective and still gaining it never is. A
     culminated axis is no option: not for the main effort (the plan
     breaks), its refill, fresh squads, the supporting allocation or the
     reserve. Momentum (men lost a metre gained) and the ground gained
     weigh in the plans (scorePlan), and the reserve goes in only to
     exploit a gain or to plug a collapse (reserveTrigger). */
  var AXIS_WINDOW = 60, // s of sitreps an axis is judged on (90 at first: #1124's census, Ivan 8051265551)
    AXIS_FULL = 50, // s of them a squad needs on an axis to be judged there (75 at first)
    AXIS_HOLD = 150, // s a culminated axis is no option
    AXIS_DWELL = 60, // s after the ledger broke a plan before it can again
    AXIS_NEAR = 40; // m: an axis this near its objective and gaining is never culminated
  function ledgerOf(rt, force) {
    if (!rt.ledgers) rt.ledgers = [];
    if (!rt.ledgers[force])
      rt.ledgers[force] = {
        sq: Object.create(null),
        culm: Object.create(null),
        last: Object.create(null),
        brokeAt: -1e9
      };
    return rt.ledgers[force];
  }
  function axisCulminated(rt, force, id) {
    var L = rt.ledgers && rt.ledgers[force],
      c = L && id != null ? L.culm[id] : null;
    return !!(c && rt.t - c.t < AXIS_HOLD);
  }
  // The axis as the ledger has it now, or null: nobody judged on it.
  function axisStats(rt, force, o) {
    var L = ledgerOf(rt, force),
      men = 0,
      cost = 0,
      gain = 0,
      inC = 0,
      judged = 0,
      age = 0,
      near = Infinity;
    for (var key in L.sq) {
      var list = L.sq[key],
        last = list.length ? list[list.length - 1] : null;
      if (!last || last.obj !== o.id || rt.t - last.t > 15) continue;
      var first = last,
        n = 0,
        c = 0;
      for (var k = list.length - 1; k >= 0 && list[k].obj === o.id && rt.t - list[k].t <= AXIS_WINDOW; k--) {
        first = list[k];
        n++;
        if (list[k].contact) c++;
      }
      near = Math.min(near, dist(last.x, last.z, o.x, o.z));
      if (last.t - first.t < AXIS_FULL) continue;
      judged++;
      men += last.men;
      cost += Math.max(0, first.men - last.men);
      gain += (dist(first.x, first.z, o.x, o.z) - dist(last.x, last.z, o.x, o.z)) * Math.max(0.5, last.men);
      inC += c / n;
      age = Math.max(age, rt.t - last.t);
    }
    if (!judged) return null;
    var ground = gain / Math.max(0.5 * judged, men);
    return {
      squads: judged,
      men: +men.toFixed(1),
      cost: +cost.toFixed(1),
      ground: +ground.toFixed(1),
      contact: +(inC / judged).toFixed(2),
      age: +age.toFixed(1),
      near: +near.toFixed(0),
      momentum: +(cost / Math.max(1, ground)).toFixed(2)
    };
  }
  // Each cycle: the sitreps into the ledger, then each axis assaulted judged.
  function ledgerUpdate(rt, force, P) {
    var L = ledgerOf(rt, force),
      reps = rt.reports[force] || {},
      kids = livingChildren(rt, force),
      mine = sideOf(rt, force);
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k],
        key = rt.ext[j],
        r = reps[key];
      if (!r) continue;
      var list = L.sq[key] || (L.sq[key] = []),
        prev = list.length ? list[list.length - 1] : null;
      if (prev && prev.t >= r.t) continue;
      list.push({
        t: r.t,
        men: (r.strength || 0) * (rt.children[j] ? rt.children[j].length : 0),
        x: r.x,
        z: r.z,
        contact: !!r.contact,
        obj: P.sent[j] != null ? P.sent[j] : null,
        // (distressRelief) its strength, stress and contact as reported
        str: r.strength || 0,
        stress: r.stress || 0,
        cx: r.contact ? r.contact.x : null,
        cz: r.contact ? r.contact.z : null
      });
      while (list.length && rt.t - list[0].t > AXIS_WINDOW) list.shift();
    }
    L.last = Object.create(null);
    var objs = objectiveList(rt);
    for (var q = 0; q < objs.length; q++) {
      var o = objs[q];
      if (ownerOf(rt, force, o.id) === mine) continue;
      var st = axisStats(rt, force, o);
      if (!st) continue;
      L.last[o.id] = st;
      var stuck = st.ground < 15 && (st.cost >= 1.5 || (st.ground < 5 && st.contact >= 0.75));
      if (
        !axisCulminated(rt, force, o.id) &&
        st.age <= 15 &&
        st.contact >= 0.5 &&
        stuck &&
        !(st.near <= AXIS_NEAR && st.ground >= 5)
      ) {
        L.culm[o.id] = { t: rt.t, cost: st.cost, ground: st.ground, contact: st.contact, men: st.men };
        rt.trace(
          force,
          'axis',
          'culminated at ' + o.id + ': ' + st.cost + ' men for ' + st.ground + ' m in ' + AXIS_WINDOW + ' s',
          st.momentum
        );
      }
    }
  }
  /* ---- distress and relief (distressRelief, #905 8053018361; with axisLedger; off: none of this runs) ----
     A squad in distress, from the general's beliefs (its sitreps in the
     ledger, and the contacts his squads report): in contact, and pinned
     (assaulting, short of its objective, under 5 m moved in 30 s, stress
     0.4 or more), overrun (its contact within 30 m, strength 0.6 or less
     and down 0.15 in 30 s) or surrounded (contacts within 60 m of it on
     bearings spanning 210 degrees or more). A route out: the way to the
     force's safe point leads away from its contact and, past its first 30
     m, passes no contact within 40 m. Pinned or overrun with a route out:
     pulled back along it (60 m, or to the safe point) to defend there for
     RELIEF_HOLD s (Ivan's "relieve"). Otherwise a relieving squad, only one
     that concentrates and reaches in time (Ivan's Art of War framework,
     #905 8053585893; the terms predeclared in 8053625191), else the squad
     holds in place. Never the main effort. Two squads in distress on one
     axis: the ledger calls it culminated (shifting weight or going
     defensive follows). Census: #905 8053488148. */
  var RELIEF_HOLD = 60; // s a relief or a reinforcement holds
  function distressOf(rt, force, j) {
    var L = ledgerOf(rt, force),
      list = L.sq[rt.ext[j]],
      s = list && list.length ? list[list.length - 1] : null;
    if (!s || rt.t - s.t > 10 || !s.contact || s.cx == null) return null;
    var s0 = null;
    for (var k = list.length - 1; k >= 0 && s.t - list[k].t <= 32; k--) s0 = list[k];
    if (!s0 || s.t - s0.t < 25) return null;
    var o = rt.orders[j],
      ob = o && o.objectiveId ? rt.objectives.get(o.objectiveId) : null;
    var pinned =
      !!(o && o.posture === 'assault' && ob) &&
      dist(s.x, s.z, ob.x, ob.z) > ob.r + 10 &&
      dist(s.x, s.z, s0.x, s0.z) < 5 &&
      s.stress >= 0.4;
    var overrun = dist(s.x, s.z, s.cx, s.cz) <= 30 && s.str <= 0.6 && s0.str - s.str >= 0.15;
    // The contacts the force's squads reported in the last 30 s.
    var reps = rt.reports[force] || {},
      cs = [];
    for (var key in reps) {
      var r = reps[key];
      if (r && r.contact && rt.t - r.t <= 30) cs.push(r.contact);
    }
    var near = [];
    for (var q = 0; q < cs.length; q++)
      if (dist(cs[q].x, cs[q].z, s.x, s.z) <= 60) near.push(Math.atan2(cs[q].z - s.z, cs[q].x - s.x));
    var surrounded = false;
    if (near.length >= 2) {
      near.sort(function (a, b) {
        return a - b;
      });
      var gap = 0;
      for (var g = 0; g < near.length; g++)
        gap = Math.max(gap, (g + 1 < near.length ? near[g + 1] : near[0] + 2 * Math.PI) - near[g]);
      surrounded = 2 * Math.PI - gap >= (210 * Math.PI) / 180;
    }
    if (!pinned && !overrun && !surrounded) return null;
    var sx = rt.f.safeX[force],
      sz = rt.f.safeZ[force],
      vx = sx - s.x,
      vz = sz - s.z,
      L2 = vx * vx + vz * vz || 1,
      len = Math.sqrt(L2),
      blocked = false;
    for (var c = 0; c < cs.length; c++) {
      var u = Math.max(
        Math.min(1, 30 / len),
        Math.min(1, ((cs[c].x - s.x) * vx + (cs[c].z - s.z) * vz) / L2)
      );
      if (dist(cs[c].x, cs[c].z, s.x + u * vx, s.z + u * vz) < 40) blocked = true;
    }
    var ang = Math.abs(Math.atan2(vz, vx) - Math.atan2(s.cz - s.z, s.cx - s.x));
    if (ang > Math.PI) ang = 2 * Math.PI - ang;
    var back = Math.min(60, len);
    // The enemy believed at it: 4 men a distinct contact within 60 m (15 m apart), by its confidence.
    var seen = [];
    for (var e = 0; e < cs.length; e++) {
      if (dist(cs[e].x, cs[e].z, s.x, s.z) > 60) continue;
      var conf = cs[e].conf > 0 ? cs[e].conf : 0.5,
        same = -1;
      for (var w = 0; w < seen.length && same < 0; w++)
        if (dist(seen[w].x, seen[w].z, cs[e].x, cs[e].z) < 15) same = w;
      if (same < 0) seen.push({ x: cs[e].x, z: cs[e].z, conf: conf });
      else if (conf > seen[same].conf) seen[same].conf = conf;
    }
    var enemy = 0;
    for (var e2 = 0; e2 < seen.length; e2++) enemy += 4 * seen[e2].conf;
    var st = ob ? L.last[ob.id] : null;
    return {
      kind: overrun ? 'overrun' : surrounded ? 'surrounded' : 'pinned',
      route: !blocked && ang > Math.PI / 2,
      obj: ob ? ob.id : null,
      x: s.x,
      z: s.z,
      bx: s.x + (vx / len) * back,
      bz: s.z + (vz / len) * back,
      men: s.men,
      rate: Math.max(0, (s0.men - s.men) / Math.max(1, s.t - s0.t)), // men a second, over the last 30 s
      enemy: enemy,
      stalledAxis: !!(ob && (axisCulminated(rt, force, ob.id) || (st && st.ground < 5))),
      contacts: cs
    };
  }
  function busy(P, j) {
    return (P.relief[j] && P.relief[j].until > 0) || (P.helper[j] && P.helper[j].until > 0);
  }
  function distressUpdate(rt, force, P) {
    if (!P.relief) P.relief = Object.create(null);
    if (!P.helper) P.helper = Object.create(null);
    for (var r0 in P.relief) if (rt.t >= P.relief[r0].until) delete P.relief[r0];
    for (var h0 in P.helper)
      if (rt.t >= P.helper[h0].until || !rt.i.alive[P.helper[h0].to]) delete P.helper[h0];
    var kids = livingChildren(rt, force),
      L = ledgerOf(rt, force),
      onAxis = Object.create(null),
      cases = [];
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if (busy(P, j) || (j === P.reserve && !P.reserveOut)) continue;
      var d = distressOf(rt, force, j);
      if (!d) continue;
      cases.push({ j: j, d: d });
      if (d.obj) onAxis[d.obj] = (onAxis[d.obj] || 0) + 1;
    }
    for (var c = 0; c < cases.length; c++) {
      var jj = cases[c].j,
        dd = cases[c].d;
      if ((dd.kind === 'pinned' || dd.kind === 'overrun') && dd.route) {
        P.relief[jj] = { until: rt.t + RELIEF_HOLD, x: dd.bx, z: dd.bz, kind: dd.kind };
        var ei = P.effort.indexOf(jj);
        if (ei >= 0) P.effort.splice(ei, 1);
        rt.trace(force, 'distress', 'pull back ' + rt.ext[jj] + ': ' + dd.kind + ', a route out');
        continue;
      }
      /* No route out (or surrounded): a relief, only if it concentrates (C = the men of D and H over the
         enemy believed at D, 1.5 or more; 2.0 on an axis culminated or stalled) and reaches (time to arrive,
         at 1.2 m/s and half again if its way passes a contact, within the time to collapse and 120 s);
         the best by (C - 1) - 0.5 exposed - arrive / collapse. None: D holds in place. Never the main effort.
         Predeclared on #905 8053625191. */
      var need = dd.stalledAxis ? 2.0 : 1.5,
        collapse = dd.men / Math.max(dd.rate, 1 / 30),
        best = -1,
        bestScore = -Infinity,
        bestWhy = null,
        nearest = null,
        reps2 = rt.reports[force] || {},
        cand = [];
      for (var q = 0; q < kids.length; q++) {
        var h = kids[q];
        if (h === jj || busy(P, h) || P.effort.indexOf(h) >= 0 || P.garrison[h] != null) continue;
        if (h === P.reserve && !P.reserveOut) continue;
        if (
          cases.some(function (x) {
            return x.j === h;
          })
        )
          continue;
        cand.push(h);
      }
      var useReserve = false;
      for (var pass = 0; pass < 2 && best < 0; pass++) {
        var list2 =
          pass === 0 ? cand : !P.reserveOut && P.reserve >= 0 && rt.i.alive[P.reserve] ? [P.reserve] : [];
        for (var q2 = 0; q2 < list2.length; q2++) {
          var hh = list2[q2],
            rp = reps2[rt.ext[hh]];
          if (!rp || rp.strength < 0.5) continue;
          var menH = rp.strength * (rt.children[hh] ? rt.children[hh].length : 0),
            C = (dd.men + menH) / Math.max(4, dd.enemy),
            exposed = false;
          for (var cc = 0; cc < dd.contacts.length; cc++) {
            var ux = dd.x - rp.x,
              uz = dd.z - rp.z,
              U2 = ux * ux + uz * uz || 1,
              tt = Math.max(
                0,
                Math.min(1, ((dd.contacts[cc].x - rp.x) * ux + (dd.contacts[cc].z - rp.z) * uz) / U2)
              );
            if (dist(dd.contacts[cc].x, dd.contacts[cc].z, rp.x + tt * ux, rp.z + tt * uz) < 40)
              exposed = true;
          }
          var arrive = (dist(rp.x, rp.z, dd.x, dd.z) / 1.2) * (exposed ? 1.5 : 1),
            okC = C >= need,
            okT = arrive <= collapse && arrive <= 120,
            sc = C - 1 - (exposed ? 0.5 : 0) - arrive / collapse;
          if (!nearest || arrive < nearest.arrive) nearest = { C: C, arrive: arrive };
          if (okC && okT && sc > bestScore) {
            bestScore = sc;
            best = hh;
            useReserve = pass === 1;
            bestWhy =
              'C ' +
              C.toFixed(1) +
              ', arrive ' +
              Math.round(arrive) +
              ' s, collapse ' +
              Math.round(collapse) +
              ' s' +
              (dd.stalledAxis ? ', stalled axis' : '');
          }
        }
      }
      if (best >= 0) {
        P.helper[best] = { until: rt.t + RELIEF_HOLD, to: jj, obj: dd.obj, x: dd.x, z: dd.z };
        if (useReserve) {
          P.reserveOut = true;
          P.reserveWhy = { t: +rt.t.toFixed(1), why: 'plug: relief of ' + rt.ext[jj] };
          logPlan(P, {
            t: +rt.t.toFixed(1),
            why: 'reserve in: plug: relief of ' + rt.ext[jj],
            id: P.id,
            score: P.score,
            kept: true
          });
          rt.trace(force, 'reserve', 'plug: relief of ' + rt.ext[jj]);
        }
        rt.trace(
          force,
          'distress',
          'relief of ' + rt.ext[jj] + ' by ' + rt.ext[best] + ': ' + dd.kind + ', ' + bestWhy
        );
      } else {
        P.relief[jj] = { until: rt.t + RELIEF_HOLD, x: dd.x, z: dd.z, kind: dd.kind, inPlace: true };
        var ej = P.effort.indexOf(jj);
        if (ej >= 0) P.effort.splice(ej, 1);
        rt.trace(
          force,
          'distress',
          'hold ' +
            rt.ext[jj] +
            ' in place: ' +
            dd.kind +
            ', no relief concentrates and reaches' +
            (nearest
              ? ' (nearest: C ' +
                nearest.C.toFixed(1) +
                ', arrive ' +
                Math.round(nearest.arrive) +
                ' s, collapse ' +
                Math.round(collapse) +
                ' s)'
              : ' (no free squad)')
        );
      }
    }
    // Two squads in distress on one axis: the ledger calls it culminated.
    for (var id in onAxis)
      if (onAxis[id] >= 2 && !axisCulminated(rt, force, id)) {
        L.culm[id] = { t: rt.t, cost: 0, ground: 0, contact: 1, men: 0, distress: onAxis[id] };
        rt.trace(force, 'axis', 'culminated at ' + id + ': ' + onAxis[id] + ' squads in distress');
      }
  }
  function planOptions(rt, force) {
    var mine = sideOf(rt, force),
      objs = objectiveList(rt),
      main = mainObjective(rt),
      out = [];
    if (!main) return [{ id: 'hold', steps: [] }];
    if (ownerOf(rt, force, main.id) !== mine) {
      out.push({ id: 'direct', steps: [main.id] });
      for (var k = 0; k < objs.length; k++)
        if (objs[k] !== main && ownerOf(rt, force, objs[k].id) !== mine)
          out.push({ id: objs[k].id + '-first', steps: [objs[k].id, main.id] });
    } else {
      for (var q = 0; q < objs.length; q++)
        if (ownerOf(rt, force, objs[q].id) !== mine)
          out.push({ id: 'take-' + objs[q].id, steps: [objs[q].id] });
      out.push({ id: 'hold', steps: [] });
    }
    return out;
  }
  /* A plan's worth on what the force believes. Each step: the objective's
     value (priority x 0.6), less the way there (from the squads, then from
     the step before; per 250 m), the enemy believed there, and 0.9 where
     an attack of ours culminated lately; later steps count 0.6 as much,
     and every step after the first costs time. Holding: what is held,
     and more so the more the enemy is believed at it. A bolder doctrine
     minds the enemy less and time more. */
  function scorePlan(rt, force, P, avail) {
    var D = rt.doctrine || defaults,
      aggr = D.aggression != null ? D.aggression : 0.5,
      threatW = 0.35 + 0.4 * (1 - aggr),
      tempo = 0.08 + 0.1 * aggr,
      mine = sideOf(rt, force),
      objs = objectiveList(rt),
      terms = [],
      s = 0;
    if (!P.steps.length) {
      var held = 0,
        worst = 0;
      for (var h = 0; h < objs.length; h++)
        if (ownerOf(rt, force, objs[h].id) === mine) {
          held += objs[h].priority;
          worst = Math.max(worst, believedThreat(rt, force, objs[h]));
        }
      s = 0.25 + 0.15 * held + 0.3 * worst;
      terms.push({ obj: null, held: +(0.15 * held).toFixed(2), threat: +(0.3 * worst).toFixed(2) });
      return { score: s, terms: terms };
    }
    var cx = 0,
      cz = 0;
    for (var k = 0; k < avail.length; k++) {
      var gp = groupPos(rt, avail[k]);
      cx += gp.x / avail.length;
      cz += gp.z / avail.length;
    }
    if (!avail.length) {
      cx = rt.f.safeX[force];
      cz = rt.f.safeZ[force];
    }
    var w = 1;
    for (var q = 0; q < P.steps.length; q++) {
      var o = rt.objectives.get(P.steps[q]),
        value = o.priority * 0.6,
        travel = dist(cx, cz, o.x, o.z) / 250,
        threat = threatW * believedThreat(rt, force, o),
        culm =
          culminatedAt(rt, force, o.id) || (rt.flags.axisLedger && axisCulminated(rt, force, o.id)) ? 0.9 : 0,
        // axisLedger: where the force is fighting now, the ground it gains less 10 m a man it loses.
        st =
          rt.flags.axisLedger && q === 0 && rt.ledgers && rt.ledgers[force]
            ? rt.ledgers[force].last[o.id]
            : null,
        mom = st ? 0.3 * Math.max(-1.5, Math.min(1, (st.ground - 10 * st.cost) / 30)) : 0;
      s += w * (value - travel - threat - culm + mom);
      var term = {
        obj: o.id,
        value: +(w * value).toFixed(2),
        travel: -(w * travel).toFixed(2),
        threat: -(w * threat).toFixed(2),
        culminated: -(w * culm).toFixed(2)
      };
      if (st) term.momentum = +(w * mom).toFixed(2);
      terms.push(term);
      cx = o.x;
      cz = o.z;
      w *= 0.6;
    }
    s -= tempo * (P.steps.length - 1);
    if (P.steps.length > 1) terms.push({ obj: null, time: -(tempo * (P.steps.length - 1)).toFixed(2) });
    return { score: s, terms: terms };
  }
  function reserveOf(rt, force) {
    var kids = livingChildren(rt, force);
    for (var k = 0; k < kids.length; k++) if (rt.i.role[kids[k]] === 1) return kids[k];
    return -1;
  }
  function heldBy(rt, force) {
    var mine = sideOf(rt, force),
      objs = objectiveList(rt),
      out = [];
    for (var k = 0; k < objs.length; k++) if (ownerOf(rt, force, objs[k].id) === mine) out.push(objs[k].id);
    return out;
  }
  // The objective a plan's main effort works on now.
  function planFocus(rt, force, P) {
    if (P.steps.length) return P.step < P.steps.length ? P.steps[P.step] : null;
    var held = heldBy(rt, force),
      best = null,
      bs = -Infinity;
    for (var k = 0; k < held.length; k++) {
      var o = rt.objectives.get(held[k]),
        sc = believedThreat(rt, force, o) + o.priority * 0.3 + (held[k] === P.focus ? 1.0 : 0);
      if (sc > bs) {
        bs = sc;
        best = held[k];
      }
    }
    return best;
  }
  function sameSteps(a, b) {
    if (a.length !== b.length) return false;
    for (var k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
    return true;
  }
  /* Weigh the plans and commit one. The plan in hand keeps PLAN_MARGIN.
     The plan keeps its main effort and the reserve's state when it is the
     same plan. */
  function commitPlan(rt, force, why) {
    var old = rt.plans[force] || null,
      reserve = reserveOf(rt, force),
      reserveOut = !!(old && old.reserveOut),
      kids = livingChildren(rt, force),
      avail = [];
    for (var k = 0; k < kids.length; k++) if (reserveOut || kids[k] !== reserve) avail.push(kids[k]);
    var options = planOptions(rt, force),
      scored = [];
    /* axisLedger: a plan whose first step is an axis culminated is no
       option; with one ruled out, holding what is held (going defensive)
       is one, if it was not already. */
    if (rt.flags.axisLedger) {
      var open = [],
        hasHold = false,
        ruledOut = 0;
      for (var o2 = 0; o2 < options.length; o2++) {
        if (!options[o2].steps.length) hasHold = true;
        if (!options[o2].steps.length || !axisCulminated(rt, force, options[o2].steps[0]))
          open.push(options[o2]);
        else ruledOut++;
      }
      if (ruledOut && !hasHold) open.push({ id: 'hold', steps: [] });
      options = open;
    }
    for (var q = 0; q < options.length; q++) {
      var opt = options[q],
        r = scorePlan(rt, force, opt, avail),
        // What is left of the plan in hand (going on to B after A is "direct" now).
        kept = !!(old && sameSteps(old.steps.slice(old.step), opt.steps));
      scored.push({
        id: opt.id,
        steps: opt.steps,
        score: +(r.score + (kept ? PLAN_MARGIN : 0)).toFixed(3),
        terms: r.terms,
        kept: kept
      });
    }
    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    var best = scored[0],
      same = best.kept;
    var P = {
      id: best.id,
      steps: best.steps,
      step: 0,
      main: mainObjective(rt) ? mainObjective(rt).id : null,
      committedAt: rt.t,
      why: why,
      score: best.score,
      considered: scored,
      effort: same ? old.effort.slice() : [],
      garrison: old ? old.garrison : Object.create(null),
      relief: old && old.relief ? old.relief : undefined, // distressRelief: squad -> {until, x, z}
      helper: old && old.helper ? old.helper : undefined, // distressRelief: squad -> {until, to, obj, x, z}
      sent: old ? old.sent : Object.create(null), // squad -> the objective he last ordered it to
      reserve: reserve,
      reserveOut: reserveOut,
      reserveWhy: old ? old.reserveWhy : null,
      held: heldBy(rt, force),
      focus: same ? old.focus : null,
      progress: same ? old.progress : null, // the main effort's ground toward its objective {t, d}
      history: old ? old.history : [],
      rev: old ? old.rev : 0, // re-briefs so far (the history keeps the last 24)
      lastKid: old ? old.lastKid : -1 // respawn: the newest squad of the force the plan has counted
    };
    /* The reserve's named trigger. Attacking: the main effort on its first
       objective (the reserve goes on with it), or down to 60% (it is
       reinforced). Holding: the enemy at an objective held. Retaking
       after a loss: now. */
    P.trigger = /^lost /.test(why) ? 'now' : P.steps.length ? 'onFirst' : 'attacked';
    P.focus = planFocus(rt, force, P);
    var fo = P.focus ? rt.objectives.get(P.focus) : null;
    P.threatAt = fo ? believedThreat(rt, force, fo) : 0;
    logPlan(P, { t: +rt.t.toFixed(1), why: why, id: P.id, score: P.score, kept: same });
    rt.plans[force] = P;
    rt.trace(force, 'plan', why + ' -> ' + P.id + (same ? ' (kept)' : ''), P.score);
    return P;
  }
  function logPlan(P, entry) {
    P.history.push(entry);
    if (P.history.length > 24) P.history.shift();
    P.rev++;
  }
  function effortStrength(rt, force, P) {
    var reps = rt.reports[force] || {},
      s = 0,
      n = 0;
    for (var k = 0; k < P.effort.length; k++) {
      var r = reps[rt.ext[P.effort[k]]];
      if (r && r.strength != null) {
        s += r.strength;
        n++;
      }
    }
    return n ? s / n : 1;
  }
  // What in the force's beliefs breaks the plan, or null.
  function planBroken(rt, force, P) {
    var mine = sideOf(rt, force);
    for (var h = 0; h < P.held.length; h++) {
      var ow = ownerOf(rt, force, P.held[h]);
      if (ow !== mine && ow !== 'neutral') return 'lost ' + P.held[h];
    }
    var held = rt.t - P.committedAt >= PLAN_HOLD;
    if (P.steps.length) {
      var S = P.steps[P.step],
        o = rt.objectives.get(S),
        reps = rt.reports[force] || {};
      for (var k = 0; k < P.effort.length; k++) {
        var r = reps[rt.ext[P.effort[k]]];
        if (r && r.culminated && r.culminated.obj === S && r.culminated.t > P.committedAt)
          return 'main effort culminated at ' + S;
      }
      if (rt.flags.axisLedger) {
        var L = ledgerOf(rt, force),
          cm = L.culm[S];
        if (cm && cm.t > P.committedAt && axisCulminated(rt, force, S) && rt.t - L.brokeAt >= AXIS_DWELL)
          return 'axis culminated at ' + S;
      }
      if (held && P.effort.length && effortStrength(rt, force, P) < 0.4) return 'main effort spent at ' + S;
      if (held && believedThreat(rt, force, o) - P.threatAt >= 1.0) return 'stronger than believed at ' + S;
      return null;
    }
    // Holding: the enemy now believed more at another objective held (the focus would move).
    if (held && P.focus) {
      var nf = planFocus(rt, force, P);
      if (nf && nf !== P.focus) return 'the enemy at ' + nf;
    }
    return null;
  }
  /* The main effort: named squads, kept while they live, are not spent (a
     sitrep under 30%) and have not reported their attack culminated on its
     objective in the last 150 s (that squad goes where the allocation
     sends it, which keeps it off that objective); filled from the nearest
     other free squads up to its share. A garrison left on a taken
     objective is not free. */
  function effortFit(rt, force, P, j) {
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (!rt.i.alive[j] || P.garrison[j] != null) return false;
    if (rt.flags.distressRelief && rt.flags.axisLedger && P.relief && busy(P, j)) return false;
    if (r && r.strength < 0.3) return false;
    return !(r && r.culminated && r.culminated.obj === P.focus && rt.t - r.culminated.t < 150);
  }
  function fillEffort(rt, force, P) {
    var keep = [];
    for (var k = 0; k < P.effort.length; k++)
      if (effortFit(rt, force, P, P.effort[k])) keep.push(P.effort[k]);
    P.effort = keep;
    if (!P.focus) return;
    if (rt.flags.axisLedger && axisCulminated(rt, force, P.focus)) return; // no more men into a culminated axis
    var fo = rt.objectives.get(P.focus),
      kids = livingChildren(rt, force),
      free = [];
    for (var q = 0; q < kids.length; q++) {
      var s = kids[q];
      if (P.effort.indexOf(s) >= 0 || (!P.reserveOut && s === P.reserve) || !effortFit(rt, force, P, s))
        continue;
      free.push(s);
    }
    var share = P.steps.length ? EFFORT_SHARE : HOLD_SHARE,
      want = Math.max(1, Math.ceil((free.length + P.effort.length) * share));
    free.sort(function (a, b) {
      var pa = groupPos(rt, a),
        pb = groupPos(rt, b);
      return dist(pa.x, pa.z, fo.x, fo.z) - dist(pb.x, pb.z, fo.x, fo.z) || a - b;
    });
    for (var w = 0; P.effort.length < want && w < free.length; w++) P.effort.push(free[w]);
  }
  function releaseReserve(rt, force, P, why) {
    P.reserveOut = true;
    P.reserveWhy = { t: +rt.t.toFixed(1), why: why };
    var plug = /^plug: enemy at (.+)$/.exec(why);
    // axisLedger: a plug defends the objective it plugs; anything else joins the main effort.
    if (plug && P.reserve >= 0 && rt.i.alive[P.reserve]) P.garrison[P.reserve] = plug[1];
    else if (P.reserve >= 0 && rt.i.alive[P.reserve] && P.effort.indexOf(P.reserve) < 0)
      P.effort.push(P.reserve);
    logPlan(P, { t: +rt.t.toFixed(1), why: 'reserve in: ' + why, id: P.id, score: P.score, kept: true });
    rt.trace(force, 'reserve', why);
  }
  function reserveTrigger(rt, force, P) {
    if (P.reserveOut || P.reserve < 0 || !rt.i.alive[P.reserve]) return null;
    var axis = !!rt.flags.axisLedger;
    // axisLedger: only the named triggers (exploit, plug); no backstop.
    if (!axis && rt.t >= RESERVE_BACKSTOP) return 'at 4 min';
    if (P.trigger === 'now') return 'counterattack: ' + P.why;
    var reps = rt.reports[force] || {};
    if (P.trigger === 'onFirst') {
      var S = rt.objectives.get(P.steps[0]);
      if (P.step > 0) return 'main effort took ' + S.id;
      var sum = 0,
        n = 0,
        fighting = false;
      for (var k = 0; k < P.effort.length; k++) {
        var r = reps[rt.ext[P.effort[k]]];
        if (!r) continue;
        if (dist(r.x, r.z, S.x, S.z) < S.r) return 'main effort on ' + S.id;
        sum += dist(r.x, r.z, S.x, S.z);
        n++;
        if (r.contact) fighting = true;
      }
      if (axis) {
        /* Exploit: the main effort gaining 20 m or more over the ledger's
           window for under a man lost, in contact half of it (pushing
           through, not the approach march). Plug: the enemy at an objective
           held while the force attacks elsewhere. "Below 60%" and "held
           up" would reinforce a failure: not with the ledger. */
        var st = ledgerOf(rt, force).last[S.id];
        if (st && st.ground >= 20 && st.cost < 1 && st.contact >= 0.5)
          return 'exploit: main effort gaining at ' + S.id;
        var heldNow = heldBy(rt, force);
        for (var hq = 0; hq < heldNow.length; hq++)
          if (believedThreat(rt, force, rt.objectives.get(heldNow[hq])) >= 1.0)
            return 'plug: enemy at ' + heldNow[hq];
        return null;
      }
      if (P.effort.length && effortStrength(rt, force, P) < 0.6) return 'main effort below 60%';
      /* Held up: in contact, and 60 s of that contact without 15 m of
         ground toward its objective (the mean of its sitreps): the reserve
         reinforces it. Out of contact the clock does not run: it starts
         again with the first contact reported (contactClock; off, quiet
         time before the contact counted, and the reserve could go after
         1 s of fighting). */
      if (n) {
        var dS = sum / n;
        var clock = rt.flags.contactClock !== false;
        if (clock && !fighting) P.progress = null;
        else if (!P.progress || dS < P.progress.d - 15) P.progress = { t: rt.t, d: dS };
        else if ((clock || fighting) && rt.t - P.progress.t > 60)
          return 'main effort held up ' + Math.round(dS) + ' m short of ' + S.id;
      }
      return null;
    }
    var held = heldBy(rt, force);
    for (var q = 0; q < held.length; q++)
      if (believedThreat(rt, force, rt.objectives.get(held[q])) >= 0.5) return 'enemy at ' + held[q];
    return null;
  }
  // Called once a battle is set up: each general commits his plan before it starts.
  function prepare(rt) {
    if (!rt.plans) rt.plans = [];
    for (var i = 0; i < rt.n; i++)
      if (rt.i.kind[i] === K.FORCE && rt.i.alive[i] && !rt.plans[i])
        fillEffort(rt, i, commitPlan(rt, i, 'first plan'));
  }
  function intendRun(c) {
    var rt = c.rt,
      force = c.i;
    if (!rt.plans) rt.plans = [];
    var P = rt.plans[force] || commitPlan(rt, force, 'first plan'),
      mine = sideOf(rt, force);
    if (rt.flags.axisLedger) ledgerUpdate(rt, force, P);
    if (rt.flags.axisLedger && rt.flags.distressRelief) distressUpdate(rt, force, P);
    var broken = planBroken(rt, force, P);
    if (broken) {
      var was = P.focus;
      P = commitPlan(rt, force, broken);
      if (rt.flags.axisLedger) {
        if (/^axis culminated/.test(broken)) ledgerOf(rt, force).brokeAt = rt.t;
        if (P.focus !== was)
          rt.trace(
            force,
            'axis',
            'weight from ' + was + ' to ' + (P.focus || 'defence') + ': ' + broken,
            P.score
          );
      }
    }
    /* respawn (#905 7862220739): fresh squads under the force (spawned after the
       plan last counted its squads) re-commit the plan around them. Without
       respawns the force's squads never grow, and this only counts them once. */
    var kidsAll = rt.children[force],
      newest = kidsAll.length ? kidsAll[kidsAll.length - 1] : -1;
    if (P.lastKid < 0) P.lastKid = newest;
    else if (newest > P.lastKid) {
      var fresh = [];
      for (var nk = 0; nk < kidsAll.length; nk++)
        if (kidsAll[nk] > P.lastKid) fresh.push(rt.ext[kidsAll[nk]]);
      P.lastKid = newest;
      P = commitPlan(rt, force, 'reinforced by ' + fresh.join(', '));
    }
    /* Its objective taken (believed ours): the next step. The main-effort
       squad nearest it stays to hold it, if the main effort has another. */
    var guard = 0;
    while (
      P.steps.length &&
      P.step < P.steps.length &&
      ownerOf(rt, force, P.steps[P.step]) === mine &&
      guard++ < 4
    ) {
      var taken = rt.objectives.get(P.steps[P.step]);
      if (P.effort.length > 1) {
        var near = -1,
          nd = Infinity;
        for (var e = 0; e < P.effort.length; e++) {
          var gp = groupPos(rt, P.effort[e]),
            d0 = dist(gp.x, gp.z, taken.x, taken.z);
          if (d0 < nd) {
            nd = d0;
            near = P.effort[e];
          }
        }
        P.garrison[near] = taken.id;
        P.effort.splice(P.effort.indexOf(near), 1);
      }
      P.step++;
      P.held = heldBy(rt, force);
      if (P.step < P.steps.length) {
        P.focus = P.steps[P.step];
        P.threatAt = believedThreat(rt, force, rt.objectives.get(P.focus));
        logPlan(P, {
          t: +rt.t.toFixed(1),
          why: taken.id + ' taken: on to ' + P.focus,
          id: P.id,
          score: P.score,
          kept: true
        });
        rt.trace(force, 'plan', taken.id + ' taken -> ' + P.focus, P.score);
      }
    }
    if (P.steps.length && P.step >= P.steps.length) P = commitPlan(rt, force, 'plan done');
    if (!P.steps.length) {
      var nf = planFocus(rt, force, P);
      if (nf !== P.focus) {
        P.focus = nf;
        P.effort = [];
      }
    }
    P.held = heldBy(rt, force);
    var why = reserveTrigger(rt, force, P);
    if (why) releaseReserve(rt, force, P, why);
    fillEffort(rt, force, P);
    // Garrisons on objectives no longer believed ours are free again.
    for (var gk in P.garrison) if (ownerOf(rt, force, P.garrison[gk]) !== mine) delete P.garrison[gk];
    var kids = livingChildren(rt, force),
      assigned = Object.create(null);
    for (var q = 0; q < kids.length; q++) {
      var ex = rt.orders[kids[q]];
      if (ex && ex.objectiveId) assigned[ex.objectiveId] = (assigned[ex.objectiveId] || 0) + 1;
    }
    var focusObj = P.focus ? rt.objectives.get(P.focus) : null;
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k],
        current = rt.orders[j] || null;
      if (j === P.reserve && !P.reserveOut) {
        holdReserve(rt, force, j);
        P.sent[j] = null;
        continue;
      }
      if (current && current.objectiveId && assigned[current.objectiveId] > 0)
        assigned[current.objectiveId]--;
      // distressRelief: a relieved squad pulls back and defends; a helper goes to the squad it reinforces.
      if (P.relief && P.relief[j] && rt.t < P.relief[j].until) {
        var rl = P.relief[j];
        sendOrder(rt, force, j, {
          objectiveId: null,
          x: rl.x,
          z: rl.z,
          r: 15,
          posture: 'defend',
          fromX: rt.f.x[j],
          fromZ: rt.f.z[j],
          rallyX: rt.f.safeX[force],
          rallyZ: rt.f.safeZ[force]
        });
        P.sent[j] = null;
        continue;
      }
      if (P.helper && P.helper[j] && rt.t < P.helper[j].until) {
        var hp = P.helper[j],
          ho = hp.obj ? rt.objectives.get(hp.obj) : null;
        if (ho) orderToObjective(rt, force, j, ho);
        else
          sendOrder(rt, force, j, {
            objectiveId: null,
            x: hp.x,
            z: hp.z,
            r: 20,
            posture: 'defend',
            fromX: rt.f.x[j],
            fromZ: rt.f.z[j],
            rallyX: rt.f.safeX[force],
            rallyZ: rt.f.safeZ[force]
          });
        P.sent[j] = ho ? ho.id : null;
        if (ho) assigned[ho.id] = (assigned[ho.id] || 0) + 1;
        continue;
      }
      var o =
        P.garrison[j] != null
          ? rt.objectives.get(P.garrison[j])
          : focusObj && P.effort.indexOf(j) >= 0
            ? focusObj
            : chooseObjective(rt, force, j, current, assigned);
      if (!o) continue;
      assigned[o.id] = (assigned[o.id] || 0) + 1;
      P.sent[j] = o.id;
      orderToObjective(rt, force, j, o);
    }
  }
  /* The pre-mission brief: the plan as the general holds it, from his
     beliefs only. Null with intention off. */
  function brief(rt, force) {
    var P = rt.plans && rt.plans[force];
    if (!P) return null;
    var orders = [],
      kids = livingChildren(rt, force);
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k],
        o = rt.orders[j],
        sentTo = P.sent[j] !== undefined ? P.sent[j] : o ? o.objectiveId : null;
      orders.push({
        squad: rt.ext[j],
        role:
          P.relief && P.relief[j] && rt.t < P.relief[j].until
            ? P.relief[j].inPlace
              ? 'holding in place'
              : 'pulled back'
            : P.helper && P.helper[j] && rt.t < P.helper[j].until
              ? 'reinforcing'
              : j === P.reserve && !P.reserveOut
                ? 'reserve'
                : P.garrison[j] != null
                  ? 'garrison'
                  : P.effort.indexOf(j) >= 0
                    ? 'main effort'
                    : 'supporting',
        objective: sentTo,
        // As he believes it: defend what he holds, assault the rest.
        posture: sentTo ? (ownerOf(rt, force, sentTo) === sideOf(rt, force) ? 'defend' : 'assault') : null
      });
    }
    return {
      side: sideOf(rt, force),
      t: rt.t,
      plan: P.id,
      steps: P.steps.slice(),
      step: P.step,
      main: P.main,
      focus: P.focus,
      held: heldBy(rt, force),
      why: P.why,
      committedAt: P.committedAt,
      score: P.score,
      trigger: P.trigger,
      reserve: P.reserve >= 0 ? rt.ext[P.reserve] : null,
      reserveAlive: P.reserve >= 0 && !!rt.i.alive[P.reserve],
      reserveOut: P.reserveOut,
      reserveWhy: P.reserveWhy,
      orders: orders,
      considered: P.considered,
      history: P.history.slice(),
      rev: P.rev,
      // axisLedger: each axis as the ledger has it (the objectives assaulted), and those culminated.
      axes: rt.flags.axisLedger && rt.ledgers && rt.ledgers[force] ? axesBrief(rt, force) : undefined
    };
  }
  function axesBrief(rt, force) {
    var L = rt.ledgers[force],
      out = {};
    for (var id in L.last) {
      out[id] = Object.assign({ culminated: axisCulminated(rt, force, id) }, L.last[id]);
      if (out[id].culminated) out[id].at = +L.culm[id].t.toFixed(1);
    }
    for (var cid in L.culm)
      if (!out[cid] && axisCulminated(rt, force, cid))
        out[cid] = { culminated: true, at: +L.culm[cid].t.toFixed(1) };
    return out;
  }

  var force = [
    {
      id: 'allocate',
      min: 1.0,
      score: function () {
        return 1;
      },
      run: function (c) {
        if (c.rt.flags.intention !== false) intendRun(c);
        else forceRun(c);
      }
    }
  ];

  return {
    table: force,
    prepare: prepare,
    brief: brief
  };
});
