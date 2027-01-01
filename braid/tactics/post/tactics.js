/* BRAID tactics post-processing — fire, posture, reports and estimates. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('../core/tactics.js'),
      require('../soldier/tactics.js'),
      require('../squad/tactics.js'),
      require('../../cohesion.js')
    );
  else
    root.BraidTacticsPost = factory(
      root.BraidTacticsCore,
      root.BraidTacticsSoldier,
      root.BraidTacticsSquad,
      root.BraidCohesion
    );
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Soldier, Squad, Cohesion) {
  'use strict';

  /* cohesionReports (G6 live, spec 006 FR-001): the sergeant asks the men he can hear (within COHESION_EAR), one
     reply each. A man who flees out of earshot gives no reply: he is unknown, never counted steady. One he sees
     running counts a break. Losses are men of his squad down or dead since this assignment (the roll he had when he
     got it). Only the bounded counts and band of Cohesion.poll cross to the HQ. */
  var COHESION_EAR = 45, // m: a shout across the squad's frontage
    COHESION_NEAR = 15; // m: a squadmate this near is support
  function cohesionPoll(rt, c, assignedAt) {
    var kids = rt.children[c.i] || [],
      at = Math.floor(c.t),
      squad = rt.ext[c.i],
      up = [],
      heard = [],
      underFire = 0;
    for (var k = 0; k < kids.length; k++) if (rt.i.alive[kids[k]]) up.push(kids[k]);
    var rolls = rt.cohesionRoll || (rt.cohesionRoll = []),
      roll = rolls[c.i];
    if (!roll || roll.at !== assignedAt || up.length > roll.up)
      roll = rolls[c.i] = { at: assignedAt, up: up.length };
    for (k = 0; k < up.length; k++) {
      var m = up[k];
      if (dist(rt.f.x[m], rt.f.z[m], c.x, c.z) > COHESION_EAR) continue;
      heard.push(m);
      if (rt.i.underFire[m]) underFire++;
    }
    var replies = heard.map(function (m) {
      var name = rt.actionName[m],
        alone = !!rt.i.isolated[m];
      return {
        id: rt.ext[m],
        squad: squad,
        epoch: rt.epoch,
        at: at,
        stress: Math.min(1, Math.max(0, rt.f.stress[m] || 0)),
        broke: name === 'break' || name === 'panic',
        isolated: alone,
        supported:
          !alone &&
          heard.some(function (o) {
            return o !== m && dist(rt.f.x[m], rt.f.z[m], rt.f.x[o], rt.f.z[o]) <= COHESION_NEAR;
          })
      };
    });
    var pinned = heard.length > 0 && underFire * 2 >= heard.length,
      close = !!(c.threat && dist(c.threat.x, c.threat.z, c.x, c.z) < 40);
    return Cohesion.poll(
      {
        squad: squad,
        epoch: rt.epoch,
        at: at,
        size: up.length,
        losses: Math.max(0, roll.up - up.length),
        transfers: 0,
        pressure: pinned ? 'pinned' : close ? 'close' : 'none',
        unable: pinned
      },
      replies
    );
  }

  var K = Core.K;
  var ROLE = Core.ROLE;
  var GRENADE_REACH = Core.GRENADE_REACH;
  var TASK = Core.TASK;
  var clamp = Core.clamp;
  var dist = Core.dist;
  var VERDICT = Core.VERDICT;
  var estimateOn = Core.estimateOn;
  var coverFor = Soldier.coverFor;
  var noteTrail = Soldier.noteTrail;
  var teamHp = Squad.teamHp;

  /* ---- post: weapon + posture channels, reports, isolation ---- */

  /* (gun: only where the gun he is at can be laid, soldier 'man-gun'.) The nearest enemy he sees right now (a sighting from this look), for
     aimed fire when his main threat is something else: a heard position, a
     told one, an older sighting. Null if he sees nobody. */
  function freshSighting(c, gun) {
    var rt = c.rt,
      base = c.i * 8,
      best = null;
    for (var k = 0; k < 8; k++) {
      var j = base + k;
      if (rt.tr.sub[j] < 0 || rt.tr.src[j] !== 0 || c.t - rt.tr.seen[j] >= 0.35) continue;
      if (spared(c, rt.tr.sub[j])) continue;
      if (gun && !gun.covers(rt.tr.x[j], rt.tr.z[j])) continue;
      var d = dist(c.x, c.z, rt.tr.x[j], rt.tr.z[j]);
      if (!best || d < best.d)
        best = { sub: rt.tr.sub[j], x: rt.tr.x[j], z: rt.tr.z[j], d: d, src: 0, seen: rt.tr.seen[j] };
    }
    return best;
  }

  /* medicProtect (world): a protected medic this man has made out is no target of his, for a shot, a burst of
     suppression or a grenade. The world decides who is protected and what he has made out (adapter.spares); the
     adapter has no spares when the rule is off, and nothing here changes. */
  function spared(c, sub) {
    var A = c.rt.adapter;
    return !!(A.spares && sub >= 0 && A.spares(c.i, sub));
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
    return md >= 5 && md <= (rt.adapter.smokeRange ? rt.adapter.smokeRange(c.i) : 40) ? p : null;
  }

  /* wallGrenade: within 30 m of an enemy believed behind a wall, hedge or
     tree from him, or in a hole (the world's burst test from where he
     stands, and the grenade's value there 0.6 or more), he bombs the place
     though he is less sure of the man than for a shot: heard or told,
     confidence over 0.3. Defenders behind walls are seldom seen. */
  // No man of his own side, on his feet or lying wounded, where a throw that reaches at.r m would come down.
  function noFriendBy(c, at) {
    const { f, i: I } = c.rt;
    for (let j = 0; j < c.rt.n; j++)
      if (
        j !== c.i &&
        I.kind[j] === 0 &&
        I.side[j] === I.side[c.i] &&
        (I.alive[j] || c.rt.actionName[j] === 'down') &&
        dist(f.x[j], f.z[j], at.x, at.z) < at.r + 3
      )
        return false;
    return true;
  }
  /* m15Weapon (world.js): where he throws an M15 to burn men out of a house, a hole or a trench, {x, z}, or null. Not
     while his squad waits for that smoke. */
  function phosTarget(c, name) {
    const rt = c.rt,
      A = rt.adapter,
      th = c.threat;
    if (!A.phosAt || c.t < rt.f.smokeAt[c.i] || rt.f.smokeReserve[c.i] || c.role === ROLE.medic) return null;
    if (/^(break|panic|fallback|grenade|satchel|rifle-grenade)$/.test(name)) return null;
    if (!th || th.d < 11 || th.d > 26 || spared(c, th.sub) || (c.task && c.t - c.task.smokeReq < 20))
      return null;
    if (th.src !== 0 && !(th.conf > 0.5) && !wallTarget(c)) return null;
    if (!A.grenadeValue || A.grenadeValue(rt.ext[c.i], th.x, th.z) < 0.6) return null;
    const at = A.phosAt(rt.ext[c.i], th.x, th.z);
    return at && at.gets && noFriendBy(c, at) ? { x: th.x, z: th.z } : null;
  }
  /* blendkorper (world.js): where he throws his glass smoke grenade now, {x, z}, or null. He has only one: it goes on
     an enemy tank near, on men he cannot get at with a rifle (in a house, a hole, a trench), on two or more
     together, or on one within 20 m, by what he himself saw or was told; never where a friend he knows of stands, or one is going down. */
  function bottleTarget(c, name) {
    const rt = c.rt,
      f = rt.f,
      I = rt.i,
      A = rt.adapter;
    if (!A.bottleAt || c.t < f.throwAt[c.i]) return null;
    if (/^(break|panic|fallback|grenade|satchel|rifle-grenade)$/.test(name)) return null;
    const clear = at => noFriendBy(c, at);
    const tank = A.bottleTank ? A.bottleTank(rt.ext[c.i]) : null;
    if (tank) {
      const at = A.bottleAt(rt.ext[c.i], tank.x, tank.z);
      if (at && dist(at.x, at.z, tank.x, tank.z) < at.r && clear(at)) return { x: tank.x, z: tank.z };
    }
    const th = c.threat;
    if (!th || th.d < 9 || th.d > 29 || spared(c, th.sub)) return null;
    if (th.src !== 0 && !(th.conf > 0.5) && !wallTarget(c)) return null;
    const dug = A.grenadeValue ? A.grenadeValue(rt.ext[c.i], th.x, th.z) >= 0.6 : false;
    if (!dug && th.d >= 20) {
      let many = 0;
      for (const t of rt.beliefs(c.i))
        if (t.source !== 'heard' && t.age < 6 && dist(t.x, t.z, th.x, th.z) < 5) many++;
      if (many < 2) return null;
    }
    const at = A.bottleAt(rt.ext[c.i], th.x, th.z);
    return at && at.gets && clear(at) ? { x: th.x, z: th.z } : null;
  }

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
    if (name !== 'break' && name !== 'panic' && name !== 'fallback' && c.threat && c.ammo > 0) {
      /* Aimed fire only at a man seen in this look (a seen track ages: a
         remembered sighting is shot at as suppression, at where he was). */
      var aimAt =
        c.threat.sub >= 0 && c.threat.src === 0 && c.t - c.threat.seen < 0.35 && !spared(c, c.threat.sub)
          ? c.threat
          : freshSighting(c);
      if (aimAt && aimAt.d < 115) {
        I.fire[c.i] = 1;
        I.target[c.i] = aimAt.sub;
        c.aimAt = aimAt;
      } else if (
        !spared(c, c.threat.sub) &&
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
    /* At a gun in its nest (soldier 'man-gun'): its gunner fires where it can be laid, at a man he sees there, else
       at where he believes one to be; the man beside him feeds it. */
    var gun = name === 'man-gun' && c._gun && c._gun.seated ? c._gun : null;
    if (gun) {
      var th = c.threat,
        mark = gun.role === 'gunner' && c.ammo > 0 ? freshSighting(c, gun) : null;
      I.fire[c.i] = 0;
      I.target[c.i] = -1;
      c.aimAt = null;
      if (mark) {
        I.fire[c.i] = 1;
        I.target[c.i] = mark.sub;
        c.aimAt = mark;
      } else if (
        gun.role === 'gunner' &&
        c.ammo > 0 &&
        th &&
        !spared(c, th.sub) &&
        th.conf > 0.35 &&
        gun.covers(th.x, th.z)
      ) {
        I.fire[c.i] = 2;
        f.fireX[c.i] = th.x;
        f.fireZ[c.i] = th.z;
      }
    }
    // Marching fire: over the field behind a tank's fire (soldier 'with-tank'), at the far bank if he sees nobody.
    var marching = name === 'with-tank' && !!c._screen && !!c._screen.go;
    if (marching && !I.fire[c.i] && c.ammo > 0) {
      var known = !!c.threat && !spared(c, c.threat.sub) && c.threat.conf > 0.3 && c.threat.d < 115;
      I.fire[c.i] = 2;
      f.fireX[c.i] = known ? c.threat.x : c._screen.fx;
      f.fireZ[c.i] = known ? c.threat.z : c._screen.fz;
    }
    /* Nobody to shoot at or beat, and an enemy truck in his sight (the world's adapter.truckMark, only in a battle with
       trucks, trucks.js): he fires at it, empty or not; its driver and whatever it carries are the mark. */
    var truck =
      !I.fire[c.i] &&
      !gun &&
      c.ammo > 0 &&
      c.role !== ROLE.medic &&
      rt.adapter.truckMark &&
      name !== 'break' &&
      name !== 'panic' &&
      name !== 'fallback' &&
      name !== 'grenade' &&
      name !== 'treat' &&
      name !== 'drag' &&
      name !== 'ride' &&
      name !== 'board'
        ? rt.adapter.truckMark(rt.ext[c.i])
        : null;
    if (truck) {
      I.fire[c.i] = 2;
      f.fireX[c.i] = truck.x;
      f.fireZ[c.i] = truck.z;
    }
    /* Nobody on his feet to shoot at, and an enemy lying wounded within
       25 m in front of him (finishOff): he finishes him. The fighters come
       first. */
    var downE = rt.flags.finishOff && rt.downEnemy ? rt.downEnemy[c.i] : null;
    if (
      downE &&
      !gun &&
      !spared(c, downE.sub) &&
      I.fire[c.i] !== 1 &&
      c.ammo > 0 &&
      c.role !== ROLE.medic &&
      name !== 'break' &&
      name !== 'panic' &&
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
    if (gun) next = 1;
    else if (I.move[c.i])
      next = I.moveMode[c.i] === 0 ? 2 : want >= 0 ? Math.min(want, 1) : c.contact ? 1 : 0;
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
          name !== 'panic' &&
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
      name !== 'panic' &&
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
        name === 'panic' ||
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
    } else if (gun)
      rt.face(
        c.i,
        c.aimAt ? c.aimAt.x : I.fire[c.i] === 2 ? f.fireX[c.i] : c.x + 20 * Math.sin(gun.heading),
        c.aimAt ? c.aimAt.z : I.fire[c.i] === 2 ? f.fireZ[c.i] : c.z + 20 * Math.cos(gun.heading)
      );
    // He turns to the man he is shooting at, else to the threat he believes in.
    else if (breakSighting && !sprinting) rt.face(c.i, breakSighting.x, breakSighting.z);
    else if (c.aimAt && I.fire[c.i] === 1 && !sprinting) rt.face(c.i, c.aimAt.x, c.aimAt.z);
    else if (marching && I.fire[c.i] === 2) rt.face(c.i, f.fireX[c.i], f.fireZ[c.i]);
    else if (truck && !sprinting) rt.face(c.i, truck.x, truck.z);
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
    // fleeSilence: a man who has broken or panics runs; he reports nothing on the way.
    var fleeing = !!rt.flags.fleeSilence && (name === 'break' || name === 'panic');
    if (!fleeing && c.threat && c.threat.src === 2 && c.threat.conf > 0.2 && c.t - f.heardReportAt[c.i] > 3) {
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

    // Behind a nest's sandbags, with its gun: steadier than in the open, under fire too.
    if (gun) f.stress[c.i] = clamp(f.stress[c.i] - 0.03, 0, 1);
    if (coverNow && coverNow.sheltered && !c.underFire) f.stress[c.i] = clamp(f.stress[c.i] - 0.018, 0, 1);
    if (c.friends >= 2 && !c.underFire) f.stress[c.i] = clamp(f.stress[c.i] - 0.006, 0, 1);

    var clearFrag = name === 'clear' && I.throw[c.i] === 1; // the entry frag, set by the action
    if (!clearFrag) I.throw[c.i] = 0;
    if (
      !clearFrag &&
      !gun &&
      name !== 'break' &&
      name !== 'panic' &&
      name !== 'fallback' &&
      name !== 'grenade' &&
      name !== 'satchel' &&
      name !== 'rifle-grenade' &&
      f.grenades[c.i] > 0 &&
      c.t >= f.throwAt[c.i] &&
      (I.parent[c.i] < 0 || c.t - f.squadGrenadeAt[I.parent[c.i]] >= 7) &&
      c.threat &&
      !spared(c, c.threat.sub) &&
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

    // His Blendkoerper, if this is the moment for it. One throw at a time: then no grenade.
    const bulb = f.bottles[c.i] > 0 && !gun && !clearFrag ? bottleTarget(c, name) : null;
    rt.bottleIntents[c.i] = bulb;
    if (bulb) I.throw[c.i] = 0;

    I.smoke[c.i] = 0;
    rt.smokeIntents[c.i] = null;
    /* The squad leader asked for smoke on a fire lane: the first man of the
       base of fire with a smoke grenade throws it. One per request. */
    /* The request is read from his delivered task (sent through the
       message stream, with its delay and range), not from the leader's
       state: a man out of contact with his leader never hears of it. */
    var sp0 = I.parent[c.i],
      stk = c.task,
      screen = medicScreen(c, name),
      // smokeCraft (world.js): on the sand he keeps his smoke for the ground behind it.
      beach = rt.adapter.onBeach?.(c.i) === true,
      phos = f.smokes[c.i] > 0 && !gun && !clearFrag ? phosTarget(c, name) : null;
    if (phos) {
      I.smoke[c.i] = 1;
      I.throw[c.i] = 0;
      f.smokeX[c.i] = phos.x;
      f.smokeZ[c.i] = phos.z;
      rt.smokeIntents[c.i] = { weapon: true };
    } else if (screen) {
      I.smoke[c.i] = 1;
      f.smokeX[c.i] = screen.x;
      f.smokeZ[c.i] = screen.z;
      rt.smokeIntents[c.i] = { screen: true };
    } else if (
      c.role !== ROLE.medic &&
      sp0 >= 0 &&
      stk &&
      stk.smokeReq > 0 &&
      (stk.rearUntil == null || c.t < stk.rearUntil) &&
      (stk.roleCode === TASK.support || stk.retreatSmoke) &&
      // A smoke kept for the retreat goes on no attack lane.
      (!f.smokeReserve[c.i] || stk.retreatSmoke || stk.rearUntil != null) &&
      (!beach || stk.retreatSmoke || stk.rearUntil != null) &&
      c.t - stk.smokeReq < 20 &&
      f.smokes[c.i] > 0 &&
      c.t >= f.smokeAt[c.i] &&
      name !== 'break' &&
      name !== 'panic' &&
      name !== 'grenade' &&
      dist(c.x, c.z, stk.smokeX, stk.smokeZ) > 6 &&
      dist(c.x, c.z, stk.smokeX, stk.smokeZ) < (rt.adapter.smokeRange ? rt.adapter.smokeRange(c.i) : 70)
    ) {
      I.smoke[c.i] = 1;
      f.smokeX[c.i] = stk.smokeX;
      f.smokeZ[c.i] = stk.smokeZ;
      rt.smokeIntents[c.i] = { request: stk.smokeReq, parent: sp0, slot: stk.retreatSmoke || 0 };
    } else if (
      c.role !== ROLE.medic &&
      name !== 'break' &&
      name !== 'panic' &&
      name !== 'fallback' &&
      !gun &&
      !beach &&
      !f.smokeReserve[c.i] &&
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

    if (!fleeing && c.threat && c.threat.src === 0 && c.threat.sub >= 0) {
      var p = I.parent[c.i];
      if (p >= 0 && c.t - f.reportAt[c.i] > 1.5) {
        const contact = {
          sub: c.threat.sub,
          x: c.threat.x,
          z: c.threat.z,
          vx: c.threat.vx,
          vz: c.threat.vz,
          conf: c.threat.conf,
          observedAt: c.threat.seen,
          sentAt: c.t
        };
        if (rt.flags.strongpointEvidence) {
          const work = rt.sightedWork(c.i, c.threat);
          if (work) contact.work = work;
        }
        rt.send(c.i, p, 'contact', contact, 'voice');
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

  // Of a squad's men on their feet, the share boarding or riding a truck (trucks.js: the soldier's 'board' and 'ride').
  function transitShare(rt, sq) {
    var kids = rt.children[sq],
      n = 0,
      on = 0;
    for (var k = 0; k < kids.length; k++) {
      if (!rt.i.alive[kids[k]]) continue;
      n++;
      var a = rt.actionName[kids[k]];
      if (a === 'board' || a === 'ride') on++;
    }
    return n ? +(on / n).toFixed(2) : 0;
  }

  function postSquad(c) {
    var rt = c.rt,
      f = rt.f,
      I = rt.i;
    if (rt.flags.boundedProbe) Squad.probeOutcome(c);
    // A calm squad's position is its rally point, except while it is
    // falling back to a rally point chosen for the withdrawal.
    if (
      !(rt.flags.boundedProbe && c.order?.probe) &&
      !c.contact &&
      c.strength > 0.5 &&
      c.t - f.safeAt[c.i] > 2 &&
      rt.actionName[c.i] !== 'withdraw'
    ) {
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
      // G3b routeCover keeps the team that must retry in -5/-6. Clearing it here, after observe's refusal,
      // would silently give the next bound to the other team when contact returns.
      var bt = I.boundTeam[c.i];
      if (bt !== -5 && bt !== -6) I.boundTeam[c.i] = -1;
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
      var report = {
        x: c.x,
        z: c.z,
        strength: c.strength,
        stress: c.morale,
        contact: c.threat ? { x: c.threat.x, z: c.threat.z, conf: c.threat.conf } : null,
        objective: nearest,
        status: rt.actionName[c.i],
        culminated: rt.culminated[c.i] || null,
        // Its own time and assignment, so the general credits the report to what it was doing then.
        sentAt: c.t,
        order: rt.orders[c.i] ? rt.orders[c.i].objectiveId || null : null,
        assignedAt: rt.orders[c.i] ? f.assignedAt[c.i] : null
      };
      /* axisLedger (G1): the posture of the assignment it reports (an axis is an assault, not a defence), the
         share of its men on a truck (boarding or riding), so the general keeps transport out of his axis
         windows, and the size its strength is a share of (its men on the roll), so the men he counts are the
         men it reported, not the men it has when he reads it (a man moved to another squad since, #905
         8075051630). Only with the ledger on: off, the report is as it was. */
      if (rt.flags.axisLedger) {
        report.posture = rt.orders[c.i] ? rt.orders[c.i].posture || null : null;
        report.transit = transitShare(rt, c.i);
        report.size = rt.children[c.i] ? rt.children[c.i].length : 0;
      }
      if (rt.flags.coordinatedAssault && c.order?.wave) {
        const w = c.order.wave;
        report.wave = {
          at: w.at,
          axis: w.axis,
          squad: rt.ext[c.i],
          ready: !!c.lineReady && report.status === 'observe' && report.transit === 0,
          halted: !!rt.waveStatus?.[c.i]?.halted
        };
      }
      if (rt.flags.reactionConfidence && c.order?.reactionAt != null) {
        var reaction = rt.reactionStatus?.[c.i];
        // A squad may choose another action for self-preservation. Report
        // the refusal through the same scoped sitrep, not a new command.
        if (
          (c.order.reactionKind === 'helper' || rt.flags.jointRendezvous) &&
          rt.actionName[c.i] !== 'observe'
        ) {
          reaction = {
            at: c.order.reactionAt,
            kind: c.order.reactionKind,
            partner: c.order.reactionPartner,
            status: 'refused',
            observedAt: c.t
          };
          if (rt.flags.jointRendezvous)
            reaction.area = {
              x: c.order.x,
              z: c.order.z,
              r: c.order.r || 20,
              until: c.order.expiresAt
            };
          (rt.reactionStatus || (rt.reactionStatus = []))[c.i] = reaction;
        }
        if (
          reaction &&
          reaction.at === c.order.reactionAt &&
          reaction.kind === c.order.reactionKind &&
          reaction.partner === c.order.reactionPartner
        )
          report.reaction = reaction;
      }
      if (report.contact && rt.flags.evidenceAge) report.contact.observedAt = c.threat.seen;
      if (rt.flags.vehicleDemand && rt.armorNotices?.[c.i] != null) {
        report.armorAt = rt.armorNotices[c.i];
        report.armorEpoch = rt.epoch;
      }
      if (rt.flags.strongpointEvidence && rt.workSightings?.[c.i]) {
        const sightings = Array.from(rt.workSightings[c.i].values()).filter(
          w => w.axis === report.order && w.assignedAt === report.assignedAt && c.t - w.observedAt <= 15
        );
        if (sightings.length) report.works = sightings;
      }
      if (rt.flags.terrainIntel && rt.pendingGround && rt.pendingGround[c.i]) {
        report.ground = rt.pendingGround[c.i];
        rt.pendingGround[c.i] = null;
      }
      if (rt.flags.boundedProbe) {
        report.probeEpoch = rt.epoch;
        if (!report.contact && report.transit === 0 && !c.order?.probe) report.probeLegs = Squad.probeLegs(c);
        const status = rt.probeStatus?.[c.i];
        if (status && status.epoch === rt.epoch && c.t - status.until <= 30) {
          const { start, ...notice } = status;
          report.probe = notice;
        }
      }
      if (rt.flags.mutualSupport && report.reaction) Squad.shareSupport(c, report);
      // cohesionReports (G6 live, spec 006 FR-001): the sergeant's poll of his men, carried by this sitrep.
      if (rt.flags.cohesionReports) report.cohesion = cohesionPoll(rt, c, f.assignedAt[c.i]);
      rt.send(c.i, p, 'sitrep', report, 'radio');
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
    post: post,
    record: record
  };
});
