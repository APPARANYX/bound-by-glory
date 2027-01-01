/* G4b6. Squad-local decisions. Reports cannot assign units or confirm HQ relief. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/tactics.js'));
  else root.BraidMutualSupport = factory(root.BraidTacticsCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';
  const { dist, ROLE, TASK, livingChildren, screenSmokes, sendTask } = Core;
  const fresh = (now, then, age) => Number.isFinite(then) && then >= 0 && then <= now && now - then <= age;
  const usable = (rt, j) => rt.adapter.boundMember?.(rt.ext[j], rt.f.x[j], rt.f.z[j]) === true;
  function inventory(rt, kids) {
    return kids
      .filter(j => rt.i.role[j] !== ROLE.medic && screenSmokes(rt, j) > 0 && usable(rt, j))
      .reduce((n, j) => n + screenSmokes(rt, j), 0);
  }
  function share(c, report) {
    const { rt, i, t, order: o } = c,
      a = report.reaction;
    if (!a || !o || !fresh(t, a.observedAt, 6) || t >= o.expiresAt || a.kind === 'eyes') return;
    const contact =
      c.threat && fresh(t, c.threat.seen, 6)
        ? {
            x: c.threat.x,
            z: c.threat.z,
            conf: c.threat.conf,
            seen: c.threat.seen
          }
        : null;
    const msg = {
      epoch: rt.epoch,
      hq: rt.i.parent[i],
      sentAt: t,
      at: a.at,
      until: o.expiresAt,
      x: o.x,
      z: o.z,
      r: o.r || 20,
      kind: a.kind,
      partner: a.partner,
      status: a.status,
      observedAt: a.observedAt,
      withdraw: o.mission === 'pullBackObserve',
      smoke: inventory(rt, livingChildren(rt, i)),
      contact
    };
    // Use the runtime voice channel. A squad outside earshot receives no hint.
    rt.broadcast(i, 'peer-support', msg, 90);
  }
  function partnerReport(c) {
    const { rt, i, t, order: o } = c;
    if (!o?.reactionPartner) return null;
    const j = rt.idOf(o.reactionPartner),
      m = rt.peerReports?.[i]?.[j];
    if (
      !m ||
      !(o.reactionKind === 'helper' ? ['awaitHelp', 'rendezvous'].includes(m.kind) : m.kind === 'helper') ||
      !rt.i.alive[j] ||
      rt.i.parent[j] !== rt.i.parent[i] ||
      m.hq !== rt.i.parent[i] ||
      m.epoch !== rt.epoch ||
      m.partner !== rt.ext[i] ||
      m.at !== o.reactionAt ||
      m.until !== o.expiresAt ||
      m.until <= t ||
      m.x !== o.x ||
      m.z !== o.z ||
      m.r !== (o.r || 20) ||
      !fresh(t, m.sentAt, 6) ||
      !fresh(t, m.observedAt, 6) ||
      m.sentAt < rt.f.assignedAt[i] ||
      m.sentAt < rt.f.assignedAt[j]
    )
      return null;
    return m;
  }
  function assess(c, kids, inArea) {
    const { rt, i, t } = c,
      f = rt.f,
      peer = partnerReport(c);
    // Incoming hits and near misses live on members. Absence of a flag on
    // the abstract squad alone says nothing about incoming fire.
    const incoming =
      c.underFire ||
      kids.some(j => rt.i.underFire[j] || (f.lastShotAt[j] > 0 && fresh(t, f.lastShotAt[j], 3)));
    const quiet = !incoming && kids.length > 0 && kids.every(j => fresh(t, rt.memberCheck?.[j], 1));
    const recent = c.threat && fresh(t, c.threat.seen, 2);
    const contact = c.threat || c.contact || (peer?.contact && fresh(t, peer.contact.seen, 6));
    const fighters = kids.filter(j => rt.i.role[j] !== ROLE.medic);
    const ready = fighters.filter(j => f.ammo[j] > 0 && f.stress[j] < 0.8 && usable(rt, j));
    const cover = ready.some(j => rt.coverState?.[j]?.sheltered && fresh(t, rt.coverState[j].t, 2));
    // f.morale is mean stress (smaller is better). Count each cue once.
    const declined = peer && ['refused', 'expired', 'late'].includes(peer.status);
    const score =
      (incoming ? -80 : quiet ? 50 : 0) +
      (recent ? -20 : contact || c.danger ? -10 : 0) +
      (inArea ? 60 : 0) +
      (declined ? 0 : 35) +
      (cover ? 25 : 0) +
      (c.morale >= 0.8 ? -60 : c.morale < 0.25 ? 20 : 0) +
      (ready.length * 2 < fighters.length ? -30 : 0) +
      (c.strength < 0.6 ? -35 : 0);
    const fire = incoming ? 'incoming' : quiet ? 'quiet' : 'unknown';
    // A contested, unobserved approach cannot use the in-place exception.
    const accept = !!(
      ready.length &&
      !declined &&
      score > 0 &&
      (!incoming || (inArea && cover && ready.some(j => !rt.i.underFire[j]))) &&
      (!contact || quiet || (inArea && cover)) &&
      (inArea || !contact || cover)
    );
    const decision =
      fire + ' ' + score + ' ' + (inArea ? 'present' : 'approach') + ' ' + (accept ? 'accept' : 'decline');
    const decisions = rt.helperRisk || (rt.helperRisk = []);
    if (decisions[i] !== decision) rt.trace(i, 'mutual', decision);
    decisions[i] = decision;
    return { accept, score, fire };
  }

  // Search the rear sector to the map edge. Distance orders candidates,
  // never use the short bound radius as the maximum. Cache per mission.
  function destination(c, j, points, taken) {
    const { rt, order: o } = c,
      a = rt.adapter,
      id = rt.ext[j],
      x = rt.f.x[j],
      z = rt.f.z[j];
    const angle = Math.atan2(o.z - z, o.x - x);
    const rays = [-2, 2, -1, 1, 0].map(k => [
      Math.cos(angle + (k * Math.PI) / 8),
      Math.sin(angle + (k * Math.PI) / 8)
    ]);
    for (let d = 5; d <= a.rearLimit && rays.length; d++) {
      for (let k = rays.length - 1; k >= 0; k--) {
        const [dx, dz] = rays[k],
          px = x + d * dx,
          pz = z + d * dz;
        if (a.wayBlocked(id, px, pz) || !a.rearFree(px, pz)) {
          rays.splice(k, 1);
          continue;
        }
        if (points.some(p => (x - p.x) * dx + (z - p.z) * dz < 0)) {
          rays.splice(k, 1);
          continue;
        }
        if (!taken.some(p => dist(p.x, p.z, px, pz) < 2.5) && a.rearShelter(px, pz, points))
          return { x: px, z: pz };
      }
    }
    return null;
  }

  function rear(c, kids, points, reason) {
    const { rt, i, t, order: o } = c,
      a = rt.adapter,
      f = rt.f;
    if (
      !rt.flags.mutualSupport ||
      o.mission !== 'pullBackObserve' ||
      !a.screenLeg ||
      !fresh(t, o.reactionAt, Infinity) ||
      !(t < o.expiresAt)
    )
      return false;
    const states = rt.rearScreen || (rt.rearScreen = []);
    let s = states[i];
    if (!s || s.at !== o.reactionAt || s.until !== o.expiresAt) {
      if (
        !['no covered next bound', 'no-cover', 'unsupported', 'crowded'].includes(reason) ||
        !c.threat ||
        !fresh(t, c.threat.seen, 15) ||
        rt.smokePending[i] != null ||
        t + 6.5 >= o.expiresAt
      )
        return false;
      const h = c.threat,
        range = dist(c.x, c.z, h.x, h.z);
      if (!(range > 6) || !inventory(rt, kids)) return false;
      const ratio = Math.min(0.5, 14 / range);
      s = states[i] = {
        at: o.reactionAt,
        until: o.expiresAt,
        request: t,
        ends: {},
        points,
        x: c.x + (h.x - c.x) * ratio,
        z: c.z + (h.z - c.z) * ratio,
        phase: 'search'
      };
      const taken = [];
      for (const j of kids) {
        if (!usable(rt, j)) continue;
        const end = destination(c, j, points, taken);
        if (end) {
          s.ends[j] = end;
          taken.push(end);
        }
      }
      if (!taken.length) {
        s.phase = 'unavailable';
        rt.trace(i, 'mutual', 'no rear shelter');
        return false;
      }
      rt.smokePending[i] = f.smokeWant[i] = t;
      f.smokeX[i] = s.x;
      f.smokeZ[i] = s.z;
      rt.smokeResults[i] = null;
      s.phase = 'wait';
      rt.trace(i, 'mutual', 'rear smoke requested ' + reason);
    }
    if (!['wait', 'screen', 'dash'].includes(s.phase)) return false;
    const result = rt.smokeResults[i];
    const landed = result?.request === s.request && result.status === 'landed';
    const ready = landed && t >= result.readyAt && t < result.expiresAt;
    function finish(why) {
      if (rt.smokePending[i] === s.request) {
        rt.smokePending[i] = null;
        rt.smokeResolvedAt[i] = t;
      }
      s.phase = 'done';
      rt.trace(i, 'mutual', why);
      return false;
    }
    if (!ready && (s.phase !== 'wait' || t - s.request >= 20 || (landed && t >= result.expiresAt)))
      return finish('screen unavailable');
    const threats = s.points.slice();
    for (const p of points) if (!threats.some(q => dist(p.x, p.z, q.x, q.z) < 2)) threats.push(p);
    let moving = 0;
    for (const j of kids) {
      const end = s.ends[j],
        x = f.x[j],
        z = f.z[j];
      const task = {
        x,
        z,
        here: 1,
        dx: o.dx,
        dz: o.dz,
        r: 4,
        posture: 'defend',
        roleCode: TASK.hold,
        lookX: o.lookX,
        lookZ: o.lookZ,
        rallyX: f.safeX[i],
        rallyZ: f.safeZ[i]
      };
      if (!landed && rt.i.role[j] !== ROLE.medic && screenSmokes(rt, j) > 0) {
        Object.assign(task, {
          roleCode: TASK.support,
          smokeReq: s.request,
          smokeX: s.x,
          smokeZ: s.z,
          rearUntil: s.until
        });
      }
      if (
        ready &&
        end &&
        dist(x, z, end.x, end.z) > 0.9 &&
        !a.rearShelter(x, z, threats) &&
        !rt.i.underFire[j] &&
        a.screened(x, z, s.points[0].x, s.points[0].z) &&
        a.screenLeg(rt.ext[j], x, z, end, threats)
      ) {
        moving++;
        Object.assign(task, {
          here: 0,
          x: end.x,
          z: end.z,
          roleCode: TASK.withdraw,
          rallyX: end.x,
          rallyZ: end.z,
          rearDash: { request: s.request, until: Math.min(s.until, result.expiresAt), points: threats }
        });
      }
      sendTask(rt, i, j, task);
    }
    if (ready) {
      // Drift and a changing threat picture can open or close a leg.
      // An ineligible runner gets a hold task now. Recheck at the ordinary
      // squad think without a second request or a new deadline.
      const next = moving ? 'dash' : 'screen';
      if (s.phase !== next)
        rt.trace(i, 'mutual', moving ? 'screened withdrawal ' + moving : 'no screened leg');
      s.phase = next;
      if (rt.smokePending[i] === s.request) {
        rt.smokePending[i] = null;
        rt.smokeResolvedAt[i] = t;
      }
    }
    return true;
  }
  return Object.freeze({ share, partnerReport, assess, rear });
});
