/* BRAID tactics core — constants, doctrine, communication and decision context. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../braid.js'));
  else root.BraidTacticsCore = factory(root.Braid);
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
  // The smokes he may still throw to hide behind. Some of his M15s may be for the enemy only (world.js smokeCraft).
  function screenSmokes(rt, j) {
    return Math.max(0, rt.f.smokes[j] - (rt.adapter.smokeKept?.(j) || 0));
  }
  // The same for an attack: the one he keeps for the squad's retreat stays in his bag (smokeReserve).
  function spareSmokes(rt, j) {
    return Math.max(0, screenSmokes(rt, j) - rt.f.smokeReserve[j]);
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
  /* scoutHold: a scout the search left out when it met the enemy is a forward observer. While he still has
     the enemy in his own sight (seen in the last FO_SIGHT_S) and is not under heavy fire, every task his squad
     sends him is to stay where he is, down, watching that enemy; his sightings go up as reports. Out of sight
     or under heavy fire, the observer post ends and his squad's task brings him back. */
  var FO_SIGHT_S = 5,
    FO_STRESS = 0.6,
    FO_MAX_S = 120;
  function observerTask(rt, from, to, data) {
    var fo = rt._fo && rt._fo[to];
    if (!fo) return data;
    var bt = rt.bestTrack(to);
    if (
      fo.from !== from ||
      !rt.i.alive[to] ||
      rt.t - fo.at > FO_MAX_S ||
      rt.f.stress[to] >= FO_STRESS ||
      !bt ||
      bt.src !== 0 ||
      rt.t - bt.seen > FO_SIGHT_S
    ) {
      rt._fo[to] = null;
      return data;
    }
    return {
      x: rt.f.x[to],
      z: rt.f.z[to],
      here: 1,
      dx: data.dx,
      dz: data.dz,
      r: 4,
      posture: 'defend',
      roleCode: TASK.support,
      lookX: bt.x,
      lookZ: bt.z,
      rallyX: data.rallyX,
      rallyZ: data.rallyZ
    };
  }
  function sendTask(rt, from, to, data) {
    if (rt.flags && rt.flags.scoutHold) data = observerTask(rt, from, to, data);
    const wave = rt.flags?.coordinatedAssault && rt.orders[from]?.wave;
    if (wave && data.roleCode !== TASK.withdraw) {
      data.waveAt = wave.at;
      data.waveStep = wave.step;
      data.waveHalt = !!rt.waveStatus?.[from]?.halted;
    }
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
      data.smokeReq || 0,
      ...(data.smokeDash ? ['dash', data.smokeDash, data.rallyX, data.rallyZ] : []),
      ...(data.rearDash ? [data.rearDash.request, data.rearDash.until, data.rallyX, data.rallyZ] : [])
    ].join('|');
    if (data.waveAt != null) key += '|wave|' + [data.waveAt, data.waveStep, data.waveHalt].join('|');
    if (rt.flags?.boundedProbe && data.probeWatch) key += '|watch|' + data.probeWatch;
    if (rt.flags?.boundedProbe && data.probeId) key += '|probe|' + data.probeId;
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
    if (rt.flags.reactionConfidence && data.reactionAt != null)
      key += '|reaction|' + data.reactionAt + '|' + data.reactionKind + '|' + data.reactionPartner;
    if (rt.flags.coordinatedAssault && data.wave)
      key += '|wave|' + [data.wave.at, data.wave.step, data.wave.watch, data.wave.stopped].join('|');
    if (rt.flags.boundedProbe && data.probe) key += '|probe|' + data.probe.id;
    if (data.salvoEnd != null) key += '|salvo|' + data.salvoEnd;
    if (rt._orderKeys[to] !== key || rt.t - (rt._orderAt[to] || -1e9) > 5) {
      data.issuedAt = rt.t;
      // Throttle queued copies only. A failed attempt leaves the next HQ decision
      // free to retry, replace or withdraw it. Never replay a saved directive.
      if (rt.send(from, to, 'directive', data, 'radio') === false && rt.flags.radioMan) {
        rt._orderKeys[to] = undefined;
        rt._orderAt[to] = undefined;
        return;
      }
      rt._orderKeys[to] = key;
      rt._orderAt[to] = rt.t;
    }
  }

  // As many of the squad's living men are there as end a bound (60%).
  function mostAt(rt, s, at) {
    const men = livingChildren(rt, s);
    return (
      men.filter(j => dist(rt.f.x[j], rt.f.z[j], at.x, at.z) <= at.r).length >= Math.ceil(men.length * 0.6)
    );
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
    // The squad decides from its own observations. An interrupted wave
    // cannot be restarted by a duplicate radio order or the clock.
    if (rt.flags?.coordinatedAssault && I.kind[i] === K.SQUAD && c.order?.wave) {
      const o = c.order,
        w = o.wave;
      const status = rt.waveStatus || (rt.waveStatus = []);
      let local = status[i];
      if (!local || local.at !== w.at || local.axis !== w.axis)
        local = status[i] = { at: w.at, axis: w.axis, halted: false };
      /* contactAssault: the attack goes in to meet the enemy, so seeing him stops nobody. Until the step-off a
         squad that has met him, or is nearer the objective than the line, is ready where it stands and leaves
         from there. With most of its men at the line it is there: one man who cannot get there does not keep the
         army waiting. Losing its men, its nerve or its friends still stops it. */
      const met = c.contact || !!c.threat,
        press = !!rt.flags.contactAssault;
      if (press && w.step == null) local.met = met || dist(c.x, c.z, o.x, o.z) <= dist(w.x, w.z, o.x, o.z);
      const risk =
        (met && !press) ||
        c.isolated ||
        c.sawWithdraw ||
        c.strength < c.doctrine.withdrawStrength ||
        c.morale > c.doctrine.withdrawStress;
      const inArea = !!local.met || dist(c.x, c.z, w.x, w.z) <= w.r || (press && mostAt(rt, i, w));
      if (w.stopped || (w.step != null && (risk || (local.started == null && !inArea)))) local.halted = true;
      if (!local.halted && !w.watch && w.step != null && t >= w.step) {
        if (local.started == null) {
          local.started = t;
          rt.trace(i, 'assembly', 'step ' + w.axis);
        }
      } else {
        const stop = local.halted || risk,
          here = stop || local.met;
        c.order = {
          ...o,
          x: here ? c.x : w.x,
          z: here ? c.z : w.z,
          r: w.r,
          posture: 'defend',
          observe: 1,
          mission: 'departureLine',
          lookX: o.x,
          lookZ: o.z
        };
        c.lineReady = !stop && inArea;
        c.lineStop = stop;
      }
    }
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
    if (rt.flags?.coordinatedAssault && c.task?.waveAt != null) {
      const w = rt.orders[p]?.wave;
      if (
        !w ||
        w.at !== c.task.waveAt ||
        w.step !== c.task.waveStep ||
        !!rt.waveStatus?.[p]?.halted !== c.task.waveHalt ||
        c.isolated ||
        c.sawWithdraw
      )
        c.task = null;
    }
    // A delayed or superseded regroup task cannot keep a soldier moving.
    if (
      rt.flags?.boundedProbe &&
      c.task?.probeWatch &&
      (t >= c.task.probeUntil || rt.orders[p]?.probe?.id !== c.task.probeWatch)
    )
      c.task = null;
    if (
      rt.flags?.boundedProbe &&
      c.task?.probeId &&
      (!rt.liveProbeTask(p, c.task) || c.contact || c.threat || c.underFire)
    )
      c.task = null;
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

  return {
    K: K,
    ROLE: ROLE,
    GRENADE_REACH: GRENADE_REACH,
    TASK: TASK,
    clamp: clamp,
    dist: dist,
    defaults: defaults,
    doctrine: doctrine,
    ramp: ramp,
    livingChildren: livingChildren,
    screenSmokes: screenSmokes,
    spareSmokes: spareSmokes,
    orderDir: orderDir,
    segmentPointDistance: segmentPointDistance,
    sendTask: sendTask,
    sendOrder: sendOrder,
    context: context,
    VERDICT: VERDICT,
    estimateOn: estimateOn
  };
});
