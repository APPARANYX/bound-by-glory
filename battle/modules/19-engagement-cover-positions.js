/* Engagement cover-positions sub-module (extracted from battle/engagement.js).
   Behavior-neutral extraction: every function body moved verbatim from the parent file.

   Cover is a set of physical stand slots shared by engagement and survival routes (module 52).
   This module owns the whole cover subsystem: the per-battle registry keyed on the obstacle
   snapshot (coverRegistry), the ring-of-stand-slots builder with the stand-off margin index
   (rawCoverSlots, marginIndex, buildCoverSlots), claim lifecycle (reserveCover, releaseCover,
   currentCover, dropCover, coverLive, coverAvailable, coverBodies) and the choice itself
   (coverCandidates, findCover). Engagement chooses/reserves cover; the Movement Resolver
   remains the only writer of physical destinations.

   Wiring is the reverse of the 15m -> 16 pattern: every module file loads AFTER engagement.js
   in both chains (the page appends the discovered modules after the core scripts; the harness
   loads them after the runtime block), so engagement.js cannot call this factory at its own
   load time. Instead engagement.js publishes the ctx below (_engagementCoverCtx: its closure
   utilities and the COVER_* constants, which stay there - its tuning export reads them) plus
   an attach sink (_engagementCoverAttach), and this file calls the factory with that ctx at
   ITS load time and installs the returned functions back into the parent. Until then the
   parent's delegating closures fail loudly, so a chain that loads engagement.js without this
   module says so on the first cover use instead of silently fielding soldiers in the open. */
