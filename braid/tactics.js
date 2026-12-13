/* BRAID tactics — the whole doctrine, as data and small pure helpers.
 *
 * There is no Macro module, Meso module or Micro module here. All three
 * echelons run the same Runtime.think(). They differ by table and by reach:
 *   force : allocate objectives to squads (radio)
 *   squad : shape an order into an area, run the two-team token protocol
 *   soldier: take cover, move, fire, fall back — from his own beliefs
 *
 * Movement is a field, not a route: an order is (anchor, direction, radius).
 * A soldier resolves it into a local point, then into cover. Squads never
 * publish per-man slots, and soldiers never read the squad's plan.
 *
 * Fire and movement are orthogonal channels. The action chooses locomotion;
 * post() independently chooses weapon and posture. A man can walk, crouch and
 * shoot without a state for every combination.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./braid.js'));
  else root.BraidTactics = factory(root.Braid);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Braid) {
  'use strict';

  var K = Braid.KIND;
  // The medic (aid man, Sanitäter) carries no rifle or grenades: he treats and drags casualties.
  var ROLE = { rifleman: 0, gunner: 1, scout: 2, sergeant: 3, medic: 4 };
  /* A good standing throw: about 35 m for the Mk II, a little more for the
     M24 stick grenade. Beyond 20 m only against men in cover (see post). */
  var GRENADE_REACH = 36;
  var TASK = { hold: 0, advance: 1, bound: 2, support: 3, withdraw: 4, regroup: 5, scout: 6, clear: 7 };
  var clamp = Braid.clamp;
  var dist = Braid.dist;

  /* Doctrine is data, not a second code path. The lab can create a battle with
     a different doctrine object; the same functions make the decisions. */
  var defaults = {
    aggression: 0.5,
    caution: 0.5,
    coverBase: 0.6,
    coverPressure: 0.5,
    coverUnderFire: 0.55,
    coverRadius: 40,
    boundBase: 0.82,
    boundLength: 16,
    boundRest: 1.1,
    boundMaxSeconds: 12,
    breakStress: 0.88,
    breakHp: 18,
    advanceBase: 0.44,
    supportBase: 0.7,
    engageBase: 0.48,
    defendBase: 0.62,
    withdrawStrength: 0.34,
    withdrawStress: 0.8
  };
  function doctrine(overrides) {
    var d = {};
    for (var k in defaults) d[k] = defaults[k];
    if (overrides)
      for (var j in overrides) if (Object.prototype.hasOwnProperty.call(overrides, j)) d[j] = overrides[j];
    return d;
  }

  function ramp(v, a, b) {
    return clamp((v - a) / (b - a), 0, 1);
  }
  function norm(x, z) {
    var d = Math.sqrt(x * x + z * z) || 1;
    return { x: x / d, z: z / d };
  }
  function round(v) {
    return Math.round(v || 0);
  }
  function round5(v) {
    return Math.round((v || 0) / 5);
  }
  function livingChildren(rt, i, team) {
    var kids = rt.children[i],
      out = [];
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if (!rt.i.alive[j]) continue;
      if (team != null && rt.i.team[j] !== team) continue;
      out.push(j);
    }
    return out;
  }
  function orderDir(o) {
    if (!o) return { x: 0, z: 1 };
    if (o.dx != null || o.dz != null) return norm(o.dx || 0, o.dz || 0);
    return norm((o.x || 0) - (o.fromX || 0), (o.z || 0) - (o.fromZ || 1));
  }
  function segmentPointDistance(ax, az, bx, bz, px, pz) {
    var dx = bx - ax,
      dz = bz - az,
      l2 = dx * dx + dz * dz || 1,
      u = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    return dist(ax + dx * u, az + dz * u, px, pz);
  }

  /* Sparse outbox keys. A changed order is sent at once; an unchanged order
     is repeated only as a slow heartbeat for late joiners. No order churn. */
  function sendTask(rt, from, to, data) {
    if (!rt._taskKeys) {
      rt._taskKeys = [];
      rt._taskAt = [];
      rt._orderKeys = [];
      rt._orderAt = [];
    }
    var key = [
      data.roleCode,
      data.posture,
      round(data.x),
      round(data.z),
      round(data.boundX),
      round(data.boundZ),
      round5(data.rallyX),
      round5(data.rallyZ),
      data.bld,
      data.door,
      data.slot,
      round5(data.lookX),
      round5(data.lookZ),
      data.smokeReq || 0
    ].join('|');
    if (rt._taskKeys[to] !== key || rt.t - (rt._taskAt[to] || -1e9) > 8) {
      data.issuedAt = rt.t;
      rt.send(from, to, 'directive', data, 'voice');
      rt._taskKeys[to] = key;
      rt._taskAt[to] = rt.t;
    }
  }
  function sendOrder(rt, from, to, data) {
    if (!rt._orderKeys) {
      rt._orderKeys = [];
      rt._orderAt = [];
      rt._taskKeys = [];
      rt._taskAt = [];
    }
    var key = [data.objectiveId, data.posture, round(data.x), round(data.z)].join('|');
    if (rt._orderKeys[to] !== key || rt.t - (rt._orderAt[to] || -1e9) > 5) {
      data.issuedAt = rt.t;
      rt.send(from, to, 'directive', data, 'radio');
      rt._orderKeys[to] = key;
      rt._orderAt[to] = rt.t;
    }
  }

  /* ---- context: one bounded snapshot, built from beliefs only ---- */

  function context(rt, i) {
    var f = rt.f,
      I = rt.i,
      t = rt.t;
    var c = {
      rt: rt,
      i: i,
      t: t,
      kind: I.kind[i],
      doctrine: rt.doctrine || defaults,
      role: I.role[i],
      team: I.team[i],
      x: f.x[i],
      z: f.z[i],
      hp: f.hp[i],
      ammo: f.ammo[i],
      stress: f.stress[i],
      strength: f.strength[i],
      morale: f.morale[i],
      contact: false,
      threat: null,
      threatDist: 1e9,
      pressure: 0,
      friends: 0,
      isolated: !!I.isolated[i],
      sawWithdraw: !!I.sawWithdraw[i],
      order: rt.orders[i] || null,
      task: rt.tasks[i] || null,
      underFire: !!I.underFire[i],
      _cover: undefined,
      _coverFor: undefined
    };
    var th = rt.bestTrack(i);
    if (th) {
      c.threat = th;
      c.threatDist = th.d;
      c.contact = th.conf > 0.2;
    }
    c.pressure = rt.pressure(i);
    if (I.underFire[i]) c.contact = true;
    /* Contact is remembered. Ducking into cover breaks sight of the enemy;
       that does not mean the enemy has gone. For 6 s after the last sighting
       or shot he still fights as in contact, so a man who just reached cover
       does not walk straight back out into the same fire (the "leapfrogging"
       of a pinned pair: dash to cover, lose sight, advance, get shot, dash). */
    if (c.contact) f.contactAt[i] = t;
    else if (c.threat && f.contactAt[i] > 0 && t - f.contactAt[i] < 6) c.contact = true;
    c.wounded = c.hp < 60;
    /* Danger: contact is likely even if nobody is in sight yet — any belief
       about the enemy, or closing on an objective that is not ours. A squad in
       danger moves by bounding overwatch, not in a column. */
    c.danger =
      !!c.threat || (!!c.order && c.order.posture !== 'defend' && dist(c.x, c.z, c.order.x, c.order.z) < 160);
    var p = I.parent[i];
    if (p >= 0) {
      var sib = rt.children[p];
      for (var k = 0; k < sib.length; k++) {
        var j = sib[k];
        if (j === i || !I.alive[j]) continue;
        if (dist(c.x, c.z, f.x[j], f.z[j]) < 45) c.friends++;
      }
      if (I.kind[i] === K.SOLDIER) {
        c.parentX = f.x[p];
        c.parentZ = f.z[p];
      }
    }
    if (c.order) {
      c.inOrder = dist(c.x, c.z, c.order.x, c.order.z) <= (c.order.r || 32);
    }
    if (c.task) {
      c.inTask = dist(c.x, c.z, c.task.x, c.task.z) <= (c.task.r || 22);
      /* A man holding the task area from a piece of cover on it (hold picks
         cover up to 34 m from the task centre) is in the task while he goes
         to it. Without this, a small task radius had him advance in, pick a
         spot outside the radius, walk out, and advance in again. */
      var hf = c.rt.f;
      if (
        !c.inTask &&
        c.rt.actionName[c.i] === 'hold' &&
        hf.coverSetAt[c.i] > 0 &&
        c.t - hf.coverSetAt[c.i] <= 10 &&
        dist(hf.coverX[c.i], hf.coverZ[c.i], c.task.x, c.task.z) < 34 &&
        dist(c.x, c.z, c.task.x, c.task.z) < 38
      )
        c.inTask = true;
    }
    /* The casualty he knows of, from this look (the world refreshes it
       every tick while he can see or hear the man). */
    if (I.kind[i] === K.SOLDIER && I.casSub[i] >= 0 && t - f.casAt[i] <= 0.5)
      c.casualty = {
        sub: I.casSub[i],
        x: f.casX[i],
        z: f.casZ[i],
        downed: !!I.casDowned[i],
        hurt: !!I.casHurt[i],
        bleed: f.casBleed[i],
        d: dist(c.x, c.z, f.casX[i], f.casZ[i])
      };
    return c;
  }
  // Running estimate verdicts (I.estVerdict), as the lab names them.
  var VERDICT = ['effective', 'blind', 'losing', 'stalled', 'losing exchange', 'culminated'];
  function estimateOn(rt) {
    return !rt.flags || rt.flags.estimate !== false;
  }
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
    for (var k = 0; k < SEEK_RADII.length && !spot; k++) {
      rt.stats.coverQueries++;
      var res = rt.adapter.cover
        ? rt.adapter.cover(rt.ext[i], tx, tz, SEEK_RADII[k], d.x, d.z, { near: true, back: pressing })
        : null;
      recordCoverWork(rt, res);
      withoutEnemyHouses(c, res);
      if (res && res.spots.length) spot = res.spots[0];
    }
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
    return (spot.x - c.x) * d.x + (spot.z - c.z) * d.z < -3;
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
    return made > 4 && dist(spot.x, spot.z, p.x, p.z) < made - 3;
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
  /* The withdrawal's own action (fallback) is due: a withdrawal order, cut
     off, or he saw his side withdraw. */
  function withdrawing(c) {
    return c.isolated || c.sawWithdraw || (c.task && c.task.roleCode === TASK.withdraw);
  }
  /* withdrawCover: withdrawing, a cover destination more than 2 m farther
     from his rally point than he is undoes the withdrawal. Cover on the way
     back is the withdrawal's own (fallback.run, coverToward). Under fire the
     nearest cover was the spot he had just left, 5 m back: cover outscored
     the withdrawal, at the spot the withdrawal outscored holding it, and he
     went to and fro six times in 16 s (case 1 of both inspections). */
  function undoesWithdrawal(c, spot) {
    if (!spot || c.rt.flags.withdrawCover === false || !withdrawing(c)) return false;
    var f = c.rt.f;
    return dist(spot.x, spot.z, f.safeX[c.i], f.safeZ[c.i]) > dist(c.x, c.z, f.safeX[c.i], f.safeZ[c.i]) + 2;
  }
  /* Where the cover action takes him: the spot he holds, unless one of the
     rules below sets it aside, else fresh cover. start: when the cover
     action began (now, if it is not running yet). Pure: the run commits
     it, and the score judges the same destination. */
  function coverChoice(c, start) {
    var f = c.rt.f,
      I = c.rt.i,
      held = heldSpot(c),
      target = held;
    /* dropNotBack: a spot he took before this cover began (his last
       cover, a stop on the way) is weighed as a fresh one: he does not
       run back to it unless he is under fire. It was what the score had
       not looked at: it chose cover for a spot ahead or aside, and the
       run took him back 17 m to the trench he had left. */
    if (
      target &&
      c.rt.flags.dropNotBack !== false &&
      f.coverSince[c.i] < start &&
      (coverBehind(c, target) || dropHere(c, target))
    )
      target = null;
    // Reached a point in the open (a rush end, a corner stop) and still
    // exposed: that point is done with; find real cover.
    if (target && I.coverKind[c.i] === 1 && dist(c.x, c.z, target.x, target.z) < 1.3 && c.contact)
      target = null;
    var fresh = !target;
    if (fresh) {
      target = pickCover(c);
      // dropNotBack: not back to it; down where he is.
      if (dropHere(c, target)) target = { x: c.x, z: c.z, stance: 'prone', drop: true };
    }
    return { target: target, fresh: fresh, dropHeld: !!held && fresh };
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
        if (shield <= 0.4 || left < need || f.stamina[i] < 0.25 || I.winded[i]) {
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
        if (!held && c.threat) {
          var cov = coverFor(c);
          for (var k = 0; k < cov.spots.length; k++) {
            var sp = cov.spots[k];
            if (dist(c.x, c.z, sp.x, sp.z) > 22) continue;
            if (dist(sp.x, sp.z, c.threat.x, c.threat.z) < c.threatDist - 3) continue;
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
          if (held0 && dist(c.x, c.z, held0.x, held0.z) > 1) {
            c.rt.i.desiredStance[c.i] = 2;
            moveTo(c, held0.x, held0.z, 'crawl');
            return;
          }
          var ax = c.x - c.threat.x,
            az = c.z - c.threat.z,
            ad = Math.sqrt(ax * ax + az * az) || 1,
            S = (c.rt.mapSize || 500) - 6;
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
      id: 'fallback',
      min: 1.4,
      hard: true,
      when: function (c) {
        return withdrawing(c);
      },
      score: function (c) {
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
        /* withdrawCover: withdrawing, no cover back from his rally point:
           judged on the destination the run would take (coverChoice), the
           spot he holds included, ahead of the holding and en-route rules. */
        if (
          c.rt.flags.withdrawCover !== false &&
          withdrawing(c) &&
          undoesWithdrawal(
            c,
            coverChoice(c, c.rt.actionName[c.i] === 'cover' ? c.rt.f.actionStart[c.i] : c.t).target
          )
        )
          return 0;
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
        var ch = coverChoice(c, f.actionStart[c.i]),
          target = ch.target;
        if (ch.dropHeld) f.coverSetAt[c.i] = 0;
        if (ch.fresh && target) commitSpot(c, target);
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
        return !!c.task && c.task.roleCode === TASK.clear && c.task.bld != null;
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
        if (!B) {
          rt.hold(i);
          return;
        }
        /* clearOfCasualty: he does not stand on a friend lying wounded (in
           the room, at the door): his place beside him instead, and if he
           is on one now, he steps off him first. (Pressed onto a man down at
           his corner, he stood on him for seconds.) */
        if (rt.flags.clearOfCasualty !== false && downedNear(c, c.x, c.z, 1.1) >= 0) {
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
        if (inRoom(rt, B, c.x, c.z, 0.6, true)) {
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
    }
  ];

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
  function issueSquadTask(c, roleCode, extra) {
    if ((roleCode === TASK.advance || roleCode === TASK.bound) && smokeWait(c)) {
      roleCode = TASK.support;
      extra = null;
      c.boundTeamNow = -1;
    }
    var rt = c.rt,
      o = squadOrder(c),
      d = orderDir(o);
    var kids = livingChildren(rt, c.i);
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
      sendTask(rt, c.i, j, data);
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
  var RUSH_PAUSE = 2; // s of silence from the base before a man up in a rush gets down (boundOnFire): about a bolt-action cycle
  /* A bound is covered by shots that physically left a weapon, not by a
     support task or fire intention. One second spans a rifle cycle and the
     squad's contact heartbeat without turning this into another lease.
     (w: another window, in s.) */
  function teamFiring(rt, sq, team, t, w) {
    var kids = rt.children[sq];
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if (
        rt.i.alive[j] &&
        rt.i.team[j] === team &&
        rt.f.lastFiredAt[j] > 0 &&
        t - rt.f.lastFiredAt[j] <= (w || 1)
      )
        return true;
    }
    return false;
  }
  function segmentDistance(ax, az, bx, bz, px, pz) {
    var dx = bx - ax,
      dz = bz - az,
      l2 = dx * dx + dz * dz || 1,
      u = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    return dist(ax + dx * u, az + dz * u, px, pz);
  }
  /* Smoke execution and lifetime belong to the world. The squad may treat a
     delivered cloud as protection only when that cloud intersects this bound. */
  function smokeCovers(rt, sq, t, ax, az, bx, bz) {
    var result = rt.smokeResults[sq];
    return !!(
      result &&
      result.status === 'landed' &&
      t >= result.readyAt &&
      t < result.expiresAt &&
      segmentDistance(ax, az, bx, bz, result.x, result.z) <= 8
    );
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
      f.smokeWant[i] = t;
      rt.smokePending[i] = t;
      rt.smokeResults[i] = null;
      f.smokeX[i] = best.x + (near.x - best.x) * 0.35;
      f.smokeZ[i] = best.z + (near.z - best.z) * 0.35;
      rt.trace(i, 'replan', 'smoke-the-lane');
      c.boundTeamNow = -1;
      issueSquadTask(c, TASK.support);
      // The next token decision waits for the delivered outcome, not a guessed delay.
      return null;
    }
    return best;
  }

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
        return estimateOn(c.rt) && f.culminatedAt[c.i] > 0 && c.t - f.culminatedAt[c.i] < 30;
      },
      score: function () {
        return 1.35;
      },
      why: function () {
        return 'attack-culminated';
      },
      run: function (c) {
        var rt = c.rt,
          f = rt.f;
        rt.i.boundState[c.i] = 0;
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
        var B = c.rt.adapter.buildingNear(c.order.x, c.order.z, 20);
        if (!B) return false;
        c._bld = B;
        // Hysteresis: start within 70 m, keep at it until 100 m, so the squad
        // centre drifting across one line does not flip the men between their
        // stack points and their bound points.
        return dist(c.x, c.z, B.x, B.z) < (c.rt.actionName[c.i] === 'clear' ? 100 : 70);
      },
      score: function (c) {
        /* Above any bound (up to ~1.26 with an aggressive doctrine): a squad
           in contact at its building keeps clearing or holding it instead of
           flipping to bounds outside. Only a withdrawal (1.25+) overrides. */
        return c.order.posture === 'defend' ? 1.2 : 1.3;
      },
      why: function (c) {
        return c.order.posture === 'defend' ? 'occupy-building' : 'clear-building';
      },
      run: function (c) {
        var rt = c.rt,
          B = c._bld || rt.adapter.buildingNear(c.order.x, c.order.z, 20);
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
          if (th && th.src === 0 && th.conf > 0.5) return false;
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
          patrol = [];
        for (var k = 0; k < kids.length && patrol.length < 1; k++)
          if (I.role[kids[k]] === 2) patrol.push(kids[k]);
        for (var k2 = 0; k2 < kids.length && patrol.length < 2; k2++) {
          var j0 = kids[k2];
          if (patrol.indexOf(j0) < 0 && I.role[j0] !== 3 && I.role[j0] !== 1) patrol.push(j0);
        }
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
        culm = culminatedAt(rt, force, o.id) ? 0.9 : 0;
      s += w * (value - travel - threat - culm);
      terms.push({
        obj: o.id,
        value: +(w * value).toFixed(2),
        travel: -(w * travel).toFixed(2),
        threat: -(w * threat).toFixed(2),
        culminated: -(w * culm).toFixed(2)
      });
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
      sent: old ? old.sent : Object.create(null), // squad -> the objective he last ordered it to
      reserve: reserve,
      reserveOut: reserveOut,
      reserveWhy: old ? old.reserveWhy : null,
      held: heldBy(rt, force),
      focus: same ? old.focus : null,
      progress: same ? old.progress : null, // the main effort's ground toward its objective {t, d}
      history: old ? old.history : [],
      rev: old ? old.rev : 0 // re-briefs so far (the history keeps the last 24)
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
    if (r && r.strength < 0.3) return false;
    return !(r && r.culminated && r.culminated.obj === P.focus && rt.t - r.culminated.t < 150);
  }
  function fillEffort(rt, force, P) {
    var keep = [];
    for (var k = 0; k < P.effort.length; k++)
      if (effortFit(rt, force, P, P.effort[k])) keep.push(P.effort[k]);
    P.effort = keep;
    if (!P.focus) return;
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
    if (P.reserve >= 0 && rt.i.alive[P.reserve] && P.effort.indexOf(P.reserve) < 0) P.effort.push(P.reserve);
    logPlan(P, { t: +rt.t.toFixed(1), why: 'reserve in: ' + why, id: P.id, score: P.score, kept: true });
    rt.trace(force, 'reserve', why);
  }
  function reserveTrigger(rt, force, P) {
    if (P.reserveOut || P.reserve < 0 || !rt.i.alive[P.reserve]) return null;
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
        if (r.contact) fighting = true;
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
      mine = sideOf(rt, force),
      broken = planBroken(rt, force, P);
    if (broken) P = commitPlan(rt, force, broken);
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
          j === P.reserve && !P.reserveOut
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
      rev: P.rev
    };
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

  /* ---- post: weapon + posture channels, reports, isolation ---- */

  /* The nearest enemy he sees right now (a sighting from this look), for
     aimed fire when his main threat is something else: a heard position, a
     told one, an older sighting. Null if he sees nobody. */
  function freshSighting(c) {
    var rt = c.rt,
      base = c.i * 8,
      best = null;
    for (var k = 0; k < 8; k++) {
      var j = base + k;
      if (rt.tr.sub[j] < 0 || rt.tr.src[j] !== 0 || c.t - rt.tr.seen[j] >= 0.35) continue;
      var d = dist(c.x, c.z, rt.tr.x[j], rt.tr.z[j]);
      if (!best || d < best.d)
        best = { sub: rt.tr.sub[j], x: rt.tr.x[j], z: rt.tr.z[j], d: d, src: 0, seen: rt.tr.seen[j] };
    }
    return best;
  }

  /* A medic's smoke (medicSmoke): a man down whom the enemy can see where
     he lies, the medic going to him within 40 m, nothing screening him yet.
     The grenade goes 7 m out from the man toward the enemy, where the cloud
     (8 m across) stands between them; within 5-40 m of the medic. Null if
     there is nothing to screen. */
  function medicScreen(c, name) {
    var rt = c.rt,
      f = rt.f,
      cs = c.casualty;
    if (
      !rt.flags.medicSmoke ||
      c.role !== ROLE.medic ||
      name !== 'treat' ||
      !cs ||
      !cs.downed ||
      cs.sub === c.i ||
      cs.d > 40 ||
      !c.contact ||
      !c.threat ||
      f.smokes[c.i] <= 0 ||
      c.t < f.smokeAt[c.i] ||
      !rt.adapter.exposure ||
      !rt.adapter.screened
    )
      return null;
    var tx = c.threat.x - cs.x,
      tz = c.threat.z - cs.z,
      tl = Math.sqrt(tx * tx + tz * tz);
    if (tl < 15 || tl > 150) return null;
    if (rt.adapter.screened(c.threat.x, c.threat.z, cs.x, cs.z)) return null;
    if (!rt.adapter.exposure(cs.x, cs.z, [c.threat])) return null;
    var p = { x: cs.x + (tx / tl) * 7, z: cs.z + (tz / tl) * 7 },
      md = dist(c.x, c.z, p.x, p.z);
    return md >= 5 && md <= 40 ? p : null;
  }

  /* wallGrenade: within 30 m of an enemy believed behind a wall, hedge or
     tree from him, or in a hole (the world's burst test from where he
     stands, and the grenade's value there 0.6 or more), he bombs the place
     though he is less sure of the man than for a shot: heard or told,
     confidence over 0.3. Defenders behind walls are seldom seen. */
  function wallTarget(c) {
    var th = c.threat,
      rt = c.rt,
      A = rt.adapter;
    if (
      rt.flags.wallGrenade === false ||
      !th ||
      th.d > 30 ||
      !(th.conf > 0.3) ||
      !A.grenadeValue ||
      !A.shieldedFrom
    )
      return false;
    return A.grenadeValue(rt.ext[c.i], th.x, th.z) >= 0.6 && A.shieldedFrom(rt.ext[c.i], th.x, th.z);
  }

  function postSoldier(c) {
    noteTrail(c);
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      name = rt.actionName[c.i];
    I.fire[c.i] = 0;
    I.target[c.i] = -1;
    if (name !== 'break' && name !== 'fallback' && c.threat && c.ammo > 0) {
      /* Aimed fire only at a man seen in this look (a seen track ages: a
         remembered sighting is shot at as suppression, at where he was). */
      var aimAt =
        c.threat.sub >= 0 && c.threat.src === 0 && c.t - c.threat.seen < 0.35 ? c.threat : freshSighting(c);
      if (aimAt && aimAt.d < 115) {
        I.fire[c.i] = 1;
        I.target[c.i] = aimAt.sub;
        c.aimAt = aimAt;
      } else if (
        c.threat.conf > 0.45 &&
        (c.role === ROLE.gunner ||
          c.role === ROLE.sergeant ||
          c.underFire ||
          (c.task && c.task.roleCode === TASK.support && c.task.boundX != null))
      ) {
        I.fire[c.i] = 2; // suppression on a last-known point
        f.fireX[c.i] = c.threat.x;
        f.fireZ[c.i] = c.threat.z;
      }
    }
    /* Nobody on his feet to shoot at, and an enemy lying wounded within
       25 m in front of him (finishOff): he finishes him. The fighters come
       first. */
    var downE = rt.flags.finishOff && rt.downEnemy ? rt.downEnemy[c.i] : null;
    if (
      downE &&
      I.fire[c.i] !== 1 &&
      c.ammo > 0 &&
      c.role !== ROLE.medic &&
      name !== 'break' &&
      name !== 'fallback' &&
      name !== 'grenade'
    ) {
      I.fire[c.i] = 1;
      I.target[c.i] = downE.sub;
      c.aimAt = { sub: downE.sub, x: downE.x, z: downE.z, d: downE.d };
    }
    var coverNow = c.contact ? coverFor(c) : null;
    /* Posture. Moving: what the move asked for (crawl is prone). Still and
       behind real cover: crouched behind it. Still, in contact, and nothing
       between him and the enemy: flat on the ground. Otherwise as asked. */
    var want = I.desiredStance[c.i],
      sheltered = !!(coverNow && coverNow.sheltered),
      prev = I.stance[c.i],
      next,
      peekToggled = false,
      cycling = false,
      behindWall = sheltered && !!coverNow.hide;
    /* rushKneel: stopped in a rush for his base's fire, not under fire
       himself: he kneels, ready to go on, in cover or not, for 2 s before
       he goes flat (or ducks behind his wall). Down at every pause in the
       base's fire and up again was the bobbing of the strict 1 s rule. */
    var rushWait = rt.rushWait && rt.rushWait[c.i] >= 0 ? c.t - rt.rushWait[c.i] : -1;
    // Moving again, out of the bound, or flat under fire: the wait is over.
    if (rushWait >= 0 && (name !== 'bound' || I.move[c.i] || c.underFire || rushWait >= 2))
      rt.rushWait[c.i] = rushWait = -1;
    if (I.move[c.i]) next = I.moveMode[c.i] === 0 ? 2 : want >= 0 ? Math.min(want, 1) : c.contact ? 1 : 0;
    else if (rushWait >= 0) next = 1;
    else if (behindWall) {
      /* Fire and duck behind a wall: up at the lowest posture that sees over
         it for 3-6 s of shooting, then down in the posture that hides him
         (longer when he is being shot at). The cycle has fixed phases, so
         posture changes every few seconds, never every think. */
      var hideS = coverNow.hide === 'prone' ? 2 : 1,
        fireS = coverNow.fire === 'stand' ? 0 : coverNow.fire === 'crouch' ? 1 : -1,
        canPeek =
          c.contact &&
          fireS >= 0 &&
          c.ammo > 0 &&
          name !== 'break' &&
          name !== 'grenade' &&
          name !== 'fallback';
      if (!canPeek) I.peekUp[c.i] = 0;
      else if (c.underFire) {
        /* Suppression buys movement by keeping a covered defender below the
           parapet. Use the existing under-fire lifetime: do not let an old
           peek phase keep him exposed, and do not add another timer. */
        peekToggled = !!I.peekUp[c.i];
        I.peekUp[c.i] = 0;
      } else if (c.t >= f.peekUntil[c.i]) {
        I.peekUp[c.i] = I.peekUp[c.i] ? 0 : 1;
        f.peekUntil[c.i] =
          c.t +
          (I.peekUp[c.i]
            ? c.underFire
              ? rt.rng.range(2, 3.5)
              : rt.rng.range(3, 6)
            : c.underFire
              ? rt.rng.range(2.5, 4.5)
              : rt.rng.range(1.2, 2.5));
        peekToggled = true;
      }
      next = I.peekUp[c.i] ? fireS : Math.max(hideS, want);
      cycling = canPeek;
      if (!I.peekUp[c.i]) I.fire[c.i] = 0; // ducked: he cannot see to shoot
    } else if (sheltered) next = want >= 0 ? want : 1;
    else if (c.contact && c.threatDist < 160) next = 2;
    else if (want >= 0) next = want;
    else next = c.contact ? 1 : 0;
    /* Indoors a man kneels at a window or corner; a room has no space to
       lie out flat (his legs went through the walls). Only a grenade puts
       him on the floor. */
    if (next === 2 && name !== 'grenade' && coverNow && coverNow.feature === 'floor') next = 1;
    /* At a window post he is up at the window, watching and firing, unless
       he is in the fight's duck cycle (up to fire, down below the sill) or
       rounds are coming in (down below the sill, if there is no wall beside
       it to step to). Ducked out of a fight he saw nothing: men sat below
       the sill all battle, blind, never seeing the enemy to start one. */
    var atPost = !I.move[c.i] && rt.adapter.postAt ? rt.adapter.postAt(c.x, c.z) : null;
    if (
      atPost &&
      atPost.kind === 'window' &&
      !cycling &&
      name !== 'break' &&
      name !== 'grenade' &&
      name !== 'fallback'
    )
      next = c.underFire ? 1 : 0;
    /* Posture hysteresis: getting down is quick (0.3 s), getting up again
       waits 0.8 s, so a flickering threat or cover judgement cannot make
       him bob. Moving, a grenade, panic and the duck cycle change it at once. */
    if (next !== prev) {
      var held = c.t - f.stanceAt[c.i];
      if (
        I.move[c.i] ||
        peekToggled ||
        name === 'grenade' ||
        name === 'break' ||
        held >= (next > prev ? 0.3 : 0.8)
      ) {
        I.stance[c.i] = next;
        f.stanceAt[c.i] = c.t;
      }
    }

    /* A man sprinting (a rush to cover, a bound) runs: he does not fire, and he
       faces where he runs. Walking or holding, he fights: he faces the threat
       and the world only lets him fire once his body has turned onto it. */
    if (I.move[c.i] && I.moveMode[c.i] === 2) I.fire[c.i] = 0;
    var sprinting = I.move[c.i] && I.moveMode[c.i] === 2;
    if (c.threat && (c.threat.src === 0 || c.contact)) {
      f.lastEnemyX[c.i] = c.threat.x;
      f.lastEnemyZ[c.i] = c.threat.z;
      f.lastEnemyAt[c.i] = c.t;
    }
    var recentEnemy = f.lastEnemyAt[c.i] > 0 && c.t - f.lastEnemyAt[c.i] < 45;
    var breakSighting = name === 'break' ? freshSighting(c) : null;
    /* A breaking crawler with no man currently in sight has nobody to cover
       with his rifle. Face the accepted retreat goal so the movement owner
       gets head-first crawl pace instead of the backward multiplier. */
    if (name === 'break' && I.move[c.i] && I.moveMode[c.i] === 0 && !breakSighting) {
      var breakGoal = rt.goalResults[c.i];
      rt.face(
        c.i,
        breakGoal && breakGoal.status === 'accepted' ? breakGoal.x : f.intentX[c.i],
        breakGoal && breakGoal.status === 'accepted' ? breakGoal.z : f.intentZ[c.i]
      );
    }
    // Beside a window under fire, his back to the wall: he faces the room.
    else if (
      rt.winSide &&
      rt.winSide[c.i] &&
      rt.winSide[c.i].beside &&
      !I.move[c.i] &&
      dist(c.x, c.z, rt.winSide[c.i].cover.x, rt.winSide[c.i].cover.z) < 0.6
    ) {
      I.fire[c.i] = 0;
      rt.face(c.i, rt.winSide[c.i].cover.lookX, rt.winSide[c.i].cover.lookZ);
    }
    // He turns to the man he is shooting at, else to the threat he believes in.
    else if (breakSighting && !sprinting) rt.face(c.i, breakSighting.x, breakSighting.z);
    else if (c.aimAt && I.fire[c.i] === 1 && !sprinting) rt.face(c.i, c.aimAt.x, c.aimAt.z);
    // At a window or door post with no threat to watch: he looks out of it,
    // not through the wall at his sector.
    else if (atPost && !c.threat) rt.face(c.i, c.x + atPost.nx * 20, c.z + atPost.nz * 20);
    else if (c.threat && c.contact && !sprinting) rt.face(c.i, c.threat.x, c.threat.z);
    else if (c.t < f.lookUntil[c.i] && !sprinting) rt.face(c.i, f.lookX[c.i], f.lookZ[c.i]);
    // Out of sight is not gone: he keeps watching where the enemy was.
    else if (recentEnemy && !I.move[c.i]) rt.face(c.i, f.lastEnemyX[c.i], f.lastEnemyZ[c.i]);
    else rt.clearAim(c.i);

    /* Fire he only heard goes up the chain too: "shots, over there". The
       squad leader can then turn the squad toward it or send men to look. */
    if (c.threat && c.threat.src === 2 && c.threat.conf > 0.2 && c.t - f.heardReportAt[c.i] > 3) {
      var hp = I.parent[c.i];
      if (hp >= 0) {
        rt.send(
          c.i,
          hp,
          'contact',
          { sub: -2, x: c.threat.x, z: c.threat.z, conf: 0.3, observedAt: c.threat.seen, sentAt: c.t },
          'voice'
        );
        f.heardReportAt[c.i] = c.t;
      }
    }

    if (coverNow && coverNow.sheltered && !c.underFire) f.stress[c.i] = clamp(f.stress[c.i] - 0.018, 0, 1);
    if (c.friends >= 2 && !c.underFire) f.stress[c.i] = clamp(f.stress[c.i] - 0.006, 0, 1);

    var clearFrag = name === 'clear' && I.throw[c.i] === 1; // the entry frag, set by the action
    if (!clearFrag) I.throw[c.i] = 0;
    if (
      !clearFrag &&
      name !== 'break' &&
      name !== 'fallback' &&
      name !== 'grenade' &&
      f.grenades[c.i] > 0 &&
      c.t >= f.throwAt[c.i] &&
      (I.parent[c.i] < 0 || c.t - f.squadGrenadeAt[I.parent[c.i]] >= 7) &&
      c.threat &&
      (c.threat.src === 0 || c.threat.conf > 0.5 || wallTarget(c)) &&
      c.threat.d > 8 &&
      c.threat.d < GRENADE_REACH
    ) {
      var value = rt.adapter.grenadeValue ? rt.adapter.grenadeValue(rt.ext[c.i], c.threat.x, c.threat.z) : 0;
      var safe = true;
      var parent = I.parent[c.i];
      if (parent >= 0) {
        var sib = rt.children[parent];
        for (var s = 0; s < sib.length; s++) {
          var j = sib[s];
          if (j === c.i || !I.alive[j]) continue;
          if (dist(f.x[j], f.z[j], c.threat.x, c.threat.z) < 4.5) {
            safe = false;
            break;
          }
        }
      }
      /* A grenade is for an enemy the rifle cannot reach: in a hole, a
         trench, a building or behind a wall (value >= 0.6), or one close
         enough that a throw beats a shot (inside 20 m). A man in the open at
         30 m is shot, not bombed. */
      /* And it has to get there: he pictures the lob. If it would strike a
         wall, roof or tree and drop short of the enemy (more than 5 m off,
         or within 12 m of himself), he does not throw. */
      if (safe && rt.adapter.grenadeLands) {
        var land = rt.adapter.grenadeLands(rt.ext[c.i], c.threat.x, c.threat.z);
        if (land && (dist(land.x, land.z, c.threat.x, c.threat.z) > 5 || dist(land.x, land.z, c.x, c.z) < 12))
          safe = false;
        /* Nor with any friend, of any squad, within 9 m of where it will
           burst: the squad check above missed other squads' men, and men
           were killed by their own side's grenades. A friend lying wounded
           (downedClear) counts too, within 13 m: the burst still reaches a
           prone man out to 12 m, and a man down has little left. */
        if (safe && land)
          for (var fj = 0; fj < rt.n; fj++) {
            if (fj === c.i || I.kind[fj] !== 0 || I.side[fj] !== I.side[c.i]) continue;
            var lyingDown = !I.alive[fj] && rt.actionName[fj] === 'down' && rt.flags.downedClear !== false;
            if (!I.alive[fj] && !lyingDown) continue;
            if (dist(f.x[fj], f.z[fj], land.x, land.z) < (lyingDown ? 13 : 9)) {
              safe = false;
              break;
            }
          }
      }
      if (safe && (value >= 0.6 || c.threat.d < 20)) {
        I.throw[c.i] = 1;
        f.throwX[c.i] = c.threat.x;
        f.throwZ[c.i] = c.threat.z;
        if (parent >= 0) f.squadGrenadeAt[parent] = c.t;
      }
    }

    I.smoke[c.i] = 0;
    rt.smokeIntents[c.i] = null;
    /* The squad leader asked for smoke on a fire lane: the first man of the
       base of fire with a smoke grenade throws it. One per request. */
    /* The request is read from his delivered task (sent through the
       message stream, with its delay and range), not from the leader's
       state: a man out of contact with his leader never hears of it. */
    var sp0 = I.parent[c.i],
      stk = c.task,
      screen = medicScreen(c, name);
    if (screen) {
      I.smoke[c.i] = 1;
      f.smokeX[c.i] = screen.x;
      f.smokeZ[c.i] = screen.z;
      rt.smokeIntents[c.i] = { screen: true };
    } else if (
      c.role !== ROLE.medic &&
      sp0 >= 0 &&
      stk &&
      stk.smokeReq > 0 &&
      stk.roleCode === TASK.support &&
      c.t - stk.smokeReq < 20 &&
      f.smokes[c.i] > 0 &&
      c.t >= f.smokeAt[c.i] &&
      name !== 'break' &&
      name !== 'grenade' &&
      dist(c.x, c.z, stk.smokeX, stk.smokeZ) > 6 &&
      dist(c.x, c.z, stk.smokeX, stk.smokeZ) < 70
    ) {
      I.smoke[c.i] = 1;
      f.smokeX[c.i] = stk.smokeX;
      f.smokeZ[c.i] = stk.smokeZ;
      rt.smokeIntents[c.i] = { request: stk.smokeReq, parent: sp0 };
    } else if (
      c.role !== ROLE.medic &&
      name !== 'break' &&
      name !== 'fallback' &&
      f.smokes[c.i] > 0 &&
      c.t >= f.smokeAt[c.i] &&
      c.contact &&
      c.underFire &&
      c.threat &&
      c.threat.d > 18 &&
      c.threat.d < 95 &&
      (I.parent[c.i] < 0 || c.t - f.squadSmokeAt[I.parent[c.i]] >= 12)
    ) {
      var sdx = c.threat.x - c.x,
        sdz = c.threat.z - c.z,
        sd = Math.sqrt(sdx * sdx + sdz * sdz) || 1;
      var reach = Math.min(24, c.threat.d * 0.55);
      I.smoke[c.i] = 1;
      f.smokeX[c.i] = c.x + (sdx / sd) * reach;
      f.smokeZ[c.i] = c.z + (sdz / sd) * reach;
      // The world records the cooldown only if the action executes.
    }

    if (c.threat && c.threat.src === 0 && c.threat.sub >= 0) {
      var p = I.parent[c.i];
      if (p >= 0 && c.t - f.reportAt[c.i] > 1.5) {
        rt.send(
          c.i,
          p,
          'contact',
          {
            sub: c.threat.sub,
            x: c.threat.x,
            z: c.threat.z,
            vx: c.threat.vx,
            vz: c.threat.vz,
            conf: c.threat.conf,
            observedAt: c.threat.seen,
            sentAt: c.t
          },
          'voice'
        );
        f.reportAt[c.i] = c.t;
      }
    }

    /* The cut-off checklist: only when he has no friend near and nothing has
       been seen or heard for a while. A callout is a real message with a real
       answer window; it can be late in a busy fight, never a fixed timer. */
    var alone = c.friends === 0 && c.t - f.lastSeenFriend[c.i] > 6 && c.t - f.lastHeardFriend[c.i] > 6;
    if (!c.isolated && !c.sawWithdraw && alone && name !== 'break') {
      if (!f.answerWait[c.i]) {
        rt.broadcast(c.i, 'callout', {}, 45);
        f.answerWait[c.i] = c.t;
      } else if (c.t - f.answerWait[c.i] > 3.5) {
        I.isolated[c.i] = 1;
        f.answerWait[c.i] = 0;
        rt.trace(c.i, 'isolated', 'no-answer');
        if (rt.metrics) rt.metrics.isolations++;
        rt.schedule(c.i, c.t + 0.05);
      }
    } else if (!alone) {
      f.answerWait[c.i] = 0;
    }
  }

  /* ---- running estimate ----
     Every leader's standing question: is what we are doing working? A
     soldier asks it every 15 s in contact, a squad every 40 s. The answers
     come only from what each knows: rounds he saw strike, enemies he saw
     fall, shots he fired, blood he lost, ground the squad gained. */
  var SOLDIER_WINDOW = 15,
    SQUAD_WINDOW = 40;
  function soldierEstimate(c) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      i = c.i;
    if (!estimateOn(rt) || c.role === ROLE.medic) return;
    if (!c.contact) {
      f.estAt[i] = 0;
      I.estVerdict[i] = 0;
      return;
    }
    if (!(f.estAt[i] > 0)) {
      f.estAt[i] = c.t;
      f.estHits[i] = f.hitsScored[i] + 2 * f.downsSeen[i];
      f.estShots[i] = f.shotsFired[i];
      f.estHp[i] = c.hp;
      return;
    }
    if (c.t - f.estAt[i] < SOLDIER_WINDOW) return;
    var effect = f.hitsScored[i] + 2 * f.downsSeen[i] - f.estHits[i],
      fired = f.shotsFired[i] - f.estShots[i],
      lost = f.estHp[i] - c.hp,
      saw = c.t - f.sawAt[i] < SOLDIER_WINDOW,
      v = 0;
    /* Blind means out of a fight his own men are in: squadmates within
       45 m firing in the last 5 s (he hears and sees that), the enemy
       believed within rifle range, and he neither saw them nor fired.
       A man hearing distant gunfire with nobody near him engaged is not
       blind; he is just not in it yet. */
    var matesFiring = false,
      p = I.parent[i];
    if (p >= 0 && c.threat && c.threat.d < 110) {
      var sib = rt.children[p];
      for (var k = 0; k < sib.length && !matesFiring; k++) {
        var j = sib[k];
        if (j !== i && I.alive[j] && c.t - f.lastFiredAt[j] < 5 && dist(c.x, c.z, f.x[j], f.z[j]) < 45)
          matesFiring = true;
      }
    }
    if (!saw && fired < 3 && matesFiring) v = 1;
    else if (effect === 0 && lost >= 15) v = 2; // losing: taking it, giving nothing
    if (v !== I.estVerdict[i] && v) rt.trace(i, 'estimate', VERDICT[v]);
    I.estVerdict[i] = v;
    f.estAt[i] = c.t;
    f.estHits[i] = f.hitsScored[i] + 2 * f.downsSeen[i];
    f.estShots[i] = f.shotsFired[i];
    f.estHp[i] = c.hp;
  }
  /* The squad's estimate, from its own men: blood lost (the dead and the
     men down count as all of theirs), what their fire achieved, and the
     ground gained toward the objective. An assault that gains under 8 m in
     40 s is static; static and nobody hurt and nothing hit is stalled;
     static and losing more than it inflicts is a losing exchange. Two
     losing windows running, with the squad under 60%, and the attack has
     culminated: it breaks contact and the company sends it elsewhere. */
  function squadEffect(rt, sq) {
    var kids = rt.children[sq],
      e = 0;
    for (var k = 0; k < kids.length; k++) e += rt.f.hitsScored[kids[k]] + 2 * rt.f.downsSeen[kids[k]];
    return e;
  }
  function squadEstimate(c) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i,
      i = c.i,
      o = c.order;
    if (!estimateOn(rt)) return;
    if (!c.contact || !o) {
      f.estAt[i] = 0;
      f.estBad[i] = 0;
      if (!c.contact) I.estVerdict[i] = 0;
      return;
    }
    var hp = teamHp(rt, i, 0) + teamHp(rt, i, 1),
      eff = squadEffect(rt, i),
      dObj = dist(c.x, c.z, o.x, o.z);
    if (!(f.estAt[i] > 0)) {
      f.estAt[i] = c.t;
      f.estHp[i] = hp;
      f.estHits[i] = eff;
      f.estDist[i] = dObj;
      return;
    }
    if (c.t - f.estAt[i] < SQUAD_WINDOW) return;
    var lost = f.estHp[i] - hp,
      effect = eff - f.estHits[i],
      gained = f.estDist[i] - dObj,
      assault = o.posture !== 'defend' && !c.inOrder,
      v = 0;
    if (assault && gained < 8) {
      if (lost >= 30 && effect * 30 < lost) v = 4;
      else if (lost < 10 && effect === 0) v = 3;
    }
    f.estBad[i] = v === 4 ? f.estBad[i] + 1 : 0;
    if (v === 4 && f.estBad[i] >= 2 && c.strength < 0.6) v = 5;
    I.estVerdict[i] = v;
    f.estAt[i] = c.t;
    f.estHp[i] = hp;
    f.estHits[i] = eff;
    f.estDist[i] = dObj;
    if (!v) return;
    rt.trace(i, 'estimate', VERDICT[v]);
    if (rt.metrics) rt.metrics.estimateReplans++;
    if (v === 3) {
      // Going nowhere and nobody shooting: stop waiting, take a flank now.
      f.failN[i] = Math.max(f.failN[i] || 0, 1);
      f.holdUntil[i] = c.t;
      f.tokenRest[i] = c.t;
    } else if (v === 4) {
      // Trading badly from where they are: a different axis, under smoke.
      f.failN[i] = Math.max((f.failN[i] || 0) + 1, 2);
      f.avoidAng[i] = f.planAng[i];
      f.avoidUntil[i] = c.t + 60;
      f.holdUntil[i] = c.t;
    } else if (v === 5) {
      f.culminatedAt[i] = c.t;
      rt.culminated[i] = { obj: o.objectiveId || null, t: c.t };
      f.estBad[i] = 0;
      if (rt.metrics) rt.metrics.culminations++;
    }
  }

  function postSquad(c) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i;
    // A calm squad's position is its rally point, except while it is
    // falling back to a rally point chosen for the withdrawal.
    if (!c.contact && c.strength > 0.5 && c.t - f.safeAt[c.i] > 2 && rt.actionName[c.i] !== 'withdraw') {
      f.safeX[c.i] = c.x;
      f.safeZ[c.i] = c.z;
      f.safeAt[c.i] = c.t;
    }
    /* A bound is dropped only when the squad is out of danger altogether.
       Bounding overwatch runs before contact: clearing it whenever there was
       no contact restarted it every think, 35 m ahead of wherever the squad
       stood, so it could never be completed (881 started, 62 finished). */
    if (!c.contact && !c.danger) {
      I.boundState[c.i] = 0;
      I.boundTeam[c.i] = -1;
    }
    var p = I.parent[c.i];
    if (p >= 0 && c.t - f.sitrepAt[c.i] > rt.cfg.sitrepEvery) {
      var nearest = null,
        nd = 1e9;
      var it = rt.objectives.values();
      for (var step = it.next(); !step.done; step = it.next()) {
        var o = step.value,
          d = dist(c.x, c.z, o.x, o.z);
        if (d < nd) {
          nd = d;
          nearest = o.id;
        }
      }
      rt.send(
        c.i,
        p,
        'sitrep',
        {
          x: c.x,
          z: c.z,
          strength: c.strength,
          stress: c.morale,
          contact: c.threat ? { x: c.threat.x, z: c.threat.z, conf: c.threat.conf } : null,
          objective: nearest,
          status: rt.actionName[c.i],
          culminated: rt.culminated[c.i] || null
        },
        'radio'
      );
      f.sitrepAt[c.i] = c.t;
    }
  }

  function post(c) {
    if (c.kind === K.SOLDIER) {
      postSoldier(c);
      soldierEstimate(c);
    } else if (c.kind === K.SQUAD) {
      postSquad(c);
      squadEstimate(c);
    }
  }

  /* The record of one decision, built in think from the context and the
     scores that decision used. Plain values only. */
  function record(rt, i, c, rows, committed) {
    rows = rows.slice().sort(function (a, b) {
      return b.score - a.score;
    });
    return {
      id: rt.ext[i],
      kind: ['soldier', 'squad', 'force'][c.kind],
      action: rt.actionName[i],
      commitmentLeft: +Math.max(0, rt.f.commitUntil[i] - rt.t).toFixed(2),
      contact: c.contact,
      pressure: +c.pressure.toFixed(2),
      strength: +c.strength.toFixed(2),
      morale: +c.morale.toFixed(2),
      stress: +c.stress.toFixed(2),
      friends: c.friends,
      isolated: c.isolated,
      threat: c.threat
        ? {
            sub: c.threat.sub,
            x: +c.threat.x.toFixed(1),
            z: +c.threat.z.toFixed(1),
            distance: +c.threat.d.toFixed(1),
            confidence: +c.threat.conf.toFixed(2),
            source: ['seen', 'told', 'heard'][c.threat.src],
            age: +(rt.t - c.threat.seen).toFixed(1)
          }
        : null,
      order: rt.orders[i] || null,
      task: rt.tasks[i] || null,
      estimate: VERDICT[rt.i.estVerdict[i]] || 'effective',
      casualty: c.casualty
        ? { sub: c.casualty.sub, downed: c.casualty.downed, distance: +c.casualty.d.toFixed(1) }
        : null,
      t: +rt.t.toFixed(2),
      committed: committed,
      candidates: rows
    };
  }

  return {
    ROLE: ROLE,
    TASK: TASK,
    defaults: defaults,
    doctrine: doctrine,
    context: context,
    prepare: prepare,
    brief: brief,
    record: record,
    VERDICT: VERDICT,
    post: post,
    coverFor: coverFor,
    formationPoint: formationPoint,
    tables: [soldier, squad, force]
  };
});
