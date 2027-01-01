/* BRAID squad tactics — task publication, bounds and squad action table. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('../core/tactics.js'),
      require('../soldier/tactics.js'),
      require('../fire/tactics.js'),
      require('./route-cover.js'),
      require('./mutual-support.js')
    );
  else
    root.BraidTacticsSquad = factory(
      root.BraidTacticsCore,
      root.BraidTacticsSoldier,
      root.BraidTacticsFire,
      root.BraidRouteCover,
      root.BraidMutualSupport
    );
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Soldier, Fire, RouteCover, Mutual) {
  'use strict';

  var K = Core.K;
  var ROLE = Core.ROLE;
  var TASK = Core.TASK;
  var clamp = Core.clamp;
  var dist = Core.dist;
  var livingChildren = Core.livingChildren;
  var orderDir = Core.orderDir;
  var sendTask = Core.sendTask;
  var estimateOn = Core.estimateOn;
  var beyondPlace = Soldier.beyondPlace;
  var teamOffsetOf = Soldier.teamOffsetOf;
  var teamFiring = Fire.teamFiring;
  var smokeCovers = Fire.smokeCovers;
  // One pre-contact bound only. Both the squad's line and each member's
  // approach must stay outside every issued objective, including the far
  // edge of the observation circle. Never inspect ownership or occupants.
  function outsideObjectives(rt, x, z, point) {
    for (const o of rt.objectives.values()) {
      if (
        Core.segmentPointDistance(x, z, point.x, point.z, o.x, o.z) <= o.r ||
        dist(point.x, point.z, o.x, o.z) <= o.r + point.r
      )
        return false;
    }
    return true;
  }

  // Match the soldier's hard fallback eligibility. Never publish a new
  // watch or move for a man whose own retreat already has priority.
  function probeFallback(rt, j) {
    return (
      rt.flags.openingCommitment &&
      (rt.i.isolated[j] || rt.i.sawWithdraw[j] || rt.tasks[j]?.roleCode === TASK.withdraw)
    );
  }

  function probeSeconds(c, kids, point) {
    const { rt, t } = c,
      f = rt.f;
    if (
      !rt.flags.boundedProbe ||
      !rt.adapter?.probeMember ||
      !kids.length ||
      c.contact ||
      c.threat ||
      c.danger ||
      c.underFire ||
      !Number.isFinite(t) ||
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.z) ||
      !Number.isFinite(point?.x) ||
      !Number.isFinite(point.z) ||
      point.r !== 5 ||
      !outsideObjectives(rt, c.x, c.z, point)
    )
      return null;
    let seconds = 0,
      visible = false;
    for (const j of kids) {
      // Silence without a recent member check is not a clear report.
      const seen = rt.memberCheck?.[j];
      if (
        !Number.isFinite(seen) ||
        seen < 0 ||
        seen > t ||
        t - seen > 1 ||
        rt.i.parent[j] !== c.i ||
        probeFallback(rt, j) ||
        rt.i.underFire[j] ||
        f.grenBlowAt[j] > t ||
        (f.lastShotAt[j] > 0 && t - f.lastShotAt[j] <= 3) ||
        rt.bestTrack(j) ||
        rt.actionName[j] === 'board' ||
        rt.actionName[j] === 'ride' ||
        !outsideObjectives(rt, f.x[j], f.z[j], point)
      )
        return null;
      const check = rt.adapter.probeMember(rt.ext[j], f.x[j], f.z[j], point);
      if (!Number.isFinite(check?.seconds) || check.seconds < 0 || check.seconds > 60) return null;
      if (check.visible === true) visible = true;
      seconds = Math.max(seconds, check.seconds);
    }
    return visible ? seconds : null;
  }

  function probeLegs(c) {
    const { rt, x, z } = c,
      legs = [];
    if (!rt.flags.boundedProbe) return legs;
    const kids = livingChildren(rt, c.i);
    for (const o of rt.objectives.values()) {
      const d = dist(x, z, o.x, o.z);
      if (!(d > 35 + o.r + 5)) continue;
      const point = { x: x + (35 * (o.x - x)) / d, z: z + (35 * (o.z - z)) / d, r: 5 };
      const seconds = probeSeconds(c, kids, point);
      if (seconds != null && seconds > 0)
        legs.push({ axis: o.id, ...point, seconds, observedAt: c.t, clear: true, visible: true });
    }
    return legs;
  }
  // The receiving squad owns its response. Repeated radio orders for this
  // issue must never restart a refused, completed or interrupted leg.
  function probeLive(s) {
    return s && (s.status === 'received' || s.status === 'accepted' || s.status === 'departed');
  }

  function probeStop(s, t, status) {
    if (!probeLive(s)) return;
    s.status = status || (s.departedAt != null ? 'halted' : 'refused');
    s.observedAt = t;
    delete s.start;
  }

  function sameProbe(s, o) {
    return (
      o?.mission === 'boundedProbe' &&
      o.probe?.id === s.id &&
      o.probe.epoch === s.epoch &&
      o.probe.at === s.at &&
      o.probe.axis === s.axis &&
      o.expiresAt === s.until &&
      o.x === s.x &&
      o.z === s.z &&
      o.r === s.r
    );
  }

  // Called from postSquad even between radio transmissions. Withdrawal and
  // disengagement have priority over observation. Never replace those tasks.
  function probeOutcome(c) {
    const rt = c.rt,
      s = rt.probeStatus?.[c.i];
    if (!probeLive(s)) return;
    const action = rt.actionName[c.i];
    if (c.t >= s.until) probeStop(s, c.t, 'expired');
    else if (action === 'withdraw' || action === 'disengage') probeStop(s, c.t, 'withdrawn');
    else if (action !== 'observe' || !sameProbe(s, c.order)) probeStop(s, c.t);
  }

  function runProbe(c, kids, holdHere) {
    const rt = c.rt,
      f = rt.f,
      o = c.order,
      s = rt.probeStatus?.[c.i];
    const d = orderDir(o);
    // Quiet observation is local. A generic hold may seek cover 34 m beyond
    // the issued point. Use an in-place watch, still below protective actions.
    const watch = j =>
      sendTask(rt, c.i, j, {
        x: f.x[j],
        z: f.z[j],
        r: 5,
        here: 1,
        dx: d.x,
        dz: d.z,
        lookX: o.lookX,
        lookZ: o.lookZ,
        posture: 'defend',
        roleCode: TASK.hold,
        probeWatch: o.probe?.id,
        probeUntil: o.expiresAt
      });
    const hold = () => {
      const stay = c.contact || c.danger || c.underFire ? holdHere : watch;
      for (const j of kids) if (!probeFallback(rt, j)) stay(j);
    };
    if (!probeLive(s) || !sameProbe(s, o) || s.epoch !== rt.epoch) return hold();
    if (s.status === 'received' && dist(c.x, c.z, o.x, o.z) > 35 + o.r) {
      probeStop(s, c.t);
      return hold();
    }
    if (c.t >= s.until) {
      probeStop(s, c.t, 'expired');
      return hold();
    }
    // Follow one original member across decisions. A casualty, reinforcement
    // or changed centroid cannot make a stationary squad appear to depart.
    const range = j => dist(f.x[j], f.z[j], o.x, o.z);
    if (s.start) {
      const j = s.start.soldier;
      if (!kids.includes(j)) {
        probeStop(s, c.t);
        return hold();
      }
      if (rt.tasks[j]?.probeId !== s.id) s.start.distance = range(j);
      else if (s.start.distance - range(j) >= 1) {
        s.departedAt = s.observedAt = c.t;
        s.status = 'departed';
        delete s.start;
      }
    }
    const seconds = probeSeconds(c, kids, o);
    if (!kids.length || !Number.isFinite(seconds) || seconds < 0 || c.t + seconds > s.until) {
      probeStop(s, c.t);
      return hold();
    }
    if (seconds === 0) {
      // Already present on receipt is never a new observed journey.
      probeStop(s, c.t, s.departedAt != null ? 'arrived' : 'refused');
      return hold();
    }
    if (s.status === 'received') {
      const soldier = kids.reduce((a, b) => (range(b) > range(a) ? b : a));
      s.start = { soldier, distance: range(soldier) };
      s.acceptedAt = s.observedAt = c.t;
      s.status = 'accepted';
    }
    for (const j of kids) {
      if (range(j) <= o.r) {
        watch(j);
        continue;
      }
      // A normal low-priority walk. Do not change the soldier's safe rally
      // point or overrule his own cover, care, panic or fallback decisions.
      sendTask(rt, c.i, j, {
        x: o.x,
        z: o.z,
        r: o.r,
        dx: d.x,
        dz: d.z,
        lookX: o.lookX,
        lookZ: o.lookZ,
        posture: 'defend',
        roleCode: TASK.regroup,
        probeId: s.id,
        probeUntil: o.expiresAt
      });
    }
  }
  /* A distress mission's way back in contact (G2, the observe action; Sol 8073000832) goes by bounds, each man
     to a known cover spot of his own: OBSERVE_BOUND_GAIN m back at the least, and no farther off than a man looks
     for cover (the doctrine's coverRadius). A bound is over when most of its men have stopped at their spots
     (within OBSERVE_AT m), after OBSERVE_BOUND_MIN s at the least, or when its time is up: OBSERVE_BOUND_MAX s,
     or longer for a long bound, its length at a crouched pace of 1.6 m/s with cover stops, plus 6 s (as for a
     bound forward). The next bound waits until the men who covered it can: stopped and sheltered (OBSERVE_COVER). */
  var OBSERVE_BOUND_GAIN = 5,
    OBSERVE_BOUND_MIN = 3,
    OBSERVE_BOUND_MAX = 15,
    OBSERVE_AT = 5,
    OBSERVE_COVER = 0.6;
  /* The next bound back for a team (`men`): the cover spots that its men's last cover queries found (soldier
     tactics, coverFor: cover from their enemy, no older than 3 s), and the squad's own query from the man of the
     team nearest its middle, that are at least OBSERVE_BOUND_GAIN m nearer (ax, az) than the team and no more
     than `len` m off. Null: no covered next bound. Else the one that gains most (the bound's anchor) and the rest. */
  function boundBack(rt, sq, men, ax, az, threat, len) {
    var cx = 0,
      cz = 0,
      best = null,
      lead = -1,
      ld = Infinity,
      spots = [];
    for (var k = 0; k < men.length; k++) {
      cx += rt.f.x[men[k]] / men.length;
      cz += rt.f.z[men[k]] / men.length;
    }
    var here = dist(cx, cz, ax, az),
      lists = [];
    for (var m = 0; m < men.length; m++) {
      var cs = rt.coverState && rt.coverState[men[m]];
      if (cs && cs.spots && rt.t - cs.t <= 3) lists.push(cs.spots);
      var dm = dist(rt.f.x[men[m]], rt.f.z[men[m]], cx, cz);
      if (dm < ld) {
        ld = dm;
        lead = men[m];
      }
    }
    // The squad leader's own look for cover on the way back (the world's cover query), the way back weighed first.
    if (lead >= 0 && threat && rt.adapter && rt.adapter.cover && here > 1) {
      var res = rt.adapter.cover(rt.ext[lead], threat.x, threat.z, len, (ax - cx) / here, (az - cz) / here);
      if (res && res.spots) lists.push(res.spots);
    }
    for (var l = 0; l < lists.length; l++)
      for (var q = 0; q < lists[l].length; q++) {
        var s = lists[l][q],
          gain = here - dist(s.x, s.z, ax, az);
        if (gain < OBSERVE_BOUND_GAIN || dist(cx, cz, s.x, s.z) > len) continue;
        spots.push({ x: s.x, z: s.z, gain: gain });
        if (!best || gain > best.gain) best = { x: s.x, z: s.z, gain: gain, fromX: cx, fromZ: cz };
      }
    if (best) best.spots = spots;
    return best;
  }
  /* Each mover's own spot on the bound, kept for him in rt.f.boundX/boundZ (a squad's fields; unused for a soldier):
     the spot nearest his place beside the anchor (the anchor plus his offset in the team), at least 2.5 m from a
     spot already given; with none left, the anchor. */
  function placeMovers(rt, men, bp, d) {
    var given = [];
    for (var k = 0; k < men.length; k++) {
      var j = men[k],
        off = teamOffsetOf(rt, j, d),
        px = bp.x + off.x,
        pz = bp.z + off.z,
        pick = null;
      for (var q = 0; q < bp.spots.length; q++) {
        var s = bp.spots[q],
          free = true;
        for (var g = 0; g < given.length && free; g++)
          if (dist(s.x, s.z, given[g].x, given[g].z) < 2.5) free = false;
        if (free && (!pick || dist(s.x, s.z, px, pz) < dist(pick.x, pick.z, px, pz))) pick = s;
      }
      pick = pick || bp;
      given.push(pick);
      rt.f.boundX[j] = pick.x;
      rt.f.boundZ[j] = pick.z;
    }
  }
  // Review the individual rally points, not just the anchor. Rebuild the proof
  // on every think from this squad's track picture and its men's local queries.
  function reviewBound(c, teams, mv, phase, timeout) {
    var rt = c.rt,
      f = rt.f,
      a = rt.adapter,
      threats = [c.threat].concat(enemyPoints(rt, c.i));
    function member(j) {
      var id = rt.ext[j],
        x = f.x[j],
        z = f.z[j];
      return {
        id: id,
        x: x,
        z: z,
        available: !!(a.boundMember && a.boundMember(id, x, z)),
        moving: !!rt.i.move[j],
        destination: { x: f.boundX[j], z: f.boundZ[j] }
      };
    }
    var result = RouteCover.review(rt.flags, {
      now: c.t,
      threat: threats,
      track: true,
      phase: phase,
      timeout: timeout,
      movers: teams[mv].map(member),
      support: teams[1 - mv].map(member),
      proofAt: a.boundProof,
      coveredLeg: function (id, x, z, dx, dz, points) {
        if (!a.boundLeg || dist(x, z, dx, dz) > c.doctrine.coverRadius) return null;
        if (dist(dx, dz, c.threat.x, c.threat.z) < dist(x, z, c.threat.x, c.threat.z)) return null;
        return a.boundLeg(id, x, z, dx, dz, points);
      }
    });
    return result.procedure === 'defendObserve' ? result.reason : null;
  }

  // The movers stopped at their own spots.
  function atSpots(rt, men) {
    var n = 0;
    for (var k = 0; k < men.length; k++)
      if (
        !rt.i.move[men[k]] &&
        dist(rt.f.x[men[k]], rt.f.z[men[k]], rt.f.boundX[men[k]], rt.f.boundZ[men[k]]) <= OBSERVE_AT
      )
        n++;
    return n;
  }
  // The men stopped and sheltered: not moving, and in cover by their own last cover query (no older than 2 s).
  function protectedMen(rt, men) {
    var n = 0;
    for (var k = 0; k < men.length; k++) {
      var cs = rt.coverState && rt.coverState[men[k]];
      if (!rt.i.move[men[k]] && cs && cs.sheltered && rt.t - cs.t < 2) n++;
    }
    return n;
  }

  /* Clearing or holding tasks for a building. only: the men to task (all
     living by default). lookX/lookZ: where the room should watch. */
  function clearTasks(c, B, keep, only, lookX, lookZ) {
    var rt = c.rt,
      kids = only || livingChildren(rt, c.i),
      o = squadOrder(c),
      d = orderDir(o);
    for (var j = 0; j < kids.length; j++)
      sendTask(rt, c.i, kids[j], {
        x: B.x,
        z: B.z,
        dx: d.x,
        dz: d.z,
        r: o.r || 30,
        posture: o.posture || 'assault',
        roleCode: TASK.clear,
        bld: B.id,
        door: keep.door,
        side: keep.side,
        // His place in the original roster, not among the living: a death
        // must not renumber the room and send everyone to new corners.
        slot: rt.children[c.i].indexOf(kids[j]),
        frag: o.posture !== 'defend',
        lookX: lookX,
        lookZ: lookZ,
        rallyX: rt.f.safeX[c.i],
        rallyZ: rt.f.safeZ[c.i]
      });
  }

  /* clearObjective: a squad with men on an objective it is to take, and the enemy still on it, does not settle down to hold
     it. It clears it: the nearest enemy it knows of there, and with none the nearest part or house it has not looked
     over, until its order says that the objective is taken. approachBarrage: behind the last round of a salvo it goes in
     from as far as it goes for a building (the clear action), unless fire holds half of it down. The next place, or null. */
  const CLEAR_FROM = 70, // m from a building, or a place on the objective, that it goes for it from
    CLEAR_KEEP = 100, // m: and keeps going for it
    LOOKED = 10; // m from a man: ground he has looked over
  function toClear(c) {
    const rt = c.rt,
      f = rt.f,
      o = c.order,
      A = rt.adapter;
    if (!rt.flags.clearObjective || !o || !o.objectiveId || o.posture !== 'assault' || o.observe) return null;
    const r = o.r || 30,
      men = livingChildren(rt, c.i),
      by = (p, m) => men.some(j => dist(f.x[j], f.z[j], p.x, p.z) <= m),
      onIt = by(o, r);
    if (!onIt && !(c.t > o.salvoEnd && men.filter(j => rt.i.underFire[j]).length * 2 < men.length))
      return null;
    const key = B => rt.i.side[c.i] + ':' + B.id,
      since = B => c.t - (rt.housesChecked && rt.housesChecked[key(B)]),
      checked = B => since(B) >= 0 && since(B) < 120,
      seenAt = p =>
        men.some(j => {
          const t = rt.bestTrack(j);
          return t && t.src === 0 && c.t - t.seen < 1 && dist(t.x, t.z, p.x, p.z) <= LOOKED;
        }),
      house = p => {
        const B = A.houseAt && A.houseAt(p.x, p.z);
        return B && B.doors && B.doors.length ? B : null;
      },
      nearest = list => list.sort((a, b) => dist(a.x, a.z, c.x, c.z) - dist(b.x, b.z, c.x, c.z))[0];
    // An enemy he knows of, unless they have looked there since and see nobody.
    let place = nearest(
      enemyPoints(rt, c.i)
        .filter(p => dist(p.x, p.z, o.x, o.z) <= r)
        .map(p => ({ x: p.x, z: p.z, bld: house(p), foe: true }))
        .filter(p => seenAt(p) || !(p.bld ? checked(p.bld) : by(p, LOOKED)))
    );
    if (!place) {
      const S = rt.clearing || (rt.clearing = []);
      let s = S[c.i];
      if (!s || s.id !== o.objectiveId) s = S[c.i] = { id: o.objectiveId, left: [] };
      const unseen = list => list.filter(p => !by(p, LOOKED));
      s.left = unseen(s.left);
      if (!s.left.length)
        s.left = unseen(
          [0, 1, 2, 3, 4, 5, 6].map(k => {
            const m = k < 6 ? 0.65 * r : 0;
            return { x: o.x + m * Math.cos((k * Math.PI) / 3), z: o.z + m * Math.sin((k * Math.PI) / 3) };
          })
        );
      const p = nearest(s.left.slice()) || { x: o.x, z: o.z },
        B = A.buildingNear(p.x, p.z, LOOKED);
      place = { x: p.x, z: p.z, bld: B && !checked(B) ? B : null, foe: false };
    }
    const near = rt.actionName[c.i] === 'clear' ? CLEAR_KEEP : CLEAR_FROM;
    return onIt || dist(c.x, c.z, place.x, place.z) < near ? place : null;
  }
  // The whole squad at once, a team to each side of the place: by rushes at an enemy, on foot and looking round without.
  function goClear(c, place) {
    const rt = c.rt,
      f = rt.f,
      o = c.order,
      S = rt.clearing || (rt.clearing = []),
      was = S[c.i] && S[c.i].at;
    // The way it goes in is chosen once for a place, so that the tasks stay the same while it closes.
    let at = was;
    if (!was || dist(was.x, was.z, place.x, place.z) > 3 || was.foe !== place.foe) {
      const l = dist(place.x, place.z, c.x, c.z) || 1;
      at = { x: place.x, z: place.z, foe: place.foe, dx: (place.x - c.x) / l, dz: (place.z - c.z) / l };
      S[c.i] = { ...(S[c.i] || { id: o.objectiveId, left: [] }), at };
      rt.trace(
        c.i,
        'clear',
        (at.foe ? 'enemy at ' : 'searches ') + Math.round(at.x) + ',' + Math.round(at.z)
      );
    }
    rt.i.boundState[c.i] = 0;
    rt.i.boundTeam[c.i] = -1;
    for (const j of livingChildren(rt, c.i)) {
      const side = rt.i.team[j] ? 8 : -8;
      sendTask(rt, c.i, j, {
        x: o.x,
        z: o.z,
        dx: at.dx,
        dz: at.dz,
        r: o.r || 30,
        posture: 'assault',
        roleCode: TASK.bound,
        boundX: at.x + side * at.dz,
        boundZ: at.z - side * at.dx,
        rush: at.foe ? 1 : 0,
        close: 1,
        rallyX: f.safeX[c.i],
        rallyZ: f.safeZ[c.i],
        threatX: c.threat ? c.threat.x : null,
        threatZ: c.threat ? c.threat.z : null
      });
    }
  }

  /* ---- squad token protocol ---- */

  function squadOrder(c) {
    var o = c.order || { x: c.x, z: c.z + 1, dx: 0, dz: 1, r: 30, posture: 'assault' };
    return o;
  }

  // All advancing task publication passes the same request lifecycle gate,
  // including when the squad switches from the bound action to advance.
  function smokeWait(c) {
    var rt = c.rt,
      f = rt.f,
      t = c.t,
      i = c.i;
    var request = rt.smokePending[i];
    if (request == null) return false;
    var result = rt.smokeResults[i];
    var landed = result && result.request === request && result.status === 'landed';
    if (landed ? t < result.readyAt : t - request < 20) return true;
    rt.smokePending[i] = null;
    rt.smokeResolvedAt[i] = t;
    if (!landed) {
      rt.smokeResults[i] = {
        request: request,
        status: 'timeout',
        reason: (result && result.reason) || 'no-result'
      };
      rt.trace(i, 'replan', 'smoke-unconfirmed');
      f.tokenRest[i] = t + 1;
      return true; // explicit fallback, never pretend the request worked
    }
    rt.trace(i, 'replan', 'smoke-confirmed');
    return false;
  }
  /* How far out along the lane, from the crossing to the enemy, the smoke goes: 0.35 of the way. smokeTypes: no farther
     than one of them can throw it, since a screen nearer the crossing stands on the same line; 0 with nobody near
     enough or no smoke left, and he does not wait for one. */
  function laneSmoke(c, from, to) {
    const { rt, i } = c,
      f = rt.f;
    if (!rt.adapter.smokeRange) return 0.35;
    const men = livingChildren(rt, i).filter(
      j => rt.i.role[j] !== ROLE.medic && Core.spareSmokes(rt, j) > 0 && !rt.adapter.onBeach?.(j)
    );
    for (let share = 0.35; share > 0.04; share -= 0.05) {
      const x = from.x + (to.x - from.x) * share,
        z = from.z + (to.z - from.z) * share;
      if (
        men.some(
          j => dist(f.x[j], f.z[j], x, z) > 7 && dist(f.x[j], f.z[j], x, z) < rt.adapter.smokeRange(j) - 1
        )
      )
        return share;
    }
    return 0;
  }
  /* retreatSmoke: a squad that goes back under fire puts a wall of smoke between it and the nearest enemy it knows of:
     up to three clouds side by side, 14 m out, each from the man nearest to it who has a smoke left, the kept ones
     first. The request, the throw and the report are the lane smoke's own. One wall in 20 s. */
  const SMOKE_WALL = [0, -11, 11]; // m along the wall; a cloud is 16 m across
  function retreatSmoke(c, kids) {
    const { rt, i, t } = c,
      f = rt.f,
      h = c.threat;
    if (!rt.flags.retreatSmoke) return null;
    const walls = rt.retreatWalls || (rt.retreatWalls = []),
      last = walls[i];
    // The last one still serves: thrown less than 20 s ago, or standing between them, or he is on his way back under it.
    const result = last && rt.smokeResults[i],
      until = result?.request === last?.at && result?.status === 'landed' ? result.expiresAt : 0,
      covered = !h || rt.adapter.screened?.(h.x, h.z, c.x, c.z);
    if (last && t >= last.at && (t < last.at + 20 || (t < until && (covered || t < last.gone + 30))))
      return last;
    walls[i] = null;
    const fired = c.underFire || kids.some(j => rt.i.underFire[j]);
    if (!h || !(t - h.seen <= (fired ? 15 : 3)) || !(fired || c.contact)) return null;
    const range = dist(c.x, c.z, h.x, h.z);
    if (range < 12 || covered) return null;
    const ux = (h.x - c.x) / range,
      uz = (h.z - c.z) / range,
      out = Math.min(range / 2, 14),
      men = kids.filter(
        j => rt.i.role[j] !== ROLE.medic && Core.screenSmokes(rt, j) > 0 && f.smokeAt[j] < t + 3
      ),
      spots = {};
    for (let n = 0; n < SMOKE_WALL.length; n++) {
      const x = c.x + ux * out - uz * SMOKE_WALL[n],
        z = c.z + uz * out + ux * SMOKE_WALL[n];
      let man = -1,
        cost = Infinity;
      for (const j of men) {
        const d = dist(f.x[j], f.z[j], x, z);
        if (spots[j] || d < 7 || d > (rt.adapter.smokeRange?.(j) ?? 60)) continue;
        if (d + (f.smokeReserve[j] ? 0 : 20) < cost) {
          cost = d + (f.smokeReserve[j] ? 0 : 20);
          man = j;
        }
      }
      if (man >= 0) spots[man] = { x, z, n: n + 1 };
    }
    if (!Object.keys(spots).length) return null;
    const own = Object.values(spots)[0];
    f.smokeX[i] = own.x;
    f.smokeZ[i] = own.z;
    f.smokeWant[i] = rt.smokePending[i] = t;
    rt.smokeResults[i] = null;
    rt.trace(i, 'smoke', 'retreat ' + Object.keys(spots).length);
    return (walls[i] = { at: t, spots });
  }
  // The throw asked of this man, in the order that takes him back (or holds him till the smoke stands).
  function smokeAsked(wall, j, t, data) {
    const spot = wall && t - wall.at < 12 && wall.spots[j];
    if (spot) {
      data.smokeReq = wall.at;
      data.smokeX = spot.x;
      data.smokeZ = spot.z;
      data.retreatSmoke = spot.n;
    }
    return data;
  }
  /* A squad told to pull back that is under fire: hold for the smoke, then all run for the new place while it stands.
     False: no smoke to be had, or it is spent; back to the bounds from cover to cover. */
  function smokeRetreat(c, kids, d) {
    const { rt, i, t, order: o } = c,
      f = rt.f,
      wall = retreatSmoke(c, kids),
      result = rt.smokeResults[i];
    if (!wall) return false;
    const landed = result && result.request === wall.at && result.status === 'landed',
      go = landed && t >= result.readyAt - 3 && t < result.expiresAt;
    if (!go && !(landed ? t < result.readyAt : t - wall.at < 10)) return false;
    for (const j of kids) {
      let x = f.x[j],
        z = f.z[j];
      if (go) {
        // As they stand, closed up a little, at the new place.
        x = o.x + clamp((x - c.x) * 0.6, -12, 12);
        z = o.z + clamp((z - c.z) * 0.6, -12, 12);
        if (rt.adapter.rearFree && !rt.adapter.rearFree(x, z)) {
          x = o.x;
          z = o.z;
        }
      } else {
        x = Math.round(x / 5) * 5;
        z = Math.round(z / 5) * 5;
      }
      const data = {
        x,
        z,
        dx: d.x,
        dz: d.z,
        r: 10,
        posture: 'defend',
        roleCode: go ? TASK.withdraw : TASK.hold,
        rallyX: go ? x : f.safeX[i],
        rallyZ: go ? z : f.safeZ[i],
        lookX: o.lookX != null ? o.lookX : null,
        lookZ: o.lookZ != null ? o.lookZ : null
      };
      if (go) data.smokeDash = result.expiresAt;
      sendTask(rt, i, j, smokeAsked(wall, j, t, data));
    }
    if (go && !wall.gone) {
      wall.gone = t;
      // Answered: what he asks for next waits for no word on this one.
      if (rt.smokePending[i] === wall.at) {
        rt.smokePending[i] = null;
        rt.smokeResolvedAt[i] = t;
      }
      rt.trace(i, 'smoke', 'going back under it');
    }
    return true;
  }
  function issueSquadTask(c, roleCode, extra) {
    // The world resolves the last round in execute(), after this tick's think.
    const salvo = c.order && c.t <= c.order.salvoEnd;
    if ((roleCode === TASK.advance || roleCode === TASK.bound) && (salvo || smokeWait(c))) {
      roleCode = TASK.support;
      extra = null;
      c.boundTeamNow = -1;
    }
    var rt = c.rt,
      o = squadOrder(c),
      d = orderDir(o);
    var kids = livingChildren(rt, c.i);
    const wall = roleCode === TASK.withdraw ? retreatSmoke(c, kids) : null;
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      var data = {
        x: o.x,
        z: o.z,
        dx: d.x,
        dz: d.z,
        r: o.r || 30,
        posture: o.posture || 'assault',
        roleCode: roleCode,
        boundX: extra && extra.boundX,
        boundZ: extra && extra.boundZ,
        rush: extra && extra.rush ? 1 : 0,
        rallyX: rt.f.safeX[c.i],
        rallyZ: rt.f.safeZ[c.i],
        threatX: c.threat ? c.threat.x : null,
        threatZ: c.threat ? c.threat.z : null
      };
      if (roleCode === TASK.bound || roleCode === TASK.support) {
        if (rt.i.team[j] !== c.boundTeamNow) data.roleCode = TASK.support;
      }
      /* A smoke request travels in the task, to the base of fire only, and
         lives 20 s: a man knows of it once it reaches him, not before. */
      var sw = rt.f.smokeWant[c.i];
      if (
        sw > 0 &&
        rt.smokePending[c.i] === sw &&
        rt.t - sw < 20 &&
        data.roleCode === TASK.support &&
        !(rt.smokeResults[c.i] && rt.smokeResults[c.i].status === 'landed')
      ) {
        data.smokeReq = sw;
        data.smokeX = rt.f.smokeX[c.i];
        data.smokeZ = rt.f.smokeZ[c.i];
      }
      sendTask(rt, c.i, j, smokeAsked(wall, j, c.t, data));
    }
  }

  /* The enemy positions a squad leader knows of: his own picture (reports)
     and what his men can see or hear, merged within 10 m. */
  function enemyPoints(rt, sq) {
    var out = [],
      who = [sq];
    for (var w = 0; w < who.length; w++) {
      var base = who[w] * 8;
      for (var k = 0; k < 8; k++) {
        var j = base + k;
        if (rt.tr.sub[j] === -1 || rt.tr.conf[j] < 0.12) continue; // -1: vacant slot
        var x = rt.tr.x[j],
          z = rt.tr.z[j],
          dup = false;
        for (var q = 0; q < out.length && !dup; q++) if (dist(out[q].x, out[q].z, x, z) < 10) dup = true;
        if (!dup) out.push({ x: x, z: z });
        if (out.length >= 10) return out;
      }
    }
    return out;
  }

  /* Choose where the next bound goes. Straight at the objective is only one
     option: the leader reads the ground for where the known enemy can see
     (fire lanes) and picks the line with the least exposure that still gains
     ground, with a bias against the line that just failed. After repeated
     failures he changes the method:
       1+ failed   flank: lines up to 80 degrees off the direct one
       2+ failed   smoke the fire lane, then go
       4+ failed   hold, fight from cover, try again in 25 s
     Returns the bound point, or null when this think is spent on smoke or
     holding. */
  var PLAN_ANGLES = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4];
  // Health of a team, the dead counting as 0: what a bound cost.
  function teamHp(rt, sq, team) {
    var kids = rt.children[sq],
      s = 0;
    for (var k = 0; k < kids.length; k++)
      if (rt.i.team[kids[k]] === team) s += rt.i.alive[kids[k]] ? rt.f.hp[kids[k]] : 0;
    return s;
  }
  function planBound(c, d, len, team) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      t = rt.t,
      i = c.i,
      size = rt.mapSize || 500,
      fails = f.failN[i] || 0,
      o = c.order || squadOrder(c),
      pts = c.contact && rt.adapter.exposure ? enemyPoints(rt, i) : [];
    function point(ang) {
      var ca = Math.cos(ang),
        sa = Math.sin(ang),
        dx = d.x * ca - d.z * sa,
        dz = d.x * sa + d.z * ca;
      return {
        x: clamp(c.x + dx * len + (team ? 6 : -6) * dz, 4, size - 4),
        z: clamp(c.z + dz * len - (team ? 6 : -6) * dx, 4, size - 4)
      };
    }
    if (fails >= 4 && t >= f.holdUntil[i]) {
      f.holdUntil[i] = t + 25;
      f.failN[i] = 2; // after the pause: smoke and a flank, not the same rush
      rt.trace(i, 'replan', 'hold-and-fight');
    }
    if (t < f.holdUntil[i]) {
      c.boundTeamNow = -1;
      issueSquadTask(c, TASK.support);
      f.tokenRest[i] = Math.max(f.tokenRest[i], t + 1);
      return null;
    }
    if (!pts.length) {
      f.planAng[i] = 0;
      return point(0);
    }
    var front = point(0),
      frontExposure =
        rt.adapter.exposure(front.x, front.z, pts) +
        0.6 * rt.adapter.exposure((c.x + front.x) / 2, (c.z + front.z) / 2, pts),
      frontCovered = frontExposure > 0,
      best = null,
      bestExposure = Infinity,
      bs = -Infinity,
      bestAng = 0,
      here = dist(c.x, c.z, o.x, o.z),
      maxAng = fails >= 1 || frontCovered ? 1.4 : 0.45;
    for (var k = 0; k < PLAN_ANGLES.length; k++) {
      var ang = PLAN_ANGLES[k];
      if (Math.abs(ang) > maxAng + 1e-6) continue;
      var p = point(ang),
        mx = (c.x + p.x) / 2,
        mz = (c.z + p.z) / 2,
        expo = rt.adapter.exposure(p.x, p.z, pts) + 0.6 * rt.adapter.exposure(mx, mz, pts),
        gain = (here - dist(p.x, p.z, o.x, o.z)) / len,
        s = gain * 0.9 - expo * (fails >= 1 ? 0.7 : 0.35) - Math.abs(ang) * 0.12;
      if (f.avoidUntil[i] > t && Math.abs(ang - f.avoidAng[i]) < 0.3) s -= 0.6 * Math.min(3, fails);
      if (gain < -0.2) continue; // a flank still has to get somewhere
      /* When the frontal lane is covered, exposure is a gate rather than a
         score discount: take the least-covered flank, then break ties by
         progress. This prevents objective gain from selecting the same fire
         lane under a different shallow angle. */
      if (
        (!frontCovered && s > bs) ||
        (frontCovered && (expo < bestExposure || (expo === bestExposure && s > bs)))
      ) {
        bs = s;
        bestExposure = expo;
        best = p;
        bestAng = ang;
      }
    }
    if (!best) {
      best = point(0);
      bestAng = 0;
    }
    /* End the bound where the known enemy cannot see: a point in the open
       in view of their guns is where men get shot and run back to the cover
       they came from. Look within 9 m for ground out of sight (behind a
       hedge, in a hole, past a wall), nearest first. */
    if (rt.adapter.exposure(best.x, best.z, pts) > 0) {
      var found = null;
      for (var rr = 4; rr <= 9 && !found; rr += 5)
        for (var a8 = 0; a8 < 8 && !found; a8++) {
          var qx = clamp(best.x + Math.cos((a8 * Math.PI) / 4) * rr, 4, size - 4),
            qz = clamp(best.z + Math.sin((a8 * Math.PI) / 4) * rr, 4, size - 4);
          if (rt.adapter.exposure(qx, qz, pts) === 0 && here - dist(qx, qz, o.x, o.z) > -0.2 * len)
            found = { x: qx, z: qz };
        }
      if (found) best = found;
    }
    var selectedExposure =
      rt.adapter.exposure(best.x, best.z, pts) +
      0.6 * rt.adapter.exposure((c.x + best.x) / 2, (c.z + best.z) / 2, pts);
    if (bestAng !== 0 && bestAng !== f.planAng[i])
      rt.trace(i, 'replan', bestAng > 0 ? 'flank-left' : 'flank-right');
    f.planAng[i] = bestAng;
    /* If every usable flank is still covered, smoke the first crossing rather
       than spending men to discover the lane. Failed bounds retain the same
       request path. */
    if ((fails >= 2 || selectedExposure > 0) && t - Math.max(f.smokeWant[i], rt.smokeResolvedAt[i]) > 20) {
      var near = pts[0],
        nd = Infinity;
      for (var q = 0; q < pts.length; q++) {
        var dq = dist(best.x, best.z, pts[q].x, pts[q].z);
        if (dq < nd) {
          nd = dq;
          near = pts[q];
        }
      }
      const out = laneSmoke(c, best, near);
      if (!out) return best;
      f.smokeWant[i] = t;
      rt.smokePending[i] = t;
      rt.smokeResults[i] = null;
      f.smokeX[i] = best.x + (near.x - best.x) * out;
      f.smokeZ[i] = best.z + (near.z - best.z) * out;
      rt.trace(i, 'replan', 'smoke-the-lane');
      c.boundTeamNow = -1;
      issueSquadTask(c, TASK.support);
      // The next token decision waits for the delivered outcome, not a guessed delay.
      return null;
    }
    return best;
  }

  // nextMove: the general has called it out of its fight, and it is not yet where he wants it.
  const calledOff = c => !!(c.order?.away && !c.inOrder && (c.contact || c.danger || c.underFire));

  function chooseRally(c, pts) {
    var rt = c.rt,
      f = rt.f,
      size = rt.mapSize || 500,
      // "Back" is toward the force's own edge of the map (US south, GE
      // north): the HQ's position is the middle of the force, not its rear.
      hx = 0,
      hz = rt.i.side[c.i] === 0 ? -1 : 1,
      hl = 1,
      ax = 0,
      az = 0;
    hx /= hl;
    hz /= hl;
    if (pts.length) {
      var cx = 0,
        cz = 0;
      pts.forEach(function (p) {
        cx += p.x;
        cz += p.z;
      });
      ax = c.x - cx / pts.length;
      az = c.z - cz / pts.length;
      var al = Math.sqrt(ax * ax + az * az) || 1;
      ax /= al;
      az /= al;
    }
    var dx = hx * 0.5 + ax * 0.5,
      dz = hz * 0.5 + az * 0.5,
      dl = Math.sqrt(dx * dx + dz * dz);
    if (dl < 0.2) {
      dx = hx;
      dz = hz;
    } else {
      dx /= dl;
      dz /= dl;
    }
    var best = null,
      bs = -Infinity;
    [0, 0.4, -0.4, 0.8, -0.8].forEach(function (ang) {
      var ca = Math.cos(ang),
        sa = Math.sin(ang),
        ux = dx * ca - dz * sa,
        uz = dx * sa + dz * ca;
      [100, 70].forEach(function (r) {
        var x = clamp(c.x + ux * r, 15, size - 15),
          z = clamp(c.z + uz * r, 15, size - 15),
          s = -Math.abs(ang) * 0.3;
        if (pts.length && rt.adapter.exposure) s -= rt.adapter.exposure(x, z, pts) * 1.2;
        for (var k = 0; k < pts.length; k++) if (dist(x, z, pts[k].x, pts[k].z) < 90) s -= 2;
        if (s > bs) {
          bs = s;
          best = { x: x, z: z };
        }
      });
    });
    return best;
  }

  function tokenRun(c) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      t = rt.t,
      o = squadOrder(c),
      d = orderDir(o);
    var overwatch = !c.contact;
    if (overwatch && !c.danger) {
      I.boundState[c.i] = 0;
      I.boundTeam[c.i] = -1;
      issueSquadTask(c, TASK.advance);
      return;
    }
    if (I.boundState[c.i] === 0) {
      if (smokeWait(c)) {
        c.boundTeamNow = -1;
        issueSquadTask(c, TASK.support);
        return;
      }
      if (t < f.tokenRest[c.i]) {
        c.boundTeamNow = -1;
        issueSquadTask(c, TASK.support);
        return;
      }
      var team = I.token[c.i] & 1;
      var supportTeam = livingChildren(rt, c.i, 1 - team);
      var ready = 0;
      for (var s = 0; s < supportTeam.length; s++) {
        var sj = supportTeam[s];
        if (f.ammo[sj] > 0 && f.stress[sj] < 0.8 && !I.underFire[sj]) ready++;
      }
      if (overwatch && supportTeam.length) ready = Math.max(ready, 1);
      if (!ready) {
        /* No base of fire, no bound. The squad keeps shooting and waits. */
        c.boundTeamNow = -1;
        issueSquadTask(c, TASK.support);
        f.tokenRest[c.i] = t + 0.8;
        rt.trace(c.i, 'bound', 'no-base-of-fire');
        return;
      }
      // In contact: short rushes. Bounding overwatch before contact: longer
      // walked bounds, the other team kneeling and watching.
      var len = overwatch ? 35 : Math.max(10, c.doctrine.boundLength * (1 - 0.35 * clamp(c.pressure, 0, 1)));
      var plan = planBound(c, d, len, team);
      if (!plan) return; // the plan is to smoke first or to hold: see planBound
      if (
        !overwatch &&
        !teamFiring(rt, c.i, 1 - team, t) &&
        !smokeCovers(rt, c.i, t, c.x, c.z, plan.x, plan.z)
      ) {
        /* Readiness is not fire. Keep both teams supporting until a shot from
           the designated base physically leaves a weapon, unless delivered
           smoke physically covers this crossing. */
        c.boundTeamNow = -1;
        issueSquadTask(c, TASK.support);
        return;
      }
      I.boundTeam[c.i] = team;
      I.boundState[c.i] = 1;
      f.boundStart[c.i] = t;
      f.boundFromX[c.i] = c.x;
      f.boundFromZ[c.i] = c.z;
      f.boundHp[c.i] = teamHp(rt, c.i, team);
      f.boundX[c.i] = plan.x;
      f.boundZ[c.i] = plan.z;
      if (rt.metrics) rt.metrics.boundsStarted++;
      rt.trace(c.i, 'bound', 'team-' + team + '-moves');
    }
    var teamNow = I.boundTeam[c.i],
      baseActive =
        overwatch ||
        teamFiring(rt, c.i, 1 - teamNow, t) ||
        smokeCovers(rt, c.i, t, f.boundFromX[c.i], f.boundFromZ[c.i], f.boundX[c.i], f.boundZ[c.i]);
    if (baseActive) {
      c.boundTeamNow = teamNow;
      issueSquadTask(c, TASK.bound, { boundX: f.boundX[c.i], boundZ: f.boundZ[c.i], rush: !overwatch });
    } else {
      /* The token remains with the moving team, but its delivered locomotion
         task becomes support until the base resumes actual fire. */
      c.boundTeamNow = -1;
      issueSquadTask(c, TASK.support);
    }

    var movers = livingChildren(rt, c.i, teamNow),
      arrived = 0,
      stressed = 0;
    for (var k = 0; k < movers.length; k++) {
      var j = movers[k];
      /* He has arrived when he is within 13 m of his own place in the line
         (the bound point plus his offset). The bound action lets him take
         cover up to 12 m from that place, so arrival must allow the same. */
      var off = teamOffsetOf(rt, j, d),
        px = f.boundX[c.i] + off.x,
        pz = f.boundZ[c.i] + off.z;
      if (
        dist(f.x[j], f.z[j], px, pz) < 13 ||
        // boundPast: a man beyond his place counts as there.
        (rt.flags.boundPast !== false && beyondPlace(rt, f.x[j], f.z[j], px, pz, d))
      )
        arrived++;
      if (f.stress[j] > 0.75) stressed++;
    }
    var aborted = movers.length > 0 && stressed > movers.length * 0.5;
    var done =
      !movers.length ||
      arrived >= Math.ceil(movers.length * 0.6) ||
      aborted ||
      /* Time allowed: the doctrine limit, or the bound length (35 m walked,
         16 m rushed) at a crouched tactical pace of ~1.6 m/s with corner and
         cover stops, plus 6 s; whichever is longer (28 s / 16 s). */
      t - f.boundStart[c.i] >
        Math.max(c.doctrine.boundMaxSeconds * (overwatch ? 2 : 1), (overwatch ? 35 : 16) / 1.6 + 6);
    if (done && rt.metrics) {
      var why = aborted
        ? 'boundsAborted'
        : arrived >= Math.ceil(movers.length * 0.6)
          ? 'boundsArrived'
          : 'boundsTimedOut';
      rt.metrics[why] = (rt.metrics[why] || 0) + 1;
    }
    if (done && !overwatch) {
      /* Did it work? Failed: the movers did not get there (pinned, or out
         of time), or got there only by losing men on the way: the route is
         a fire lane. A planned flank that gains little ground but arrives
         intact is a success. Failures count up and change the next plan;
         a success resets the count. */
      var lossHp = f.boundHp[c.i] - teamHp(rt, c.i, teamNow);
      if (arrived < Math.ceil(movers.length * 0.6) || lossHp > 40) {
        f.failN[c.i] = (f.failN[c.i] || 0) + 1;
        f.avoidAng[c.i] = f.planAng[c.i];
        f.avoidUntil[c.i] = t + 45;
      } else f.failN[c.i] = 0;
    }
    if (done) {
      if (!aborted) I.token[c.i] = 1 - I.token[c.i];
      I.boundState[c.i] = 0;
      I.boundTeam[c.i] = -1;
      f.tokenRest[c.i] = t + (aborted ? 2.0 : c.doctrine.boundRest);
      if (rt.metrics) rt.metrics.boundsCompleted++;
      rt.trace(c.i, 'bound', aborted ? 'bound-aborted-pinned' : 'token-passes');
    }
  }

  var squad = [
    {
      id: 'idle',
      min: 0.8,
      score: function () {
        return 0.08;
      },
      run: function (c) {
        issueSquadTask(c, TASK.hold);
      }
    },
    {
      id: 'withdraw',
      min: 3.0,
      hard: true,
      when: function (c) {
        return c.strength < c.doctrine.withdrawStrength || c.morale > c.doctrine.withdrawStress;
      },
      score: function (c) {
        return 1.25 + (1 - c.strength) * 0.3;
      },
      why: function (c) {
        return c.strength < 0.34 ? 'combat-ineffective' : 'broken';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i;
        I.boundState[c.i] = 0;
        /* A rally point behind the squad, chosen now: about 100 m back
           toward the company HQ and away from the enemy it knows of, on
           ground the enemy cannot see. The last calm position could be an
           objective since lost, which is how men withdrew into the enemy. */
        var pts = enemyPoints(rt, c.i),
          stale = !(f.rallyAt[c.i] > 0) || c.t - f.rallyAt[c.i] > 30;
        // Enemy close to the rally point: choose again, but at most every 15 s.
        for (var e0 = 0; e0 < pts.length && !stale && c.t - f.rallyAt[c.i] > 15; e0++)
          if (dist(pts[e0].x, pts[e0].z, f.safeX[c.i], f.safeZ[c.i]) < 70) stale = true;
        if (stale) {
          var rally = chooseRally(c, pts);
          f.safeX[c.i] = rally.x;
          f.safeZ[c.i] = rally.z;
          f.rallyAt[c.i] = c.t;
          rt.trace(c.i, 'rally', Math.round(rally.x) + ',' + Math.round(rally.z));
        }
        issueSquadTask(c, TASK.withdraw);
        /* A spent squad (a third or less left) that has got clear joins the
           nearest friendly squad with men to spare, instead of withdrawing
           for the rest of the battle. Clear: out of contact for 10 s. */
        if (c.contact) f.quietSince[c.i] = 0;
        else if (!f.quietSince[c.i]) f.quietSince[c.i] = c.t;
        var mine = livingChildren(rt, c.i),
          home = 0;
        for (var h = 0; h < mine.length; h++)
          if (dist(f.x[mine[h]], f.z[mine[h]], f.safeX[c.i], f.safeZ[c.i]) < 25) home++;
        // Clear means most of them back at the rally point, or 10 s quiet.
        var clearOf = home * 2 >= mine.length || (f.quietSince[c.i] > 0 && c.t - f.quietSince[c.i] >= 10);
        if (c.strength >= c.doctrine.withdrawStrength || !clearOf) return;
        var best = -1,
          bd = 400;
        for (var s = 0; s < rt.n; s++) {
          if (s === c.i || I.kind[s] !== K.SQUAD || !I.alive[s] || I.side[s] !== I.side[c.i]) continue;
          if (livingChildren(rt, s).length < 3 || rt.actionName[s] === 'withdraw') continue;
          var d = dist(c.x, c.z, f.x[s], f.z[s]);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        if (best < 0) return;
        var kids = livingChildren(rt, c.i);
        for (var k = 0; k < kids.length; k++) rt.reparent(kids[k], best);
        I.alive[c.i] = 0;
        rt.actionName[c.i] = 'merged';
        rt.trace(c.i, 'merged', rt.ext[best]);
      }
    },
    {
      /* The attack has culminated (squad running estimate): break contact,
         fall back by cover to a rally point out of the enemy's sight, and
         let the company re-task the squad. 30 s, then normal business. */
      id: 'disengage',
      min: 15,
      hard: true,
      when: function (c) {
        var f = c.rt.f;
        if (calledOff(c)) return true;
        return estimateOn(c.rt) && f.culminatedAt[c.i] > 0 && c.t - f.culminatedAt[c.i] < 30;
      },
      score: function () {
        return 1.35;
      },
      why: function (c) {
        return calledOff(c) ? 'called-off' : 'attack-culminated';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f;
        rt.i.boundState[c.i] = 0;
        if (calledOff(c)) {
          f.safeX[c.i] = c.order.x;
          f.safeZ[c.i] = c.order.z;
          f.rallyAt[c.i] = c.t;
          issueSquadTask(c, TASK.withdraw);
          return;
        }
        if (!(f.rallyAt[c.i] >= f.culminatedAt[c.i])) {
          var rally = chooseRally(c, enemyPoints(rt, c.i));
          f.safeX[c.i] = rally.x;
          f.safeZ[c.i] = rally.z;
          f.rallyAt[c.i] = c.t;
          rt.trace(c.i, 'rally', Math.round(rally.x) + ',' + Math.round(rally.z));
        }
        issueSquadTask(c, TASK.withdraw);
      }
    },
    {
      /* observe (G2: the force's defendObserve and pullBackObserve, #905 8068574905): the company has given the
         squad a distress mission, an area and an expiry: observe from an area set back from the enemy, or pull
         back to a safer one. The squad does it its own way. In the area its men take cover facing the enemy
         and watch. Out of it with no enemy it believes in, they go back to it. Out of it with an enemy believed
         (a contact lost for a moment is not a safe field), they go back by bounds (Sol 8073000832, Ivan's "move
         mostly between cover"): with both teams living, one falls back cover to cover, each man to a cover spot
         of his own on the bound, while the other holds where it is, in cover facing the enemy, and covers it. A
         bound is over when most movers have stopped at their spots, or its time is up; the next starts only when
         the men who will cover it are stopped and sheltered, so the roles never change on a timer alone. With
         one team left it goes alone, bound by bound, from cover to cover. Each bound goes to cover the movers'
         own cover queries, or the squad's query from its middle man, found on the way back (boundBack); with
         none, the squad does not cross open ground by order: all its men hold where they are and observe
         (traced 'abort-to-observe'), and it looks again at its next think. It does not bound forward, advance,
         clear or send men out to look. Its men still fire, take cover or break by their own judgment, a broken
         squad still withdraws, and its sitreps go on. The bound is the squad's: the force's order stays the
         mission (intent, area, expiry). */
      id: 'observe',
      min: 1.0,
      when: function (c) {
        return !!(c.order && c.order.observe);
      },
      score: function () {
        return 1.2;
      },
      why: function (c) {
        return c.order.mission === 'pullBackObserve'
          ? 'pull-back-observe'
          : c.order.mission === 'defendInPlace'
            ? 'defend-in-place'
            : 'defend-observe';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          o = c.order,
          r = o.r || 20,
          inArea = dist(c.x, c.z, o.x, o.z) <= r,
          d = orderDir(o),
          kids = livingChildren(rt, c.i),
          I = rt.i,
          k;
        I.boundState[c.i] = 0;
        var task = function (j, role, x, z, rr, rx, rz) {
          sendTask(rt, c.i, j, {
            x: x,
            z: z,
            dx: d.x,
            dz: d.z,
            r: rr,
            posture: 'defend',
            roleCode: role,
            rallyX: rx,
            rallyZ: rz,
            lookX: o.lookX != null ? o.lookX : null,
            lookZ: o.lookZ != null ? o.lookZ : null
          });
        };
        // Hold where he is (to 5 m, so the task holds still), in cover, facing the enemy.
        var holdHere = function (j) {
          task(
            j,
            TASK.hold,
            Math.round(f.x[j] / 5) * 5,
            Math.round(f.z[j] / 5) * 5,
            10,
            f.safeX[c.i],
            f.safeZ[c.i]
          );
        };
        // A bound (or a spell of holding) from before this spell of the action, or a bound forward, is not this one's.
        if (f.actionStart[c.i] > f.boundStart[c.i] && I.boundTeam[c.i] !== -1) I.boundTeam[c.i] = -1;
        if (rt.flags.coordinatedAssault && o.mission === 'departureLine') {
          for (const j of kids) {
            if (probeFallback(rt, j)) continue;
            if (c.lineStop) holdHere(j);
            else task(j, inArea ? TASK.hold : TASK.advance, o.x, o.z, r, f.safeX[c.i], f.safeZ[c.i]);
          }
          return;
        }
        if (rt.flags.boundedProbe && o.mission === 'boundedProbe') return runProbe(c, kids, holdHere);
        var guarded = rt.flags.routeCover && o.mission === 'pullBackObserve';
        var reactive = rt.flags.reactionConfidence && o.reactionAt != null;
        function reactionStatus(status) {
          if (!reactive) return;
          (rt.reactionStatus || (rt.reactionStatus = []))[c.i] = {
            at: o.reactionAt,
            kind: o.reactionKind,
            partner: o.reactionPartner,
            status: status,
            observedAt: c.t
          };
          if (rt.flags.jointRendezvous) {
            var record = rt.reactionStatus[c.i];
            record.area = { x: o.x, z: o.z, r: r, until: o.expiresAt };
          }
        }
        if (reactive) {
          // A deadline is a local mission constraint, not a movement order.
          // A helper in danger or unable to make the quiet approach holds.
          var previous = rt.reactionStatus?.[c.i];
          var refused =
            previous &&
            previous.at === o.reactionAt &&
            previous.kind === o.reactionKind &&
            previous.partner === o.reactionPartner &&
            ['refused', 'late', 'expired'].includes(previous.status);
          var helper = o.reactionKind === 'helper' || (rt.flags.jointRendezvous && o.reactionKind === 'eyes'),
            stopped = o.reactionKind === 'helperStopped';
          var status = null;
          if (!Number.isFinite(o.expiresAt) || c.t >= o.expiresAt) status = 'expired';
          else if (helper && refused) status = previous.status;
          else if (stopped) status = 'refused';
          else if (
            helper &&
            ((rt.flags.mutualSupport && o.reactionKind === 'helper'
              ? !Mutual.assess(c, kids, inArea).accept
              : c.threat || c.contact || c.danger || c.underFire) ||
              !kids.length ||
              !rt.adapter?.boundMember ||
              kids.some(j => !rt.adapter.boundMember(rt.ext[j], f.x[j], f.z[j])))
          )
            status = 'refused';
          else if (
            helper &&
            !inArea &&
            Math.max(0, dist(c.x, c.z, o.x, o.z) - r) / 1.6 + 6 > o.expiresAt - c.t
          )
            status = 'late';
          else if (
            helper &&
            !inArea &&
            (!rt.adapter?.wayBlocked || kids.some(j => rt.adapter.wayBlocked(rt.ext[j], o.x, o.z)))
          )
            status = 'refused';
          if (status) {
            reactionStatus(status);
            for (var n = 0; n < kids.length; n++) holdHere(kids[n]);
            return;
          }
          reactionStatus(inArea ? 'arrived' : 'accepted');
        }
        if (guarded && !inArea && smokeRetreat(c, kids, d)) {
          I.boundTeam[c.i] = -1;
          return;
        }
        // -5 and -6 remember the team to retry. A refusal must not swap roles,
        // even when team 1 was moving. Reuse the bound clock and reset path.
        function screen(reason) {
          const points = c.threat ? [{ x: c.threat.x, z: c.threat.z }, ...enemyPoints(rt, c.i)] : [];
          const peer = Mutual.partnerReport(c);
          if (peer?.contact && c.t - peer.contact.seen <= 6)
            points.push({ x: peer.contact.x, z: peer.contact.z });
          return Mutual.rear(c, kids, points, reason);
        }
        function refuse(team, reason) {
          if (rt.flags.mutualSupport && guarded && screen(reason)) {
            I.boundTeam[c.i] = -5 - team;
            return;
          }
          var retry = -5 - team;
          if (I.boundTeam[c.i] !== retry) rt.trace(c.i, 'observe', 'abort-to-observe: ' + reason);
          I.boundTeam[c.i] = retry;
          if (reactive) reactionStatus('refused');
          f.boundStart[c.i] = c.t;
          for (var h = 0; h < kids.length; h++) holdHere(kids[h]);
        }
        if (rt.flags.mutualSupport && guarded && rt.rearScreen?.[c.i]) {
          const rear = rt.rearScreen[c.i];
          // A squad centroid can be inside the HQ circle while its men
          // are still in the open. Finish live screened legs to real shelter.
          if ((!inArea || rear.phase === 'dash' || rear.phase === 'screen') && screen(null)) return;
          if (inArea && rear.at === o.reactionAt) {
            if (rt.smokePending[c.i] === rear.request) rt.smokePending[c.i] = null;
            rear.phase = 'done';
          }
        }
        if (guarded && !inArea) {
          var state = I.boundTeam[c.i],
            retry = state === 1 || state === -2 || state === -6 ? 1 : 0,
            th = c.threat;
          if (!Number.isFinite(o.expiresAt) || c.t >= o.expiresAt) return refuse(retry, 'expired');
          if (
            !c.contact ||
            !th ||
            !Number.isFinite(th.x) ||
            !Number.isFinite(th.z) ||
            !Number.isFinite(th.seen) ||
            th.seen > c.t ||
            c.t - th.seen > 15
          )
            return refuse(retry, 'lost-track');
        }
        /* In its area, or with no enemy it believes in (no track at all, not a contact lost for a moment): as
           before, all hold in the area, or all go back to it. */
        if (inArea || !c.threat) {
          if (I.boundTeam[c.i] === 0 || I.boundTeam[c.i] === 1)
            rt.trace(
              c.i,
              'observe',
              'bound-done: team-' + I.boundTeam[c.i] + (inArea ? ' in the area' : ' no enemy believed')
            );
          I.boundTeam[c.i] = -1;
          for (k = 0; k < kids.length; k++)
            task(
              kids[k],
              inArea ? TASK.hold : TASK.withdraw,
              o.x,
              o.z,
              r,
              inArea ? f.safeX[c.i] : o.x,
              inArea ? f.safeZ[c.i] : o.z
            );
          return;
        }
        /* By bounds. I.boundTeam: the team on its bound (0, 1); after one, -2 - the team that went; -1 none
           yet; -4 holding for want of a covered next bound. */
        var teams = [livingChildren(rt, c.i, 0), livingChildren(rt, c.i, 1)],
          two = teams[0].length > 0 && teams[1].length > 0,
          mv = I.boundTeam[c.i];
        if (mv === 0 || mv === 1) {
          var went = two ? teams[mv] : kids,
            el = c.t - f.boundStart[c.i],
            cap = Math.max(
              OBSERVE_BOUND_MAX,
              dist(f.boundFromX[c.i], f.boundFromZ[c.i], f.boundX[c.i], f.boundZ[c.i]) / 1.6 + 6
            ),
            there =
              went.length > 0 &&
              el >= OBSERVE_BOUND_MIN &&
              atSpots(rt, went) >= (guarded ? went.length : Math.ceil(went.length * OBSERVE_COVER));
          if (guarded) {
            var veto = reviewBound(c, teams, mv, there ? 'end' : 'moving', el >= cap);
            if (veto) return refuse(mv, veto);
          }
          // The moving team lost (the men left are the team that covered it: no spots of theirs on this bound).
          var lost = !two && kids.length > 0 && I.team[kids[0]] !== mv;
          // Over: most movers at their spots, its time up, or the moving team lost (the other goes on alone).
          if (there || el >= cap || !went.length || lost) {
            rt.trace(
              c.i,
              'observe',
              'bound-done: team-' +
                (two ? mv : 'all') +
                (there ? ' at its spots' : el >= cap ? ' time up' : ' a team lost') +
                ' after ' +
                Math.round(el) +
                ' s'
            );
            I.boundTeam[c.i] = mv = -2 - mv;
          }
        }
        if (mv !== 0 && mv !== 1) {
          if (guarded && !two) return refuse(retry, 'lost-element');
          var next = !two ? (teams[0].length ? 0 : 1) : mv === -2 || mv === -6 ? 1 : 0,
            nm = two ? teams[next] : kids,
            cover = two ? teams[1 - next] : kids;
          /* The men who cover the next bound (with one team left, the team itself before it moves again) must be
             stopped and sheltered first: no change of roles on a timer alone (Sol 8073000832). Till then all hold. */
          if (!guarded && protectedMen(rt, cover) < Math.ceil(cover.length * OBSERVE_COVER)) {
            for (k = 0; k < kids.length; k++) holdHere(kids[k]);
            return;
          }
          var bp = boundBack(rt, c.i, nm, o.x, o.z, c.threat, c.doctrine.coverRadius);
          if (!bp) {
            if (guarded) return refuse(next, 'no covered next bound');
            if (mv !== -4) {
              rt.trace(c.i, 'observe', 'abort-to-observe: no covered next bound');
              f.boundStart[c.i] = c.t; // when this spell of holding began
            }
            I.boundTeam[c.i] = -4;
            for (k = 0; k < kids.length; k++) holdHere(kids[k]);
            return;
          }
          placeMovers(rt, nm, bp, d);
          if (guarded) {
            var reason = reviewBound(c, teams, next, 'start', false);
            if (reason) return refuse(next, reason);
          }
          I.boundTeam[c.i] = mv = next;
          f.boundStart[c.i] = c.t;
          f.boundX[c.i] = bp.x;
          f.boundZ[c.i] = bp.z;
          f.boundFromX[c.i] = bp.fromX;
          f.boundFromZ[c.i] = bp.fromZ;
          rt.trace(
            c.i,
            'observe',
            'bound-back: team-' +
              (two ? next : 'all') +
              ' to cover at ' +
              Math.round(bp.x) +
              ',' +
              Math.round(bp.z) +
              ' (' +
              Math.round(bp.gain) +
              ' m back)'
          );
        }
        // The movers go back cover to cover, each to his own spot; the others hold, in cover, and cover them.
        for (k = 0; k < kids.length; k++) {
          var j = kids[k];
          if (two && I.team[j] !== mv) holdHere(j);
          else task(j, TASK.withdraw, o.x, o.z, r, f.boundX[j], f.boundZ[j]);
        }
      }
    },
    {
      id: 'bound',
      min: 1.0,
      when: function (c) {
        return (c.contact || c.danger) && !!c.order && c.order.posture !== 'defend' && !c.inOrder;
      },
      score: function (c) {
        return (
          c.doctrine.boundBase +
          (c.doctrine.aggression - 0.5) * 0.3 +
          (c.strength > 0.5 ? 0.12 : 0) +
          (c.morale < 0.45 ? 0.06 : 0)
        );
      },
      why: function () {
        return 'contact-assault';
      },
      run: tokenRun
    },
    {
      /* A building on the objective is taken by going into it, not by
         standing outside its walls. Attacking: stack, frag, enter. Holding:
         occupy the rooms (no frag). Within 70 m of it, this replaces the
         bound and the area defence. */
      id: 'clear',
      min: 2.0,
      when: function (c) {
        if (!c.order || c.strength < 0.25 || !c.rt.adapter.buildingNear) return false;
        if (c.order.observe) return false; // observing (G2): it does not clear
        if (c.t <= c.order.salvoEnd) return false; // approachBarrage: nor during the last round's tick
        c._place = toClear(c);
        if (c._place) return true;
        var B = c.rt.adapter.buildingNear(c.order.x, c.order.z, 20);
        if (!B) return false;
        c._bld = B;
        // Hysteresis: start within 70 m, keep at it until 100 m, so the squad
        // centre drifting across one line does not flip the men between their
        // stack points and their bound points.
        return dist(c.x, c.z, B.x, B.z) < (c.rt.actionName[c.i] === 'clear' ? CLEAR_KEEP : CLEAR_FROM);
      },
      score: function (c) {
        /* Above any bound (up to ~1.26 with an aggressive doctrine): a squad
           in contact at its building keeps clearing or holding it instead of
           flipping to bounds outside. Only a withdrawal (1.25+) overrides. */
        return c.order.posture === 'defend' ? 1.2 : 1.3;
      },
      why: function (c) {
        if (c._place && !c._place.bld) return 'clear-objective';
        return c.order.posture === 'defend' ? 'occupy-building' : 'clear-building';
      },
      run: function (c) {
        if (c._place && !c._place.bld) return goClear(c, c._place);
        var rt = c.rt,
          B = (c._place && c._place.bld) || c._bld || rt.adapter.buildingNear(c.order.x, c.order.z, 20);
        if (!B) return;
        rt.i.boundState[c.i] = 0;
        var keep = (rt._clearDoor || (rt._clearDoor = []))[c.i];
        if (!keep || keep.bld !== B.id) {
          // The door nearest the squad, and the side of it they come from.
          var best = 0,
            bd = Infinity;
          for (var k = 0; k < B.doors.length; k++) {
            var dd = dist(c.x, c.z, B.doors[k].ox, B.doors[k].oz);
            if (dd < bd) {
              bd = dd;
              best = k;
            }
          }
          var dr = B.doors[best],
            nx = dr.ox - dr.x,
            nz = dr.oz - dr.z,
            side = (c.x - dr.x) * -nz + (c.z - dr.z) * nx >= 0 ? 1 : -1;
          keep = rt._clearDoor[c.i] = { bld: B.id, door: best, side: side };
        }
        clearTasks(c, B, keep, null);
      }
    },
    {
      /* "Where was that?" Fire heard nearby that nobody in the squad can see.
         A squad holding ground does not sit and wait: the men turn to the
         direction it came from, and the leader sends the scout and one other
         to have a look, by bounds and checking corners, while the rest stay
         in position (in a building, at their windows). It ends when the
         pair sees the enemy (and the squad is in a real fight), gets there
         and finds nothing, or after 45 s. */
      id: 'investigate',
      min: 4.0,
      when: function (c) {
        var rt = c.rt,
          f = rt.f,
          going = rt.actionName[c.i] === 'investigate' && c.t - f.investAt[c.i] < 45;
        if (!c.order || c.strength < 0.5) return false;
        if (c.order.observe) return false; // observing (G2): nobody goes out to look
        if (!going) {
          if (!c.threat || c.threat.src === 0 || c.t - f.investAt[c.i] < 65) return false;
          if (c.order.posture !== 'defend' && !c.inOrder) return false;
          var d = dist(c.x, c.z, c.threat.x, c.threat.z);
          if (d < 25 || d > 220) return false;
        }
        // Somebody in the squad can see the enemy: that is a fight, not a search.
        var kids = livingChildren(rt, c.i);
        for (var k = 0; k < kids.length; k++) {
          var th = rt.bestTrack(kids[k]);
          if (th && th.src === 0 && th.conf > 0.5) {
            /* scoutHold: the search met the enemy. A searcher out who sees him himself stays out as a forward
               observer (core observerTask), not walked back to his post. */
            var out = going && rt.flags.scoutHold && rt._patrol && rt._patrol[c.i];
            if (out)
              for (var q = 0; q < out.length; q++) {
                var tq = rt.i.alive[out[q]] ? rt.bestTrack(out[q]) : null;
                if (tq && tq.src === 0 && tq.conf > 0.5)
                  (rt._fo || (rt._fo = []))[out[q]] = { from: c.i, at: c.t };
              }
            return false;
          }
        }
        return true;
      },
      score: function () {
        return 1.32;
      },
      why: function () {
        return 'shots-heard-investigate';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i;
        if (rt.actionName[c.i] !== 'investigate' || c.t - f.investAt[c.i] >= 45) {
          f.investAt[c.i] = c.t;
          f.investX[c.i] = c.threat ? c.threat.x : c.x;
          f.investZ[c.i] = c.threat ? c.threat.z : c.z;
          rt.trace(c.i, 'investigate', 'patrol-out');
        } else if (c.threat && c.threat.src !== 0) {
          // A fresher report moves the search a little, not wholesale.
          f.investX[c.i] += (c.threat.x - f.investX[c.i]) * 0.3;
          f.investZ[c.i] += (c.threat.z - f.investZ[c.i]) * 0.3;
        }
        I.boundState[c.i] = 0;
        var kids = livingChildren(rt, c.i),
          tx = f.investX[c.i],
          tz = f.investZ[c.i],
          ddx = tx - c.x,
          ddz = tz - c.z,
          dl = Math.sqrt(ddx * ddx + ddz * ddz) || 1,
          // The pair goes to a point short of where it was heard, then looks.
          px = tx - (ddx / dl) * Math.min(20, dl * 0.3),
          pz = tz - (ddz / dl) * Math.min(20, dl * 0.3),
          patrol = [],
          /* scoutSearch: a squad holding a building sends only its scout out; the men at the windows stay
             at them. The second man left his post and was called straight back when the enemy came in sight. */
          B0 =
            rt.flags.scoutSearch && rt.adapter.buildingNear
              ? rt.adapter.buildingNear(c.order.x, c.order.z, 20)
              : null,
          held0 = B0 && rt._clearDoor && rt._clearDoor[c.i] && rt._clearDoor[c.i].bld === B0.id;
        for (var k = 0; k < kids.length && patrol.length < 1; k++)
          if (I.role[kids[k]] === 2) patrol.push(kids[k]);
        for (var k2 = 0; k2 < kids.length && patrol.length < (held0 ? 0 : 2); k2++) {
          var j0 = kids[k2];
          if (patrol.indexOf(j0) < 0 && I.role[j0] !== 3 && I.role[j0] !== 1) patrol.push(j0);
        }
        if (rt.flags.scoutHold) (rt._patrol || (rt._patrol = []))[c.i] = patrol;
        var arrived =
          patrol.length &&
          patrol.every(function (j) {
            return dist(f.x[j], f.z[j], px, pz) < 12;
          });
        if (arrived && c.t - f.investAt[c.i] > 8) f.investAt[c.i] = c.t - 40; // nothing here: 5 s more, then back
        var B = rt.adapter.buildingNear ? rt.adapter.buildingNear(c.order.x, c.order.z, 20) : null,
          keep = B && rt._clearDoor && rt._clearDoor[c.i];
        var stay = kids.filter(function (j) {
          return patrol.indexOf(j) < 0;
        });
        if (B && keep && keep.bld === B.id) clearTasks(c, B, keep, stay, tx, tz);
        var o = squadOrder(c),
          d = orderDir({ dx: ddx, dz: ddz });
        for (var j = 0; j < kids.length; j++) {
          var m = kids[j],
            isP = patrol.indexOf(m) >= 0;
          if (!isP && B && keep && keep.bld === B.id) continue;
          sendTask(rt, c.i, m, {
            x: isP ? px : f.x[m],
            z: isP ? pz : f.z[m],
            dx: d.x,
            dz: d.z,
            r: isP ? 8 : 6,
            posture: 'assault',
            roleCode: isP ? TASK.scout : TASK.support,
            // stayHere: "stay where you are" means where he is when it reaches him, not where he was when sent.
            here: !isP && rt.flags.stayHere ? 1 : 0,
            lookX: tx,
            lookZ: tz,
            rallyX: f.safeX[c.i],
            rallyZ: f.safeZ[c.i]
          });
        }
      }
    },
    {
      id: 'advance',
      min: 1.0,
      when: function (c) {
        return !!c.order && !c.inOrder;
      },
      score: function (c) {
        return 0.5 + c.doctrine.aggression * 0.14 + (c.contact ? 0 : 0.14);
      },
      why: function () {
        return 'approach';
      },
      run: function (c) {
        c.rt.i.boundState[c.i] = 0;
        issueSquadTask(c, TASK.advance);
      }
    },
    {
      id: 'defend',
      min: 1.0,
      when: function (c) {
        return !!c.order && c.inOrder;
      },
      score: function (c) {
        return (
          c.doctrine.defendBase +
          (c.doctrine.caution - 0.5) * 0.24 +
          (c.order && c.order.posture === 'defend' ? 0.22 : 0)
        );
      },
      why: function () {
        return 'hold-area';
      },
      run: function (c) {
        c.rt.i.boundState[c.i] = 0;
        issueSquadTask(c, c.contact ? TASK.support : TASK.hold);
      }
    },
    {
      id: 'regroup',
      min: 1.8,
      when: function (c) {
        return !c.contact && c.strength < 0.85 && c.morale > 0.22;
      },
      score: function () {
        return 0.5;
      },
      why: function () {
        return 'cohesion';
      },
      run: function (c) {
        c.rt.i.boundState[c.i] = 0;
        issueSquadTask(c, TASK.regroup);
      }
    },
    {
      id: 'scout',
      min: 1.2,
      when: function (c) {
        if (!c.order || c.contact || c.inOrder) return false;
        var kids = livingChildren(c.rt, c.i);
        for (var k = 0; k < kids.length; k++) if (c.rt.i.role[kids[k]] === ROLE.scout) return true;
        return false;
      },
      score: function (c) {
        return c.order && dist(c.x, c.z, c.order.x, c.order.z) > 70 ? 0.3 : 0;
      },
      why: function () {
        return 'unknown-approach';
      },
      run: function (c) {
        var rt = c.rt,
          o = squadOrder(c),
          d = orderDir(o),
          kids = livingChildren(rt, c.i);
        for (var k = 0; k < kids.length; k++) {
          var j = kids[k];
          var scout = rt.i.role[j] === ROLE.scout;
          sendTask(rt, c.i, j, {
            x: scout ? o.x + d.x * 35 : o.x,
            z: scout ? o.z + d.z * 35 : o.z,
            dx: d.x,
            dz: d.z,
            r: o.r || 30,
            posture: o.posture,
            roleCode: scout ? TASK.scout : TASK.advance,
            rallyX: rt.f.safeX[c.i],
            rallyZ: rt.f.safeZ[c.i]
          });
        }
      }
    }
  ];

  return {
    probeLegs,
    probeOutcome,
    table: squad,
    shareSupport: Mutual?.share,
    teamHp: teamHp
  };
});
