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

  /* ---- evidence (G0, #905 8056982906): a report's own time and assignment, and whether it is fresh ----
     Read-only, and from the report and the clock alone. A sitrep's age runs from its source time, when
     its squad sent it, not from when it arrived; a report without a source time is of unknown age and
     never fresh. Its assignment is the objective the squad was carrying out when it sent it and when that
     was issued (the epoch), so a report that arrives after a new order is credited to the old one. Fresh:
     no older than EVIDENCE_AGE s, or EVIDENCE_HOT s for exploit, current-axis gain and collapse/plug.
     Nothing on the legacy path calls these; the generals' slices consume them. */
  var EVIDENCE_AGE = 30,
    EVIDENCE_HOT = 15;
  function reportAge(rt, r) {
    if (
      !r ||
      (rt.flags && rt.flags.evidenceAge && !Number.isFinite(r.t)) ||
      !Number.isFinite(r.src) ||
      r.src < 0 ||
      r.src > rt.t
    )
      return Infinity;
    if (r.t != null && !(Number.isFinite(r.t) && r.src <= r.t && r.t <= rt.t)) return Infinity;
    return rt.t - r.src;
  }
  // A fresh squad status may relay a much older observation. Never promote an
  // undated contact or one whose clocks could not describe this delivery.
  function contactFresh(rt, r, hot) {
    if (!r || !r.contact) return false;
    var seen = r.contact.observedAt;
    return (
      typeof seen === 'number' &&
      typeof r.src === 'number' &&
      typeof r.t === 'number' &&
      0 <= seen &&
      seen <= r.src &&
      r.src <= r.t &&
      r.t <= rt.t &&
      rt.t - seen <= (hot ? EVIDENCE_HOT : EVIDENCE_AGE)
    );
  }
  // Status and sighting have separate clocks. An expired track isn't a
  // report that contact ended. Null means unknown for change/clearance tests.
  function contactState(rt, r, hot) {
    if (!r || !r.contact) return false;
    return !rt.flags.evidenceAge || contactFresh(rt, r, hot) ? true : null;
  }
  function historyContact(rt, sample, hot, at) {
    if (!sample.contact) return false;
    if (!rt.flags.evidenceAge) return true;
    var now = at == null ? rt.t : at;
    return (
      Number.isFinite(sample.seen) &&
      sample.seen >= 0 &&
      sample.seen <= sample.t &&
      sample.t <= now &&
      now <= rt.t &&
      now - sample.seen <= (hot ? EVIDENCE_HOT : EVIDENCE_AGE)
    );
  }
  function reportAssignment(r) {
    return r && r.src != null ? { objective: r.order, epoch: r.assignedAt } : null;
  }
  function fresh(rt, r, hot) {
    return reportAge(rt, r) <= (hot ? EVIDENCE_HOT : EVIDENCE_AGE);
  }

  /* ---- force table: allocation, not a global plan ---- */

  // onlyOwned (axisLedger): only the objectives the force believes it holds, so the squad defends, never assaults.
  function chooseObjective(rt, force, squad, current, assigned, onlyOwned) {
    var best = null,
      bestScore = -Infinity;
    var belief = rt.objBelief[force] || {};
    var sideName = rt.i.side[force] === 0 ? 'us' : 'ge';
    const line = rt.plans?.[force]?.line;
    var it = rt.objectives.values();
    for (var step = it.next(); !step.done; step = it.next()) {
      var o = step.value;
      var b = belief[o.id];
      var owner = b ? b.owner : 'neutral';
      if (onlyOwned && owner !== sideName) continue;
      if (onlyOwned && line?.length && !line.includes(o.id)) continue; // frontLine: nothing behind the line needs more men
      // axisLedger: no squad goes into an axis culminated (the ledger's, or a squad's own estimate).
      if (rt.flags.axisLedger && owner !== sideName && culminatedAny(rt, force, o.id)) continue;
      var d = dist(rt.f.x[squad], rt.f.z[squad], o.x, o.z);
      var s = o.priority * 0.35 + 1 / (1 + d / 140) + (owner === sideName ? -0.25 : 0.55);
      if (current && current.objectiveId === o.id) s += 0.35;
      /* An attack this squad reported culminated here (its running
         estimate) is not resumed for 150 s: it goes in somewhere else. */
      var rep = rt.reports[force] && rt.reports[force][rt.ext[squad]];
      if (rep && rep.culminated && rep.culminated.obj === o.id && rt.t - rep.culminated.t < 150) s -= 0.9;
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
      if (rt.flags.evidenceAge ? contactFresh(rt, r) : r && r.contact) anyContact = true;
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
  // Issued geography, shared by the reserve order and the rear map.
  function reserveArea(x, z, side) {
    return { x: x + 18, z: z + (side ? -12 : 12), r: 22 };
  }
  // The reserve waits by the HQ.
  function holdReserve(rt, force, j) {
    var f = rt.f;
    sendOrder(rt, force, j, {
      objectiveId: null,
      ...reserveArea(f.safeX[force], f.safeZ[force], rt.i.side[j]),
      posture: 'defend',
      fromX: f.safeX[force],
      fromZ: f.safeZ[force]
    });
  }
  // Go to an objective: defend it if the force believes it ours, else assault it.
  function orderToObjective(rt, force, j, o, wave, salvo, hold, away) {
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
      posture: owner === sideName || hold ? 'defend' : 'assault',
      ...(wave && owner !== sideName
        ? {
            wave: {
              at: wave.at,
              axis: wave.axis,
              squad: rt.ext[j],
              x: wave.x,
              z: wave.z,
              r: wave.r,
              step: wave.step,
              watch: wave.observer === rt.ext[j],
              stopped: wave.stopped != null
            }
          }
        : {}),
      ...(salvo && salvo.axis === o.id && owner !== sideName ? { salvoEnd: salvo.end } : {}),
      ...(away ? { away: 1 } : {}), // nextMove: out of the fight it is in, and there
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
     reported within 50 m of it (legacy minute or fresh observation), by confidence, and 0.5
     if it believes the enemy holds it. Two squads reporting one enemy (the
     contacts within 15 m) count him once, at the surer report. */
  function believedThreat(rt, force, o) {
    var s = flagThreat(rt, force, o),
      reps = rt.reports[force],
      seen = [];
    if (reps)
      for (var key in reps) {
        var r = reps[key];
        if (rt.flags.evidenceAge ? !contactFresh(rt, r) : !r || !r.contact || rt.t - r.t > 60) continue;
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
  // What it counts that the enemy holds an objective, with nobody reported there.
  function flagThreat(rt, force, o) {
    const owner = ownerOf(rt, force, o.id);
    return owner !== 'neutral' && owner !== sideOf(rt, force) ? 0.5 : 0;
  }
  const enemyReportedAt = (rt, force, o) => believedThreat(rt, force, o) > flagThreat(rt, force, o);
  // A squad of this force reported its attack culminated here in the last 150 s.
  function culminatedAt(rt, force, id) {
    var reps = rt.reports[force];
    if (reps)
      for (var key in reps) {
        var r = reps[key];
        // renewedAttack: the word of one squad, on its own attack, stops the others no longer than the general stops himself.
        const holds = rt.flags.renewedAttack ? AXIS_DWELL : 150;
        if (r && r.culminated && r.culminated.obj === id && rt.t - r.culminated.t < holds) return true;
      }
    return false;
  }
  /* ---- the axis ledger (axisLedger, G1: #905 8056982906 section 2; off, none of this runs) ----
     The general's account of each axis (an objective his squads assault), from his beliefs only: each
     squad's sitreps, credited to the assignment it was carrying out when it sent them and aged from then
     (G0), over the last AXIS_WINDOW s it has been on that axis: the men it has (strength x the squad's
     size), the men it lost, the ground it gained toward the objective and the share of its reports in
     contact. A report without a source time is no evidence. A report from a squad with men boarding or
     riding a truck empties its window: transport is not combat, and the first report after it dismounts
     starts a new one. An axis is judged on its squads with nearly a full window there, on reports no
     older than EVIDENCE_HOT s. Cost without progress marks it culminated for AXIS_HOLD s: under 15 m
     gained and 1.5 men lost or more, or under 5 m while in contact three reports in four (not with
     renewedAttack); within AXIS_NEAR m of the objective and still gaining it never is. After
     AXIS_HOLD s it stays culminated until the balance there changes in his favour (axisCulminated):
     time alone does not reopen it.
     A culminated axis is no option, and it justifies no destination. When the main effort's axis
     culminates the general consolidates: the main effort holds the ground it last reported. He attacks
     again only when an attack is legal and beats consolidating by PLAN_MARGIN: its first objective not
     culminated, fresh (a squad of his reported from within EYES_M of it, or a contact at it, in the
     last EVIDENCE_AGE s), reachable (within REACH_M of the squads he would move, with no other
     culminated axis across the straight way; G3 brings routes), with those squads out of contact when
     it is a new objective, and decisive (a first step of one of his plans, which all lead to the main
     objective).
     One main effort: attacking, it has EFFORT_SHARE of the squads and of the reported power he can move,
     and no squad is fed into an axis the ledger has stuck. A squad outside it assaults another objective
     only as a named support mission (Kit 8063139231, Sol 8063157550): traced with its objective, the
     focus and the main effort's share of the power, and legal only while supportLegal holds, weighed
     every cycle; a mission that ends leaves the squad consolidating, with no new one for AXIS_DWELL s,
     and a squad whose support axis culminates holds its ground AXIS_DWELL s at least, then goes on only
     to what is held or to a legal destination other than that axis. Otherwise it defends what is held
     or holds its ground. The reserve goes in only to exploit a gain or plug a collapse, on reports no
     older than EVIDENCE_HOT s. Orders stay objective, area and posture: the squads choose route, cover
     and fire. */
  var AXIS_WINDOW = 60, // s of sitreps an axis is judged on (Ivan 8051265551)
    AXIS_FULL = 50, // s of them a squad needs on an axis to be judged there
    AXIS_HOLD = 160, // s a culminated axis is no option: the census holds it 150 s from its trace, on samples 5 s apart
    AXIS_DWELL = 60, // s after the ledger broke a plan, or the general consolidated, before he can again
    AXIS_NEAR = 40, // m: an axis this near its objective and gaining is never culminated
    EYES_M = 150, // m beyond an objective's radius from which a squad's report is the general's eyes on it
    REACH_M = 300, // m: the farthest a shift sends the squads it moves (a straight line, until G3)
    ROUTE_CLEAR_M = 50, // m beyond a culminated objective's radius: a straight way this near it passes it
    HOLD_R = 25, // m: the area of a squad holding its ground
    RESUME_THREAT = 0.5, // the enemy met at a culminated axis down this much since (to none, if less), to reopen it
    RESUME_POWER = 1.25, // or the reported power of his force up this much (x)
    HIST_S = 70, // s of each squad's reports the ledger keeps, whatever it was doing
    WINDOW_LAG = 5, // s after a 30 s window ends before its reports are in (sent every 2 s, by radio)
    WINDOW_EDGE = 11, // s before a 30 s window ends: a mission opened later is judged on that window, not whole yet
    EDGE_S = 3, // s: the farthest a report may be from a window's edge to stand for the squad there
    CLEAR_GAIN = 18, // m a window must gain to be clearly going (the census's 15, and a margin)
    CLEAR_SLOW = 8, // m it must gain with no man lost (the census's 5, and a margin)
    SHARE_MARGIN = 0.05; // over EFFORT_SHARE, for the main effort's share of the power when a mission opens
  function ledgerOf(rt, force) {
    if (!rt.ledgers) rt.ledgers = [];
    if (!rt.ledgers[force])
      rt.ledgers[force] = {
        sq: Object.create(null),
        hist: Object.create(null), // squad -> its reports of the last HIST_S s, whatever it was doing (for windows)
        verdict: Object.create(null), // objective -> { t1, bad }: its last whole 30 s window judged, however old
        culm: Object.create(null),
        // axis -> the t of the culm record a consolidation reopened on (Ergo #1151). That record does not
        // culminate again: its balance flickering back is no new culmination, and a consolidation would churn on it.
        reopenedRec: Object.create(null),
        last: Object.create(null),
        stepped: Object.create(null), // contactAssault: axis -> when the assignment under way there stepped off
        freshAt: -1e9, // renewedAttack: when the last fresh squad joined him
        brokeAt: -1e9
      };
    return rt.ledgers[force];
  }
  /* Culminated by the ledger: for AXIS_HOLD s, and after that until the balance there has changed in the
     general's favour since: the enemy his squads meet there down by RESUME_THREAT (to none, when it was
     less), seen with fresh eyes, or the power of his force up by RESUME_POWER. Time alone does not reopen
     an axis. Once a consolidation has ended on that change, the record stays reopened (reopenedRec). */
  function axisCulminated(rt, force, id) {
    var L = rt.ledgers && rt.ledgers[force],
      c = L && id != null ? L.culm[id] : null;
    if (!c) return false;
    // A record a consolidation already reopened on stays reopened; only a new ledger culmination culminates again.
    if (L.reopenedRec && L.reopenedRec[id] === c.t) return false;
    const renewed = rt.t - c.t >= AXIS_DWELL && refreshed(rt, force, c);
    if (rt.t - c.t < AXIS_HOLD && !renewed) return true;
    return !reopened(rt, force, id, c);
  }
  function reopened(rt, force, id, c) {
    if (c.threat == null && !rt.flags.g55) return true;
    var o = rt.objectives.get(id),
      now = o ? opposition(rt, force, o) : null;
    return (
      (c.threat != null && now != null && now <= Math.max(0, c.threat - RESUME_THREAT) + 1e-9) ||
      enoughPower(rt, force, c, RESUME_POWER) ||
      refreshed(rt, force, c)
    );
  }
  /* renewedAttack: a fresh squad since then, and no weaker than he was, is reason enough. RESUME_POWER asked for a squad's worth
     more when he had four. Reinforced to twice that he had to wait for two or three, and with men falling on both sides all the
     time for good: every fresh squad only made good what the last one had lost. */
  const refreshed = (rt, force, c) => ledgerOf(rt, force).freshAt > c.t && enoughPower(rt, force, c, 1);

  function enoughPower(rt, force, c, factor) {
    const power = forcePower(rt, force);
    // A missing baseline cannot become zero through multiplication.
    if (rt.flags.g55 && (c.power == null || !(power > 0))) return false;
    return power >= c.power * factor - 1e-9;
  }
  /* The enemy the general believes his squads meet at an axis: the contacts in his squads' reports no
     older than EVIDENCE_AGE s, from within EYES_M of the objective or seen there, counted once each (two
     within 15 m are one) by confidence. Null when no squad of his has eyes on it: unknown is never weak. */
  function opposition(rt, force, o) {
    var reps = rt.reports[force] || {},
      seen = [],
      eyes = false,
      s = 0;
    for (var key in reps) {
      var r = reps[key];
      if (!r || !fresh(rt, r)) continue;
      var near = dist(r.x, r.z, o.x, o.z) <= o.r + EYES_M;
      if (near && contactState(rt, r) !== null) eyes = true;
      if (!contactState(rt, r) || (!near && dist(r.contact.x, r.contact.z, o.x, o.z) >= o.r + EYES_M))
        continue;
      var conf = r.contact.conf > 0 ? r.contact.conf : 0.5,
        same = -1;
      for (var q = 0; q < seen.length && same < 0; q++)
        if (dist(seen[q].x, seen[q].z, r.contact.x, r.contact.z) < 15) same = q;
      if (same < 0) seen.push({ x: r.contact.x, z: r.contact.z, conf: conf });
      else if (conf > seen[same].conf) seen[same].conf = conf;
    }
    for (var k = 0; k < seen.length; k++) s += seen[k].conf;
    return eyes ? Math.min(2.5, s) : null;
  }
  /* What reopened a culminated axis, for the trace: the same two tests as reopened(), with the report behind
     the one that holds (the freshest report with eyes on the objective; or his squads' power, and its newest
     report or a squad not yet reported). */
  function reopenEvidence(rt, force, id) {
    var c = ledgerOf(rt, force).culm[id],
      o = rt.objectives.get(id);
    if (!c || c.threat == null)
      return 'no balance on record (culminated ' + (c ? Math.round(rt.t - c.t) + ' s ago' : '') + ')';
    var op = o ? opposition(rt, force, o) : null,
      pw = forcePower(rt, force),
      reps = rt.reports[force] || {};
    if (op != null && op <= Math.max(0, c.threat - RESUME_THREAT) + 1e-9) {
      var eyes = null;
      for (var key in reps) {
        var r = reps[key];
        if (
          !r ||
          r.src == null ||
          !fresh(rt, r) ||
          contactState(rt, r) === null ||
          dist(r.x, r.z, o.x, o.z) > o.r + EYES_M
        )
          continue;
        if (!eyes || r.src > eyes.r.src) eyes = { key: key, r: r };
      }
      return (
        'the enemy met there ' +
        op.toFixed(2) +
        ' (was ' +
        c.threat.toFixed(2) +
        ')' +
        (eyes
          ? ': ' +
            eyes.key +
            ' report ' +
            Math.round(rt.t - eyes.r.src) +
            ' s old, ' +
            Math.round(dist(eyes.r.x, eyes.r.z, o.x, o.z)) +
            ' m from it, ' +
            (contactState(rt, eyes.r) ? 'a contact' : 'no contact')
          : '')
      );
    }
    if (rt.flags.g55) {
      if (pw == null || c.power == null) return 'incomplete line power';
      return 'reported line power ' + pw.toFixed(1) + ' (was ' + c.power.toFixed(1) + ')';
    }
    var kids = livingChildren(rt, force),
      newest = null,
      unreported = null;
    for (var k = 0; k < kids.length; k++) {
      var rr = reps[rt.ext[kids[k]]];
      if (!rr) unreported = rt.ext[kids[k]];
      else if (rr.src != null && (!newest || rr.src > newest.r.src)) newest = { key: rt.ext[kids[k]], r: rr };
    }
    return (
      'his power ' +
      pw.toFixed(1) +
      ' (was ' +
      c.power.toFixed(1) +
      ')' +
      (unreported
        ? ': ' + unreported + ' joined, not reported yet'
        : newest
          ? ': newest report ' + newest.key + ' ' + Math.round(rt.t - newest.r.src) + ' s old'
          : '')
    );
  }
  /* The men the general believes a squad has: its last sitrep's strength x the size it gave with it (the sitrep's
     own denominator, axisLedger), a squad's establishment (SQUAD_MEN) for a sitrep that gives none, and full
     strength before its first. Never the men the runtime has it hold when he reads it: a man moved to another
     squad since is known only when a report says so (#905 8075051630). */
  var SQUAD_MEN = 8; // a squad's establishment (the world's perSquad by default), for a report that gives no size
  function believedMen(r) {
    return (r && r.strength != null ? r.strength : 1) * (r && r.size > 0 ? r.size : SQUAD_MEN);
  }
  // The reported combat power of the force's squads: the men each is believed to have (believedMen).
  function forcePower(rt, force) {
    if (rt.flags.g55) {
      const plan = rt.plans?.[force];
      return powerPicture(
        rt,
        force,
        livingChildren(rt, force),
        plan,
        plan?.reserve ?? reserveOf(rt, force),
        plan?.reserveOut
      ).denominator;
    }
    var reps = rt.reports[force] || {},
      kids = livingChildren(rt, force),
      p = 0;
    for (var k = 0; k < kids.length; k++) p += believedMen(reps[rt.ext[kids[k]]]);
    return p;
  }
  // Culminated by the ledger, or by a squad's own estimate in the last 150 s.
  function culminatedAny(rt, force, id) {
    return culminatedAt(rt, force, id) || axisCulminated(rt, force, id);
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
      near = Infinity,
      measuredNear = Infinity;
    for (var key in L.sq) {
      var list = L.sq[key],
        last = list.length ? list[list.length - 1] : null;
      if (!last || last.obj !== o.id || rt.t - last.t > EVIDENCE_HOT) continue;
      var first = last,
        n = 0,
        c = 0,
        // contactAssault: waiting at the line in sight of the enemy is not an attack that gains no ground.
        off = L.stepped[o.id] >= last.epoch && last.t >= L.stepped[o.id] ? L.stepped[o.id] : -Infinity;
      for (
        var k = list.length - 1;
        k >= 0 &&
        list[k].obj === o.id &&
        list[k].epoch === last.epoch &&
        list[k].t >= off &&
        rt.t - list[k].t <= AXIS_WINDOW;
        k--
      ) {
        first = list[k];
        n++;
        // Historical contact share uses observations valid at that sample.
        // Current pressure also requires a hot observation on this axis.
        if (historyContact(rt, list[k], false, list[k].t)) c++;
      }
      // A fresh fix belongs in the brief immediately. For the exception,
      // require the same continuous history used to measure ground and cost.
      const range = dist(last.x, last.z, o.x, o.z);
      near = Math.min(near, range);
      if (last.t - first.t < AXIS_FULL) continue;
      if (rt.flags.measuredProximity) measuredNear = Math.min(measuredNear, range);
      judged++;
      men += last.men;
      cost += Math.max(0, first.men - last.men);
      gain += (dist(first.x, first.z, o.x, o.z) - dist(last.x, last.z, o.x, o.z)) * Math.max(0.5, last.men);
      if (!rt.flags.evidenceAge || historyContact(rt, last, true)) inC += c / n;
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
      ...(rt.flags.measuredProximity ? { measuredNear: +measuredNear.toFixed(0) } : {}),
      momentum: +(cost / Math.max(1, ground)).toFixed(2)
    };
  }
  /* clearObjective: the fight on an objective that is not his yet, or null while no hot report puts a squad assaulting it
     there. Such a squad has no more ground to gain, and the enemy all round it is the enemy it came for, so neither says
     that the attack has failed. What it costs does: the men of the squads on that axis, down by LOSING in 30 s, which is
     when one squad is losing men (distressOf). */
  function closeFight(rt, force, o) {
    if (!rt.flags.clearObjective) return null;
    let there = false,
      men = 0,
      before = 0;
    for (const list of Object.values(ledgerOf(rt, force).sq)) {
      const last = list[list.length - 1];
      if (!last || last.obj !== o.id || rt.t - last.t > EVIDENCE_HOT) continue;
      there ||= dist(last.x, last.z, o.x, o.z) <= o.r;
      men += last.men;
      before += list.find(e => e.obj === o.id && last.t - e.t <= 32).men;
    }
    return there ? { men, before, lost: men < before && before - men >= LOSING * before } : null;
  }
  // His attack is in that fight, and it is not lost.
  function onGoal(rt, force, P) {
    const o = P.steps.length && !P.consolidate && P.focus ? rt.objectives.get(P.focus) : null;
    return !!o && closeFight(rt, force, o)?.lost === false;
  }
  // The balance there now, against which the axis reopens: the enemy his squads met, and his power.
  function balanceAt(rt, force, o) {
    return {
      threat: opposition(rt, force, o) != null ? opposition(rt, force, o) : believedThreat(rt, force, o),
      power: forcePower(rt, force)
    };
  }
  // Each cycle: the sitreps into the ledger, then each axis assaulted judged.
  function ledgerUpdate(rt, force) {
    var L = ledgerOf(rt, force),
      reps = rt.reports[force] || {},
      kids = livingChildren(rt, force),
      mine = sideOf(rt, force);
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k],
        key = rt.ext[j],
        r = reps[key],
        // The assignment the squad was carrying out when it sent the report; none without a source time.
        a = reportAssignment(r);
      if (!a || (rt.flags.evidenceAge && !fresh(rt, r))) continue;
      var contact = contactState(rt, r);
      var hist = L.hist[key] || (L.hist[key] = []),
        hp = hist.length ? hist[hist.length - 1] : null;
      if (!hp || hp.t < r.src) {
        hist.push({
          t: r.src,
          men: believedMen(r),
          x: r.x,
          z: r.z,
          contact: contact,
          obj: a.objective,
          posture: r.posture,
          // what a distress is read from (G2): its strength, stress and contact, as reported
          str: r.strength || 0,
          stress: r.stress || 0,
          // Keep raw coordinates for route vetoes. Distress still requires historyContact.
          cx: r.contact ? r.contact.x : null,
          cz: r.contact ? r.contact.z : null
        });
        if (rt.flags.evidenceAge && contact) hist[hist.length - 1].seen = r.contact.observedAt;
        if (rt.flags.logisticsEstimates && r.assignmentConfirmed && r.transit === 0 && !r.contact)
          hist[hist.length - 1].pickupOrder = r.assignedAt;
        while (hist.length && rt.t - hist[0].t > HIST_S) hist.shift();
      }
      var list = L.sq[key] || (L.sq[key] = []),
        prev = list.length ? list[list.length - 1] : null;
      if (prev && prev.t >= r.src) continue;
      // On a truck, or not assaulting (defending, holding its ground): no axis window runs.
      if (r.transit > 0 || r.posture !== 'assault') {
        L.sq[key] = [];
        continue;
      }
      list.push({
        t: r.src,
        men: believedMen(r),
        ...(rt.flags.strongpointCosts
          ? {
              countReported:
                Number.isSafeInteger(r.size) &&
                r.size > 0 &&
                Number.isFinite(r.strength) &&
                r.strength >= 0 &&
                r.strength <= 1
            }
          : {}),
        x: r.x,
        z: r.z,
        contact: contact,
        obj: a.objective,
        epoch: a.epoch
      });
      if (rt.flags.evidenceAge && contact) list[list.length - 1].seen = r.contact.observedAt;
      while (list.length && rt.t - list[0].t > AXIS_WINDOW) list.shift();
    }
    // Each axis's last whole 30 s window aligned to 0, 30, 60 s, its reports in: stuck (stalled or bleeding) or not.
    var a1 = Math.floor((rt.t - WINDOW_LAG) / 30) * 30;
    if (a1 >= 30)
      for (var v = 0, vo = objectiveList(rt); v < vo.length; v++) {
        var was = L.verdict[vo[v].id];
        if (was && was.t1 >= a1) continue;
        var jw = axisWindow(rt, force, vo[v].id, a1 - 30, a1);
        if (jw.n) L.verdict[vo[v].id] = { t1: a1, bad: jw.bad };
      }
    L.last = Object.create(null);
    var objs = objectiveList(rt);
    for (var q = 0; q < objs.length; q++) {
      var o = objs[q];
      if (ownerOf(rt, force, o.id) === mine) continue;
      var st = axisStats(rt, force, o);
      if (st) L.last[o.id] = st;
      const fight = closeFight(rt, force, o);
      if (fight) {
        if (fight.lost && !axisCulminated(rt, force, o.id) && !joining(rt, force, o.id)) {
          L.culm[o.id] = {
            t: rt.t,
            cost: fight.before - fight.men,
            ground: 0,
            contact: 1,
            men: fight.men,
            ...balanceAt(rt, force, o)
          };
          rt.trace(
            force,
            'axis',
            'culminated at ' +
              o.id +
              ': ' +
              (fight.before - fight.men).toFixed(1) +
              ' of ' +
              fight.before.toFixed(1) +
              ' men in 30 s, on the objective'
          );
        }
        continue;
      }
      if (!st || joining(rt, force, o.id)) continue;
      const witness = rt.flags.measuredProximity ? st.measuredNear : st.near;
      /* renewedAttack: an attack that has lost nobody has not failed, however slowly it gains ground. Its squads look for a flank
         when nobody shoots, and to call them off left them standing where they were, in contact, for a minute or more. */
      const stalled = !rt.flags.renewedAttack && st.ground < 5 && st.contact >= 0.75;
      // frontLine: with most of his men in it, an attack loses more of them before it has failed. 1.5 is the same share of 20 men.
      const dear = rt.plans?.[force]?.line ? Math.max(1.5, (LOSING / 2) * (st.men + st.cost)) : 1.5;
      var stuck = st.ground < 15 && (st.cost >= dear || stalled);
      if (
        !axisCulminated(rt, force, o.id) &&
        st.age <= EVIDENCE_HOT &&
        st.contact >= 0.5 &&
        stuck &&
        !(witness <= AXIS_NEAR && st.ground >= 5)
      ) {
        L.culm[o.id] = {
          t: rt.t,
          cost: st.cost,
          ground: st.ground,
          contact: st.contact,
          men: st.men,
          ...balanceAt(rt, force, o)
        };
        rt.trace(
          force,
          'axis',
          'culminated at ' + o.id + ': ' + st.cost + ' men for ' + st.ground + ' m in ' + AXIS_WINDOW + ' s',
          st.momentum
        );
      }
    }
  }
  /* How old the general's freshest look at an objective is (by when the report was sent): a report of a
     squad of his within EYES_M of it, or one with a contact at it. Infinity: he has not seen it. */
  function eyesTime(rt, r, o) {
    if (!r || r.src == null || (rt.flags.evidenceAge && !fresh(rt, r))) return null;
    if (dist(r.x, r.z, o.x, o.z) <= o.r + EYES_M) return r.src;
    if (contactState(rt, r) && dist(r.contact.x, r.contact.z, o.x, o.z) < o.r + 50)
      return rt.flags.evidenceAge ? r.contact.observedAt : r.src;
    return null;
  }
  function eyesOn(rt, force, o) {
    var reps = rt.reports[force] || {},
      best = Infinity;
    for (var key in reps) {
      var r = reps[key];
      var at = eyesTime(rt, r, o);
      if (at != null) best = Math.min(best, rt.t - at);
    }
    return best;
  }
  // Seek a missing comparison, never a free opening survey. Only use
  // the ranked first steps and this HQ's own reported picture.
  function reconNeed(rt, force) {
    const plan = rt.plans?.[force];
    if (!rt.flags.airRecon || !plan || rt.reports.recon) return null;
    const reports = Object.values(rt.reports[force] || {});
    let known = false,
      missing = null;
    for (const row of plan.considered) {
      const id = row.steps[0];
      const o = rt.objectives.get(id);
      if (!o || ownerOf(rt, force, id) === sideOf(rt, force)) continue;
      if (eyesOn(rt, force, o) <= EVIDENCE_AGE) {
        // Distant status reports during the opening march do not justify a purchase.
        known ||=
          opposition(rt, force, o) > 0 ||
          reports.some(r => r && fresh(rt, r) && dist(r.x, r.z, o.x, o.z) <= o.r);
      } else if (missing == null && row.legal !== false) missing = id;
    }
    return known ? missing : null;
  }
  function reconReading(rt, force) {
    const r = rt.flags.airRecon && rt.reports.recon;
    if (!r) return null;
    const o = rt.objectives.get(r.axis);
    if (!o || eyesOn(rt, force, o) <= EVIDENCE_AGE) return null;
    if (rt.objBelief[force]?.[r.axis]?.t >= r.observedAt) return null;
    return r;
  }
  // Where the force believes a group of its squads is: the mean of their reported places (the HQ for none).
  function meanPos(rt, force, list) {
    var x = 0,
      z = 0,
      n = 0;
    for (var k = 0; k < list.length; k++) {
      if (!rt.i.alive[list[k]]) continue;
      var gp = groupPos(rt, list[k]);
      x += gp.x;
      z += gp.z;
      n++;
    }
    return n ? { x: x / n, z: z / n } : { x: rt.f.safeX[force], z: rt.f.safeZ[force] };
  }
  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax,
      dz = bz - az,
      l2 = dx * dx + dz * dz,
      u = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
    return dist(px, pz, ax + u * dx, az + u * dz);
  }
  /* Whether the general may shift his weight to objective D, the squads he would move (`movers`) being at
     `from` and coming off `source`: not culminated (the source itself only once it has reopened), fresh,
     reachable, and for another objective with the movers free to go. Decisive holds for every first step
     of his plans; the margin over consolidating is weighed by the caller. */
  function destination(rt, force, D, from, source, movers) {
    if (culminatedAny(rt, force, D.id)) return { ok: false, why: D.id + ' culminated' };
    var seen = eyesOn(rt, force, D);
    if (!(seen <= EVIDENCE_AGE))
      return {
        ok: false,
        why: D.id + (seen === Infinity ? ' not seen' : ' seen ' + Math.round(seen) + ' s ago')
      };
    if (D.id !== source)
      /* Another objective: the squads he would move must be free to go, every one of them with a report
         under EVIDENCE_HOT s and no contact in it. A squad in a fight does not leave it on an order (a
         pull-back is G2b's), and unknown is never free. */
      for (var q = 0; q < movers.length; q++) {
        var r = (rt.reports[force] || {})[rt.ext[movers[q]]];
        if (!rt.i.alive[movers[q]]) continue;
        if (!fresh(rt, r, true) || contactState(rt, r, true) !== false)
          return { ok: false, why: D.id + ': ' + rt.ext[movers[q]] + ' in contact' };
      }
    var d = dist(from.x, from.z, D.x, D.z);
    if (d > REACH_M) return { ok: false, why: D.id + ' ' + Math.round(d) + ' m away' };
    var objs = objectiveList(rt);
    for (var k = 0; k < objs.length; k++) {
      var c = objs[k];
      if (c === D || c.id === source || !culminatedAny(rt, force, c.id)) continue;
      if (dist(from.x, from.z, c.x, c.z) < c.r + ROUTE_CLEAR_M) continue; // already there: not across the way
      if (segDist(c.x, c.z, from.x, from.z, D.x, D.z) < c.r + ROUTE_CLEAR_M)
        return { ok: false, why: D.id + ' past ' + c.id + ' (culminated)' };
    }
    return { ok: true, why: D.id + ' seen ' + Math.round(seen) + ' s ago, ' + Math.round(d) + ' m' };
  }
  // Only a change of main effort. The prior destination checks still
  // own contact, report freshness, reach and the other culmination vetoes.
  function shiftDestination(rt, force, old, entry, from, source, movers, proposed) {
    var axis = entry.steps[0];
    var check = destination(rt, force, rt.objectives.get(axis), from, source, movers);
    if (!check.ok || !rt.flags.shiftAccess || axis === source) return check;
    if (old.consolidate && rt.t - old.consolidatedAt < AXIS_DWELL)
      return { ok: false, why: axis + ': still consolidating' };
    // Changing focus can draw in a nearer squad outside the old effort.
    // Preview the same fill on a disposable list. No assignments or orders.
    var proposal =
      proposed ||
      Object.assign({}, old, {
        focus: axis,
        steps: entry.steps,
        consolidate: null,
        effort: []
      });
    if (!proposed) fillEffort(rt, force, proposal, true);
    if (!proposal.effort.length) return { ok: false, why: axis + ': no available effort' };
    var group = movers.filter(j => rt.i.alive[j]);
    for (var j of proposal.effort) {
      if (group.includes(j)) continue;
      var report = rt.reports[force][rt.ext[j]];
      if (!fresh(rt, report, true) || contactState(rt, report, true) !== false)
        return { ok: false, why: axis + ': no clear report for ' + rt.ext[j] };
      group.push(j);
    }
    var keys = group.map(j => rt.ext[j]);
    var proof = rt.reports.shiftAccess && rt.reports.shiftAccess(axis, keys);
    entry.passage = proof || { access: 'unknown', reason: 'no foot reports' };
    entry.passage.movers = keys;
    if (entry.passage.access !== 'reported-passable')
      return { ok: false, why: axis + ': foot access ' + entry.passage.reason };
    return check;
  }

  // A tie-break only, after legality and the margin over consolidation.
  // Exposure to different reported points is not comparable.
  function saferShift(a, b) {
    var x = a.passage,
      y = b.passage;
    return !!(
      x &&
      y &&
      x.origin === y.origin &&
      x.reference &&
      y.reference &&
      x.reference.x === y.reference.x &&
      x.reference.z === y.reference.z &&
      x.travelSeconds <= y.travelSeconds &&
      x.exposedSeconds < y.exposedSeconds
    );
  }

  /* The plans the general may commit with the ledger on (G1). A plan whose first step is culminated is no
     option. Moving weight off a culminated axis (the source), consolidating is one, and a shift is one
     only to a destination that passes destination() and scores PLAN_MARGIN over consolidating. Marks
     each entry legal or why not; returns the source and the consolidating entry. */
  function axisChoice(rt, force, old, scored, avail, proposals) {
    // The source: the axis consolidated on (until an attack beats consolidating), or the focus just culminated.
    var source =
        old &&
        old.consolidate &&
        (axisCulminated(rt, force, old.consolidate) ||
          (rt.flags.shiftAccess && culminatedAt(rt, force, old.consolidate)))
          ? old.consolidate
          : old && old.steps.length && old.focus && culminatedAny(rt, force, old.focus)
            ? old.focus
            : null,
      holding = [];
    var onMissions = 0;
    if (old && old.consolidate && old.holdAt)
      for (var h in old.holdAt) {
        // G2: a squad on a distress mission is not one the consolidation would move
        if (g2On(rt) && onMission(rt, old, +h)) onMissions++;
        else holding.push(+h);
      }
    var noMovers = g2On(rt) && onMissions > 0 && !holding.length;
    // The axis the main effort is attacking and has not taken, when not consolidating.
    var attacking =
        !source && old && old.steps.length && old.focus && ownerOf(rt, force, old.focus) !== sideOf(rt, force)
          ? old.focus
          : null,
      movers = holding.length ? holding : old && old.effort.length ? old.effort : avail,
      from = proposals ? null : meanPos(rt, force, movers),
      hold = null,
      ruled = false;
    for (var k = 0; k < scored.length; k++) {
      var e = scored[k];
      e.raw = +(e.kept ? e.score - PLAN_MARGIN : e.score).toFixed(3);
      if (!e.steps.length) {
        hold = e;
        continue;
      }
      if (culminatedAny(rt, force, e.steps[0])) {
        e.legal = false;
        e.whyNot = e.steps[0] + ' culminated';
        ruled = true;
        continue;
      }
      // The same proposal owns the origin, passage proof and eventual orders.
      const proposed = proposals?.get(e.steps[0]);
      const group = proposed ? proposed.effort : movers;
      if (proposed && (!group.length || rt.t - old.consolidatedAt < AXIS_DWELL)) {
        e.legal = false;
        e.whyNot = e.steps[0] + (group.length ? ': still consolidating' : ': no clear effort');
        ruled = true;
        continue;
      }
      const origin = proposed ? meanPos(rt, force, group) : from;
      if (source && noMovers && !proposed) {
        e.legal = false;
        e.whyNot = e.steps[0] + ': its squads are on distress missions';
        continue;
      }
      if (source) {
        var dd = shiftDestination(rt, force, old, e, origin, source, group, proposed);
        e.legal = dd.ok;
        e[dd.ok ? 'dest' : 'whyNot'] = dd.why;
        continue;
      }
      /* Not off a culminated axis, but off one he is attacking and has not taken: moving the main effort
         elsewhere is a shift too, legal only to a destination that passes the same test (no margin: staying
         on the axis is the alternative, not consolidating). */
      // Re-briefs can also arrive on reinforcement or reopening. Going back
      // to the same axis is unchanged, switching away still requires proof.
      var priorAxis = attacking || (rt.flags.shiftAccess && old && old.consolidate);
      if (priorAxis && e.steps[0] !== priorAxis) {
        var ds = shiftDestination(rt, force, old, e, origin, priorAxis, group, proposed);
        if (!ds.ok) {
          e.legal = false;
          e.whyNot = ds.why;
          ruled = true;
          continue;
        }
        e.dest = ds.why;
      }
      e.legal = true;
    }
    var attack = false;
    for (var a = 0; a < scored.length; a++) if (scored[a].steps.length && scored[a].legal) attack = true;
    if (!source && !ruled) return { source: null, consolidate: null, attacking: attacking };
    // Not off a culminated axis: holding is an option only when no attack is left (no plan without a main effort).
    if (!source && attack) return { source: null, consolidate: null, attacking: attacking };
    if (!hold) {
      var r = scorePlan(rt, force, { steps: [] }, avail),
        kept = !!(old && !old.steps.length);
      hold = {
        id: 'hold',
        steps: [],
        score: +(r.score + (kept ? PLAN_MARGIN : 0)).toFixed(3),
        raw: +r.score.toFixed(3),
        terms: r.terms,
        kept: kept
      };
      scored.push(hold);
    }
    hold.legal = true;
    if (source) {
      hold.id = 'consolidate';
      hold.consolidate = source;
      for (var q = 0; q < scored.length; q++) {
        var s = scored[q];
        if (s === hold || !s.legal) continue;
        if (s.raw < hold.raw + PLAN_MARGIN - 1e-9) {
          s.legal = false;
          s.whyNot = s.steps[0] + ' ' + s.raw.toFixed(2) + ' short of consolidating ' + hold.raw.toFixed(2);
        }
      }
    }
    return { source: source, consolidate: hold, attacking: attacking };
  }
  // Consolidating: the first step of a shift that is legal now, or null (commitPlan makes the choice).
  function legalShift(rt, force, P, pending) {
    var kids = livingChildren(rt, force),
      avail = [];
    for (var k = 0; k < kids.length; k++) if (P.reserveOut || kids[k] !== P.reserve) avail.push(kids[k]);
    var options = planOptions(rt, force),
      scored = [];
    const picture = rt.flags.courseChoice ? powerPicture(rt, force, kids, P, P.reserve, P.reserveOut) : null;
    const proposals = departureProposals(rt, force, P, options, picture);
    for (var q = 0; q < options.length; q++) {
      var r = scorePlan(rt, force, options[q], proposals?.get(options[q].steps[0])?.effort || avail),
        kept = !options[q].steps.length;
      scored.push({
        id: options[q].id,
        steps: options[q].steps,
        score: +(r.score + (kept ? PLAN_MARGIN : 0)).toFixed(3),
        terms: r.terms,
        kept: kept
      });
    }
    var axis = axisChoice(rt, force, P, scored, avail, proposals);
    if (rt.flags.courseChoice) {
      // The existing rebrief trigger must test the same evidence as the
      // commitment. Otherwise a vetoed course wakes the arbiter every cycle.
      const best = scored.filter(e => e.legal !== false).sort((a, b) => b.score - a.score)[0];
      if (!best) return null;
      const decision = chooseCourse(
        rt,
        force,
        P,
        best,
        scored,
        axis,
        avail,
        picture,
        'consider reopening',
        proposals
      );
      // Record the gate the ordinary arbiter reached, including reviews
      // that did not change the plan. The brief never reads physical hits.
      const mission = rt.flags.recoveryBarrage && rt.ledgers?.[force]?.barrage;
      if (mission && mission.regroup === P.consolidatedAt && rt.t > mission.end) {
        const row = decision.course.candidates.find(r => r.axis === mission.axis && r.members);
        const reason = row ? row.veto || 'eligible' : 'no longer an attack option';
        if (mission.review?.reason !== reason) mission.review = { at: rt.t, reason };
      }
      if (pending && !P.probe && !decision.best.steps.length)
        pending.offer = selectProbe(rt, force, P, scored, decision, picture, proposals);
      return decision.best.steps[0] || null;
    }
    if (!axis.source) return null;
    for (var s = 0; s < scored.length; s++)
      if (scored[s] !== axis.consolidate && scored[s].legal) return scored[s].steps[0];
    return null;
  }
  /* The enemy the force believes at an objective on fresh reports only (by when they were sent, under
     EVIDENCE_HOT s): what a plug rests on. */
  function hotThreat(rt, force, o) {
    var reps = rt.reports[force],
      seen = [],
      s = 0;
    if (reps)
      for (var key in reps) {
        var r = reps[key];
        if (!r || !contactState(rt, r, true) || !fresh(rt, r, true)) continue;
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
  // A squad holds the ground it reported when told to (kept while it holds, so the order does not wander).
  function holdGround(rt, force, P, j) {
    var at = P.holdAt[j] || (P.holdAt[j] = groupPos(rt, j));
    sendOrder(rt, force, j, {
      objectiveId: null,
      x: at.x,
      z: at.z,
      r: HOLD_R,
      posture: 'defend',
      fromX: at.x,
      fromZ: at.z,
      rallyX: rt.f.safeX[force],
      rallyZ: rt.f.safeZ[force]
    });
    P.sent[j] = null;
  }
  /* ---- distress missions (defendObserve G2a, pullBackObserve G2b; #905 8068574905; with axisLedger) ----
     A squad of his in distress, read from his beliefs alone (its last report no older than EVIDENCE_HOT
     s, the 30 s of reports before it, and the contacts his squads report): pinned, overrun or surrounded,
     the census's definitions (distressOf). It is given a mission, intent, area and expiry only, protected
     from ordinary reallocation for PROTECT_S s, and the squad carries it out its own way (squad tactics:
     observe). The courses, in Sol's order of legality (8056982906, distress doctrine):
       defendObserve   the default: the failing assault stops, and the squad observes from an area set
                       back to OBS_STANDOFF m from its contact (from where it is, if it is that far already,
                       or if the way back is not clear of known contacts).
       pullBackObserve (G2b) when it is overrun, surrounded or losing men, and he knows a safer area and a
                       clear way to it (saferArea): PULL_M m back toward his HQ, away from its contact, the
                       way past its first 30 m and the area itself clear of every contact his squads report,
                       and the census's route out: the whole line to the HQ clear of them past 30 m.
       defendInPlace   (G2b) when it is overrun or surrounded, assaulting, and he knows no safer area: a
                       changed order, posture defend where it is, until the expiry, replacing the assault; the
                       squad holds there, in cover (squad tactics: observe). A squad holding or defending already
                       is given none (the same order renamed).
     The trace of each mission ends ', until <N> s (ends at <T> s)': N the seconds it is protected (#1152).
     No helper, reserve or motorized relief (G2c). Two squads in distress on one axis culminate it, which
     hands the decision back to the arbiter (the ledger). A squad on a mission is not in the main effort,
     not a support squad and not one of the squads a consolidation would move (axisChoice); when its
     mission ends it holds the ground it then reports, so the general reassesses on changed beliefs. */
  var PROTECT_S = 60, // s a distress mission is protected from ordinary reallocation
    OBS_STANDOFF = 50, // m from its contact a squad in distress observes from
    OBS_R = 20, // m: the radius of a mission's area
    PULL_M = 60, // m back toward the HQ a pull-back goes (or to the HQ, if nearer)
    WAY_CLEAR = 40, // m: a way out passes no known contact this near it, past its first 30 m
    AREA_CLEAR = 50, // m: a safer area has no known contact this near it
    LOSING = 0.15, // strength lost over 30 s: losing men (and, near its contact, overrun)
    SURROUND_ARC = 210, // degrees of contacts around a squad: surrounded
    EYES_AREA = 100, // m beyond an eyes target's radius: the ring its observation area is on (his eyes reach 150)
    EYES_R = 30, // m: the radius of an eyes mission's area
    EYES_REACH = 250, // m: the farthest off an eyes area may be from the squad
    EYES_S = 120; // s an eyes mission is protected (it has farther to go)
  var MISSION_ROLE = {
    defendObserve: 'observe',
    pullBackObserve: 'pull back',
    defendInPlace: 'defend in place',
    reliefObserve: 'relief',
    reinforceObserve: 'reinforce',
    boundedProbe: 'observe waypoint'
  };
  function g2On(rt) {
    return !!(rt.flags.axisLedger && (rt.flags.defendObserve || rt.flags.pullBackObserve));
  }
  function onMission(rt, P, j) {
    var m = P.g2 && P.g2[j];
    return !!(m && rt.t < m.until);
  }
  // The contacts his squads report (no older than EVIDENCE_AGE s by when they were sent), one within 15 m.
  function knownContacts(rt, force) {
    var reps = rt.reports[force] || {},
      out = [];
    for (var key in reps) {
      var r = reps[key];
      if (!r || !contactState(rt, r) || !fresh(rt, r)) continue;
      var same = false;
      for (var q = 0; q < out.length && !same; q++)
        if (dist(out[q].x, out[q].z, r.contact.x, r.contact.z) < 15) same = true;
      if (!same) out.push({ x: r.contact.x, z: r.contact.z });
    }
    return out;
  }
  /* A squad in distress, or null: its last report no older than EVIDENCE_HOT s and in contact, and over the
     30 s of reports before it: pinned (assaulting, short of its objective, under 5 m moved, stress 0.4 or
     more), overrun (its contact within 30 m, strength 0.6 or less and down LOSING) or surrounded (three
     contacts or more within 60 m of it spanning SURROUND_ARC degrees). */
  function distressOf(rt, force, j, cs) {
    var h = ledgerOf(rt, force).hist[rt.ext[j]];
    if (!h || !h.length) return null;
    var s = h[h.length - 1];
    if (rt.t - s.t > EVIDENCE_HOT || !historyContact(rt, s, true) || s.cx == null) return null;
    var s0 = null;
    for (var k = h.length - 1; k >= 0 && s.t - h[k].t <= 32; k--) s0 = h[k];
    if (!s0 || s.t - s0.t < 25) return null;
    var o = rt.orders[j],
      ob = o && o.objectiveId ? rt.objectives.get(o.objectiveId) : null,
      moved = dist(s.x, s.z, s0.x, s0.z),
      assaulting = !!(o && o.posture === 'assault' && ob);
    var pinned = assaulting && dist(s.x, s.z, ob.x, ob.z) > ob.r + 10 && moved < 5 && s.stress >= 0.4;
    var losing = s0.str - s.str >= LOSING;
    var overrun = dist(s.x, s.z, s.cx, s.cz) <= 30 && s.str <= 0.6 && losing;
    var near = [];
    for (var q = 0; q < cs.length; q++) {
      if (dist(cs[q].x, cs[q].z, s.x, s.z) > 60) continue;
      near.push(Math.atan2(cs[q].z - s.z, cs[q].x - s.x));
    }
    var surrounded = false;
    // clearObjective: not on the objective it is taking, where the enemy is.
    if (near.length >= 3 && !(rt.flags.clearObjective && assaulting && dist(s.x, s.z, ob.x, ob.z) <= ob.r)) {
      near.sort(function (a, b) {
        return a - b;
      });
      var gap = 0;
      for (var g = 0; g < near.length; g++)
        gap = Math.max(gap, (g + 1 < near.length ? near[g + 1] : near[0] + 2 * Math.PI) - near[g]);
      surrounded = ((2 * Math.PI - gap) * 180) / Math.PI >= SURROUND_ARC;
    }
    var kind = overrun ? 'overrun' : surrounded ? 'surrounded' : pinned ? 'pinned' : null;
    if (!kind) return null;
    return {
      kind: kind,
      x: s.x,
      z: s.z,
      cx: s.cx,
      cz: s.cz,
      losing: losing,
      axis: assaulting ? ob.id : null,
      why:
        'report ' +
        Math.round(rt.t - s.t) +
        ' s old, contact ' +
        Math.round(dist(s.x, s.z, s.cx, s.cz)) +
        ' m, moved ' +
        Math.round(moved) +
        ' m in ' +
        Math.round(s.t - s0.t) +
        ' s, strength ' +
        s0.str.toFixed(2) +
        ' to ' +
        s.str.toFixed(2) +
        ', stress ' +
        s.stress.toFixed(2) +
        (near.length >= 3 ? ', ' + near.length + ' contacts within 60 m' : '')
    };
  }
  /* consolidationHold (Sol 8069779380, (b)): a squad holding ground for a consolidation that, on a report no
     older than EVIDENCE_HOT s sent after the consolidation began, holds (posture defend) and is still in
     contact. A trigger of its own, once a squad a consolidation, counted apart from pinned, overrun and
     surrounded. It opens the course scoring only: observing is the default, and a pull-back still needs a
     safer area and evidence that preservation is at stake (the squad losing men). */
  function consolidationHold(rt, force, P, j) {
    if (!P.consolidate || !P.holdAt || !P.holdAt[j]) return null;
    if (P.g2log && P.g2log[j] >= P.consolidatedAt) return null;
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (
      !r ||
      !fresh(rt, r, true) ||
      r.src <= P.consolidatedAt ||
      r.posture !== 'defend' ||
      !contactState(rt, r, true) ||
      (rt.flags.evidenceAge && r.contact.observedAt <= P.consolidatedAt)
    )
      return null;
    var h = ledgerOf(rt, force).hist[rt.ext[j]],
      s = h && h.length ? h[h.length - 1] : null,
      s0 = null;
    if (s) for (var k = h.length - 1; k >= 0 && s.t - h[k].t <= 32; k--) s0 = h[k];
    return {
      kind: 'consolidationHold',
      x: r.x,
      z: r.z,
      cx: r.contact.x,
      cz: r.contact.z,
      losing: !!(s && s0 && s.t - s0.t >= 25 && s0.str - s.str >= LOSING),
      axis: null,
      why:
        'holding for the consolidation at ' +
        P.consolidate +
        ' in contact, report ' +
        Math.round(rt.t - r.src) +
        ' s old, contact ' +
        Math.round(dist(r.x, r.z, r.contact.x, r.contact.z)) +
        ' m'
    };
  }
  // Whether a straight way from (ax, az) to (bx, bz) passes, past its first `skip` m, within `clear` m of a contact.
  function wayBlocked(ax, az, bx, bz, cs, skip, clear) {
    var vx = bx - ax,
      vz = bz - az,
      l2 = vx * vx + vz * vz,
      len = Math.sqrt(l2) || 1;
    for (var c = 0; c < cs.length; c++) {
      var u = l2 ? ((cs[c].x - ax) * vx + (cs[c].z - az) * vz) / l2 : 0;
      u = Math.max(Math.min(1, skip / len), Math.min(1, u));
      if (dist(cs[c].x, cs[c].z, ax + u * vx, az + u * vz) < clear) return true;
    }
    return false;
  }
  /* Veto only. Keep the wider receipt and history windows so a warning
     held at the last 5 s sample can still block the line to HQ. These
     coordinates never count as current contact or evidence to withdraw. */
  function routeContacts(rt, force) {
    var reps = (rt.reports.routeWarnings && rt.reports.routeWarnings[force]) || rt.reports[force] || {},
      hist = ledgerOf(rt, force).hist,
      out = [];
    for (var key in reps) {
      var r = reps[key];
      if (r && r.contact && (fresh(rt, r) || (r.t <= rt.t && rt.t - r.t <= EVIDENCE_AGE + 5)))
        out.push({ x: r.contact.x, z: r.contact.z });
    }
    for (var sq in hist)
      for (var k = hist[sq].length - 1; k >= 0 && rt.t - hist[sq][k].t <= EVIDENCE_AGE + 10; k--)
        if (hist[sq][k].cx != null) out.push({ x: hist[sq][k].cx, z: hist[sq][k].cz });
    return out;
  }
  /* Whether every contact the squad reported in the last 7 s (the one the census may hold for it at its sample
     before now) lies more than 90 degrees off the way to the HQ. */
  function awayFromContacts(rt, force, j, x, z, hx, hz) {
    var h = ledgerOf(rt, force).hist[rt.ext[j]] || [],
      toS = Math.atan2(hz - z, hx - x);
    for (var k = h.length - 1; k >= 0 && rt.t - h[k].t <= 7; k--) {
      if (h[k].cx == null) continue;
      var a = Math.abs(toS - Math.atan2(h[k].cz - z, h[k].cx - x));
      if (a > Math.PI) a = 2 * Math.PI - a;
      if (a <= Math.PI / 2) return false;
    }
    return true;
  }
  /* A safer area he knows the way to, or why not: PULL_M m back toward his HQ (the HQ, if nearer), away from
     the squad's contact, the way past its first 30 m clear of every contact his squads report by WAY_CLEAR
     m, and the area by AREA_CLEAR m. And the census's route out (#905 8053488148; row 15 of Sol 8068574905),
     on the wider evidence a blocking test takes (routeContacts, awayFromContacts): the way to the HQ more than
     90 degrees off every contact the squad reported in the last 7 s, and the whole line to the HQ, past its
     first 30 m, passing no reported contact within WAY_CLEAR m. Known terrain routes are G3's: the way is a
     straight line. */
  function saferArea(rt, force, d, cs, j) {
    var vx = rt.f.safeX[force] - d.x,
      vz = rt.f.safeZ[force] - d.z,
      len = Math.sqrt(vx * vx + vz * vz);
    if (len < 10) return { ok: false, why: 'at the HQ already' };
    var ang = Math.abs(Math.atan2(vz, vx) - Math.atan2(d.cz - d.z, d.cx - d.x));
    if (ang > Math.PI) ang = 2 * Math.PI - ang;
    if (ang <= Math.PI / 2) return { ok: false, why: 'the way back leads toward its contact' };
    if (j != null && !awayFromContacts(rt, force, j, d.x, d.z, rt.f.safeX[force], rt.f.safeZ[force]))
      return { ok: false, why: 'the way back leads toward a contact it reported' };
    var back = Math.min(PULL_M, len),
      ax = d.x + (vx / len) * back,
      az = d.z + (vz / len) * back;
    if (wayBlocked(d.x, d.z, ax, az, cs, 30, WAY_CLEAR))
      return { ok: false, why: 'a known contact by the way back' };
    for (var c = 0; c < cs.length; c++)
      if (dist(cs[c].x, cs[c].z, ax, az) < AREA_CLEAR)
        return { ok: false, why: 'a known contact by the area' };
    if (wayBlocked(d.x, d.z, rt.f.safeX[force], rt.f.safeZ[force], routeContacts(rt, force), 30, WAY_CLEAR))
      return { ok: false, why: 'a known contact by the line to the HQ' };
    return {
      ok: true,
      x: ax,
      z: az,
      why: Math.round(back) + ' m back, the way clear of known contacts, and the line to the HQ'
    };
  }
  /* The eyes duty (Sol 8069779380, option 2). Consolidating, the general may give a defensive-observe mission
     a target: one objective on a plan path, not culminated and not his, whose evidence is what keeps the shift
     to it illegal (none of his squads has had eyes on it in the last EVIDENCE_AGE s), the best by its plan's
     score, and only one mission for it a consolidation. The area: on the ring EYES_AREA m beyond its radius
     (within his eyes on it), no nearer his HQ's far side than the target, no nearer any contact his squads
     report than the squad is now, and OBS_STANDOFF m from it at least, the way there clear of them by WAY_CLEAR
     m, and no more than EYES_REACH m off; the nearest such. None: no eyes mission. The squad chooses its route
     and post (squad tactics: observe); only a fresh report of its own from there makes the target fresh. */
  function eyesTarget(rt, force, P) {
    var opts = planOptions(rt, force),
      mine = sideOf(rt, force),
      kids = livingChildren(rt, force),
      avail = [],
      best = null;
    for (var k = 0; k < kids.length; k++) if (P.reserveOut || kids[k] !== P.reserve) avail.push(kids[k]);
    for (var q = 0; q < opts.length; q++) {
      if (!opts[q].steps.length) continue;
      var o = rt.objectives.get(opts[q].steps[0]);
      if (!o || o.id === P.consolidate || ownerOf(rt, force, o.id) === mine || culminatedAny(rt, force, o.id))
        continue;
      if (P.eyesGiven && P.eyesGiven[o.id] === P.consolidatedAt) continue;
      var age = eyesOn(rt, force, o);
      if (age <= EVIDENCE_AGE) continue;
      var sc = scorePlan(rt, force, opts[q], avail).score;
      if (!best || sc > best.sc) best = { o: o, age: age, sc: sc };
    }
    return best;
  }
  function eyesArea(rt, force, d, o, cs) {
    var R = o.r + EYES_AREA,
      hx = rt.f.safeX[force],
      hz = rt.f.safeZ[force],
      far = dist(hx, hz, o.x, o.z),
      best = null;
    for (var b = 0; b < 16; b++) {
      var an = (b * Math.PI) / 8,
        px = o.x + Math.cos(an) * R,
        pz = o.z + Math.sin(an) * R,
        dd = dist(d.x, d.z, px, pz);
      if (dd > EYES_REACH || dist(hx, hz, px, pz) > far) continue;
      var ok = true;
      for (var c = 0; c < cs.length && ok; c++) {
        var then = dist(px, pz, cs[c].x, cs[c].z);
        if (then < OBS_STANDOFF || then < dist(d.x, d.z, cs[c].x, cs[c].z) - 10) ok = false;
      }
      if (!ok || wayBlocked(d.x, d.z, px, pz, cs, 0, WAY_CLEAR)) continue;
      if (!best || dd < best.d) best = { x: px, z: pz, d: dd };
    }
    return best;
  }
  function eyesMission(rt, force, P, d, cs) {
    var tg = eyesTarget(rt, force, P);
    if (!tg) return null;
    var ar = eyesArea(rt, force, d, tg.o, cs);
    if (!ar) return null;
    return {
      course: 'defendObserve',
      eyes: tg.o.id,
      x: ar.x,
      z: ar.z,
      r: EYES_R,
      lookX: tg.o.x,
      lookZ: tg.o.z,
      until: EYES_S,
      why:
        'eyes on ' +
        tg.o.id +
        ' (' +
        (tg.age === Infinity ? 'not seen' : 'seen ' + Math.round(tg.age) + ' s ago') +
        ', which keeps a shift to it illegal): area ' +
        Math.round(ar.x) +
        ',' +
        Math.round(ar.z) +
        ' r ' +
        EYES_R +
        ', ' +
        Math.round(dist(ar.x, ar.z, tg.o.x, tg.o.z)) +
        ' m from it, ' +
        Math.round(ar.d) +
        ' m off, clear of known contacts'
    };
  }
  // The freshest report of his squads with eyes on an objective, or null.
  function eyesReport(rt, force, o) {
    var reps = rt.reports[force] || {},
      best = null;
    for (var key in reps) {
      var r = reps[key];
      if (!r || r.src == null || !fresh(rt, r)) continue;
      var at = eyesTime(rt, r, o);
      if (at != null && (!best || at > best.at)) best = { key: key, r: r, at: at };
    }
    return best;
  }
  // The course for a squad in distress (see the head of this section), or null.
  function distressCourse(rt, force, P, j, d, cs) {
    var pull = !!rt.flags.pullBackObserve,
      hard = d.kind === 'overrun' || d.kind === 'surrounded',
      ord = rt.orders[j],
      // Defend-in-place replaces a failing assault (Sol 8068574905, row 18); to a squad already holding or
      // defending it would be the same order renamed.
      assaulting = !!(ord && ord.posture === 'assault' && ord.objectiveId);
    if (pull) {
      var sa = saferArea(rt, force, d, cs, j);
      // A pull-back beats observing when preservation does: the squad overrun, surrounded or losing men.
      if (sa.ok && (hard || d.losing))
        return {
          course: 'pullBackObserve',
          x: sa.x,
          z: sa.z,
          why: 'to ' + Math.round(sa.x) + ',' + Math.round(sa.z) + ' (safer area ' + sa.why + ')'
        };
      if ((hard || !rt.flags.defendObserve) && assaulting)
        return {
          course: 'defendInPlace',
          x: d.x,
          z: d.z,
          why:
            'posture defend where it is, replacing its assault on ' +
            ord.objectiveId +
            ' (no safer area: ' +
            sa.why +
            ')'
        };
    }
    if (!rt.flags.defendObserve) return null;
    // Consolidating: a defensive-observe mission may also put eyes on the next objective (eyesMission).
    // The scoped free-squad arbiter owns eyes when jointRendezvous is enabled,
    // even if an incomplete distress report cannot take the reaction path.
    var ey = P.consolidate && !rt.flags.jointRendezvous ? eyesMission(rt, force, P, d, cs) : null;
    if (ey) return ey;
    var dx = d.x - d.cx,
      dz = d.z - d.cz,
      l = Math.sqrt(dx * dx + dz * dz) || 1;
    if (l >= OBS_STANDOFF)
      return {
        course: 'defendObserve',
        x: d.x,
        z: d.z,
        why: 'observe from where it is, ' + Math.round(l) + ' m from its contact'
      };
    var ox = d.cx + (dx / l) * OBS_STANDOFF,
      oz = d.cz + (dz / l) * OBS_STANDOFF;
    if (wayBlocked(d.x, d.z, ox, oz, cs, 0, 20)) {
      return { course: 'defendObserve', x: d.x, z: d.z, why: 'observe from where it is (no clear way back)' };
    }
    return {
      course: 'defendObserve',
      x: ox,
      z: oz,
      why:
        'observe area ' +
        Math.round(ox) +
        ',' +
        Math.round(oz) +
        ', ' +
        Math.round(OBS_STANDOFF - l) +
        ' m back from its contact'
    };
  }
  // G4b3: the reported evidence supports a conditional protective intent, not a
  // claim that a route is open. No target/route query leaves this force view.
  // Two of three positive witnesses is the preregistered confidence floor.
  var REACTION_FLOOR = 2 / 3;
  function reactionFix(rt, r) {
    return !!(
      fresh(rt, r, true) &&
      Number.isFinite(r.x) &&
      Number.isFinite(r.z) &&
      r.transit === 0 &&
      Number.isSafeInteger(r.size) &&
      r.size > 0 &&
      Number.isFinite(r.strength) &&
      r.strength > 0 &&
      r.strength <= 1 &&
      contactState(rt, r, true) !== null
    );
  }
  function reactionEta(from, to, radius) {
    return Math.max(0, dist(from.x, from.z, to.x, to.z) - radius) / 1.6 + 6;
  }
  function confidence(fix, geometry, timing) {
    return (Number(!!fix) + Number(!!geometry) + Number(!!timing)) / 3;
  }
  // An explicit owner-approved exception: a currently quiet consolidation
  // holder may be borrowed only after ordinary free-helper selection fails.
  // The source-aged report must cover the assigned ground, not merely a
  // squad elsewhere. Existing contact clearance is applied to its hold area.
  function releaseCandidate(rt, force, P, j, cs) {
    var h = P.holdAt && P.holdAt[j],
      r = (rt.reports[force] || {})[rt.ext[j]];
    if (
      !rt.flags.holderRelease ||
      !P.consolidate ||
      !h ||
      P.holderReleased?.[j] != null ||
      Object.values(P.g2 || {}).some(m => m.holderRelease && rt.t < m.until) ||
      !Number.isFinite(h.x) ||
      !Number.isFinite(h.z) ||
      !reactionFix(rt, r) ||
      r.src <= P.consolidatedAt ||
      r.posture !== 'defend' ||
      r.order != null ||
      contactState(rt, r, true) !== false ||
      dist(r.x, r.z, h.x, h.z) > HOLD_R ||
      !cs.every(c => dist(h.x, h.z, c.x, c.z) >= HOLD_R + AREA_CLEAR)
    )
      return null;
    return {
      at: rt.t,
      consolidation: P.consolidate,
      consolidatedAt: P.consolidatedAt,
      source: r.src,
      ground: { x: h.x, z: h.z, r: HOLD_R },
      objectives: objectiveList(rt)
        .filter(o => dist(o.x, o.z, h.x, h.z) <= o.r)
        .map(o => ({ id: o.id, believedOwner: ownerOf(rt, force, o.id) }))
    };
  }
  // G7e. Both squads travel concurrently to the same G2 area. A truck
  // estimate for a named objective cannot stand in for this foot mission.
  function reliefWindow(rt, force, j, target, area, until, helperEta) {
    const rf = currentLogistics(rt, force),
      { stepLead, reportLead } = rt.reports;
    if (!rf || ![helperEta, stepLead, reportLead, until].every(n => Number.isFinite(n) && n >= 0))
      return null;
    const targetEta = reactionEta(rt.reports[force][rt.ext[target]], area, OBS_R);
    const expectedAt = rt.t + stepLead + Math.max(helperEta, targetEta);
    return {
      side: rf.side,
      epoch: rf.epoch,
      issue: rt.t,
      until,
      helper: rt.ext[j],
      target: rt.ext[target],
      area: { x: area.x, z: area.z, r: OBS_R },
      stepLead,
      helperEta,
      targetEta,
      expectedAt,
      reportLead,
      reviewAt: expectedAt + reportLead
    };
  }
  function reactionRow(rt, force, P, j, target, area, deadline, cs, kind, borrow) {
    var inbox = rt.reports[force] || {},
      r = inbox[rt.ext[j]],
      d = inbox[rt.ext[target]],
      released = borrow ? releaseCandidate(rt, force, P, j, cs) : null,
      fit =
        j !== target &&
        j !== P.reserve &&
        P.garrison[j] == null &&
        // A consolidation hold is active duty too: do not pull its squad away as a helper.
        (borrow ? !!released : !P.holdAt || P.holdAt[j] == null) &&
        !P.effort.includes(j) &&
        !(rt.flags.logisticsRelief && (shaken(rt, j) || activeLeg(rt, P, j) || P.errand?.[j])) &&
        !onMission(rt, P, j),
      fix =
        fit &&
        reactionFix(rt, r) &&
        reactionFix(rt, d) &&
        !mobilityVeto(rt, force, rt.ext[j], r) &&
        !mobilityVeto(rt, force, rt.ext[target], d) &&
        contactState(rt, r, true) === false,
      // Positive geometry is actual reported fixes + a standoff from reported
      // contacts. It is not a completed foot crossing or absence of enemies.
      areas = objectiveList(rt).filter(o => dist(area.x, area.z, o.x, o.z) <= o.r),
      scoped = fix && areas.length === 1 ? coursePassage(rt, areas[0].id, [j]) : null,
      geometry =
        fix &&
        scoped?.access !== 'blocked' &&
        scoped?.reason !== 'contradiction' &&
        cs.every(c => dist(area.x, area.z, c.x, c.z) >= AREA_CLEAR) &&
        !wayBlocked(r.x, r.z, area.x, area.z, cs, 0, WAY_CLEAR),
      eta = fix ? reactionEta(r, area, OBS_R) : null,
      window =
        rt.flags.logisticsRelief && fix ? reliefWindow(rt, force, j, target, area, deadline, eta) : null,
      timely = rt.flags.logisticsRelief
        ? !!window && window.reviewAt < deadline
        : eta != null && rt.t + eta <= deadline,
      // A deadline estimate is a guard, not a measured arrival. A fix
      // already inside this rendezvous corroborates timing; distant
      // helpers remain imperfect 2/3 proposals subject to local refusal.
      timing =
        timely &&
        (dist(r.x, r.z, area.x, area.z) <= OBS_R ||
          (usablePassage(scoped || {}) &&
            (!rt.flags.logisticsRelief ||
              (areas[0].x === area.x && areas[0].z === area.z && areas[0].r === OBS_R)))),
      c = confidence(fix, geometry, timing);
    return {
      j,
      ...(released ? { holderRelease: released } : {}),
      ...(window ? { reliefWindow: window } : {}),
      squad: rt.ext[j],
      course: kind,
      target: rt.ext[target],
      area: { x: area.x, z: area.z },
      source: fix ? { helper: r.src, distressed: d.src } : null,
      witnesses: { fix, geometry, timing },
      confidence: c,
      eta,
      timely,
      deadline,
      passage: scoped,
      legal: !!(fit && fix && geometry && timely && c >= REACTION_FLOOR),
      reason: !fit
        ? 'committed/protected'
        : !fix
          ? 'missing fresh available fix'
          : !geometry
            ? 'reported danger or blocked approach'
            : !timely
              ? rt.flags.logisticsRelief && !window
                ? 'missing relief timing'
                : 'estimated late'
              : 'conditional local assent'
    };
  }
  function reactionHelpers(rt, force, P, target, area, deadline, cs, kind, borrow) {
    var rows = livingChildren(rt, force)
      .filter(j => j !== target)
      .map(j => reactionRow(rt, force, P, j, target, area, deadline, cs, kind, borrow));
    var best = rows
      .filter(r => r.legal)
      .sort((a, b) => b.confidence - a.confidence || a.eta - b.eta || a.j - b.j)[0];
    return { rows, best };
  }
  // Only the existing distress mission map and ordinary missionOrder are
  // used. The partner never receives a seize order or a truck request.
  function assignReactionHelper(rt, force, P, target, row, until, d) {
    if (!row) return;
    P.g2[row.j] = {
      course: row.course,
      kind: 'confidenceHelper',
      axis: null,
      at: rt.t,
      until,
      x: row.area.x,
      z: row.area.z,
      r: OBS_R,
      lookX: d.cx,
      lookZ: d.cz,
      eyes: null,
      reaction: {
        kind: 'helper',
        partner: rt.ext[target],
        at: rt.t,
        confidence: row.confidence,
        ...(row.reliefWindow ? { reliefWindow: row.reliefWindow } : {}),
        eta: row.eta
      }
    };
    P.g2log[row.j] = rt.t;
    if (row.holderRelease) {
      // Preserve the old anchor as evidence. The existing protected mission
      // takes precedence over holdGround, including across plan cycles;
      // ordinary expiry holds the ground now reported rather than bouncing back.
      P.g2[row.j].holderRelease = row.holderRelease;
      (P.holderReleased || (P.holderReleased = Object.create(null)))[row.j] = rt.t;
      rt.trace(force, 'reaction', 'holder release ' + row.squad + ' for ' + rt.ext[target]);
    }
    rt.trace(
      force,
      'reaction',
      row.course +
        ' ' +
        row.squad +
        ' to ' +
        rt.ext[target] +
        ' area; confidence ' +
        row.confidence +
        ', conditional ETA ' +
        row.eta.toFixed(1)
    );
  }
  function confidenceCourse(rt, force, P, j, d, cs) {
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (!reactionFix(rt, r)) return null; // existing G2 fallback, never fabricate a fix
    var alerts = routeContacts(rt, force).concat(cs);
    var until = rt.t + PROTECT_S,
      direct = { x: r.x, z: r.z },
      kind =
        d.losing || d.kind === 'overrun' || d.kind === 'surrounded' ? 'reliefObserve' : 'reinforceObserve';
    var help = reactionHelpers(rt, force, P, j, direct, until, alerts, kind);
    var entries = help.rows.slice(),
      c,
      chosen;
    if (help.best) {
      chosen = help.best;
      c = {
        course: 'defendObserve',
        x: direct.x,
        z: direct.z,
        why: 'conditional defensive help at reported area'
      };
    } else {
      var safer = saferArea(rt, force, { ...d, x: r.x, z: r.z }, alerts, j);
      var eta = safer.ok ? reactionEta(r, safer, OBS_R) : null;
      var conf = confidence(true, safer.ok, eta != null && rt.t + eta <= until);
      entries.push({
        course: 'pullBackObserve',
        area: safer.ok ? { x: safer.x, z: safer.z } : null,
        confidence: conf,
        eta,
        deadline: until,
        legal: safer.ok && conf >= REACTION_FLOOR,
        reason: safer.why,
        source: r.src
      });
      if (safer.ok && conf >= REACTION_FLOOR) {
        c = {
          course: 'pullBackObserve',
          x: safer.x,
          z: safer.z,
          why:
            'to ' +
            Math.round(safer.x) +
            ',' +
            Math.round(safer.z) +
            ' (safer area ' +
            safer.why +
            '); no timely direct help; rearward rendezvous'
        };
        var meet = reactionHelpers(rt, force, P, j, safer, until, alerts, kind);
        entries.push(...meet.rows);
        chosen = meet.best;
      } else {
        c = {
          course: 'defendObserve',
          x: r.x,
          z: r.z,
          why: 'no timely help or lawful withdrawal; protective observe'
        };
      }
    }
    if (rt.flags.holderRelease && !chosen) {
      var borrowed = reactionHelpers(rt, force, P, j, direct, until, alerts, kind, true);
      entries.push(...borrowed.rows);
      if (borrowed.best) {
        chosen = borrowed.best;
        c = {
          course: 'defendObserve',
          x: direct.x,
          z: direct.z,
          why: 'conditional defensive help from clear consolidation holder'
        };
      } else if (c.course === 'pullBackObserve') {
        var rearBorrowed = reactionHelpers(rt, force, P, j, c, until, alerts, kind, true);
        entries.push(...rearBorrowed.rows);
        chosen = rearBorrowed.best;
      }
    }
    // The protected squad cannot be a helper for a second simultaneous duty.
    if (chosen) assignReactionHelper(rt, force, P, j, chosen, until, d);
    c.reaction = {
      kind:
        chosen && c.course !== 'pullBackObserve'
          ? 'awaitHelp'
          : c.course === 'pullBackObserve'
            ? 'rendezvous'
            : 'observe',
      at: rt.t,
      partner: chosen ? chosen.squad : null,
      eta: chosen ? chosen.eta : null,
      ...(chosen?.reliefWindow ? { reliefWindow: chosen.reliefWindow } : {}),
      candidates: entries
    };
    rt.trace(
      force,
      'reaction',
      rt.ext[j] + ': ' + c.why + (chosen ? ' with ' + chosen.squad : ' without assigned helper')
    );
    return c;
  }
  function reactionReport(rt, force, j, m) {
    var r = (rt.reports[force] || {})[rt.ext[j]],
      ack = r && r.reaction;
    if (
      !m.reaction ||
      !fresh(rt, r, true) ||
      !ack ||
      ack.at !== m.reaction.at ||
      ack.kind !== m.reaction.kind ||
      ack.partner !== m.reaction.partner ||
      (rt.flags.logisticsRelief && ack.partner && ack.observedAt < m.reaction.at) ||
      !Number.isFinite(ack.observedAt) ||
      ack.observedAt < m.at ||
      ack.observedAt > r.src ||
      rt.t - ack.observedAt > EVIDENCE_HOT ||
      (m.reaction.statusAt != null && ack.observedAt < m.reaction.statusAt) ||
      (rt.flags.jointRendezvous &&
        (!ack.area ||
          ack.area.x !== m.x ||
          ack.area.z !== m.z ||
          ack.area.r !== m.r ||
          ack.area.until !== m.until ||
          ack.observedAt >= m.until ||
          rt.t >= m.until))
    )
      return null;
    return ack;
  }
  // A delivered scoped arrival is a report of local presence, not a
  // completed relief or a terrain-access proof. A joint receipt needs
  // two reciprocal current missions and two current in-area fixes.
  function reportedArrival(rt, force, j, m) {
    var a = reactionReport(rt, force, j, m),
      r = (rt.reports[force] || {})[rt.ext[j]];
    return a &&
      a.status === 'arrived' &&
      (!rt.flags.logisticsRelief || !a.partner || r.order === null) &&
      reactionFix(rt, r) &&
      !mobilityVeto(rt, force, rt.ext[j], r, a.observedAt) &&
      r.posture === 'defend' &&
      r.status === 'observe' &&
      dist(r.x, r.z, m.x, m.z) <= m.r
      ? { source: r.src, observedAt: a.observedAt, x: r.x, z: r.z }
      : null;
  }
  function jointReceipt(rt, force, P, j, m) {
    if (
      !['awaitHelp', 'rendezvous'].includes(m.reaction.kind) ||
      !m.reaction.partner ||
      (m.jointReceipt && (!rt.flags.logisticsRelief || m.jointReceipt.issue === m.reaction.at))
    )
      return;
    var h = livingChildren(rt, force).find(k => rt.ext[k] === m.reaction.partner),
      hm = h != null ? P.g2[h] : null;
    if (
      !hm ||
      hm.reaction?.kind !== 'helper' ||
      hm.reaction.partner !== rt.ext[j] ||
      hm.reaction.at !== m.reaction.at ||
      hm.until !== m.until ||
      hm.x !== m.x ||
      hm.z !== m.z ||
      hm.r !== m.r
    )
      return;
    var a = reportedArrival(rt, force, j, m),
      b = reportedArrival(rt, force, h, hm);
    if (!a || !b) return;
    if (rt.flags.logisticsRelief) {
      const w = m.reaction.reliefWindow,
        rf = currentLogistics(rt, force);
      if (
        !w ||
        !rf ||
        w.side !== rf.side ||
        w.epoch !== rf.epoch ||
        w.issue !== m.reaction.at ||
        !(w.reviewAt < w.until) ||
        w.until !== m.until ||
        w.target !== rt.ext[j] ||
        w.helper !== rt.ext[h] ||
        w.area.x !== m.x ||
        w.area.z !== m.z ||
        w.area.r !== m.r ||
        rt.t >= w.until
      )
        return;
    }
    m.jointReceipt = {
      at: rt.t,
      issue: m.reaction.at,
      until: m.until,
      area: { x: m.x, z: m.z, r: m.r },
      target: { squad: rt.ext[j], ...a },
      helper: { squad: rt.ext[h], ...b }
    };
    rt.trace(force, 'reaction', 'joint rendezvous reported ' + rt.ext[j] + ' with ' + rt.ext[h]);
    if (rt.flags.logisticsRelief) {
      // Record observation, delivery and review separately. A receipt confirms
      // this meeting only. Both missions retain their original protection.
      const met = Object.freeze({
        issue: m.reaction.at,
        observedAt: Math.max(a.observedAt, b.observedAt),
        receivedAt: Math.max(rt.reports[force][rt.ext[j]].t, rt.reports[force][rt.ext[h]].t),
        reviewedAt: rt.t,
        remaining: m.until - rt.t
      });
      m.reaction.meeting = hm.reaction.meeting = met;
    }
  }
  function rearRendezvous(rt, force, P, j, m) {
    if (m.reaction.kind !== 'rendezvous' || rt.t >= m.until) return;
    if (m.reaction.partner) {
      var h = livingChildren(rt, force).find(k => rt.ext[k] === m.reaction.partner),
        hm = h != null ? P.g2[h] : null,
        ack = hm && reactionReport(rt, force, h, hm),
        own = reactionReport(rt, force, j, m);
      if (
        hm &&
        hm.reaction?.kind === 'helper' &&
        hm.reaction.partner === rt.ext[j] &&
        hm.reaction.at === m.reaction.at &&
        hm.until > rt.t &&
        !(ack && ['refused', 'late', 'expired'].includes(ack.status)) &&
        !(own && ['refused', 'late', 'expired'].includes(own.status)) &&
        (ack || rt.t - m.reaction.at <= EVIDENCE_HOT)
      )
        return;
      if (
        hm &&
        hm.reaction?.kind === 'helper' &&
        hm.reaction.partner === rt.ext[j] &&
        (!rt.flags.logisticsRelief || hm.reaction.at === m.reaction.at)
      ) {
        hm.course = 'defendObserve';
        hm.reaction = { ...hm.reaction, kind: 'helperStopped', at: rt.t, reason: 'rear partner unavailable' };
      }
      m.reaction = { ...m.reaction, partner: null, at: rt.t, reason: 'rear partner unavailable' };
      m.rearTried = true;
      return;
    }
    // A new pairing may be offered only after the target reports actual
    // presence in the quiet rear area. No extra time or repeated offer.
    if (m.rearTried || !reportedArrival(rt, force, j, m)) return;
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (contactState(rt, r, true) !== false) return;
    var area = { x: m.x, z: m.z },
      warnings = routeContacts(rt, force).concat(knownContacts(rt, force));
    var best = reactionHelpers(rt, force, P, j, area, m.until, warnings, 'reinforceObserve').best;
    if (!best && rt.flags.holderRelease)
      best = reactionHelpers(rt, force, P, j, area, m.until, warnings, 'reinforceObserve', true).best;
    if (!best) return;
    m.rearTried = true;
    m.reaction = {
      kind: 'rendezvous',
      at: rt.t,
      partner: best.squad,
      eta: best.eta,
      ...(best.reliefWindow ? { reliefWindow: best.reliefWindow } : {})
    };
    assignReactionHelper(rt, force, P, j, best, m.until, { cx: m.lookX, cz: m.lookZ });
    rt.trace(force, 'reaction', 'rear rendezvous paired ' + rt.ext[j] + ' with ' + best.squad);
  }
  function reliefBrief(rt, m) {
    const a = m.reaction;
    if (!a) return { legal: false, reason: 'no delivered rendezvous access/ETA contract' };
    const legal = !!a.partner && a.kind !== 'helperStopped';
    const row = { legal, conditional: true, ...a };
    if (rt.flags.logisticsRelief && a.reliefWindow) {
      // A changed partner or a refusal retires the forecast, including
      // a previous successful meeting on the same protection period.
      if (!legal || a.at !== a.reliefWindow.issue) {
        delete row.reliefWindow;
        delete row.meeting;
      } else row.conditional = !a.meeting;
    }
    return row;
  }
  function reactionRebrief(rt, force, P, j, m) {
    var ack = reactionReport(rt, force, j, m);
    if (ack && m.reaction.status !== ack.status) {
      m.reaction.status = ack.status;
      m.reaction.statusAt = ack.observedAt;
      rt.trace(force, 'reaction', rt.ext[j] + ' ' + ack.status + ' for ' + m.reaction.kind);
    }
    if (m.reaction.kind === 'helper' && ack && ['refused', 'late', 'expired'].includes(ack.status)) {
      // Keep the protective period, change to local observation rather than
      // reissuing the failed journey. The original failure remains evidence.
      var hr = (rt.reports[force] || {})[rt.ext[j]];
      if (!reactionFix(rt, hr)) return;
      m.course = 'defendObserve';
      m.x = hr.x;
      m.z = hr.z;
      m.reaction = { ...m.reaction, kind: 'helperStopped', at: rt.t, reason: ack.status };
      return;
    }
    if (rt.flags.jointRendezvous) {
      jointReceipt(rt, force, P, j, m);
      rearRendezvous(rt, force, P, j, m);
    }
    if (m.reaction.kind !== 'awaitHelp' || !m.reaction.partner) return;
    var h = livingChildren(rt, force).find(k => rt.ext[k] === m.reaction.partner);
    var hm = h != null ? P.g2[h] : null;
    var denied = hm && reactionReport(rt, force, h, hm);
    if (
      hm &&
      hm.until > rt.t &&
      hm.reaction?.kind === 'helper' &&
      hm.reaction.partner === rt.ext[j] &&
      (!rt.flags.logisticsRelief ||
        (hm.reaction.at === m.reaction.at &&
          !(ack && ['refused', 'late', 'expired'].includes(ack.status)))) &&
      (!denied || !['refused', 'late', 'expired'].includes(denied.status)) &&
      (denied || rt.t - m.reaction.at <= EVIDENCE_HOT) &&
      (denied?.status === 'arrived' || rt.t < m.until)
    )
      return;
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (!reactionFix(rt, r)) return;
    if (
      hm &&
      hm.reaction?.kind === 'helper' &&
      hm.reaction.partner === rt.ext[j] &&
      (!rt.flags.logisticsRelief || hm.reaction.at === m.reaction.at)
    ) {
      // Cancel this specific conditional journey; the stopped action holds
      // locally even when HQ has no current fix for the helper.
      hm.course = 'defendObserve';
      hm.reaction = { ...hm.reaction, kind: 'helperStopped', at: rt.t, reason: 'partner rebrief' };
    }
    if (contactState(rt, r, true) === false) {
      m.reaction = {
        kind: 'observe',
        at: rt.t,
        partner: null,
        reason: 'helper unavailable; fresh clear report'
      };
      return;
    }
    var d = { x: r.x, z: r.z, cx: r.contact.x, cz: r.contact.z };
    var safer = saferArea(rt, force, d, routeContacts(rt, force), j);
    if (safer.ok) {
      m.course = 'pullBackObserve';
      m.x = safer.x;
      m.z = safer.z;
      m.lookX = d.cx;
      m.lookZ = d.cz;
      m.reaction = { kind: 'rendezvous', at: rt.t, partner: null, reason: 'helper unavailable/refused' };
      rt.trace(force, 'reaction', rt.ext[j] + ' helper unavailable/refused; withdraw toward rear rendezvous');
      // Existing census can observe the changed protective course without
      // inventing a new distress episode or extending the original expiry.
      rt.trace(
        force,
        'distress',
        'pullBackObserve ' +
          rt.ext[j] +
          ': ' +
          m.kind +
          ', to ' +
          Math.round(m.x) +
          ',' +
          Math.round(m.z) +
          ' (safer area ' +
          safer.why +
          '), until ' +
          Math.max(0, Math.floor(m.until - rt.t)) +
          ' s (ends at ' +
          Math.round(m.until) +
          ' s)'
      );
    } else {
      m.reaction = {
        kind: 'observe',
        at: rt.t,
        partner: null,
        reason: 'helper unavailable; no safe withdrawal'
      };
      rt.trace(force, 'reaction', rt.ext[j] + ' helper refused, protective observe: ' + safer.why);
    }
    // The helper remains protected until the original expiry. It is not
    // repeatedly sent back into the rejected intent.
  }
  // The planned G2 eyes duty uses the same mission map and allocator;
  // after distress assignments, only a genuinely free squad may take it.
  function assignEyes(rt, force, P, cs) {
    if (!P.consolidate || Object.values(P.g2).some(m => m.eyes && rt.t < m.until)) return;
    var tg = eyesTarget(rt, force, P);
    if (!tg) return;
    var warnings = cs.concat(routeContacts(rt, force)),
      reps = rt.reports[force] || {};
    var best = null;
    for (var j of livingChildren(rt, force)) {
      var r = reps[rt.ext[j]];
      if (
        j === P.reserve ||
        P.garrison[j] != null ||
        P.holdAt?.[j] != null ||
        P.effort.includes(j) ||
        onMission(rt, P, j) ||
        !reactionFix(rt, r) ||
        contactState(rt, r, true) !== false
      )
        continue;
      var area = eyesArea(rt, force, r, tg.o, warnings);
      if (!area || reactionEta(r, area, EYES_R) > EYES_S) continue;
      var eta = reactionEta(r, area, EYES_R);
      if (!best || eta < best.eta || (eta === best.eta && j < best.j)) best = { j, area, eta };
    }
    if (!best) return;
    var k = best.j;
    P.g2[k] = {
      course: 'defendObserve',
      kind: 'observationDuty',
      axis: null,
      at: rt.t,
      until: rt.t + EYES_S,
      x: best.area.x,
      z: best.area.z,
      r: EYES_R,
      lookX: tg.o.x,
      lookZ: tg.o.z,
      eyes: tg.o.id,
      reaction: { kind: 'eyes', at: rt.t, partner: null, eta: best.eta }
    };
    P.g2log[k] = rt.t;
    (P.eyesGiven || (P.eyesGiven = Object.create(null)))[tg.o.id] = P.consolidatedAt;
    rt.trace(
      force,
      'distress',
      'defendObserve ' +
        rt.ext[k] +
        ': bounded eyes duty on ' +
        tg.o.id +
        ', until ' +
        EYES_S +
        ' s (ends at ' +
        Math.round(rt.t + EYES_S) +
        ' s)'
    );
  }
  /* Each cycle: missions that expire are released; every squad newly in distress gets its course; two in
     distress on one axis culminate it. */
  function distressUpdate(rt, force, P) {
    if (!P.g2) P.g2 = Object.create(null);
    if (!P.g2log) P.g2log = Object.create(null);
    for (var k0 in P.g2) {
      var j0 = +k0,
        m0 = P.g2[k0];
      if (!rt.i.alive[j0]) {
        delete P.g2[k0];
        continue;
      }
      if (rt.flags.reactionConfidence && m0.reaction) reactionRebrief(rt, force, P, j0, m0);
      if (m0.eyes && !m0.eyesAt) {
        var r0 = (rt.reports[force] || {})[rt.ext[j0]],
          t0 = rt.objectives.get(m0.eyes);
        if (
          r0 &&
          r0.src > m0.at &&
          fresh(rt, r0) &&
          t0 &&
          dist(r0.x, r0.z, t0.x, t0.z) <= t0.r + EYES_M &&
          (!rt.flags.jointRendezvous || m0.reaction?.kind !== 'eyes' || reportedArrival(rt, force, j0, m0))
        ) {
          m0.eyesAt = r0.src;
          rt.trace(
            force,
            'distress',
            'eyes on ' +
              m0.eyes +
              ': ' +
              rt.ext[j0] +
              ' report ' +
              Math.round(rt.t - r0.src) +
              ' s old, ' +
              Math.round(dist(r0.x, r0.z, t0.x, t0.z)) +
              ' m from it'
          );
        }
      }
      if (rt.t >= m0.until) releaseMission(rt, force, P, j0, 'expired');
    }
    var cs = knownContacts(rt, force),
      kids = livingChildren(rt, force),
      onAxis = Object.create(null);
    for (var a in P.g2) if (P.g2[a].axis) onAxis[P.g2[a].axis] = (onAxis[P.g2[a].axis] || 0) + 1;
    for (var q = 0; q < kids.length; q++) {
      var j = kids[q];
      if (onMission(rt, P, j) || (j === P.reserve && !P.reserveOut)) continue;
      var d = distressOf(rt, force, j, cs) || consolidationHold(rt, force, P, j);
      if (!d) continue;
      var c =
        (rt.flags.reactionConfidence && confidenceCourse(rt, force, P, j, d, cs)) ||
        distressCourse(rt, force, P, j, d, cs);
      rt.trace(force, 'distress', rt.ext[j] + ' ' + d.kind + ': ' + d.why);
      if (!c) continue;
      P.g2[j] = {
        course: c.course,
        kind: d.kind,
        axis: d.axis,
        at: rt.t,
        until: rt.t + (c.until || PROTECT_S),
        x: c.x,
        z: c.z,
        r: c.r || OBS_R,
        lookX: c.lookX != null ? c.lookX : d.cx,
        lookZ: c.lookZ != null ? c.lookZ : d.cz,
        eyes: c.eyes || null
      };
      if (c.reaction) P.g2[j].reaction = c.reaction;
      P.g2log[j] = rt.t;
      if (c.eyes) (P.eyesGiven || (P.eyesGiven = Object.create(null)))[c.eyes] = P.consolidatedAt;
      if (d.axis) onAxis[d.axis] = (onAxis[d.axis] || 0) + 1;
      /* The census's contract (#1152, 26ffcb1): ', until <N> s', N the seconds the mission is protected; the
         battle time it ends follows in brackets. */
      rt.trace(
        force,
        'distress',
        c.course +
          ' ' +
          rt.ext[j] +
          ': ' +
          d.kind +
          ', ' +
          c.why +
          ', until ' +
          (c.until || PROTECT_S) +
          ' s (ends at ' +
          Math.round(rt.t + (c.until || PROTECT_S)) +
          ' s)'
      );
      // Not in the main effort or on a support mission while it is on this one.
      var e = P.effort.indexOf(j);
      if (e >= 0) {
        P.effort.splice(e, 1);
        if (P.steps.length && !P.consolidate && !P.effort.length)
          P.distressBreak = 'main effort in distress at ' + P.focus;
      }
      if (P.support && P.support[j]) {
        P.supportEnd[j] = rt.t;
        P.support[j] = null;
      }
    }
    if (rt.flags.jointRendezvous) assignEyes(rt, force, P, cs);
    // Two squads in distress on one axis: the ledger calls it culminated (the arbiter decides what follows).
    // frontLine: two of four squads or fewer, and half of a bigger attack.
    var L = ledgerOf(rt, force);
    const many = id => (P.line && id === P.focus ? Math.max(2, (P.effort.length + onAxis[id]) / 2) : 2);
    for (var id in onAxis)
      if (onAxis[id] >= many(id) && !axisCulminated(rt, force, id)) {
        var o = rt.objectives.get(id),
          op = o ? opposition(rt, force, o) : null;
        L.culm[id] = {
          t: rt.t,
          cost: 0,
          ground: 0,
          contact: 1,
          men: 0,
          distress: onAxis[id],
          threat: op != null ? op : o ? believedThreat(rt, force, o) : 0,
          power: forcePower(rt, force)
        };
        rt.trace(force, 'axis', 'culminated at ' + id + ': ' + onAxis[id] + ' squads in distress');
      }
  }
  // A mission ends: the squad holds the ground it now reports (when it held ground for a consolidation).
  function releaseMission(rt, force, P, j, why) {
    var m = P.g2[j],
      r = (rt.reports[force] || {})[rt.ext[j]];
    delete P.g2[j];
    if (P.holdAt && P.holdAt[j]) P.holdAt[j] = groupPos(rt, j);
    rt.trace(
      force,
      'distress',
      'release ' +
        rt.ext[j] +
        ': ' +
        why +
        ' after ' +
        m.course +
        (r && r.src != null
          ? ' (report ' +
            Math.round(rt.t - r.src) +
            ' s old at ' +
            Math.round(r.x) +
            ',' +
            Math.round(r.z) +
            (contactState(rt, r) === null
              ? ', contact unknown'
              : contactState(rt, r)
                ? ', in contact'
                : ', out of contact') +
            ')'
          : ' (no report)')
    );
  }
  // A squad on a mission is told it: intent, area and expiry; the squad chooses how (squad tactics: observe).
  function missionOrder(rt, force, P, j, observation) {
    var m = observation || P.g2[j],
      d = orderDir({ dx: m.lookX - m.x, dz: m.lookZ - m.z });
    var order = {
      objectiveId: null,
      x: m.x,
      z: m.z,
      r: m.r,
      dx: d.x,
      dz: d.z,
      posture: 'defend',
      /* Every course, defend-in-place too, is carried out by the squad's observe action: in its area it holds,
         in cover facing the enemy, and does not clear, bound or go out to look (Sol 8073000832, row 12). */
      observe: 1,
      mission: m.course,
      expiresAt: m.until,
      lookX: m.lookX,
      lookZ: m.lookZ,
      fromX: m.x,
      fromZ: m.z,
      rallyX: rt.f.safeX[force],
      rallyZ: rt.f.safeZ[force]
    };
    if (observation) order.probe = observation.probe;
    if (rt.flags.reactionConfidence && m.reaction) {
      order.reactionAt = m.reaction.at;
      order.reactionKind = m.reaction.kind;
      order.reactionPartner = m.reaction.partner;
    }
    sendOrder(rt, force, j, order);
    P.sent[j] = null;
  }
  /* A consolidation ends (a new plan has none): the fresh report, no older than EVIDENCE_HOT s and sent
     after the consolidation began, that shows a change since it began in posture, position (10 m), contact
     or strength (0.15), post-distress when its squad had a mission meanwhile. Traced, for the census. */
  function consolidationExit(rt, force, old, P) {
    // A shift to the target of an eyes mission of this consolidation: the report that put eyes on it.
    var D = P.steps.length ? rt.objectives.get(P.steps[0]) : null;
    if (D && old.eyesGiven && old.eyesGiven[D.id] === old.consolidatedAt) {
      var ey = eyesReport(rt, force, D);
      if (ey && ey.at > old.consolidatedAt) {
        rt.trace(
          force,
          'axis',
          'consolidation at ' +
            old.consolidate +
            ' ends: ' +
            ey.key +
            ' report ' +
            Math.round(rt.t - ey.at) +
            ' s old shows eyes on ' +
            D.id +
            ' (' +
            Math.round(dist(ey.r.x, ey.r.z, D.x, D.z)) +
            ' m from it), post-distress'
        );
        return;
      }
    }
    var snap = old.consolSnap || {},
      reps = rt.reports[force] || {},
      best = null;
    for (var k in snap) {
      var j = +k,
        r = reps[rt.ext[j]],
        s0 = snap[k];
      if (!r || !fresh(rt, r, true) || r.src <= old.consolidatedAt) continue;
      var ch = [],
        mv = dist(r.x, r.z, s0.x, s0.z);
      if (mv >= 10) ch.push('moved ' + Math.round(mv) + ' m');
      var nowContact = contactState(rt, r, true);
      if (
        nowContact !== null &&
        s0.contact !== null &&
        nowContact !== s0.contact &&
        (!rt.flags.evidenceAge || !nowContact || r.contact.observedAt > old.consolidatedAt)
      )
        ch.push(nowContact ? 'in contact' : 'out of contact');
      if ((r.posture || null) !== s0.posture) ch.push('posture ' + (r.posture || 'none'));
      if (Math.abs((r.strength || 0) - s0.str) >= 0.15)
        ch.push('strength ' + s0.str.toFixed(2) + ' to ' + (r.strength || 0).toFixed(2));
      if (!ch.length) continue;
      var post = !!(P.g2log && P.g2log[j] >= old.consolidatedAt),
        sc = (post ? 10 : 0) + ch.length;
      if (!best || sc > best.sc) best = { sc: sc, j: j, r: r, ch: ch, post: post };
    }
    rt.trace(
      force,
      'axis',
      'consolidation at ' +
        old.consolidate +
        ' ends: ' +
        (best
          ? rt.ext[best.j] +
            ' report ' +
            Math.round(rt.t - best.r.src) +
            ' s old shows ' +
            best.ch.join(', ') +
            (best.post ? ', post-distress' : '')
          : 'no report of his squads changed since it began')
    );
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
      // Soft caution only. This cannot supply contact, clear a crossing,
      // change flag beliefs or make unknown opposition count as weak.
      if (q === 0 && rt.flags.airRecon) {
        const r = reconReading(rt, force);
        if (r && r.axis === o.id) {
          const newFlag = r.owner !== 'neutral' && r.owner !== mine && ownerOf(rt, force, o.id) !== r.owner;
          if (newFlag || r.activity === 'observed') {
            const caution = 0.5 * r.confidence;
            s -= caution;
            term.recon = -caution;
          }
        }
      }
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
  // G4a: take the denominator before considering any candidate. A tactical
  // restriction on using a line squad must not improve a proposal's share.
  // Only command roles and delivered sitreps enter this accounting.
  function powerPicture(rt, force, kids, old, reserve, reserveOut) {
    const inbox = rt.reports[force] || {};
    let known = 0,
      complete = true;
    const rows = kids.map(j => {
      const source = rt.ext[j];
      const report = inbox[source];
      const r = fresh(rt, report) ? report : null;
      const role =
        j === reserve && !reserveOut ? 'reserve' : old && old.garrison[j] != null ? 'garrison' : 'line';
      const valid =
        r &&
        Number.isSafeInteger(r.size) &&
        r.size > 0 &&
        Number.isFinite(r.strength) &&
        r.strength >= 0 &&
        r.strength <= 1;
      const power = valid ? r.size * r.strength : null;
      let excluded = null;
      if (role !== 'line') excluded = role;
      else if (r && Number.isFinite(r.transit) && r.transit > 0 && r.transit <= 1) excluded = 'riding';
      else if (!valid || r.transit !== 0) {
        excluded = r ? 'invalid report' : 'no fresh report';
        complete = false;
      } else known += power;
      return Object.freeze({
        source,
        role,
        excluded,
        power,
        observedAt: r ? r.src : null,
        receivedAt: r ? r.t : null,
        size: valid ? r.size : null,
        strength: valid ? r.strength : null,
        objective: r && typeof r.order === 'string' ? r.order : null,
        epoch: r && Number.isFinite(r.assignedAt) ? r.assignedAt : null,
        protected: !!old && onMission(rt, old, j),
        contact: r ? contactState(rt, r) : null
      });
    });
    return Object.freeze({
      side: sideOf(rt, force),
      at: rt.t,
      rows: Object.freeze(rows),
      known,
      denominator: complete ? known : null
    });
  }

  // G4b2: use the same reported power picture for every proposed main effort.
  // Do not infer a squad's power from its establishment when a report is missing.
  function coursePower(picture, rt, members) {
    var keys = new Set(members.map(j => rt.ext[j]));
    var power = picture.rows.reduce(
      (n, row) => n + (keys.has(row.source) && !row.excluded ? row.power : 0),
      0
    );
    return {
      power,
      denominator: picture.denominator,
      share: picture.denominator > 0 ? power / picture.denominator : null
    };
  }

  /* Has the attack under way too few of his men in it? It is chosen with EFFORT_SHARE of them, and fell short of that with one
     man down, one squad of it on a truck, another held by the enemy elsewhere, or the first report of a fresh one at the start
     line. renewedAttack: only when as many stand as go on. Those who stand are the squads of it that have stopped by themselves
     and those free outside it, the men a new attack could gather. Squads that have come in since he went over to the attack
     are not among them: they never end one. */
  function thinned(rt, force, P, kids, picture) {
    if (!rt.flags.renewedAttack) return coursePower(picture, rt, P.effort).share < EFFORT_SHARE;
    let go = 0,
      stand = 0;
    kids.forEach((j, k) => {
      const row = picture.rows[k],
        word = rt.reports[force]?.[row.source]?.wave;
      if (P.effort.includes(j)) {
        if (word?.halted && word.at === P.wave?.at) stand += row.power;
        else go += row.power;
      } else if (j <= P.chosenWith && !row.excluded && !row.protected && row.contact === false)
        stand += row.power;
    });
    return go <= stand;
  }

  // A reported crossing estimates a future comparable departure, not a
  // promise of arrival. Incomplete exposure or time evidence is a veto.
  function coursePassage(rt, axis, members) {
    var proof =
      rt.reports.shiftAccess &&
      rt.reports.shiftAccess(
        axis,
        members.map(j => rt.ext[j])
      );
    return proof || { access: 'unknown', reason: 'no foot reports' };
  }
  function reportedShut(route) {
    return route && (route.access === 'blocked' || route.reason === 'contradiction');
  }

  function usablePassage(proof) {
    return (
      proof.access === 'reported-passable' &&
      proof.footEta &&
      proof.footEta.sources &&
      proof.footEta.secondsFromDeparture <= 150 &&
      Number.isFinite(proof.exposedSeconds) &&
      proof.exposedSeconds >= 0
    );
  }

  // Only on leaving consolidation. Never remove an engaged line squad's
  // power from the denominator. The existing effort builder owns ordering.
  function departureProposals(rt, force, old, options, picture) {
    if (!rt.flags.selectiveCommitment || !old?.consolidate) return null;
    const choices = new Map();
    const clear = new Set(),
      fit = new Set();
    for (const row of picture.rows) {
      const report = rt.reports[force]?.[row.source];
      if (
        !row.excluded &&
        !row.protected &&
        row.power > 0 &&
        fresh(rt, report, true) &&
        Number.isFinite(report.x) &&
        Number.isFinite(report.z)
      ) {
        fit.add(row.source);
        if (row.contact === false) clear.add(row.source);
      }
    }
    for (const entry of options) {
      if (!entry.steps.length || choices.has(entry.steps[0])) continue;
      const proposal = { ...old, focus: entry.steps[0], steps: entry.steps, consolidate: null, effort: [] };
      // resumedAssault: the squads still facing the enemy there are the ones to go back in. Nobody crosses his front.
      fillEffort(rt, force, proposal, true, {
        clear: goingBack(rt, old, entry.steps[0]) ? fit : clear,
        picture
      });
      choices.set(entry.steps[0], proposal);
    }
    return choices;
  }

  // Only HQ's own recorded stop can invalidate this released course. The
  // stop belongs to the assignment even if a re-brief kept the same group.
  // A routine effort refill or loss is not a new assignment: the stop stays
  // with the released axis until the force decision consumes it.
  function stoppedCourse(rt, force, plan) {
    const w = plan?.wave;
    return !!(
      rt.flags.haltedCourse &&
      w &&
      Number.isFinite(w.step) &&
      Number.isFinite(w.stopped) &&
      w.at <= w.stopped &&
      w.stopped <= rt.t &&
      !plan.consolidate &&
      plan.steps[plan.step] === w.axis &&
      plan.focus === w.axis &&
      ownerOf(rt, force, w.axis) !== sideOf(rt, force)
    );
  }

  // resumedAssault: an attack on the axis he is recovering on goes back to a fight he knows.
  function goingBack(rt, old, dest) {
    return !!(rt.flags.resumedAssault && old?.consolidate && old.consolidate === dest);
  }

  /* resumedAssault: what stops him going back in, or null. The accepted generals' own test decides it: the balance there
     has changed since he stopped (reopened: the enemy met down by RESUME_THREAT, or his power up by RESUME_POWER). For an
     axis the ledger culminated that test has already passed by now, AXIS_HOLD included. An assault that only stopped left
     no record there, so it is held to the balance noted when the recovery began. */
  function returnVeto(rt, force, old, route) {
    if (
      !old.consolidatedCulminated &&
      !reopened(rt, force, old.consolidate, {
        t: old.consolidatedAt,
        threat: old.consolidatedThreat,
        power: old.consolidatedPower
      })
    )
      return 'the balance has not changed since the stop';
    if (reportedShut(route)) return 'the way is reported shut';
    return null;
  }

  // A stay is not a new attack merely because the reports ran out. A
  // re-open or discretionary new axis, in contrast, must be supported by
  // current reports. The original arbiter still owns dwell, margin, score,
  // contact, culmination and tie decisions. This layer cannot legalize a
  // candidate the original rules vetoed.
  function chooseCourse(rt, force, old, best, scored, axis, avail, picture, why, departures) {
    var prior = old && (old.consolidate || old.focus),
      // renewedAttack: an objective of his own is no axis to recover at (regained). With nothing to attack he holds.
      setback =
        prior && !(rt.flags.renewedAttack && ownerOf(rt, force, prior) === sideOf(rt, force)) ? prior : null,
      oppositionBefore = prior ? opposition(rt, force, rt.objectives.get(prior)) : null,
      concentrationLost = /^reported concentration unavailable/.test(why),
      rows = [],
      admitted = [],
      proposals = new Map();
    for (var entry of scored) {
      if (!entry.steps.length) continue;
      var dest = entry.steps[0],
        stay = !!(old && old.steps.length && old.focus === dest && !old.consolidate),
        initial = !old,
        back = goingBack(rt, old, dest),
        proposal =
          departures?.get(dest) ||
          (old
            ? Object.assign({}, old, {
                focus: dest,
                steps: entry.steps,
                consolidate: null,
                effort: stay ? old.effort.slice() : []
              })
            : null);
      if (!departures && proposal && !stay) fillEffort(rt, force, proposal, true);
      var members = proposal ? proposal.effort : [],
        men = coursePower(picture, rt, members),
        opp = opposition(rt, force, rt.objectives.get(dest)),
        route = entry.passage || (members.length ? coursePassage(rt, dest, members) : null),
        veto = entry.legal === false ? entry.whyNot || 'prior legality' : null;
      // Apply on every decision path, including a stronger threat or reinforcement.
      if (!veto && stay && stoppedCourse(rt, force, old)) veto = 'coordinated assault stopped';
      if (!veto && stay && concentrationLost) veto = 'incumbent concentration unavailable';
      if (!veto && !initial && !stay) {
        const support = rt.flags.recoveryBarrage && rt.ledgers?.[force]?.barrage;
        const recovering = support && old.consolidate && support.regroup === old.consolidatedAt;
        // Compare this objective to its own earlier report only when
        // reopening it. Comparing its current opposition to itself would
        // only recognize an empty objective. Shifts still compare both axes.
        const returning = recovering && support.axis === dest && prior === dest;
        const previous = returning ? support.before : oppositionBefore;
        if (recovering && rt.t <= support.end) veto = 'artillery pending';
        else if (recovering && support.axis === dest && !afterBarrage(rt, force, support))
          veto = 'awaiting post-barrage report';
        else if (!(men.share >= EFFORT_SHARE)) veto = 'unproven reported concentration';
        else if (
          members.some(j => {
            const row = picture.rows.find(r => r.source === rt.ext[j]);
            const report = (rt.reports[force] || {})[rt.ext[j]];
            return (
              !row ||
              row.excluded ||
              row.protected ||
              !fresh(rt, report, true) ||
              (row.contact !== false && !back)
            );
          })
        )
          veto = 'movers not fresh, clear and available';
        else if (opp == null) veto = 'opposition unknown';
        // Comparing the axis to itself could only ever pass an empty objective, and no crossing is involved.
        else if (back) veto = returnVeto(rt, force, old, route);
        else if (!(opp === 0 || (previous != null && opp < previous)))
          veto = 'no positive weaker destination evidence';
        // Reopening a foothold is staying there rather than a new crossing.
        else if (
          !(
            old.consolidate === dest &&
            members.every(j => {
              var r = (rt.reports[force] || {})[rt.ext[j]],
                o = rt.objectives.get(dest);
              return fresh(rt, r, true) && r.transit === 0 && dist(r.x, r.z, o.x, o.z) <= o.r;
            })
          ) &&
          (!route || !usablePassage(route))
        )
          veto = 'foot time/exposure/access unproven';
      }
      var reactionEvidence = rt.flags.reactionConfidence
        ? {
            fix: men.denominator != null && (initial || men.share >= EFFORT_SHARE),
            geometry: stay || back || (!!route && usablePassage(route) && opp != null),
            timely: stay || back || (!!route && usablePassage(route))
          }
        : null;
      // Prior initial/stay orders are not new inferred attacks. For a new
      // one the pre-existing vetoes still apply; no uncertain route becomes
      // passable because of a confidence score.
      if (
        reactionEvidence &&
        !veto &&
        !initial &&
        !stay &&
        confidence(reactionEvidence.fix, reactionEvidence.geometry, reactionEvidence.timely) < REACTION_FLOOR
      )
        veto = 'below confidence floor';
      rows.push({
        ...(reactionEvidence
          ? {
              confidence: confidence(
                reactionEvidence.fix,
                reactionEvidence.geometry,
                reactionEvidence.timely
              ),
              witnesses: reactionEvidence
            }
          : {}),
        course: initial ? 'initial' : stay ? 'stay' : old.consolidate === dest ? 'reopen' : 'shift',
        plan: entry.id,
        axis: dest,
        members: members.map(j => rt.ext[j]),
        power: men,
        opposition: opp,
        passage: route,
        legal: !veto,
        veto
      });
      if (!veto) {
        admitted.push(entry);
        if (!initial && !stay) proposals.set(entry, members.slice());
      }
    }

    // Leave the published G1 score and its tie handling intact when the
    // chosen course survives the stricter evidence check. Otherwise select
    // the best remaining raw legal option (ties keep the incumbent).
    var selected = admitted.includes(best) ? best : null;
    if (!selected && (best.steps.length || concentrationLost)) {
      for (var candidate of admitted)
        if (
          !selected ||
          candidate.score > selected.score ||
          (candidate.score === selected.score && candidate.kept && !selected.kept) ||
          (concentrationLost &&
            candidate.score === selected.score &&
            !selected.kept &&
            !candidate.kept &&
            candidate.passage &&
            selected.passage &&
            saferShift(candidate, selected))
        )
          selected = candidate;
    }
    if (!best.steps.length && !concentrationLost) selected = best;
    if (!selected) {
      var hold = scorePlan(rt, force, { steps: [] }, avail);
      selected = {
        id: setback ? 'consolidate' : 'hold',
        steps: [],
        score: +hold.score.toFixed(3),
        raw: +hold.score.toFixed(3),
        terms: hold.terms,
        kept: false,
        consolidate: setback,
        legal: true
      };
      scored.push(selected);
    }
    // A shift compares to both continuing and consolidation, not merely to
    // an illegal attack. Never use an unknown opposition as a weak axis.
    if (selected.steps.length && old && selected.steps[0] !== prior) {
      var consolidation = scorePlan(rt, force, { steps: [] }, avail).score;
      if (selected.raw < consolidation + PLAN_MARGIN - 1e-9) {
        var incumbent = admitted.find(e => e.steps[0] === prior && old.steps.length);
        if (incumbent) selected = incumbent;
        else {
          var fallback = scorePlan(rt, force, { steps: [] }, avail);
          selected = {
            id: setback || !rt.flags.renewedAttack ? 'consolidate' : 'hold',
            steps: [],
            score: +fallback.score.toFixed(3),
            raw: +fallback.score.toFixed(3),
            terms: fallback.terms,
            kept: false,
            consolidate: setback,
            legal: true
          };
          scored.push(selected);
        }
      }
    }
    rows.push({
      course: 'consolidate',
      axis: prior || null,
      legal: true,
      ...(rt.flags.reactionConfidence ? { protective: true } : {})
    });
    return {
      best: selected,
      members: proposals.get(selected),
      course: {
        at: rt.t,
        prior: prior || null,
        selected: selected.steps.length
          ? !old
            ? 'initial'
            : selected.steps[0] === prior
              ? 'stay'
              : 'shift'
          : 'consolidate',
        oppositionBefore,
        candidates: rows
      }
    };
  }

  // A completed crossing to the effect can beat even the FIRST leg via a defended
  // stop. This is a lower bound only. Neither passage proves immunity to fire,
  // casualty cost or permission to open a new assault.
  function compareApproaches(rt, force, old, via, direct, belowMargin) {
    if (!direct) return 'no direct plan';
    if (!via.legal || !direct.legal) return 'prior veto';
    if (direct.course === 'shift' && belowMargin) return 'below consolidation margin';
    const group = new Set(via.members);
    if (
      !group.size ||
      group.size !== via.members.length ||
      direct.members.length !== group.size ||
      new Set(direct.members).size !== group.size ||
      direct.members.some(m => !group.has(m))
    )
      return 'different movers';
    if (
      !(via.power.share >= EFFORT_SHARE && direct.power.share >= EFFORT_SHARE) ||
      group.has(rt.ext[old.reserve])
    )
      return 'unproven concentration or reserve';
    const a = via.passage,
      b = direct.passage;
    // shiftDestination may have checked a superset. Never apply that evidence
    // to a different group, even if the reported origin name happens to match.
    for (const [proof, axis] of [
      [a, via.axis],
      [b, direct.axis]
    ]) {
      if (!proof || !usablePassage(proof)) return 'unknown passage';
      if (!matchingPassage(rt, force, proof, axis, group)) return 'unmatched passage';
    }
    if (
      a.origin !== b.origin ||
      !a.reference ||
      !b.reference ||
      a.reference.x !== b.reference.x ||
      a.reference.z !== b.reference.z
    )
      return 'different origin or reference';
    return saferShift({ passage: b }, { passage: a })
      ? 'direct less exposed and no slower than first leg'
      : 'no advantage proven';
  }

  function matchingPassage(rt, force, proof, axis, group) {
    const eta = proof.footEta;
    const fixes = eta.sources.fixes;
    return (
      eta.side === sideOf(rt, force) &&
      eta.axis === axis &&
      eta.origin === proof.origin &&
      eta.direction === 'inbound' &&
      eta.mobility === 'foot' &&
      eta.issuedAt === rt.t &&
      eta.validUntil >= rt.t &&
      eta.secondsFromDeparture === proof.travelSeconds &&
      Array.isArray(fixes) &&
      fixes.length === group.size &&
      new Set(fixes.map(fix => fix.source)).size === group.size &&
      fixes.every(fix => group.has(fix.source))
    );
  }

  // Historical crossing totals only. They exclude time spent at a stop and
  // say nothing about the cost in men, current clearance or permission to move.
  function routeTotals(rt, plan) {
    const legs = [];
    let travelSeconds = 0,
      exposedSeconds = 0;
    for (const leg of plan.legs) {
      const reference = rt.reports.legReference?.(leg);
      if (
        !reference ||
        (legs.length && (reference.x !== legs[0].reference.x || reference.z !== legs[0].reference.z))
      )
        return null;
      legs.push({ crossing: leg.crossing, reference });
      travelSeconds += leg.reportedSeconds;
      exposedSeconds += leg.exposedSeconds;
    }
    // Use G3's microsecond precision. Tick sums like 0.1 + 0.2 must tie 0.3.
    return {
      plan: plan.plan,
      origin: plan.legs[0].from,
      travelSeconds: Math.round(travelSeconds * 1e6) / 1e6,
      exposedSeconds: Math.round(exposedSeconds * 1e6) / 1e6,
      legs
    };
  }

  function routeComparison(rt, links, via, effect) {
    if (via.axis === effect) return { reason: 'terminal objective' };
    if (!links.withDefendedStopAvailable.includes(via.plan)) return { reason: 'unsupported defended route' };
    if (!links.withoutDefendedStop.length) return { reason: 'no supported alternative' };
    const through = routeTotals(
      rt,
      links.plans.find(p => p.plan === via.plan)
    );
    if (!through) return { reason: 'incomparable defended route' };
    const point = through.legs[0].reference;
    const alternatives = links.withoutDefendedStop.map(plan => {
      const route = routeTotals(
        rt,
        links.plans.find(p => p.plan === plan)
      );
      if (!route) return { plan, reason: 'incomparable alternative' };
      const ref = route.legs[0].reference;
      if (route.origin !== through.origin || ref.x !== point.x || ref.z !== point.z)
        return { plan, reason: 'different origin or reference' };
      return {
        ...route,
        lessExposedAndNoSlower:
          route.travelSeconds <= through.travelSeconds && route.exposedSeconds < through.exposedSeconds
      };
    });
    return { via: through, alternatives };
  }

  // G5e. A G3 crossing measures shelter against one observed point only.
  // Keep this historical result separate from relative cost and plan selection.
  function reportedShelter(links, sights) {
    const comparison = links.comparison;
    const unknown = reason => ({ result: 'unknown', reason });
    if (comparison.reason) return unknown(comparison.reason);
    const first = sights[0];
    if (!first || sights.some(w => !Number.isFinite(w.point?.x) || !Number.isFinite(w.point.z)))
      return unknown('missing sight point');
    const { site, point } = first;
    if (sights.some(w => w.site !== site || w.point.x !== point.x || w.point.z !== point.z))
      return unknown('multiple sites or points');
    const sight = sights.reduce((a, b) => (a.observedAt <= b.observedAt ? a : b));
    const alternatives = comparison.alternatives.map(route => {
      const plan = route.plan;
      if (route.reason) return { plan, ...unknown(route.reason) };
      const legs = links.plans.find(p => p.plan === plan).legs;
      // G3 has checked the reference by departure and the joint witness for
      // travel, cover and exposure. Require the sight by that reference.
      for (const { reference } of route.legs) {
        if (reference.x !== point.x || reference.z !== point.z)
          return { plan, ...unknown('different sight point') };
        if (!(sight.observedAt <= reference.observedAt)) return { plan, ...unknown('sight after reference') };
      }
      // Only continuous cover can carry zero in G3. Never use rounded totals.
      const exposed = legs.find(leg => leg.exposedSeconds > 0);
      return exposed
        ? { plan, result: 'exposure reported', crossing: exposed.crossing }
        : { plan, result: 'shelter reported' };
    });
    return { site, point: { ...point }, source: sight.source, observedAt: sight.observedAt, alternatives };
  }

  // G5f. Preserve the G1 count window for each reporting squad separately.
  // An observed reduction is neither a casualty forecast nor attributable to a site.
  // Reading the brief must never create a ledger or influence course selection.
  function reportedCosts(rt, force, via, links) {
    const reason = links.comparison.reason || links.shelter.reason;
    if (reason) return { result: 'unknown', reason };
    const sight = links.shelter;
    if (
      links.assessedAt !== rt.t ||
      !Number.isFinite(sight.observedAt) ||
      sight.observedAt < 0 ||
      sight.observedAt > rt.t ||
      rt.t - sight.observedAt > EVIDENCE_HOT
    )
      return { result: 'unknown', reason: 'missing current sighting' };
    const origin = links.comparison.via;
    const measurements = [];
    for (const key of via.members) {
      const r = rt.reports[force]?.[key];
      const log = rt.ledgers?.[force]?.sq?.[key];
      if (
        !fresh(rt, r, true) ||
        r.order !== via.axis ||
        !Number.isFinite(r.assignedAt) ||
        r.assignedAt < 0 ||
        r.assignedAt > r.src ||
        r.transit !== 0 ||
        r.posture !== 'assault' ||
        !Array.isArray(log) ||
        log.at(-1)?.t !== r.src
      )
        return { result: 'unknown', reason: 'missing current assignment history' };
      const at = rt.ledgers[force].stepped?.[via.axis];
      const since = Math.max(r.assignedAt, rt.t - AXIS_WINDOW, at >= r.assignedAt ? at : 0);
      let first = null,
        last = null;
      for (const sample of log) {
        if (sample.t < since) continue;
        if (
          !Number.isFinite(sample.t) ||
          sample.t > rt.t ||
          sample.epoch !== r.assignedAt ||
          sample.obj !== via.axis ||
          sample.countReported !== true ||
          !Number.isFinite(sample.men) ||
          sample.men < 0 ||
          (last && (sample.t <= last.t || sample.t - last.t > EVIDENCE_HOT || sample.men > last.men))
        )
          return { result: 'unknown', reason: 'interrupted or reinforced history' };
        first ??= sample;
        last = sample;
      }
      if (!first || last.t - first.t < AXIS_FULL) return { result: 'unknown', reason: 'short history' };
      measurements.push({ source: key, from: first.t, to: last.t, reportedDecrease: first.men - last.men });
    }
    const alternatives = links.comparison.alternatives.map(route => {
      const shelter = links.shelter.alternatives.find(s => s.plan === route.plan);
      if (route.reason || !shelter || shelter.result === 'unknown')
        return {
          plan: route.plan,
          result: 'unknown',
          reason: route.reason || shelter?.reason || 'missing reference'
        };
      return {
        plan: route.plan,
        travelSeconds: route.travelSeconds,
        exposedSeconds: route.exposedSeconds,
        historicalSight: shelter.result,
        expectedLosses: null
      };
    });
    return {
      result: 'observed only',
      sighting: {
        source: sight.source,
        site: sight.site,
        age: rt.t - sight.observedAt,
        defenderCount: null,
        clearance: null
      },
      measurements,
      travelSeconds: origin.travelSeconds,
      exposedSeconds: origin.exposedSeconds,
      expectedLosses: null,
      alternatives
    };
  }

  // Compare existing plans for one effect. Removing a stop from this view
  // does not prove that the underlying footpath avoids the defended area.
  function comparableLinks(rt, force, old, scored, rows, via, effect, holdScore) {
    const group = new Set(via.members);
    const plans = [];
    for (const option of scored) {
      if (!option.steps.length || option.steps[option.steps.length - 1] !== effect) continue;
      const row = rows.find(c => c.plan === option.id);
      const proof = row.passage;
      const status = { plan: row.plan, stops: option.steps.slice(), legs: [] };
      plans.push(status);
      if (!row.legal) {
        status.veto = row.veto || 'prior legality';
        continue;
      }
      if (row.course === 'shift' && option.raw < holdScore + PLAN_MARGIN - 1e-9) {
        status.veto = 'below consolidation margin';
        continue;
      }
      if (
        !group.size ||
        group.has(rt.ext[old.reserve]) ||
        !(row.power.share >= EFFORT_SHARE) ||
        row.members.length !== group.size ||
        new Set(row.members).size !== group.size ||
        row.members.some(m => !group.has(m))
      ) {
        status.veto = 'unproven concentration or different movers';
        continue;
      }
      if (
        !proof ||
        !usablePassage(proof) ||
        !matchingPassage(rt, force, proof, row.axis, group) ||
        !proof.footEta.sources.crossing
      ) {
        status.veto = 'no matching first passage';
        continue;
      }
      status.legs.push({
        from: proof.origin,
        to: row.axis,
        access: proof.access,
        reportedSeconds: proof.travelSeconds,
        exposedSeconds: proof.exposedSeconds,
        crossing: proof.footEta.sources.crossing
      });
      for (let i = 1; i < option.steps.length; i++) {
        const from = option.steps[i - 1],
          to = option.steps[i];
        const link = rt.reports.objectiveLink?.(from, to) ?? { access: 'unknown', reason: 'no link reader' };
        status.legs.push({ from, to, ...link });
      }
    }
    const supported = plans.filter(p => !p.veto && p.legs.every(leg => leg.access === 'reported-passable'));
    const links = {
      assessedAt: rt.t,
      plans,
      withDefendedStopAvailable: supported.map(p => p.plan),
      withoutDefendedStop: supported
        .filter(p => !p.stops.includes(via.axis) && p.legs[0].from !== via.axis)
        .map(p => p.plan)
    };
    if (rt.flags.strongpointComparison) links.comparison = routeComparison(rt, links, via, effect);
    return links;
  }

  function objectiveLinks(rt, force, old, scored, rows, via, effect, holdScore, sights) {
    const links = comparableLinks(rt, force, old, scored, rows, via, effect, holdScore);
    if (rt.flags.strongpointShelter)
      links.shelter = reportedShelter(
        links,
        sights.filter(w => w.axis === via.axis)
      );
    if (rt.flags.strongpointCosts) links.costs = reportedCosts(rt, force, via, links);
    return links;
  }

  // G5g. Price thresholds only. A price is not a request, a reservation or
  // proof of availability. Assume the same holdings and no intervening spend.
  function fundingWindow(account, held, travel) {
    const { at, period, perObjective, cap, next, remaining, prices } = account;
    const end = at + Math.min(120, remaining);
    const receipt = travel == null ? Infinity : at + travel + 5;
    let balance = account.points;
    const ready = prices.map(({ price }) => (balance >= price ? at : null));
    for (let tick = next; tick <= end; tick += period) {
      balance = Math.min(cap, balance + perObjective * (held + (tick >= receipt ? 1 : 0)));
      prices.forEach(({ price }, i) => {
        if (ready[i] == null && balance >= price) ready[i] = tick;
      });
    }
    return {
      balance,
      first: ready.map((t, i) => {
        if (t == null) return null;
        const when = Math.max(t, prices[i].ready);
        return when <= end ? +(when - at).toFixed(6) : null;
      })
    };
  }

  // Compare a weaker first objective with going straight to the same goal.
  // No score, orders or allocation are written here. G5f is still required
  // for any intermediate stop that HQ knows to be a defended strongpoint.
  function opportunity(rt, force, old, course, scored, holdScore) {
    const account = rt.reports.account?.();
    if (!account || account.at !== rt.t || account.side !== sideOf(rt, force)) return null;
    const held = heldBy(rt, force).length;
    const result = {
      at: rt.t,
      points: account.points,
      held,
      captureProbability: null,
      retentionProbability: null,
      rows: []
    };
    function stop(reason) {
      return { ...result, reason };
    }
    const reading = reconReading(rt, force);
    if (reading) result.reconAtDecision = { ...reading };
    if (!old) return stop('Opening plan, awaiting reports');
    if (course.defended?.rejectedFollowOn) return stop('Follow-on veto preserved');
    const direct = course.candidates.find(r => r.plan === 'direct');
    if (!direct) return stop('No common main objective');
    if (!direct.legal) return stop('Direct proposal vetoed');
    if (!Number.isFinite(direct.opposition)) return stop('Main opposition unknown');
    if (direct.opposition <= 0) return stop('No weaker alternative possible');
    const base = fundingWindow(account, held, null);
    result.main = direct.axis;
    result.directOpposition = direct.opposition;
    for (const via of course.candidates) {
      if (!via.plan || via === direct) continue;
      const row = { axis: via.axis, opposition: via.opposition, power: via.power.power };
      result.rows.push(row);
      if (!via.legal) row.reason = via.veto || 'Prior veto';
      else if (!Number.isFinite(via.opposition)) row.reason = 'Opposition unknown';
      else if (via.opposition >= direct.opposition) row.reason = 'No weaker report';
      else if (!(row.power > 0 && row.power === direct.power.power)) row.reason = 'Unmatched force';
      else if (ownerOf(rt, force, via.axis) === account.side) row.reason = 'Already held';
      if (row.reason) continue;
      const prior = course.defended?.observations.find(o => o.plan === via.plan);
      const links =
        prior?.links ||
        comparableLinks(rt, force, old, scored, course.candidates, via, direct.axis, holdScore);
      const comparison = links.comparison;
      const straight = comparison.alternatives?.find(a => a.plan === direct.plan);
      if (!straight || straight.reason) {
        row.reason = comparison.reason || straight?.reason || 'No comparable direct route';
        continue;
      }
      if (
        prior &&
        !links.costs?.alternatives?.some(a => a.plan === direct.plan && a.expectedLosses === null)
      ) {
        row.reason = 'Defended stop lacks cost evidence';
        continue;
      }
      const first = via.passage.travelSeconds;
      if (comparison.via.travelSeconds + 10 > account.remaining) {
        row.reason = 'Insufficient time to return to main objective';
        continue;
      }
      const interim = fundingWindow(account, held, first);
      const main = fundingWindow(account, held, direct.passage.travelSeconds);
      row.extraTravel = +(comparison.via.travelSeconds - straight.travelSeconds).toFixed(6);
      row.extraExposure = +(comparison.via.exposedSeconds - straight.exposedSeconds).toFixed(6);
      row.balance = { hold: base.balance, direct: main.balance, via: interim.balance };
      row.sooner = [];
      account.prices.forEach(({ price }, i) => {
        const viaTime = interim.first[i];
        const directTime = main.first[i];
        if (viaTime != null && (directTime == null || viaTime < directTime))
          row.sooner.push({ price, via: viaTime, direct: directTime, hold: base.first[i] });
      });
    }
    return result.rows.length ? result : stop('No intermediate proposal');
  }

  /* G5h. Why a commitment produced an eligible comparison, or none (g5Diagnostics). A second reader of the same
     inputs opportunity() has: this HQ's delivered reports, its beliefs, its proposals and its own account. It never
     decides. The first reason is the one the review stopped at. The blockers are every condition that fails when
     each is tested by itself, so a count of them does not depend on the order of the tests. */
  const round = n => (Number.isFinite(n) ? +n.toFixed(3) : null);
  // The conditions that only a reported walk can meet.
  const WALKS = new Set([
    'first crossing unproven',
    'crossing read for other movers',
    'onward crossing unproven',
    'direct crossing unproven'
  ]);

  // A complete crossing can still prove nothing: its shelter was never measured, or it took too long to count on.
  function whyUnproven(proof) {
    if (!proof) return 'no movers';
    if (proof.reason !== 'complete') return proof.reason;
    return proof.travelSeconds > 150 ? 'crossing over 150 s' : 'exposure not measured';
  }
  // The onward leg, as this HQ was told of it.
  function crossing(rt, force, from, to) {
    const link = rt.reports.objectiveLink?.(from, to) ?? { access: 'unknown', reason: 'no link reader' };
    return {
      from,
      to,
      access: link.access,
      reason: link.access === 'reported-passable' ? null : whyUnproven(link),
      seconds: round(link.reportedSeconds),
      age: link.crossing ? round(rt.t - link.crossing.observedAt) : null
    };
  }

  // One proposal's evidence. `blockers` holds for any use of it. The rules for a shift apply only to a shift.
  function proposalEvidence(rt, force, old, course, row) {
    const o = rt.objectives.get(row.axis);
    const inbox = rt.reports[force] || {};
    const looked = eyesOn(rt, force, o);
    const stale = row.members.filter(m => !fresh(rt, inbox[m], true));
    const engaged = row.members.filter(m => !stale.includes(m) && contactState(rt, inbox[m], true) !== false);
    const ages = row.members.map(m => reportAge(rt, inbox[m])).filter(Number.isFinite);
    const shift = row.course === 'shift';
    // Read again for exactly these movers: axisChoice may have asked for more of them.
    const proof = row.members.length ? rt.reports.shiftAccess?.(row.axis, row.members) : null;
    const blockers = [];
    if (looked === Infinity) blockers.push('no current sighting');
    else if (row.opposition == null) blockers.push('opposition unknown');
    if (culminatedAny(rt, force, row.axis)) blockers.push('culminated');
    if (!row.members.length) blockers.push('no movers');
    if (stale.length) blockers.push('mover report stale');
    if (!(row.power.share >= EFFORT_SHARE)) blockers.push('concentration unproven');
    if (row.members.includes(rt.ext[old?.reserve])) blockers.push('reserve among movers');
    let reach = null;
    if (row.members.length) {
      const from = meanPos(
        rt,
        force,
        row.members.map(m => rt.ext.indexOf(m))
      );
      reach = dist(from.x, from.z, o.x, o.z);
    }
    if (shift) {
      const before = course.oppositionBefore;
      if (engaged.length) blockers.push('mover in contact');
      if (reach > REACH_M) blockers.push('beyond reach');
      if (row.opposition != null && !(row.opposition === 0 || (before != null && row.opposition < before)))
        blockers.push('not weaker than the current axis');
    }
    const proven = !!proof && usablePassage(proof);
    if (!proven) blockers.push('first crossing unproven');
    // The review needs the proposal's own reading. One that asked for more squads than would go proves nothing for these.
    else if (
      !usablePassage(row.passage) ||
      !matchingPassage(rt, force, row.passage, row.axis, new Set(row.members))
    )
      blockers.push('crossing read for other movers');
    // A rule of the general's that none of the above stands for, such as a recovery still running. The veto says which.
    if (row.veto && !/: foot access|^foot time/.test(row.veto) && blockers.every(b => WALKS.has(b)))
      blockers.push('other veto');
    return {
      plan: row.plan,
      axis: row.axis,
      course: row.course,
      veto: row.veto,
      blockers,
      evidence: {
        sightAge: Number.isFinite(looked) ? round(looked) : null,
        opposition: round(row.opposition),
        reach: round(reach),
        power: round(row.power.power),
        share: round(row.power.share),
        movers: row.members.slice(),
        moverReportAge: ages.length ? round(Math.max(...ages)) : null,
        stale,
        engaged,
        first: {
          from: proof?.origin ?? null,
          to: row.axis,
          access: proof?.access ?? 'unknown',
          reason: proven ? null : whyUnproven(proof),
          seconds: round(proof?.travelSeconds),
          age: proof?.observedAt == null ? null : round(rt.t - proof.observedAt)
        }
      }
    };
  }

  function opportunityAudit(rt, force, old, course, why, followOn, review) {
    const mine = sideOf(rt, force);
    const main = mainObjective(rt);
    const direct = course.candidates.find(r => r.plan === 'direct');
    const account = review ? 'available' : 'missing';
    const held = !!main && ownerOf(rt, force, main.id) === mine;
    // Everything on the map as this HQ believes it, proposed or not.
    const objectives = objectiveList(rt).map(o => {
      const looked = eyesOn(rt, force, o);
      const owner = ownerOf(rt, force, o.id);
      return {
        id: o.id,
        role: o === main ? 'main' : owner === mine ? 'held' : 'intermediate',
        owner,
        sightAge: Number.isFinite(looked) ? round(looked) : null,
        opposition: round(opposition(rt, force, o))
      };
    });
    const head = direct && old ? proposalEvidence(rt, force, old, course, direct) : null;
    const blockers = [];
    if (!review) blockers.push('account missing');
    if (!old) blockers.push('opening plan');
    if (course.defended?.rejectedFollowOn) blockers.push('follow-on veto');
    if (held) blockers.push('main objective held');
    else if (!direct) blockers.push('no main objective');
    if (direct && !direct.legal) blockers.push('direct proposal vetoed');
    if (direct && old && direct.opposition == null) blockers.push('main opposition unknown');
    if (direct && direct.opposition != null && direct.opposition <= 0) blockers.push('main reported empty');
    if (head?.blockers.some(b => WALKS.has(b))) blockers.push('direct crossing unproven');
    const rows = [];
    // Before the first plan nothing has been reported, and with the main objective held nothing is postponed.
    for (const via of old && direct ? course.candidates : []) {
      if (!via.plan || via === direct) continue;
      const row = proposalEvidence(rt, force, old, course, via);
      const said = review?.rows.find(r => r.axis === via.axis);
      const same =
        via.members.length === direct.members.length && via.members.every(m => direct.members.includes(m));
      if (!same) row.blockers.push('different movers');
      if (via.opposition != null && direct.opposition != null && via.opposition >= direct.opposition)
        row.blockers.push('not weaker than the main objective');
      const onward = crossing(rt, force, via.axis, direct.axis);
      if (onward.access !== 'reported-passable') row.blockers.push('onward crossing unproven');
      if (row.evidence.first.from && head.evidence.first.from !== row.evidence.first.from)
        row.blockers.push('different origin');
      row.evidence.onward = onward;
      row.eligible = !!said && !said.reason;
      row.reason = row.eligible ? null : said ? said.reason : review?.reason || 'Account unavailable';
      // Nothing above failed, so the review met a finer rule. Its own words are the reason.
      if (!row.eligible && !row.blockers.length && !blockers.length) row.blockers.push(row.reason);
      row.funding = row.eligible
        ? 'assessed'
        : !review
          ? 'account missing'
          : row.evidence.first.seconds == null || head.evidence.first.seconds == null
            ? 'travel time unknown'
            : 'not reached';
      // All but proof of the three walks. A veto of the straight way counts when it rests on the walk as well.
      row.onlyWalks =
        !row.eligible &&
        [...row.blockers, ...head.blockers].every(b => WALKS.has(b)) &&
        blockers.every(b => WALKS.has(b) || b === 'direct proposal vetoed');
      rows.push(row);
    }
    return {
      at: rt.t,
      why,
      selected: followOn ? 'next' : course.selected,
      account,
      main: main?.id ?? null,
      reason: review ? review.reason || null : 'Account unavailable',
      blockers,
      objectives,
      direct: head,
      rows,
      eligible: rows.filter(r => r.eligible).length
    };
  }

  /* g5Estimates (spec 021). The same question on estimates: would taking another objective first have paid sooner than going
     straight for the main one? A second reading beside the review above, read by nothing in the battle. The squads are the same
     for both ways, in contact or not: those of the straight way, or of the attack under way when there is none. Their marches
     come from the map (tripTimes' pace), with GATHER_S for squads that have to leave a fight first. What the enemy has there
     still has to be seen: unknown stays unknown. It says nothing about shelter, losses or the odds of taking it. */
  const GATHER_S = 60; // s an attack takes to break off and gather (spec 018: 45 to 70)
  function estimatedReview(rt, force, old, course) {
    const mine = sideOf(rt, force),
      main = mainObjective(rt),
      account = rt.reports.account?.(),
      inbox = rt.reports[force] || {},
      there = main ? opposition(rt, force, main) : null,
      out = { at: rt.t, main: main?.id ?? null, reason: null, rows: [] },
      stop = reason => ({ ...out, reason });
    if (!account || account.at !== rt.t || account.side !== mine) return stop('account missing');
    if (!old) return stop('opening plan');
    if (!main || ownerOf(rt, force, main.id) === mine) return stop('main objective held');
    if (there == null) return stop('main objective not in sight');
    if (there <= 0) return stop('main reported empty');
    const direct = course.candidates.find(r => r.plan === 'direct'),
      movers = direct?.members.length ? direct.members : (old.effort || []).map(j => rt.ext[j]);
    if (!movers.length) return stop('no squads to go');
    if (!movers.every(m => fresh(rt, inbox[m], true))) return stop('squad report stale');
    const power = movers.reduce((n, m) => n + inbox[m].size * inbox[m].strength, 0);
    if (!(power > 0)) return stop('strength unknown');
    // The last of them to arrive counts: they go together.
    const march = (from, o) => {
      const way = rt.reports.trip?.(from.x, from.z, o.x, o.z);
      return way ? Math.max(0, way.walk - o.r) / PACE : Infinity;
    };
    const engaged = movers.filter(m => contactState(rt, inbox[m], true) !== false).length,
      leave = id => (engaged && old.focus !== id ? GATHER_S : 0),
      all = o => leave(o.id) + Math.max(...movers.map(m => march(inbox[m], o))),
      straight = all(main);
    if (!Number.isFinite(straight)) return stop('no way by the map');
    const held = heldBy(rt, force).length,
      window = travel => fundingWindow(account, held, travel),
      none = window(null),
      go = window(straight);
    out.movers = movers.slice();
    out.engaged = engaged;
    out.power = round(power);
    out.opposition = round(there);
    out.straight = round(straight);
    for (const o of objectiveList(rt)) {
      if (o === main || ownerOf(rt, force, o.id) === mine) continue;
      const seen = eyesOn(rt, force, o),
        row = { axis: o.id, opposition: round(opposition(rt, force, o)), reason: null };
      out.rows.push(row);
      if (row.opposition == null) row.reason = 'no current sighting';
      // Rounded alike: where the same enemy is seen from both, neither is the weaker one.
      else if (row.opposition >= out.opposition) row.reason = 'not weaker than the main objective';
      if (row.reason) continue;
      const first = all(o),
        onward = march(o, main);
      if (!Number.isFinite(first + onward)) row.reason = 'no way by the map';
      else if (first + onward + 10 > account.remaining) row.reason = 'too little time left';
      if (row.reason) continue;
      const via = window(first);
      row.sightAge = Number.isFinite(seen) ? round(seen) : null;
      row.seconds = { first: round(first), onward: round(onward) };
      row.extraTravel = round(first + onward - straight);
      row.exposure = null; // nobody has walked it
      row.culminated = culminatedAny(rt, force, o.id);
      row.balance = { hold: none.balance, direct: go.balance, via: via.balance };
      row.sooner = account.prices.flatMap(({ price }, i) =>
        via.first[i] != null && (go.first[i] == null || via.first[i] < go.first[i])
          ? [{ price, via: via.first[i], direct: go.first[i], hold: none.first[i] }]
          : []
      );
    }
    if (!out.rows.length) out.reason = 'nothing else to take';
    return out;
  }

  /* What the reports this HQ has now could support, whether or not it is committing a plan. Asked by the offline
     census alone: nothing in a battle calls it. Each step needs the one before, and none looks at who would move. */
  function opportunityEvidence(rt, force) {
    const main = mainObjective(rt);
    const mine = sideOf(rt, force);
    const out = { main: main?.id ?? null, depth: 'main objective held', stops: [] };
    if (!main || ownerOf(rt, force, main.id) === mine) return out;
    const there = opposition(rt, force, main);
    const ground = rt.reports.ground?.[force] || [];
    const from = axis =>
      new Set(
        ground
          .filter(r => r.axis === axis && r.kind === 'traversed' && rt.t - r.observedAt <= EVIDENCE_AGE)
          .map(r => r.approach)
      );
    const straight = from(main.id);
    out.opposition = there;
    out.crossings = straight.size;
    for (const o of objectiveList(rt)) {
      if (o === main || ownerOf(rt, force, o.id) === mine) continue;
      const op = opposition(rt, force, o);
      const first = from(o.id);
      out.stops.push({
        axis: o.id,
        opposition: op,
        weaker: op != null && there != null && op < there,
        first: first.size > 0,
        onward: straight.has(o.id),
        shared: [...first].some(a => straight.has(a))
      });
    }
    const some = test => out.stops.some(test);
    out.depth =
      there == null
        ? 'main objective not in sight'
        : there <= 0
          ? 'main objective reported empty'
          : !some(s => s.opposition != null)
            ? 'no stop in sight'
            : !some(s => s.weaker)
              ? 'no weaker stop'
              : !some(s => s.weaker && s.onward)
                ? 'no crossing from the stop to the main objective'
                : !some(s => s.weaker && s.onward && s.shared)
                  ? 'no shared origin'
                  : 'evidence complete';
    return out;
  }

  // Use the actual G4 candidates from this commitment, never an earlier brief.
  // Record why same-effect comparisons stop. This cannot admit a rejected plan.
  function defendedCourses(rt, force, old, scored, course, avail, override) {
    const sights = rt.flags.strongpointShelter ? [] : null;
    const sites = strongpoints(rt, force, old, sights).sites;
    if (!sites.length) return false;
    const rows = course.candidates;
    const observations = [];
    for (const entry of scored) {
      const [axis] = entry.steps;
      const works = sites.filter(w => w.axis === axis);
      if (!works.length) continue;
      const effect = entry.steps[entry.steps.length - 1];
      const via = rows.find(r => r.plan === entry.id);
      const straight = scored.find(e => e.steps.length === 1 && e.steps[0] === effect);
      const direct = straight && rows.find(r => r.plan === straight.id);
      const holdScore =
        rt.flags.strongpointLinks || (axis !== effect && straight)
          ? scorePlan(rt, force, { steps: [] }, avail).score
          : null;
      const comparison =
        axis === effect
          ? 'terminal objective'
          : compareApproaches(
              rt,
              force,
              old,
              via,
              direct,
              straight && straight.raw < holdScore + PLAN_MARGIN - 1e-9
            );
      observations.push({
        plan: entry.id,
        axis,
        effect,
        comparison,
        sites: works.map(w => ({ site: w.site, source: w.source, age: rt.t - w.observedAt })),
        direct: direct?.plan || null,
        veto: via.veto,
        directVeto: direct?.veto || null,
        ...(rt.flags.strongpointLinks
          ? { links: objectiveLinks(rt, force, old, scored, rows, via, effect, holdScore, sights) }
          : {})
      });
    }
    // Keep the arbiter's complete result, including its roster and garrison.
    // A follow-on can name the same objective with a different set of squads.
    const blocked = !!override && sites.some(w => w.axis === override[0]);
    if (observations.length || blocked)
      course.defended = { observations, rejectedFollowOn: blocked ? override.slice() : null };
    return blocked;
  }

  /* Weigh the plans and commit one. The plan in hand keeps PLAN_MARGIN.
     The plan keeps its main effort and the reserve's state when it is the
     same plan. */
  function commitPlan(rt, force, why, next) {
    var old = rt.plans[force] || null,
      reserve = reserveOf(rt, force),
      reserveOut = !!(old && old.reserveOut),
      kids = livingChildren(rt, force),
      avail = [];
    for (var k = 0; k < kids.length; k++) if (reserveOut || kids[k] !== reserve) avail.push(kids[k]);
    const picture = rt.flags.reportedPower ? powerPicture(rt, force, kids, old, reserve, reserveOut) : null;
    var options = planOptions(rt, force),
      scored = [];
    // A recovery that is over argues for no axis and against none.
    const weighed = regained(rt, force, old)
      ? { ...old, consolidate: null, holdAt: Object.create(null) }
      : old;
    const proposals = departureProposals(rt, force, weighed, options, picture);
    // What is left of the plan in hand (going on to B after A is "direct" now).
    const left = old && old.steps.slice(old.step);
    /* renewedAttack: an attack on the same objective is the same attack, whatever he means to take after it. When he lost the main
       objective meanwhile that one came last in every plan, so none was the plan in hand. His squads were in contact and could not
       be picked for a new one, and an attack with nobody in it was called off at once. */
    const goesOn = opt => rt.flags.renewedAttack && left.length > 0 && left[0] === opt.steps[0];
    for (var q = 0; q < options.length; q++) {
      var opt = options[q],
        r = scorePlan(rt, force, opt, proposals?.get(opt.steps[0])?.effort || avail),
        kept = !!left && (sameSteps(left, opt.steps) || goesOn(opt));
      scored.push({
        id: opt.id,
        steps: opt.steps,
        score: +(r.score + (kept ? PLAN_MARGIN : 0)).toFixed(3),
        terms: r.terms,
        kept: kept
      });
    }
    var axis = rt.flags.axisLedger ? axisChoice(rt, force, weighed, scored, avail, proposals) : null;
    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    var best = scored[0];
    if (axis && axis.source) {
      // Off a culminated axis: the best legal shift (each beat consolidating by PLAN_MARGIN), else consolidate.
      best = axis.consolidate;
      for (var b = 0; b < scored.length; b++) {
        var cand = scored[b];
        if (
          cand !== axis.consolidate &&
          cand.legal &&
          (best === axis.consolidate ||
            cand.raw > best.raw ||
            (rt.flags.shiftAccess && cand.raw === best.raw && saferShift(cand, best)))
        )
          best = cand;
      }
    } else if (axis)
      for (var b2 = 0; b2 < scored.length; b2++)
        if (scored[b2].legal !== false) {
          best = scored[b2];
          break;
        }
    // On an active attack the sorted scores already include the margin for
    // staying. A legal stay tied with the best shift keeps the attack on its
    // axis; only shifts that strictly beat every stay are compared.
    if (rt.flags.shiftTies && axis && axis.attacking && best.passage) {
      var safer = best,
        stay = null;
      for (var iTie = 0; iTie < scored.length; iTie++) {
        var other = scored[iTie];
        if (other.score < best.score) break;
        if (other.legal === false) continue;
        if (other.steps[0] === axis.attacking) {
          if (!stay || other.kept) stay = other;
          if (other.kept) break;
          continue;
        }
        if (saferShift(other, safer)) safer = other;
      }
      best = stay || safer;
    }
    var course = null,
      courseMembers = null;
    if (rt.flags.courseChoice) {
      var decision = chooseCourse(rt, force, weighed, best, scored, axis, avail, picture, why, proposals);
      best = decision.best;
      course = decision.course;
      courseMembers = decision.members;
    }
    // nextObjective: holding outscores the attack he went on to as well. Only the ledger or a better attack ends that one.
    let underWay =
      !next && old?.next && !best.steps.length && !best.consolidate
        ? scored.find(e => e.kept && e.steps.length)
        : null;
    if (
      rt.flags.strongpointCourses &&
      old &&
      defendedCourses(rt, force, old, scored, course, avail, next?.steps || underWay?.steps)
    ) {
      next = null;
      underWay = null;
    }
    if (rt.flags.g5Opportunity && course) {
      const hold = scorePlan(rt, force, { steps: [] }, avail).score;
      const report = opportunity(rt, force, old, course, scored, hold);
      if (report) course.opportunity = report;
      // The record is kept outside: the general has no use for it.
      rt.reports.noteOpportunity?.(
        opportunityAudit(rt, force, old, course, why, !!(next || underWay), report),
        rt.flags.g5Estimates ? estimatedReview(rt, force, old, course) : null
      );
    }
    if (next || underWay) {
      best = underWay || scored.find(e => sameSteps(e.steps, next.steps));
      course = { ...course, selected: 'next' };
      courseMembers = next?.members;
    }
    var same = best.kept && !next;
    var P = {
      id: best.id,
      steps: best.steps,
      step: 0,
      main: mainObjective(rt) ? mainObjective(rt).id : null,
      committedAt: rt.t,
      why: why,
      score: best.score,
      considered: scored,
      // nextObjective: an attack's squads are not the size of a defence, so a win counts them again.
      effort: courseMembers
        ? courseMembers
        : same && !(rt.flags.nextObjective && old.steps.length && !best.steps.length)
          ? old.effort.slice()
          : [],
      garrison: next ? next.garrison : old ? old.garrison : Object.create(null),
      sent: old ? old.sent : Object.create(null), // squad -> the objective he last ordered it to
      guess: old ? old.guess : Object.create(null), // squad -> that order came before its first report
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
    // renewedAttack: the newest squad he had when he went over to the attack (thinned).
    if (rt.flags.renewedAttack && P.steps.length)
      P.chosenWith = old?.steps.length ? old.chosenWith : kids[kids.length - 1];
    if (rt.flags.selectiveCommitment && P.steps.length) {
      if (proposals && courseMembers) {
        P.departure = { at: rt.t, axis: best.steps[0], members: courseMembers.map(j => rt.ext[j]) };
        course.departure = P.departure;
      } else if (same && old.departure) {
        P.departure = old.departure;
        if (course) course.departure = P.departure;
      }
    }
    if (next || (same && old.next)) P.next = true;
    // Keep the original roster in the brief, without reusing its authority.
    if (rt.flags.coordinatedAssault && same && old?.wave) P.wave = old.wave;
    if (rt.flags.openingCommitment && old?.opening) P.opening = old.opening;
    if (picture) P.reportedPower = picture;
    if (course) P.courseChoice = course;
    /* The reserve's named trigger. Attacking: the main effort on its first
       objective (the reserve goes on with it), or down to 60% (it is
       reinforced). Holding: the enemy at an objective held. Retaking
       after a loss: now. */
    P.trigger = /^lost /.test(why) ? 'now' : P.steps.length ? 'onFirst' : 'attacked';
    if (axis) axisCommit(rt, force, old, P, best);
    if (axis && g2On(rt) && old && old.consolidate && !P.consolidate) consolidationExit(rt, force, old, P);
    P.focus = planFocus(rt, force, P);
    // approachBarrage: one salvo an attack, however often its plan is weighed again. freeMarch: and one way to go about it.
    if (old?.salvo && P.steps.length && P.focus === old.salvo.axis) P.salvo = old.salvo;
    if (old?.march && P.steps.length && P.focus === old.march) P.march = old.march;
    if (old?.errand) P.errand = old.errand;
    if (old?.line) P.line = old.line;
    if (same && old?.away) P.away = old.away;
    var fo = P.focus ? rt.objectives.get(P.focus) : null;
    P.threatAt = fo ? believedThreat(rt, force, fo) : 0;
    logPlan(P, { t: +rt.t.toFixed(1), why: why, id: P.id, score: P.score, kept: same });
    rt.plans[force] = P;
    rt.trace(force, 'plan', why + ' -> ' + P.id + (same ? ' (kept)' : ''), P.score);
    if (course)
      rt.trace(
        force,
        'course',
        course.selected + ' at ' + (P.focus || P.consolidate || 'local') + ': ' + why
      );
    // A displacement off an axis he was attacking: the destination's evidence, staying on that axis the alternative.
    if (axis && !axis.source && axis.attacking && best.steps.length && best.steps[0] !== axis.attacking)
      rt.trace(
        force,
        'axis',
        'shift from ' +
          axis.attacking +
          ' to ' +
          best.steps[0] +
          ': ' +
          best.dest +
          ', staying on ' +
          axis.attacking +
          ' the alternative (' +
          why +
          ')',
        best.score
      );
    if (axis && axis.source) {
      var notes = [];
      for (var n = 0; n < scored.length; n++) if (scored[n].whyNot) notes.push(scored[n].whyNot);
      if (P.consolidate)
        rt.trace(
          force,
          'axis',
          'consolidate at ' + P.consolidate + ': no legal destination (' + (notes.join('; ') || 'none') + ')',
          P.score
        );
      else
        rt.trace(
          force,
          'axis',
          'shift from ' +
            axis.source +
            ' to ' +
            best.steps[0] +
            ': ' +
            best.dest +
            ', ' +
            best.raw.toFixed(2) +
            ' against consolidating ' +
            axis.consolidate.raw.toFixed(2),
          best.raw
        );
    }
    return P;
  }
  /* axisLedger: what the plan keeps of the ledger's choice. Consolidating, the main effort that was
     attacking holds the ground it last reported (each squad's place kept while it holds). */
  function axisCommit(rt, force, old, P, best) {
    P.consolidate = best.consolidate || null;
    P.refocusAt = old && old.refocusAt != null ? old.refocusAt : -1e9; // when the focus last moved
    P.heldAtStart = old ? old.heldAtStart : heldBy(rt, force); // what he held when he made his first plan
    P.support = old && old.support ? old.support : Object.create(null);
    P.offAxis = old && old.offAxis ? old.offAxis : Object.create(null);
    P.supportEnd = old && old.supportEnd ? old.supportEnd : Object.create(null); // squad -> when its last mission ended
    P.supportOf = old && old.supportOf ? old.supportOf : Object.create(null); // squad -> the focus its mission supports
    P.g2 = old && old.g2 ? old.g2 : undefined; // G2: squad -> its distress mission
    P.g2log = old && old.g2log ? old.g2log : undefined; // G2: squad -> when its last mission began
    P.eyesGiven = old && old.eyesGiven ? old.eyesGiven : undefined; // G2: objective -> the consolidation its eyes mission was in
    var going = old && old.consolidate && old.consolidate === P.consolidate;
    P.holdAt = going && old.holdAt ? old.holdAt : Object.create(null);
    if (P.departure && old?.holdAt)
      for (const j of Object.keys(old.holdAt)) if (!P.effort.includes(+j)) P.holdAt[j] = old.holdAt[j];
    if (rt.flags.boundedProbe && old?.probes) P.probes = old.probes;
    if (rt.flags.boundedProbe && old?.probe) {
      if (going) P.probe = old.probe;
      else if (old.probe.endedAt == null) {
        old.probe.endedAt = rt.t;
        old.probe.reason = 'superseded';
      }
    }
    if (rt.flags.holderRelease && going && old.holderReleased) P.holderReleased = old.holderReleased;
    if (P.consolidate && !going && old)
      for (var k = 0; k < old.effort.length; k++)
        if (rt.i.alive[old.effort[k]]) P.holdAt[old.effort[k]] = groupPos(rt, old.effort[k]);
    if (P.consolidate) {
      P.effort = [];
      P.consolidatedAt = going ? old.consolidatedAt : rt.t;
      if (rt.flags.recoveryBarrage)
        P.failedPush = going
          ? old.failedPush
          : !!(
              old?.steps.length &&
              old.step < old.steps.length &&
              old.focus === P.consolidate &&
              ownerOf(rt, force, old.focus) !== sideOf(rt, force) &&
              (culminatedAny(rt, force, old.focus) || old.distressBreak || /^main effort spent/.test(P.why))
            );
      // The consolidation was entered on the ledger's own culmination, not only on a squad's report
      // (culminatedAt). Only such a consolidation ends when the axis reopens: axisCulminated was false at
      // the start of one entered on a squad's report, and the reopen check would end it at once (Ergo #1151).
      P.consolidatedCulminated = going
        ? old.consolidatedCulminated
        : axisCulminated(rt, force, P.consolidate);
      if (rt.flags.resumedAssault) {
        P.consolidatedThreat = going
          ? old.consolidatedThreat
          : opposition(rt, force, rt.objectives.get(P.consolidate));
        P.consolidatedPower = going ? old.consolidatedPower : forcePower(rt, force);
      }
      // G2: what each squad of his reported when it began, against which its end is named (consolidationExit)
      P.consolSnap = going ? old.consolSnap : g2On(rt) ? reportSnap(rt, force) : undefined;
    }
  }
  function reportSnap(rt, force) {
    var reps = rt.reports[force] || {},
      kids = livingChildren(rt, force),
      out = Object.create(null);
    for (var k = 0; k < kids.length; k++) {
      var r = reps[rt.ext[kids[k]]];
      if (r)
        out[kids[k]] = {
          x: r.x,
          z: r.z,
          contact: contactState(rt, r),
          posture: r.posture || null,
          str: r.strength || 0
        };
    }
    return out;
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
  // resumedAssault: he has the objective he was recovering from failing to take, so the recovery is over.
  function regained(rt, force, P) {
    return !!(
      rt.flags.resumedAssault &&
      P?.consolidate &&
      ownerOf(rt, force, P.consolidate) === sideOf(rt, force)
    );
  }
  // What in the force's beliefs breaks the plan, or null.
  function planBroken(rt, force, P, pending) {
    var mine = sideOf(rt, force);
    for (var h = 0; h < P.held.length; h++) {
      var ow = ownerOf(rt, force, P.held[h]);
      if (ow !== mine && ow !== 'neutral') return 'lost ' + P.held[h];
    }
    if (regained(rt, force, P)) return P.consolidate + ' taken while recovering';
    var held = rt.t - P.committedAt >= PLAN_HOLD;
    if (P.steps.length) {
      var S = P.steps[P.step],
        o = rt.objectives.get(S),
        reps = rt.reports[force] || {};
      if (onGoal(rt, force, P)) return null;
      for (var k = 0; k < P.effort.length; k++) {
        var r = reps[rt.ext[P.effort[k]]];
        if (r?.culminated?.obj === S && r.culminated.t > P.committedAt && !joining(rt, force, S))
          return 'main effort culminated at ' + S;
      }
      // G2: every squad of the main effort on a distress mission: the axis goes back to the arbiter.
      if (g2On(rt) && P.distressBreak) return P.distressBreak;
      if (rt.flags.axisLedger) {
        var L = ledgerOf(rt, force),
          cm = L.culm[S];
        if (cm && cm.t > P.committedAt && axisCulminated(rt, force, S) && rt.t - L.brokeAt >= AXIS_DWELL)
          return 'axis culminated at ' + S;
      }
      if (held && P.effort.length && effortStrength(rt, force, P) < 0.4) return 'main effort spent at ' + S;
      if (held && believedThreat(rt, force, o) - P.threatAt >= 1.0) return 'stronger than believed at ' + S;
      // No new timer or failure classification. The selected alternative
      // consumes the stopped course and retains the ordinary dwell rules.
      if (held && stoppedCourse(rt, force, P)) return 'coordinated assault stopped at ' + S;
      return null;
    }
    /* axisLedger, consolidating: until an attack is legal and beats consolidating by PLAN_MARGIN on fresh
       evidence (the axis consolidated on is one again once its culmination is over), weighed AXIS_DWELL s
       after consolidating at the earliest. The clock alone does not resume the attack. */
    /* The axis consolidated on has reopened, on G1's own changed-balance rule (axisCulminated, reopened): the
       consolidation ends and the plans are weighed as usual (Sol 8069779380, (a)). No trigger and no threshold
       of its own; traced with the report that reopened it. (Before, a reopened axis never ended a consolidation:
       legalShift weighs only shifts off an axis still culminated.) Ergo's #1151 guards come with it: only a
       consolidation entered on the ledger's own culmination ends so (one entered on a squad's report of its
       attack culminating has no ledger record to reopen, and would end at once), not inside AXIS_DWELL s, and
       the record that reopened stays reopened (reopenedRec): its balance flickering back is no new culmination. */
    if (
      rt.flags.axisLedger &&
      P.consolidate &&
      P.consolidatedCulminated &&
      rt.t - P.consolidatedAt >= AXIS_DWELL &&
      !axisCulminated(rt, force, P.consolidate) &&
      (!rt.flags.courseChoice || legalShift(rt, force, P))
    ) {
      rt.trace(
        force,
        'axis',
        'consolidation at ' + P.consolidate + ' reopens: ' + reopenEvidence(rt, force, P.consolidate)
      );
      var cm = ledgerOf(rt, force).culm[P.consolidate];
      if (cm) ledgerOf(rt, force).reopenedRec[P.consolidate] = cm.t;
      return 'the balance at ' + P.consolidate + ' changed';
    }
    if (rt.flags.axisLedger && P.consolidate && rt.t - P.consolidatedAt >= AXIS_DWELL) {
      var dest = legalShift(rt, force, P, pending);
      if (dest) return 'a destination at ' + dest;
    }
    // Holding: the enemy now believed more at another objective held (the focus would move).
    if (held && P.focus && !(rt.flags.axisLedger && rt.t - P.refocusAt < AXIS_DWELL)) {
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
  /* G6 live (cohesionHold, on top of cohesionReports): a squad whose delivered polls show distress, or that the HQ
     has yet to see recover, is kept out of a new assault (FR-003). One already in the attack stays (effortFit's
     first caller). Ordinary G5 battles use this hold. ?cohesionHold=0 keeps reports alone. */
  function shaken(rt, j) {
    if (!rt.flags.cohesionHold) return false;
    var c = rt.reports.cohesion && rt.reports.cohesion[rt.ext[j]];
    return !!(c && (c.protected || c.distress || c.awaitingRecovery));
  }
  function effortFit(rt, force, P, j) {
    var r = (rt.reports[force] || {})[rt.ext[j]];
    if (!rt.i.alive[j] || P.garrison[j] != null) return false;
    if (g2On(rt) && onMission(rt, P, j)) return false; // on a distress mission (G2)
    if (r && r.strength < 0.3) return false;
    return !(r && r.culminated && r.culminated.obj === P.focus && rt.t - r.culminated.t < 150);
  }
  // Size only the original assignment. Before any sitreps exist we can
  // budget squad slots, never men. In the worst case all lifts take members
  // of the main effort. A protected withdrawal still counts against it.
  // Actual concentration continues to come from powerPicture on every review.
  function openingRoster(rt, P, free, usual) {
    const line = free.length;
    const lifts = Math.min(line, rt.reports.issuedLifts || 0);
    let wanted = usual;
    const cases = [];
    for (let riding = 0; riding <= lifts; riding++) {
      const foot = line - riding;
      for (let protectedCount = 0; protectedCount <= Math.min(1, foot); protectedCount++) {
        const needed = riding + protectedCount + Math.ceil(EFFORT_SHARE * foot);
        cases.push({ riding, protectedCount, needed, feasible: foot > 0 && needed <= line });
        wanted = Math.max(wanted, needed);
      }
    }
    const count = Math.min(wanted, line);
    P.opening = {
      at: rt.t,
      axis: P.focus,
      reserve: rt.ext[P.reserve],
      line,
      usual,
      lifts,
      cases,
      members: free.slice(0, count).map(j => rt.ext[j])
    };
    const initial = P.courseChoice.candidates.find(c => c.course === 'initial' && c.plan === P.id);
    if (initial) initial.members = P.opening.members.slice();
    return count;
  }
  // G7b. Only the current own-side RF snapshot can establish arrival. A pending
  // replacement, the promise of a flight and the name of a squad confer no credit.
  function currentLogistics(rt, force) {
    const rf = rt.reports.logistics;
    if (
      rf?.enabled !== true ||
      !Number.isSafeInteger(rf.epoch) ||
      rf.side !== sideOf(rt, force) ||
      rf.epoch !== rt.reports.logisticsEpoch ||
      rf.at !== rt.t
    )
      return null;
    return rf;
  }
  // G7c. A trip can start and finish between reviews. The last report
  // before boarding cannot place the squad on foot after release.
  function mobilityVeto(rt, force, squad, report, observedAt) {
    if (!rt.flags.logisticsMobility) return null;
    const m = currentLogistics(rt, force)?.mobility;
    if (!Array.isArray(m?.busy) || !m.released || typeof m.released !== 'object' || Array.isArray(m.released))
      return 'unknown mobility';
    if (m.busy.includes(squad)) return 'transport committed';
    if (Object.prototype.hasOwnProperty.call(m.released, squad)) {
      const end = m.released[squad];
      if (!Number.isFinite(end) || end < 0 || end > rt.t) return 'unknown mobility';
      if (!fresh(rt, report, true) || !(report.src > end) || (observedAt != null && !(observedAt > end)))
        return 'await post-trip report';
    }
    return report?.transit === 0 ? null : 'await foot report';
  }
  function receiptsAtReview(rt, force) {
    const rf = currentLogistics(rt, force);
    if (!Array.isArray(rf?.arrivals)) return null;
    const receipts = new Map(),
      ids = new Set();
    for (const e of rf.arrivals) {
      if (
        e?.kind !== 'arrival' ||
        !e.id ||
        !e.squad ||
        !Number.isFinite(e.at) ||
        e.at < 0 ||
        e.at > rt.t ||
        ids.has(e.id) ||
        receipts.has(e.squad)
      )
        return null;
      ids.add(e.id);
      receipts.set(e.squad, e);
    }
    return receipts;
  }

  // Use G3's measured crossing only for the actual mover. Its age is distinct
  // from the age of the arrival and from the existing G5 joining deadline.
  function reinforcementTiming(rt, force, P, receipts, squad, report, route, there, joins, blocked) {
    if (!receipts) return { veto: 'RF uncertainty' };
    const receipt = receipts.get(squad);
    const veto = mobilityVeto(rt, force, squad, report);
    if (!receipt && veto) return { veto };
    if (!receipt) return joins ? { veto: 'unconfirmed landing' } : null;
    const age = rt.t - receipt.at;
    const row = { arrival: receipt.id, age, pastAssignmentWindow: age > 30 };
    if (joins && (receipt.area !== 'airborne' || receipt.at > ledgerOf(rt, force).second.at))
      return { ...row, veto: 'unconfirmed landing' };
    if (blocked) return { ...row, veto: 'stalled' };
    if (veto) return { ...row, veto };
    if (!fresh(rt, report, true) || report.src < receipt.at || report.transit !== 0)
      return { ...row, veto: 'await foot report' };
    if (reportedShut(route)) return { ...row, veto: 'closed' };
    if (there) return { ...row, travel: 0 };
    const eta = route.footEta;
    const matched =
      usablePassage(route) &&
      matchingPassage(rt, force, route, P.focus, new Set([squad])) &&
      eta.sources.fixes[0].observedAt === report.src &&
      eta.sources.fixes[0].receivedAt === report.t &&
      Number.isFinite(eta.secondsFromDeparture) &&
      eta.secondsFromDeparture > 0;
    if (!matched) return { ...row, veto: 'unknown passage' };
    row.travel = eta.secondsFromDeparture;
    if (joins) {
      row.deadline = ledgerOf(rt, force).second.at + JOIN_S;
      const lead = rt.reports.stepLead;
      if (!(Number.isFinite(lead) && lead >= 0)) return { ...row, veto: 'unknown order delay' };
      row.expectedAt = rt.t + lead + row.travel;
      if (row.expectedAt >= row.deadline) row.veto = 'late';
    }
    return row;
  }

  function fillEffort(rt, force, P, preview, selection) {
    var keep = [];
    for (var k = 0; k < P.effort.length; k++)
      if (effortFit(rt, force, P, P.effort[k])) keep.push(P.effort[k]);
    P.effort = keep;
    if (!P.focus) return;
    var axis = !!rt.flags.axisLedger;
    // axisLedger: no more men into a culminated axis.
    if (axis && P.steps.length && culminatedAny(rt, force, P.focus)) return;
    var fo = rt.objectives.get(P.focus),
      kids = livingChildren(rt, force),
      free = [];
    for (var q = 0; q < kids.length; q++) {
      var s = kids[q];
      if (selection && !selection.clear.has(rt.ext[s])) continue;
      if (P.effort.indexOf(s) >= 0 || (!P.reserveOut && s === P.reserve) || !effortFit(rt, force, P, s))
        continue;
      if (P.steps.length && shaken(rt, s)) continue; // G6: its own reports show it cracking; it joins no new assault
      if (rt.flags.coordinatedAssault && P.steps.length && s === P.reserve) continue;
      if (axis && P.consolidate && P.holdAt[s]) continue; // consolidating: it holds its ground
      free.push(s);
    }
    var share = P.steps.length ? EFFORT_SHARE : HOLD_SHARE,
      want = Math.max(1, Math.ceil((free.length + P.effort.length) * share));
    free.sort(function (a, b) {
      var pa = groupPos(rt, a),
        pb = groupPos(rt, b);
      return dist(pa.x, pa.z, fo.x, fo.z) - dist(pb.x, pb.z, fo.x, fo.z) || a - b;
    });
    var blocked = false;
    if (axis && P.steps.length) {
      var st = rt.ledgers && rt.ledgers[force] ? rt.ledgers[force].last[P.focus] : null;
      blocked = !!(st && st.contact >= 0.5 && st.ground < 15);
    }
    if (
      rt.flags.courseChoice &&
      !preview &&
      P.steps.length &&
      P.courseChoice &&
      !(P.courseChoice.selected === 'initial' && rt.t === P.committedAt && !P.effort.length)
    ) {
      const picture = powerPicture(rt, force, kids, P, P.reserve, P.reserveOut);
      const current = coursePower(picture, rt, P.effort);
      const reinforcement = [];
      const receipts = rt.flags.logisticsTiming ? receiptsAtReview(rt, force) : null;
      const st = rt.ledgers && rt.ledgers[force] ? rt.ledgers[force].last[P.focus] : null;
      const gain = st && st.age <= EVIDENCE_HOT && st.ground >= 20 && st.cost < 1 && st.contact >= 0.5;
      for (const j of free) {
        const row = picture.rows.find(r => r.source === rt.ext[j]);
        const report = (rt.reports[force] || {})[rt.ext[j]];
        const route = coursePassage(rt, P.focus, [j]);
        const alreadyThere =
          fresh(rt, report, true) &&
          report.transit === 0 &&
          report.order === P.focus &&
          dist(report.x, report.z, fo.x, fo.z) <= fo.r;
        // renewedAttack: a squad as near to the enemy there as those in the attack goes in with them, in contact or not.
        const beside =
          rt.flags.renewedAttack &&
          fresh(rt, report, true) &&
          report.transit === 0 &&
          dist(report.x, report.z, fo.x, fo.z) <= fo.r + EYES_M;
        // twoSides: the men of his flight go to his main attack, however many are in it, by any way open on his map.
        const joins = joining(rt, force, P.focus) && ledgerOf(rt, force).second.squads.includes(rt.ext[j]);
        // G7 constrains new reinforcement proposals only. Keep the original denominator.
        const timing = rt.flags.logisticsTiming
          ? reinforcementTiming(
              rt,
              force,
              P,
              receipts,
              rt.ext[j],
              report,
              route,
              alreadyThere,
              joins,
              blocked
            )
          : null;
        const allowed = !!(
          !timing?.veto &&
          (!blocked || rt.flags.renewedAttack) &&
          (!rt.flags.g55 || !reportedShut(route)) &&
          row &&
          !row.excluded &&
          row.power > 0 &&
          !row.protected &&
          fresh(rt, report, true) &&
          (row.contact === false || beside) &&
          (alreadyThere ||
            beside ||
            usablePassage(route) ||
            ((P.line || joins) && openWay(rt, force, report, fo)))
        );
        const selected = !!(
          allowed &&
          P.departure?.at !== rt.t &&
          current.denominator > 0 &&
          (P.line || coursePower(picture, rt, P.effort).share < EFFORT_SHARE || gain || joins)
        );
        reinforcement.push({
          squad: rt.ext[j],
          power: row?.power ?? null,
          passage: route,
          ...(timing ? { timing } : {}),
          allowed,
          selected,
          ...(rt.flags.reactionConfidence
            ? {
                confidence: confidence(
                  !!row && !row.excluded && fresh(rt, report, true),
                  alreadyThere || usablePassage(route),
                  alreadyThere || usablePassage(route)
                )
              }
            : {})
        });
        if (selected) P.effort.push(j);
      }
      if (rt.flags.logisticsEstimates) {
        // Show alternatives only after selection. An estimate cannot
        // rescue a missed G5 deadline or clear a veto.
        const candidates = reinforcement
          .filter(r => r.selected && r.passage?.travelSeconds > 0)
          .map(row => ({ squad: row.squad, foot: row.passage.travelSeconds, passage: row.passage, row }));
        compareLifts(rt, force, fo, candidates);
        for (const p of candidates) if (p.estimate) p.row.liftEstimate = p.estimate;
      }
      P.courseChoice.allocation = {
        at: rt.t,
        main: coursePower(picture, rt, P.effort),
        thinned: thinned(rt, force, P, kids, picture),
        reinforcement,
        distress: Object.entries(P.g2 || {}).map(([j, m]) => ({
          squad: rt.ext[j],
          course: m.course,
          until: m.until,
          axis: m.axis,
          relief: reliefBrief(rt, m)
        }))
      };
      return;
    }
    if (blocked) return;
    if (selection) {
      for (const j of free) {
        P.effort.push(j);
        if (coursePower(selection.picture, rt, P.effort).share >= EFFORT_SHARE) break;
      }
      return;
    }
    if (
      rt.flags.openingCommitment &&
      !preview &&
      !P.opening &&
      P.reserve >= 0 &&
      !P.reserveOut &&
      P.courseChoice?.selected === 'initial' &&
      P.steps.length &&
      P.step === 0 &&
      P.committedAt === rt.t &&
      !P.effort.length &&
      free.length
    )
      want = openingRoster(rt, P, free, want);
    var w = 0;
    for (; P.effort.length < want && w < free.length; w++) P.effort.push(free[w]);
    if (axis && P.steps.length)
      for (; w < free.length && effortPower(rt, force, P).share < EFFORT_SHARE - 1e-9; w++)
        P.effort.push(free[w]);
  }
  function releaseReserve(rt, force, P, why, guard) {
    P.reserveOut = true;
    P.reserveWhy = { t: +rt.t.toFixed(1), why: why };
    var plug = rt.flags.axisLedger ? /^plug: enemy at (\w+)/.exec(why) : null;
    // An authorized neutral guard or emergency plug holds its site. Other releases join the effort.
    if (guard) P.garrison[P.reserve] = guard;
    else if (plug && P.reserve >= 0 && rt.i.alive[P.reserve]) P.garrison[P.reserve] = plug[1];
    else if (P.reserve >= 0 && rt.i.alive[P.reserve] && P.effort.indexOf(P.reserve) < 0)
      P.effort.push(P.reserve);
    logPlan(P, { t: +rt.t.toFixed(1), why: 'reserve in: ' + why, id: P.id, score: P.score, kept: true });
    rt.trace(force, 'reserve', why);
  }
  /* axisLedger: the reserve goes in only on a named trigger, each on reports no older than EVIDENCE_HOT
     s. Plug: the enemy believed at an objective held (1.0 or more), or an objective just lost. Exploit:
     attacking, the main effort gaining 20 m or more over the ledger's window for under a man lost, in
     contact half of it (pushing through, not the approach march). No backstop: "at 4 min", "below 60%"
     and "held up" would reinforce a failure. */
  function axisReserve(rt, force, P) {
    var lost = P.trigger === 'now' ? /^lost (\w+)/.exec(P.why) : null;
    if (lost) {
      var b = (rt.objBelief[force] || {})[lost[1]];
      if (b && Number.isFinite(b.t) && b.t >= 0 && b.t <= rt.t && rt.t - b.t <= EVIDENCE_HOT)
        return 'plug: enemy at ' + lost[1] + ' (lost, told ' + Math.round(rt.t - b.t) + ' s ago)';
    }
    var held = heldBy(rt, force);
    for (var h = 0; h < held.length; h++) {
      var th = hotThreat(rt, force, rt.objectives.get(held[h]));
      if (th >= 1.0)
        return 'plug: enemy at ' + held[h] + ' (' + th.toFixed(1) + ' believed on fresh reports)';
    }
    if (P.steps.length && P.focus && !P.consolidate) {
      // The cached window's age is frozen if reports stop. Confirm a live gain before spending the reserve.
      var st = rt.flags.g55
        ? axisStats(rt, force, rt.objectives.get(P.focus))
        : ledgerOf(rt, force).last[P.focus];
      if (st && st.age <= EVIDENCE_HOT && st.ground >= 20 && st.cost < 1 && st.contact >= 0.5)
        return (
          'exploit: main effort gaining at ' + P.focus + ' (' + st.ground + ' m for ' + st.cost + ' men)'
        );
    }
    return null;
  }
  function reserveTrigger(rt, force, P) {
    if (P.reserveOut || P.reserve < 0 || !rt.i.alive[P.reserve]) return null;
    if (rt.flags.axisLedger) return axisReserve(rt, force, P);
    if (rt.t >= RESERVE_BACKSTOP) return 'at 4 min';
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
        if (rt.flags.evidenceAge ? contactFresh(rt, r) : r.contact) fighting = true;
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
  // A group with mixed origins has no shared passage. Check every member's
  // warnings separately, including any later closure at its departure origin.
  function probeWarning(rt, force, r, point, axis) {
    if (!reactionFix(rt, r) || contactState(rt, r, true) !== false) return true;
    const path = rt.reports.shiftAccess(axis, [point.squad]);
    if (!path || path.access === 'blocked' || path.reason === 'contradiction') return true;
    if (point.origin && path.origin !== point.origin) {
      const ground = rt.reports.ground?.[force] || [];
      if (
        ground.some(
          g =>
            g.approach === point.origin &&
            g.axis === axis &&
            g.side === sideOf(rt, force) &&
            g.direction === 'inbound' &&
            g.mobility === 'foot' &&
            g.kind === 'blocked' &&
            g.observedAt <= g.receivedAt &&
            g.receivedAt <= rt.t &&
            rt.t - g.observedAt <= EVIDENCE_AGE
        )
      )
        return true;
    }
    const warnings = knownContacts(rt, force).concat(routeContacts(rt, force));
    return (
      wayBlocked(r.x, r.z, point.x, point.z, warnings, 0, WAY_CLEAR) ||
      warnings.some(c => dist(point.x, point.z, c.x, c.z) < AREA_CLEAR) ||
      objectiveList(rt).some(
        o =>
          segDist(o.x, o.z, r.x, r.z, point.x, point.z) <= o.r ||
          dist(o.x, o.z, point.x, point.z) <= o.r + point.r
      )
    );
  }

  // The single bound is assessed by this squad at the source time of its
  // own fix. HQ checks the issued direction, scope and cost of the short leg.
  // No claim about the rest of the way to the objective follows from this.
  function probeMember(rt, force, P, j, target) {
    const squad = rt.ext[j],
      r = rt.reports[force]?.[squad];
    if (
      j === P.reserve ||
      P.garrison[j] != null ||
      onMission(rt, P, j) ||
      P.effort.includes(j) ||
      !reactionFix(rt, r) ||
      contactState(rt, r, true) !== false ||
      !Array.isArray(r.probeLegs)
    )
      return null;
    const legs = r.probeLegs.filter(p => p?.axis === target.id);
    if (legs.length !== 1) return null;
    const leg = legs[0],
      d = dist(r.x, r.z, target.x, target.z);
    const geometry =
      leg.clear === true &&
      leg.visible === true &&
      leg.observedAt === r.src &&
      leg.r === 5 &&
      Number.isFinite(leg.x) &&
      Number.isFinite(leg.z) &&
      d > 35 &&
      dist(leg.x, leg.z, r.x + (35 * (target.x - r.x)) / d, r.z + (35 * (target.z - r.z)) / d) <= 1e-6;
    const timely =
      Number.isFinite(leg.seconds) &&
      leg.seconds >= reactionEta(r, leg, leg.r) - 1e-6 &&
      leg.seconds <= PROTECT_S;
    if (!geometry || !timely) return null;
    const point = {
      squad,
      x: leg.x,
      z: leg.z,
      r: leg.r,
      seconds: leg.seconds,
      observedAt: leg.observedAt,
      assessmentReceivedAt: r.t,
      fromX: r.x,
      fromZ: r.z,
      origin: rt.reports.shiftAccess(target.id, [squad])?.origin || null,
      confidence: confidence(true, geometry, timely)
    };
    return point.confidence < REACTION_FLOOR || probeWarning(rt, force, r, point, target.id) ? null : point;
  }

  // Only a missing complete crossing can prompt observation. shiftDestination
  // attaches passage after its destination, contact, reach and dwell checks.
  // Preserve the rejected attack, its score and the entire proposed group.
  function selectProbe(rt, force, P, scored, decision, picture, proposals) {
    if (
      !rt.flags.boundedProbe ||
      !P.consolidate ||
      P.steps.length ||
      decision.best.steps.length ||
      rt.t - P.consolidatedAt < AXIS_DWELL ||
      !proposals ||
      !rt.reports.shiftAccess
    )
      return null;
    let selected = null;
    const before = decision.course.oppositionBefore;
    for (const entry of scored) {
      const axis = entry.steps[0],
        group = proposals.get(axis)?.effort;
      if (
        !group?.length ||
        axis === P.consolidate ||
        !entry.passage ||
        !(entry.raw >= decision.best.raw + PLAN_MARGIN - 1e-9) ||
        (selected && entry.raw <= selected.score) ||
        usablePassage(entry.passage) ||
        entry.passage.access === 'blocked' ||
        entry.passage.reason === 'contradiction' ||
        (entry.legal === false && entry.passage.access !== 'unknown')
      )
        continue;
      const row = decision.course.candidates.find(c => c.plan === entry.id && c.axis === axis);
      if (
        !row ||
        row.legal ||
        !(row.opposition === 0 || (row.opposition != null && before != null && row.opposition < before))
      )
        continue;
      const power = coursePower(picture, rt, group);
      if (!(power.share >= EFFORT_SHARE)) continue;
      const target = rt.objectives.get(axis);
      const members = group.map(j => probeMember(rt, force, P, j, target));
      if (members.some(m => !m)) continue;
      selected = {
        id: rt.ext[force] + '/' + rt.reports.probeEpoch + '/' + rt.t,
        axis,
        at: rt.t,
        epoch: rt.reports.probeEpoch,
        until: rt.t + PROTECT_S,
        consolidatedAt: P.consolidatedAt,
        score: entry.raw,
        power,
        members
      };
    }
    return selected;
  }
  // Keep a spent marker on the consolidation even when a squad declines.
  // HQ sees only the return carried by the ordinary radio channel.
  function probeEnd(rt, force, P, probe) {
    if (!P.consolidate || P.steps.length || P.consolidatedAt !== probe.consolidatedAt) return 'superseded';
    // A return delivered before the deadline is already known when the
    // force's next think lands on the deadline. Do not let the clock erase it.
    const timely = m => m.reply && m.reply.deliveredAt < probe.until;
    if (
      probe.members.some(
        m => timely(m) && ['halted', 'refused', 'expired', 'withdrawn'].includes(m.reply.status)
      )
    )
      return 'stopped';
    if (probe.members.every(m => timely(m) && m.reply.status === 'arrived')) return 'observed';
    if (rt.t >= probe.until) return 'expired';
    if (probe.members.some(m => ['halted', 'refused', 'expired', 'withdrawn'].includes(m.reply?.status)))
      return 'stopped';
    if (probe.members.every(m => m.reply?.status === 'arrived')) return 'observed';
    const kids = livingChildren(rt, force),
      group = [];
    for (const leg of probe.members) {
      const j = kids.find(i => rt.ext[i] === leg.squad);
      if (
        j == null ||
        j === P.reserve ||
        P.garrison[j] != null ||
        onMission(rt, P, j) ||
        P.effort.includes(j)
      )
        return 'unavailable';
      if (probeWarning(rt, force, rt.reports[force]?.[leg.squad], leg, probe.axis)) return 'warning';
      group.push(j);
    }
    const picture = powerPicture(rt, force, kids, P, P.reserve, P.reserveOut);
    if (!(coursePower(picture, rt, group).share >= EFFORT_SHARE)) return 'power';
    const goal = rt.objectives.get(probe.axis);
    if (!goal || ownerOf(rt, force, probe.axis) === sideOf(rt, force) || culminatedAny(rt, force, probe.axis))
      return 'destination';
    const seen = opposition(rt, force, goal);
    const prior = opposition(rt, force, rt.objectives.get(P.consolidate));
    if (!(seen === 0 || (seen != null && prior != null && seen < prior))) return 'opposition';
    return null;
  }

  function updateProbe(rt, force, P, pending) {
    if (pending.plan === P && pending.offer && !P.probe) {
      const probe = pending.offer;
      if (probeEnd(rt, force, P, probe)) return;
      P.probe = probe;
      (P.probes || (P.probes = [])).push(probe);
      rt.trace(
        force,
        'probe',
        'observe toward ' + probe.axis + ' ' + probe.members.map(m => m.squad).join(',')
      );
    }
    const probe = P.probe;
    if (!probe || probe.endedAt != null) return;
    const reason = probeEnd(rt, force, P, probe);
    if (!reason) return;
    probe.endedAt = rt.t;
    probe.reason = reason;
    for (const m of probe.members) {
      const j = rt.children[force].find(i => rt.ext[i] === m.squad),
        r = rt.reports[force]?.[m.squad];
      if (j >= 0 && P.holdAt[j] && reactionFix(rt, r)) P.holdAt[j] = { x: r.x, z: r.z };
    }
    rt.trace(force, 'probe', 'end ' + probe.axis + ' ' + reason);
  }
  function activeLeg(rt, P, j) {
    return (
      rt.flags.boundedProbe &&
      P.probe &&
      P.probe.endedAt == null &&
      P.probe.members.find(m => m.squad === rt.ext[j])
    );
  }
  /* approachBarrage: the artillery also helps an attack that is under way, not only after one that failed. He calls it when a
     squad of the main effort is within GUNS_M of the objective, a hot report puts the enemy on it, and nobody of his was
     reported within GUNS_CLEAR of the point: the sighting there with the most others round it. His squads keep back until
     the last round and then go in together (squad tactics: toClear). One salvo an attack. How many there are is the
     world's to say, and it refuses when they are gone. */
  const GUNS_M = 100, // m from the objective's edge
    GUNS_CLEAR = 40; // m: 26, the reach and the spread of a salvo, and what a squad walks before the last round
  function approachSupport(c, P) {
    const rt = c.rt,
      force = c.i,
      ledger = ledgerOf(rt, force),
      last = ledger.barrage,
      w = P.wave;
    if (!c.requestBarrage || ledger.gunsOut || !P.steps.length || P.consolidate || !P.focus) return;
    if (w && (w.step == null || rt.t < w.step || w.stopped != null)) return;
    if ((last && rt.t <= last.end) || salvoFor(P)) return;
    const o = rt.objectives.get(P.focus),
      reports = rt.reports[force] || {},
      fixes = livingChildren(rt, force).map(j => reports[rt.ext[j]]),
      close = j => dist(reports[rt.ext[j]].x, reports[rt.ext[j]].z, o.x, o.z) <= o.r + GUNS_M;
    if (fixes.some(r => !fresh(rt, r, true) || !Number.isFinite(r.x) || !Number.isFinite(r.z))) return;
    if (!P.effort.some(close)) return;
    const seen = fixes
        .filter(r => contactState(rt, r, true) && dist(r.contact.x, r.contact.z, o.x, o.z) <= o.r)
        .map(r => r.contact)
        .filter(t => fixes.every(f => dist(f.x, f.z, t.x, t.z) > GUNS_CLEAR)),
      others = t => seen.filter(u => dist(t.x, t.z, u.x, u.z) <= 16).length;
    if (!seen.length) return;
    const at = seen.sort((a, b) => others(b) - others(a) || b.observedAt - a.observedAt)[0],
      end = c.requestBarrage(at.x, at.z);
    if (!Number.isFinite(end) || end <= rt.t) {
      // A temporarily unavailable paid request can become affordable again.
      if (!rt.flags.supportPoints) ledger.gunsOut = true;
      return;
    }
    ledger.barrage = P.salvo = {
      axis: o.id,
      x: at.x,
      z: at.z,
      seen: at.observedAt,
      before: opposition(rt, force, o),
      at: rt.t,
      end
    };
    rt.trace(force, 'barrage', 'on ' + o.id + ' ahead of the squads until ' + end.toFixed(1));
  }
  // The salvo the attack under way was given, or null.
  const salvoFor = P => (P.salvo && P.salvo.axis === P.focus ? P.salvo : null);
  // Recovery artillery is a finite resource. The force only knows reports,
  // the requested point, and the end of the scheduled salvo. Keep it on the
  // ledger so a new plan or a reinforcement cannot replenish it.
  function recoverySupport(c, P) {
    const rt = c.rt,
      force = c.i,
      ledger = ledgerOf(rt, force);
    const mission = ledger.barrage;
    if (mission) {
      if (mission.observedAt == null && afterBarrage(rt, force, mission)) {
        mission.observedAt = rt.t;
        rt.trace(force, 'barrage', 'fresh report after support at ' + mission.axis);
      }
      // approachBarrage: a salvo ahead of an attack does not take the place of the one after it failed.
      if (!rt.flags.approachBarrage || rt.t <= mission.end || mission.regroup === P.consolidatedAt) return;
    }
    if (
      !c.requestBarrage ||
      !P.failedPush ||
      !P.consolidate ||
      P.steps.length ||
      rt.t - P.consolidatedAt < AXIS_DWELL ||
      (P.probe && P.probe.endedAt == null)
    )
      return;
    const reports = rt.reports[force] || {},
      kids = livingChildren(rt, force);
    const fixes = kids.map(j => reports[rt.ext[j]]);
    // HQ can avoid reported friendly positions at request time. It cannot
    // see individual positions or call a round back as people move.
    if (fixes.some(r => !fresh(rt, r, true) || !Number.isFinite(r.x) || !Number.isFinite(r.z))) return;
    const line = kids.filter(
      j =>
        j !== P.reserve &&
        P.garrison[j] == null &&
        !onMission(rt, P, j) &&
        reactionFix(rt, reports[rt.ext[j]])
    );
    if (!line.length) return;
    const origin = meanPos(rt, force, line);
    let best = null;
    for (const option of planOptions(rt, force)) {
      const axis = option.steps[0],
        o = rt.objectives.get(axis);
      if (!o || dist(origin.x, origin.z, o.x, o.z) > REACH_M) continue;
      // The failed objective already had our effort there. Require evidence
      // of an approach for a different one. This is never a movement order.
      if (
        axis !== P.consolidate &&
        (culminatedAny(rt, force, axis) || !line.some(j => usablePassage(coursePassage(rt, axis, [j]))))
      )
        continue;
      const threat = hotThreat(rt, force, o);
      if (!(threat > 0)) continue;
      for (const j of kids) {
        const r = reports[rt.ext[j]],
          t = r.contact;
        if (
          !t ||
          !reactionFix(rt, r) ||
          !contactFresh(rt, r, true) ||
          t.observedAt <= P.consolidatedAt ||
          !Number.isFinite(t.x) ||
          !Number.isFinite(t.z) ||
          !Number.isFinite(t.conf) ||
          t.conf <= 0 ||
          t.conf > 1 ||
          dist(t.x, t.z, o.x, o.z) >= o.r + 50 ||
          fixes.some(f => dist(f.x, f.z, t.x, t.z) <= 26)
        )
          continue;
        if (best && (best.threat < threat || (best.threat === threat && best.seen >= t.observedAt))) continue;
        best = { axis, threat, x: t.x, z: t.z, seen: t.observedAt, source: rt.ext[j] };
      }
    }
    if (!best) return;
    const end = c.requestBarrage(best.x, best.z);
    if (!Number.isFinite(end) || end <= rt.t) return;
    const before = opposition(rt, force, rt.objectives.get(best.axis));
    ledger.barrage = { ...best, before, at: rt.t, end, regroup: P.consolidatedAt };
    rt.trace(
      force,
      'barrage',
      'support at ' + best.axis + ' on ' + best.source + ' report until ' + end.toFixed(1)
    );
  }

  // A new packet carrying an old sighting does not describe what happened
  // after the barrage. The ordinary contact-free report must be local too.
  function afterBarrage(rt, force, mission) {
    if (rt.t <= mission.end) return false;
    const o = rt.objectives.get(mission.axis);
    return livingChildren(rt, force).some(j => {
      const r = rt.reports[force]?.[rt.ext[j]];
      if (!reactionFix(rt, r) || r.src <= mission.end) return false;
      if (!r.contact) return dist(r.x, r.z, o.x, o.z) < o.r + 50;
      return r.contact.observedAt > mission.end && dist(r.contact.x, r.contact.z, o.x, o.z) < o.r + 50;
    });
  }

  // The enemy is on the objective and none of his squads is, on reports under EVIDENCE_HOT s.
  function enemyOn(rt, force, o) {
    const on = at => dist(at.x, at.z, o.x, o.z) <= o.r;
    const reps = Object.values(rt.reports[force] || {}).filter(r => fresh(rt, r, true));
    return !reps.some(on) && reps.some(r => contactState(rt, r, true) && on(r.contact));
  }

  // tankEffort: his tanks go where his main effort goes. To its line until it steps off, then to its objective, and they
  // stay at the one he recovers at. With none of these they choose for themselves (armor.js order()).
  function tanksTo(rt, P) {
    const o = rt.objectives.get(P.consolidate || P.focus),
      w = P.wave;
    if (!o) return null;
    return w && w.axis === o.id && (w.step == null || rt.t < w.step)
      ? { id: 'line ' + o.id, x: w.x, z: w.z, near: w.r / 2 }
      : { id: o.id, x: o.x, z: o.z };
  }

  // Keep the attack assignment (including its cost clock) throughout assembly.
  // The rally point is issued geography. The line is perpendicular to that
  // approach, a hold area around its centre, never a list of soldier positions.
  function coordinate(rt, force, P, kids) {
    // A recorded stop belongs to the released assignment until the force
    // decision consumes it. Do not let a routine effort refill, loss, or an
    // empty roster issue a fresh wave on the same axis and clear the local
    // refusals before that decision.
    if (
      rt.flags.haltedCourse &&
      P.wave &&
      P.wave.stopped != null &&
      P.steps.length &&
      !P.consolidate &&
      P.focus === P.wave.axis &&
      P.steps[P.step] === P.wave.axis
    )
      return;
    // nextObjective: a win is followed up at once, from where the squads stand. Nobody walks back to a line first.
    if (!P.steps.length || P.consolidate || !P.focus || !P.effort.length || P.next) {
      delete P.wave;
      return;
    }
    const o = rt.objectives.get(P.focus);
    /* freeMarch: forming up is for an enemy he expects. Where he believes nobody, the first one there has it, so the whole main
       effort goes straight to it. If the enemy turns up, the march is the attack: nobody is called back to a line. */
    if (
      rt.flags.freeMarch &&
      P.march !== P.focus &&
      P.wave?.axis !== P.focus &&
      !believedThreat(rt, force, o)
    ) {
      P.march = P.focus;
      rt.trace(force, 'assembly', 'straight to ' + P.focus + ': nobody believed there');
    }
    if (P.march === P.focus) {
      delete P.wave;
      return;
    }
    const picture = powerPicture(rt, force, kids, P, P.reserve, P.reserveOut);
    const inbox = rt.reports[force] || {};
    let members = P.effort.map(j => rt.ext[j]);
    let w = P.wave;
    /* renewedAttack: the squads that formed up first are the line. One that joins them later, or gets on a truck, goes straight in
       (intendRun), and nobody forms up again or waits for it. Nor is anybody waited for who has left the attack. */
    if (rt.flags.renewedAttack && w && w.axis === P.focus)
      w.members = members = w.members.filter(id => members.includes(id) && !(inbox[id]?.transit > 0));
    if (
      !w ||
      w.axis !== P.focus ||
      w.members.length !== members.length ||
      w.members.some((id, k) => members[k] !== id)
    ) {
      const dx = rt.f.safeX[force] - o.x,
        dz = rt.f.safeZ[force] - o.z;
      const range = Math.hypot(dx, dz);
      const depth = Math.min(range, o.r + Math.min(EYES_M, Math.max(HOLD_R, (range - o.r) / 2)));
      w = P.wave = {
        axis: P.focus,
        at: rt.t,
        members,
        x: o.x + (dx * depth) / (range || 1),
        z: o.z + (dz * depth) / (range || 1),
        r: HOLD_R,
        step: null,
        observer: null
      };
      rt.trace(force, 'assembly', 'form at ' + w.axis + ' ' + members.join(','));
    }
    if (!members.length) return;
    const rows = members.map(id => picture.rows.find(row => row.source === id));
    const releaseAt = rt.t + rt.reports.stepLead;
    const valid = rows.every((row, k) => {
      const id = members[k],
        r = inbox[id];
      return (
        row &&
        !row.excluded &&
        !row.protected &&
        row.power > 0 &&
        id !== rt.ext[P.reserve] &&
        fresh(rt, r, true) &&
        r.src >= w.at &&
        r.order === w.axis &&
        r.posture === 'assault' &&
        r.wave?.at === w.at &&
        r.wave.axis === w.axis &&
        r.wave.squad === id &&
        r.transit === 0
      );
    });
    const press = !!rt.flags.contactAssault;
    const watching = id => inbox[id].wave.halted === false && inbox[id].status === 'observe';
    // contactAssault: a squad's own word is enough. It may have met the enemy on the way and leave from there.
    const ready = id => {
      const r = inbox[id];
      return (
        r.wave.ready === true &&
        watching(id) &&
        (press || (contactState(rt, r, true) === false && dist(r.x, r.z, w.x, w.z) <= w.r))
      );
    };
    if (w.step != null) {
      // Do not recall advancing squads to the line on a late pre-release
      // receipt. A withdrawal, lost observer or loss of power stops the move.
      const movers = P.effort.filter(j => rt.ext[j] !== w.observer);
      /* contactAssault: he stepped off for an objective where he believed no enemy. With the enemy on it, and none of his
         own, for EVIDENCE_HOT s, that race is lost. */
      if (w.race) w.lostAt = enemyOn(rt, force, o) ? (w.lostAt ?? rt.t) : null;
      // approachBarrage: the artillery can still win it. AXIS_DWELL s to call it, and as long to go in behind it.
      const salvo = salvoFor(P),
        guns = salvo || (rt.flags.approachBarrage && !ledgerOf(rt, force).gunsOut),
        beaten =
          w.lostAt != null &&
          rt.t - Math.max(w.lostAt, salvo ? salvo.end : 0) >= (guns ? AXIS_DWELL : EVIDENCE_HOT);
      /* renewedAttack: what stops one squad does not stop the others, and no more does a squad on a truck, one that has not
         reported or one man less. It is over when as many stand as go on, and fillEffort has just settled that (thinned). */
      const broken = () =>
        !valid ||
        // contactAssault: a watch that sees the enemy is doing its job.
        !(press ? w.observer == null || watching(w.observer) : ready(w.observer)) ||
        !(coursePower(picture, rt, movers).share >= EFFORT_SHARE) ||
        members.some(id => inbox[id].wave.halted || ['withdraw', 'disengage'].includes(inbox[id].status));
      if (!onGoal(rt, force, P) && (beaten || (!rt.flags.renewedAttack && broken()))) {
        if (w.stopped == null) {
          w.stopped = rt.t;
          rt.trace(force, 'assembly', 'halt ' + w.axis + (beaten ? ': the enemy got there first' : ''));
        }
      }
      return;
    }
    w.ready = valid ? members.filter(ready) : [];
    if (
      (members.length < 2 && !press) ||
      w.ready.length !== members.length ||
      !Number.isFinite(releaseAt) ||
      members.some(id => releaseAt - inbox[id].src > EVIDENCE_HOT) ||
      culminatedAny(rt, force, P.focus)
    )
      return;
    let observer = rows.reduce((a, b) => (b.power < a.power ? b : a)).source;
    let power = coursePower(
      picture,
      rt,
      P.effort.filter(j => rt.ext[j] !== observer)
    );
    // contactAssault: an effort too small to spare a watch goes in whole.
    if (press && !(power.share >= EFFORT_SHARE)) {
      observer = null;
      power = coursePower(picture, rt, P.effort);
    }
    // renewedAttack: whether he has too few in it is settled already (thinned).
    if (!rt.flags.renewedAttack && !(power.share >= EFFORT_SHARE)) return;
    w.observer = observer;
    w.step = releaseAt;
    if (press) {
      w.race = !believedThreat(rt, force, o);
      // A line formed again for the same assignment gives its attack no second clock.
      const stepped = ledgerOf(rt, force).stepped;
      if (!(stepped[w.axis] >= Math.min(...members.map(id => inbox[id].assignedAt))))
        stepped[w.axis] = releaseAt;
    }
    w.power = power;
    w.sources = members.map(id => inbox[id].src);
    rt.trace(
      force,
      'assembly',
      'release ' + w.axis + ' watch ' + (observer || 'none') + ' step ' + releaseAt
    );
  }

  /* freeObjective: an objective that nobody holds, and where he believes no enemy, needs no attack, only somebody who is there
     first. One squad goes and holds it: the nearest that is out of contact, with a way there clear of the enemy he knows of. It
     is that objective's garrison from the moment it leaves, so it is no part of an attack. While he attacks, the main effort
     keeps EFFORT_SHARE of his line, otherwise HOLD_SHARE of the line stays where it is. When his line can spare nobody, the
     reserve goes. While he attacks nowhere, an objective of the enemy where he knows of nobody is as good as free: the enemy
     may have gone on from there, and only a squad that goes can tell. Not in the AXIS_DWELL s after the enemy took it, or was
     met there. */
  function sendToFree(rt, force, P) {
    const { errand } = P,
      lost = ledgerOf(rt, force).lostErrand,
      reps = rt.reports[force] || {},
      attacking = P.steps.length > 0 && !P.consolidate;
    const line = livingChildren(rt, force).filter(j => P.reserveOut || j !== P.reserve),
      stay = Math.ceil(line.length * (attacking ? EFFORT_SHARE : HOLD_SHARE) - 1e-9),
      cs = knownContacts(rt, force);
    // renewedAttack: what he holds stays his while nobody comes for it. So when he attacks nowhere his only squad goes on itself.
    const spare = j =>
      (rt.flags.renewedAttack && line.length === 1 && !attacking && !errand[j]) ||
      (P.garrison[j] == null &&
        (attacking && P.effort.includes(j)
          ? P.effort.length > stay
          : line.filter(k => P.garrison[k] == null).length > stay));
    // His word on where it is, no older than EVIDENCE_HOT s, out of contact and off its truck.
    const ready = j => {
      const r = reps[rt.ext[j]];
      return (
        fresh(rt, r, true) &&
        contactState(rt, r, true) === false &&
        r.transit === 0 &&
        r.strength >= 0.3 &&
        !onMission(rt, P, j) &&
        !activeLeg(rt, P, j) &&
        !P.wave?.members.includes(rt.ext[j])
      );
    };
    const free = o => {
      const { owner, t } = (rt.objBelief[force] || {})[o.id] || { owner: 'neutral' };
      if (owner === sideOf(rt, force) || o.id === P.consolidate || (attacking && o.id === P.focus))
        return false;
      if (Object.values(errand).some(e => e.id === o.id) || enemyReportedAt(rt, force, o)) return false;
      if (lost[o.id] != null && eyesOn(rt, force, o) > EVIDENCE_HOT) return false;
      return owner === 'neutral' || (!attacking && rt.t - Math.max(t, lost[o.id] ?? 0) >= AXIS_DWELL);
    };
    const nearest = (squads, eligible = free) => {
      let best = null;
      for (const o of objectiveList(rt).filter(eligible))
        for (const j of squads) {
          const r = reps[rt.ext[j]],
            d = dist(r.x, r.z, o.x, o.z);
          if ((!best || d < best.d) && !wayBlocked(r.x, r.z, o.x, o.z, cs, 0, WAY_CLEAR)) best = { j, o, d };
        }
      return best;
    };
    for (;;) {
      let go = nearest(line.filter(j => spare(j) && ready(j)));
      if (!go && !P.reserveOut && P.reserve >= 0 && ready(P.reserve)) {
        if (rt.flags.g55) {
          // G1 alone authorizes release. G4 may use a genuine gain to secure a valuable
          // neutral site, never to send the reserve into the coordinated assault.
          const why = reserveTrigger(rt, force, P);
          if (!why?.startsWith('exploit:') || P.departure?.at === rt.t) return;
          const main = mainObjective(rt);
          go = nearest(
            [P.reserve],
            o =>
              o.priority === main.priority &&
              rt.objBelief[force]?.[o.id]?.owner === 'neutral' &&
              free(o) &&
              eyesOn(rt, force, o) <= EVIDENCE_HOT &&
              !reportedShut(coursePassage(rt, o.id, [P.reserve]))
          );
          if (go) releaseReserve(rt, force, P, why + ', guard neutral ' + go.o.id, go.o.id);
        } else {
          go = nearest([P.reserve]);
          if (go) releaseReserve(rt, force, P, 'free: nobody at ' + go.o.id);
        }
      }
      if (!go) return;
      errand[go.j] = { id: go.o.id, since: null, owner: ownerOf(rt, force, go.o.id) };
      P.garrison[go.j] = go.o.id;
      if (P.effort.includes(go.j)) P.effort.splice(P.effort.indexOf(go.j), 1);
      delete lost[go.o.id];
      rt.trace(
        force,
        'errand',
        rt.ext[go.j] + ' to ' + go.o.id + ' (' + Math.round(go.d) + ' m): nobody there'
      );
    }
  }
  /* sizedDrop (spec 023): men by air where he needs them. What he is up against is the objective he attacks, or the main one,
     whichever he sees more of the enemy at. Where his men see fewer at another that is not his, he wants a flight there: the one
     nobody holds first, then the weakest. Out of sight is unknown, never weak. How many men: by who holds the place, which he
     knows, and what stood there on average (spec 022). The air general (air-general.js) knows his means, and decides when it
     goes and how big it is. While he waits for one he stays with its place, until that is his or for EVIDENCE_HOT s no longer the
     weaker one. */
  const DROP_MEN = { free: 16, held: 24, seen: 32 },
    DROP_REST = 180, // s after a flight or a wait before he saves up for the next
    DROP_STAY = 240, // s the men of a flight stay with the place they were sent to
    JOIN_S = 90; // s they have to get to the other side of his main objective (200 m on foot, under fire)
  function wantDrop(rt, force, P) {
    const L = ledgerOf(rt, force),
      mine = sideOf(rt, force),
      inbox = rt.reports[force] || {},
      main = mainObjective(rt);
    if (L.flight && rt.t >= L.flight.until + DROP_REST) delete L.flight;
    L.wish = null;
    const notHis = o => !!o && ownerOf(rt, force, o.id) !== mine,
      seen = o => {
        const n = opposition(rt, force, o);
        return n == null ? null : +n.toFixed(2);
      };
    let up = null; // what he is up against
    for (const o of [P.steps.length ? rt.objectives.get(P.focus) : null, main].filter(notHis)) {
      const n = seen(o);
      if (n > 0 && !(up && up.n >= n)) up = { o, n };
    }
    const wish = o => {
      let source = null,
        at = -1;
      for (const key in inbox) {
        const t = eyesTime(rt, inbox[key], o);
        if (t != null && t > at) [source, at] = [key, t];
      }
      const n = seen(o),
        kind = ownerOf(rt, force, o.id) === 'neutral' ? 'free' : n >= 1 ? 'seen' : 'held';
      return {
        axis: { id: o.id, x: o.x, z: o.z, r: o.r },
        men: DROP_MEN[kind],
        held: heldBy(rt, force).length,
        ...(source != null && n != null && up ? { source, seen: at } : {})
      };
    };
    const { flight } = L;
    if (flight && rt.t < flight.until) {
      const o = rt.objectives.get(flight.axis);
      const weaker = !(up && (o === up.o || seen(o) >= up.n));
      if (notHis(o) && weaker) {
        delete flight.doubt;
        L.wish = wish(o);
        return;
      }
      // One look is not enough to call it off: what his men see there changes by the second.
      flight.doubt ??= rt.t;
      if (notHis(o) && rt.t - flight.doubt < EVIDENCE_HOT) return;
      flight.until = rt.t;
      rt.trace(force, 'drop', 'no longer for ' + flight.axis);
      return;
    }
    if (!up) return;
    const rows = objectiveList(rt)
      .filter(o => o !== up.o && notHis(o) && !(flight?.refused && flight.axis === o.id))
      .filter(o => !Object.values(P.errand || {}).some(e => e.id === o.id))
      .map((o, k) => ({ o, k, n: seen(o), free: ownerOf(rt, force, o.id) === 'neutral' }))
      .filter(({ n }) => n != null && n < up.n)
      .sort((a, b) => b.free - a.free || a.n - b.n || a.k - b.k);
    if (rows.length) L.wish = wish(rows[0].o);
  }
  /* Those who are down take the place they were sent for: an errand of their own (sendToFree), but an attack. He knows who
     jumped. It is over when the place is his, and one of them stays there, or after DROP_STAY s. Returns the squads that go on
     to his main attack (twoSides). */
  function landings(c, P) {
    const { rt, i: force } = c,
      L = ledgerOf(rt, force),
      errand = (P.errand ||= Object.create(null)),
      down = c.landedSquads?.();
    if (down && L.landed !== down.id) {
      L.landed = down.id;
      for (const id of down.squads) {
        const j = livingChildren(rt, force).find(k => rt.ext[k] === id);
        if (j == null) continue;
        errand[j] = { id: down.axis, drop: true, until: rt.t + DROP_STAY };
        P.garrison[j] = down.axis;
      }
      rt.trace(force, 'drop', down.squads.join(', ') + ' down at ' + down.axis);
    }
    const mine = sideOf(rt, force),
      posted = new Set(),
      free = [];
    for (const j of Object.keys(errand)) {
      const { drop, id, until } = errand[j];
      if (!drop) continue;
      const his = ownerOf(rt, force, id) === mine;
      if (rt.i.alive[j] && !his && rt.t < until) continue;
      delete errand[j];
      const stays = his && rt.i.alive[j] && !posted.has(id);
      if (stays) posted.add(id);
      else {
        delete P.garrison[j];
        if (his && rt.i.alive[j]) free.push(rt.ext[j]);
      }
      rt.trace(
        force,
        'drop',
        rt.ext[j] + ' at ' + id + ': ' + (stays ? 'taken, stays' : his ? 'taken' : 'over')
      );
    }
    /* twoSides (spec 025): the place they won is a second side from which to attack his main objective. Those who go on are
       fresh squads to that attack (renewedAttack). */
    const main = P.consolidate || P.focus;
    if (!rt.flags.twoSides || !free.length || !main || ownerOf(rt, force, main) === mine) return;
    L.second = { axis: main, at: rt.t, squads: free };
    rt.trace(force, 'drop', free.join(', ') + ' to the second side of ' + main);
    return free;
  }
  /* twoSides: squads are on their way to the other side of this objective. For at most JOIN_S s his
     attack on it has not failed: what it has cost so far says nothing of both sides together. A plan that is lost for
     another reason (an objective of his taken, the squads spent) is lost all the same. */
  function reviewJoiners(rt, force, P) {
    const L = ledgerOf(rt, force),
      s = L.second;
    if (!s || rt.t - s.at >= JOIN_S) return;
    const available = livingChildren(rt, force).some(j => {
      if (!s.squads.includes(rt.ext[j]) || !effortFit(rt, force, P, j) || shaken(rt, j)) return false;
      // Silence alone does not mean a loss. Only a reported closure can veto an unknown path.
      return !reportedShut(coursePassage(rt, s.axis, [j]));
    });
    if (available) return;
    delete L.second;
    rt.trace(force, 'drop', 'nobody left to join at ' + s.axis);
  }
  function joining(rt, force, id) {
    const s = rt.flags.twoSides && ledgerOf(rt, force).second;
    return !!s && s.axis === id && rt.t - s.at < JOIN_S;
  }
  /* An errand is over when the objective is his, when the enemy has taken it or has stood on it for EVIDENCE_HOT s with none of
     his there, or when the squad is in distress. To one that the enemy holds it is over as soon as anybody reports an enemy
     there: taking it would be an attack. After one that failed he sends nobody until a squad of his sees the place without an
     enemy. */
  function endErrands(rt, force, P) {
    const errand = (P.errand ||= Object.create(null)), // squad -> the objective it is to hold, until it is his
      lost = (ledgerOf(rt, force).lostErrand ||= Object.create(null)), // objective -> when an errand there failed
      mine = sideOf(rt, force);
    for (const j of Object.keys(errand)) {
      if (errand[j].drop) continue; // landings
      const { id, since, owner: was } = errand[j],
        o = rt.objectives.get(id),
        owner = ownerOf(rt, force, id);
      errand[j].since = enemyOn(rt, force, o) ? (since ?? rt.t) : null;
      let over;
      if (owner === mine) over = 'taken';
      else if (!rt.i.alive[j]) over = 'nobody left';
      else if (owner !== was || rt.t - (errand[j].since ?? rt.t) >= EVIDENCE_HOT)
        over = 'the enemy was there first';
      else if (owner !== 'neutral' && enemyReportedAt(rt, force, o)) over = 'the enemy is still there';
      else if (onMission(rt, P, +j)) over = 'in distress';
      else continue;
      delete errand[j];
      rt.trace(force, 'errand', rt.ext[j] + ' at ' + id + ': ' + over);
      if (owner === mine) continue;
      delete P.garrison[j];
      lost[id] = rt.t;
    }
  }

  /* frontLine (spec 019): his front line, from the map and from whose he believes each objective is. One of his is behind the
     line when nobody reports an enemy at it and, on the way to it from every objective that is not his, another of his lies
     between (BETWEEN) and as far from his base. His base is behind it too: his fresh squads come in there. The rest of his
     are on the line. Returns their ids, or null when he has no rear: on a map with one row of objectives and no base to take
     none is ever behind another, and he does as he did. */
  const BETWEEN = 1.05; // how far off the straight way still counts: at 1 the way there and the way on make a right angle
  function frontLine(rt, force) {
    const mine = sideOf(rt, force),
      base = { x: rt.f.safeX[force], z: rt.f.safeZ[force] },
      sq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2,
      his = objectiveList(rt).filter(o => ownerOf(rt, force, o.id) === mine),
      rest = objectiveList(rt).filter(o => ownerOf(rt, force, o.id) !== mine);
    const between = (o, e) =>
      his.some(
        k => k !== o && BETWEEN * sq(base, k) >= sq(base, o) && sq(o, k) + sq(k, e) <= BETWEEN * sq(o, e)
      );
    const front = o => sq(base, o) > o.r ** 2 && (!rest.length || rest.some(e => !between(o, e)));
    if (his.every(front)) return null;
    return his.filter(o => front(o) || enemyReportedAt(rt, force, o)).map(o => o.id);
  }
  // He has a map: the way to an attack is open to a squad unless an enemy he knows of, short of the objective, is beside it.
  function openWay(rt, force, r, o) {
    const short = knownContacts(rt, force).filter(c => dist(c.x, c.z, o.x, o.z) > o.r + SEEN_AT);
    return !wayBlocked(r.x, r.z, o.x, o.z, short, 0, WAY_CLEAR);
  }
  const SEEN_AT = 50; // m past its edge: as far as an enemy counts as at an objective (believedThreat)
  // The retained guard must have acknowledged the current defend order.
  // The existing HQ issuance record distinguishes a return to the same objective.
  function holdsPost(rt, force, P, j, id) {
    const r = rt.reports[force]?.[rt.ext[j]],
      o = rt.objectives.get(id);
    return !!(
      reactionFix(rt, r) &&
      r.assignmentConfirmed === true &&
      r.strength >= 0.3 &&
      r.order === id &&
      r.posture === 'defend' &&
      Number.isFinite(r.assignedAt) &&
      r.assignedAt >= 0 &&
      r.assignedAt <= r.src &&
      !mobilityVeto(rt, force, rt.ext[j], r) &&
      !(j === P.reserve && !P.reserveOut) &&
      !P.errand?.[j] &&
      !onMission(rt, P, j) &&
      !activeLeg(rt, P, j) &&
      !shaken(rt, j) &&
      dist(r.x, r.z, o.x, o.z) <= o.r
    );
  }
  function handoverReady(rt, force, P, held, kids, garrison) {
    for (const id of held) {
      // Deliberate retirement behind the line has no successor.
      if (P.line && !P.line.includes(id)) continue;
      const leaving = kids.some(j => P.garrison[j] === id && garrison[j] !== id);
      if (leaving && !kids.some(j => garrison[j] === id && holdsPost(rt, force, P, j, id))) return false;
    }
    return true;
  }
  /* One squad holds each quiet objective on the line, the one that is there or the nearest that is free, and no more than
     HOLD_SHARE of his line does that. All that are at one where an enemy is reported stay. Those behind the line have nobody:
     their squads are free, and go to the attack (fillEffort). */
  function postGuards(rt, force, P) {
    P.line = frontLine(rt, force);
    if (!P.line) return;
    const { garrison } = P,
      errand = P.errand || {},
      reps = rt.reports[force] || {},
      kids = livingChildren(rt, force).filter(j => P.reserveOut || j !== P.reserve),
      off = (j, id) => {
        const o = rt.objectives.get(id),
          at = groupPos(rt, j);
        return dist(at.x, at.z, o.x, o.z);
      };
    const posted = id =>
      kids.filter(j => garrison[j] === id).sort((a, b) => off(a, id) - off(b, id) || a - b);
    const free = (j, why) => {
      delete garrison[j];
      rt.trace(force, 'line', rt.ext[j] + ' is free of ' + why);
    };
    for (const id of heldBy(rt, force)) {
      const quiet = !enemyReportedAt(rt, force, rt.objectives.get(id));
      posted(id).forEach((j, k) => {
        if (errand[j]) return;
        if (!P.line.includes(id)) free(j, id + ': it is behind the line');
        else if (quiet && k > 0) {
          const keeper = posted(id)[0];
          if (!rt.flags.logisticsMobility || holdsPost(rt, force, P, keeper, id))
            free(j, id + ': ' + rt.ext[keeper] + ' holds it');
        }
      });
    }
    const cs = knownContacts(rt, force);
    let left = Math.ceil(kids.length * HOLD_SHARE) - kids.filter(j => garrison[j] != null).length;
    const spare = j => {
      const r = reps[rt.ext[j]];
      return (
        garrison[j] == null &&
        !P.effort.includes(j) &&
        !(P.consolidate && P.holdAt[j]) &&
        !onMission(rt, P, j) &&
        !activeLeg(rt, P, j) &&
        fresh(rt, r, true) &&
        !mobilityVeto(rt, force, rt.ext[j], r) &&
        contactState(rt, r, true) === false &&
        r.transit === 0 &&
        r.strength >= 0.3
      );
    };
    for (const id of P.line) {
      if (left <= 0) return;
      if (posted(id).length) continue;
      const o = rt.objectives.get(id),
        go = kids
          .filter(
            j => spare(j) && !wayBlocked(reps[rt.ext[j]].x, reps[rt.ext[j]].z, o.x, o.z, cs, 0, WAY_CLEAR)
          )
          .sort((a, b) => off(a, id) - off(b, id) || a - b)[0];
      if (go == null) continue;
      garrison[go] = id;
      left--;
      rt.trace(force, 'line', rt.ext[go] + ' holds ' + id + ' (' + Math.round(off(go, id)) + ' m)');
    }
  }

  /* nextObjective: he holds what he took and attacks nowhere. A plan to hold outscores every plan to attack from there: the
     scores were set when the squads outside a defence still went on by themselves, and singleAssault ended that. So a win
     ended the offensive. Now HOLD_SHARE of his line stays as garrisons, one to each objective held before any gets a
     second, the most threatened first, a released reserve before anybody else. The rest are the main effort on the
     objective worth the most to them on his beliefs, if they are EFFORT_SHARE of the power he can move. One main effort,
     and nobody attacks off its axis. */
  function goOn(rt, force, P) {
    const failed = P.consolidate;
    if (P.steps.length || (failed && rt.t - P.consolidatedAt < AXIS_DWELL)) return P;
    const held = heldBy(rt, force),
      reps = rt.reports[force] || {},
      kids = livingChildren(rt, force);
    /* A defender who still has what he started with stays where he is. renewedAttack: one who has lost some of it goes back
       for it, and a general who holds nothing goes for something. Only a new squad ever made that one plan again. */
    const start = P.heldAtStart || [],
      gained = held.some(id => !start.includes(id)),
      less = !held.length || start.some(id => !held.includes(id));
    if (!gained && !(rt.flags.renewedAttack && less)) return P;
    const objective = id => rt.objectives.get(id),
      threat = id => believedThreat(rt, force, objective(id)),
      range = (j, id) => {
        const at = groupPos(rt, j);
        return dist(at.x, at.z, objective(id).x, objective(id).z);
      };
    held.sort((a, b) => threat(b) - threat(a) || objective(b).priority - objective(a).priority);
    // frontLine: one squad for each on the line that nobody is on his way to, and none for the rest.
    const guard = P.line
      ? held.filter(id => P.line.includes(id) && !Object.keys(P.errand || {}).some(j => P.garrison[j] === id))
      : held;
    let go = kids.filter(
      j =>
        (P.reserveOut || j !== P.reserve) &&
        !P.errand?.[j] &&
        !(g2On(rt) && onMission(rt, P, j)) &&
        !mobilityVeto(rt, force, rt.ext[j], reps[rt.ext[j]]) &&
        !(reps[rt.ext[j]]?.strength < 0.3)
    );
    const share = Math.max(1, Math.ceil(go.length * HOLD_SHARE)),
      keep = P.line ? Math.min(share, guard.length) : held.length ? share : 0,
      garrison = Object.create(null);
    for (const j in P.errand) garrison[j] = P.garrison[j];
    for (let k = 0; k < keep && go.length; k++) {
      const id = guard[k] || guard[0];
      // freeObjective sends the reserve out to hold an objective. From then on it is a squad like the others: the nearest stays.
      const first = j => !rt.flags.freeObjective && j === P.reserve;
      go.sort((a, b) => first(b) - first(a) || range(a, id) - range(b, id) || a - b);
      // Keep an incumbent instead of waiting indefinitely for an order
      // the proposed replacement has never received.
      if (rt.flags.logisticsMobility && !holdsPost(rt, force, P, go[0], id)) {
        const incumbent = go.findIndex(j => P.garrison[j] === id);
        if (incumbent > 0) go.unshift(go.splice(incumbent, 1)[0]);
      }
      garrison[go.shift()] = id;
    }
    if (rt.flags.logisticsMobility && !handoverReady(rt, force, P, held, kids, garrison)) return P;
    // After a failed attack only the squads out of contact, and only to a destination the ledger's rules allow.
    if (failed) go = go.filter(j => contactState(rt, reps[rt.ext[j]], true) === false);
    const picture = powerPicture(rt, force, kids, { ...P, garrison }, P.reserve, P.reserveOut);
    // A follow-up is a new assignment. A held squad still counts in G4's original line power.
    if (rt.flags.cohesionHold) go = go.filter(j => !shaken(rt, j));
    if (!(coursePower(picture, rt, go).share >= EFFORT_SHARE)) return P;
    let best = null;
    for (const option of planOptions(rt, force)) {
      const id = option.steps[0];
      if (id == null || id === failed || culminatedAny(rt, force, id)) continue;
      if (failed && !destination(rt, force, objective(id), meanPos(rt, force, go), failed, go).ok) continue;
      const score = scorePlan(rt, force, option, go).score;
      if (!best || score > best.score) best = { steps: option.steps, members: go, garrison, score };
    }
    if (!best) return P;
    /* An objective nobody has eyes on does not hold him back. He went to the first one that way, with the whole main
       effort, and on a large map the next is out of sight from the last. His trace says so. */
    const unseen = opposition(rt, force, objective(best.steps[0])) == null ? ' (not seen yet)' : '',
      stay = Object.entries(garrison).map(
        ([j, id]) => ', ' + rt.ext[j] + (P.errand?.[j] ? ' goes to ' : ' stays at ') + id
      );
    return commitPlan(rt, force, 'on to ' + best.steps[0] + unseen + stay.join(''), best);
  }

  /* nextMove (spec 020): while he attacks he has his next move ready, and an attack that failed does not leave him standing in
     front of the enemy. The squads needed to hold him there stay (HOLD_SHARE of the line, those in contact and the nearest
     first). The others break away together and go on. What he knows of the way is an estimate, made again at each decision: how
     long each squad would take by the map, on foot or on one of his trucks. */
  const PACE = 2, // m/s a squad on foot makes good over 130 to 570 m, stops and all
    LIFT_M = 140, // m a squad has to go before a truck comes for it (trucks.js)
    LIFT_S = 50, // s until the truck is there and the men are on it
    FETCH_M = 240, // m it goes to fetch them (trucks.js). It waits at his base, as far as he knows
    TRIP_S = 240, // s: the longest trip he sends squads on
    LOOK_S = 300, // s an enemy seen somewhere still counts
    ODDS = 1.5; // times the enemy he reckons there: 8 in 10 of those attacks worked (spec 017)
  // What his men last saw at each objective, and when.
  function lookUpdate(rt, force) {
    const looks = (ledgerOf(rt, force).looks ||= Object.create(null));
    for (const o of objectiveList(rt)) {
      // Seen from near it, or an enemy reported there from farther off.
      const near = opposition(rt, force, o),
        told = believedThreat(rt, force, o) - flagThreat(rt, force, o);
      if (near != null || told > 0) looks[o.id] = { t: rt.t, enemy: near ?? told };
    }
  }
  /* The enemy he reckons there by that look, as many as stood there on average in eight battles (spec 020): 20 where several
     groups were seen, 12 where one was, 1 where they saw nobody, and 7 where nobody has looked. */
  const reckonedMen = look => (!look ? 7 : look.enemy >= 1 ? 20 : look.enemy > 0 ? 12 : 1);
  // G7d. Count consecutive reports from this assignment only. Do not
  // bridge a gap, a changed pickup area, a trip or an undated warning.
  function pickupSince(rt, force, squad, r, release) {
    const history = rt.ledgers?.[force]?.hist[squad];
    if (
      !history?.length ||
      history[history.length - 1].t !== r.src ||
      !Number.isFinite(r.assignedAt) ||
      r.assignedAt < 0
    )
      return null;
    let since = r.src;
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (
        !(h.t >= r.assignedAt && h.t <= since && since - h.t <= EVIDENCE_HOT) ||
        (release != null && h.t <= release) ||
        h.pickupOrder !== r.assignedAt ||
        h.obj !== r.order ||
        h.contact !== false ||
        !(dist(h.x, h.z, r.x, r.z) <= OBS_R)
      )
        break;
      since = h.t;
    }
    return since < r.src ? since : null;
  }

  // Allocate forecast slots within one candidate plan. No claim reaches
  // the dispatcher. A separate plan starts with the same reported fleet.
  function compareLifts(rt, force, o, proposals) {
    const rf = currentLogistics(rt, force),
      fleet = rf?.mobility;
    if (
      !Number.isSafeInteger(fleet?.parked) ||
      fleet.parked <= 0 ||
      !rt.reports.liftQuotes ||
      !proposals.length
    )
      return;
    const offers = [],
      cs = routeContacts(rt, force);
    for (const p of proposals) {
      const { squad, foot, passage } = p,
        r = rt.reports[force][squad];
      // G3 can retain a sourced crossing time after the original shelter
      // observation expires. Use it only as the walking clock. A reported
      // exposure or a route warning vetoes the separate direct estimate.
      if (
        !reactionFix(rt, r) ||
        !r.assignmentConfirmed ||
        r.contact ||
        mobilityVeto(rt, force, squad, r) ||
        passage?.access !== 'reported-passable' ||
        !passage.footEta?.sources ||
        !Number.isFinite(passage.travelSeconds) ||
        !(passage.exposedSeconds === 0 || passage.exposedSeconds === null) ||
        !matchingPassage(rt, force, passage, o.id, new Set([squad])) ||
        wayBlocked(r.x, r.z, o.x, o.z, cs, 0, WAY_CLEAR)
      )
        continue;
      const fix = passage.footEta.sources.fixes[0];
      if (fix.observedAt !== r.src || fix.receivedAt !== r.t) continue;
      const since = pickupSince(rt, force, squad, r, fleet.released[squad]);
      if (since == null) continue;
      const quote = rt.reports.liftQuotes(squad, o.id, since, PACE);
      if (
        !quote ||
        quote.side !== rf.side ||
        quote.epoch !== rf.epoch ||
        quote.at !== rt.t ||
        quote.squad !== squad ||
        quote.axis !== o.id ||
        quote.observedAt !== r.src ||
        quote.receivedAt !== r.t ||
        !Array.isArray(quote.offers)
      )
        continue;
      for (const q of quote.offers) {
        if (
          !Number.isSafeInteger(q?.slot) ||
          q.slot < 0 ||
          !Number.isSafeInteger(q.capacity) ||
          q.capacity < Math.ceil(believedMen(r))
        )
          continue;
        const legs = [q.fetch, q.load, q.transit, q.dismount, q.footFinish];
        if (
          !legs.every(t => Number.isFinite(t) && t >= 0) ||
          !q.load ||
          !q.transit ||
          !q.dismount ||
          !q.footFinish
        )
          continue;
        const seconds = legs.reduce((a, b) => a + b, 0);
        if (seconds < Math.min(foot, passage.travelSeconds))
          offers.push({ p, q, seconds, gain: foot - seconds });
      }
    }
    offers.sort((a, b) => b.gain - a.gain || a.q.slot - b.q.slot);
    const used = new Set();
    for (const { p, q, seconds } of offers) {
      if (used.size >= fleet.parked) break;
      if (p.estimate || used.has(q.slot)) continue;
      used.add(q.slot);
      p.estimate = { ...q, seconds, foot: p.foot, at: rt.t, axis: o.id, squad: p.squad };
    }
  }

  // The original nextMove estimate uses issued capacity and a fixed pickup
  // allowance. G7d requires an owner quote and separate passage evidence.
  function tripTimes(rt, force, squads, o) {
    const trips = squads.map(j => {
      const r = rt.reports[force][rt.ext[j]],
        far = Math.max(0, dist(r.x, r.z, o.x, o.z) - o.r),
        home = dist(r.x, r.z, rt.f.safeX[force], rt.f.safeZ[force]),
        way = rt.reports.trip?.(r.x, r.z, o.x, o.z) || { walk: Infinity, drive: Infinity },
        foot = Math.max(0, way.walk - o.r) / PACE;
      return { j, s: foot, gain: far >= LIFT_M && home <= FETCH_M ? foot - LIFT_S - way.drive : 0 };
    });
    if (rt.flags.logisticsEstimates) {
      const proposals = [];
      for (const trip of trips) {
        const squad = rt.ext[trip.j],
          r = rt.reports[force][squad];
        trip.gain = 0;
        if (mobilityVeto(rt, force, squad, r)) trip.s = Infinity;
        else if (Number.isFinite(trip.s) && trip.s > 0)
          proposals.push({ squad, foot: trip.s, passage: coursePassage(rt, o.id, [trip.j]), trip });
      }
      compareLifts(rt, force, o, proposals);
      for (const p of proposals)
        if (p.estimate) {
          p.trip.gain = p.trip.s - p.estimate.seconds;
          p.trip.s = p.estimate.seconds;
          p.trip.lift = true;
          p.trip.estimate = p.estimate;
        }
      return trips;
    }
    trips
      .filter(w => w.gain > 0)
      .sort((a, b) => b.gain - a.gain || a.j - b.j)
      .slice(0, rt.reports.issuedLifts || 0)
      .forEach(w => {
        w.s -= w.gain;
        w.lift = true;
      });
    return trips;
  }
  /* Where he would go from `from` if the attack there failed now: to an objective that two squads or more can reach in TRIP_S s
     with ODDS times the men he reckons there, with no enemy he knows of beside the way. Of those the best by the score of any
     plan, with the estimate for the way and what he reckons there. Null when there is none. */
  function nextFrom(rt, force, P, from) {
    const report = j => rt.reports[force]?.[rt.ext[j]],
      there = rt.objectives.get(from),
      { looks, ready } = ledgerOf(rt, force),
      cs = knownContacts(rt, force),
      // A squad told to hold for the recovery itself can go. One in distress has its own mission, and stays.
      tied = j => {
        const m = onMission(rt, P, j) && P.g2[j];
        return m && (m.kind !== 'consolidationHold' || m.eyes || m.reaction);
      },
      met = j => contactState(rt, report(j), true) !== false,
      far = j => dist(report(j).x, report(j).z, there.x, there.z),
      line = livingChildren(rt, force).filter(
        j => (P.reserveOut || j !== P.reserve) && P.garrison[j] == null && !P.errand?.[j]
      ),
      fit = line
        .filter(j => {
          const r = report(j);
          return !tied(j) && fresh(rt, r, true) && r.transit === 0 && r.strength >= 0.3 && !shaken(rt, j);
        })
        .sort((a, b) => met(b) - met(a) || far(a) - far(b) || a - b),
      stay = fit.some(met) ? Math.ceil(line.length * HOLD_SHARE) - line.filter(tied).length : 0,
      free = fit.slice(Math.max(0, stay));
    let best = null;
    for (const option of planOptions(rt, force)) {
      const id = option.steps[0],
        o = id == null ? null : rt.objectives.get(id);
      if (!o || id === from || culminatedAny(rt, force, id)) continue;
      const look = rt.t - looks[id]?.t <= LOOK_S ? looks[id] : null,
        foe = reckonedMen(look),
        short = cs.filter(c => dist(c.x, c.z, o.x, o.z) > o.r + SEEN_AT),
        go = tripTimes(rt, force, free, o).filter(
          ({ j, s }) => s <= TRIP_S && !wayBlocked(report(j).x, report(j).z, o.x, o.z, short, 30, WAY_CLEAR)
        ),
        members = go.map(w => w.j),
        men = members.reduce((n, j) => n + believedMen(report(j)), 0);
      if (go.length < 2 || men < ODDS * foe) continue;
      const s = Math.max(...go.map(w => w.s)),
        at = meanPos(rt, force, members),
        // The way counts as it does in any plan (scorePlan), but as long as the estimate says.
        way = (s * PACE - dist(at.x, at.z, o.x, o.z)) / 250,
        kept = id === ready ? PLAN_MARGIN : 0, // the one he has ready, unless another is clearly better
        score = scorePlan(rt, force, option, members).score + kept - way - 0.5 * (foe / men);
      if (best && score <= best.score) continue;
      const lifts = go.filter(w => w.lift).length;
      best = { id, steps: option.steps, score, members, s, lifts, men, foe, look };
    }
    return best;
  }
  const nextSays = (rt, n) =>
    `${n.id}: ${n.members.length} squads, about ${Math.round(n.s / 10) * 10} s` +
    (n.lifts ? `, ${n.lifts} by truck` : '') +
    `, ${Math.round(n.men)} men against about ${n.foe} ` +
    (n.look ? `(seen ${Math.round(rt.t - n.look.t)} s ago)` : '(not seen)');
  function moveOn(rt, force, P) {
    const L = ledgerOf(rt, force),
      from = P.consolidate || (P.steps.length ? P.focus : null);
    lookUpdate(rt, force);
    // As with his front line: not on a map where he has no rear.
    const next = P.line && from ? nextFrom(rt, force, P, from) : null;
    if (!next) return P;
    if (!P.consolidate) {
      if (next.id !== L.ready) rt.trace(force, 'next', 'after ' + from + ' ' + nextSays(rt, next));
      L.ready = next.id;
      return P;
    }
    // He commits: no other move within AXIS_DWELL s.
    if (rt.t - L.movedAt < AXIS_DWELL) return P;
    L.movedAt = rt.t;
    for (const j of next.members) if (P.g2?.[j]) releaseMission(rt, force, P, j, 'goes on to ' + next.id);
    rt.trace(
      force,
      'next',
      from + ' failed: ' + next.members.map(j => rt.ext[j]).join(',') + ' go on to ' + nextSays(rt, next)
    );
    const N = commitPlan(rt, force, 'next after ' + from + ' ' + nextSays(rt, next), {
      steps: next.steps,
      members: next.members,
      garrison: P.garrison
    });
    // Those that stay hold their ground while they are in contact (axisElse).
    N.departure = { at: rt.t, axis: next.id, members: next.members.map(j => rt.ext[j]) };
    N.away = Object.fromEntries(next.members.map(j => [j, rt.t]));
    return N;
  }
  /* They commit: a squad that goes on does not stop for a fight on the way. The enemy it leaves would hold it again 100 m on
     (spec 020). It fights when it or the enemy it meets is within AT_IT m of the objective, and after TRIP_S s whatever happens. */
  const AT_IT = 100;
  function breakingAway(rt, force, P, j) {
    const since = P.away?.[j];
    if (since == null || !P.effort.includes(j)) return false;
    const r = rt.reports[force]?.[rt.ext[j]],
      o = rt.objectives.get(P.focus),
      at = p => dist(p.x, p.z, o.x, o.z) <= o.r + AT_IT;
    if (rt.t - since < TRIP_S && !(fresh(rt, r) && (at(r) || (contactState(rt, r) && at(r.contact)))))
      return true;
    delete P.away[j];
    return false;
  }

  function intendRun(c) {
    var rt = c.rt,
      force = c.i;
    if (!rt.plans) rt.plans = [];
    var P = rt.plans[force] || commitPlan(rt, force, 'first plan'),
      mine = sideOf(rt, force);
    // Garrisons on objectives no longer believed ours are free again.
    const relieve = () => {
      for (const j in P.garrison)
        if (ownerOf(rt, force, P.garrison[j]) !== mine && !P.errand?.[j]) delete P.garrison[j];
    };
    // freeObjective: before he decides anything. A squad that held what he lost is the nearest to it.
    const joiners = rt.flags.sizedDrop ? landings(c, P) : null;
    if (rt.flags.freeObjective) {
      endErrands(rt, force, P);
      relieve();
    }
    if (rt.flags.frontLine) postGuards(rt, force, P);
    if (rt.flags.g55 && rt.flags.twoSides) reviewJoiners(rt, force, P);
    if (rt.flags.axisLedger) ledgerUpdate(rt, force);
    if (g2On(rt)) distressUpdate(rt, force, P);
    const pending = rt.flags.boundedProbe ? { plan: P } : null;
    var broken = planBroken(rt, force, P, pending);
    if (broken) {
      var was = P.focus;
      P = commitPlan(rt, force, broken);
      if (rt.flags.axisLedger) {
        if (/^axis culminated/.test(broken)) ledgerOf(rt, force).brokeAt = rt.t;
        if (P.focus !== was) P.refocusAt = rt.t;
        /* The weight of the attack moved (to another axis, or to defence when consolidating); or, holding,
           the defence moved to another objective held, traced as that and not as a shift of an attack. */
        if (P.focus !== was && !P.steps.length && !P.consolidate && P.focus)
          rt.trace(force, 'axis', 'defend ' + P.focus + ' (was ' + (was || 'none') + '): ' + broken, P.score);
        else if (P.focus !== was)
          rt.trace(
            force,
            'axis',
            'weight from ' +
              (was || 'defence') +
              ' to ' +
              (P.consolidate ? 'defence' : P.focus || 'defence') +
              ': ' +
              broken,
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
    else if (newest > P.lastKid || joiners) {
      // landings returns the same list G5 keeps in L.second. An ordinary
      // arrival in this review must never become a member of that flight.
      var newcomers = rt.flags.logisticsTiming ? (joiners || []).slice() : joiners || [];
      for (var nk = 0; nk < kidsAll.length; nk++)
        // sizedDrop: the men of a flight have a place of their own. They are no part of the plan until it is taken.
        if (kidsAll[nk] > P.lastKid && !P.errand?.[kidsAll[nk]]?.drop) newcomers.push(rt.ext[kidsAll[nk]]);
      P.lastKid = newest;
      if (newcomers.length) {
        if (rt.flags.logisticsTiming) {
          const receipts = receiptsAtReview(rt, force);
          const ledger = ledgerOf(rt, force);
          for (const squad of newcomers) {
            const receipt = receipts?.get(squad);
            if (receipt) ledger.freshAt = Math.max(ledger.freshAt, receipt.at);
          }
        } else if (rt.flags.renewedAttack) ledgerOf(rt, force).freshAt = rt.t;
        P = commitPlan(rt, force, 'reinforced by ' + newcomers.join(', '));
      }
    }
    /* Its objective taken (believed ours): the next step. The main-effort
       squad nearest it stays to hold it, if the main effort has another.
       freeObjective: and if none was sent there to hold it. */
    var guard = 0;
    while (
      P.steps.length &&
      P.step < P.steps.length &&
      ownerOf(rt, force, P.steps[P.step]) === mine &&
      guard++ < 4
    ) {
      var taken = rt.objectives.get(P.steps[P.step]);
      const there =
        rt.flags.freeObjective &&
        Object.entries(P.garrison).some(([j, id]) => id === taken.id && rt.i.alive[j]);
      const line = P.line && frontLine(rt, force);
      if (P.effort.length > 1 && !there && (!line || line.includes(taken.id))) {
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
      if (rt.flags.courseChoice && P.step < P.steps.length) {
        P = commitPlan(rt, force, taken.id + ' taken: assess next course');
        break;
      }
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
    if (rt.flags.nextObjective) P = goOn(rt, force, P);
    if (rt.flags.nextMove) P = moveOn(rt, force, P);
    if (!P.steps.length) {
      var nf = planFocus(rt, force, P);
      /* axisLedger: the defence moving to another objective held is a decision too, traced as one, and not
         made again within AXIS_DWELL s of the last (no dithering between two objectives held). */
      if (nf !== P.focus && rt.flags.axisLedger && nf && P.focus && rt.t - P.refocusAt < AXIS_DWELL)
        nf = P.focus;
      if (nf !== P.focus) {
        if (rt.flags.axisLedger && nf && P.focus) {
          rt.trace(
            force,
            'axis',
            'defend ' + nf + ' (was ' + P.focus + '): the enemy believed more at ' + nf,
            P.score
          );
          P.refocusAt = rt.t;
        }
        P.focus = nf;
        P.effort = [];
      }
    }
    P.held = heldBy(rt, force);
    var why = reserveTrigger(rt, force, P);
    // A newly selected crossing cannot take a reserve along on an old gain.
    if (P.departure?.at === rt.t && /^exploit:/.test(why)) why = null;
    if (why && rt.flags.courseChoice && /^exploit:/.test(why)) {
      const report = (rt.reports[force] || {})[rt.ext[P.reserve]];
      const route = coursePassage(rt, P.focus, [P.reserve]);
      if (
        !fresh(rt, report, true) ||
        contactState(rt, report, true) !== false ||
        report.transit !== 0 ||
        !Number.isSafeInteger(report.size) ||
        report.size <= 0 ||
        !Number.isFinite(report.strength) ||
        report.strength <= 0 ||
        report.strength > 1 ||
        !usablePassage(route)
      )
        why = null;
    }
    // The covering element must come from the line, not from the reserve.
    if (rt.flags.coordinatedAssault && /^exploit:/.test(why)) why = null;
    if (why) releaseReserve(rt, force, P, why);
    fillEffort(rt, force, P);
    if (
      rt.flags.courseChoice &&
      P.steps.length &&
      P.courseChoice?.allocation &&
      P.courseChoice.allocation.at === rt.t &&
      P.courseChoice.allocation.main.denominator > 0 &&
      P.courseChoice.allocation.thinned &&
      !onGoal(rt, force, P)
    ) {
      P = commitPlan(rt, force, 'reported concentration unavailable at ' + P.focus);
    }
    if (rt.flags.courseChoice && P.courseChoice) {
      P.courseChoice.protection = Object.entries(P.g2 || {}).map(([j, m]) => ({
        squad: rt.ext[j],
        axis: m.axis,
        selected: m.course,
        until: m.until,
        relief: reliefBrief(rt, m)
      }));
    }
    if (rt.flags.freeObjective) sendToFree(rt, force, P);
    if (pending) updateProbe(rt, force, P, pending);
    if (rt.flags.sizedDrop) wantDrop(rt, force, P);
    // One support decision. Observe an existing barrage before requesting air.
    if (!c.considerAir?.()) {
      if (rt.flags.approachBarrage) approachSupport(c, P);
      if (rt.flags.recoveryBarrage) recoverySupport(c, P);
    }
    if (rt.flags.coordinatedAssault) coordinate(rt, force, P, livingChildren(rt, force));
    if (rt.flags.tankEffort) P.tanks = tanksTo(rt, P);
    relieve();
    var kids = livingChildren(rt, force),
      assigned = Object.create(null);
    /* lastOrder: he goes by the order he last sent a squad, not by the last one that reached it. An order takes some
       seconds by radio. Two different ones on the way to a squad would otherwise have him repeat each as the other arrives. An
       order from before a fresh squad first said where it is was a guess, and does not hold him to it. */
    const told = j =>
      !rt.flags.lastOrder
        ? rt.orders[j] || null
        : P.sent[j] && !P.guess[j]
          ? { objectiveId: P.sent[j] }
          : null;
    for (var q = 0; q < kids.length; q++) {
      var ex = told(kids[q]);
      if (ex && ex.objectiveId) assigned[ex.objectiveId] = (assigned[ex.objectiveId] || 0) + 1;
    }
    var focusObj = P.focus ? rt.objectives.get(P.focus) : null;
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k],
        current = told(j);
      if (j === P.reserve && !P.reserveOut) {
        holdReserve(rt, force, j);
        P.sent[j] = null;
        continue;
      }
      // G2: a squad on a distress mission is told its mission, and nothing else, until it ends.
      if (g2On(rt) && onMission(rt, P, j)) {
        missionOrder(rt, force, P, j);
        continue;
      }
      const leg = activeLeg(rt, P, j);
      if (leg) {
        const { id, axis, epoch, at, until } = P.probe,
          objective = rt.objectives.get(axis);
        missionOrder(rt, force, P, j, {
          x: leg.x,
          z: leg.z,
          r: leg.r,
          course: 'boundedProbe',
          until,
          lookX: objective.x,
          lookZ: objective.z,
          probe: {
            id,
            axis,
            epoch,
            at,
            ...(rt.flags.openingCommitment
              ? {
                  squad: leg.squad,
                  fromX: leg.fromX,
                  fromZ: leg.fromZ,
                  observedAt: leg.observedAt
                }
              : {})
          }
        });
        continue;
      }
      if (current && current.objectiveId && assigned[current.objectiveId] > 0)
        assigned[current.objectiveId]--;
      var o =
        P.garrison[j] != null
          ? rt.objectives.get(P.garrison[j])
          : focusObj && P.effort.indexOf(j) >= 0
            ? focusObj
            : rt.flags.axisLedger
              ? axisElse(rt, force, P, j, current, assigned)
              : chooseObjective(rt, force, j, current, assigned);
      if (!o) continue;
      if (rt.flags.axisLedger) delete P.holdAt[j];
      assigned[o.id] = (assigned[o.id] || 0) + 1;
      P.sent[j] = o.id;
      P.guess[j] = !rt.reports[force]?.[rt.ext[j]];
      const wave =
        rt.flags.coordinatedAssault && P.wave?.axis === o.id && P.wave.members.includes(rt.ext[j])
          ? P.wave
          : null;
      // renewedAttack: a squad of the attack that is not in the line it formed up in goes straight in (coordinate).
      const late = rt.flags.renewedAttack && P.wave?.axis === o.id && P.effort.includes(j),
        line = !P.next && P.march !== o.id && !P.errand?.[j] && !late;
      if (rt.flags.coordinatedAssault && !wave && line && ownerOf(rt, force, o.id) !== mine) {
        holdGround(rt, force, P, j);
        continue;
      }
      orderToObjective(
        rt,
        force,
        j,
        o,
        wave,
        P.effort.includes(j) ? salvoFor(P) : null,
        !!P.errand?.[j] && !P.errand[j].drop,
        breakingAway(rt, force, P, j)
      );
    }
  }
  /* axisLedger: a squad outside the main effort, the garrisons and the reserve. No secondary assault:
     attacking, it is unfit for the effort (spent, or its own attack culminated here) and holds its
     ground; consolidating, the squads that were attacking hold theirs; otherwise it defends what is held,
     or holds its ground when nothing is. Returns the objective to defend, or null once told to hold. */
  function axisElse(rt, force, P, j, current, assigned) {
    // A squad left in contact must not be sent away on a defensive order.
    // Reserve, garrison and live distress orders already took precedence.
    if (P.departure || (rt.flags.boundedProbe && P.probe && P.probe.endedAt == null)) {
      const report = rt.reports[force]?.[rt.ext[j]];
      if (!fresh(rt, report, true) || contactState(rt, report, true) !== false) {
        if (!P.holdAt[j] && !report) return null;
        holdGround(rt, force, P, j);
        return null;
      }
    }
    if (P.consolidate && P.holdAt[j]) {
      holdGround(rt, force, P, j);
      return null;
    }
    /* A support squad whose axis culminated consolidates as the main effort does: it holds its ground
       AXIS_DWELL s at least, then goes on only to what is held or to a legal destination. */
    var was = P.support[j];
    if (was && !P.offAxis[j] && culminatedAny(rt, force, was)) P.offAxis[j] = { from: was, at: rt.t };
    var off = P.offAxis[j],
      // G4 retires the named G1 support assault, including after a gain.
      // Only a defence may compete outside the main effort. With no held
      // objective, the existing hold order below keeps the squad local.
      o = chooseObjective(rt, force, j, current, assigned, rt.flags.singleAssault);
    if (off && o) {
      var ok =
        ownerOf(rt, force, o.id) === sideOf(rt, force) ||
        (o.id !== off.from &&
          rt.t - off.at >= AXIS_DWELL &&
          destination(rt, force, o, groupPos(rt, j), off.from, [j]).ok);
      if (!ok) o = null;
      else delete P.offAxis[j];
    }
    /* The focus is the main effort's objective: a squad outside it may defend there but never assault it
       as a supporting squad. Otherwise this would be an unnamed secondary assault on the main effort. */
    if (o && o.id === P.focus && ownerOf(rt, force, o.id) !== sideOf(rt, force))
      o = chooseObjective(rt, force, j, current, assigned, true);
    if (!o) {
      holdGround(rt, force, P, j);
      return null;
    }
    /* A support mission is legal only while supportLegal holds, weighed every cycle (Sol 8063157550): when
       it ends the squad consolidates, and starts no new one for AXIS_DWELL s. A change of focus is a new
       mission too (the trace names the focus it supports). */
    var assault = ownerOf(rt, force, o.id) !== sideOf(rt, force) && o.id !== P.focus;
    var starting = P.support[j] !== o.id || P.supportOf[j] !== P.focus;
    if (
      assault &&
      (!supportLegal(rt, force, P, starting) ||
        (starting && P.supportEnd[j] != null && rt.t - P.supportEnd[j] < AXIS_DWELL))
    ) {
      if (P.support[j]) P.supportEnd[j] = rt.t;
      P.support[j] = null;
      o = chooseObjective(rt, force, j, current, assigned, true);
      if (!o) {
        holdGround(rt, force, P, j);
        return null;
      }
      assault = false;
    }
    if (assault) {
      // Named again when the focus it supports changes: the trace states the mission as it stands.
      if (P.support[j] !== o.id || P.supportOf[j] !== P.focus)
        rt.trace(
          force,
          'axis',
          'support: ' +
            rt.ext[j] +
            ' to seize ' +
            o.id +
            ' beside the main effort at ' +
            P.focus +
            ' (main effort ' +
            Math.round(effortPower(rt, force, P).share * 100) +
            '% of the reported power)'
        );
      P.support[j] = o.id;
      P.supportOf[j] = P.focus;
    } else {
      if (P.support[j]) P.supportEnd[j] = rt.t;
      P.support[j] = null;
    }
    return o;
  }
  /* A support assault beside the main effort (Kit 8063139231): while the main effort attacks, is not stuck
     (by the ledger's 60 s, or a last 30 s that the census would call stalled or bleeding) and keeps
     EFFORT_SHARE of the reported power the general can move; or while he holds what he has taken. Never
     while he consolidates. */
  function supportLegal(rt, force, P, starting) {
    if (P.consolidate) return false;
    if (!P.steps.length) {
      // Holding what he has taken: an objective held now that he did not hold when the battle began.
      var start = P.heldAtStart || [],
        now = heldBy(rt, force);
      if (!P.focus) return false;
      for (var h = 0; h < now.length; h++) if (start.indexOf(now[h]) < 0) return true;
      return false;
    }
    var st = rt.ledgers && rt.ledgers[force] ? rt.ledgers[force].last[P.focus] : null;
    if (st && st.contact >= 0.5 && st.ground < 15) return false;
    if (effortBad(rt, force, P)) return false;
    /* A new mission does not open while the main effort is in a fight it is not clearly winning (most of
       its squads in contact on fresh reports, and not 15 m gained over the ledger's window): concentrate
       first. One under way is ended only by the rules above. */
    if (starting && effortInContact(rt, force, P) && !(st && st.ground >= 15)) return false;
    /* Nor while the axis was last judged stuck, however long ago (a renewed attack after a consolidation):
       it is presumed stuck until a newer whole window shows otherwise. Unknown is never taken as going well. */
    var vd = rt.ledgers && rt.ledgers[force] ? rt.ledgers[force].verdict[P.focus] : null;
    if (starting && vd && vd.bad) return false;
    /* And the last whole window, the one a mission opened now is judged on, must be clearly going, not just
       short of stuck: CLEAR_GAIN m gained, or CLEAR_SLOW m with no man lost. Near the line his reports can
       be wrong either way, and a doubtful axis is not one to open a second attack beside. */
    if (starting) {
      var aw = Math.floor((rt.t - WINDOW_LAG) / 30) * 30,
        lw = aw >= 30 ? axisWindow(rt, force, P.focus, aw - 30, aw) : null;
      if (lw && lw.n && !(lw.gain >= CLEAR_GAIN || (lw.gain >= CLEAR_SLOW && lw.lost < 1))) return false;
    }
    /* Nor in the last WINDOW_EDGE s of a window aligned to 0, 30, 60 s or the first WINDOW_LAG s after one:
       the window that judges a mission opened then has not ended, or its last reports are not in. */
    var into = rt.t - Math.floor(rt.t / 30) * 30;
    if (starting && (into < WINDOW_LAG || into > 30 - WINDOW_EDGE)) return false;
    // A mission opens with SHARE_MARGIN to spare over EFFORT_SHARE: his reports of his own power lag too.
    return effortPower(rt, force, P).share >= EFFORT_SHARE + (starting ? SHARE_MARGIN : 0) - 1e-9;
  }
  function effortInContact(rt, force, P) {
    var reps = rt.reports[force] || {},
      n = 0,
      c = 0;
    for (var k = 0; k < P.effort.length; k++) {
      var r = reps[rt.ext[P.effort[k]]];
      if (!fresh(rt, r, true)) continue;
      n++;
      if (contactState(rt, r, true)) c++;
    }
    return n > 0 && c > n / 2;
  }
  /* The main effort's last 30 s as the census judges an axis window, from its squads' reports in the
     ledger: stalled (under 5 m gained and under 2 men lost, in contact) or bleeding (2 men lost or more,
     under 15 m gained). Judged on the last 30 s and on the last whole window aligned to 0, 30, 60 s
     that ended in the last 30 s (the census's windows); either bad is bad. */
  function effortBad(rt, force, P) {
    var a1 = Math.floor(rt.t / 30) * 30;
    return effortWindow(rt, force, P, rt.t - 30, rt.t) || effortWindow(rt, force, P, a1 - 30, a1);
  }
  function effortWindow(rt, force, P, t0, t1) {
    return !!P.focus && axisWindow(rt, force, P.focus, t0, t1).bad;
  }
  /* An axis's window as the census judges it, from the ledger's reports: { n, gain, lost, bad } over the
     squads assaulting it when the window began, each squad's place and men estimated at the window's two
     edges from the reports either side (no further than EDGE_S off), wherever it went in between. */
  function axisWindow(rt, force, id, t0, t1) {
    var L = rt.ledgers && rt.ledgers[force],
      o = id != null ? rt.objectives.get(id) : null,
      none = { n: 0, gain: 0, lost: 0, bad: false };
    if (!L || !o) return none;
    var lost = 0,
      gain = 0,
      wsum = 0,
      worst = Infinity,
      n = 0,
      contact = false;
    for (var key in L.hist) {
      var h = L.hist[key],
        a = atEdge(h, t0),
        b = atEdge(h, t1);
      if (!a || !b || a.obj !== id || a.posture !== 'assault') continue;
      n++;
      lost += Math.max(0, a.men - b.after.men);
      var g = dist(a.x, a.z, o.x, o.z) - dist(b.x, b.z, o.x, o.z),
        // weighted by its men, as the census averages its men's gains
        w = Math.max(0.5, b.after.men);
      gain += w * g;
      wsum += w;
      worst = Math.min(worst, g);
      for (var q = 0; q < h.length; q++)
        if (h[q].t >= t0 - EDGE_S && h[q].t <= t1 + EDGE_S && historyContact(rt, h[q], false, h[q].t))
          contact = true;
    }
    if (!n) return none;
    gain /= wsum;
    /* Bad as the census would call it, on the worst squad's ground (Ergo, #1148): the census's per-man mean
       can only be read from the men, so one squad going backwards is never averaged away by another's gain.
       The men-weighted mean is kept for the margin a new mission needs (supportLegal). */
    return {
      n: n,
      gain: gain,
      worst: worst,
      lost: lost,
      bad: (worst < 5 && lost < 2 && contact) || (lost >= 2 && worst < 15)
    };
  }
  /* A squad's estimated report at time t: its place interpolated between the reports either side, its
     report before t, and (after) the first report after t, which counts a man lost by t. Null when the
     nearest report on a side is more than EDGE_S off. */
  function atEdge(h, t) {
    var before = null,
      after = null;
    for (var k = 0; k < h.length; k++) {
      if (h[k].t <= t) before = h[k];
      else if (!after) after = h[k];
    }
    if (!before || t - before.t > EDGE_S) return null;
    if (!after || after.t - t > EDGE_S) after = before;
    var u = after.t > before.t ? (t - before.t) / (after.t - before.t) : 0;
    return {
      x: before.x + u * (after.x - before.x),
      z: before.z + u * (after.z - before.z),
      men: before.men,
      obj: before.obj,
      posture: before.posture,
      after: after
    };
  }
  function effortPower(rt, force, P) {
    var reps = rt.reports[force] || {},
      kids = livingChildren(rt, force),
      all = 0,
      mine = 0;
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if ((j === P.reserve && !P.reserveOut) || P.garrison[j] != null) continue;
      // The men he believes it has (its last report, or full strength before its first): his own roster, not the enemy's.
      var p = believedMen(reps[rt.ext[j]]);
      all += p;
      if (P.effort.indexOf(j) >= 0) mine += p;
    }
    return { all: all, effort: mine, share: all > 0 ? mine / all : 0 };
  }
  // A reported defender in a work is evidence of a defended site, never a
  // head count or clearance of any other route. Read the latest HQ inbox only.
  function strongpoints(rt, force, plan, sights) {
    const sites = new Map();
    for (const j of rt.children[force]) {
      const r = rt.reports[force]?.[rt.ext[j]];
      if (!r?.works || !fresh(rt, r, true)) continue;
      if (plan.sent[j] !== undefined && plan.sent[j] !== r.order) continue;
      for (const w of r.works) {
        if (w.axis !== r.order || w.assignedAt !== r.assignedAt || rt.t - w.observedAt > EVIDENCE_HOT)
          continue;
        // Keep disagreements between reporting squads visible to G5e before
        // the public site summary selects the newest report.
        if (sights) {
          const delivered =
            w.source === rt.ext[j] &&
            w.reportedAt === r.src &&
            w.receivedAt === r.t &&
            Number.isFinite(w.observedAt) &&
            w.assignedAt <= w.observedAt &&
            w.observedAt <= w.sentAt &&
            w.sentAt <= w.heardAt &&
            w.heardAt <= w.reportedAt;
          sights.push(delivered ? w : { axis: w.axis });
        }
        const prior = sites.get(w.site);
        if (
          !prior ||
          prior.observedAt < w.observedAt ||
          (prior.observedAt === w.observedAt && w.source < prior.source)
        )
          sites.set(w.site, {
            ...w,
            ...(w.point ? { point: { ...w.point } } : {}),
            onFocus: w.axis === plan.focus
          });
      }
    }
    return { sites: Array.from(sites.values()).sort((a, b) => a.site - b.site) };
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
        sentTo = P.sent[j] !== undefined ? P.sent[j] : o ? o.objectiveId : null,
        // axisLedger: told to hold the ground it reported (consolidating, or unfit for the main effort).
        holding = !!(rt.flags.axisLedger && P.holdAt && P.holdAt[j] && !sentTo),
        // G2: on a distress mission
        mission =
          g2On(rt) && onMission(rt, P, j) ? P.g2[j].course : activeLeg(rt, P, j) ? 'boundedProbe' : null;
      orders.push({
        squad: rt.ext[j],
        role: mission
          ? MISSION_ROLE[mission]
          : j === P.reserve && !P.reserveOut
            ? 'reserve'
            : P.garrison[j] != null
              ? 'garrison'
              : P.effort.indexOf(j) >= 0
                ? 'main effort'
                : holding
                  ? 'holding'
                  : 'supporting',
        objective: mission ? null : sentTo,
        // As he believes it: defend what he holds, assault the rest.
        posture: mission
          ? 'defend'
          : sentTo
            ? ownerOf(rt, force, sentTo) === sideOf(rt, force)
              ? 'defend'
              : 'assault'
            : holding
              ? 'defend'
              : null
      });
    }
    var out = {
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
      rev: P.rev
    };
    if (rt.flags.recoveryBarrage && rt.ledgers?.[force]?.barrage)
      out.barrage = JSON.parse(JSON.stringify(rt.ledgers[force].barrage));
    const reading = reconReading(rt, force);
    if (reading) out.recon = { ...reading };
    if (rt.ledgers?.[force]?.air)
      out.air = { ...rt.ledgers[force].air, axis: { ...rt.ledgers[force].air.axis } };
    if (rt.flags.boundedProbe && P.probes) out.probes = JSON.parse(JSON.stringify(P.probes));
    if (rt.flags.coordinatedAssault && P.wave) out.wave = JSON.parse(JSON.stringify(P.wave));
    if (rt.flags.openingCommitment && P.opening) out.opening = JSON.parse(JSON.stringify(P.opening));
    if (P.reportedPower) out.reportedPower = P.reportedPower;
    if (P.courseChoice) out.courseChoice = P.courseChoice;
    if (rt.flags.strongpointEvidence) out.strongpoints = strongpoints(rt, force, P);
    // axisLedger: each axis as the ledger has it (the objectives assaulted), and the one consolidated.
    if (rt.flags.axisLedger) {
      out.axes = rt.ledgers && rt.ledgers[force] ? axesBrief(rt, force) : {};
      out.consolidate = P.consolidate || null;
    }
    return out;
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

  // Choose whether to replace a missing slot. This never changes the plan,
  // issues orders, or asks for an enemy roster. Equipment counts are friendly.
  function vehicleDemand(rt, hq, own) {
    const plan = rt.plans[hq];
    if (!rt.i.alive[hq] || !plan) return {};
    let armor = false,
      holding = false,
      pressure = false,
      lift = false;
    const side = rt.i.side[hq] ? 'ge' : 'us';
    for (const j of rt.children[hq]) {
      if (!rt.i.alive[j] || rt.i.kind[j] !== K.SQUAD || rt.i.side[j] !== rt.i.side[hq]) continue;
      const r = rt.reports[hq]?.[rt.ext[j]];
      if (!fresh(rt, r, true)) continue;
      if (
        Number.isFinite(r.armorAt) &&
        r.armorAt >= 0 &&
        r.armorAt <= r.src &&
        rt.t - r.armorAt <= EVIDENCE_HOT
      )
        armor = true;
      const o = rt.objectives.get(r.order);
      if (
        !o ||
        !Number.isFinite(r.assignedAt) ||
        r.assignedAt < 0 ||
        r.assignedAt > r.src ||
        !Number.isFinite(r.x) ||
        !Number.isFinite(r.z) ||
        r.transit !== 0 ||
        !(r.strength > 0 && r.strength <= 1) ||
        !Number.isSafeInteger(r.size) ||
        r.size <= 0 ||
        plan.sent?.[j] !== r.order
      )
        continue;
      const d = dist(r.x, r.z, o.x, o.z);
      if (!r.contact && r.size * r.strength >= 3 && d >= own.lift && !own.carried.has(j)) lift = true;
      const belief = rt.objBelief[hq]?.[o.id];
      if (
        r.posture === 'defend' &&
        plan.focus &&
        plan.focus !== o.id &&
        d <= o.r &&
        belief?.owner === side &&
        Number.isFinite(belief.t) &&
        belief.t >= 0 &&
        belief.t <= rt.t &&
        rt.t - belief.t <= EVIDENCE_AGE
      )
        holding = true;
      if (
        o.id === plan.focus &&
        contactFresh(rt, r, true) &&
        r.contact.conf > 0 &&
        dist(r.contact.x, r.contact.z, o.x, o.z) <= o.r &&
        own.covered.has(o.id) &&
        !own.air(o)
      )
        pressure = true;
    }
    const needs = {};
    if (!own.hasTank) {
      if (armor) needs.tank = 'reported armor';
      else if (pressure) needs.tank = 'reported pressure without air';
      else if (holding) needs.tank = 'hold while advancing';
    }
    if (!own.freeTruck) {
      if (own.reinforcing) needs.truck = 'reinforcement lift';
      else if (lift) needs.truck = 'long transfer';
      else if (!own.hasTruck) needs.truck = 'transport reserve';
    }
    return needs;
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
    reconNeed,
    vehicleDemand,
    opportunityEvidence,
    reserveArea,
    holdRadius: HOLD_R,
    prepare: prepare,
    brief: brief,
    evidence: {
      age: reportAge,
      contactFresh: contactFresh,
      assignment: reportAssignment,
      fresh: fresh,
      AGE: EVIDENCE_AGE,
      HOT: EVIDENCE_HOT
    }
  };
});
