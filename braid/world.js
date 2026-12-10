/* BRAID reference world — the smallest honest body for the brain.
 *
 * This is not the shipping battle engine and imports none of it. It exists so
 * the new AI can be watched and measured as a complete system. The contract it
 * implements is the whole integration surface:
 *
 *   world -> runtime : observe(), signal(), noise(), objective truth
 *   runtime -> world : intent(id) = { move, x, z, mode, stance, fire, target }
 *
 * Porting BRAID to the battle means writing one adapter with this shape; no
 * legacy decision module is part of the design.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./braid.js'), require('./tactics.js'));
  else root.BraidWorld = factory(root.Braid, root.BraidTactics);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Braid, Tactics) {
  'use strict';

  var K = Braid.KIND;
  var R = Braid.ROLE || {};
  var ROLE = Tactics.ROLE;
  var clamp = Braid.clamp;
  var dist = Braid.dist;

  function createBattle(opts) {
    opts = opts || {};
    var seed = opts.seed == null ? 7 : opts.seed | 0;
    var duration = opts.duration == null ? 300 : +opts.duration;
    var squadCount = opts.squads == null ? 5 : opts.squads | 0;
    var perSquad = opts.perSquad == null ? 8 : opts.perSquad | 0;
    var enemySquads = opts.enemySquads == null ? squadCount : opts.enemySquads | 0;
    var scenario = opts.scenario || 'meeting';
    var size = 500;
    var dt = 0.1;

    var rt = new Braid.Runtime({ seed: seed, capacity: 256, config: opts.config });
    rt.tactics = Tactics;
    rt.doctrine = Tactics.doctrine(opts.doctrine);
    var rng = new Braid.Rng((seed ^ 0x51f15e) >>> 0);

    /* Static, symmetric-ish cover. Circles are hedges, rubble and low walls;
       the same primitive drives LOS, shelter and movement collision. */
    var covers = [
      { x: 250, z: 250, r: 15 },
      { x: 120, z: 205, r: 7 },
      { x: 380, z: 205, r: 7 },
      { x: 120, z: 295, r: 7 },
      { x: 380, z: 295, r: 7 },
      { x: 250, z: 150, r: 6 },
      { x: 250, z: 350, r: 6 },
      { x: 60, z: 250, r: 8 },
      { x: 440, z: 250, r: 8 },
      { x: 180, z: 250, r: 4.5 },
      { x: 320, z: 250, r: 4.5 },
      { x: 85, z: 120, r: 6 },
      { x: 415, z: 120, r: 6 },
      { x: 85, z: 380, r: 6 },
      { x: 415, z: 380, r: 6 },
      { x: 250, z: 80, r: 5 },
      { x: 250, z: 420, r: 5 },
      { x: 160, z: 345, r: 5 },
      { x: 340, z: 345, r: 5 },
      { x: 160, z: 155, r: 5 },
      { x: 340, z: 155, r: 5 },
      { x: 120, z: 175, r: 4 },
      { x: 380, z: 175, r: 4 },
      { x: 120, z: 325, r: 4 },
      { x: 380, z: 325, r: 4 },
      { x: 250, z: 205, r: 4 },
      { x: 250, z: 295, r: 4 },
      { x: 180, z: 185, r: 3.5 },
      { x: 320, z: 185, r: 3.5 },
      { x: 180, z: 315, r: 3.5 },
      { x: 320, z: 315, r: 3.5 }
    ];

    var objectives = [
      { id: 'A', x: 120, z: 250, r: 30 },
      { id: 'B', x: 250, z: 250, r: 34 },
      { id: 'C', x: 380, z: 250, r: 30 }
    ];
    for (var oi = 0; oi < objectives.length; oi++) {
      var o = objectives[oi];
      rt.defineObjective({ id: o.id, x: o.x, z: o.z, r: o.r, priority: o.id === 'B' ? 1.35 : 1 });
      o.owner = 'neutral';
      o.progress = { us: 0, ge: 0 };
    }

    var bodies = Object.create(null);
    var order = [];
    var effects = [];
    var stats = {
      shots: 0,
      hits: 0,
      kills: { us: 0, ge: 0 },
      captures: [],
      history: []
    };
    var time = 0;
    var ended = false;
    var winner = null;
    var nextHistory = 30;
    var nextTacSample = 0;
    var tactical = {
      samples: 0,
      contactSamples: 0,
      exposedSamples: 0,
      shelteredSamples: 0,
      suppressedSamples: 0,
      movingContactSamples: 0,
      coverActionSamples: 0,
      firstContactAt: null,
      firstShelteredAt: null
    };

    function sideName(side) {
      return side === 0 ? 'us' : 'ge';
    }
    function bodyList(side, aliveOnly) {
      var out = [];
      for (var k = 0; k < order.length; k++) {
        var b = bodies[order[k]];
        if (side != null && b.side !== side) continue;
        if (aliveOnly && !b.alive) continue;
        out.push(b);
      }
      return out;
    }
    function segmentHitsCircle(ax, az, bx, bz, cx, cz, r) {
      var dx = bx - ax,
        dz = bz - az;
      var len2 = dx * dx + dz * dz || 1e-9;
      var t = clamp(((cx - ax) * dx + (cz - az) * dz) / len2, 0, 1);
      var px = ax + dx * t - cx,
        pz = az + dz * t - cz;
      return px * px + pz * pz < r * r;
    }
    function los(ax, az, bx, bz) {
      for (var k = 0; k < covers.length; k++) {
        var c = covers[k];
        if (segmentHitsCircle(ax, az, bx, bz, c.x, c.z, c.r * 0.78)) return false;
      }
      return true;
    }
    function free(x, z, margin) {
      if (x < 2 || z < 2 || x > size - 2 || z > size - 2) return false;
      for (var k = 0; k < covers.length; k++) {
        var c = covers[k];
        var dx = x - c.x,
          dz = z - c.z;
        if (dx * dx + dz * dz < (c.r + margin) * (c.r + margin)) return false;
      }
      return true;
    }
    function coverInfo(extId, tx, tz, radius, dx, dz) {
      var b = bodies[extId];
      if (!b) return { sheltered: false, spots: [] };
      var nearestCover = 1e9;
      for (var nc = 0; nc < covers.length; nc++) {
        var cd = dist(b.x, b.z, covers[nc].x, covers[nc].z) - covers[nc].r;
        if (cd < nearestCover) nearestCover = cd;
      }
      /* Sheltered means behind cover he is actually using, not merely that
         some distant hedge crosses the line to the threat. */
      var sheltered = nearestCover < 4 && !los(b.x, b.z, tx, tz);
      var spots = [];
      for (var k = 0; k < covers.length; k++) {
        var c = covers[k];
        if (dist(b.x, b.z, c.x, c.z) > radius + c.r + 4) continue;
        var d = norm(c.x - tx, c.z - tz);
        var hx = c.x + d.x * (c.r + 1.7),
          hz = c.z + d.z * (c.r + 1.7);
        if (!free(hx, hz, 0.7)) continue;
        var dd = dist(b.x, b.z, hx, hz);
        if (dd > radius) continue;
        if (los(hx, hz, tx, tz)) continue; // must actually break the line
        var forward = ((hx - b.x) * dx + (hz - b.z) * dz) / (dd || 1);
        var score = 1 - (dd / radius) * 0.55 + forward * 0.28 + (dd < 8 ? 0.16 : 0);
        spots.push({ x: hx, z: hz, score: score });
      }
      spots.sort(function (a, b) {
        return b.score - a.score;
      });
      if (spots.length > 4) spots.length = 4;
      return { sheltered: sheltered, spots: spots };
    }
    function norm(x, z) {
      var d = Math.sqrt(x * x + z * z) || 1;
      return { x: x / d, z: z / d };
    }

    rt.adapter.cover = coverInfo;

    /* ---- order of battle ---- */
    function spawnSide(side) {
      var tag = sideName(side);
      var north = opts.swap ? side === 0 : side === 1;
      var baseZ = north ? 465 : 35;
      var hq = tag + '-hq';
      rt.spawn({ id: hq, kind: K.FORCE, side: side, x: 250, z: north ? 480 : 20 });
      var count = side === 0 ? squadCount : enemySquads;
      for (var s = 0; s < count; s++) {
        var sx = 70 + s * 90;
        var sz = baseZ + (s % 2) * 10 * (north ? -1 : 1);
        var sqId = tag + '-s' + s;
        rt.spawn({
          id: sqId,
          kind: K.SQUAD,
          side: side,
          role: s === 3 ? 1 : 0, // one reserve squad per side
          parent: hq,
          x: sx,
          z: sz
        });
        for (var m = 0; m < perSquad; m++) {
          var role = m === 0 ? ROLE.sergeant : m === 1 ? ROLE.gunner : m === 2 ? ROLE.scout : ROLE.rifleman;
          var row = Math.floor(m / 2),
            sideOffset = m % 2 ? 1 : -1;
          var x = sx + sideOffset * 2.8;
          var z = sz - row * 3 * (north ? -1 : 1);
          var id = sqId + '-m' + m;
          var idx = rt.spawn({
            id: id,
            kind: K.SOLDIER,
            side: side,
            role: role,
            team: m % 2,
            parent: sqId,
            x: x,
            z: z
          });
          bodies[id] = {
            id: id,
            idx: idx,
            side: side,
            role: role,
            team: m % 2,
            squad: sqId,
            x: x,
            z: z,
            heading: north ? Math.PI : 0,
            hp: 100,
            ammo: 8,
            alive: true,
            cooldown: rng.range(0, 0.5),
            reload: 0,
            stance: 'stand',
            moving: false,
            visible: new Set(),
            flash: 0,
            hitFlash: 0
          };
          order.push(id);
        }
      }
    }
    if (opts.reverseSpawn) {
      spawnSide(1);
      spawnSide(0);
    } else {
      spawnSide(0);
      spawnSide(1);
    }

    function moveBodyTo(id, x, z, heading) {
      var b = bodies[id];
      if (!b) return;
      b.x = x;
      b.z = z;
      b.heading = heading == null ? b.heading : heading;
      rt.f.x[b.idx] = x;
      rt.f.z[b.idx] = z;
      rt.f.safeX[b.idx] = x;
      rt.f.safeZ[b.idx] = z;
    }
    function moveSquadTo(sqId, x, z) {
      var sq = rt.idOf(sqId);
      if (sq < 0) return;
      var kids = rt.children[sq];
      for (var k = 0; k < kids.length; k++) {
        var j = kids[k];
        var row = Math.floor(k / 2),
          sideOffset = k % 2 ? 1 : -1;
        moveBodyTo(
          rt.ext[j],
          x + sideOffset * 2.8,
          z - row * 3 * (rt.i.side[j] === 0 ? 1 : -1),
          rt.i.side[j] === 0 ? 0 : Math.PI
        );
      }
      rt.f.safeX[sq] = x;
      rt.f.safeZ[sq] = z;
    }
    function setupScenario() {
      if (scenario === 'defense') {
        var spots = {
          'ge-s0': [250, 285],
          'ge-s1': [120, 285],
          'ge-s2': [380, 285],
          'ge-s3': [250, 420],
          'ge-s4': [250, 350]
        };
        for (var id in spots) if (rt.idOf(id) >= 0) moveSquadTo(id, spots[id][0], spots[id][1]);
        var hq = rt.idOf('ge-hq');
        rt.objBelief[hq] = rt.objBelief[hq] || Object.create(null);
        for (var k = 0; k < objectives.length; k++) {
          objectives[k].owner = 'ge';
          var ro = rt.objective(objectives[k].id);
          if (ro) ro.owner = 'ge';
          rt.objBelief[hq][objectives[k].id] = { owner: 'ge', t: 0 };
        }
      } else if (scenario === 'cutoff') {
        var lone = 'us-s0-m7';
        if (bodies[lone]) {
          moveBodyTo(lone, 400, 250, Math.PI / 2);
          var li = rt.idOf(lone);
          rt.f.safeX[li] = 250;
          rt.f.safeZ[li] = 150; // last rally he was given before the link broke
        }
        if (rt.idOf('ge-s1') >= 0) moveSquadTo('ge-s1', 440, 400);
      } else if (scenario === 'open-cover') {
        if (rt.idOf('us-s0') >= 0) moveSquadTo('us-s0', 100, 190);
        if (rt.idOf('ge-s0') >= 0) moveSquadTo('ge-s0', 100, 310);
      } else if (scenario === 'command-delay') {
        rt.cfg.radioDelay = 4.5;
        rt.cfg.voicePerMetre = 0.03;
      }
    }
    setupScenario();

    function perception() {
      var all = bodyList(null, true);
      for (var a = 0; a < all.length; a++) {
        var b = all[a];
        var visible = [];
        var friends = [];
        for (var c = 0; c < all.length; c++) {
          var o = all[c];
          if (o === b) continue;
          var d = dist(b.x, b.z, o.x, o.z);
          if (o.side === b.side) {
            if (d < 45) {
              var oi = rt.intent(o.idx);
              friends.push({
                id: o.id,
                x: o.x,
                z: o.z,
                heard: d < 20,
                withdrawing: oi.action === 'fallback'
              });
            }
            continue;
          }
          var range = 112 * (o.stance === 'prone' ? 0.5 : o.stance === 'crouch' ? 0.75 : 1);
          if (o.moving) range *= 1.18;
          if (d > range) continue;
          var fx = Math.sin(b.heading),
            fz = Math.cos(b.heading);
          var dot = ((o.x - b.x) * fx + (o.z - b.z) * fz) / (d || 1);
          if (d > 12 && dot < 0.38) continue; // ~68 degree focus cone
          if (!los(b.x, b.z, o.x, o.z)) continue;
          visible.push({
            sub: o.idx,
            id: o.id,
            x: o.x,
            z: o.z,
            vx: 0,
            vz: 0,
            stance: o.stance,
            moving: o.moving
          });
        }
        rt.observe(b.idx, {
          x: b.x,
          z: b.z,
          heading: b.heading,
          hp: b.hp,
          ammo: b.ammo,
          visible: visible,
          friends: friends
        });
        b.visible = new Set(
          visible.map(function (v) {
            return v.sub;
          })
        );
      }
    }

    function moveBody(b, it, dt) {
      b.moving = false;
      if (!it.move) return;
      var dx = it.x - b.x,
        dz = it.z - b.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.9) return;
      var speed = it.mode === 'dash' ? 4.7 : it.mode === 'crawl' ? 1.15 : 2.8;
      if (it.stance === 'crouch') speed *= 0.74;
      if (it.stance === 'prone') speed *= 0.42;
      if (rt.f.stress[b.idx] > 0.75) speed *= 0.82;
      var dir = { x: dx / d, z: dz / d };

      /* Personal space: local repulsion, no central formation solver. */
      var all = bodyList(b.side, true);
      for (var k = 0; k < all.length; k++) {
        var o = all[k];
        if (o === b) continue;
        var ox = b.x - o.x,
          oz = b.z - o.z;
        var dd = ox * ox + oz * oz;
        if (dd > 1e-6 && dd < 9) {
          var away = Math.sqrt(dd);
          dir.x += (ox / away) * 0.45;
          dir.z += (oz / away) * 0.45;
        }
      }
      var dl = Math.sqrt(dir.x * dir.x + dir.z * dir.z) || 1;
      dir.x /= dl;
      dir.z /= dl;

      var step = speed * dt;
      var baseAngle = Math.atan2(dir.x, dir.z);
      var bias = Math.cos(baseAngle) >= 0 ? 1 : -1;
      var angles = [0, bias * 0.6, -bias * 0.6, bias * 1.15, -bias * 1.15, bias * 1.55, -bias * 1.55];
      var moved = false;
      for (var a = 0; a < angles.length; a++) {
        var ang = Math.atan2(dir.x, dir.z) + angles[a];
        var nx = b.x + Math.sin(ang) * step,
          nz = b.z + Math.cos(ang) * step;
        if (free(nx, nz, 0.65)) {
          b.x = nx;
          b.z = nz;
          b.heading = ang;
          moved = true;
          break;
        }
      }
      b.moving = moved;
    }

    function fireBody(b, it, dt) {
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.reload > 0) {
        b.reload -= dt;
        if (b.reload <= 0) b.ammo = 8;
      }
      b.flash = Math.max(0, b.flash - dt);
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      if (!it.fire || b.reload > 0 || b.cooldown > 0 || b.ammo <= 0) return;
      var tx,
        tz,
        target = null;
      if (it.fire === 1 && it.target) {
        target = bodies[it.target];
        if (!target || !target.alive) return;
        tx = target.x;
        tz = target.z;
      } else {
        tx = b.x + Math.sin(b.aimHeading || b.heading) * 65;
        tz = b.z + Math.cos(b.aimHeading || b.heading) * 65;
      }
      var d = dist(b.x, b.z, tx, tz);
      if (d > 120 || !los(b.x, b.z, tx, tz)) return;
      b.ammo--;
      b.cooldown = b.role === ROLE.gunner ? 0.2 : 0.7;
      b.flash = 0.08;
      stats.shots++;
      rt.noise(b.x, b.z, b.side, 145, true);
      effects.push({ kind: 'shot', x: b.x, z: b.z, tx: tx, tz: tz, side: b.side, life: 0.09 });
      if (b.ammo <= 0) b.reload = b.role === ROLE.gunner ? 3.4 : 2.5;

      if (!target) {
        /* Suppressive fire still frightens anyone near the beaten zone. */
        var foes = bodyList(1 - b.side, true);
        for (var k = 0; k < foes.length; k++)
          if (dist(foes[k].x, foes[k].z, tx, tz) < 7)
            rt.signal(foes[k].idx, 'suppressed', { x: b.x, z: b.z });
        return;
      }
      var base = b.role === ROLE.gunner ? 0.3 : 0.235;
      var rangeFactor = clamp(1 - d / 170, 0.28, 1);
      var shooterStance = b.stance === 'prone' ? 1.12 : b.stance === 'crouch' ? 1 : 0.82;
      var targetStance = target.stance === 'prone' ? 0.45 : target.stance === 'crouch' ? 0.7 : 1;
      var moveFactor = (b.moving ? 0.62 : 1) * (target.moving ? 0.76 : 1);
      var shooterCalm = 1 - 0.45 * clamp(rt.f.stress[b.idx], 0, 1);
      var shooterPinned = rt.i.underFire[b.idx] ? 0.74 : 1;
      var hit =
        rng.next() <
        base * rangeFactor * shooterStance * targetStance * moveFactor * shooterCalm * shooterPinned;
      if (hit) {
        var damage = 34 + rng.next() * 20;
        target.hp -= damage;
        target.hitFlash = 0.15;
        stats.hits++;
        effects.push({ kind: 'hit', x: target.x, z: target.z, life: 0.25 });
        rt.signal(target.idx, 'hit', {});
        if (target.hp <= 0) kill(target, b);
      } else {
        rt.signal(target.idx, 'suppressed', { x: b.x, z: b.z });
        effects.push({ kind: 'miss', x: tx, z: tz, life: 0.12 });
      }
    }

    function kill(victim, killer) {
      if (!victim.alive) return;
      victim.alive = false;
      victim.hp = 0;
      stats.kills[sideName(killer.side)]++;
      rt.signal(victim.idx, 'death', {});
      effects.push({ kind: 'death', x: victim.x, z: victim.z, side: victim.side, life: 4 });
      var witnesses = bodyList(null, true);
      for (var k = 0; k < witnesses.length; k++) {
        var w = witnesses[k];
        if (w.side === victim.side) continue;
        if (dist(w.x, w.z, victim.x, victim.z) < 120 && los(w.x, w.z, victim.x, victim.z))
          rt.signal(w.idx, 'down', { sub: victim.idx });
      }
    }

    function updateObjectives(dt) {
      var alive = bodyList(null, true);
      for (var k = 0; k < objectives.length; k++) {
        var o = objectives[k];
        var us = 0,
          ge = 0;
        for (var a = 0; a < alive.length; a++) {
          var b = alive[a];
          if (dist(b.x, b.z, o.x, o.z) <= o.r) {
            if (b.side === 0) us++;
            else ge++;
          }
        }
        var side = us && !ge ? 'us' : ge && !us ? 'ge' : null;
        if (!side) continue;
        o.progress[side] += dt;
        if (o.progress[side] < 5 || o.owner === side) continue;
        o.owner = side;
        stats.captures.push({ t: +time.toFixed(1), id: o.id, owner: side });
        for (var q = 0; q < alive.length; q++) {
          var s = alive[q];
          if (dist(s.x, s.z, o.x, o.z) < o.r + 12) rt.signal(s.idx, 'objective', { id: o.id, owner: side });
        }
      }
    }

    function execute(dt) {
      for (var e = effects.length - 1; e >= 0; e--) {
        effects[e].life -= dt;
        if (effects[e].life <= 0) effects.splice(e, 1);
      }
      var all = bodyList(null, false);
      if ((Math.round(time / dt) & 1) === 1) all.reverse();
      for (var k = 0; k < all.length; k++) {
        var b = all[k];
        if (!b.alive) continue;
        var it = rt.intent(b.idx);
        b.stance = it.stance;
        b.aimHeading = it.heading;
        moveBody(b, it, dt);
        fireBody(b, it, dt);
      }
    }

    function sampleHistory() {
      var us = bodyList(0, true).length,
        ge = bodyList(1, true).length;
      stats.history.push({
        t: +time.toFixed(0),
        us: us,
        ge: ge,
        objectives: objectives
          .map(function (o) {
            return o.id + ':' + o.owner;
          })
          .join(' ')
      });
    }

    function checkEnd() {
      var us = bodyList(0, true).length,
        ge = bodyList(1, true).length;
      if (us === 0 || ge === 0 || time >= duration) {
        ended = true;
        if (us === 0 && ge > 0) winner = 'ge';
        else if (ge === 0 && us > 0) winner = 'us';
        else {
          var usScore = stats.kills.us,
            geScore = stats.kills.ge;
          for (var k = 0; k < objectives.length; k++) {
            if (objectives[k].owner === 'us') usScore += 20;
            if (objectives[k].owner === 'ge') geScore += 20;
          }
          winner = usScore === geScore ? 'draw' : usScore > geScore ? 'us' : 'ge';
        }
      }
    }

    function sampleTactical() {
      if (time < nextTacSample) return;
      nextTacSample = time + 0.5;
      var alive = bodyList(null, true);
      for (var k = 0; k < alive.length; k++) {
        var b = alive[k];
        tactical.samples++;
        if (!rt.isContact(b.idx)) continue;
        tactical.contactSamples++;
        if (tactical.firstContactAt == null) tactical.firstContactAt = time;
        var th = rt.bestTrack(b.idx);
        var cs = rt.coverState && rt.coverState[b.idx];
        var sheltered = cs && time - cs.t < 2 ? cs.sheltered : !(th && los(b.x, b.z, th.x, th.z));
        if (sheltered) {
          tactical.shelteredSamples++;
          if (tactical.firstShelteredAt == null) tactical.firstShelteredAt = time;
        } else tactical.exposedSamples++;
        if (rt.i.underFire[b.idx]) tactical.suppressedSamples++;
        if (rt.i.move[b.idx]) tactical.movingContactSamples++;
        if (rt.actionName[b.idx] === 'cover') tactical.coverActionSamples++;
      }
    }

    function step() {
      if (ended) return false;
      time = +(time + dt).toFixed(6);
      perception();
      rt.step(time);
      execute(dt);
      sampleTactical();
      updateObjectives(dt);
      if (time >= nextHistory) {
        sampleHistory();
        nextHistory += 30;
      }
      checkEnd();
      return !ended;
    }

    function metrics() {
      var contact = tactical.contactSamples || 1;
      return {
        runtime: rt.metrics,
        tactical: tactical,
        rates: {
          exposedInContact: +(tactical.exposedSamples / contact).toFixed(3),
          shelteredInContact: +(tactical.shelteredSamples / contact).toFixed(3),
          suppressedInContact: +(tactical.suppressedSamples / contact).toFixed(3),
          movingInContact: +(tactical.movingContactSamples / contact).toFixed(3),
          coverActionShare: +(tactical.coverActionSamples / contact).toFixed(3),
          orderLatencyMean:
            rt.metrics.ordersDelivered > 0
              ? +(rt.metrics.orderLatencySum / rt.metrics.ordersDelivered).toFixed(3)
              : 0
        }
      };
    }

    function summary() {
      var us = bodyList(0, true).length,
        ge = bodyList(1, true).length;
      var perSide = squadCount * perSquad;
      var traceCounts = Object.create(null);
      for (var k = 0; k < rt.traces.length; k++) {
        var a = rt.traces[k].action;
        traceCounts[a] = (traceCounts[a] || 0) + 1;
      }
      return {
        seed: seed,
        scenario: scenario,
        time: +time.toFixed(1),
        ended: ended,
        winner: winner,
        alive: { us: us, ge: ge, total: perSide * 2 },
        kills: stats.kills,
        shots: stats.shots,
        hits: stats.hits,
        accuracy: stats.shots ? +((stats.hits / stats.shots) * 100).toFixed(1) : 0,
        captures: stats.captures,
        objectives: objectives.map(function (o) {
          return { id: o.id, owner: o.owner };
        }),
        history: stats.history,
        runtime: {
          thinks: rt.stats.thinks,
          switches: rt.stats.switches,
          messages: rt.stats.messages,
          delivered: rt.stats.delivered,
          dropped: rt.stats.dropped,
          coverQueries: rt.stats.coverQueries,
          byKind: rt.stats.byKind,
          byAction: rt.stats.byAction
        },
        recentTrace: rt.traces.slice(-16)
      };
    }

    return {
      rt: rt,
      tactics: Tactics,
      covers: covers,
      objectives: objectives,
      bodies: bodies,
      order: order,
      effects: effects,
      stats: stats,
      dt: dt,
      size: size,
      step: step,
      summary: summary,
      metrics: metrics,
      los: los,
      coverInfo: coverInfo,
      bodyList: bodyList,
      get time() {
        return time;
      },
      get ended() {
        return ended;
      },
      get winner() {
        return winner;
      }
    };
  }

  return { createBattle: createBattle };
});
