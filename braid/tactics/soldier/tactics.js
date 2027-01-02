/* BRAID soldier tactics — individual movement, cover, care and action table. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('../core/tactics.js'), require('../fire/tactics.js'));
  else root.BraidTacticsSoldier = factory(root.BraidTacticsCore, root.BraidTacticsFire);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Fire) {
  'use strict';

  var K = Core.K;
  var ROLE = Core.ROLE;
  var TASK = Core.TASK;
  var clamp = Core.clamp;
  var dist = Core.dist;
  var ramp = Core.ramp;
  var livingChildren = Core.livingChildren;
  var orderDir = Core.orderDir;
  var segmentPointDistance = Core.segmentPointDistance;
  var estimateOn = Core.estimateOn;
  var RUSH_PAUSE = Fire.RUSH_PAUSE;
  /* panic: pinned after two bolt cycles of no ground made under fire; down
     for breakDrop's 1.5 s, then a spell of one more bolt-cycle pause to
     scramble; cover within a 2 s dash (4.7 m/s, the world's sprint); his
     swearing carries as far as a shout (world.js ROUTE_SHOUT). */
  var PANIC_AFTER = 2 * RUSH_PAUSE,
    PANIC_DROP = 1.5,
    PANIC_SPELL = PANIC_DROP + RUSH_PAUSE,
    PANIC_REACH = 4.7 * RUSH_PAUSE,
    PANIC_VOICE = 30;
  /* clearNerve: how calm a man who broke while clearing a house must be
     before he goes back into it. Men going into their house for the first
     time are under 0.1 stress 95% of the time (census on #905, 897 entries
     over 33 battles, weapons on and off: p95 0.095). */
  var CLEAR_NERVE = 0.1;
  /* Pinned: trying to get somewhere (a move intent, its goal over 3 m off)
     for the last w s and under a metre from where he was w s ago: the stuck
     audit's test over a w s window, from his own trail (Runtime.notePinned).
     Going there and back counts, as in the audit. */
  function pinned(c, w) {
    var tr = c.rt.pinTrail && c.rt.pinTrail[c.i];
    if (!tr || !tr.length || tr[0].t > c.t - w) return false;
    var s = tr[0];
    for (var k = 1; k < tr.length && tr[k].t <= c.t - w; k++) s = tr[k];
    return dist(c.x, c.z, s.x, s.z) < 1;
  }
  var teamFiring = Fire.teamFiring;
  var smokeCovers = Fire.smokeCovers;

  /* The enemy positions a medic knows of (seen, told or heard within 30 s,
     within 160 m, as sure as the squad leader's picture), nearest first, at
     most three: what his way keeps out of sight of (medicRoute). */
  function medicThreats(c) {
    var rt = c.rt,
      base = c.i * 8,
      pts = [];
    for (var k = 0; k < 8; k++) {
      var j = base + k;
      if (rt.tr.sub[j] === -1 || rt.tr.conf[j] < 0.12 || c.t - rt.tr.seen[j] > 30) continue;
      var d = dist(c.x, c.z, rt.tr.x[j], rt.tr.z[j]);
      if (d < 160) pts.push({ x: rt.tr.x[j], z: rt.tr.z[j], d: d });
    }
    pts.sort(function (a, b) {
      return a.d - b.d;
    });
    return pts.slice(0, 3);
  }
  /* clearOfCasualty: the friend of his lying wounded nearest (x, z), within
     r m, or -1. */
  function downedNear(c, x, z, r) {
    var rt = c.rt,
      I = rt.i,
      f = rt.f,
      best = -1,
      bd = r;
    for (var j = 0; j < rt.n; j++) {
      if (
        j === c.i ||
        I.kind[j] !== 0 ||
        I.alive[j] ||
        I.side[j] !== I.side[c.i] ||
        rt.actionName[j] !== 'down'
      )
        continue;
      var d = dist(x, z, f.x[j], f.z[j]);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  }
  /* The point (x, z), or, with a friend lying wounded within 1.1 m of it, the
     point 1.6 m from him on that side (toward bx, bz if it is on him). */
  function offBody(c, x, z, bx, bz) {
    if (c.rt.flags.clearOfCasualty === false) return { x: x, z: z };
    var j = downedNear(c, x, z, 1.1);
    if (j < 0) return { x: x, z: z };
    var ox = c.rt.f.x[j],
      oz = c.rt.f.z[j],
      dx = x - ox,
      dz = z - oz,
      l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.2) {
      dx = bx - ox;
      dz = bz - oz;
      l = Math.sqrt(dx * dx + dz * dz) || 1;
    }
    return { x: ox + (dx / l) * 1.6, z: oz + (dz / l) * 1.6 };
  }
  /* stepPast: where a man standing on the friend lying wounded j steps off
     him when he is on his way to (tx, tz): 1.6 m from him on that side, or
     (tx, tz) itself if it is nearer. Stepped off on his own side, a man
     whose post lay beyond the casualty walked back over him, stepped off
     on his own side again, and so on: a man circling a body for minutes. */
  function pastBody(c, j, tx, tz) {
    var ox = c.rt.f.x[j],
      oz = c.rt.f.z[j],
      dx = tx - ox,
      dz = tz - oz,
      l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.2) return offBody(c, c.x, c.z, tx, tz);
    if (l <= 1.6) return { x: tx, z: tz };
    return { x: ox + (dx / l) * 1.6, z: oz + (dz / l) * 1.6 };
  }
  /* A point beside a man, on the helper's side of him: where a medic kneels
     or a dragger takes hold. Movement counts a goal within 0.9 m as
     reached, and the body gap keeps the two 1.1 m apart, so aiming 0.6 m
     from him leaves the helper 1.1-1.5 m away: within reach (1.6 m). */
  function besideMan(c, cs) {
    var dx = c.x - cs.x,
      dz = c.z - cs.z,
      l = Math.sqrt(dx * dx + dz * dz) || 1;
    return { x: cs.x + (dx / l) * 0.6, z: cs.z + (dz / l) * 0.6 };
  }
  /* Haul a man down to shelter. The shelter point is chosen once (within
     10 m, out of the threat's sight for a man lying down) and kept until he
     lies on it or 20 s pass; the dragger walks to just beyond it, so it is
     the casualty, trailing behind, who ends up in it. Returns false when
     there is nothing to do: already sheltered, nowhere better, or done. */
  function haulToShelter(c, cs) {
    var rt = c.rt,
      I = rt.i,
      i = c.i,
      goals = rt.dragGoal || (rt.dragGoal = []),
      g = goals[i];
    if (g && (g.sub !== cs.sub || c.t - g.t > 20)) g = goals[i] = null;
    if (g && dist(cs.x, cs.z, g.x, g.z) < 1.0) {
      goals[i] = null;
      I.dragDone[i] = cs.sub;
      return false;
    }
    if (!g) {
      var sh = rt.adapter.shelterNear ? rt.adapter.shelterNear(cs.sub, c.threat.x, c.threat.z, 10) : null;
      if (!sh || !sh.exposed || !sh.spot) {
        I.dragDone[i] = cs.sub;
        return false;
      }
      g = goals[i] = { sub: cs.sub, x: sh.spot.x, z: sh.spot.z, t: c.t };
      if (rt.metrics) rt.metrics.dragStarts++;
    }
    var ux = g.x - cs.x,
      uz = g.z - cs.z,
      ul = Math.sqrt(ux * ux + uz * uz) || 1,
      hx = g.x + (ux / ul) * 1.2,
      hz = g.z + (uz / ul) * 1.2;
    /* haulDone: he has walked as far as the world will let him (his goal,
       or the open ground the world moved it to, by a wall), and the man is
       still short of the shelter: that is as far as he is going; done. He
       stood there hauling on for 20 s, and the medic with him. */
    if (rt.flags.haulDone !== false && c.t - g.t > 1) {
      var gr = rt.goalResults[i],
        ex =
          gr && gr.status === 'accepted' && gr.requestedX === hx && gr.requestedZ === hz
            ? gr
            : { x: hx, z: hz };
      if (dist(c.x, c.z, ex.x, ex.z) < 1.0) {
        goals[i] = null;
        I.dragDone[i] = cs.sub;
        return false;
      }
    }
    I.drag[i] = cs.sub;
    I.treat[i] = -1;
    I.desiredStance[i] = 1;
    rt.move(i, hx, hz, 'walk');
    return true;
  }

  function recordCoverWork(rt, result) {
    if (!result || !result.work) return;
    var work = result.work;
    rt.stats.coverCandidates += work.candidates;
    rt.stats.coverChecks += work.checks;
    rt.stats.coverFeatures += work.features;
    rt.stats.coverLos += work.los || 0;
    rt.stats.coverClaims += work.claims || 0;
    if (work.truncated) rt.stats.coverTruncated++;
  }
  /* A room in a house he believes the enemy holds is not cover to walk
     into: that house is taken by clearing it (the clear task). */
  function withoutEnemyHouses(c, res) {
    if (!res || !res.spots || !c.rt.adapter.building) return res;
    var seen = Object.create(null);
    res.spots = res.spots.filter(function (s) {
      if (s.bld == null) return true;
      if (seen[s.bld] === undefined) {
        var B = c.rt.adapter.building(s.bld);
        seen[s.bld] = !!B && enemyInside(c, B);
      }
      return !seen[s.bld];
    });
    return res;
  }
  function coverFor(c) {
    if (c._cover !== undefined) return c._cover;
    var rt = c.rt,
      o = c.order || c.task,
      d = orderDir(o);
    var tx = c.threat ? c.threat.x : c.x + d.x * 20;
    var tz = c.threat ? c.threat.z : c.z + d.z * 20;
    rt.stats.coverQueries++;
    var res = rt.adapter.cover
      ? rt.adapter.cover(rt.ext[c.i], tx, tz, c.doctrine.coverRadius, d.x, d.z)
      : null;
    recordCoverWork(rt, res);
    withoutEnemyHouses(c, res);
    c._cover = res || { sheltered: false, spots: [] };
    if (!rt.coverState) rt.coverState = [];
    rt.coverState[c.i] = {
      t: c.t,
      sheltered: c._cover.sheltered,
      spots: c._cover.spots.slice(0, 4),
      threat: c.threat ? { x: c.threat.x, z: c.threat.z } : null
    };
    return c._cover;
  }

  function formationPoint(c) {
    var o = c.task || c.order;
    if (!o) return { x: c.x, z: c.z };
    /* A skirmish line across the direction of movement: 5 m between men,
       alternate men 3 m back, the flanks slightly refused. Lateral is
       perpendicular to the order direction (it used to be world x, which
       folded the squad into a file when moving east or west). */
    var d = orderDir(o),
      rx = d.z,
      rz = -d.x;
    var p = c.rt.i.parent[c.i],
      mates = p >= 0 ? livingChildren(c.rt, p) : [c.i],
      slot = Math.max(0, mates.indexOf(c.i)),
      n = Math.max(1, mates.length);
    var lateral = (slot - (n - 1) / 2) * 5,
      depth = -(slot % 2) * 3 - Math.abs(lateral) * 0.12;
    return {
      x: o.x + rx * lateral + d.x * depth,
      z: o.z + rz * lateral + d.z * depth
    };
  }

  /* ---- buildings: stack, frag, enter one at a time, take the corners ---- */
  function bLocal(B, x, z) {
    var dx = x - B.x,
      dz = z - B.z,
      co = Math.cos(B.a),
      si = Math.sin(B.a);
    return { x: dx * co + dz * si, z: -dx * si + dz * co };
  }
  function bWorld(B, lx, lz) {
    var co = Math.cos(B.a),
      si = Math.sin(B.a);
    return { x: B.x + lx * co - lz * si, z: B.z + lx * si + lz * co };
  }
  /* In the room of house B (clearing it). roomEdge: anywhere inside its
     walls, for the action; roomOne: for its stack queue and its name too
     (off: 0.6 m and 0.4 m in from the walls for those, as they were). */
  function inRoom(rt, B, x, z, oldMargin, forAction) {
    var edge = rt.flags.roomEdge !== false && (forAction || rt.flags.roomOne !== false);
    return insideB(B, x, z, edge ? 0 : oldMargin);
  }
  function insideB(B, x, z, m) {
    var l = bLocal(B, x, z);
    return Math.abs(l.x) < B.hw - (m || 0) && Math.abs(l.z) < B.hd - (m || 0);
  }
  /* Interior positions, in entry order: the two corners of the entry wall,
     then the far corners, then between them at the windows. Each man
     clears his own corner and covers a window. */
  function roomSlot(B, doorIdx, k) {
    var d = B.doors[doorIdx] || B.doors[0],
      near = bLocal(B, d.x, d.z).z < 0 ? -1 : 1,
      ix = B.hw - 1.4,
      iz = B.hd - 1.4,
      pat = [
        [-ix, near * iz],
        [ix, near * iz],
        [-ix, -near * iz],
        [ix, -near * iz],
        [-B.hw * 0.4, -near * iz],
        [B.hw * 0.4, -near * iz],
        [-B.hw * 0.4, near * iz],
        [B.hw * 0.4, near * iz]
      ],
      p = pat[k % pat.length];
    return bWorld(B, p[0], p[1]);
  }
  /* The post he holds a room from: the windows and doors ordered by how
     squarely they face where the squad looks (its threat or look point,
     else its order direction). He keeps the one he has; otherwise he takes
     the best one nobody else (of any squad) has claimed. Null when they
     are all taken. */
  function holdPost(c, B, tk) {
    if (!B.posts || !B.posts.length) return null;
    var lx = tk.lookX != null ? tk.lookX - B.x : c.threat ? c.threat.x - B.x : tk.dx || 0,
      lz = tk.lookX != null ? tk.lookZ - B.z : c.threat ? c.threat.z - B.z : tk.dz || 1,
      ll = Math.sqrt(lx * lx + lz * lz) || 1,
      order = B.posts.slice().sort(function (a, b) {
        var sa = (a.nx * lx + a.nz * lz) / ll + (a.kind === 'window' ? 0.05 : 0),
          sb = (b.nx * lx + b.nz * lz) / ll + (b.kind === 'window' ? 0.05 : 0);
        return sb - sa || a.x - b.x || a.z - b.z;
      }),
      f = c.rt.f,
      p = null;
    for (var k = 0; k < order.length && !p; k++)
      if (c.rt.i.coverKind[c.i] === 2 && f.coverX[c.i] === order[k].x && f.coverZ[c.i] === order[k].z)
        p = order[k];
    // In a fight, a free post that sees the threat first; then any free one.
    var sees = c.contact && c.threat && c.rt.adapter.postSees;
    for (var k2 = 0; k2 < order.length && !p && sees; k2++)
      if (
        !spotTaken(c, order[k2].x, order[k2].z) &&
        c.rt.adapter.postSees(order[k2].x, order[k2].z, c.threat.x, c.threat.z)
      )
        p = order[k2];
    for (var k3 = 0; k3 < order.length && !p; k3++)
      if (!spotTaken(c, order[k3].x, order[k3].z)) p = order[k3];
    return p
      ? { x: p.x, z: p.z, stance: 'crouch', type: p.kind === 'window' ? 'sill' : 'door', post: true }
      : null;
  }
  /* Stack points: against the wall beside the door, not in front of it (the
     doorway is the fatal funnel), 1.3 m apart in queue order. */
  function stackPoint(B, doorIdx, side, pos) {
    var d = B.doors[doorIdx] || B.doors[0],
      nx = d.ox - d.x,
      nz = d.oz - d.z,
      nl = Math.sqrt(nx * nx + nz * nz) || 1;
    nx /= nl;
    nz /= nl;
    var tx = -nz * side,
      tz = nx * side,
      along = 2.6 + 1.3 * pos;
    return { x: d.x + nx * 1.3 + tx * along, z: d.z + nz * 1.3 + tz * along, nx: nx, nz: nz, tx: tx, tz: tz };
  }
  function entryQueue(rt, side, bld, door) {
    var all = rt.entryQ || (rt.entryQ = Object.create(null)),
      key = side + ':' + bld + ':' + door;
    return all[key] || (all[key] = { list: [], nextAt: 0, nadeAt: -1e9 });
  }
  /* Does he believe an enemy is in there? His own best track, or squadmates'. */
  function enemyInside(c, B) {
    var rt = c.rt,
      p = rt.i.parent[c.i],
      who = [c.i];
    for (var k = 0; k < who.length; k++) {
      var th = rt.bestTrack(who[k]);
      if (th && th.conf > 0.3 && insideB(B, th.x, th.z, -1)) return true;
    }
    return false;
  }

  function teamOffset(c, o) {
    return teamOffsetOf(c.rt, c.i, orderDir(o));
  }
  // His place in his team's line, 5 m apart, across the direction d.
  /* boundPast: a man is beyond his place in the bound line when he is more
     than 3 m past it along the bound's direction d and (boundLateral) within
     13 m of it across that direction, the arrival tolerance. One test for
     the bound action's hold and the squad's arrival count, so they agree.
     The projection alone counted a man 50 m to one side and 4 m ahead as
     past his place (review of 9cbfae50). */
  function beyondPlace(rt, x, z, px, pz, d) {
    if ((px - x) * d.x + (pz - z) * d.z >= -3) return false;
    return rt.flags.boundLateral === false || Math.abs((x - px) * d.z - (z - pz) * d.x) < 13;
  }
  function teamOffsetOf(rt, i, d) {
    var p = rt.i.parent[i],
      mates = p >= 0 ? livingChildren(rt, p, rt.i.team[i]) : [i],
      slot = Math.max(0, mates.indexOf(i)),
      lateral = (slot - (mates.length - 1) / 2) * 5;
    return { x: d.z * lateral, z: -d.x * lateral };
  }

  /* A man picks a firing spot once and keeps it. Re-scoring spots every think
     made targets flip as he moved (the "bouncing"); now a committed spot is
     kept until he arrives, someone else takes it, or ten seconds pass. */
  function spotTaken(c, x, z) {
    var a = c.rt.adapter.spotTaken;
    return a ? a(c.rt.ext[c.i], x, z) : false;
  }
  function commitSpot(c, spot) {
    var f = c.rt.f;
    f.coverX[c.i] = spot.x;
    f.coverZ[c.i] = spot.z;
    f.coverSetAt[c.i] = c.t;
    f.coverSince[c.i] = c.t;
    c.rt.i.coverStanceTarget[c.i] = spot.stance === 'prone' ? 2 : 1;
    // 0: real cover from the terrain; 1: a point in the open (rush end,
    // stop); 2: a window or door post in a house; 3: down where he was
    // (dropNotBack), kept while the cover action lasts.
    c.rt.i.coverKind[c.i] = spot.post ? 2 : spot.type ? 0 : spot.drop ? 3 : 1;
    c.rt.i.cornerId[c.i] = -1; // coverX now means this spot, not a corner stop
  }
  /* A long run to cover, with rests on the way, keeps its claim alive. Capped
     so a man never chases one spot forever. */
  function keepSpot(c) {
    var f = c.rt.f;
    if (c.t - f.coverSince[c.i] < 40) f.coverSetAt[c.i] = c.t;
  }
  /* breakReach: a man on break goes to cover he can crawl to straight. A
     spot behind a wall from him (a house wall, a garden wall: the world
     would plan a way round it) is not cover for a frightened man: he
     crawled round the house to a spot 3 m away through the wall, under
     fire, and got nowhere (#905 break-crawl census: crawls with the way
     blocked were 13% of break crawls and 28 of 31 that stalled). */
  function breakAround(c, spot) {
    var a = c.rt.adapter.wayBlocked;
    return !!(c.rt.flags.breakReach && a && a(c.rt.ext[c.i], spot.x, spot.z));
  }
  function heldSpot(c) {
    var f = c.rt.f,
      i = c.i;
    if (!(f.coverSetAt[i] > 0) || c.t - f.coverSetAt[i] > 10) return null;
    var x = f.coverX[i],
      z = f.coverZ[i];
    if (spotTaken(c, x, z)) return null;
    var held = { x: x, z: z, stance: ['stand', 'crouch', 'prone'][c.rt.i.coverStanceTarget[i]] || 'crouch' };
    if (c.rt.i.coverKind[i] === 2) held.post = true;
    if (c.rt.i.coverKind[i] === 3) held.drop = true;
    return held;
  }
  /* How close counts as being at a spot: at a window or door post, right
     at it (the world lets him fight out of the house only from there);
     anywhere else 1.3 m. */
  function spotReach(spot) {
    return spot && spot.post ? 0.35 : 1.3;
  }
  /* At a window post he fights from the window and takes cover in one of
     two ways. Not under fire he ducks below the sill where he is (the duck
     cycle in post()). Under fire he steps to the wall beside the window,
     back to it, and goes back to the window once the fire lifts (3 s
     without a round near him). Returns true while that is what he does. */
  function windowSideStep(c, spot) {
    var rt = c.rt,
      i = c.i,
      all = rt.winSide || (rt.winSide = []),
      w = all[i];
    if (!w || w.px !== spot.x || w.pz !== spot.z)
      w = all[i] = { px: spot.x, pz: spot.z, cover: null, at: -1e9, beside: false };
    if (!c.underFire || !c.threat || !rt.adapter.windowCover || dist(c.x, c.z, spot.x, spot.z) > 3.2) {
      w.beside = false;
      return false;
    }
    if (!w.cover || c.t - w.at > 3) {
      w.cover = rt.adapter.windowCover(spot.x, spot.z, c.threat.x, c.threat.z);
      w.at = c.t;
    }
    if (!w.cover) {
      w.beside = false;
      return false;
    }
    w.beside = true;
    rt.i.desiredStance[i] = 1;
    if (dist(c.x, c.z, w.cover.x, w.cover.z) > 0.35) moveTo(c, w.cover.x, w.cover.z, 'dash');
    else rt.hold(i);
    return true;
  }
  /* A post that cannot see the threat (it lies off to the side, or behind
     the house) is no fighting position: after 4 s in contact at it he
     gives it up for one that sees (posts that see the threat score higher
     in the cover search). */
  var POST_BLIND = 4;
  function postBlind(c, spot) {
    var rt = c.rt,
      all = rt.postBlindAt || (rt.postBlindAt = []);
    if (
      !c.contact ||
      !c.threat ||
      !rt.adapter.postSees ||
      dist(c.x, c.z, spot.x, spot.z) > spotReach(spot) ||
      rt.adapter.postSees(spot.x, spot.z, c.threat.x, c.threat.z)
    ) {
      all[c.i] = 0;
      return false;
    }
    if (!all[c.i]) all[c.i] = c.t;
    if (c.t - all[c.i] < POST_BLIND) return false;
    all[c.i] = 0;
    rt.trace(c.i, 'house', 'window-blind');
    return true;
  }
  /* Go to a spot and stay at it: the one way actions take and keep a
     position, so a window post gets its window behaviour. Returns true when
     he is there (at it, or beside its window). */
  function goToSpot(c, spot, mode) {
    if (spot.post) {
      // A post is claimed (others pick another) and kept while he holds it.
      var f = c.rt.f;
      if (f.coverX[c.i] !== spot.x || f.coverZ[c.i] !== spot.z || c.rt.i.coverKind[c.i] !== 2)
        commitSpot(c, spot);
      else f.coverSetAt[c.i] = c.t;
      if (postBlind(c, spot)) {
        // Released: the next think picks a post (or other cover) that sees.
        f.coverSetAt[c.i] = 0;
        c.rt.i.coverKind[c.i] = 0;
        c.rt.hold(c.i);
        return false;
      }
      if (windowSideStep(c, spot)) return true;
    }
    if (dist(c.x, c.z, spot.x, spot.z) > spotReach(spot)) {
      moveTo(c, spot.x, spot.z, mode);
      return false;
    }
    c.rt.hold(c.i);
    return true;
  }
  /* In contact, out in the open: the nearest real cover, however far. The
     search widens 30 m, 60 m, 100 m until it finds some, ranked by how soon
     he can be in it. Cached a second per man; the run is made in sprints
     (see moveTo), so distance costs breath, not a refusal. */
  var SEEK_RADII = [30, 60, 100];
  function seekCover(c) {
    if (c._seek !== undefined) return c._seek;
    var rt = c.rt,
      i = c.i,
      cache = rt.seekCache || (rt.seekCache = []),
      e = cache[i];
    if (e && c.t - e.t < 1 && dist(c.x, c.z, e.x, e.z) < 2 && !(e.spot && spotTaken(c, e.spot.x, e.spot.z))) {
      c._seek = e.spot;
      return e.spot;
    }
    var d = orderDir(c.order || c.task),
      tx = c.threat ? c.threat.x : c.x + d.x * 20,
      tz = c.threat ? c.threat.z : c.z + d.z * 20,
      spot = null,
      rc = c.task && c.task.roleCode,
      // On the attack (bounding, advancing, supporting a bound) he holds
      // the ground he has: cover behind him is the last resort.
      pressing = rc === TASK.bound || rc === TASK.advance || rc === TASK.support ? 0.5 : 0;
    if (pressing && c.hp < 50) pressing = 0.15; // badly hurt: get out first
    var fallback = null; // trenchAhead: a trench place behind him, taken only if nothing else is found
    for (var k = 0; k < SEEK_RADII.length && !spot; k++) {
      rt.stats.coverQueries++;
      var res = rt.adapter.cover
        ? rt.adapter.cover(rt.ext[i], tx, tz, SEEK_RADII[k], d.x, d.z, { near: true, back: pressing })
        : null;
      recordCoverWork(rt, res);
      withoutEnemyHouses(c, res);
      if (res && res.spots.length) {
        if (rt.flags.trenchAhead) {
          for (var q = 0; q < res.spots.length && !spot; q++)
            if (!trenchBehind(c, res.spots[q])) spot = res.spots[q];
          if (!spot && !fallback) fallback = res.spots[0];
        } else spot = res.spots[0];
      }
    }
    if (!spot && fallback) spot = fallback;
    cache[i] = { t: c.t, x: c.x, z: c.z, spot: spot };
    c._seek = spot;
    return spot;
  }
  /* pressOn: a man on the attack (advancing, bounding, supporting a bound)
     who is not under fire does not run back to cover: is this spot more
     than 3 m behind him along his task's direction? (Under fire, or badly
     hurt, any cover will do.) */
  function coverBehind(c, spot) {
    if (!spot || c.rt.flags.pressOn === false || c.underFire || c.hp < 50 || !c.task || !remoteThreat(c))
      return false;
    var rc = c.task.roleCode;
    if (rc !== TASK.bound && rc !== TASK.advance && rc !== TASK.support && rc !== TASK.withdraw) return false;
    /* A task's direction is the squad's line of attack, a withdrawal's as
       well: withdrawing, the same rule the other way, no cover more than
       3 m back toward the enemy. */
    var d = orderDir(c.task),
      ahead = (spot.x - c.x) * d.x + (spot.z - c.z) * d.z;
    return rc === TASK.withdraw ? ahead > 3 : ahead < -3;
  }
  /* dropNotBack: seen but not under fire, on the attack (advancing,
     bounding, supporting a bound) and not badly hurt, with the cover he
     would take more than 3 m behind him along his task's direction: he
     gets down where he is, prone, and fights from there. Running back,
     then forward again with the next bound, was the to and fro at the
     start of every contact. Under fire, any cover will do, as before. */
  function dropHere(c, spot) {
    if (!spot || c.rt.flags.dropNotBack === false || c.underFire || c.hp < 50 || !c.task) return false;
    var rc = c.task.roleCode;
    // trackBack: back over the ground he made in the last few seconds, on any task but a withdrawal.
    if (rc !== TASK.withdraw && rc !== TASK.clear && undoesGround(c, spot)) return true;
    if (rc !== TASK.bound && rc !== TASK.advance && rc !== TASK.support) return false;
    var d = orderDir(c.task);
    if ((spot.x - c.x) * d.x + (spot.z - c.z) * d.z < -3) return true;
    return wayBehind(c, spot);
  }
  /* wayBack: at a far threat, a spot more than 3 m back along the way he is actually going: toward the
     next point of his planned path, or straight to his task's place when he has none. Only for a man down
     in a trench, where getting down where he is is real cover: in the open it left men lying exposed, and
     under the fire that followed they broke and crawled back to the cover they had passed (defense seed 42:
     breaks 122 -> 226). */
  function wayBehind(c, spot) {
    var rt = c.rt;
    if (!rt.flags.wayBack || !remoteThreat(c) || !c.task) return false;
    if (!rt.adapter.inTrench || !rt.adapter.inTrench(rt.ext[c.i])) return false;
    return alongWay(c, spot) < -3;
  }
  /* How far a spot is ahead of him (negative: behind) along the way he is actually going: toward the next point
     of his planned path, or straight to his task's place. 0 when he has nowhere to go. */
  function alongWay(c, spot) {
    var rt = c.rt,
      w = rt.adapter.wayAhead ? rt.adapter.wayAhead(rt.ext[c.i]) : null;
    if (!w || dist(c.x, c.z, w.x, w.z) < 2) w = c.task ? { x: c.task.x, z: c.task.z } : null;
    var wl = w ? dist(c.x, c.z, w.x, w.z) : 0;
    if (wl < 2) return 0;
    return ((spot.x - c.x) * (w.x - c.x) + (spot.z - c.z) * (w.z - c.z)) / wl;
  }
  /* trenchAhead: on the attack at a far threat and not under fire, a man out of a trench does not run back into
     one behind him for cover: a place in a trench more than 3 m back along his way is passed over for cover
     ahead or beside him. Only when the search finds nothing else does he take it. (Fresh men just out of a
     trench dashed back into it at first contact, then had to climb out again: defense seed 7.) */
  function trenchBehind(c, sp) {
    var rt = c.rt;
    if (!rt.flags.trenchAhead || sp.type !== 'trench' || c.underFire || !c.task || !remoteThreat(c))
      return false;
    var rc = c.task.roleCode;
    if (rc !== TASK.bound && rc !== TASK.advance && rc !== TASK.support) return false;
    if (rt.adapter.inTrench && rt.adapter.inTrench(rt.ext[c.i])) return false;
    return alongWay(c, sp) < -3;
  }
  /* trackBack: where he has been. Each think keeps his position once a
     second for 8 s (rt.trail). A spot undoes his ground when he has made
     more than 4 m in the last 4-8 s and the spot is nearer where he was
     then than he is now by more than 3 m. The task direction alone missed
     the to and fro of a man walking back to his support place and then
     dashing forward to cover, or of a scout. */
  function noteTrail(c) {
    if (c.rt.flags.trackBack === false || c.rt.flags.dropNotBack === false) return;
    var tr = c.rt.trail || (c.rt.trail = []),
      list = tr[c.i] || (tr[c.i] = []);
    if (!list.length || c.t - list[list.length - 1].t >= 1) list.push({ t: c.t, x: c.x, z: c.z });
    while (list.length && c.t - list[0].t > 8.5) list.shift();
  }
  function undoesGround(c, spot) {
    if (c.rt.flags.trackBack === false || !c.rt.trail) return false;
    var list = c.rt.trail[c.i];
    if (!list || !list.length) return false;
    var p = list[0];
    if (c.t - p.t < 4) return false;
    var made = dist(c.x, c.z, p.x, p.z);
    if (!(made > 4)) return false;
    if (dist(spot.x, spot.z, p.x, p.z) < made - 3) return true;
    /* trackBackAside (Ivan's AI audit, #905 7815443828): a spot level with where he was but off to one side
       is as much going back. More than 3 m back along his own track, and the run to it turns him more than
       ~114 deg from the way he came: he dashed 8-14 m back over the 7-12 m he had just made (countryside 1
       and 11, duel), which the distance from his old place alone did not see. */
    if (c.rt.flags.trackBackAside === false) return false;
    var ux = (c.x - p.x) / made,
      uz = (c.z - p.z) / made,
      rx = spot.x - c.x,
      rz = spot.z - c.z,
      along = rx * ux + rz * uz,
      run = Math.hypot(rx, rz);
    return along < -3 && along < -0.4 * run;
  }
  /* pressOn: the enemy he is in contact with cannot hit him from where he
     is believed to be: heard or told of, an old sighting, or seen beyond
     110 m. A man he sees within 110 m sends him to cover as before. */
  function remoteThreat(c) {
    var th = c.threat;
    return !th || th.src !== 0 || c.t - th.seen > 3 || th.d > 110;
  }
  /* Out of contact he only moves to cover he can reach handily (24 m).
     In contact he goes to the nearest cover at any distance. */
  function pickCover(c) {
    if (c.contact && c.threat) return seekCover(c);
    var cov = coverFor(c),
      maxD = 24,
      best = null,
      bs = -Infinity;
    for (var k = 0; k < cov.spots.length; k++) {
      var sp = cov.spots[k],
        dd = dist(c.x, c.z, sp.x, sp.z);
      if (dd > maxD) continue;
      var sc = (sp.score || 0) - dd * 0.035;
      if (sc > bs) {
        bs = sc;
        best = sp;
      }
    }
    return best;
  }
  function enRoute(c) {
    var f = c.rt.f,
      i = c.i;
    return (
      f.coverSetAt[i] > 0 &&
      c.t - f.coverSetAt[i] < 6 &&
      dist(c.x, c.z, f.coverX[i], f.coverZ[i]) > (c.rt.i.coverKind[i] === 2 ? 3.2 : 1.3) &&
      c.rt.actionName[i] === 'cover'
    );
  }

  /* Arrival starts a dwell: he stays, fires and recovers before the next hop. */
  function arriveDwell(c, min, spread) {
    var f = c.rt.f,
      i = c.i;
    if (f.coverHoldFor[i] !== f.coverSetAt[i]) {
      f.coverHoldFor[i] = f.coverSetAt[i];
      f.coverHoldUntil[i] = c.t + min + c.rt.rng.range(0, spread);
    }
    return f.coverHoldUntil[i] > c.t;
  }
  function holdingSpot(c) {
    var f = c.rt.f,
      i = c.i;
    return (
      f.coverSetAt[i] > 0 &&
      f.coverHoldFor[i] === f.coverSetAt[i] &&
      f.coverHoldUntil[i] > c.t &&
      dist(c.x, c.z, f.coverX[i], f.coverZ[i]) < (c.rt.i.coverKind[i] === 2 ? 3.2 : 1.8)
    );
  }

  function coverToward(c, tx, tz) {
    var held = heldSpot(c);
    // Where he dropped (dropNotBack) is no place to bound to or from.
    if (held && held.drop) held = null;
    /* towardHeld: a spot he holds is his next hop only if it is on his way,
       or he is at it: it brings him 2 m nearer the goal, plus a quarter of
       the way to it (a spot far off to one side gains little and, judged
       on the gain alone, was in and out of "on his way" as he moved). The
       spot he started the battle in, held for 10 s, sent a whole bound the
       wrong way: 28 m back to it, then forward again. */
    if (held && c.rt.flags.towardHeld !== false) {
      var hd = dist(c.x, c.z, held.x, held.z);
      if (hd > 1.3 && dist(held.x, held.z, tx, tz) > dist(c.x, c.z, tx, tz) - 2 - 0.25 * hd) held = null;
    }
    if (held) {
      if (dist(c.x, c.z, held.x, held.z) > 1.3) return held;
      if (arriveDwell(c, 1.2, 1.8)) return held;
    }
    var cov = coverFor(c);
    if (!cov.spots.length) return null;
    var current = dist(c.x, c.z, tx, tz),
      best = null,
      bestScore = -Infinity;
    for (var k = 0; k < cov.spots.length; k++) {
      var s = cov.spots[k];
      var travel = dist(c.x, c.z, s.x, s.z);
      if (travel < 3) continue;
      var remaining = dist(s.x, s.z, tx, tz);
      if (remaining > current - 2) continue;
      // towardHeld: a new hop must pass the same test as the spot he holds.
      if (
        c.rt.flags.towardHeld !== false &&
        c.rt.flags.hopTest !== false &&
        remaining > current - 2 - 0.25 * travel
      )
        continue;
      var score = current - remaining - travel * 0.1 + (s.score || 0) * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    if (best) commitSpot(c, best);
    return best;
  }

  function useCoverStance(c, spot) {
    if (!spot) return;
    c.rt.i.desiredStance[c.i] = spot.stance === 'prone' ? 2 : spot.stance === 'crouch' ? 1 : 0;
  }

  /* Corner check: walking toward a wall end, building corner or door he cannot
     see past, he stops short, turns to look round it, then carries on. Each
     corner is checked once per approach. Returns true while he is checking. */
  /* Corners are taken one man at a time. Each side keeps a queue per corner:
     the first man stops 3 m short and looks; the rest wait behind him at
     4.5 m intervals along their approach. When he has looked he goes round
     and the next man moves up after a 2 s gap. A man who leaves the queue
     (contact, new orders, death) stops holding it up within 3 s. */
  var CORNER_GAP = 1.6, // s after the man ahead goes round (~4 m at a walk)
    CORNER_STALE = 3, // s without him tending his place in the queue
    CORNER_SPACING = 4.5; // m between waiting men
  function cornerQueue(rt, side, id) {
    var all = rt.cornerQ || (rt.cornerQ = Object.create(null)),
      key = side + ':' + id;
    return all[key] || (all[key] = []);
  }
  function pruneQueue(rt, q, t) {
    for (var k = q.length - 1; k >= 0; k--) {
      var e = q[k];
      if (e.release != null ? t >= e.release : !rt.i.alive[e.i] || t - e.seen > CORNER_STALE) q.splice(k, 1);
    }
  }
  function cornerCheck(c, gx, gz) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      i = c.i;
    if (c.contact) return false;
    if (I.cornerId[i] >= 0) {
      var q = cornerQueue(rt, I.side[i], I.cornerId[i]);
      pruneQueue(rt, q, c.t);
      var pos = -1;
      for (var k = 0; k < q.length; k++) if (q[k].i === i) pos = k;
      if (pos < 0) {
        q.push({ i: i, seen: c.t, head: -1 });
        pos = q.length - 1;
      }
      var me = q[pos];
      me.seen = c.t;
      I.desiredStance[i] = 1;
      if (pos > 0) {
        // Waiting his turn: back along his approach, spaced, eyes on the corner.
        var cx = f.cornerX[i],
          cz = f.cornerZ[i],
          ux = f.coverX[i] - cx,
          uz = f.coverZ[i] - cz,
          ul = Math.sqrt(ux * ux + uz * uz) || 1,
          back = 3 + CORNER_SPACING * pos,
          wx = cx + (ux / ul) * back,
          wz = cz + (uz / ul) * back;
        /* cornerWait: walking back to his place, then forward again as the
           queue moved up, was the to and fro at corners. A man already
           nearer the corner than his place waits where he is, unless he is
           inside 4.5 m of it (the first man's stop point is 3 m) or within
           3 m of a man ahead of him in the queue: then he steps back 3 m
           along his approach, no farther than his place. */
        var dc = dist(c.x, c.z, cx, cz);
        if (rt.flags.cornerWait !== false && dc < back + 1.2) {
          var crowd = dc < 4.5;
          for (var qa = 0; qa < pos && !crowd; qa++) crowd = dist(c.x, c.z, f.x[q[qa].i], f.z[q[qa].i]) < 3;
          var wd = Math.min(back, Math.max(dc, 4.5) + 3);
          if (crowd) moveTo(c, cx + (ux / ul) * wd, cz + (uz / ul) * wd, 'walk');
          else rt.hold(i);
        } else if (dist(c.x, c.z, wx, wz) > 1.2) moveTo(c, wx, wz, 'walk');
        else rt.hold(i);
        lookAt(c, cx, cz, 0.8);
        return true;
      }
      if (me.head < 0) {
        // His turn: time to reach the stop point, then a look round: 1.5 s
        // for the first man, 0.8 s for men following one who just cleared it.
        me.head = c.t;
        var look = q.clearedAt != null && c.t - q.clearedAt < 20 ? 0.8 : 1.5;
        f.cornerUntil[i] = c.t + dist(c.x, c.z, f.coverX[i], f.coverZ[i]) / 2.2 + look;
      }
      if (c.t < f.cornerUntil[i]) {
        if (dist(c.x, c.z, f.coverX[i], f.coverZ[i]) > 1.2 && f.cornerUntil[i] - c.t > 1.5)
          moveTo(c, f.coverX[i], f.coverZ[i], 'walk');
        else rt.hold(i);
        lookAt(c, f.cornerX[i], f.cornerZ[i], 0.6);
        return true;
      }
      me.release = c.t + CORNER_GAP; // he goes round; the next man waits a moment
      q.clearedAt = c.t;
      I.cornerCleared[i] = I.cornerId[i];
      I.cornerId[i] = -1;
      f.coverSetAt[i] = 0; // the stop point was never cover; do not return to it
    }
    var cn = rt.adapter.corner ? rt.adapter.corner(rt.ext[i], gx, gz) : null;
    if (!cn || cn.id === I.cornerCleared[i]) return false;
    I.cornerId[i] = cn.id;
    f.cornerX[i] = cn.x;
    f.cornerZ[i] = cn.z;
    f.coverX[i] = cn.stopX;
    f.coverZ[i] = cn.stopZ;
    f.coverSetAt[i] = c.t;
    f.coverSince[i] = c.t;
    I.coverStanceTarget[i] = 1;
    I.coverKind[i] = 1;
    if (rt.metrics) rt.metrics.cornerChecks = (rt.metrics.cornerChecks || 0) + 1;
    return cornerCheck(c, gx, gz);
  }
  /* Where he looks when nothing is shooting at him: a corner, his sector. */
  function lookAt(c, x, z, hold, keep) {
    var f = c.rt.f;
    if (!keep) {
      f.lookX[c.i] = x;
      f.lookZ[c.i] = z;
    }
    f.lookUntil[c.i] = c.t + (hold || 0.6);
  }
  function watchSector(c) {
    var tk = c.task,
      f = c.rt.f;
    /* An enemy seen or heard in the last 45 s: he watches where it was, not
       his sector. A man who fired at a target that ducked keeps his rifle
       on the spot it went down. */
    if (f.lastEnemyAt[c.i] > 0 && c.t - f.lastEnemyAt[c.i] < 45) {
      lookAt(c, f.lastEnemyX[c.i], f.lastEnemyZ[c.i], 1.2);
      return;
    }
    // Told where to look (the squad heard fire over there): look there.
    if (tk && tk.lookX != null) {
      lookAt(c, tk.lookX, tk.lookZ, 1.2);
      return;
    }
    if (!tk) return;
    var d = orderDir(tk),
      off = (c.i % 3) - 1, // left, ahead, right: the team covers an arc
      ang = Math.atan2(d.x, d.z) + off * 0.6;
    lookAt(c, c.x + Math.sin(ang) * 30, c.z + Math.cos(ang) * 30, 1.2);
  }

  /* Every sprint goes through here. A man sprints until he is blown, then
     drops flat and gets his breath back before the next leg: up, run, down,
     breathe, up again. Hysteresis keeps him down until he is 70% recovered.
     Out of contact a blown man walks instead. */
  var WINDED = 0.08,
    RECOVERED = 0.7;
  /* Into a house his side has not looked into (windowPosts): in by the
     nearest door first, then a look round the room from just inside it
     (1 s: the room is one open space, so anyone in it is seen), and only
     then on to the window or wall he was going to. Checked once, a house
     stays checked for his side for 2 minutes. A house the enemy is
     believed to hold is not walked into at all (withoutEnemyHouses): it is
     cleared (the clear task, which stacks, frags and enters). */
  var HOUSE_LOOK = 1.0,
    HOUSE_CHECKED = 120;
  function houseKey(c, B) {
    return c.rt.i.side[c.i] + ':' + B.id;
  }
  function markChecked(c, B) {
    var ch = c.rt.housesChecked || (c.rt.housesChecked = Object.create(null));
    ch[houseKey(c, B)] = c.t;
  }
  function houseEntry(c, x, z) {
    var rt = c.rt,
      i = c.i;
    if (!rt.flags.windowPosts || !rt.adapter.houseAt) return null;
    var name = rt.actionName[i];
    if ((c.task && c.task.roleCode === TASK.clear) || name === 'grenade' || name === 'clear') return null;
    var B = rt.adapter.houseAt(x, z);
    if (!B) return null;
    var ch = rt.housesChecked || (rt.housesChecked = Object.create(null)),
      at = ch[houseKey(c, B)];
    if (at != null && c.t - at < HOUSE_CHECKED) return null;
    var looks = rt.houseLook || (rt.houseLook = []),
      L = looks[i];
    if (insideB(B, c.x, c.z, 0.6)) {
      if (!L || L.bld !== B.id) {
        L = looks[i] = { bld: B.id, until: c.t + HOUSE_LOOK };
        rt.trace(i, 'house', 'checking');
      }
      if (c.t < L.until) {
        // Across the room, the corner farthest from him.
        var l = bLocal(B, c.x, c.z);
        var far = bWorld(B, l.x > 0 ? -B.hw + 1.4 : B.hw - 1.4, l.z > 0 ? -B.hd + 1.4 : B.hd - 1.4);
        lookAt(c, far.x, far.z, 0.6);
        return 'look';
      }
      looks[i] = null;
      markChecked(c, B);
      rt.trace(i, 'house', 'checked');
      return null;
    }
    var best = null,
      bd = Infinity;
    for (var k = 0; k < B.doors.length; k++) {
      var d = B.doors[k],
        dd = dist(c.x, c.z, d.ox, d.oz);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    return best ? { x: best.ix, z: best.iz } : null;
  }
  function moveTo(c, x, z, mode) {
    var I = c.rt.i,
      i = c.i;
    /* arrivedHold: a move to where he already stands, inside the world's
       arrival radius (0.2 m at a post indoors, 0.9 m out of doors), is a
       hold. The world had stopped him there anyway; the move intent kept
       on the spot left a sprint intent on a man lying in his cover (no
       fire while sprinting) and read as a man still under way. */
    if (c.rt.flags.arrivedHold !== false) {
      var here = dist(c.x, c.z, x, z);
      if (
        here < 0.9 &&
        (here < 0.2 || !c.rt.flags.windowPosts || !c.rt.adapter.houseAt || !c.rt.adapter.houseAt(x, z))
      ) {
        c.rt.hold(i);
        return;
      }
    }
    /* nadeWait: outside the 13 m of a grenade he knows is about to go off,
       he does not set off on a way that crosses it: he waits for the burst.
       Going for it, the grenade action turning him away from it, and going
       for it again, was the to and fro at doors a squad had fragged. */
    var f0 = c.rt.f;
    if (
      c.rt.flags.nadeWait !== false &&
      f0.grenBlowAt[i] > c.t &&
      dist(c.x, c.z, f0.grenX[i], f0.grenZ[i]) >= 13 &&
      segmentPointDistance(c.x, c.z, x, z, f0.grenX[i], f0.grenZ[i]) < 13
    ) {
      c.rt.hold(i);
      return;
    }
    var entry = houseEntry(c, x, z);
    if (entry === 'look') {
      c.rt.hold(i);
      return;
    }
    if (entry) {
      x = entry.x;
      z = entry.z;
    }
    if (mode === 'dash') {
      var s = c.rt.f.stamina[i];
      if (I.winded[i] && s >= RECOVERED) I.winded[i] = 0;
      else if (!I.winded[i] && s < WINDED) I.winded[i] = 1;
      if (I.winded[i]) {
        if (c.contact) {
          I.desiredStance[i] = 2;
          c.rt.hold(i);
          return;
        }
        mode = 'walk';
      }
    }
    c.rt.move(i, x, z, mode);
  }

  /* ---- soldier table ---- */

  var soldier = [
    {
      id: 'idle',
      min: 0.6,
      score: function () {
        return 0.08;
      },
      run: function (c) {
        c.rt.hold(c.i);
      }
    },
    {
      /* "Grenade!" A live grenade he has noticed within 13 m. If he can get
         clear before it goes (sprint speed, plus half a second to start) and
         has the breath, he runs straight away from it. Otherwise, or behind a
         wall or in a hole, he goes flat: prone takes about half the
         fragments. Outranks everything; it lasts seconds. */
      id: 'grenade',
      min: 0.3,
      hard: true,
      urgent: true,
      when: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i;
        if (f.grenBlowAt[i] <= c.t) return false;
        if (dist(c.x, c.z, f.grenX[i], f.grenZ[i]) < 13) return true;
        /* routeShout: a grenade he knows only from the shout, his way
           crossing it from farther off, does not take him from what he is
           doing: moveTo (nadeWait) holds that way until the burst. Taking
           him cost the owner of his move and a fresh start after the burst
           (#905 7671429911, 7671540334). */
        if (I.grenRoute[i]) return false;
        if (!I.move[i]) return false;
        var gx = f.intentX[i],
          gz = f.intentZ[i],
          accepted = rt.goalResults[i];
        if (accepted && accepted.status === 'accepted') {
          gx = accepted.x;
          gz = accepted.z;
        }
        /* The warning interrupts before his old bound or entry route crosses
           the burst zone, rather than waiting for his body to enter it. */
        return segmentPointDistance(c.x, c.z, gx, gz, f.grenX[i], f.grenZ[i]) < 13;
      },
      valid: function (c) {
        return c.rt.f.grenBlowAt[c.i] > c.t;
      },
      score: function () {
        return 2;
      },
      why: function () {
        return 'grenade';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i,
          gx = f.grenX[i],
          gz = f.grenZ[i],
          d = dist(c.x, c.z, gx, gz),
          left = f.grenBlowAt[i] - c.t,
          shield = rt.adapter.blastShield ? rt.adapter.blastShield(rt.ext[i], gx, gz) : 1,
          need = (13.5 - d) / 4.7 + 0.5;
        I.desiredStance[i] = 2;
        // (From phosphorus he runs, hole or no hole: it burns whoever stays.)
        if ((shield <= 0.4 && !I.grenBurns[i]) || left < need || f.stamina[i] < 0.25 || I.winded[i]) {
          rt.hold(i);
          return;
        }
        var ax = c.x - gx,
          az = c.z - gz,
          al = Math.sqrt(ax * ax + az * az) || 1,
          escape = {
            x: clamp(gx + (ax / al) * 15, 4, (rt.mapSize || 500) - 4),
            z: clamp(gz + (az / al) * 15, 4, (rt.mapSize || 500) - 4)
          };
        /* Friendly grenades are announced before landing, so the world can
           give this action a directly reachable point. Enemy-grenade reaction
           keeps its prior behavior and therefore its measured lethality. */
        if (I.grenFriendly[i] && rt.adapter.grenadeEscape)
          escape = rt.adapter.grenadeEscape(rt.ext[i], gx, gz);
        if (!escape) {
          rt.hold(i);
          return;
        }
        I.desiredStance[i] = 0;
        rt.move(i, escape.x, escape.z, 'dash');
      }
    },
    {
      id: 'break',
      min: 2.5,
      hard: true,
      when: function (c) {
        // Hysteresis: once he has gone to ground he stays down until he is
        // properly calmer, so he does not pop up and break again at once.
        var already = c.rt.actionName[c.i] === 'break';
        /* A medic is the man who goes forward when everyone else gets down:
           he breaks only near the end of his nerve. */
        var limit = c.role === ROLE.medic ? 0.97 : c.doctrine.breakStress;
        /* medicNerve: with a man down within 25 m, fear does not stop him;
           he goes to the man (the treat action takes cover on the way when
           both of them are under heavy fire). Only his own bad wound does. */
        if (
          c.role === ROLE.medic &&
          c.rt.flags.medicNerve &&
          c.casualty &&
          c.casualty.downed &&
          c.casualty.d <= 25
        )
          return c.hp < c.doctrine.breakHp;
        return c.stress > (already ? 0.6 : limit) || c.hp < c.doctrine.breakHp;
      },
      score: function (c) {
        return 1.4 + c.stress * 0.3;
      },
      why: function (c) {
        return c.hp < 18 ? 'wounded' : 'nerve';
      },
      run: function (c) {
        var f = c.rt.f;
        /* clearNerve: he broke off clearing this house; he does not go back
           in until he is calm (clear action). */
        if (c.rt.flags.clearNerve && c.task && c.task.roleCode === TASK.clear && c.task.bld != null)
          c.rt.i.brokeOff[c.i] = c.task.bld;
        /* breakDrop: his nerve goes and he hits the dirt where he is, for a
           second and a half, before he crawls or runs anywhere. (Going
           straight on from a dash forward into a crawl back was the to and
           fro of men breaking under fire.) */
        if (
          c.rt.flags.breakDrop !== false &&
          c.t - f.actionStart[c.i] < 1.5 &&
          (!c.isolated || c.rt.flags.isolatedDrop !== false)
        ) {
          c.rt.i.desiredStance[c.i] = 2;
          c.rt.hold(c.i);
          return;
        }
        /* A frightened man goes to ground: the nearest cover that is no closer
           to the enemy, prone. Only with no cover near does he crawl back. */
        var held = heldSpot(c);
        if (held && dist(c.x, c.z, held.x, held.z) < 1.4) {
          keepSpot(c);
          c.rt.i.desiredStance[c.i] = 2;
          c.rt.hold(c.i);
          return;
        }
        if (held && breakAround(c, held)) held = null;
        if (!held && c.threat) {
          var cov = coverFor(c);
          for (var k = 0; k < cov.spots.length; k++) {
            var sp = cov.spots[k];
            if (dist(c.x, c.z, sp.x, sp.z) > 22) continue;
            if (dist(sp.x, sp.z, c.threat.x, c.threat.z) < c.threatDist - 3) continue;
            if (breakAround(c, sp)) continue;
            held = { x: sp.x, z: sp.z, stance: 'prone', type: sp.type };
            commitSpot(c, held);
            break;
          }
        }
        if (held && dist(c.x, c.z, held.x, held.z) < 25) {
          keepSpot(c);
          c.rt.i.desiredStance[c.i] = 2;
          moveTo(c, held.x, held.z, dist(c.x, c.z, held.x, held.z) > 6 ? 'dash' : 'crawl');
          return;
        }
        if (c.threat && !c.isolated) {
          /* No cover in reach: down where he is, crawling slowly away to a
             point 6 m back that he keeps (a fresh point every think, from a
             wavering sense of where the fire is, had him crawl back and
             forth on the spot). */
          var held0 = heldSpot(c);
          if (held0 && breakAround(c, held0)) held0 = null;
          if (held0 && dist(c.x, c.z, held0.x, held0.z) > 1) {
            c.rt.i.desiredStance[c.i] = 2;
            moveTo(c, held0.x, held0.z, 'crawl');
            return;
          }
          var ax = c.x - c.threat.x,
            az = c.z - c.threat.z,
            ad = Math.sqrt(ax * ax + az * az) || 1,
            S = (c.rt.mapSize || 500) - 6;
          /* goToGround: with no cover in reach and no spot of his own, he
             goes prone where he is and holds. The point 6 m back he used to
             crawl to lay in the open: once he was calm, cover dropped it as
             no cover and dashed him the other way (#905 7674285107). Calm,
             cover takes him to real cover from where he lies. */
          if (!held0 && c.rt.flags.goToGround !== false) {
            c.rt.i.desiredStance[c.i] = 2;
            c.rt.hold(c.i);
            return;
          }
          if (!held0) {
            commitSpot(c, {
              x: clamp(c.x + (ax / ad) * 6, 6, S),
              z: clamp(c.z + (az / ad) * 6, 6, S),
              stance: 'prone'
            });
            c.rt.i.desiredStance[c.i] = 2;
            moveTo(c, f.coverX[c.i], f.coverZ[c.i], 'crawl');
            return;
          }
          c.rt.i.desiredStance[c.i] = 2;
          c.rt.hold(c.i);
          return;
        }
        var x = f.safeX[c.i],
          z = f.safeZ[c.i];
        /* The safe point only helps if it is farther from the threat than he is.
           Otherwise he runs clear along a retreat point he commits to, instead of
           flipping between "run home" and "run away" every think. */
        if (c.threat && dist(x, z, c.threat.x, c.threat.z) < c.threatDist + 6) {
          var held = heldSpot(c);
          if (held && dist(c.x, c.z, held.x, held.z) > 2) {
            x = held.x;
            z = held.z;
          } else {
            var rx = c.x - c.threat.x,
              rz = c.z - c.threat.z,
              rd = Math.sqrt(rx * rx + rz * rz) || 1;
            x = clamp(c.x + (rx / rd) * 40, 6, (c.rt.mapSize || 500) - 6);
            z = clamp(c.z + (rz / rd) * 40, 6, (c.rt.mapSize || 500) - 6);
            commitSpot(c, { x: x, z: z, stance: 'stand' });
          }
        }
        moveTo(c, x, z, 'dash');
      }
    },
    {
      /* panic (Ivan, 2026-12-13, via Kit 7684447085): pinned under fire. He
         has been trying to get somewhere for PANIC_AFTER, two bolt cycles,
         and is not a metre on from where he was then, while rounds come in
         (pinned). Not a break: his nerve holds and he stays in
         the fight. He swears out loud, once a spell: men of both sides
         within a shout's range hear him (rt.noise: a friend's voice to his
         own side, a heard track on him to the enemy). He hits the dirt for
         PANIC_DROP, as breakDrop, then scrambles flat to the nearest cover
         he can reach in a short dash (PANIC_REACH) that is no closer to the
         enemy (break's rule). The spot is his (commitSpot), so cover and
         engage keep it once the spell is over: he recovers there, in
         place. Already sheltered, or no cover in reach: flat where he is.
         Only the drop is a hard commitment, so his nerve going (break)
         still takes him after it; a new spell needs a fresh PANIC_AFTER
         pinned under fire. */
      id: 'panic',
      min: PANIC_DROP,
      hard: true,
      when: function (c) {
        var rt = c.rt;
        if (rt.flags.panic === false) return false;
        if (rt.actionName[c.i] === 'panic') return c.t - rt.f.actionStart[c.i] < PANIC_SPELL;
        if (!c.underFire || !pinned(c, PANIC_AFTER)) return false;
        // medicNerve: a medic going to a man down within 25 m does not stop for fear (as break).
        return !(
          c.role === ROLE.medic &&
          rt.flags.medicNerve &&
          c.casualty &&
          c.casualty.downed &&
          c.casualty.d <= 25
        );
      },
      score: function () {
        return 1.3;
      },
      why: function () {
        return 'pinned';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i,
          plans = rt.panicPlan || (rt.panicPlan = []),
          plan = plans[i];
        if (!plan || plan.t !== f.actionStart[i]) {
          // The spell begins: the shout.
          if (f.panicAt[i] > 0 && f.actionStart[i] - f.panicAt[i] < 30) rt.metrics.panicRepeats++;
          f.panicAt[i] = c.t;
          rt.metrics.panics++;
          rt.noise(c.x, c.z, I.side[i], PANIC_VOICE, true);
          plan = plans[i] = { t: f.actionStart[i], spot: null, chosen: false };
        }
        I.desiredStance[i] = 2;
        if (c.t - f.actionStart[i] < PANIC_DROP) {
          rt.hold(i);
          return;
        }
        if (!plan.chosen) {
          plan.chosen = true;
          var cov = coverFor(c),
            best = null,
            bd = PANIC_REACH;
          for (var k = 0; !cov.sheltered && c.threat && k < cov.spots.length; k++) {
            var sp = cov.spots[k],
              d = dist(c.x, c.z, sp.x, sp.z);
            if (d > bd) continue;
            if (dist(sp.x, sp.z, c.threat.x, c.threat.z) < c.threatDist - 3) continue;
            if (spotTaken(c, sp.x, sp.z)) continue;
            best = sp;
            bd = d;
          }
          if (best) {
            plan.spot = { x: best.x, z: best.z, stance: 'prone', type: best.type };
            commitSpot(c, plan.spot);
            rt.metrics.panicCover++;
          } else rt.metrics.panicGround++;
        }
        var to = plan.spot;
        if (to && dist(c.x, c.z, to.x, to.z) > 1.3) {
          keepSpot(c);
          moveTo(c, to.x, to.z, dist(c.x, c.z, to.x, to.z) > 6 ? 'dash' : 'crawl');
          return;
        }
        if (to) keepSpot(c);
        rt.hold(i);
      }
    },
    {
      id: 'fallback',
      min: 1.4,
      hard: true,
      when: function (c) {
        return c.isolated || c.sawWithdraw || (c.task && c.task.roleCode === TASK.withdraw);
      },
      score: function (c) {
        // retreatSmoke: he runs while the smoke stands, and looks for cover after it. A medic stays with a man down.
        if (c.task && c.task.smokeDash > c.t && !(c.role === ROLE.medic && c.casualty && c.casualty.downed))
          return 1.6;
        return c.task && c.task.roleCode === TASK.withdraw ? 1.12 : 1.05;
      },
      why: function (c) {
        return c.isolated
          ? 'cut-off'
          : c.task && c.task.roleCode === TASK.withdraw
            ? 'squad-withdraw'
            : 'saw-withdrawal';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f;
        var x = f.safeX[c.i],
          z = f.safeZ[c.i];
        if (rt.flags.mutualSupport && c.task?.rearDash && c.task.roleCode === TASK.withdraw) {
          const dash = c.task.rearDash,
            points = dash.points.slice();
          if (c.threat) points.push({ x: c.threat.x, z: c.threat.z });
          const end = { x: c.task.rallyX, z: c.task.rallyZ };
          // The runner rechecks his own sight lines on delivery and in motion.
          if (
            c.underFire ||
            c.t >= dash.until ||
            rt.adapter.rearShelter(c.x, c.z, points) ||
            !rt.adapter.screened(c.x, c.z, points[0].x, points[0].z) ||
            !rt.adapter.screenLeg(rt.ext[c.i], c.x, c.z, end, points)
          )
            rt.hold(c.i);
          else moveTo(c, end.x, end.z, 'dash');
          return;
        }
        if (c.task && c.task.smokeDash > c.t && dist(c.x, c.z, c.task.rallyX, c.task.rallyZ) >= 4) {
          moveTo(c, c.task.rallyX, c.task.rallyZ, 'dash');
          return;
        }
        if (dist(c.x, c.z, x, z) < 4) {
          rt.i.isolated[c.i] = 0;
          rt.i.sawWithdraw[c.i] = 0;
          rt.hold(c.i);
          return;
        }
        if (c.contact) {
          /* Under fire he withdraws by bounds, cover to cover, each one
             nearer the rally point: a short rest in each, then the next.
             (He used to dash for the best cover near him, which was often
             not on the way back, and repeat that forever.) */
          var fb = coverToward(c, x, z);
          // Only cover that lies on the way back (within 50 degrees of it);
          // zig-zagging between side cover reads as running back and forth.
          if (fb && dist(c.x, c.z, fb.x, fb.z) > 1.3) {
            var wx = x - c.x,
              wz = z - c.z,
              sx = fb.x - c.x,
              sz = fb.z - c.z,
              cosA =
                (wx * sx + wz * sz) /
                ((Math.sqrt(wx * wx + wz * wz) || 1) * (Math.sqrt(sx * sx + sz * sz) || 1));
            if (cosA < 0.64) fb = null;
          }
          if (fb) {
            useCoverStance(c, fb);
            if (dist(c.x, c.z, fb.x, fb.z) < 1.3) rt.hold(c.i);
            else moveTo(c, fb.x, fb.z, 'dash');
            return;
          }
        }
        // No cover on the way back: run for it, in sprints (see moveTo).
        moveTo(c, x, z, c.underFire || c.contact ? 'dash' : 'walk');
      }
    },
    {
      id: 'cover',
      min: 1.6,
      hard: true,
      when: function (c) {
        return (c.contact && !!c.threat) || enRoute(c);
      },
      score: function (c) {
        // Arrived and dwelling: stay put and fight from it. Outranks everything
        // except an ordered bound, so cover is not abandoned the moment it works.
        /* Clearing or holding a building: the stack against its wall and the
           room are his cover. Leaving them for cover outside, then being sent
           back, was the back-and-forth around contested farmhouses. Only a
           grenade or panic takes him out of it. */
        if (c.task && c.task.roleCode === TASK.clear) return 0;
        // clearObjective: he is among them. He takes cover when he is shot at, not because one is near.
        if (c.task && c.task.close && !c.underFire) return 0;
        /* careCommit: going for a man down, or hauling him to shelter, he
           does not break off to take cover himself: the haul is his way
           into cover, and breaking off, then going back for him, was the to
           and fro. */
        if (
          c.rt.flags.careCommit !== false &&
          c.rt.actionName[c.i] === 'drag' &&
          c.casualty &&
          c.casualty.downed &&
          c.rt.i.drag[c.i] === c.casualty.sub &&
          c.casualty.d <= 15
        )
          return 0;
        /* A medic going to a man who is down takes cover on the way only
           while still far off and under fire; the last 20 m he just goes. */
        if (c.role === ROLE.medic && c.casualty && c.casualty.downed && (c.casualty.d <= 20 || !c.underFire))
          return 0;
        /* medicOnWay: and only cover on his way to him (no farther from the
           man than he is now). Cover off his way had him run to it under
           fire and back toward the man when the fire paused, over and over. */
        if (
          c.role === ROLE.medic &&
          c.casualty &&
          c.casualty.downed &&
          c.rt.flags.medicOnWay !== false &&
          !enRoute(c) &&
          !holdingSpot(c)
        ) {
          var ms = pickCover(c);
          if (ms && dist(ms.x, ms.z, c.casualty.x, c.casualty.z) > c.casualty.d) return 0;
        }
        if (holdingSpot(c)) return 0.92;
        // Halfway there: a run he started is a run he finishes.
        if (enRoute(c)) return 1.0;
        coverFor(c);
        if (c._cover.sheltered || !pickCover(c)) return 0;
        // pressOn: on the attack and not under fire, he does not run back to cover.
        var pc0 = pickCover(c);
        if (coverBehind(c, pc0)) return 0;
        // trackBack: nor back over his own ground, the enemy out of reach of him.
        if (
          c.rt.flags.pressOn !== false &&
          !c.underFire &&
          c.hp >= 50 &&
          c.task &&
          c.task.roleCode !== TASK.withdraw &&
          remoteThreat(c) &&
          undoesGround(c, pc0)
        )
          return 0;
        var D = c.doctrine;
        var s =
          (D.coverBase +
            ramp(c.pressure, 0.03, 0.55) * D.coverPressure +
            (c.underFire ? D.coverUnderFire : 0)) *
          (0.85 + D.caution * 0.3);
        if (c.task && c.task.roleCode === TASK.support) s *= 0.92;
        if (c.role === ROLE.scout) s += 0.04;
        /* Contact, and nothing between him and the enemy: getting into cover
           comes first, ahead of any bound or advance. Only fear (break) and a
           withdrawal outrank it. */
        if (c.contact && c.threat) s = Math.max(s, 1.02);
        return s;
      },
      why: function (c) {
        return c.underFire ? 'under-fire' : 'exposed';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i;
        var target = heldSpot(c);
        /* dropNotBack: a spot he took before this cover began (his last
           cover, a stop on the way) is weighed as a fresh one: he does not
           run back to it unless he is under fire. It was what the score had
           not looked at: it chose cover for a spot ahead or aside, and the
           run took him back 17 m to the trench he had left. */
        if (
          target &&
          rt.flags.dropNotBack !== false &&
          f.coverSince[c.i] < f.actionStart[c.i] &&
          (coverBehind(c, target) || dropHere(c, target))
        ) {
          f.coverSetAt[c.i] = 0;
          target = null;
        }
        // Reached a point in the open (a rush end, a corner stop) and still
        // exposed: that point is done with; find real cover.
        if (target && I.coverKind[c.i] === 1 && dist(c.x, c.z, target.x, target.z) < 1.3 && c.contact) {
          f.coverSetAt[c.i] = 0;
          target = null;
        }
        if (!target) {
          target = pickCover(c);
          // dropNotBack: not back to it; down where he is.
          if (dropHere(c, target)) target = { x: c.x, z: c.z, stance: 'prone', drop: true };
          if (target) commitSpot(c, target);
        }
        if (!target) {
          rt.hold(c.i);
          return;
        }
        useCoverStance(c, target);
        var gap = dist(c.x, c.z, target.x, target.z);
        if ((target.post && windowSideStep(c, target)) || gap < spotReach(target)) {
          arriveDwell(c, 3.5, 4);
          if (!(target.post && rt.winSide && rt.winSide[c.i] && rt.winSide[c.i].beside)) rt.hold(c.i);
          return;
        }
        keepSpot(c);
        // In contact he sprints for it (in legs, with rests: see moveTo).
        moveTo(c, target.x, target.z, c.underFire || (c.contact && gap > 4) ? 'dash' : 'walk');
      }
    },
    {
      /* Clearing a building, and then holding it. Outside: stack against the
         wall beside the door. The first man frags the room if anyone is
         believed inside and waits for the burst; then the stack flows in one
         at a time, 0.9 s apart, each to his own corner. Inside, he fights from
         his corner or window. Ranks above cover: the stack is the cover. */
      id: 'clear',
      min: 0.6,
      when: function (c) {
        if (!c.task || c.task.roleCode !== TASK.clear || c.task.bld == null) return false;
        /* clearNerve: a man who broke off clearing this house stays out of
           it, in his cover, until he is as calm as men going in are
           (CLEAR_NERVE). Without it he ran out, calmed to 0.6 in a few
           seconds and dashed straight back into the fire he broke from. */
        return !(c.rt.flags.clearNerve && c.rt.i.brokeOff[c.i] === c.task.bld && c.stress >= CLEAR_NERVE);
      },
      score: function () {
        return 1.04;
      },
      why: function (c) {
        var B = c.rt.adapter.building ? c.rt.adapter.building(c.task.bld) : null;
        return B && inRoom(c.rt, B, c.x, c.z, 0.4) ? 'hold-room' : 'stack-and-enter';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i,
          tk = c.task,
          B = rt.adapter.building ? rt.adapter.building(tk.bld) : null;
        I.throw[i] = 0;
        // clearNerve: calm again, he goes back in; a fresh break marks him again.
        if (I.brokeOff[i] === tk.bld) I.brokeOff[i] = -1;
        if (!B) {
          rt.hold(i);
          return;
        }
        /* clearOfCasualty: he does not stand on a friend lying wounded (in
           the room, at the door): his place beside him instead, and if he
           is on one now, he steps off him first. (Pressed onto a man down at
           his corner, he stood on him for seconds.) In the room, with
           stepPast, he steps off on the side he is going (below). */
        var inside = inRoom(rt, B, c.x, c.z, 0.6, true),
          stepPast = inside && rt.flags.stepPast;
        if (rt.flags.clearOfCasualty !== false && !stepPast && downedNear(c, c.x, c.z, 1.1) >= 0) {
          var off = offBody(c, c.x, c.z, B.x, B.z);
          I.desiredStance[i] = 1;
          moveTo(c, off.x, off.z, 'walk');
          return;
        }
        var slot = roomSlot(B, tk.door, tk.slot),
          q = entryQueue(rt, I.side[i], tk.bld, tk.door);
        slot = offBody(c, slot.x, slot.z, B.x, B.z);
        // Queue upkeep: the dead, the ones inside, and the ones who left.
        for (var k = q.list.length - 1; k >= 0; k--) {
          var e = q.list[k];
          if (
            !I.alive[e.i] ||
            c.t - e.seen > 3 ||
            inRoom(rt, B, f.x[e.i], f.z[e.i], 0.6) ||
            // A man sent in stays sent; only give up on him if he is stuck
            // far longer than any route round a building takes.
            (e.go && c.t - e.go > 25)
          )
            q.list.splice(k, 1);
        }
        /* roomEdge: inside its walls he is in the room, however near a wall
           (a window post is within a metre of one). Counted only 0.6 m
           in from the walls, a man walking to his post was out of the room
           a step short of it, sent round to the stack, back in, and so
           on: a man shuttling by a window for half a minute. */
        if (inside) {
          /* In the room. With nobody believed in it, it is checked, and he
             holds it from a window or door post (windowPosts): the ones
             facing the way the squad is looking first, one man each. The
             men beyond the posts, and everyone while the room may still
             hold an enemy, take the corners. */
          var post = null;
          if (rt.flags.windowPosts && !enemyInside(c, B)) {
            markChecked(c, B);
            post = holdPost(c, B, tk);
          }
          I.desiredStance[i] = 1;
          if (post && rt.flags.clearOfCasualty !== false && downedNear(c, post.x, post.z, 1.1) >= 0)
            post = null;
          var dn = stepPast && rt.flags.clearOfCasualty !== false ? downedNear(c, c.x, c.z, 1.1) : -1;
          if (dn >= 0) {
            var dest = post || slot,
              past = pastBody(c, dn, dest.x, dest.z);
            moveTo(c, past.x, past.z, 'walk');
            return;
          }
          if (post) {
            useCoverStance(c, post);
            goToSpot(c, post, c.contact ? 'dash' : 'walk');
          } else if (dist(c.x, c.z, slot.x, slot.z) > 1)
            moveTo(c, slot.x, slot.z, c.contact ? 'dash' : 'walk');
          else rt.hold(i);
          if (!c.contact) watchSector(c);
          return;
        }
        var me = null,
          pos = 0,
          dr0 = B.doors[tk.door] || B.doors[0],
          myD = dist(c.x, c.z, dr0.x, dr0.z);
        for (var m = 0; m < q.list.length; m++) if (q.list[m].i === i) me = q.list[m];
        if (!me) {
          /* He joins the stack in order of how near the door he is when he
             arrives (filled from the door outward, so nobody squeezes past
             the others along the wall), and keeps that place: places that
             were re-sorted every think swapped men back and forth. */
          me = { i: i, seen: c.t, go: 0 };
          var at = q.list.length;
          for (var m1 = 0; m1 < q.list.length; m1++) {
            var o1 = q.list[m1];
            if (o1.go) continue;
            if (dist(f.x[o1.i], f.z[o1.i], dr0.x, dr0.z) > myD + 0.3) {
              at = m1;
              break;
            }
          }
          q.list.splice(at, 0, me);
        }
        /* Every 4 s, two men waiting next to each other in the stack swap
           places if the one behind is clearly (1.5 m) nearer the door. A man
           who joined from far off and walked up the wall was otherwise
           kept at the back of the stack, behind men he could not get past
           (a trench raid had seven men pressed into one another for
           minutes). The margin and the period keep places from swapping
           back and forth. */
        if (c.t - (q.sortAt || 0) > 4) {
          q.sortAt = c.t;
          for (var s1 = 0; s1 + 1 < q.list.length; s1++) {
            var qa = q.list[s1],
              qb = q.list[s1 + 1];
            if (qa.go || qb.go) continue;
            if (dist(f.x[qb.i], f.z[qb.i], dr0.x, dr0.z) + 1.5 < dist(f.x[qa.i], f.z[qa.i], dr0.x, dr0.z)) {
              q.list[s1] = qb;
              q.list[s1 + 1] = qa;
            }
          }
        }
        for (var m2 = 0; m2 < q.list.length && q.list[m2] !== me; m2++) if (!q.list[m2].go) pos++;
        me.seen = c.t;
        if (me.go) {
          // Through the door and to his corner, fast.
          I.desiredStance[i] = 1;
          moveTo(c, slot.x, slot.z, 'dash');
          return;
        }
        var sp = stackPoint(B, tk.door, tk.side || 1, pos),
          door = B.doors[tk.door] || B.doors[0],
          spOff = offBody(c, sp.x, sp.z, c.x, c.z);
        I.desiredStance[i] = 1;
        lookAt(c, door.x, door.z, 0.8);
        /* The frag: he steps into the mouth of the doorway and tosses it
           straight in, 5.5 m deep, then gets back beside the frame for the
           fuse. From his stack place, 2.6 m along the wall, the lob struck
           the wall beside the door and fell at his feet. */
        if (q.fragMan === i) {
          var mouth = { x: door.x + sp.nx * 0.9, z: door.z + sp.nz * 0.9 };
          if (c.t - q.fragStart > 6 || f.grenades[i] <= 0) q.fragMan = -1;
          else if (dist(c.x, c.z, mouth.x, mouth.z) > 0.8) {
            moveTo(c, mouth.x, mouth.z, 'walk');
            return;
          } else {
            I.throw[i] = 1;
            f.throwX[i] = door.x - sp.nx * 5.5;
            f.throwZ[i] = door.z - sp.nz * 5.5;
            q.nadeAt = c.t;
            q.nextAt = c.t + 5.2; // the fuse, plus a beat
            q.fragMan = -1;
            rt.trace(i, 'clear', 'frag-out');
            return;
          }
        }
        if (dist(c.x, c.z, spOff.x, spOff.z) > 1.4) {
          moveTo(c, spOff.x, spOff.z, c.contact && dist(c.x, c.z, spOff.x, spOff.z) > 5 ? 'dash' : 'walk');
          return;
        }
        rt.hold(i);
        if (pos !== 0 || c.t < q.nextAt) return;
        // Head of the stack. Frag first if the room may be occupied.
        if (
          f.grenades[i] > 0 &&
          c.t >= f.throwAt[i] &&
          c.t - q.nadeAt > 20 &&
          tk.frag &&
          (enemyInside(c, B) || q.nadeAt < 0)
        ) {
          q.fragMan = i;
          q.fragStart = c.t;
          moveTo(c, door.x + sp.nx * 0.9, door.z + sp.nz * 0.9, 'walk');
          return;
        }
        me.go = c.t;
        q.nextAt = c.t + 0.9;
        rt.trace(i, 'clear', 'entering');
        moveTo(c, slot.x, slot.z, 'dash');
      }
    },
    {
      id: 'bound',
      min: 0.55,
      when: function (c) {
        // A wounded man is not sent forward: he covers from where he is.
        return !!c.task && c.task.roleCode === TASK.bound && !c.wounded;
      },
      score: function () {
        return 0.96;
      },
      why: function () {
        return 'token-moving-team';
      },
      run: function (c) {
        var tk = c.task;
        var x = tk.boundX != null ? tk.boundX : tk.x,
          z = tk.boundZ != null ? tk.boundZ : tk.z;
        if (tk.boundX != null) {
          // The team's bound point is the centre of its line, not a rally
          // point: each man takes his own place 5 m from the next.
          var off = teamOffset(c, tk);
          x = clamp(x + off.x, 4, (c.rt.mapSize || 500) - 4);
          z = clamp(z + off.z, 4, (c.rt.mapSize || 500) - 4);
        }
        if (dist(c.x, c.z, x, z) < 2.5) {
          c.rt.hold(c.i);
          return;
        }
        /* boundPast: already past his place in the line (3 m beyond it along
           the bound's direction; he was ahead of his squad when it went to
           ground), he does not walk back to it: he gets down where he is,
           and the squad counts him as arrived. */
        if (c.rt.flags.boundPast !== false && tk.boundX != null) {
          if (beyondPlace(c.rt, c.x, c.z, x, z, orderDir(tk))) {
            c.rt.i.desiredStance[c.i] = c.contact ? 2 : 1;
            c.rt.hold(c.i);
            return;
          }
        }
        /* boundOnFire: the squad orders the rush while its base is firing,
           but its order reaches him late (voice, his own reaction). So he
           listens for the other team's rifles himself: he moves only within
           1 s of a shot from them (rushKneel; off: once up he ran on
           through a pause of up to RUSH_PAUSE). Without one he stops where
           he is until they fire again: on one knee for the first 2 s (see
           post), then flat. */
        var sq = c.rt.i.parent[c.i],
          kneel = c.rt.flags.rushKneel !== false,
          rushing = c.rt.i.move[c.i] && c.rt.i.moveMode[c.i] === 2;
        if (
          tk.rush &&
          !tk.close &&
          c.rt.flags.boundOnFire !== false &&
          sq >= 0 &&
          !teamFiring(c.rt, sq, 1 - c.rt.i.team[c.i], c.t, !kneel && rushing ? RUSH_PAUSE : 1) &&
          !smokeCovers(c.rt, sq, c.t, c.x, c.z, x, z)
        ) {
          // Stopped mid-rush he kneels; a man already down stays down.
          if (kneel && rushing) {
            var rw = c.rt.rushWait || (c.rt.rushWait = []);
            if (!(rw[c.i] >= 0)) rw[c.i] = c.t;
          }
          c.rt.i.desiredStance[c.i] = 2;
          c.rt.hold(c.i);
          return;
        }
        if (c.rt.rushWait) c.rt.rushWait[c.i] = -1;
        if (!tk.rush && cornerCheck(c, x, z)) return;
        var spot = heldSpot(c);
        if (spot && (spot.drop || dist(spot.x, spot.z, x, z) > 12)) spot = null;
        if (!spot) {
          var cov = coverFor(c);
          for (var s = 0; s < cov.spots.length; s++) {
            if (dist(cov.spots[s].x, cov.spots[s].z, x, z) < 9) {
              spot = cov.spots[s];
              commitSpot(c, spot);
              break;
            }
          }
          if (!spot) spot = coverToward(c, x, z);
        }
        if (spot) {
          useCoverStance(c, spot);
          x = spot.x;
          z = spot.z;
        } else if (tk.rush) {
          /* No cover on the way: a short rush, then down. "I'm up, he sees me,
             I'm down" - 3 to 5 seconds exposed, never a long run in the open. */
          var rd = dist(c.x, c.z, x, z);
          if (rd > 12) {
            x = c.x + ((x - c.x) / rd) * 12;
            z = c.z + ((z - c.z) / rd) * 12;
          }
          commitSpot(c, { x: x, z: z, stance: 'prone' });
          c.rt.i.desiredStance[c.i] = 2;
        }
        if (!tk.rush) watchSector(c);
        moveTo(c, x, z, tk.rush ? 'dash' : 'walk');
      }
    },
    {
      id: 'advance',
      min: 0.8,
      when: function (c) {
        return !!c.task && (c.task.roleCode === TASK.advance || c.task.roleCode === TASK.scout) && !c.inTask;
      },
      score: function (c) {
        var s = c.doctrine.advanceBase + (c.contact ? 0 : 0.2) + (c.doctrine.aggression - 0.5) * 0.16;
        if (c.role === ROLE.scout) s += 0.06;
        if (c.strength < 0.5) s -= 0.12;
        return s;
      },
      why: function () {
        return 'order-area';
      },
      run: function (c) {
        var p = formationPoint(c);
        if (c.contact) {
          var next = coverToward(c, p.x, p.z);
          if (next) {
            useCoverStance(c, next);
            moveTo(c, next.x, next.z, 'dash');
            return;
          }
          /* Under fire with no cover ahead he does not walk on into it: he goes
             low and fights, and the squad moves him forward by bounds. */
          c.rt.i.desiredStance[c.i] = c.underFire ? 2 : 1;
          c.rt.hold(c.i);
          return;
        }
        if (cornerCheck(c, p.x, p.z)) return;
        moveTo(c, p.x, p.z, 'walk');
      }
    },
    {
      id: 'support',
      min: 0.9,
      when: function (c) {
        return !!c.task && c.task.roleCode === TASK.support;
      },
      score: function (c) {
        return (
          c.doctrine.supportBase + (c.role === ROLE.gunner ? 0.1 : 0) + (c.role === ROLE.sergeant ? 0.04 : 0)
        );
      },
      why: function () {
        return 'token-overwatch';
      },
      run: function (c) {
        if (!c.threat) watchSector(c);
        if (c.contact) {
          var near = heldSpot(c) || pickCover(c);
          if (
            near &&
            dist(c.x, c.z, near.x, near.z) <= 12 &&
            (near.post || !(c._cover && c._cover.sheltered)) &&
            /* pressOn: not under fire, he does not go back to it: he gets
               down where he is and shoots (dropNotBack: seen, too). */
            !coverBehind(c, near) &&
            !dropHere(c, near)
          ) {
            if (!heldSpot(c)) commitSpot(c, near);
            useCoverStance(c, near);
            goToSpot(c, near, 'dash');
            return;
          }
          c.rt.i.desiredStance[c.i] = c.underFire ? 2 : 1;
          c.rt.hold(c.i);
          return;
        }
        if (c.task && !c.inTask) {
          var p = formationPoint(c);
          if (cornerCheck(c, p.x, p.z)) return;
          moveTo(c, p.x, p.z, c.contact ? 'dash' : 'walk');
          return;
        }
        c.rt.hold(c.i);
      }
    },
    {
      /* The medic. A man down comes first: he goes to him, crawling the
         last of it if it is hot, and dresses the wound beside him (8 s; the
         world runs the clock). If the man is lying in the open in front of
         the enemy, he drags him into shelter first. A man still on his feet
         who is bleeding is patched (5 s) when it is quiet enough. */
      id: 'treat',
      min: 1.0,
      when: function (c) {
        var cs = c.casualty;
        if (c.role !== ROLE.medic || !cs) return false;
        if (cs.downed) return true;
        /* A wound to dress on a man on his feet (bleeding, or hurt:
           patchUp) waits for a quiet moment; his own, when it bleeds
           badly (selfAid), does not. */
        if (!(cs.bleed > 0.05 || cs.hurt)) return false;
        if (cs.sub === c.i && cs.bleed > 0.15) return true;
        /* patchQuiet: quiet is out of contact too. In contact, not shot at
           for a moment, he went to patch a man and the cover action took
           him back at the next sighting, and so on. */
        if (c.rt.flags.patchQuiet !== false && c.contact && cs.sub !== c.i) return false;
        return !c.underFire;
      },
      score: function (c) {
        var cs = c.casualty;
        if (cs.sub === c.i && cs.bleed > 0.15) return 1.2; // he would go down on his way to anyone
        return cs.downed ? 1.15 : 0.95;
      },
      why: function (c) {
        var cs = c.casualty;
        return cs.sub === c.i ? 'self-aid' : cs.downed ? 'casualty-down' : 'patch-wounded';
      },
      run: function (c) {
        var rt = c.rt,
          I = rt.i,
          i = c.i,
          cs = c.casualty,
          // medicRoute: to a man down he runs, out of the enemy's sight where he can.
          route = !!rt.flags.medicRoute && cs.downed && cs.d > 6;
        I.treat[i] = cs.sub; // attending him: the world lets him come right up
        if (cs.d > 1.6) {
          /* Both of them under the enemy's eyes and the fire heavy: going
             now only makes two casualties. He waits in cover on his way for
             a lull, or for a rifleman to pull the man in. */
          if (cs.downed && c.underFire && cs.d > 8 && c.threat && rt.adapter.shelterNear) {
            var lie = rt.adapter.shelterNear(cs.sub, c.threat.x, c.threat.z, 1);
            /* Smoke between the man and the enemy (medicSmoke): the
               screen is the lull, and he goes now. */
            var smoked =
              rt.flags.medicSmoke &&
              rt.adapter.screened &&
              rt.adapter.screened(c.threat.x, c.threat.z, cs.x, cs.z);
            if (lie && lie.exposed && !smoked) {
              var hop = coverToward(c, cs.x, cs.z);
              if (hop && dist(c.x, c.z, hop.x, hop.z) > 1.3) {
                useCoverStance(c, hop);
                if (route) rt.avoid(i, medicThreats(c));
                moveTo(c, hop.x, hop.z, 'dash');
              } else {
                I.desiredStance[i] = 2;
                rt.hold(i);
              }
              return;
            }
          }
          var by = besideMan(c, cs);
          I.desiredStance[i] = c.contact ? 1 : -1;
          if (route) rt.avoid(i, medicThreats(c));
          moveTo(c, by.x, by.z, (c.contact || route) && cs.d > 6 ? 'dash' : 'walk');
          return;
        }
        // In the open in front of the enemy: into shelter first, then the dressing.
        if (cs.downed && c.contact && c.threat && I.dragDone[i] !== cs.sub && haulToShelter(c, cs)) return;
        I.treat[i] = cs.sub;
        I.desiredStance[i] = c.underFire ? 2 : 1;
        rt.hold(i);
      }
    },
    {
      /* "I've got him." A rifleman next to a comrade lying in the open under
         fire hauls him into shelter (the world offers the man only to his
         nearest rifleman within 15 m). Not on a bound or an entry: the
         assault does not stop for the wounded; the medic comes. Once the
         man is out of the line of fire he leaves him for the medic. */
      id: 'drag',
      min: 1.5,
      when: function (c) {
        var cs = c.casualty,
          rc = c.task && c.task.roleCode;
        return (
          c.role !== ROLE.medic &&
          !!cs &&
          cs.downed &&
          cs.d <= 15 &&
          c.contact &&
          !!c.threat &&
          !c.wounded &&
          c.stress < 0.85 &&
          c.rt.i.dragDone[c.i] !== cs.sub &&
          rc !== TASK.bound &&
          rc !== TASK.clear &&
          rc !== TASK.withdraw
        );
      },
      score: function () {
        return 1.03;
      },
      why: function () {
        return 'drag-to-cover';
      },
      run: function (c) {
        var rt = c.rt,
          I = rt.i,
          i = c.i,
          cs = c.casualty;
        // dragFollow: hauling him already, he hauls on while the man is within 2.2 m (the world lets go at 2.4).
        var hauling = rt.flags.dragFollow !== false && I.drag[i] === cs.sub && rt.actionName[i] === 'drag';
        I.drag[i] = cs.sub;
        if (cs.d > (hauling ? 2.2 : 1.6)) {
          var by = besideMan(c, cs);
          I.desiredStance[i] = 1;
          moveTo(c, by.x, by.z, cs.d > 4 ? 'dash' : 'walk');
          return;
        }
        if (!haulToShelter(c, cs)) {
          // Out of the line of fire (or nowhere better): the medic's now.
          I.drag[i] = -1;
          rt.hold(i);
        }
      }
    },
    {
      /* Running estimate: "am I doing any good here?" A man who has been in
         contact for 15 s and not once seen the enemy, nor fired to keep
         their heads down, is out of the fight where he is (blind): he moves
         to a firing position within 25 m, a spot hidden when he is down
         that sees the enemy when he rises. A man being hit with nothing to
         show for it (losing) moves to better shelter. At most once in 20 s,
         and never off a bound, an entry or a withdrawal. */
      id: 'displace',
      min: 1.2,
      when: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i,
          rc = c.task && c.task.roleCode;
        if (!estimateOn(rt) || !c.contact || !c.threat) return false;
        if (rc === TASK.bound || rc === TASK.clear || rc === TASK.withdraw) return false;
        // On his way to the new position.
        if (rt.actionName[i] === 'displace' && c.t - f.displacedAt[i] < 10) {
          var held = heldSpot(c);
          return !!held && dist(c.x, c.z, held.x, held.z) > spotReach(held);
        }
        return (I.estVerdict[i] === 1 || I.estVerdict[i] === 2) && c.t - f.displacedAt[i] > 20;
      },
      score: function () {
        return 0.97;
      },
      why: function (c) {
        return c.rt.i.estVerdict[c.i] === 2 ? 'losing-here' : 'cannot-see';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f,
          I = rt.i,
          i = c.i;
        if (rt.actionName[i] === 'displace' && c.t - f.displacedAt[i] < 10) {
          var held = heldSpot(c);
          if (held) {
            keepSpot(c);
            moveTo(c, held.x, held.z, c.underFire ? 'dash' : 'walk');
            return;
          }
        }
        var blind = I.estVerdict[i] === 1,
          d = orderDir(c.order || c.task),
          res = rt.adapter.cover
            ? rt.adapter.cover(rt.ext[i], c.threat.x, c.threat.z, 25, d.x, d.z, {
                near: true,
                fire: blind,
                back: blind ? 0.5 : 0
              })
            : null,
          spot = null;
        recordCoverWork(rt, res);
        withoutEnemyHouses(c, res);
        if (res)
          for (var k = 0; k < res.spots.length && !spot; k++)
            if (dist(c.x, c.z, res.spots[k].x, res.spots[k].z) > 4) spot = res.spots[k];
        f.displacedAt[i] = c.t;
        I.estVerdict[i] = 0;
        f.estAt[i] = 0; // a new position is judged afresh
        if (!spot) {
          rt.trace(i, 'estimate', blind ? 'no-firing-position' : 'no-better-cover');
          rt.hold(i);
          return;
        }
        commitSpot(c, spot);
        useCoverStance(c, spot);
        if (rt.metrics) rt.metrics.displacements++;
        rt.trace(i, 'estimate', blind ? 'reposition-to-fire' : 'reposition-to-cover');
        moveTo(c, spot.x, spot.z, 'dash');
      }
    },
    {
      id: 'engage',
      min: 0.7,
      when: function (c) {
        return c.contact;
      },
      score: function (c) {
        return c.doctrine.engageBase + (c._cover && c._cover.sheltered ? 0.08 : 0);
      },
      why: function (c) {
        return c.threat && c.threat.src === 0 ? 'seen-target' : 'last-known';
      },
      run: function (c) {
        // At a window post he fights from it (and steps beside it under fire).
        var held = heldSpot(c);
        if (held && held.post && dist(c.x, c.z, held.x, held.z) < 3.2) {
          useCoverStance(c, held);
          goToSpot(c, held, 'walk');
          return;
        }
        c.rt.hold(c.i);
      }
    },
    {
      id: 'hold',
      min: 0.9,
      score: function (c) {
        return 0.34 + (c.task && c.task.posture === 'defend' ? 0.2 : 0);
      },
      run: function (c) {
        if (c.rt.flags.boundedProbe && !c.danger && !c.contact && (c.task?.probeWatch || c.task?.probeId)) {
          if (c.task.probeId && dist(c.x, c.z, c.task.x, c.task.z) > c.task.r) {
            moveTo(c, c.task.x, c.task.z, 'walk');
            return;
          }
          c.rt.hold(c.i);
          watchSector(c);
          return;
        }
        if (c.task && !c.inTask) {
          var p = formationPoint(c);
          if (cornerCheck(c, p.x, p.z)) return;
          moveTo(c, p.x, p.z, c.contact ? 'dash' : 'walk');
          return;
        }
        /* Holding ground is done from a position: each man takes a piece
           of cover on the objective that faces the way the enemy will come
           (a wall, a window, a hole, a hedge), keeps it, and watches his
           sector from it. Standing in the open on the objective is not
           holding it. */
        var tk = c.task,
          spot = heldSpot(c);
        if (tk && spot && dist(spot.x, spot.z, tk.x, tk.z) > 34) spot = null;
        if (tk && !spot) {
          var cov = coverFor(c);
          for (var k = 0; k < cov.spots.length; k++) {
            var s = cov.spots[k];
            if (dist(s.x, s.z, tk.x, tk.z) < 34) {
              spot = s;
              commitSpot(c, s);
              break;
            }
          }
        }
        if (spot) {
          useCoverStance(c, spot);
          c.rt.f.coverSetAt[c.i] = c.t; // a defensive position is kept, not re-chosen
          goToSpot(c, spot, c.contact ? 'dash' : 'walk');
          if (!c.contact) watchSector(c);
          return;
        }
        c.rt.hold(c.i);
      }
    },
    {
      id: 'regroup',
      min: 1.0,
      when: function (c) {
        return (
          (c.task && c.task.roleCode === TASK.regroup) || (!c.contact && c.friends === 0 && c.parentX != null)
        );
      },
      score: function (c) {
        return c.task && c.task.roleCode === TASK.regroup ? 0.62 : 0.42;
      },
      why: function (c) {
        return c.task && c.task.roleCode === TASK.regroup ? 'squad-regroup' : 'no-squadmate-near';
      },
      run: function (c) {
        if (c.task && c.task.roleCode === TASK.regroup) moveTo(c, c.task.x, c.task.z, 'walk');
        else moveTo(c, c.parentX, c.parentZ, 'walk');
      }
    },
    {
      /* A tank near, and he has a satchel charge (the world's adapter.satchelFor, only in a battle with tanks): he
         runs for its side or rear, as near as he can throw the bag from, and throws it. Or (place) one of his own waits
         at a hedgerow for a hole: he sets the charge at its foot. His nerve (break, panic,
         pinned) and a grenade still take him off it. Last in the table, so that no other action's number moved. */
      id: 'satchel',
      min: 0.5,
      when: function (c) {
        var A = c.rt.adapter;
        c._tank = A.satchelFor && c.stress < 0.8 && !c.rt.i.winded[c.i] ? A.satchelFor(c.rt.ext[c.i]) : null;
        return !!c._tank;
      },
      score: function () {
        return 1.25;
      },
      why: function (c) {
        return c._tank.place ? 'charge' : c._tank.throwNow ? 'throw' : 'close-in';
      },
      run: function (c) {
        var rt = c.rt,
          i = c.i,
          t = c._tank;
        rt.i.desiredStance[i] = 0;
        if (t.throwNow) {
          rt.hold(i);
          rt.face(i, t.x, t.z);
          rt.satchelIntents[i] = { x: t.x, z: t.z, place: !!t.place };
        } else rt.move(i, t.goX, t.goZ, 'dash');
      }
    },
    {
      /* A tank he can hole with a rifle grenade (the world's adapter.rifleGrenadeFor, only in a battle with tanks): he
         goes where its side or rear is open to him, kneels if he can, and fires. Ready to fire he does it before he
         would run at it with a satchel charge; with ground to cover, the charge comes first. Once he has
         begun, only his nerve or a grenade takes him off it. */
      id: 'rifle-grenade',
      min: 0.5,
      when: function (c) {
        var A = c.rt.adapter;
        c._shot = A.rifleGrenadeFor && c.stress < 0.8 ? A.rifleGrenadeFor(c.rt.ext[c.i]) : null;
        return !!c._shot;
      },
      score: function (c) {
        return c._shot.begun ? 1.6 : c._shot.fireNow ? 1.3 : 1.2;
      },
      why: function (c) {
        return c._shot.fireNow ? 'fire' : 'side-on';
      },
      run: function (c) {
        var rt = c.rt,
          i = c.i,
          t = c._shot;
        rt.i.desiredStance[i] = t.low ? 1 : 0;
        if (t.fireNow) {
          rt.hold(i);
          rt.face(i, t.x, t.z);
          rt.rifleGrenadeIntents[i] = { x: t.x, z: t.z };
        } else rt.move(i, t.goX, t.goZ, 'dash');
      }
    },
    {
      /* A tank of his going where he is sent (the world's adapter.tankScreenFor, only in a battle with tanks): he walks
         up behind its hull, and leaves it when the enemy he knows of is not in front of it, or when it stops to fight.
         Backing toward him, it has him out of its way whatever he is about. At a hedgerow (line) it is his place in the line along the near bank, and then (go) over the
         field to the far one at a walk, firing as he goes (tactics/post). */
      id: 'with-tank',
      min: 0.4,
      when: function (c) {
        var A = c.rt.adapter,
          tk = c.task,
          rc = tk && tk.roleCode;
        c._screen = null;
        if (!A.tankScreenFor || c.stress >= 0.8) return false;
        var goes =
          c.role !== ROLE.medic &&
          !c.wounded &&
          (rc === TASK.advance || rc === TASK.bound || rc === TASK.support) &&
          !(A.houseAt && A.houseAt(c.x, c.z));
        c._screen = A.tankScreenFor(
          c.rt.ext[c.i],
          goes ? tk.x : null,
          goes ? tk.z : null,
          c.contact ? c.threat : null
        );
        return !!c._screen;
      },
      score: function (c) {
        // In the open between two hedgerows there is nothing to stop for.
        return c._screen.aside ? 1.4 : c._screen.go ? 1.32 : 1.18;
      },
      why: function (c) {
        return c._screen.aside
          ? 'out-of-its-way'
          : c._screen.go
            ? 'across'
            : c._screen.line
              ? 'line-up'
              : 'behind-it';
      },
      run: function (c) {
        var rt = c.rt,
          i = c.i,
          p = c._screen,
          far = dist(c.x, c.z, p.x, p.z);
        rt.i.desiredStance[i] = 0;
        if (p.aside) rt.move(i, p.x, p.z, 'dash');
        else if (p.go) moveTo(c, p.x, p.z, 'walk');
        else if (far > 6) moveTo(c, p.x, p.z, far > 14 && c.contact ? 'dash' : 'walk');
        else if (p.v > 0.3)
          rt.move(i, p.x + 3 * Math.sin(p.heading), p.z + 3 * Math.cos(p.heading), 'walk'); // on with it
        else if (far > 1.2) rt.move(i, p.x, p.z, 'walk');
        else {
          rt.i.desiredStance[i] = 1;
          rt.hold(i);
          rt.face(i, p.x + 20 * Math.sin(p.heading), p.z + 20 * Math.cos(p.heading));
        }
      }
    },
    {
      /* A machine gun in a nest near the ground his squad is sent to, that covers it or the enemy he knows of, with a
         place free (the world's adapter.gunFor, nests.js; only in a battle with tanks): he goes and takes it, and stays
         by it while it is of use there. What he fires at is tactics/post's. */
      id: 'man-gun',
      min: 2,
      when: function (c) {
        var A = c.rt.adapter,
          tk = c.task || (A.nestAssignment && A.nestAssignment(c.rt.ext[c.i]));
        c._gun =
          A.gunFor &&
          tk &&
          c.role !== ROLE.medic &&
          !c.wounded &&
          // Behind the bags with it he bears more than he would in the open.
          c.stress < (c.rt.actionName[c.i] === 'man-gun' ? 0.95 : 0.8)
            ? A.gunFor(c.rt.ext[c.i], tk.x, tk.z, c.contact ? c.threat : null)
            : null;
        return !!c._gun;
      },
      score: function (c) {
        return c._gun.seated ? 1.24 : c.contact ? 1.16 : 1;
      },
      why: function (c) {
        return c._gun.seated ? c._gun.role : 'go-to-' + c._gun.role;
      },
      run: function (c) {
        var rt = c.rt,
          i = c.i,
          g = c._gun;
        rt.i.desiredStance[i] = g.seated ? 1 : 0;
        if (g.seated) rt.hold(i);
        else if (dist(c.x, c.z, g.x, g.z) > 0.8) moveTo(c, g.x, g.z, c.contact ? 'dash' : 'walk');
        else rt.hold(i);
      }
    },
    {
      /* On a truck (the world's adapter.riding, only in a battle with trucks, trucks.js): he sits. The truck's seat
         places him and nothing he would do is carried out until he is down from it, which the truck decides (at
         the ground he is sent to, or when it is shot at). Last in the table, as those before it. */
      id: 'ride',
      min: 0.3,
      when: function (c) {
        var A = c.rt.adapter;
        return !!(A.riding && A.riding(c.rt.ext[c.i]));
      },
      score: function () {
        return 5;
      },
      why: function () {
        return 'seated';
      },
      run: function (c) {
        c.rt.i.desiredStance[c.i] = 1;
        c.rt.hold(c.i);
      }
    },
    {
      /* A truck come for his squad (adapter.boardFor, trucks.js): he goes to its tailboard and the truck takes him up
         when he is there. A fight takes him off it (the truck does not go into one). */
      id: 'board',
      min: 0.5,
      when: function (c) {
        var A = c.rt.adapter;
        c._truck = A.boardFor && !c.contact && c.stress < 0.6 ? A.boardFor(c.rt.ext[c.i]) : null;
        return !!c._truck;
      },
      score: function () {
        return 1.3;
      },
      why: function (c) {
        return c._truck.near ? 'climb-up' : 'to-truck';
      },
      run: function (c) {
        var t = c._truck;
        c.rt.i.desiredStance[c.i] = 0;
        if (t.near) c.rt.hold(c.i);
        else moveTo(c, t.x, t.z, dist(c.x, c.z, t.x, t.z) > 15 ? 'dash' : 'walk');
      }
    }
  ];

  /* moveOwner (Kit, #905 7666898554): the action that owns a soldier's live
     move (see Runtime.moveOwner) gives him up before he is there only to an
     action of a strictly lower tier number. Untiered actions are the lowest
     tier. Nerve (break) and a retreat (fallback) take him from anything
     below them, and their own hold does not run out while they are
     eligible (MOVE_KEEP_TIER). A new task role from his squad ends any
     lease at once (7667759279). */
  var MOVE_TIER = {
    ride: 0,
    grenade: 0,
    break: 1,
    panic: 1,
    fallback: 1,
    treat: 2,
    drag: 2,
    satchel: 2,
    'rifle-grenade': 2,
    board: 2,
    cover: 3,
    clear: 3
  };
  var MOVE_KEEP_TIER = 1;
  for (var t = 0; t < soldier.length; t++)
    if (MOVE_TIER[soldier[t].id] != null) soldier[t].tier = MOVE_TIER[soldier[t].id];

  return {
    table: soldier,
    moveTier: MOVE_TIER,
    moveKeepTier: MOVE_KEEP_TIER,
    coverFor: coverFor,
    formationPoint: formationPoint,
    beyondPlace: beyondPlace,
    teamOffsetOf: teamOffsetOf,
    noteTrail: noteTrail
  };
});