(function (root) {
  'use strict';
  if (root._engagementCoverPositions) return;

  /* Factory: the module calls it itself at load time with engagement.js's ctx (see above). */
  root._engagementCoverPositions = function (ctx) {
    var root = ctx.root,
      dist = ctx.dist,
      posOf = ctx.posOf,
      field = ctx.field,
      state = ctx.state,
      SA = ctx.SA,
      seesFrom = ctx.seesFrom,
      USEFUL_COVER = ctx.USEFUL_COVER,
      COVER_RANGE = ctx.COVER_RANGE,
      COVER_FIRE = ctx.COVER_FIRE,
      COVER_SPACING = ctx.COVER_SPACING,
      COVER_CELL = ctx.COVER_CELL;
    var coverClaims = new WeakMap();
    var query = (root.location && root.location.search) || '',
      /* ?controllerCoverCache=0: under the controller two per-slot facts that cannot change
         while the slot exists are computed once instead of on every cover search (the controller's
         route planner scans ~400 slots per call): the nine neighbour-cell keys an availability check
         reads, and the slot's prone cover quality on the obstacle set it was built from. Same keys,
         same order, same values, same checks: play is identical, and legacy is untouched. */
      CACHED_COVER_KEYS = !/[?&]controllerCoverCache=0(?:&|#|$)/i.test(query),
      neighbourKeyCache = new WeakMap(),
      COVERED_BOUNDS =
        /[?&]coveredBounds=(1|on|true)\b/.test(query) && /[?&]localPlan=(1|on|true)\b/.test(query);
    var boundTuning = {
      maxDistance: 12,
      sampleSpacing: 0.75,
      maxExposure: 1.5,
      contactAge: 10,
      confidence: 0.5,
      maxThreats: 3
    };
    // Detached reported coordinates only: never follow contact.unit or s.target into enemy truth.
    function boundThreats(s, battle) {
      var A = SA(),
        c = A && A.soldierContact && A.soldierContact(s, battle),
        out = [];
      if (!c) return out;
      var reports = [c];
      if (c.secondary) reports.push(c.secondary);
      var shared = A.squadContactsMap && A.squadContactsMap(s.squad, battle);
      if (shared) reports = reports.concat(shared);
      for (var i = 0; i < reports.length; i++) {
        var r = reports[i];
        if (!r) continue;
        var age = battle.time - r.at;
        if (
          !Number.isFinite(r.x) ||
          !Number.isFinite(r.z) ||
          !Number.isFinite(age) ||
          age < 0 ||
          age > boundTuning.contactAge ||
          !Number.isFinite(r.confidence) ||
          r.confidence < boundTuning.confidence
        )
          continue;
        if (
          out.some(function (p) {
            return p.x === r.x && p.z === r.z;
          })
        )
          continue;
        out.push({ x: r.x, z: r.z, at: r.at, confidence: r.confidence, source: r.source || 'reported' });
        if (out.length > boundTuning.maxThreats) return []; // Unknown eligibility, not partial threat safety.
      }
      return out;
    }
    // Straight, short crouched segment only. LOS concealment is NOT ballistic protection.
    // No route search, reservations, navigation cache, destination or stance writes here.
    /* Optional stand-height survey is read-only and does not authorize a bound.
       Default remains crouch-height for original covered-maneuver acceptance. */
    function boundRoute(s, battle, point, threats, stance) {
      var N = root.BattleNavigation,
        F = field(),
        p = posOf(s),
        d = dist(p.x, p.z, point.x, point.z),
        result = { eligible: false, reason: 'unknown-contact', distance: d, samples: 0, maxExposure: 0 };
      if (!threats || !threats.length || threats.length > boundTuning.maxThreats) return result;
      if (
        !root.BattleNavigationPhysicality ||
        !N ||
        !N.movementClear ||
        !N.lineOfSightBlocked ||
        !F ||
        !F.sightBlocked ||
        !battle.heightAt
      ) {
        result.reason = 'unknown-geometry';
        return result;
      }
      if (!Number.isFinite(d) || d <= boundTuning.sampleSpacing || d > boundTuning.maxDistance) {
        result.reason = 'bound-distance';
        return result;
      }
      if (!N.movementClear(p, point)) {
        result.reason = 'nonstraight-route';
        return result;
      }
      var steps = Math.ceil(d / boundTuning.sampleSpacing),
        step = d / steps,
        exposed = 0,
        boundEye = SA().eyeHeight(stance === 'stand' ? {} : { crouching: true }),
        threatEye = SA().eyeHeight({}); // Standing height from Perception, never a hidden unit's stance.
      for (var i = 0; i <= steps; i++) {
        var t = i / steps,
          at = { x: p.x + (point.x - p.x) * t, z: p.z + (point.z - p.z) * t },
          concealed = true;
        at.y = battle.heightAt(at.x, at.z) + boundEye;
        if (!Number.isFinite(at.y)) {
          result.reason = 'unknown-geometry';
          return result;
        }
        for (var j = 0; j < threats.length; j++) {
          var threat = {
            x: threats[j].x,
            z: threats[j].z,
            y: battle.heightAt(threats[j].x, threats[j].z) + threatEye
          };
          result.samples++;
          if (!Number.isFinite(threat.y)) {
            result.reason = 'unknown-geometry';
            return result;
          }
          /* Perception's actual sight ray includes terrain silhouettes as
             well as Navigation walls and field obstacles. A ridge must count
             as concealment here; merely sampling walls ignores the ground
             between a low mover and a reported enemy position. Never use a
             hidden enemy actor's transform or actual stance. */
          if (
            SA().hasLineOfSight(
              { root: { position: at }, crouching: stance !== 'stand' },
              { root: { position: threat } },
              battle.heightAt,
              battle.obstacles
            )
          ) {
            concealed = false;
            break;
          }
        }
        if (!concealed && (i === 0 || i === steps)) {
          result.reason = 'exposed-endpoint';
          return result;
        }
        // Include the closing interval: sampled gaps must not understate exposure length.
        exposed = !concealed || exposed > 0 ? exposed + step : 0;
        result.maxExposure = Math.max(result.maxExposure, exposed);
        if (exposed > boundTuning.maxExposure) {
          result.reason = 'exposed-route';
          return result;
        }
        if (concealed) exposed = 0;
      }
      result.eligible = true;
      result.reason = 'covered-segment';
      return result;
    }
    // Read-only pre-contact station evidence. Include terrain via shipping Perception,
    // and require a standing firing ray from the same point: a concealed dead end is
    // not a firing station. The threat is always a detached reported coordinate.
    function maskedPost(battle, point, threats) {
      var A = SA(),
        N = root.BattleNavigation;
      if (
        !point ||
        !threats ||
        !threats.length ||
        threats.length > 3 ||
        !A ||
        !A.hasLineOfSight ||
        !battle.heightAt ||
        !root.BattleNavigationPhysicality ||
        !N ||
        !N.movementClear ||
        !N.movementClear(point, point)
      )
        return false;
      var low = { root: { position: point }, crouching: true },
        high = { root: { position: point } },
        firingRay = false;
      for (var i = 0; i < threats.length; i++) {
        var r = threats[i],
          age = battle.time - r.at;
        if (
          !Number.isFinite(r.x) ||
          !Number.isFinite(r.z) ||
          !Number.isFinite(age) ||
          age < 0 ||
          age > 10 ||
          !(r.confidence >= 0.5)
        )
          return false;
        var target = { root: { position: { x: r.x, z: r.z } } };
        if (A.hasLineOfSight(low, target, battle.heightAt, battle.obstacles)) return false;
        firingRay = firingRay || A.hasLineOfSight(high, target, battle.heightAt, battle.obstacles);
      }
      return firingRay;
    }
    function maskedApproach(s, battle, point, threats) {
      var p = posOf(s),
        N = root.BattleNavigation,
        d = Math.hypot(p.x - point.x, p.z - point.z);
      if (!Number.isFinite(d) || d > 6 || !N || !N.movementClear || !N.movementClear(p, point)) return false;
      var steps = Math.max(1, Math.ceil(d / 0.5));
      for (var i = 0; i <= steps; i++) {
        var at = { x: p.x + ((point.x - p.x) * i) / steps, z: p.z + ((point.z - p.z) * i) / steps };
        // Approach need only be masked; the final point separately needs a firing ray.
        for (var j = 0; j < threats.length; j++) {
          if (
            SA().hasLineOfSight(
              { root: { position: at }, crouching: true },
              { root: { position: threats[j] } },
              battle.heightAt,
              battle.obstacles
            )
          )
            return false;
        }
      }
      return maskedPost(battle, point, threats);
    }
    function coverKey(p) {
      return Math.floor(p.x / COVER_CELL) + ',' + Math.floor(p.z / COVER_CELL);
    }
    function coverRegistry(battle) {
      var obs = battle.obstacles || [],
        N = root.BattleNavigation,
        c = coverClaims.get(battle),
        version = (obs.__physicalVersion || 0) + '|' + obs.length + '|' + ((N && N.version) || 0);
      if (
        !c ||
        c.source !== obs ||
        c.version !== version ||
        c.roster !== battle._roster ||
        battle.time < c.lastTime
      ) {
        c = {
          battle: battle,
          source: obs,
          version: version,
          roster: battle._roster,
          lastTime: battle.time,
          shapes: new Map(),
          shapeIds: new Map(),
          slots: null,
          bySoldier: new Map(),
          claims: new Map(),
          bodies: new Map(),
          bodyTime: null
        };
        var physical = obs.__physicalFootprints || [];
        for (var i = 0; i < physical.length; i++)
          if (physical[i].id != null) c.shapes.set(String(physical[i].id), physical[i]);
        for (i = 0; i < obs.length; i++) {
          var fp = c.shapes.get(String(obs[i].physicalId)) || obs[i];
          if (!c.shapeIds.has(fp)) c.shapeIds.set(fp, 'cover:' + i);
        }
        coverClaims.set(battle, c);
      }
      c.lastTime = battle.time;
      return c;
    }
    function dropCover(c, e) {
      if (!e) return;
      if (c.bySoldier.get(e.soldier) === e) c.bySoldier.delete(e.soldier);
      var list = c.claims.get(coverKey(e.slot));
      if (list) {
        var i = list.indexOf(e);
        if (i >= 0) list.splice(i, 1);
      }
    }
    function coverLive(e, battle) {
      var s = e.soldier,
        q = s.squad || {},
        eng = s.eng,
        p = s.root && s.root.position;
      /* #879 3j: a broken man's flee to cover (19a) holds his slot while he runs to it and lies in it. */
      if (e.kind === 'flee')
        return !!(
          !s.dead &&
          !s.incapacitated &&
          !battle.winner &&
          p &&
          eng &&
          eng.state === 'flee' &&
          eng.fledPhase === 'cover' &&
          eng.fleeCover &&
          eng.fleeCover.slotId === e.slot.id
        );
      if (
        s.dead ||
        s.incapacitated ||
        battle.winner ||
        !p ||
        /* Spec 004 S3 (Kiro K5): a man who has not heard the retreat keeps his cover; 18b answers for him
           (off: the squad-state read). */
        ((root.BattlePersonalRetreat
          ? root.BattlePersonalRetreat.retreating(s, battle)
          : q.state === 'retreat' || q.commandPhase === 'retreat') &&
          !(
            e.kind === 'controller' &&
            root.BattleSquadStability &&
            root.BattleSquadStability.controllerBound &&
            root.BattleSquadStability.controllerBound.role(s, battle)
          )) ||
        (root.BattlePersonalRetreat
          ? root.BattlePersonalRetreat.regrouping(s, battle)
          : q.commandPhase === 'regroup') ||
        (root.BattleTacticalPositions && root.BattleTacticalPositions.current(s))
      )
        return false;
      if (e.createdAt === battle.time) return true; // selection is committed by its caller in this tick
      var near = dist(p.x, p.z, e.slot.x, e.slot.z) <= COVER_SPACING;
      if (e.kind === 'controller' && root.BattleSquadStability.controllerBound.role(s, battle)) return true;
      if (e.kind === 'route')
        return !!(s._tacticalRoute && s._tacticalRoute.coverSlotId === e.slot.id) || near;
      return !!(
        eng &&
        eng.cover &&
        eng.cover.slotId === e.slot.id &&
        (eng.state === 'bound' || (near && ['engage', 'pinned', 'orient', 'alert'].indexOf(eng.state) >= 0))
      );
    }
    function currentCover(s, battle) {
      var c = coverRegistry(battle),
        e = c.bySoldier.get(s);
      if (e && !coverLive(e, battle)) {
        dropCover(c, e);
        return null;
      }
      return e || null;
    }
    function releaseCover(s, battle, kind) {
      var c = coverRegistry(battle),
        e = c.bySoldier.get(s);
      if (e && (!kind || e.kind === kind)) dropCover(c, e);
    }
    function slotPad() {
      var P = root.BattleNavigationPhysicality;
      return Math.max(0.9, ((P && P.routeMargin) || 1.15) + 0.05);
    }
    function coverEligible(F, ob) {
      return F.obstacleHeight(ob) >= 0.5 && (ob.cover == null ? 1 : +ob.cover) <= USEFUL_COVER;
    }
    function rawCoverSlots(c, ob, fp) {
      var slots = [],
        pad = slotPad(),
        id = c.shapeIds.get(fp);
      function add(x, z, nx, nz) {
        var slot = {
          id: id + ':' + slots.length,
          x: x,
          z: z,
          normalX: nx,
          normalZ: nz,
          obstacle: ob,
          shape: fp,
          type: ob.type || 'cover'
        };
        slots.push(slot);
      }
      if (fp.shape === 'obb') {
        var ux = isFinite(+fp.ux) ? +fp.ux : 1,
          uz = +fp.uz || 0,
          l = Math.hypot(ux, uz) || 1;
        ux /= l;
        uz /= l;
        var vx = isFinite(+fp.vx) ? +fp.vx : -uz,
          vz = isFinite(+fp.vz) ? +fp.vz : ux,
          vl = Math.hypot(vx, vz) || 1;
        vx /= vl;
        vz /= vl;
        var hx = +fp.hx || 0.5,
          hz = +fp.hz || 0.5;
        function face(half, nx, nz, tx, tz, depth) {
          var n = Math.max(1, Math.floor((half * 2) / COVER_SPACING));
          for (var i = 0; i < n; i++) {
            var along = ((i + 0.5) * half * 2) / n - half;
            add(fp.x + nx * (depth + pad) + tx * along, fp.z + nz * (depth + pad) + tz * along, nx, nz);
          }
        }
        face(hx, vx, vz, ux, uz, hz);
        face(hx, -vx, -vz, ux, uz, hz);
        face(hz, ux, uz, vx, vz, hx);
        face(hz, -ux, -uz, vx, vz, hx);
        /* #879 3g: one slot centred behind each firing gap on each long face. Appended, so earlier ids keep their
           index and the overlap pass (newest first) keeps it over a face slot within claim spacing. */
        (fp.notches || []).forEach(function (n) {
          var along = (n.u0 + n.u1) / 2;
          add(fp.x + vx * (hz + pad) + ux * along, fp.z + vz * (hz + pad) + uz * along, vx, vz);
          add(fp.x - vx * (hz + pad) + ux * along, fp.z - vz * (hz + pad) + uz * along, -vx, -vz);
        });
      } else {
        var radius = (+fp.radius || 1) + pad,
          count = Math.max(4, Math.floor((Math.PI * 2 * radius) / COVER_SPACING));
        for (var i = 0; i < count; i++) {
          var a = (i * Math.PI * 2) / count;
          add(fp.x + Math.cos(a) * radius, fp.z + Math.sin(a) * radius, Math.cos(a), Math.sin(a));
        }
      }
      return slots;
    }
    /* Every obstacle rings itself with slots, so neighbouring pieces of cover produce slots that
     sit on top of each other. Build them all once per map version in obstacle order, drop the
     unusable ones, then walk from the newest back and delete any older slot within claim spacing
     of one already kept: no two surviving slots overlap, so every slot shown can be taken. */
    /* Distance from a point to an obstacle's ground footprint (0 inside). */
    function footprintGap(fp, x, z) {
      if (fp.shape === 'obb') {
        var ux = isFinite(+fp.ux) ? +fp.ux : 1,
          uz = +fp.uz || 0,
          l = Math.hypot(ux, uz) || 1;
        ux /= l;
        uz /= l;
        var vx = isFinite(+fp.vx) ? +fp.vx : -uz,
          vz = isFinite(+fp.vz) ? +fp.vz : ux,
          vl = Math.hypot(vx, vz) || 1;
        vx /= vl;
        vz /= vl;
        var dx = x - fp.x,
          dz = z - fp.z,
          a = Math.abs(dx * ux + dz * uz) - (+fp.hx || 0.5),
          b = Math.abs(dx * vx + dz * vz) - (+fp.hz || 0.5);
        return Math.hypot(Math.max(a, 0), Math.max(b, 0));
      }
      return Math.max(0, dist(x, z, fp.x, fp.z) - (+fp.radius || 1));
    }
    /* Every standing obstacle keeps a stand-off margin that no slot may enter. Defence works
     (sandbags, log walls, trenches) are chains of cover circles that are not physical footprints,
     so neither the collision line nor the planner's stand check sees them; without this, one
     circle's ring of slots landed on top of its neighbours. */
    function marginIndex(F, c, pad) {
      var cell = 4,
        grid = new Map(),
        seen = new Set();
      for (var i = 0; i < c.source.length; i++) {
        var ob = c.source[i];
        if (F.obstacleHeight(ob) < 0.5) continue;
        var fp = c.shapes.get(String(ob.physicalId)) || ob,
          ext = (fp.shape === 'obb' ? Math.hypot(+fp.hx || 0.5, +fp.hz || 0.5) : +fp.radius || 1) + pad;
        if (seen.has(fp)) continue;
        seen.add(fp);
        for (var cx = Math.floor((fp.x - ext) / cell); cx <= Math.floor((fp.x + ext) / cell); cx++)
          for (var cz = Math.floor((fp.z - ext) / cell); cz <= Math.floor((fp.z + ext) / cell); cz++) {
            var k = cx + ',' + cz,
              list = grid.get(k);
            if (!list) grid.set(k, (list = []));
            list.push(fp);
          }
      }
      return function (x, z) {
        var list = grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell));
        if (list)
          for (var j = 0; j < list.length; j++) if (footprintGap(list[j], x, z) < pad - 0.01) return false;
        return true;
      };
    }
    function buildCoverSlots(c) {
      var F = field(),
        N = root.BattleNavigation,
        P = root.BattleNavigationPhysicality,
        all = [],
        seen = new Set();
      c.slots = new Map();
      c.quality = new Map();
      var outsideMargins = F
        ? marginIndex(F, c, slotPad())
        : function () {
            return true;
          };
      /* A slot must be somewhere a body can stand: the planner's stand envelope (route margin
       around every shape, not just this one) must accept it unchanged, or the planner would
       quietly move the soldier off it. */
      function standable(slot) {
        if (N && !N.movementClear(slot, slot)) return false;
        if (!P || !P.resolveStandGoal) return true;
        var stand = P.resolveStandGoal(c.battle, null, slot);
        return !!stand && dist(stand.x, stand.z, slot.x, slot.z) < 0.01;
      }
      for (var i = 0; i < c.source.length; i++) {
        var ob = c.source[i],
          fp = c.shapes.get(String(ob.physicalId)) || ob;
        if (seen.has(fp)) continue;
        seen.add(fp);
        c.slots.set(fp, []);
        if (!F || !coverEligible(F, ob)) continue;
        var raw = rawCoverSlots(c, ob, fp);
        for (var j = 0; j < raw.length; j++) {
          var slot = raw[j];
          if (!outsideMargins(slot.x, slot.z) || !standable(slot)) continue;
          var quality = F.coverPotentialAt(c.source, slot.x, slot.z);
          if (quality > USEFUL_COVER) continue;
          if (CACHED_COVER_KEYS) c.quality.set(slot, quality);
          all.push(slot);
        }
      }
      var grid = new Map(),
        kept = [];
      function cell(x, z) {
        return Math.floor(x / COVER_SPACING) + ',' + Math.floor(z / COVER_SPACING);
      }
      for (i = all.length - 1; i >= 0; i--) {
        var slot = all[i],
          cx = Math.floor(slot.x / COVER_SPACING),
          cz = Math.floor(slot.z / COVER_SPACING),
          clash = false;
        for (var x = -1; x <= 1 && !clash; x++)
          for (var z = -1; z <= 1 && !clash; z++) {
            var list = grid.get(cx + x + ',' + (cz + z));
            if (list)
              for (var k = 0; k < list.length; k++)
                if (dist(list[k].x, list[k].z, slot.x, slot.z) < COVER_SPACING - 0.001) {
                  clash = true;
                  break;
                }
          }
        if (clash) continue;
        var key = cell(slot.x, slot.z),
          bucket = grid.get(key);
        if (!bucket) grid.set(key, (bucket = []));
        bucket.push(slot);
        kept.push(slot);
      }
      for (i = kept.length - 1; i >= 0; i--) c.slots.get(kept[i].shape).push(kept[i]);
      c.slotCount = kept.length;
      c.slotsPruned = all.length - kept.length;
    }
    function coverSlots(c, ob) {
      if (!c.slots) buildCoverSlots(c);
      return c.slots.get(c.shapes.get(String(ob.physicalId)) || ob) || [];
    }
    function coverBodies(c, battle) {
      if (c.bodyTime === battle.time) return;
      c.bodyTime = battle.time;
      c.bodies.clear();
      var roster = battle._roster || {};
      ['us', 'ge'].forEach(function (f) {
        (roster[f] || []).forEach(function (s) {
          if (s.dead || !s.root) return;
          [s.root.position, s.destination].forEach(function (p) {
            if (!p) return;
            var k = coverKey(p),
              list = c.bodies.get(k);
            if (!list) c.bodies.set(k, (list = []));
            list.push({ soldier: s, point: { x: p.x, z: p.z } });
          });
        });
      });
    }
    /* The nine keys coverAvailable scans, in its own order (x outer, z inner). Cached per slot object and
       revalidated against its coordinates, so a moved or ad hoc point never reads stale cells. */
    function neighbourKeys(slot) {
      var hit = neighbourKeyCache.get(slot);
      if (hit && hit.x === slot.x && hit.z === slot.z) return hit.keys;
      var cx = Math.floor(slot.x / COVER_CELL),
        cz = Math.floor(slot.z / COVER_CELL),
        keys = [];
      for (var x = -1; x <= 1; x++) for (var z = -1; z <= 1; z++) keys.push(cx + x + ',' + (cz + z));
      neighbourKeyCache.set(slot, { x: slot.x, z: slot.z, keys: keys });
      return keys;
    }
    function coverAvailableCached(c, slot, s, battle) {
      if (!coverUnclaimed(c, slot, s, battle)) return false;
      var N = root.BattleNavigation;
      return !N || N.movementClear(slot, slot);
    }
    /* coverAvailable's claim and body scan, with its stale-claim drops, without the stand check. */
    function coverUnclaimed(c, slot, s, battle) {
      coverBodies(c, battle);
      var keys = neighbourKeys(slot);
      for (var n = 0; n < 9; n++) {
        var key = keys[n],
          list = c.claims.get(key);
        if (list)
          for (var i = list.length - 1; i >= 0; i--) {
            var e = list[i];
            if (!coverLive(e, battle)) {
              dropCover(c, e);
              continue;
            }
            if (e.soldier !== s && dist(e.slot.x, e.slot.z, slot.x, slot.z) < COVER_SPACING - 0.001)
              return false;
          }
        var bodies = c.bodies.get(key);
        if (bodies)
          for (i = 0; i < bodies.length; i++) {
            var body = bodies[i];
            if (
              body.soldier !== s &&
              !body.soldier.dead &&
              dist(body.point.x, body.point.z, slot.x, slot.z) < 0.9
            )
              return false;
          }
      }
      return true;
    }
    function coverAvailable(c, slot, s, battle) {
      if (CACHED_COVER_KEYS) return coverAvailableCached(c, slot, s, battle);
      coverBodies(c, battle);
      var cx = Math.floor(slot.x / COVER_CELL),
        cz = Math.floor(slot.z / COVER_CELL);
      for (var x = -1; x <= 1; x++)
        for (var z = -1; z <= 1; z++) {
          var key = cx + x + ',' + (cz + z),
            list = c.claims.get(key) || [];
          for (var i = list.length - 1; i >= 0; i--) {
            var e = list[i];
            if (!coverLive(e, battle)) {
              dropCover(c, e);
              continue;
            }
            if (e.soldier !== s && dist(e.slot.x, e.slot.z, slot.x, slot.z) < COVER_SPACING - 0.001)
              return false;
          }
          var bodies = c.bodies.get(key) || [];
          for (i = 0; i < bodies.length; i++) {
            var body = bodies[i];
            if (
              body.soldier !== s &&
              !body.soldier.dead &&
              dist(body.point.x, body.point.z, slot.x, slot.z) < 0.9
            )
              return false;
          }
        }
      var N = root.BattleNavigation;
      return !N || N.movementClear(slot, slot);
    }
    function reserveCover(s, battle, slot, kind) {
      var c = coverRegistry(battle);
      if (!slot || !coverAvailable(c, slot, s, battle)) return null;
      var prev = c.bySoldier.get(s);
      if (prev && prev.slot === slot && prev.kind === kind) return prev;
      dropCover(c, prev);
      var e = { slot: slot, soldier: s, kind: kind || 'engagement', createdAt: battle.time };
      c.bySoldier.set(s, e);
      var k = coverKey(slot),
        list = c.claims.get(k);
      if (!list) c.claims.set(k, (list = []));
      list.push(e);
      return e;
    }
    function coverCandidates(s, battle, threat, maxRange) {
      return candidatesWhere(s, battle, threat, maxRange, null);
    }
    /* coverCandidates for a caller that will discard every slot `keep` refuses (13g's route corridor).
       Under the controller cache a refused slot skips what only the result needs (stand check,
       quality, the candidate record), but still passes through the same shield test and claim scan,
       so stale claims are dropped exactly when they would have been. The result is coverCandidates
       minus the refused slots, in the same order; with the cache off `keep` is ignored. */
    /* `tally` (#879 item 2, observe-only): only S1 take-cover's search passes it, and only with a probe attached. It
       counts why each nearby slot is not a candidate; the result is the same with or without it. */
    function candidatesWhere(s, battle, threat, maxRange, keep, tally) {
      if (!CACHED_COVER_KEYS) keep = null;
      var F = field();
      function count(code) {
        tally[code] = (tally[code] || 0) + 1;
      }
      if (!F || !threat) return [];
      var c = coverRegistry(battle),
        p = posOf(s),
        t = threat.root ? posOf(threat) : threat;
      /* A legal standoff slot may be closer than its sheltering footprint.
         Pad discovery only; exact slot distance, shielding, route and
         reservation checks remain intact. */
      var obs = F.nearby(battle.obstacles, p.x, p.z, maxRange + slotPad()),
        out = [],
        seen = new Set(),
        P = root.BattleNavigationPhysicality;
      if (tally) tally.obstacles = (tally.obstacles || 0) + obs.length;
      for (var i = 0; i < obs.length; i++) {
        var slots = coverSlots(c, obs[i]);
        if (!slots.length || seen.has(slots)) continue;
        seen.add(slots);
        for (var j = 0; j < slots.length; j++) {
          var slot = slots[j],
            dx = t.x - slot.x,
            dz = t.z - slot.z;
          if (dx * slot.normalX + dz * slot.normalZ >= 0 || dist(p.x, p.z, slot.x, slot.z) > maxRange) {
            if (tally) count(dist(p.x, p.z, slot.x, slot.z) > maxRange ? 'out-of-range' : 'faces-away');
            continue;
          }
          // The sheltering physical volume must actually lie between this slot and the threat.
          if (P && P.shapeHit && !P.shapeHit(slot, t, slot.shape, 0)) {
            if (tally) count('no-shelter');
            continue;
          }
          if (keep && !keep(slot)) {
            coverUnclaimed(c, slot, s, battle);
            continue;
          }
          if (!coverAvailable(c, slot, s, battle)) {
            if (tally) count('held');
            continue;
          }
          /* The registry is rebuilt whenever battle.obstacles changes (identity, length or physical
             version), so a stored build-time quality is this same call on this same obstacle set. */
          var quality = CACHED_COVER_KEYS ? c.quality.get(slot) : undefined;
          if (quality === undefined) quality = F.coverPotentialAt(battle.obstacles, slot.x, slot.z);
          if (quality > USEFUL_COVER) {
            if (tally) count('poor-quality');
            continue;
          }
          if (tally) count('candidate');
          out.push({
            x: slot.x,
            z: slot.z,
            slotId: slot.id,
            slot: slot,
            quality: quality,
            distance: dist(p.x, p.z, slot.x, slot.z),
            obstacle: slot.obstacle,
            type: slot.type
          });
        }
      }
      return out;
    }
    function coverSnapshot(battle) {
      var c = coverRegistry(battle),
        F = field(),
        out = [],
        seen = new Set();
      for (var i = 0; i < c.source.length; i++) {
        var slots = coverSlots(c, c.source[i]);
        if (!slots.length || seen.has(slots)) continue;
        seen.add(slots);
        for (var j = 0; j < slots.length; j++) {
          var slot = slots[j];
          var e = null,
            list = c.claims.get(coverKey(slot)) || [];
          for (var k = 0; k < list.length; k++)
            if (list[k].slot === slot && coverLive(list[k], battle)) {
              e = list[k];
              break;
            }
          var occupied = e && dist(posOf(e.soldier).x, posOf(e.soldier).z, slot.x, slot.z) <= 0.45;
          out.push({
            id: slot.id,
            x: slot.x,
            z: slot.z,
            normalX: slot.normalX,
            normalZ: slot.normalZ,
            type: slot.type,
            status: e ? (occupied ? 'occupied' : 'reserved') : 'free',
            soldierId: e ? e.soldier.id : null,
            faction: e ? e.soldier.faction : null
          });
        }
      }
      return out;
    }
    function reachable(from, to) {
      var N = root.BattleNavigation;
      if (!N) return true;
      if (!N.movementClear(to, to)) return false;
      if (N.movementClear(from, to)) return true;
      var path = N.findPath(from, to);
      return !!(
        path &&
        path.length &&
        dist(path[path.length - 1].x, path[path.length - 1].z, to.x, to.z) <= 0.35
      );
    }
    /* #879 item 2 census (observe-only, take-cover's probe tally only): for a search that found no candidate, how far
       the nearest slot lies at all, and the nearest one that faces the threat with its shelter in between, whatever
       the range, claims or quality. Reads the registry's built slots and the same shelter test; writes nothing. */
    function nearestCover(s, battle, threat) {
      var c = coverRegistry(battle),
        p = posOf(s),
        t = threat.root ? posOf(threat) : threat,
        P = root.BattleNavigationPhysicality,
        out = { anyM: null, shelteringM: null };
      if (!c.slots) buildCoverSlots(c); // the same lazy build any search makes; deterministic from the obstacles
      c.slots.forEach(function (slots) {
        for (var j = 0; j < slots.length; j++) {
          var slot = slots[j],
            d = dist(p.x, p.z, slot.x, slot.z);
          if (out.anyM == null || d < out.anyM) out.anyM = d;
          if (out.shelteringM != null && d >= out.shelteringM) continue;
          if ((t.x - slot.x) * slot.normalX + (t.z - slot.z) * slot.normalZ >= 0) continue;
          if (P && P.shapeHit && !P.shapeHit(slot, t, slot.shape, 0)) continue;
          out.shelteringM = d;
        }
      });
      return out;
    }
    /* #879 item 3a census (observe-only, take-cover's probe tally only): the cover type and height band of a candidate
       refused on standing LOS, and whether the corners of its face would serve: just inside each end (still behind the
       face) and just past it, at the slot's depth. A corner serves when the same shelter test and the same standing LOS
       test both pass from it. Pure reads; nothing is added to the registry. */
    function heightBand(h) {
      return !(h > 0)
        ? 'unknown'
        : h < 1.2
          ? '<1.2m'
          : h < 1.8
            ? '1.2-1.8m'
            : h < 3
              ? '1.8-3m'
              : h < 6
                ? '3-6m'
                : '6m+';
    }
    function slotKind(pt) {
      var ob = pt.obstacle || (pt.slot && pt.slot.obstacle) || {},
        fp = (pt.slot && pt.slot.shape) || ob;
      return {
        type: String(ob.type || pt.type || 'cover'),
        height: heightBand(+ob.height || +fp.height || +ob.visibleHeight)
      };
    }
    /* What blinds him at the slot: his own cover ('own-cover', which a corner or a lower slot can answer), other cover
       on the line ('other-cover', which no slot on this shape answers), or neither ('ground', terrain or a crest). The
       same sight geometry as Perception's line of sight (eye heights, the obstacle field's first blocker). */
    function blindBy(pt, target, battle) {
      var F = field(),
        A = SA();
      if (!F || !F.sightBlocker || !A.eyeHeight) return 'unknown';
      var t = target.root ? posOf(target) : target,
        a = { x: pt.x, z: pt.z, y: battle.heightAt(pt.x, pt.z) + A.eyeHeight({}) },
        b = {
          x: t.x,
          z: t.z,
          y: battle.heightAt(t.x, t.z) + (target.root ? A.eyeHeight(target) : A.eyeHeight({}))
        },
        hit = F.sightBlocker(battle.obstacles, a, b);
      if (!hit) return 'ground';
      var ob = pt.obstacle || (pt.slot && pt.slot.obstacle) || {},
        fp = pt.slot && pt.slot.shape;
      return hit === ob ||
        hit === fp ||
        (hit.physicalId != null && String(hit.physicalId) === String(ob.physicalId))
        ? 'own-cover'
        : 'other-cover';
    }
    function cornerReach(pt, target, battle) {
      var slot = pt.slot,
        fp = slot && slot.shape,
        P = root.BattleNavigationPhysicality,
        out = { inside: false, past: false };
      if (!fp || fp.shape !== 'obb' || !P || !P.shapeHit) return out;
      var ux = isFinite(+fp.ux) ? +fp.ux : 1,
        uz = +fp.uz || 0,
        l = Math.hypot(ux, uz) || 1;
      ux /= l;
      uz /= l;
      var vx = isFinite(+fp.vx) ? +fp.vx : -uz,
        vz = isFinite(+fp.vz) ? +fp.vz : ux,
        vl = Math.hypot(vx, vz) || 1;
      vx /= vl;
      vz /= vl;
      /* The face's along-axis is the one perpendicular to the slot's normal. */
      var alongU = Math.abs(slot.normalX * ux + slot.normalZ * uz) < 0.5,
        tx = alongU ? ux : vx,
        tz = alongU ? uz : vz,
        half = alongU ? +fp.hx || 0.5 : +fp.hz || 0.5,
        along = (slot.x - fp.x) * tx + (slot.z - fp.z) * tz,
        bx = slot.x - tx * along,
        bz = slot.z - tz * along,
        t = target.root ? posOf(target) : target;
      [
        ['inside', half - 0.25],
        ['past', half + 0.6]
      ].forEach(function (c) {
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var q = { x: bx + tx * c[1] * sgn, z: bz + tz * c[1] * sgn };
          if (P.shapeHit(q, t, fp, 0) && seesFrom(q, 'stand', target, battle)) out[c[0]] = true;
        }
      });
      return out;
    }
    /* #879 3f census (observe-only, take-cover's probe tally only): for a slot on a hedge's long face that his own hedge
       blinds, would a firing gap of width w centred on the slot let him see the threat standing? Two positions: the
       slot where it is ('behind') and standing in the gap on the hedge's centreline ('in-gap'). The line must cross
       the hedge's whole thickness inside the gap; the rest of it is tested with the obstacle field and the navigation
       walls (terrain is not re-sampled). Also the angle between the slot's facing and the threat. Pure reads. */
    var GAP_WIDTHS = [0.8, 1.2, 2.0];
    function gapReach(pt, target, battle) {
      var slot = pt.slot,
        fp = slot && slot.shape,
        F = field(),
        A = SA(),
        N = root.BattleNavigation;
      if (!fp || fp.shape !== 'obb' || String(fp.type) !== 'hedge' || !F || !A.eyeHeight) return null;
      var ux = isFinite(+fp.ux) ? +fp.ux : 1,
        uz = +fp.uz || 0,
        l = Math.hypot(ux, uz) || 1;
      ux /= l;
      uz /= l;
      var vx = isFinite(+fp.vx) ? +fp.vx : -uz,
        vz = isFinite(+fp.vz) ? +fp.vz : ux,
        vl = Math.hypot(vx, vz) || 1;
      vx /= vl;
      vz /= vl;
      if (Math.abs(slot.normalX * vx + slot.normalZ * vz) < 0.5) return null; // an end face: no gap there
      var hz = +fp.hz || 0.5,
        along = (slot.x - fp.x) * ux + (slot.z - fp.z) * uz,
        t = target.root ? posOf(target) : target,
        b = {
          x: t.x,
          z: t.z,
          y: battle.heightAt(t.x, t.z) + (target.root ? A.eyeHeight(target) : A.eyeHeight({}))
        },
        dx = t.x - slot.x,
        dz = t.z - slot.z,
        dl = Math.hypot(dx, dz) || 1,
        /* A slot's normal points away from its cover, so the threat lies along minus the normal. */
        out = {
          angle:
            (Math.acos(Math.max(-1, Math.min(1, -(dx * slot.normalX + dz * slot.normalZ) / dl))) * 180) /
            Math.PI
        };
      function at(p, k) {
        return { x: p.x + (b.x - p.x) * k, z: p.z + (b.z - p.z) * k, y: p.y + (b.y - p.y) * k };
      }
      [
        ['behind', { x: slot.x, z: slot.z }],
        ['in-gap', { x: fp.x + ux * along, z: fp.z + uz * along }]
      ].forEach(function (pos) {
        var a = { x: pos[1].x, z: pos[1].z, y: battle.heightAt(pos[1].x, pos[1].z) + A.eyeHeight({}) },
          av = (a.x - fp.x) * vx + (a.z - fp.z) * vz,
          bv = (b.x - fp.x) * vx + (b.z - fp.z) * vz,
          au = (a.x - fp.x) * ux + (a.z - fp.z) * uz,
          bu = (b.x - fp.x) * ux + (b.z - fp.z) * uz,
          dv = bv - av;
        if (Math.abs(dv) < 1e-9) return;
        /* Where the line is inside the hedge's thickness, |v| <= hz. */
        var k0 = Math.max(0, Math.min((-hz - av) / dv, (hz - av) / dv)),
          k1 = Math.min(1, Math.max((-hz - av) / dv, (hz - av) / dv));
        if (k1 <= k0) return;
        var u0 = au + (bu - au) * k0 - along,
          u1 = au + (bu - au) * k1 - along,
          offset = Math.max(Math.abs(u0), Math.abs(u1)),
          eps = 0.02,
          before = k0 > eps ? F.sightBlocked(battle.obstacles, a, at(a, k0 - eps)) : false,
          after = F.sightBlocked(battle.obstacles, at(a, Math.min(1, k1 + eps)), b),
          walls = !!(N && N.lineOfSightBlocked && N.lineOfSightBlocked(a, b, a.y, b.y));
        GAP_WIDTHS.forEach(function (w) {
          out[pos[0] + '-' + w] = offset <= w / 2 && !before && !after && !walls;
        });
      });
      return out;
    }
    var LATE_GATES = {
      'lower-ranked-slot': 1,
      'no-standing-los': 1,
      'no-standing-muzzle-line': 1,
      'path-unreachable': 1
    };
    function bumpCount(map, key) {
      map[key] = (map[key] || 0) + 1;
    }
    /* findCover's geometric choice gates for one candidate, every one it fails (observe-only; same tests). */
    function geometricFails(s, battle, pt, target, opts, leads) {
      var out = [],
        p = posOf(s),
        G = root.BattleAssaultForwardGuard,
        anchor = s.orderDestination || (s.squad && s.squad.orderAnchor),
        back = opts.notBehind;
      if (G && G.forwardOk && !G.forwardOk(s, battle, pt)) out.push('forward-guard');
      if (leads && anchor && dist(pt.x, pt.z, anchor.x, anchor.z) > 18) out.push('leader-anchor-limit');
      if (dist(pt.x, pt.z, posOf(target).x, posOf(target).z) < (opts.minEnemyDistance || 12))
        out.push('target-too-close');
      if (back && (pt.x - p.x) * back.axis.x + (pt.z - p.z) * back.axis.z < -back.allow)
        out.push('behind-order-line');
      return out;
    }
    /* #879 unlock-single dig (observe-only, take-cover's probe tally only): for a candidate one geometric gate alone
       refuses, the gate, the slot's cover type, whether it is a hedge firing-gap slot (its along-axis position lies in
       a notch of its shape, #879 3g), how far it fails that gate in metres (behind the order line past its allowance,
       nearer the enemy than the minimum, farther from the leader's anchor than 18 m; null for the forward guard) and
       its distance from him. Pure reads. */
    function singleFail(s, battle, pt, target, opts, gate) {
      var p = posOf(s),
        t = posOf(target),
        slot = pt.slot || {},
        fp = slot.shape,
        gap = false,
        margin = null;
      if (fp && fp.notches && fp.notches.length) {
        var ux = isFinite(+fp.ux) ? +fp.ux : 1,
          uz = +fp.uz || 0,
          l = Math.hypot(ux, uz) || 1,
          along = ((pt.x - fp.x) * ux + (pt.z - fp.z) * uz) / l;
        for (var i = 0; i < fp.notches.length && !gap; i++)
          if (along >= fp.notches[i].u0 && along <= fp.notches[i].u1) gap = true;
      }
      if (gate === 'behind-order-line') {
        var ax = opts.notBehind.axis;
        margin = -((pt.x - p.x) * ax.x + (pt.z - p.z) * ax.z) - opts.notBehind.allow;
      } else if (gate === 'target-too-close')
        margin = (opts.minEnemyDistance || 12) - dist(pt.x, pt.z, t.x, t.z);
      else if (gate === 'leader-anchor-limit') {
        var anchor = s.orderDestination || (s.squad && s.squad.orderAnchor);
        margin = anchor ? dist(pt.x, pt.z, anchor.x, anchor.z) - 18 : null;
      }
      return {
        gate: gate,
        type: String(pt.type || slot.type || '?'),
        gap: gap,
        margin: margin,
        distance: pt.distance
      };
    }
    function findCover(s, battle, opts) {
      opts = opts || {};
      var cooc = null;
      var target = opts.threat || s.target;
      /* The causal observer receives outcomes of *actual* eligibility gates.
       Nothing is recomputed and the decision is unchanged without a probe. */
      var notify = root.BattleCausalInaction && root.BattleCausalInaction.coverDecision,
        tally = opts.tally || null,
        rejections = notify || tally ? {} : null;
      if (tally) {
        tally.filter = {};
        tally.choice = rejections;
      }
      function rejected(code) {
        if (rejections) rejections[code] = (rejections[code] || 0) + 1;
        if (cooc && LATE_GATES[code]) bumpCount(cooc.late, code);
      }
      function observed(code, goal) {
        if (tally) tally.outcome = code;
        if (notify) notify(s, battle, 'normal-cover', code, rejections, goal && { x: goal.x, z: goal.z });
      }
      if (!target) {
        observed('no-target');
        return null;
      }
      var p = posOf(s),
        forward = opts.forward || null,
        candidates = tally
          ? candidatesWhere(s, battle, target, opts.maxRange || COVER_RANGE, null, tally.filter)
          : coverCandidates(s, battle, target, opts.maxRange || COVER_RANGE),
        best = null,
        bestScore = -Infinity,
        leads = SA().isLeader(s);
      /* #879 item 2 (observe-only, take-cover's probe tally only): which of the geometric choice gates each candidate
         fails, all of them rather than the first, and for those that pass them how the later gates went. Pure reads
         only (the forward guard's counter-free answer); unreachable-memory and the line/path gates are not re-run. */
      cooc = tally
        ? (tally.cooc = {
            candidates: candidates.length,
            geometricPass: 0,
            single: {},
            pair: {},
            late: {},
            orderLineOnlyMinBehind: null,
            blindType: {},
            blindHeight: {},
            blindBy: {},
            cornerInside: false,
            cornerPast: false,
            gapCandidates: 0,
            gapAngle: {},
            gapSees: {},
            gapRescue: {}
          })
        : null;
      if (tally && !candidates.length) tally.nearest = nearestCover(s, battle, target);
      for (var i = 0; i < candidates.length; i++) {
        var pt = candidates[i],
          moveD = pt.distance;
        if (root.BattleAssaultForwardGuard && !root.BattleAssaultForwardGuard.allowCover(s, battle, pt)) {
          rejected('forward-guard');
          continue;
        }
        if (root.BattleMovementProgress && !root.BattleMovementProgress.candidateAllowed(s, battle, pt)) {
          rejected('unreachable-memory');
          continue;
        }
        var anchor = s.orderDestination || (s.squad && s.squad.orderAnchor);
        if (leads && anchor && dist(pt.x, pt.z, anchor.x, anchor.z) > 18) {
          rejected('leader-anchor-limit');
          continue;
        }
        if (dist(pt.x, pt.z, posOf(target).x, posOf(target).z) < (opts.minEnemyDistance || 12)) {
          rejected('target-too-close');
          continue;
        }
        var back = opts.notBehind;
        if (back && (pt.x - p.x) * back.axis.x + (pt.z - p.z) * back.axis.z < -back.allow) {
          rejected('behind-order-line');
          continue;
        }
        /* The soldier chooser (13k) ranks the slot: the controller's for a man it holds, else the same pure score. */
        var projection = forward ? (pt.x - p.x) * forward.x + (pt.z - p.z) * forward.z : 0,
          score = root.BattleTacticalSoldierPolicy.select(s, battle, 'cover.score', {
            quality: pt.quality,
            distance: moveD,
            forward: projection
          }).value;
        if (opts.preferFire && root.BattleEngagement.firingLineClear(s, target, pt, 'crouch', battle))
          score += 4;
        if (score <= bestScore) {
          rejected('lower-ranked-slot');
          continue;
        }
        // Cover to fight from keeps a line to the threat (standing is the highest he can rise); evading takes any.
        if (COVER_FIRE && !opts.evade && !seesFrom(pt, 'stand', target, battle)) {
          rejected('no-standing-los');
          if (cooc) {
            var kind = slotKind(pt),
              corner = cornerReach(pt, target, battle);
            var by = blindBy(pt, target, battle),
              gap = by === 'own-cover' ? gapReach(pt, target, battle) : null;
            bumpCount(cooc.blindType, kind.type);
            bumpCount(cooc.blindHeight, kind.height);
            bumpCount(cooc.blindBy, by);
            if (corner.inside) cooc.cornerInside = true;
            if (corner.past) cooc.cornerPast = true;
            /* #879 3f: the hedge gap census for this blind candidate. */
            if (gap) {
              cooc.gapCandidates++;
              bumpCount(
                cooc.gapAngle,
                gap.angle < 7
                  ? '<7'
                  : gap.angle < 12
                    ? '7-12'
                    : gap.angle < 20
                      ? '12-20'
                      : gap.angle < 30
                        ? '20-30'
                        : gap.angle < 45
                          ? '30-45'
                          : '45+'
              );
              Object.keys(gap).forEach(function (key) {
                if (key !== 'angle' && gap[key]) {
                  bumpCount(cooc.gapSees, key);
                  cooc.gapRescue[key] = true;
                }
              });
            }
          }
          continue;
        }
        if (
          opts.personalTarget &&
          !opts.evade &&
          !root.BattleEngagement.firingLineClear(s, target, pt, 'stand', battle)
        ) {
          rejected('no-standing-muzzle-line');
          continue;
        }
        if (!reachable(p, pt)) {
          rejected('path-unreachable');
          continue;
        }
        bestScore = score;
        best = pt;
        if (cooc) bumpCount(cooc.late, 'qualified');
      }
      if (cooc)
        for (var k = 0; k < candidates.length; k++) {
          var fails = geometricFails(s, battle, candidates[k], target, opts, leads);
          if (!fails.length) cooc.geometricPass++;
          else if (fails.length === 1) {
            bumpCount(cooc.single, fails[0]);
            /* #879 unlock-single dig: the nearest candidate held by one gate alone, what it is and how far it fails. */
            var one = singleFail(s, battle, candidates[k], target, opts, fails[0]);
            if (!cooc.singleBest || one.distance < cooc.singleBest.distance) cooc.singleBest = one;
            /* W1 reach: how far behind him, on his goal axis, the nearest slot held only by the order line lies. */
            if (fails[0] === 'behind-order-line') {
              var ax = opts.notBehind.axis,
                behind = -((candidates[k].x - p.x) * ax.x + (candidates[k].z - p.z) * ax.z);
              if (cooc.orderLineOnlyMinBehind == null || behind < cooc.orderLineOnlyMinBehind)
                cooc.orderLineOnlyMinBehind = behind;
            }
          } else if (fails.length === 2) bumpCount(cooc.pair, fails.join('+'));
        }
      var incumbent = state(s).state === 'bound' && state(s).cover,
        claim = currentCover(s, battle);
      if (
        best &&
        incumbent &&
        claim &&
        !opts.forward &&
        incumbent.quality <= USEFUL_COVER &&
        (!root.BattleMovementProgress || root.BattleMovementProgress.candidateAllowed(s, battle, incumbent))
      ) {
        var incumbentScore = (1 - incumbent.quality) * 40 - dist(p.x, p.z, incumbent.x, incumbent.z);
        var keepIncumbent =
          root.BattleTacticalSoldierPolicy.select(s, battle, 'cover.take', {
            best: true,
            bestScore: bestScore,
            incumbent: true,
            incumbentScore: incumbentScore
          }).value === 'incumbent';
        if (keepIncumbent) {
          observed('incumbent-preferred', incumbent);
          return incumbent;
        }
      }
      if (
        root.BattleTacticalSoldierPolicy.select(s, battle, 'cover.take', {
          best: !!best,
          bestScore: bestScore,
          incumbent: false,
          incumbentScore: 0
        }).value === 'none'
      )
        best = null;
      if (tally && best) tally.selectedKind = slotKind(best);
      if (best && !reserveCover(s, battle, best.slot, 'engagement')) {
        observed('reservation-failed');
        return null;
      }
      observed(best ? 'selected' : 'no-viable-cover', best);
      return best;
    }
    function warm(battle) {
      var c = coverRegistry(battle);
      if (!c.slots) buildCoverSlots(c);
      return c.slotCount;
    }

    return {
      coverRegistry: coverRegistry,
      buildCoverSlots: buildCoverSlots,
      currentCover: currentCover,
      releaseCover: releaseCover,
      reserveCover: reserveCover,
      coverCandidates: coverCandidates,
      candidatesWhere: candidatesWhere,
      /* Same native obstacle/cover-slot eligibility at tactical graph radius.
         No new cover geometry and no independent claim or destination writer. */
      routeCandidates: function (s, battle, threat, radius) {
        return coverCandidates(s, battle, threat, Math.min(450, Math.max(26, radius || 180)));
      },
      coverSnapshot: coverSnapshot,
      /* #879 station cover guard (module 20): does this slot still shield a man on it from `threat`? The same two
         tests candidatesWhere applies (the slot faces the threat; its sheltering volume lies between). Read only. */
      shields: function (slot, threat) {
        if (!slot || !threat) return false;
        var t = threat.root ? posOf(threat) : threat,
          P = root.BattleNavigationPhysicality;
        if ((t.x - slot.x) * slot.normalX + (t.z - slot.z) * slot.normalZ >= 0) return false;
        return !(P && P.shapeHit && !P.shapeHit(slot, t, slot.shape, 0));
      },
      findCover: findCover,
      boundThreats: boundThreats,
      boundRoute: boundRoute,
      maskedPost: maskedPost,
      maskedApproach: maskedApproach,
      coveredBoundsOn: function () {
        return COVERED_BOUNDS;
      },
      boundTuning: boundTuning,
      warm: warm
    };
  };

  /* Install into the parent now; engagement.js must already be loaded. */
  if (!root._engagementCoverCtx || !root._engagementCoverAttach)
    throw new Error(
      '[cover-positions] engagement.js must load before battle/modules/19-engagement-cover-positions.js'
    );
  root._engagementCoverAttach(root._engagementCoverPositions(root._engagementCoverCtx()));
})(typeof window !== 'undefined' ? window : globalThis);
