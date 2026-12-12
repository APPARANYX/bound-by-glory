/* Terrain-aware prepared-defense planner for the Battle Sim.
   Pure data: no Babylon dependency. Works become cover obstacles and claimable fighting posts. */
(function (root) {
  'use strict';
  var S = function () {
    return root.BattleSides;
  };
  var WORKS = {
    sandbags: {
      cost: [5, 2],
      height: 1.05,
      cover: 0.42,
      posts: 3,
      span: 6,
      shape: 'line',
      siting: 'covered'
    },
    foxholes: {
      cost: [6, 1],
      height: 0.55,
      cover: 0.34,
      posts: 3,
      span: 6,
      shape: 'line',
      siting: 'covered'
    },
    trench: {
      cost: [10, 3],
      height: 0.72,
      cover: 0.28,
      posts: 5,
      span: 12,
      shape: 'line',
      siting: 'covered'
    },
    mg: {
      cost: [5, 2],
      height: 1.1,
      cover: 0.36,
      posts: 1,
      span: 4,
      shape: 'arc',
      siting: 'covered',
      weapon: 'lmg'
    },
    op: { cost: [2, 1], height: 0.95, cover: 0.5, posts: 1, span: 3, shape: 'arc', siting: 'observation' },
    wire: { cost: [2, 2], height: 0.4, cover: 1, posts: 0, span: 9, shape: 'line', siting: 'flat' },
    roadblock: { cost: [3, 2], height: 1.25, cover: 0.5, posts: 0, span: 7, shape: 'line', siting: 'flat' }
  };
  var COMBAT = { sandbags: 1, foxholes: 1, trench: 1, mg: 1 },
    POST_CLAIM = 90,
    LOS_PROOF = 42;
  /* #414 placement authority (Ivan's W1-W4 via Kit, 2026-12-12). A work's every slab and post is tested with #413's exact
     footprint rule (BattleTerrainFeatures) against solid terrain cover, buildings, other works, roads and the flag
     corridors, keeping a 1.6 m passage so a work never closes a gap into a dead end (W3). The roadblock sits across its
     road on purpose and is exempt from the road reservation; it leaves a 2 m lane on the road for men on foot (W1). A
     failing site moves to a second, wider ring of fixed offsets, then the work is omitted: no RNG draw. Placement only;
     works are not published as physical footprints (W2). ?workPlacement=0 restores the old centre-point checks. */
  var WORK_PLACEMENT = !/[?&]workPlacement=(?:0|off|false)(?:&|#|$)/i.test(
      typeof location !== 'undefined' ? location.search || '' : ''
    ),
    PASSAGE = 1.6,
    FOOT_LANE = 2,
    POST_RADIUS = 0.45,
    ROAD_GAP = 1.1;
  var clamp = root.GTMath.clamp;
  var dist = root.GTMath.dist4;
  function round(v) {
    return Math.round(v * 100) / 100;
  }
  function hash(s) {
    s = String(s || 'default');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    var a = hash(seed);
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function empty(faction) {
    return {
      defender: faction || null,
      works: [],
      posts: [],
      obstacles: [],
      bySector: {},
      log: [],
      stats: { works: 0, posts: 0, obstacles: 0, sectors: 0, omitted: 0 }
    };
  }
  function nearCover(ctx, x, z) {
    var best = 99,
      F = root.BattleObstacleField,
      i,
      d;
    if (F && ctx.obstacles && ctx.obstacles.length) {
      var near = F.nearby(ctx.obstacles, x, z, 35);
      for (i = 0; i < near.length; i++) {
        if ((near[i].cover == null ? 1 : +near[i].cover) >= 0.95) continue;
        d = dist(x, z, near[i].x, near[i].z) - (+near[i].radius || 1);
        if (d < best) best = d;
      }
    }
    for (i = 0; i < ctx.buildings.length; i++) {
      var b = ctx.buildings[i];
      d = dist(x, z, b.x, b.z) - Math.hypot(b.w, b.d) / 2;
      if (d < best) best = d;
    }
    return Math.max(0, best);
  }
  function relativeElevation(ctx, x, z) {
    var e = ctx.heightAt(x, z),
      sum = 0,
      r = 10;
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4;
      sum += ctx.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
    }
    return e - sum / 8;
  }
  function slope(ctx, x, z) {
    var d = 4,
      gx = (ctx.heightAt(x + d, z) - ctx.heightAt(x - d, z)) / (2 * d),
      gz = (ctx.heightAt(x, z + d) - ctx.heightAt(x, z - d)) / (2 * d);
    return Math.hypot(gx, gz) * 100;
  }
  function insideBuilding(ctx, x, z, pad) {
    pad = pad || 1.3;
    for (var i = 0; i < ctx.buildings.length; i++) {
      var b = ctx.buildings[i],
        c = Math.cos(-(b.rot || 0)),
        s = Math.sin(-(b.rot || 0)),
        dx = x - b.x,
        dz = z - b.z,
        lx = dx * c - dz * s,
        lz = dx * s + dz * c;
      if (Math.abs(lx) <= b.w / 2 + pad && Math.abs(lz) <= b.d / 2 + pad) return true;
    }
    return false;
  }
  function tooClose(work, pool) {
    for (var i = 0; i < pool.length; i++) {
      var other = pool[i],
        need =
          ((WORKS[work.type] || WORKS.foxholes).span + (WORKS[other.type] || WORKS.foxholes).span) * 0.38;
      if (dist(work.x, work.z, other.x, other.z) < need) return true;
    }
    return false;
  }
  function terrainRule() {
    var T = root.BattleTerrainFeatures;
    return T && T.footprintOverlap && T.placementClear && T.roadClear ? T : null;
  }
  function placementOn() {
    return WORK_PLACEMENT && !!terrainRule();
  }
  /* The flag corridors, as terrain scatter reserves them (terrain-features.js objectiveKeepouts). */
  function keepouts(ctx) {
    if (ctx._keepouts) return ctx._keepouts;
    var out = [];
    ((ctx.scenario && ctx.scenario.objectives) || []).forEach(function (o) {
      out.push({ shape: 'circle', x: o.x, z: o.z, radius: 3.0 });
      var boundary = Math.max(7, (+o.radius || 20) * 0.9);
      for (var cl = 0; cl < 6; cl++)
        for (var j = -1; j <= 1; j++) {
          var a = Math.PI / 6 + (cl * Math.PI) / 3 + (j * 1.55) / boundary;
          out.push({
            shape: 'circle',
            x: o.x + Math.cos(a) * boundary,
            z: o.z + Math.sin(a) * boundary,
            radius: 1.45
          });
        }
    });
    return (ctx._keepouts = out);
  }
  function buildingShapes(ctx) {
    if (ctx._buildingShapes) return ctx._buildingShapes;
    var T = terrainRule();
    return (ctx._buildingShapes = (ctx.buildings || []).map(function (b) {
      return T.rectFootprint(b.x, b.z, b.w / 2, b.d / 2, b.rot || 0);
    }));
  }
  function circleOf(o, r) {
    return { shape: 'circle', x: +o.x, z: +o.z, radius: r == null ? +o.radius || 1 : r };
  }
  /* One rule for every solid neighbour: terrain footprints, buildings and the slabs of other works. */
  function solidClear(ctx, c, gap, pool, ownId) {
    var T = terrainRule(),
      physical = (ctx.obstacles && ctx.obstacles.__physicalFootprints) || [];
    if (!T.placementClear(physical, c, gap)) return 'cover';
    var bs = buildingShapes(ctx);
    for (var i = 0; i < bs.length; i++) if (T.footprintOverlap(c, bs[i], gap)) return 'building';
    for (var k = 0; k < (pool || []).length; k++) {
      var w = pool[k];
      if (!w || w.id === ownId) continue;
      for (var m = 0; m < (w.obstacles || []).length; m++)
        if (T.footprintOverlap(c, circleOf(w.obstacles[m]), gap)) return 'work';
    }
    return null;
  }
  /* The first reason a materialised work's site is illegal, or null. */
  function placementProblem(ctx, work, pool) {
    var T = terrainRule(),
      road = work.type === 'roadblock',
      /* W1 exempts the roadblock from road reservation only: the 1.6 m passage still applies to it (Kiro #918). */
      gap = PASSAGE,
      roads = (ctx.scenario && ctx.scenario.roads) || [],
      flags = keepouts(ctx),
      i,
      why;
    for (i = 0; i < (work.obstacles || []).length; i++) {
      var c = circleOf(work.obstacles[i]);
      if ((why = solidClear(ctx, c, gap, pool, work.id))) return why;
      if (!road && !T.roadClear(roads, c, ROAD_GAP)) return 'road';
      if (!T.placementClear(flags, c, 0)) return 'flag';
    }
    /* W1: the roadblock's open end leaves a lane at least 2 m wide for men on foot. */
    if (road && work.lane && (why = solidClear(ctx, circleOf(work.lane, FOOT_LANE / 2), 0, pool, work.id)))
      return 'lane-' + why;
    for (i = 0; i < (work.posts || []).length; i++)
      if ((why = solidClear(ctx, circleOf(work.posts[i], POST_RADIUS), 0, pool, work.id)))
        return 'post-' + why;
    return null;
  }
  function placementTally(ctx, kind, type, why) {
    var st = ctx.placement || (ctx.placement = { rejected: {}, relocated: 0, omitted: {}, postsDropped: 0 });
    if (kind === 'rejected') st.rejected[why] = (st.rejected[why] || 0) + 1;
    else if (kind === 'relocated') st.relocated++;
    else if (kind === 'omitted') st.omitted[type] = (st.omitted[type] || 0) + 1;
  }
  /* A free point for a post or garrison fallback near p, or null: p itself, then the fixed offset rings. */
  function legalPoint(ctx, p, pool) {
    var rings = [[[0, 0]], OFFSETS, OFFSETS_FAR];
    for (var r = 0; r < rings.length; r++)
      for (var i = 0; i < rings[r].length; i++) {
        var q = { x: p.x + rings[r][i][0], z: p.z + rings[r][i][1] };
        if (!solidClear(ctx, circleOf(q, POST_RADIUS), 0, pool, null)) return q;
      }
    return null;
  }
  function canSeeApproach(ctx, work) {
    if (!COMBAT[work.type] && work.type !== 'op') return true;
    var f = ctx.frameFor(work),
      to = { x: work.x + f.front.x * LOS_PROOF, z: work.z + f.front.z * LOS_PROOF },
      eye = ctx.heightAt(work.x, work.z) + 1.05,
      aim = ctx.heightAt(to.x, to.z) + 1.05,
      F = root.BattleObstacleField;
    if (
      F &&
      ctx.obstacles &&
      F.sightBlocked(ctx.obstacles, { x: work.x, z: work.z, y: eye }, { x: to.x, z: to.z, y: aim })
    )
      return false;
    for (var i = 1; i < 6; i++) {
      var t = i / 6,
        x = work.x + (to.x - work.x) * t,
        z = work.z + (to.z - work.z) * t;
      if (ctx.heightAt(x, z) > eye + (aim - eye) * t + 0.35) return false;
    }
    return true;
  }
  function score(ctx, work) {
    var spec = WORKS[work.type],
      mode = spec.siting,
      sc = 0,
      rel = relativeElevation(ctx, work.x, work.z),
      sl = slope(ctx, work.x, work.z),
      cover = nearCover(ctx, work.x, work.z);
    if (mode === 'observation') sc += rel * 2 - cover * 0.08;
    else if (mode === 'covered') sc += (40 - cover) * 0.3 - Math.max(0, sl - 18) * 0.15;
    else sc -= sl * 0.35;
    if (COMBAT[work.type] && rel < -3.5) sc -= 18;
    return sc;
  }
  function materialise(ctx, work) {
    var spec = WORKS[work.type],
      yaw = work.ang || 0,
      len = work.len || spec.span,
      dx = Math.sin(yaw),
      dz = Math.cos(yaw),
      obs = [],
      posts = [],
      i,
      t,
      x,
      z;
    if (spec.shape === 'arc') {
      for (i = -1; i <= 1; i++) {
        t = i * len * 0.32;
        x = work.x + dx * t;
        z = work.z + dz * t;
        obs.push({
          x: x,
          z: z,
          y: ctx.heightAt(x, z),
          radius: 1.4,
          cover: spec.cover,
          height: spec.height,
          type: 'work-' + work.type
        });
      }
    } else {
      var steps = Math.max(2, Math.round(len / 2.4));
      for (i = 0; i <= steps; i++) {
        t = (i / steps - 0.5) * len;
        x = work.x + dx * t;
        z = work.z + dz * t;
        obs.push({
          x: x,
          z: z,
          y: ctx.heightAt(x, z),
          radius: 1.35,
          cover: spec.cover,
          height: spec.height,
          type: 'work-' + work.type
        });
      }
    }
    var frame = ctx.frameFor(work),
      back = 1.15;
    for (i = 0; i < spec.posts; i++) {
      t = spec.posts === 1 ? 0 : (i / (spec.posts - 1) - 0.5) * len * 0.78;
      x = work.x + dx * t + frame.approach.x * back;
      z = work.z + dz * t + frame.approach.z * back;
      posts.push({
        id: work.id + '-p' + i,
        workId: work.id,
        type: work.type,
        objectiveId: work.objectiveId,
        sectorId: work.sectorId,
        x: round(x),
        z: round(z),
        yaw: frame.facingYaw,
        weapon: spec.weapon || null,
        claim: null
      });
    }
    work.obstacles = obs;
    work.posts = posts;
    work.render = { shape: spec.shape, ang: yaw, len: len, height: spec.height };
    /* #414 W1: a roadblock with a lane names the lane's centre, just past its open end. */
    if (work.laneWidth) {
      var reach = len / 2 + 1.35 + work.laneWidth / 2;
      work.lane = { x: work.x + dx * reach, z: work.z + dz * reach };
    }
    return work;
  }
  var OFFSETS = [
    [0, 0],
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
    [5, 3],
    [5, -3],
    [-5, 3],
    [-5, -3],
    [8, 0],
    [-8, 0]
  ];
  function offRoad(work) {
    var r = work.onRoad,
      vx = r.bx - r.ax,
      vz = r.bz - r.az,
      l2 = vx * vx + vz * vz || 1,
      t = ((work.x - r.ax) * vx + (work.z - r.az) * vz) / l2;
    if (t < 0 || t > 1) return true;
    return dist(work.x, work.z, r.ax + vx * t, r.az + vz * t) > r.off + 0.25;
  }
  /* #414 W1: a roadblock's sites stay across its road: fixed steps along the road, never off it. */
  function alongRoad(work) {
    var ux = Math.cos(work.ang || 0),
      uz = -Math.sin(work.ang || 0),
      near = [],
      far = [];
    [0, 3, -3, 6, -6].forEach(function (t) {
      near.push([round(ux * t), round(uz * t)]);
    });
    [9, -9, 12, -12, 15, -15].forEach(function (t) {
      far.push([round(ux * t), round(uz * t)]);
    });
    return [near, far];
  }
  /* #414: the bounded second ring a site falls back to before the work is omitted. */
  var OFFSETS_FAR = [
    [12, 0],
    [-12, 0],
    [0, 8],
    [0, -8],
    [10, 6],
    [10, -6],
    [-10, 6],
    [-10, -6],
    [15, 0],
    [-15, 0],
    [0, 12],
    [0, -12]
  ];
  function add(ctx, sector, out, spec) {
    var work = Object.assign({}, spec),
      kind = WORKS[work.type];
    if (!kind) return null;
    work.id = 'def-' + ++ctx.seq;
    work.objectiveId = sector.objectiveId;
    work.sectorId = sector.id;
    work.sectorRole = sector.role;
    var used = ctx.used,
      cap = ctx.caps[work.type] || 99;
    if ((used.types[work.type] || 0) >= cap || used.engineering + kind.cost[1] > ctx.engineering) {
      ctx.omitted++;
      return null;
    }
    var base = { x: work.x, z: work.z },
      best = null,
      bestScore = -Infinity,
      pool = ctx.works.concat(out),
      legal = placementOn(),
      rings = legal ? (work.laneWidth ? alongRoad(work) : [OFFSETS, OFFSETS_FAR]) : [OFFSETS],
      ring = 0;
    for (; ring < rings.length && !best; ring++) {
      var offsets = rings[ring];
      for (var i = 0; i < offsets.length; i++) {
        work.x = base.x + offsets[i][0];
        work.z = base.z + offsets[i][1];
        if (
          Math.abs(work.x) > ctx.halfW - 20 ||
          Math.abs(work.z) > ctx.halfD - 20 ||
          insideBuilding(ctx, work.x, work.z) ||
          tooClose(work, pool) ||
          !canSeeApproach(ctx, work)
        )
          continue;
        /* A roadblock step that leaves its own road segment (a bend, the segment's end) is not across that road. */
        if (legal && work.onRoad && offRoad(work)) continue;
        if (legal) {
          materialise(ctx, work);
          var why = placementProblem(ctx, work, pool);
          if (why) {
            placementTally(ctx, 'rejected', work.type, why);
            continue;
          }
        }
        var sc = score(ctx, work);
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: work.x, z: work.z };
        }
      }
    }
    if (!best) {
      ctx.omitted++;
      if (legal) placementTally(ctx, 'omitted', work.type);
      return null;
    }
    if (legal && ring > 1) placementTally(ctx, 'relocated', work.type);
    work.x = round(best.x);
    work.z = round(best.z);
    materialise(ctx, work);
    out.push(work);
    used.engineering += kind.cost[1];
    used.types[work.type] = (used.types[work.type] || 0) + 1;
    return work;
  }
  function nearestRoad(scenario, x, z, maxD) {
    var best = null,
      bd = maxD || 45;
    (scenario.roads || []).forEach(function (r) {
      var vx = r.bx - r.ax,
        vz = r.bz - r.az,
        l2 = vx * vx + vz * vz || 1,
        t = clamp(((x - r.ax) * vx + (z - r.az) * vz) / l2, 0, 1),
        px = r.ax + vx * t,
        pz = r.az + vz * t,
        d = dist(x, z, px, pz);
      if (d < bd) {
        bd = d;
        best = { x: px, z: pz, yaw: Math.atan2(vx, vz), id: r.id, width: +r.width || 8, seg: r };
      }
    });
    return best;
  }
  function crest(ctx, p, frame, r) {
    var best = { x: p.x, z: p.z, e: ctx.heightAt(p.x, p.z) };
    for (var a = -r; a <= r; a += r / 5)
      for (var b = -r * 0.5; b <= r * 0.5; b += r / 4) {
        var x = p.x + frame.approach.x * a + frame.left.x * b,
          z = p.z + frame.approach.z * a + frame.left.z * b,
          e = ctx.heightAt(x, z);
        if (e > best.e) best = { x: x, z: z, e: e };
      }
    return best;
  }
  function planSecurity(ctx, s, out) {
    var p = { x: s.x, z: s.z },
      f = ctx.frameFor(p),
      c = crest(ctx, p, f, s.radius * 0.85),
      rear = S().offsetPoint(p, f, s.radius * 0.55, 0);
    add(ctx, s, out, { type: 'op', x: c.x, z: c.z, ang: f.acrossYaw });
    add(ctx, s, out, { type: 'foxholes', x: rear.x, z: rear.z, ang: f.acrossYaw });
    if (ctx.sides.coordination >= 0.6) {
      var q = S().offsetPoint(p, f, s.radius * 0.25, s.radius * 0.55);
      add(ctx, s, out, { type: 'mg', x: q.x, z: q.z, ang: f.acrossYaw });
    }
  }
  function planStrong(ctx, s, out) {
    var p = { x: s.x, z: s.z },
      f = ctx.frameFor(p),
      r = s.radius,
      front = S().offsetPoint(p, f, -r * 0.55, 0);
    add(ctx, s, out, { type: 'sandbags', x: front.x, z: front.z, ang: f.acrossYaw });
    if (ctx.sides.defender === 'ge') {
      var c = crest(ctx, p, f, r * 0.9);
      add(ctx, s, out, { type: 'mg', x: c.x, z: c.z, ang: f.acrossYaw });
      var tr = S().offsetPoint(p, f, -r * 0.3, 0);
      add(ctx, s, out, { type: 'trench', x: tr.x, z: tr.z, ang: f.acrossYaw });
      [-1, 1].forEach(function (side) {
        var q = S().offsetPoint(p, f, -r * 0.22, side * r * 0.55);
        add(ctx, s, out, { type: 'mg', x: q.x, z: q.z, ang: f.acrossYaw - side * 0.28 });
      });
    } else {
      [-1, 1].forEach(function (side) {
        var q = S().offsetPoint(p, f, -r * 0.34, side * r * 0.36);
        add(ctx, s, out, { type: 'foxholes', x: q.x, z: q.z, ang: f.acrossYaw });
      });
      var mq = S().offsetPoint(p, f, 0, r * 0.55);
      add(ctx, s, out, { type: 'mg', x: mq.x, z: mq.z, ang: f.acrossYaw });
    }
    var wire = S().offsetPoint(p, f, -r * 1.05, (ctx.random() - 0.5) * r * 0.6);
    add(ctx, s, out, { type: 'wire', x: wire.x, z: wire.z, ang: f.acrossYaw, len: 8 + ctx.random() * 4 });
    var road = nearestRoad(ctx.scenario, p.x, p.z, r * 1.4);
    if (road && placementOn()) {
      /* W1: across the road, short enough to leave a 2 m lane at one end for men on foot (a chicane). The slab
         line runs from one road edge; its circles reach 1.35 m past each end. */
      var ang = road.yaw + Math.PI / 2,
        span = Math.max(2.4, road.width - FOOT_LANE - 2.7),
        shift = -(road.width / 2 - (span / 2 + 1.35));
      add(ctx, s, out, {
        type: 'roadblock',
        x: road.x + Math.sin(ang) * shift,
        z: road.z + Math.cos(ang) * shift,
        ang: ang,
        len: span,
        laneWidth: FOOT_LANE,
        onRoad: { ax: road.seg.ax, az: road.seg.az, bx: road.seg.bx, bz: road.seg.bz, off: Math.abs(shift) }
      });
    } else if (road)
      add(ctx, s, out, { type: 'roadblock', x: road.x, z: road.z, ang: road.yaw + Math.PI / 2 });
  }
  function ensureCombat(ctx, s, out) {
    for (var i = 0; i < out.length; i++) if (COMBAT[out[i].type]) return;
    var p = { x: s.x, z: s.z },
      f = ctx.frameFor(p);
    add(ctx, s, out, {
      type: 'foxholes',
      x: p.x + f.approach.x * 3,
      z: p.z + f.approach.z * 3,
      ang: f.acrossYaw
    });
  }
  function build(scenario, sides, opts) {
    var plan = empty(sides && sides.defender);
    plan.attacker = (sides && sides.attacker) || null;
    plan.commander = (sides && sides.commander) || null;
    plan.echelon = (sides && sides.echelonId) || null;
    if (!scenario || !sides || sides.meeting || !S()) return plan;
    opts = opts || {};
    var sectors = (sides.heldSectors || []).slice();
    if (!sectors.length) return plan;
    var n = sectors.length,
      scale = 0.8 + sides.density * 0.8,
      ctx = {
        scenario: scenario,
        sides: sides,
        heightAt:
          opts.heightAt ||
          function () {
            return 0;
          },
        obstacles: opts.obstacles || [],
        buildings: scenario.buildings || [],
        halfW: ((scenario.map && scenario.map.width) || 2000) / 2,
        halfD: ((scenario.map && scenario.map.depth) || 1200) / 2,
        seq: 0,
        works: [],
        omitted: 0,
        engineering: Math.round(n * (18 + 25 * sides.density)),
        used: { engineering: 0, types: {} },
        caps: {
          sandbags: Math.ceil(n * 2 * scale),
          foxholes: Math.ceil(n * 3 * scale),
          trench: Math.ceil(n * 1.5 * scale),
          mg: Math.ceil(n * 3 * scale),
          op: n,
          wire: Math.ceil(n * 2 * scale),
          roadblock: n
        },
        random: rng((scenario.seed || 'default') + '|defense|' + sides.defender),
        frameFor: function (p) {
          return S().tacticalFrame(sides, p);
        }
      };
    sectors.forEach(function (s) {
      var out = [];
      if (s.role === 'security') planSecurity(ctx, s, out);
      else planStrong(ctx, s, out);
      ensureCombat(ctx, s, out);
      ctx.works = ctx.works.concat(out);
      plan.bySector[s.objectiveId] = {
        sector: s,
        works: out,
        posts: out.reduce(function (a, w) {
          return a.concat(w.posts);
        }, [])
      };
    });
    plan.works = ctx.works;
    plan.works.forEach(function (w) {
      plan.posts = plan.posts.concat(w.posts);
      plan.obstacles = plan.obstacles.concat(w.obstacles);
    });
    plan.stats = {
      works: plan.works.length,
      posts: plan.posts.length,
      obstacles: plan.obstacles.length,
      sectors: sectors.length,
      omitted: ctx.omitted,
      engineering: ctx.used.engineering + '/' + ctx.engineering
    };
    if (placementOn())
      plan.stats.placement = ctx.placement || { rejected: {}, relocated: 0, omitted: {}, postsDropped: 0 };
    return plan;
  }
  function releasePost(s) {
    var p = s && s._planPost;
    if (p && p.claim && p.claim.id === s.id) p.claim = null;
    if (s) s._planPost = null;
  }
  function postFit(p, s) {
    if (p.weapon === 'lmg') return s.role === 'gunner' ? 4 : 1;
    return s.role === 'gunner' || s.role === 'sergeant' ? 1 : 2;
  }
  function claimPost(plan, s, battle, opts) {
    opts = opts || {};
    if (!plan || !s || s.dead) return null;
    var pool =
        opts.objectiveId && plan.bySector[opts.objectiveId]
          ? plan.bySector[opts.objectiveId].posts
          : plan.posts,
      p = s.root.position,
      best = null,
      scoreBest = -Infinity,
      max = opts.maxRange || 80;
    for (var i = 0; i < pool.length; i++) {
      var q = pool[i],
        c = q.claim;
      if (c && c.id !== s.id && c.until >= battle.time && !(c.soldier && c.soldier.dead)) continue;
      var d = dist(p.x, p.z, q.x, q.z);
      if (d > max) continue;
      var sc = postFit(q, s) * 14 - d;
      if (sc > scoreBest) {
        scoreBest = sc;
        best = q;
      }
    }
    if (!best) return null;
    releasePost(s);
    best.claim = { id: s.id, soldier: s, until: battle.time + POST_CLAIM };
    s._planPost = best;
    return best;
  }
  function holdPost(post, s, battle) {
    if (!post || !s || (post.claim && post.claim.id !== s.id)) return false;
    post.claim = { id: s.id, soldier: s, until: battle.time + POST_CLAIM };
    s._planPost = post;
    return true;
  }
  function resetClaims(plan) {
    if (plan)
      (plan.posts || []).forEach(function (p) {
        p.claim = null;
      });
  }
  function register(plan, work, sector) {
    if (!plan || !work) return null;
    plan.works.push(work);
    plan.posts = plan.posts.concat(work.posts || []);
    plan.obstacles = plan.obstacles.concat(work.obstacles || []);
    var id = work.objectiveId || (sector && sector.objectiveId);
    if (id) {
      var e = plan.bySector[id] || (plan.bySector[id] = { sector: sector || null, works: [], posts: [] });
      e.works.push(work);
      e.posts = e.posts.concat(work.posts || []);
    }
    plan.stats.works = plan.works.length;
    plan.stats.posts = plan.posts.length;
    plan.stats.obstacles = plan.obstacles.length;
    return work;
  }
  /* #414: the same rule for a work sited at run time (21's engineers). Tries the site, then the two offset rings in
     order; materialises the first legal site, or returns null (the work is omitted). Off: the site as given. */
  function siteWork(ctx, work, pool) {
    if (!placementOn()) return materialise(ctx, work);
    var base = { x: work.x, z: work.z },
      rings = [[[0, 0]], OFFSETS, OFFSETS_FAR];
    for (var r = 0; r < rings.length; r++)
      for (var i = 0; i < rings[r].length; i++) {
        work.x = round(base.x + rings[r][i][0]);
        work.z = round(base.z + rings[r][i][1]);
        materialise(ctx, work);
        var why = placementProblem(ctx, work, pool);
        if (!why) {
          if (r > 0) placementTally(ctx, 'relocated', work.type);
          return work;
        }
        placementTally(ctx, 'rejected', work.type, why);
      }
    placementTally(ctx, 'omitted', work.type);
    work.x = base.x;
    work.z = base.z;
    return null;
  }
  /* #414: is a post point free of solid neighbours other than its own work? Always true when the rule is off. */
  function postClear(ctx, p, pool, ownId) {
    return !placementOn() || !solidClear(ctx, circleOf(p, POST_RADIUS), 0, pool, ownId);
  }
  /* #414: a free point near p for a garrison fallback position; p itself when the rule is off. */
  function freePoint(ctx, p, pool) {
    if (!placementOn()) return p;
    return legalPoint(ctx, p, pool);
  }

  root.BattleDefensePlan = {
    workPlacement: placementOn,
    siteWork: siteWork,
    postClear: postClear,
    freePoint: freePoint,
    placementProblem: function (ctx, work, pool) {
      return placementOn() ? placementProblem(ctx, work, pool) : null;
    },
    WORKS: WORKS,
    build: build,
    empty: empty,
    register: register,
    materialise: materialise,
    claimPost: claimPost,
    holdPost: holdPost,
    releasePost: releasePost,
    resetClaims: resetClaims
  };
  if (typeof console !== 'undefined') root.GTLog('[DEFENSE] terrain-aware planner loaded');
})(typeof window !== 'undefined' ? window : globalThis);
