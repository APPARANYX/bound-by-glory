/* Deterministic canvas artwork, independent of combat RNG. Every solid
 * silhouette uses the world's collision footprint.
 *
 * paintRegion draws any rectangle of the map at any resolution, and the
 * same place always comes out the same: every feature and every 50 m patch
 * of ground has its own seed. That lets the lab paint only the tiles the
 * camera can see, at the resolution of the current zoom (tiles), instead of
 * one huge picture of the whole map. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrainArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var GROUND_CELL = 50;

  // Original 1254 px atlas. Frames are source pixels, including irregular
  // foliage tips. The trench samples the continuous interior of the strip.
  var frames = {
    oak: [0, 0, 414, 417],
    ash: [418, 0, 411, 417],
    spruce: [840, 0, 414, 417],
    thorn: [0, 418, 414, 412],
    bramble: [418, 418, 418, 412],
    rubble: [842, 424, 412, 406],
    crater: [0, 835, 415, 419],
    pit: [432, 875, 380, 358],
    trench: [848, 940, 382, 224]
  };
  var climate = typeof BraidClimate !== 'undefined' ? BraidClimate : null;
  var debris = typeof location !== 'undefined' && !/[?&]debris=0(&|$)/.test(location.search);
  /* Painted walls (Ivan 2026-12-24, "still seeing procedural walls on the meeting map"): with the art
     loaded, the plain concrete yard walls, the windows and the standing stone piles come from the painted
     sheets too, not flat fills. ?paintedWalls=0: the old drawing. */
  var paintedWalls = typeof location === 'undefined' || !/[?&]paintedWalls=0(&|$)/.test(location.search);
  var regions = null,
    regionPending = false;
  // Readiness is separate from usable artwork. Retry once on a fresh image, then
  // let regional() take its existing procedural path if the sheet is unavailable.
  function loadRegions(retry) {
    regionPending = true;
    var image = new Image();
    image.onload = function () {
      if (image.naturalWidth === 1254 && image.naturalHeight === 1254) regions = image;
      regionPending = false;
    };
    image.onerror = function () {
      if (!retry) loadRegions(true);
      else regionPending = false;
    };
    image.src = 'sprites/terrain/normandy-regions.webp?v=1' + (retry ? '&retry=1' : '');
  }
  var regionalFrames = [
    [0, 0, 400, 403],
    [425, 0, 399, 404],
    [834, 0, 420, 406],
    [0, 406, 414, 403],
    [422, 449, 407, 306],
    [854, 413, 374, 380],
    [42, 852, 328, 338],
    [417, 815, 402, 422],
    [823, 809, 431, 437]
  ];
  function regional(g, index, x, y, w, h) {
    if (!regions) return false;
    if (index === 0 && climate && climate.options.season !== 'winter') index = 1;
    g.drawImage(regions, ...regionalFrames[index], x, y, w, h);
    return true;
  }
  var cast = (climate && climate.cast) || [1, 1];
  var wheat = null,
    village = null,
    ground = null,
    atlas = null,
    silhouettes = {};
  if (
    typeof Image !== 'undefined' &&
    typeof location !== 'undefined' &&
    /[?&]terrainArt=normandy(&|$)/.test(location.search)
  ) {
    if (!/[?&]villageArt=0(&|$)/.test(location.search)) loadRegions(false);
    var sheet = new Image();
    sheet.onload = function () {
      if (sheet.naturalWidth === 1254 && sheet.naturalHeight === 1254)
        atlas = climate ? climate.foliage(sheet, true) : sheet;
    };
    // Missing or invalid sheet leaves the procedural renderer in place.
    sheet.src = 'sprites/terrain/terrain-normandy.webp?v=1';
    if ((!climate || climate.harvest) && !/[?&]crops=0(&|$)/.test(location.search)) {
      var grainSheet = new Image();
      grainSheet.onload = function () {
        if (grainSheet.naturalWidth) wheat = [climate ? climate.tileable(grainSheet) : grainSheet];
      };
      grainSheet.src = 'sprites/terrain/normandy-wheat.webp?v=1';
    }
    if (!/[?&]villageArt=0(&|$)/.test(location.search)) {
      var buildings = new Image();
      buildings.onload = function () {
        if (buildings.naturalWidth === 1254 && buildings.naturalHeight === 1254)
          village = climate ? climate.foliage(buildings, false, true) : buildings;
      };
      buildings.src = 'sprites/terrain/normandy-village.webp?v=1';
    }
    if (!/[?&]groundArt=0(&|$)/.test(location.search)) {
      var grass = new Image(),
        earth = new Image();
      grass.onload = earth.onload = function () {
        // Publish both together so a partially loaded pair never gets cached.
        if (!ground && grass.naturalWidth && earth.naturalWidth)
          ground = {
            grass: [climate ? climate.tileable(climate.foliage(grass, false)) : grass],
            earth: [climate ? climate.tileable(earth) : earth]
          };
      };
      grass.src = 'sprites/terrain/normandy-grass.webp?v=1';
      earth.src = 'sprites/terrain/normandy-earth.webp?v=1';
    }
  }

  /* A sunken lane's pieces (landscapes.js bocage: roads[0].lanes), from Astra's kit (2026-12-24): one 1536 by 1024 sheet, for each piece
     the lane and its cut slopes above, the hedges on its banks below. The lane is ground; a hedge is
     painted only where its bank stands. Read only by a map that has them. */
  var LANE = { straight: 0, bend: 1, gate: 2 },
    laneSheet = null,
    laneRequest = null;
  function laneArt() {
    if (!laneRequest && atlas && typeof Image !== 'undefined') {
      laneRequest = new Image();
      laneRequest.onload = function () {
        if (laneRequest.naturalWidth === 1536)
          laneSheet = climate ? climate.foliage(laneRequest, false) : laneRequest;
      };
      laneRequest.src = 'sprites/terrain/normandy-lanes.webp?v=1';
    }
    return laneSheet;
  }
  function lanePiece(g, xy, scale, p, hedge) {
    var c = xy(p.x, p.z),
      s = p.size * scale;
    g.save();
    g.translate(c[0], c[1]);
    g.rotate((p.turn * Math.PI) / 2);
    g.drawImage(laneSheet, LANE[p.art] * 512, hedge ? 512 : 0, 512, 512, -s / 2, -s / 2, s, s);
    g.restore();
  }

  // Source rectangles inset from the gutters of the 1254 px village sheet.
  var villageFrames = {
    clay: [277, 24, 332, 367],
    slate: [893, 24, 341, 367],
    broken: [19, 426, 590, 367],
    tin: [646, 426, 588, 367],
    limestone: [20, 840, 1214, 83],
    rail: [86, 986, 314, 33],
    post: [413, 969, 49, 50],
    oakFloor: [17, 1068, 1218, 164]
  };
  function material(g, key, x, y, w, h) {
    var a = villageFrames[key];
    g.drawImage(village, a[0], a[1], a[2], a[3], x, y, w, h);
  }
  // A strip material on a piece shorter than the strip's own shape: a stretch of it cut to the piece's
  // shape (the whole strip squeezed into a short wall stood its stones on end). seed picks the stretch.
  function stretch(g, key, x, y, w, h, seed) {
    var a = villageFrames[key],
      cut = Math.min(a[2], (a[3] * w) / h);
    if (!paintedWalls || cut >= a[2] - 1) return material(g, key, x, y, w, h);
    var from = (Math.abs(Math.floor(seed * 7.31)) % 1000) / 1000;
    g.drawImage(village, a[0] + from * (a[2] - cut), a[1], cut, a[3], x, y, w, h);
  }
  // Use clean strips of the existing roof materials. All raised details are
  // drawn in plan at one scale on both axes, even on long, narrow buildings.
  // Roof space may be rotated or mirrored. Project the same sun vector as
  // the terrain back onto its local axes and clip at the eaves.
  function roofShade(g, x, y, r, w, h, round, sun = cast) {
    if (r < 1 || (climate && climate.shadowArt === false)) return;
    const m = g.getTransform();
    const length = r * (round ? 1.6 : 1.18);
    const dx = (length * (m.a * sun[0] + m.b * sun[1])) / Math.hypot(m.a, m.b);
    const dy = (length * (m.c * sun[0] + m.d * sun[1])) / Math.hypot(m.c, m.d);
    g.save();
    g.beginPath();
    g.rect(-w, -h, 2 * w, 2 * h);
    g.clip();
    const fade = g.createLinearGradient(x, y, x + dx, y + dy);
    fade.addColorStop(0, '#100f0ca8');
    fade.addColorStop(1, '#100f0c57');
    g.strokeStyle = fade;
    g.lineWidth = r * 1.84;
    g.lineCap = round ? 'round' : 'square';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx, y + dy);
    g.stroke();
    g.restore();
  }
  function cap(g, x, y, r, w, h, shade) {
    shade(g, x, y, r, w, h, false);
    if (climate && climate.detail(g, 'pots', x - r, y - r, r * 2, r * 2)) return;
    g.fillStyle = '#302922';
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
    g.fillStyle = '#b29b7e';
    g.fillRect(x - 0.86 * r, y - 0.86 * r, 1.72 * r, 1.72 * r);
    g.fillStyle = '#181818';
    g.fillRect(x - 0.54 * r, y - 0.54 * r, 1.08 * r, 1.08 * r);
  }
  function spire(g, r) {
    if (climate && climate.detail(g, 'spire', -r, -r, r * 2, r * 2)) return;
    g.fillStyle = '#baa98d';
    g.fillRect(-r, -r, 2 * r, 2 * r);
    g.scale(0.88, 0.88);
    for (var color of ['#424c54', '#242b32', '#596670', '#788089']) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-r, -r);
      g.lineTo(r, -r);
      g.lineTo(0, 0);
      g.fill();
      g.strokeStyle = '#19283261';
      g.lineWidth = r * 0.035;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -r);
      g.stroke();
      g.rotate(Math.PI / 2);
    }
    g.fillStyle = '#cfb479';
    g.fillRect(-r * 0.09, -r * 0.09, r * 0.18, r * 0.18);
  }
  // Cache fully opaque, local-space roofs by building. The caller still controls rotation
  // and fading, and a new map can release every thumbnail without an explicit reset.
  const smallRoofs = new WeakMap();
  function smallRoof(g, f, hw, hd) {
    if (!climate?.cityArt || !atlas || !village || !climate.blocksReady()) return false;
    const revision = climate.materialRevision();
    let entry = smallRoofs.get(f);
    if (!entry || entry.revision !== revision) {
      const canvas = document.createElement('canvas');
      const w = f.hw + 0.45,
        h = f.hd + 0.45;
      const density = Math.min(8, (climate.mobile ? 40 : 68) / Math.max(w, h));
      canvas.width = Math.ceil(2 * w * density);
      canvas.height = Math.ceil(2 * h * density);
      const context = canvas.getContext('2d');
      context.translate(canvas.width / 2, canvas.height / 2);
      // The thumbnail lacks the building rotation that normally projects sunlight.
      const a = f.a || 0,
        c = Math.cos(a),
        s = Math.sin(a);
      const sun = [c * cast[0] - s * cast[1], s * cast[0] + c * cast[1]];
      function shade(ctx, x, y, r, width, height, round) {
        roofShade(ctx, x, y, r, width, height, round, sun);
      }
      if (!detailedRoof(context, f, canvas.width / 2, canvas.height / 2, shade)) return false;
      if (entry) dropCanvas(entry.canvas);
      else roofStats.live++;
      entry = { canvas, revision };
      smallRoofs.set(f, entry);
    }
    g.drawImage(entry.canvas, -hw, -hd, 2 * hw, 2 * hd);
    return true;
  }

  // Nine independent 240 px cells. Damage only loads on the opt-in Lab path.
  let fragments;
  if (
    typeof Image !== 'undefined' &&
    typeof location !== 'undefined' &&
    /[?&]destruction=1(&|$)/.test(location.search)
  ) {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === 720 && image.naturalHeight === 720)
        fragments = climate?.options.season === 'winter' ? climate.seasonalProps(image, false) : image;
    };
    image.src = 'sprites/terrain/normandy-damage.webp?v=1';
  }
  function fragment(g, k, x, y, size) {
    if (fragments)
      g.drawImage(
        fragments,
        (k % 3) * 240,
        Math.floor(k / 3) * 240,
        240,
        240,
        x - size / 2,
        y - size / 2,
        size,
        size
      );
    else if (atlas) stamp(g, 'rubble', x - size / 2, y - size / 2, size, size);
  }
  /* Settled scars (#1083 review, risk 2). A scar is drawn live for a moment, then baked: painted once into sparse
     12 m cells of its own (32 px a metre, 16 on a phone; every cell 2 px padded so no seam shows) and taken out of
     the world's live list (damage.settle), so the live list stays short and a frame draws only the cells in view,
     however many scars there are. Same art, same 0.94 / 0.76 weight; drawn where the live scars were (after the over
     layer). Only with the damage sheet loaded: until then, and past SCAR_CELLS cells, a scar stays live (the world
     merges and caps those). */
  const SCAR_CELL = 12,
    SCAR_PAD = 2,
    SCAR_BAKE_PER_FRAME = 2,
    scarLayers = new WeakMap();
  function scarSettings() {
    const phone = !!climate?.mobile;
    return { ppm: phone ? 16 : 32, cells: phone ? 96 : 64 };
  }
  function scarCell(layer, cx, cz) {
    const key = cx + ',' + cz;
    let cell = layer.cells.get(key);
    if (cell) return cell;
    if (layer.cells.size >= layer.max) return null;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(SCAR_CELL * layer.ppm) + 2 * SCAR_PAD;
    cell = { c, g: c.getContext('2d'), x0: cx * SCAR_CELL, z1: (cz + 1) * SCAR_CELL };
    layer.cells.set(key, cell);
    return cell;
  }
  function bakeScars(state, wet) {
    if (!fragments || !state.settle || !state.scars.length) return;
    let layer = scarLayers.get(state);
    if (!layer) {
      const set = scarSettings();
      scarLayers.set(state, (layer = { cells: new Map(), ppm: set.ppm, max: set.cells, baked: 0 }));
    }
    const take = [];
    for (let i = 0; i < state.scars.length && take.length < SCAR_BAKE_PER_FRAME; i++) {
      const m = state.scars[i],
        reach = 0.85 * m.size + 1.6 + SCAR_PAD / layer.ppm,
        cells = [];
      let full = false;
      for (let cx = Math.floor((m.x - reach) / SCAR_CELL); cx <= Math.floor((m.x + reach) / SCAR_CELL); cx++)
        for (
          let cz = Math.floor((m.z - reach) / SCAR_CELL);
          cz <= Math.floor((m.z + reach) / SCAR_CELL);
          cz++
        ) {
          const cell = scarCell(layer, cx, cz);
          if (cell) cells.push(cell);
          else full = true;
        }
      if (full) break; // no room for its cells: it, and the rest behind it, stay live
      for (const cell of cells) {
        const q = cell.g;
        q.save();
        q.translate((m.x - cell.x0) * layer.ppm + SCAR_PAD, (cell.z1 - m.z) * layer.ppm + SCAR_PAD);
        q.scale(layer.ppm, layer.ppm);
        paintScar(q, m, wet);
        q.restore();
      }
      take.push(m);
    }
    if (take.length) {
      state.settle(take);
      layer.baked += take.length;
    }
  }
  function paintScar(g, m, wet) {
    g.rotate(-m.a);
    g.globalAlpha = wet ? 0.76 : 0.94;
    fragment(g, m.art, 0, 0, m.size);
    if (m.broken)
      for (let j = 0; j < 5; j++) {
        g.rotate(2.4);
        fragment(g, m.art, 0.32 * m.size + j * 0.21, 0, 0.3 + 0.1 * j);
      }
  }
  function drawSettledScars(g, xy, view, state) {
    const layer = scarLayers.get(state);
    if (!layer || !layer.cells.size) return;
    const s = view.ppm,
      pad = SCAR_PAD / layer.ppm;
    for (const cell of layer.cells.values()) {
      if (
        cell.x0 + SCAR_CELL < view.x0 - 12 ||
        cell.z1 > view.z1 + SCAR_CELL + 12 ||
        cell.x0 > view.x0 + view.w / s + 12 ||
        cell.z1 < view.z1 - view.h / s - 12
      )
        continue;
      const [x, y] = xy(cell.x0 - pad, cell.z1 + pad);
      g.drawImage(cell.c, x, y, (SCAR_CELL + 2 * pad) * s, (SCAR_CELL + 2 * pad) * s);
    }
  }
  function wreckage(g, xy, view, state, time, air, visible) {
    const s = view.ppm;
    if (air && (climate?.still || s < 3)) return;
    if (!air) {
      bakeScars(state, ['rain', 'storm'].includes(climate?.options.weather));
      drawSettledScars(g, xy, view, state);
    }
    const list = air ? state.bursts : state.scars;
    const wet = ['rain', 'storm'].includes(climate?.options.weather);
    for (const m of list) {
      const age = time - m.time;
      if (
        age < 0 ||
        m.x < view.x0 - 12 ||
        m.z > view.z1 + 12 ||
        m.x > view.x0 + view.w / s + 12 ||
        m.z < view.z1 - view.h / s - 12
      )
        continue;
      if (air && (age > 9 || (visible && !visible(m.x, m.z, 'crouch')))) continue;
      const [x, y] = xy(m.x, m.z);
      g.save();
      g.translate(x, y);
      g.scale(s, s);
      if (!air) {
        paintScar(g, m, wet);
      } else {
        const wind = climate?.options.weather === 'storm' ? 1.25 : 0.46;
        for (let j = 0; j < (climate?.mobile ? 4 : 10); j++) {
          const a = m.x * 0.6 + m.z + 2.4 * j;
          const t = Math.min(1, age / (0.6 + 0.055 * j));
          const dx = Math.cos(a) * t * (1.4 + j * 0.34),
            dy = Math.sin(a) * t * 2.8;
          if (t < 1) {
            g.save();
            g.translate(dx, dy - 4 * t * (1 - t));
            g.rotate(a + t * 6);
            fragment(g, j % 2 ? 0 : 3, 0, 0, 0.52);
            g.restore();
          }
          const radius = 0.8 + age * 0.46;
          const px = dx * 0.52 + age * wind,
            py = dy * 0.5 - age * 0.42;
          const plume = g.createRadialGradient(px, py, 0, px, py, radius);
          plume.addColorStop(0, age < 1 ? '#b5a58c' : '#5b544b');
          plume.addColorStop(1, '#645f5600');
          g.fillStyle = plume;
          g.globalAlpha = (wet ? 0.13 : 0.26) * (1 - age / 9);
          g.fillRect(px - radius, py - radius, 2 * radius, 2 * radius);
          if (!wet && age < 2) {
            g.globalAlpha = 0.8 * (1 - age / 2);
            g.fillStyle = '#ffc16e';
            g.fillRect(px, py - age * (j % 3), 0.045, 0.09);
          }
        }
      }
      g.restore();
    }
  }
  const damagedRoofs = new WeakMap();
  // Empty the old bitmap when a roof is replaced, collapses or leaves the battle.
  const roofStats = { live: 0, released: 0, built: 0, deferred: 0 };
  /* Roof budget (#1085): a burst damages many roofs in one tick, and each damaged picture is a canvas painted from
     the atlas. Repainting them all on the first frame was the last ~200 ms hitch, so a window of ROOF_WINDOW_MS lets
     ROOF_BUILDS of them be painted; a roof that has to wait draws its last picture (or, never painted yet, the
     intact roof) and asks again next frame, as the Lab draws every roof every frame. So the queue is the roofs
     themselves: it drains by itself, a roof that collapses or is hit again meanwhile is painted once for its
     final state or not at all, and the end picture is the unbudgeted one. */
  const ROOF_BUILDS = 2,
    ROOF_WINDOW_MS = 16;
  let roofNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    roofWindow = { at: -1e9, n: 0 };
  function roofTurn() {
    const t = roofNow();
    if (t - roofWindow.at > ROOF_WINDOW_MS) {
      roofWindow.at = t;
      roofWindow.n = 0;
    }
    return roofWindow.n++ < ROOF_BUILDS;
  }
  function dropCanvas(c) {
    if (!c) return;
    c.width = c.height = 0;
  }
  function releaseRoof(f) {
    const d = damagedRoofs.get(f);
    if (d) {
      dropCanvas(d.c);
      damagedRoofs.delete(f);
      roofStats.live--;
      roofStats.released++;
    }
    const small = smallRoofs.get(f);
    if (small) {
      dropCanvas(small.canvas);
      smallRoofs.delete(f);
      roofStats.live--;
      roofStats.released++;
    }
  }
  function damagedRoof(g, f, hw, hd) {
    if (f.collapsed) {
      releaseRoof(f); // nothing of the roof is left to draw
      return true;
    }
    let cached = damagedRoofs.get(f);
    const materials = climate?.materialRevision();
    if (
      !cached ||
      cached.version !== f.damageVersion ||
      cached.atlas !== atlas ||
      cached.village !== village ||
      cached.regions !== regions ||
      cached.sheet !== fragments ||
      cached.materials !== materials
    ) {
      if (!roofTurn()) {
        roofStats.deferred++;
        if (!cached) return false; // not yet painted: the caller draws the intact roof for now
        g.drawImage(cached.c, -hw, -hd, 2 * hw, 2 * hd); // its last picture, until its turn
        return true;
      }
      roofStats.built++;
      const c = document.createElement('canvas');
      const w = f.hw + 0.45,
        h = f.hd + 0.45;
      const scale = Math.min(30, (climate?.mobile ? 128 : 256) / Math.max(w, h));
      c.width = Math.ceil(2 * w * scale);
      c.height = Math.ceil(2 * h * scale);
      const p = c.getContext('2d');
      p.translate(c.width / 2, c.height / 2);
      const a = f.a || 0,
        co = Math.cos(a),
        si = Math.sin(a);
      const sun = [co * cast[0] - si * cast[1], si * cast[0] + co * cast[1]];
      if (
        !detailedRoof(p, f, c.width / 2, c.height / 2, (ctx, x, y, r, ww, hh, round) =>
          roofShade(ctx, x, y, r, ww, hh, round, sun)
        )
      ) {
        p.fillStyle = '#64574e';
        p.fillRect(-c.width / 2, -c.height / 2, c.width, c.height);
      }
      p.scale(scale, scale);
      for (const hole of f.holes) {
        p.save();
        p.translate(hole.x, -hole.z);
        p.rotate(Math.atan2(-hole.z, hole.x));
        const radius = hole.level * 1.15;
        const shade = p.createRadialGradient(0, 0, 0, 0, 0, radius * 1.7);
        shade.addColorStop(0, '#100c09ed');
        shade.addColorStop(1, '#251a1000');
        p.fillStyle = shade;
        p.fillRect(-radius * 2, -radius * 2, radius * 4, radius * 4);
        if (hole.level >= 2) {
          p.globalCompositeOperation = 'destination-out';
          p.beginPath();
          for (let j = 0; j < 32; j++) {
            const theta = (j * Math.PI) / 16;
            const r = radius * (1 + 0.12 * Math.sin(j * 13.45 + f.x));
            p.lineTo(r * Math.cos(theta), r * Math.sin(theta));
          }
          p.closePath();
          p.fillStyle = '#000';
          p.fill();
          p.globalCompositeOperation = 'source-over';
          fragment(p, 1, -radius, 0, Math.min(3.8, radius * 1.3));
        }
        fragment(p, hole.level > 2 ? 2 : 0, -0.58 * radius, 0.79 * radius, 1.6);
        p.restore();
      }
      if (cached) dropCanvas(cached.c);
      else {
        roofStats.live++;
        const small = smallRoofs.get(f); // the damaged picture replaces the intact thumbnail
        if (small) {
          dropCanvas(small.canvas);
          smallRoofs.delete(f);
          roofStats.live--;
          roofStats.released++;
        }
      }
      cached = { c, atlas, village, regions, version: f.damageVersion, sheet: fragments, materials };
      damagedRoofs.set(f, cached);
    }
    g.drawImage(cached.c, -hw, -hd, 2 * hw, 2 * hd);
    return true;
  }
  // Called in the local frame of the existing roof. Inherit its fade.
  function roof(g, f, hw, hd) {
    if (f.holes && damagedRoof(g, f, hw, hd)) return true;
    // Retain the simple map symbols during loading and with city art disabled.
    if (f.district && hw / (f.hw + 0.45) < 8) {
      if (smallRoof(g, f, hw, hd)) return true;
      var key = Math.floor(f.x * 13 + f.z * 5);
      g.fillStyle = f.ruin
        ? '#473732'
        : f.roofSkin
          ? '#596066'
          : f.blockRoof >= 2
            ? '#6b6d68'
            : ['#98614b', '#7a6254', '#6a6966', '#9c6a52', '#675f59'][key % 5];
      g.fillRect(-hw, -hd, 2 * hw, 2 * hd);
      g.fillStyle = '#ffffff29';
      g.fillRect(-hw, -hd, 2 * hw, hd);
      g.fillStyle = '#231e1a65';
      g.fillRect(-hw, -0.5, hw * 2, 1);
      g.fillRect(hw * 0.39, -hd * 0.72, hw * 0.21, hd * 0.39);
      if (f.ruin) {
        g.beginPath();
        for (var i = 0; i < 12; i++) {
          var radius = i % 2 ? 0.47 : 0.86;
          g.lineTo(Math.cos((i * Math.PI) / 6) * hw * radius, Math.sin((i * Math.PI) / 6) * hd * radius);
        }
        g.fill();
      }
      return true;
    }
    return detailedRoof(g, f, hw, hd, roofShade);
  }
  function detailedRoof(g, f, hw, hd, shade) {
    if (f.regional != null && regions) {
      g.save();
      if ((f.x + f.z) % 2) g.rotate(Math.PI);
      regional(g, f.regional, -hw, -hd, 2 * hw, 2 * hd);
      if (f.regional === 4) {
        // Mirror the opposite hip over the old foreshortened chimney.
        g.scale(-1, 1);
        g.drawImage(regions, 422, 449, 203, 306, -hw, -hd, hw, 2 * hd);
        cap(g, -0.53 * hw, -0.45 * hd, Math.min(hw, hd) * 0.09, hw, hd, shade);
      }
      g.restore();
      return true;
    }
    if (climate && (f.blockRoof >= 2 || f.roofSkin === 30)) {
      if (!village) return false;
      g.save();
      material(g, 'tin', -hw, -hd, 2 * hw, 2 * hd);
      climate.works(g, f, hw, hd, shade);
      g.restore();
      return true;
    }
    if (climate && climate.townRoof(g, f, hw, hd)) {
      const side = f.shopSide || 1;
      cap(g, -0.73 * hw, -side * 0.27 * hd, Math.min(hw, hd) * 0.088, hw, hd, shade);
      climate.frontage(g, f, hw, hd);
      return true;
    }
    if (!village || !atlas) return false;
    var hash = (Math.imul(Math.round(f.x * 10), 73856093) ^ Math.imul(Math.round(f.z * 10), 19349663)) >>> 0;
    var key = f.ruin
      ? 'broken'
      : f.hw * f.hd < 50
        ? 'tin'
        : ['clay', 'slate', 'clay', 'slate', 'broken'][hash % 5];
    g.save();
    var w = Math.max(hw, hd),
      h = Math.min(hw, hd);
    if (hd > hw) g.rotate(-Math.PI / 2);
    if (f.roofSkin === 16) {
      // Crossed ridges and a centred belfry, with no visible tower walls.
      material(g, 'slate', -w, -h, 2 * w, 2 * h);
      g.rotate(Math.PI / 2);
      material(g, 'slate', -h, -h * 0.57, h * 2, h * 1.14);
      spire(g, h * 0.42);
    } else {
      material(g, key, -w, -h, 2 * w, 2 * h);
      if (climate && key === 'tin' && hash % 2)
        climate.detail(g, 'hatch', w * 0.35, h * 0.27, h * 0.36, h * 0.36);
      if (key === 'clay' || key === 'slate') cap(g, -w * 0.58, -h * 0.47, h * 0.105, w, h, shade);
    }
    g.restore();
    if (climate) climate.frontage(g, f, hw, hd);
    return true;
  }
  function masonry(g, f, hw, hd) {
    if (!village || !atlas || hw <= 0 || hd <= 0) return false;
    var count = Math.max(1, Math.round(hw / (hd * 14))),
      width = (2 * hw) / count;
    g.fillStyle = '#645b48';
    g.fillRect(-hw, -hd, 2 * hw, 2 * hd);
    for (var i = 0; i < count; i++)
      stretch(g, 'limestone', -hw + i * width, -hd, width, 2 * hd, f.x * 3 + f.z + i);
    // Timber rails sit on the lowest field walls only. Never span a gap.
    if (f.type === 'cwall' && f.h <= 1.1) {
      var size = Math.min(hd * 1.85, hw),
        n = Math.max(1, Math.round(hw / (hd * 3.6)));
      material(g, 'rail', -hw, -hd * 0.44, 2 * hw, hd * 0.88);
      for (var j = 0; j <= n; j++)
        material(g, 'post', -hw + (j * (2 * hw - size)) / n, -size / 2, size, size);
    }
    return true;
  }
  // A window: the wall's limestone, glazed down the middle with the detail sheet's leaded panes.
  function glazed(g, f, hw, hd) {
    if (!village || hw <= 0 || hd <= 0) return false;
    stretch(g, 'limestone', -hw, -hd, 2 * hw, 2 * hd, f.x * 3 + f.z);
    var inset = Math.min(hw * 0.12, hd * 0.6);
    if (
      climate &&
      climate.detail &&
      climate.detail(g, 'glass', -hw + inset, -hd * 0.32, 2 * (hw - inset), hd * 0.64)
    )
      return true;
    g.fillStyle = '#5f7686';
    g.fillRect(-hw + inset, -hd * 0.18, 2 * (hw - inset), hd * 0.36);
    return true;
  }
  // Halve once per level and reuse across tiles. At overview scale a single
  // screen pixel can span dozens of blades, so sampling the original shimmers.
  function groundPattern(g, levels, origin, span, angle) {
    var level = 0;
    while (levels[level].width > Math.max(32, 2 * span)) {
      if (!levels[level + 1]) {
        var c = document.createElement('canvas');
        c.width = c.height = Math.ceil(levels[level].width / 2);
        c.getContext('2d').drawImage(levels[level], 0, 0, c.width, c.height);
        levels.push(c);
      }
      level++;
    }
    var image = levels[level],
      pattern = g.createPattern(image, 'repeat');
    if (!pattern || !pattern.setTransform) return null;
    var unit = span / image.width,
      x = unit * Math.cos(angle),
      y = unit * Math.sin(angle);
    pattern.setTransform({ a: x, b: y, c: -y, d: x, e: origin[0], f: origin[1] });
    return pattern;
  }
  // Cache the canopy alpha once per species, independent of zoom.
  function foliageShadow(g, name, x, y, size) {
    if (!silhouettes[name]) {
      var c = document.createElement('canvas');
      c.width = c.height = 144;
      var ctx = c.getContext('2d');
      stamp(ctx, name, 0, 0, 144, 144);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = 'rgba(12,21,11,.43)';
      ctx.fillRect(0, 0, 144, 144);
      silhouettes[name] = c;
    }
    g.drawImage(silhouettes[name], x, y, size, size);
  }
  const stripOverlap = 0.02;
  function pitRadius(r) {
    return r * 1.36;
  }
  function trenchLayout(length, radius, scale) {
    const span = 2 * (radius + 2.3 * scale);
    return { span, repeats: Math.max(1, Math.round(length / (span * 1.7))) };
  }
  // Supply Defold with the same atlas frames and strip layout as the tile path.
  // Keep the order and indices of the painter's features intact for grain and seeded props.
  function staticStamp(f) {
    return (
      !f.hw && f.regional == null && (f.type === 'foxhole' || f.type === 'crater' || f.type === 'trench')
    );
  }
  function worldStamps(features, custom) {
    const list = [];
    const { pit, crater, trench: strip } = frames;
    for (const f of features) {
      if (!staticStamp(f)) continue;
      const { x, z, x2, z2 } = f;
      if (f.type !== 'trench') {
        const d = 2 * pitRadius(f.r || f.w);
        list.push([x, z, d, d, 0, ...(f.type === 'foxhole' ? pit : crater)]);
      } else if (!custom) {
        const len = Math.hypot(x2 - x, z2 - z);
        const { span, repeats: n } = trenchLayout(len, f.r || f.w, 1);
        list.push([x, z, span, span, 0, ...crater], [x2, z2, span, span, 0, ...crater]);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          list.push([
            x + t * (x2 - x),
            z + t * (z2 - z),
            (i % 2 ? -1 : 1) * (len / n + stripOverlap),
            span,
            Math.atan2(z2 - z, x2 - x),
            ...strip
          ]);
        }
      }
    }
    return list;
  }
  // Share wall culling, window frames, lintels and fallback geometry.
  // The retained game draws roofs separately. A reference view can
  // supply a callback in the local frame after each building's lintels.
  function buildingTops(g, xy, L, region, b, drawRoof) {
    const urban = b.terrain.scenery && b.terrain.scenery.urban,
      Art = this;
    function rectPath(f, grow) {
      const p = xy(f.x, f.z);
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(-(f.a || 0));
      return { hw: (f.hw + (grow || 0)) * L, hd: (f.hd + (grow || 0)) * L };
    }
    const blds = [];
    for (const f of b.terrain.features) {
      if (region && (region.ppm ?? L) < 8 && urban && f.type !== 'building') continue;
      if (region && f.hw != null) {
        const reach = f.hw + f.hd + 2;
        if (
          f.x + reach < region.x0 ||
          f.x - reach > region.x1 ||
          f.z - reach > region.z1 ||
          f.z + reach < region.z0
        )
          continue;
      }
      if (f.type === 'bwall') {
        const r = rectPath(f);
        if (Art.masonry(g, f, r.hw, r.hd)) {
          g.restore();
          continue;
        }
        g.fillStyle = '#6b5547';
        g.fillRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        g.fillStyle = '#b39f8a';
        g.fillRect(-r.hw, -r.hd, r.hw * 2, r.hd * 0.8);
        g.strokeStyle = '#2b2018';
        g.lineWidth = 1.5;
        g.strokeRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        g.restore();
      } else if (f.type === 'sill') {
        const r = rectPath(f);
        g.fillStyle = '#8f8572';
        g.fillRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        g.fillStyle = 'rgba(150,180,195,.8)';
        g.fillRect(-r.hw + 1.5, -Math.max(0.6, r.hd * 0.22), r.hw * 2 - 3, Math.max(1.2, r.hd * 0.44));
        g.strokeStyle = '#3b2c20';
        g.lineWidth = 1.2;
        g.strokeRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        g.restore();
      } else if (f.type === 'building') blds.push(f);
    }
    for (const B of blds) {
      for (const d of B.doors || []) {
        if (d.broken || d.breach) continue;
        const l = rectPath({ x: d.x, z: d.z, hw: 1.7, hd: 0.55, a: B.a || 0 });
        g.fillStyle = '#4b3826';
        g.fillRect(-l.hw, -l.hd, l.hw * 2, l.hd * 2);
        g.strokeStyle = '#21160d';
        g.lineWidth = 1;
        g.strokeRect(-l.hw, -l.hd, l.hw * 2, l.hd * 2);
        g.restore();
      }
      if (drawRoof && !B.collapsed) {
        const r = rectPath(B, 0.45);
        drawRoof(B, r.hw, r.hd);
        g.restore();
      }
    }
  }
  // Where the loaded atlas has no matching roof, keep the two pitches and ridge.
  function plainRoof(g, B, hw, hd, scale) {
    const shed = B.hw * B.hd < 50;
    g.fillStyle = shed ? '#5d5c55' : '#7b4433';
    g.fillRect(-hw, -hd, hw * 2, hd * 2);
    const along = hw >= hd;
    g.fillStyle = shed ? 'rgba(255,255,255,.07)' : 'rgba(255,220,190,.08)';
    if (along) g.fillRect(-hw, -hd, hw * 2, hd);
    else g.fillRect(-hw, -hd, hw, hd * 2);
    g.strokeStyle = shed ? 'rgba(30,30,28,.45)' : 'rgba(60,25,18,.5)';
    g.lineWidth = 1;
    const step = Math.max(2.5, 0.8 * scale);
    g.beginPath();
    if (along)
      for (let y = -hd + step; y < hd; y += step) {
        g.moveTo(-hw, y);
        g.lineTo(hw, y);
      }
    else
      for (let x = -hw + step; x < hw; x += step) {
        g.moveTo(x, -hd);
        g.lineTo(x, hd);
      }
    g.stroke();
    g.strokeStyle = shed ? '#3a3a35' : '#4a2419';
    g.lineWidth = Math.max(1.5, 0.25 * scale);
    g.beginPath();
    if (along) {
      g.moveTo(-hw, 0);
      g.lineTo(hw, 0);
    } else {
      g.moveTo(0, -hd);
      g.lineTo(0, hd);
    }
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeRect(-hw, -hd, hw * 2, hd * 2);
  }
  function stamp(g, name, x, y, w, h) {
    var a = frames[name];
    g.drawImage(atlas, a[0], a[1], a[2], a[3], x, y, w, h);
  }

  // One metre occupancy per plot. Only static geometry goes into this mask.
  // It is shared by the cached ground and the moving stems, never simulation.
  var plots = new WeakMap();
  function plot(features, roads, ix, iz) {
    var cache = plots.get(features);
    if (!cache || cache.n !== features.length) {
      cache = { n: features.length, cells: new Map() };
      plots.set(features, cache);
    }
    var key = ix + ':' + iz;
    if (cache.cells.has(key)) return cache.cells.get(key);
    var x = ix * 130,
      z = iz * 130,
      seed = (Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) >>> 0;
    var field = {
      x: x,
      z: z,
      left: 9 + (seed % 6),
      right: 82 + (seed % 28),
      bottom: 8 + ((seed >>> 6) % 7),
      top: 119
    };
    // Keep the village lots as pasture. Alternate pasture with grain.
    if (
      seed % 5 === 2 ||
      features.some(function (f) {
        return f.type === 'building' && Math.abs(f.x - x - 65) < 76 && Math.abs(f.z - z - 65) < 76;
      })
    )
      field = null;
    cache.cells.set(key, field);
    return field;
  }
  // The whole-map overview needs only the plot outline. Rasterize exclusions
  // lazily as fields enter close view, retaining only the alpha channel.
  function exclusions(field, features, roads) {
    if (field.blocked) return field.blocked;
    var x = field.x,
      z = field.z;
    var mask = document.createElement('canvas');
    mask.width = mask.height = 130;
    var g = mask.getContext('2d');
    g.translate(-x, -z);
    g.lineCap = g.lineJoin = 'round';
    function line(a, b, c, d, width) {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(c, d);
      g.lineWidth = width;
      g.stroke();
    }
    roads.forEach(function (rd) {
      for (var k = 1; k < rd.pts.length; k++) {
        var a = rd.pts[k - 1],
          b = rd.pts[k];
        line(a[0], a[1], b[0], b[1], rd.w + 3);
      }
    });
    features.forEach(function (f) {
      var box = bounds(f);
      if (box.x1 < x || box.x0 > x + 130 || box.z1 < z || box.z0 > z + 130) return;
      if (f.type === 'trench') line(f.x, f.z, f.x2, f.z2, 2 * f.w + 6);
      else if (f.hw != null) {
        g.save();
        g.translate(f.x, f.z);
        g.rotate(f.a || 0);
        g.fillRect(-f.hw - 1, -f.hd - 1, 2 * f.hw + 2, 2 * f.hd + 2);
        g.restore();
      } else {
        g.beginPath();
        g.arc(f.x, f.z, (f.r || 1) + 1, 0, Math.PI * 2);
        g.fill();
      }
    });
    var rgba = g.getImageData(0, 0, 130, 130).data;
    field.blocked = new Uint8Array(130 * 130);
    for (var i = 0; i < field.blocked.length; i++) field.blocked[i] = rgba[i * 4 + 3];
    return field.blocked;
  }
  function fields(features, roads, x0, z0, x1, z1, visit) {
    for (var iz = Math.max(0, Math.floor(z0 / 130)); iz <= Math.floor(z1 / 130); iz++)
      for (var ix = Math.max(0, Math.floor(x0 / 130)); ix <= Math.floor(x1 / 130); ix++) {
        var f = plot(features, roads, ix, iz);
        if (f) visit(f);
      }
  }
  // Paint once into close terrain tiles. Each margin has its own stable
  // seed, so the same patch continues across tile boundaries.
  function wildflowers(g, xy, scale, f, features, roads, region) {
    if (scale < 8) return;
    var blocked = exclusions(f, features, roads);
    g.globalAlpha = 1;
    for (var side = -1; side <= 1; side += 2) {
      var seed = (Math.imul(f.x + 31, 73856093) ^ Math.imul(f.z + side, 19349663)) >>> 0;
      var random = function () {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (var z = f.bottom + 2; z < f.top - 1; z += 2.2 + random() * 4.8) {
        var x = (side < 0 ? f.left : f.right) + side * (0.35 + random() * 1.45);
        var red = random() < 0.62;
        for (var i = 0; i < 22; i++) {
          var u = x + (random() + random() - 1) * 1.4,
            v = z + (random() + random() - 1) * 2.1;
          var radius = (0.054 + random() * 0.06) * scale;
          var poppy = random() < 0.82 ? red : !red;
          var wx = f.x + u,
            wz = f.z + v;
          if (
            wx < region.x0 - 0.3 ||
            wx > region.x1 + 0.3 ||
            wz < region.z0 - 0.3 ||
            wz > region.z1 + 0.3 ||
            blocked[Math.floor(v) * 130 + Math.floor(u)]
          )
            continue;
          var p = xy(wx, wz);
          g.fillStyle = 'rgba(33,37,17,.55)';
          g.beginPath();
          g.ellipse(p[0] + radius * 0.5, p[1] + radius * 0.65, radius * 1.35, radius, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = poppy ? '#d74427' : '#efe5bd';
          g.beginPath();
          for (var j = 0; j < 4; j++) {
            var a = (j * Math.PI) / 2 + i;
            var px = p[0] + Math.cos(a) * radius * 0.53,
              py = p[1] + Math.sin(a) * radius * 0.53;
            g.moveTo(px + radius * 0.64, py);
            g.arc(px, py, radius * 0.64, 0, Math.PI * 2);
          }
          g.fill();
          g.fillStyle = poppy ? '#411d19' : '#bc8b26';
          g.beginPath();
          g.arc(p[0], p[1], radius * 0.34, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }
  function grain(g, xy, scale, features, roads, region) {
    var texture = groundPattern(g, wheat, xy(0, 0), 9 * scale, 0.08);
    if (!texture) return;
    g.save();
    fields(features, roads, region.x0, region.z0, region.x1, region.z1, function (f) {
      var p = xy(f.x + f.left, f.z + f.top),
        w = (f.right - f.left) * scale,
        h = (f.top - f.bottom) * scale;
      g.fillStyle = texture;
      for (var i = 0; i < 4; i++) {
        var pad = i * scale * 0.5;
        g.globalAlpha = i === 0 ? 0.46 : 0.17;
        g.fillRect(p[0] - pad, p[1] - pad, w + 2 * pad, h + 2 * pad);
      }
      if (scale >= 3) {
        g.globalAlpha = 0.34;
        for (var edge = 0; edge < 2; edge++) {
          for (var t = 0; t < h; t += scale) {
            var dx = scale * (1.4 + 0.72 * Math.sin((t / scale) * 1.79 + f.x));
            g.fillRect(p[0] + edge * w - dx, p[1] + t, dx * 2, scale);
          }
          for (var u0 = 0; u0 < w; u0 += scale) {
            var dy = scale * (1.4 + 0.78 * Math.sin((u0 / scale) * 1.47 + f.z));
            g.fillRect(p[0] + u0, p[1] + edge * h - dy, scale, dy * 2);
          }
        }
      }
      // A warm base softens close detail so moving ears remain readable.
      g.globalAlpha = 0.19;
      g.fillStyle = '#c6a552';
      g.fillRect(p[0], p[1], w, h);
      // Faint paired wheel lines, anchored to the plot across tile seams.
      g.globalAlpha = 0.2;
      g.fillStyle = '#392f14';
      for (var u = 8; u < f.right - f.left - 2; u += 18) {
        g.fillRect(p[0] + u * scale, p[1], 0.28 * scale, h);
        g.fillRect(p[0] + (u + 1.6) * scale, p[1], 0.28 * scale, h);
      }
      wildflowers(g, xy, scale, f, features, roads, region);
    });
    g.restore();
  }

  // Sunlit chaff follows the crop wind. No particle history or unit inputs.
  var fieldDust = typeof location !== 'undefined' && !/[?&]fieldDust=0(&|$)/.test(location.search);
  function drawChaff(g, xy, f, blocked, scale, time, x0, z0, x1, z1) {
    var gain = Math.min(1, (scale - 12) / 10);
    if (!fieldDust || gain <= 0) return;
    g.fillStyle = '#ffedb2';
    for (
      var j = Math.floor((Math.max(z0 - 2, f.z + f.bottom) - f.z) / 4);
      j * 4 < Math.min(z1 - f.z, f.top);
      j++
    )
      for (
        var i = Math.floor((Math.max(x0 - 4, f.x + f.left) - f.x) / 4);
        i * 4 < Math.min(x1 - f.x, f.right);
        i++
      ) {
        var seed = (Math.imul(i + f.x + 17, 1597334677) ^ Math.imul(j + f.z + 3, 3812015801)) >>> 0;
        var cycle = time / (4 + (seed & 3)) + ((seed >>> 8) & 255) / 256;
        var t = cycle - Math.floor(cycle);
        var u = i * 4 + (seed & 255) / 64 + 3.4 * t;
        var v = j * 4 + (seed >>> 24) / 64 + 1.2 * t + 0.3 * Math.sin(7 * t + i);
        if (
          u < f.left ||
          u > f.right ||
          v < f.bottom ||
          v > f.top ||
          blocked[Math.floor(v) * 130 + Math.floor(u)]
        )
          continue;
        var point = xy(f.x + u, f.z + v),
          r = scale * (0.018 + (0.027 * ((seed >>> 16) & 255)) / 255);
        var fade = gain * Math.sin(Math.PI * t) ** 2;
        g.globalAlpha = 0.1 * fade;
        g.beginPath();
        g.arc(point[0], point[1], r * 3, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 0.78 * fade;
        g.beginPath();
        g.ellipse(point[0], point[1], r * 1.6, r * 0.75, -0.34 + 0.65 * Math.sin(t * 9 + j), 0, Math.PI * 2);
        g.fill();
      }
    g.globalAlpha = 1;
  }

  // Close-up detail only. The caller supplies the already-visible poses.
  function drawCrops(g, xy, view, terrain, live, time) {
    if (!atlas || !wheat || view.ppm < 6) return;
    // Animated stalks and chaff must stay off authored roads, bridges and the sea.
    if (terrain.scenery) return;
    var scale = view.ppm,
      x0 = view.x0 - 2,
      z1 = view.z1 + 2,
      x1 = x0 + view.w / scale + 4,
      z0 = z1 - view.h / scale - 4;
    g.save();
    if (terrain.size && (x0 < 0 || z0 < 0 || x1 > terrain.size || z1 > terrain.size)) {
      var corner = xy(0, terrain.size);
      g.beginPath();
      g.rect(corner[0], corner[1], terrain.size * scale, terrain.size * scale);
      g.clip();
      x1 = Math.min(terrain.size, x1);
      z1 = Math.min(terrain.size, z1);
    }
    var people = new Map();
    live.forEach(function (entry) {
      var p = entry.pose;
      if (entry.made !== 1 || p.x < x0 - 2 || p.x > x1 + 2 || p.z < z0 - 2 || p.z > z1 + 2) return;
      // A glimpse of the darker stem bases where the canopy parts.
      if (p.x >= 0 && p.z >= 0) {
        var field = plot(terrain.features, terrain.roads || [], Math.floor(p.x / 130), Math.floor(p.z / 130));
        if (
          field &&
          !exclusions(field, terrain.features, terrain.roads || [])[
            Math.floor(p.z - field.z) * 130 + Math.floor(p.x - field.x)
          ]
        ) {
          var foot = xy(p.x, p.z),
            radius = 1.45 * scale;
          var gap = g.createRadialGradient(foot[0], foot[1], 0, foot[0], foot[1], radius);
          gap.addColorStop(0, 'rgba(44,34,10,.53)');
          gap.addColorStop(1, 'rgba(44,34,10,0)');
          g.fillStyle = gap;
          g.fillRect(foot[0] - radius, foot[1] - radius, 2 * radius, 2 * radius);
        }
      }
      for (var a = Math.floor((p.x - 1.6) / 4); a <= Math.floor((p.x + 1.6) / 4); a++)
        for (var b = Math.floor((p.z - 1.6) / 4); b <= Math.floor((p.z + 1.6) / 4); b++) {
          var key = a * 65536 + b;
          if (!people.has(key)) people.set(key, []);
          people.get(key).push(p);
        }
    });
    // Stable world samples at each detail level, bounded for wide views.
    var step = 0.36;
    while ((view.cropArea || (view.w * view.h) / (scale * scale)) > step * step * 9400) step *= 2;
    var stems = [[], [], []];
    fields(terrain.features, terrain.roads || [], x0, z0, x1, z1, function (f) {
      var blocked = exclusions(f, terrain.features, terrain.roads || []);
      drawChaff(g, xy, f, blocked, scale, time, x0, z0, x1, z1);
      for (var j = Math.floor(Math.max(z0, f.z + 2) / step); j * step < Math.min(z1, f.z + 128); j++)
        for (var i = Math.floor(Math.max(x0, f.x + 2) / step); i * step < Math.min(x1, f.x + 128); i++) {
          var hash = (Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801)) >>> 0;
          var x = (i + (hash & 255) / 256) * step,
            z = (j + ((hash >>> 8) & 255) / 256) * step;
          var u = x - f.x,
            v = z - f.z;
          if (u < 1 || u >= 129 || v < 1 || v >= 129 || blocked[Math.floor(v) * 130 + Math.floor(u)])
            continue;
          var gold = u >= f.left && u <= f.right && v >= f.bottom && v <= f.top;
          var phase = x * 0.42 + z * 0.17 - time * 1.85 + Math.sin(z * 0.5 + time * 0.33);
          var gust = Math.sin(phase) + 0.48 * Math.sin(phase * 1.9 + z * 0.32);
          var dx = 0.23 + 0.2 * gust + (((hash >>> 16) & 255) / 255 - 0.5) * 0.32,
            dz = 0.19 + 0.09 * gust + ((hash >>> 24) / 255 - 0.5) * 0.38;
          var near = people.get(Math.floor(x / 4) * 65536 + Math.floor(z / 4));
          if (near)
            for (var k = 0; k < near.length; k++) {
              var ax = x - near[k].x,
                az = z - near[k].z;
              var push = Math.max(0, 1 - (ax * ax + az * az) / 2.56);
              dx += ax * push * 1.03;
              dz += az * push * 1.03;
            }
          var p = xy(x, z);
          stems[gold ? ((hash & 1024) !== 0 ? 2 : 1) : 0].push(p[0], p[1], dx * scale, -dz * scale);
        }
    });
    g.lineCap = 'round';
    stems.forEach(function (list, gold) {
      for (var pass = 0; pass < 2; pass++) {
        g.beginPath();
        for (var i = 0; i < list.length; i += 4) {
          var x = list[i],
            y = list[i + 1],
            dx = list[i + 2],
            dy = list[i + 3];
          g.moveTo(x + (pass ? 0.52 * dx : 0), y + (pass ? 0.52 * dy : 0));
          g.lineTo(x + dx, y + dy);
        }
        g.strokeStyle = pass
          ? gold === 2
            ? 'rgba(255,230,155,.60)'
            : gold
              ? 'rgba(239,200,108,.38)'
              : 'rgba(196,195,106,.42)'
          : 'rgba(45,41,15,.29)';
        g.lineWidth = Math.max(0.75, scale * (pass ? 0.067 : 0.046));
        g.stroke();
      }
    });
    g.restore();
  }
  /* Where drawCrops grows its stalks, for the game's own (tools/defold crops.lua): one px a metre on g, z up
     from the canvas's foot (px high). Red: grain; green: the tall grass round it; nothing elsewhere. */
  function cropMask(g, terrain, px) {
    cropRows(terrain, function (x, z, width, kind) {
      g.fillStyle = kind === 2 ? '#ff0000' : '#00ff00';
      g.fillRect(x, px - 1 - z, width, 1);
    });
  }
  // The Defold texture starts at the bottom. Each pair is a pixel offset
  // and a signed run length (positive for grain, negative for grass).
  function cropRuns(terrain, px) {
    const runs = [];
    cropRows(terrain, function (x, z, width, kind) {
      runs.push(z * px + x, kind === 2 ? width : -width);
    });
    return runs;
  }
  function cropRows(terrain, visit) {
    if (!atlas || !wheat || terrain.scenery) return;
    var T = terrain;
    fields(T.features, T.roads || [], 0, 0, T.size - 1, T.size - 1, function (f) {
      var blocked = exclusions(f, T.features, T.roads || []);
      for (var v = 1; v < 129 && f.z + v < T.size; v++)
        for (var u = 1, from = 1, was = 0; u <= 129; u++) {
          var kind = 0;
          if (u < 129 && f.x + u < T.size && !blocked[v * 130 + u])
            kind = u >= f.left && u < f.right && v >= f.bottom && v < f.top ? 2 : 1;
          if (kind === was) continue;
          if (was) visit(f.x + from, f.z + v, u - from, was);
          from = u;
          was = kind;
        }
    });
  }
  function bounds(f) {
    if (f.type === 'trench')
      return {
        x0: Math.min(f.x, f.x2) - f.w - 9,
        x1: Math.max(f.x, f.x2) + f.w + 9,
        z0: Math.min(f.z, f.z2) - f.w - 9,
        z1: Math.max(f.z, f.z2) + f.w + 9
      };
    var r = f.hw != null ? Math.sqrt(f.hw * f.hw + f.hd * f.hd) + 3 : (f.r || 1) * 1.5 + 3;
    r += 3 * Math.max(0, Math.abs(cast[0]) - 1);
    if (f.skin === 17 || f.skin === 27) r = Math.max(r, f.r + f.h * 0.63 * Math.hypot(...cast) + 1);
    return { x0: f.x - r, x1: f.x + r, z0: f.z - r, z1: f.z + r };
  }

  /* g: a 2D context. xy(x, z): world metres to canvas pixels. scale: pixels
     per metre. region: {x0, x1, z0, z1} in metres (what this canvas shows).
     w, h: canvas size in pixels. layer: 'ground' (soil, roads, floors and
     dug ground: what blood and scorch lie on), 'over' (on a transparent
     canvas: wall shadows, walls, hedges, trees and stone piles, which
     stand above the marks), or both. */
  function isGroundFeature(f) {
    return (
      f.type === 'floor' ||
      f.type === 'trench' ||
      f.type === 'foxhole' ||
      f.type === 'crater' ||
      (f.type === 'wall' && (f.h || 1) < 1)
    );
  }
  // Stable samples along the centreline keep shoulder erosion and tread marks aligned across tiles.
  function shoulders(g, xy, scale, rd, region, index) {
    if (scale < 2 || !climate || !climate.enabled) return;
    var wet = ['rain', 'storm'].includes(climate.options.weather);
    var snow = climate.options.season === 'winter';
    var radius = rd.w * 0.5;
    g.save();
    for (var i = 1; i < rd.pts.length; i++) {
      var a = rd.pts[i - 1],
        b = rd.pts[i],
        dx = b[0] - a[0],
        dz = b[1] - a[1];
      var len = Math.hypot(dx, dz);
      if (!len) continue;
      dx /= len;
      dz /= len;
      var step = scale < 6 ? 0.8 : 0.26;
      for (var q = 0; q * step < len; q++) {
        var u = step * q,
          x = a[0] + dx * u,
          z = a[1] + dz * u;
        if (
          x < region.x0 - radius - 4 ||
          x > region.x1 + radius + 4 ||
          z < region.z0 - radius - 4 ||
          z > region.z1 + radius + 4
        )
          continue;
        var p = xy(x, z),
          wave = x * 0.83 + z * 0.59 + index;
        g.save();
        g.translate(p[0], p[1]);
        g.rotate(-Math.atan2(dz, dx));
        g.scale(scale, scale);
        for (var side = -1; side <= 1; side += 2) {
          var jitter = Math.sin(wave * 13 + side * 72);
          var offset = side * (radius + 0.43 * Math.sin(wave + side) + 0.21 * jitter);
          g.fillStyle = snow ? '#d4dde857' : jitter > 0 ? '#47392640' : '#9a865643';
          g.beginPath();
          g.ellipse(0, offset, step * 1.9, 0.42 + jitter * 0.24, jitter * 0.31, 0, Math.PI * 2);
          g.fill();
          var rut = side * rd.w * 0.22 + 0.038 * Math.sin(wave);
          g.fillStyle = wet ? '#241b1685' : '#35251542';
          g.fillRect(0, rut - 0.13, step, 0.26);
          if (scale >= 6) {
            g.fillStyle = wet ? '#c6d4d676' : '#c4ac766e';
            g.fillRect(0, rut + 0.13, step, 0.037);
            g.fillStyle = '#30241788';
            g.fillRect(0, rut - 0.105, 0.064, 0.21);
          }
        }
        g.restore();
      }
    }
    g.restore();
  }

  function streetProp(g, f, hw, hd) {
    if (!climate?.cityArt) return false;
    if (f.parked) return climate.car(g, f.parked, -hw, -hd, 2 * hw, 2 * hd);
    if (f.bench) return climate.garden(g, 'bench', -hw, -hd, 2 * hw, 2 * hd);
    return false;
  }
  // Project the sprite's alpha in world space, so the sun direction is
  // independent of the angle of the cart, wreck, boat or fence. Bake once
  // per variant, then use one translucent draw even where samples overlap.
  const propShadows = new Map();
  function propShadow(g, f, center, scale) {
    if (!climate || !climate.shadowArt || f.type !== 'cwall') return false;
    const street = climate.cityArt && (f.parked || f.bench);
    const skin = street ? (f.parked ? 'car' + f.parked : 'bench') : f.skin;
    if (street) {
      if (f.parked ? !climate.carsReady() : !climate.gardensReady()) return false;
    } else {
      if (![2, 8, 9, 18, 19, 21, 26].includes(skin)) return false;
      if (!(skin < 16 ? climate.townReady() : climate.portReady())) return false;
    }
    const angle = f.a || 0;
    const key = [skin, f.hw, f.hd, angle, f.h, climate.materialRevision()].join('/');
    let mask = propShadows.get(key);
    if (!mask) {
      const density = climate.mobile ? 12 : 24;
      const dx = cast[0] * f.h * 0.63;
      const dy = cast[1] * f.h * 0.63;
      const c = Math.abs(Math.cos(angle)),
        s = Math.abs(Math.sin(angle));
      const rx = f.hw * c + f.hd * s + 0.12;
      const ry = f.hd * c + f.hw * s + 0.12;
      const left = Math.min(0, dx) - rx;
      const top = Math.min(0, dy) - ry;
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((2 * rx + Math.abs(dx)) * density);
      canvas.height = Math.ceil((2 * ry + Math.abs(dy)) * density);
      const ctx = canvas.getContext('2d');
      ctx.scale(density, density);
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 7));
      for (let i = 0; i <= steps; i++) {
        ctx.save();
        ctx.translate((dx * i) / steps - left, (dy * i) / steps - top);
        ctx.rotate(-angle);
        if (street) streetProp(ctx, f, f.hw, f.hd);
        else climate.prop(ctx, skin, -f.hw, -f.hd, 2 * f.hw, 2 * f.hd);
        ctx.restore();
      }
      const w = canvas.width / density,
        h = canvas.height / density;
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#101911';
      ctx.fillRect(0, 0, w, h);
      mask = { canvas, left, top, w, h };
      if (propShadows.size >= 48) propShadows.clear();
      propShadows.set(key, mask);
    }
    g.save();
    g.globalAlpha *= 0.33;
    g.drawImage(
      mask.canvas,
      center[0] + mask.left * scale,
      center[1] + mask.top * scale,
      mask.w * scale,
      mask.h * scale
    );
    g.restore();
    return true;
  }
  function terrainRandom() {
    var seed = 1;
    function reseed(n) {
      seed = ((n | 0) * 2654435761) >>> 0 || 1;
      rnd();
      rnd();
    }
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    return { reseed, rnd };
  }
  // Use the original feature index, including skipped and off-map entries.
  function chooseCrown(f, rnd) {
    var tall = f.h >= 4,
      crown = tall ? ['oak', 'ash', 'spruce'][Math.floor(rnd() * 3)] : rnd() < 0.5 ? 'thorn' : 'bramble';
    species.set(f, crown);
    return crown;
  }
  // The effects host has no tile. Select only the sprites the over pass would stamp.
  function prepareCrowns(terrain, retained) {
    if (!atlas) return;
    const { reseed, rnd } = terrainRandom();
    for (let k = 0; k < terrain.features.length; k++) {
      const f = terrain.features[k];
      if (f.type !== 'hedge' || f.hw != null || (retained && retained(f))) continue;
      if (f.regional != null && regions) continue;
      if (f.skin != null && climate && climate.propReady(f.skin)) continue;
      const box = f._artB || bounds(f);
      if (box.x1 < 0 || box.z1 < 0 || box.x0 > terrain.size || box.z0 > terrain.size) continue;
      reseed(k * 7919 + 13);
      chooseCrown(f, rnd);
    }
  }
  /* A wall's shadow is its footprint swept away from the light, so it
       starts at the foot of the wall: the convex hull of the footprint and
       the footprint moved by the shadow's length. (A copy of the footprint
       moved down-right left a gap between a thin wall and its shadow, which
       read as a shadow floating off the wall.) Drawn in a pass of their own
       before any wall, so no shadow lies across a neighbouring wall. */
  // building: the roofed house as a whole (its ridge stands above the
  // 3.5 m walls), so its shadow has no notches at the windows.
  var SHADOW_LEN = { cwall: 1.6, hedgerow: 2, bwall: 2, sill: 1, building: 3 };
  function shadowLen(f) {
    if (f.type === 'building' && (f.collapsed || f.breached)) return 0;
    return f.type === 'cwall' && f.kind === 'stone' ? 1.1 : SHADOW_LEN[f.type] || 0;
  }
  function hull(pts) {
    pts.sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1];
    });
    function cross(o, a, b) {
      return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    }
    var lo = [],
      hi = [];
    for (var k = 0; k < pts.length; k++) {
      while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[k]) <= 0) lo.pop();
      lo.push(pts[k]);
    }
    for (var k2 = pts.length - 1; k2 >= 0; k2--) {
      while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], pts[k2]) <= 0) hi.pop();
      hi.push(pts[k2]);
    }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  function shadowFootprint(f, xy, scale, cast) {
    var len = shadowLen(f) * scale;
    if (!len) return [];
    var grow = f.type === 'building' ? f.t || 0.55 : 0, // to the walls' outer face
      q = xy(f.x, f.z),
      a = -(f.a || 0),
      c = Math.cos(a),
      s = Math.sin(a),
      hw = (f.hw + grow) * scale,
      hd = (f.hd + grow) * scale,
      foot = [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd]
      ].map(function (p) {
        return [q[0] + p[0] * c - p[1] * s, q[1] + p[0] * s + p[1] * c];
      }),
      h = hull(
        foot.concat(
          foot.map(function (p) {
            return [p[0] + len * cast[0], p[1] + len * cast[1]];
          })
        )
      );
    return h;
  }
  function paintRegion(g, xy, scale, region, features, roads, w, h, layer, scenery) {
    roads = roads || [];
    // The retained atlas needs low rubble and upright pieces together,
    // with their ground and moving shadows supplied separately by Defold.
    var stampOnly = layer === 'stamp',
      GROUND = layer !== 'over',
      OVER = layer !== 'ground';
    const { reseed, rnd } = terrainRandom();
    function oval(x, y, rx, ry, fill, rot) {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2);
      g.fill();
    }
    function stroke(a, b, width, col) {
      g.strokeStyle = col;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    }
    // Flat fragments beneath the rubble sprite. The caller reseeds per
    // feature, so two tiles meeting at a pile draw the same scatter.
    function scatter(p, r) {
      var axis = rnd() * Math.PI * 2;
      for (var i = 0; i < 52; i++) {
        var timber = i >= 46,
          angle = axis + (i % 2) * Math.PI + (rnd() - 0.5) * 2.3;
        var dist = r * (0.85 + rnd() * 0.31) + scale * rnd() * (timber ? 1.05 : 1.95);
        var length = scale * (timber ? 0.85 + rnd() * 1.45 : 0.09 + rnd() * 0.29);
        var width = scale * (timber ? 0.095 + rnd() * 0.14 : 0.065 + rnd() * 0.115);
        var x = p[0] + Math.cos(angle) * dist,
          y = p[1] + Math.sin(angle) * dist;
        g.save();
        g.translate(x, y);
        g.rotate(angle + (rnd() - 0.5) * (timber ? 2.1 : 6));
        g.translate(-length / 2, -width / 2);
        g.fillStyle = 'rgba(27,20,13,.5)';
        g.fillRect(width * 0.23, width * 0.34, length, width);
        if (timber) {
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(length, 0);
          g.lineTo(length - width, width * 0.4);
          g.lineTo(length - width * 0.2, width * 0.56);
          g.lineTo(length - width * 1.35, width);
          g.lineTo(0, width);
          g.closePath();
          g.clip();
          if (village) material(g, 'rail', 0, 0, length, width);
          else {
            g.fillStyle = '#937355';
            g.fillRect(0, 0, length, width);
          }
          g.fillStyle = 'rgba(240,207,148,.56)';
          g.fillRect(0, 0, length, width * 0.15);
          g.fillRect(length - width * 0.9, width * 0.18, width, width * 0.11);
        } else {
          g.fillStyle = ['#9b5036', '#80432d', '#a25e42', '#88796a', '#b3a58a'][Math.floor(rnd() * 5)];
          g.fillRect(0, 0, length, width);
          g.fillStyle = 'rgba(250,226,181,.46)';
          g.fillRect(0, 0, length, width * 0.23);
        }
        g.restore();
      }
    }
    function overlaps(f) {
      var b = f._artB || (f._artB = bounds(f));
      return !(b.x1 < region.x0 || b.x0 > region.x1 || b.z1 < region.z0 || b.z0 > region.z1);
    }
    var lanes = roads[0] && roads[0].lanes;
    if (lanes) laneArt();
    if (GROUND && !stampOnly) paintGround();
    function paintGround() {
      g.fillStyle = '#555d3c';
      g.fillRect(0, 0, w, h);
      var soil = null;
      if (atlas && ground) {
        // Tie both scales to the same world origin, including fractional overview scales.
        var origin = xy(0, 0);
        var pasture = groundPattern(g, ground.grass, origin, 28 * scale, 0.19);
        soil = groundPattern(g, ground.earth, origin, 12 * scale, -0.31);
        if (pasture) {
          g.globalAlpha = 0.86;
          g.fillStyle = pasture;
          g.fillRect(0, 0, w, h);
          g.globalAlpha = 0.24;
          g.fillStyle = groundPattern(g, ground.grass, origin, 43 * scale, -0.67) || pasture;
          g.fillRect(0, 0, w, h);
          g.globalAlpha = 1;
        }
      }
      /* Ground, cell by cell: broad soil and meadow washes (reaching up to
       53 m, so neighbouring cells count), then grass, gravel and litter. */
      var C = GROUND_CELL,
        cx0 = Math.floor((region.x0 - 55) / C),
        cx1 = Math.floor((region.x1 + 55) / C),
        cz0 = Math.floor((region.z0 - 55) / C),
        cz1 = Math.floor((region.z1 + 55) / C);
      for (var cz = cz0; cz <= cz1; cz++)
        for (var cx = cx0; cx <= cx1; cx++) {
          reseed(cx * 73856093 + cz * 19349663 + 7);
          var nw = 4 + (rnd() < 0.5 ? 1 : 0);
          for (var i = 0; i < nw; i++) {
            var wx = (cx + rnd()) * C,
              wz = (cz + rnd()) * C,
              wr = 8 + rnd() * 45,
              tone = rnd() < 0.33;
            if (wx + wr < region.x0 || wx - wr > region.x1 || wz + wr < region.z0 || wz - wr > region.z1)
              continue;
            var q0 = xy(wx, wz),
              rpx = wr * scale,
              wash = g.createRadialGradient(q0[0], q0[1], 0, q0[0], q0[1], rpx);
            wash.addColorStop(0, tone ? 'rgba(31,49,31,.22)' : 'rgba(128,120,73,.16)');
            wash.addColorStop(1, 'rgba(65,73,42,0)');
            oval(q0[0], q0[1], rpx, rpx, wash);
          }
        }
      if (soil) {
        // Small broken patches, seeded independently of the tile and camera.
        // A cluster reaches at most 8 m beyond its parent cell.
        for (var iz = Math.floor((region.z0 - 8) / C); iz <= Math.floor((region.z1 + 8) / C); iz++)
          for (var ix = Math.floor((region.x0 - 8) / C); ix <= Math.floor((region.x1 + 8) / C); ix++) {
            reseed(ix * 73856093 + iz * 19349663 + 71);
            for (var group = 0; group < 5; group++) {
              var center = xy((ix + rnd()) * C, (iz + rnd()) * C),
                direction = rnd() * Math.PI;
              for (var n = 0; n < 11; n++) {
                var d = (rnd() - 0.5) * 9 * scale,
                  across = (rnd() - 0.5) * 3 * scale;
                var x = center[0] + Math.cos(direction) * d - Math.sin(direction) * across;
                var y = center[1] + Math.sin(direction) * d + Math.cos(direction) * across;
                var length = (0.3 + 1.9 * rnd()) * scale;
                g.globalAlpha = 0.06 + 0.15 * rnd();
                if (x + length < 0 || y + length < 0 || x - length > w || y - length > h) continue;
                oval(x, y, length, length * 0.46, soil, direction);
              }
            }
          }
        g.globalAlpha = 1;
      }
      var fx0 = Math.floor(region.x0 / C),
        fx1 = Math.floor(region.x1 / C),
        fz0 = Math.floor(region.z0 / C),
        fz1 = Math.floor(region.z1 / C),
        colors = ['#6c7048', '#404e33', '#87815a', '#55573a'];
      if (!soil)
        for (var gz = fz0; gz <= fz1; gz++)
          for (var gx = fx0; gx <= fx1; gx++) {
            reseed(gx * 83492791 + gz * 2971215073 + 11);
            for (var j = 0; j < 220; j++) {
              var px = (gx + rnd()) * C,
                pz = (gz + rnd()) * C,
                al = 0.15 + rnd() * 0.24,
                fw = 0.3 + rnd(),
                fh = 0.4 + rnd() * 1.5;
              if (
                px < region.x0 - 1.5 ||
                px > region.x1 + 1.5 ||
                pz < region.z0 - 1.5 ||
                pz > region.z1 + 1.5
              )
                continue;
              var q1 = xy(px, pz);
              g.fillStyle = colors[j % 4];
              g.globalAlpha = al;
              if (atlas) oval(q1[0], q1[1], fw * scale * 0.19, fh * scale * 0.3, colors[j % 4], j * 2.4);
              else g.fillRect(q1[0], q1[1], fw * scale, fh * scale);
            }
          }
      g.globalAlpha = 1;
      var biome = roads.length && roads[0].region;
      if (atlas && wheat && !biome) grain(g, xy, scale, features, roads, region);
      if (climate) climate.meadow(g, xy, scale, region, w, h);
      if (biome && biome !== 'urban' && climate && climate.relief)
        climate.relief(g, xy, scale, region, w, h, biome);
      if (scenery && scenery.urban && climate && climate.courts)
        climate.courts(g, xy, scale, region, scenery);
      /* Dirt roads: a worn verge, a packed bed, two wheel ruts and the odd
       puddle-dark patch. Drawn under everything else. */
      roads.forEach(function (rd, ri) {
        reseed(ri * 104729 + 3);
        var pts = rd.pts.map(function (p) {
            return xy(p[0], p[1]);
          }),
          wpx = rd.w * scale;
        function path(width, col) {
          g.strokeStyle = col;
          g.lineWidth = width;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.beginPath();
          g.moveTo(pts[0][0], pts[0][1]);
          for (var q = 1; q < pts.length; q++) g.lineTo(pts[q][0], pts[q][1]);
          g.stroke();
        }
        if (soil) {
          // Successively denser soil gives a worn grass shoulder.
          for (var band = 4; band >= 0; band--) {
            g.globalAlpha = band ? 0.12 + (4 - band) * 0.105 : 0.83;
            path(wpx * (0.8 + 0.16 * band), soil);
          }
          g.globalAlpha = 1;
        } else {
          path(wpx + 2.2 * scale, 'rgba(96,90,58,.55)');
          path(wpx, '#8a7a58');
          path(wpx * 0.82, '#958563');
        }
        // Wheel ruts: two darker lines a cart's width apart.
        for (var s = -1; s <= 1; s += 2) {
          var off = pts.map(function (p, q) {
            var a = pts[Math.max(0, q - 1)],
              b = pts[Math.min(pts.length - 1, q + 1)],
              dx = b[0] - a[0],
              dy = b[1] - a[1],
              l = Math.hypot(dx, dy) || 1;
            return [p[0] - (dy / l) * s * wpx * 0.22, p[1] + (dx / l) * s * wpx * 0.22];
          });
          g.strokeStyle = soil ? 'rgba(57,41,25,.29)' : 'rgba(90,76,52,.55)';
          g.lineWidth = Math.max(1, 0.35 * scale);
          g.beginPath();
          g.moveTo(off[0][0], off[0][1]);
          for (var q2 = 1; q2 < off.length; q2++) g.lineTo(off[q2][0], off[q2][1]);
          g.stroke();
        }
        shoulders(g, xy, scale, rd, region, ri);
        for (var pd = 0; pd < pts.length; pd += 3) {
          var pp = pts[pd],
            jx = (rnd() - 0.5) * wpx * 0.5,
            rot = rnd() * 3;
          oval(pp[0] + jx, pp[1], wpx * 0.18, wpx * 0.1, 'rgba(70,62,45,.35)', rot);
        }
      });
      if (lanes && laneSheet)
        for (const p of lanes)
          if (
            Math.abs(p.x - (region.x0 + region.x1) / 2) < (region.x1 - region.x0 + p.size) / 2 &&
            Math.abs(p.z - (region.z0 + region.z1) / 2) < (region.z1 - region.z0 + p.size) / 2
          )
            lanePiece(g, xy, scale, p, false);
    }
    /* Oriented rectangles are drawn in their own frame so the picture is
           exactly the collision footprint: concrete, hedgerow, walls, sills. */
    // Sweep the circular footprint along the same light vector as the walls.
    // Match their winding so overlapping shadows fill only once.
    function roundShadow(f) {
      var len = (f.skin === 24 ? SHADOW_LEN.cwall : f.h * 0.63) * scale;
      var center = xy(f.x, f.z),
        radius = f.r * scale,
        dx = len * cast[0],
        dy = len * cast[1],
        angle = Math.atan2(dy, dx) - Math.PI / 2;
      g.moveTo(center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle));
      g.arc(center[0] + dx, center[1] + dy, radius, angle, angle + Math.PI);
      g.arc(center[0], center[1], radius, angle + Math.PI, angle + 2 * Math.PI);
      g.closePath();
    }
    function rectShadow(f) {
      var h = shadowFootprint(f, xy, scale, cast);
      if (!h.length) return;
      // One sub-path of the shared shadow path (filled once, below).
      g.moveTo(h[0][0], h[0][1]);
      for (var k = 1; k < h.length; k++) g.lineTo(h[k][0], h[k][1]);
      g.closePath();
    }
    // The rectangle, `along` and `across` metres larger each way.
    function rectPath(f, along, across) {
      var q = xy(f.x, f.z),
        c = Math.cos(f.a || 0),
        s = Math.sin(f.a || 0),
        hw = (f.hw + along) * scale,
        hd = (f.hd + across) * scale;
      g.beginPath();
      [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd]
      ].forEach(function (p, i) {
        g[i ? 'lineTo' : 'moveTo'](q[0] + p[0] * c + p[1] * s, q[1] - p[0] * s + p[1] * c);
      });
      g.closePath();
    }
    function rectFrame(f, shadow, body) {
      var q = xy(f.x, f.z),
        hw = f.hw * scale,
        hd = f.hd * scale;
      g.save();
      g.translate(q[0], q[1]);
      g.rotate(-(f.a || 0));
      body(hw, hd);
      g.restore();
    }
    function drawHedge(f, shadow) {
      if (f.lane != null && laneSheet && !shadow) {
        // Its piece of the lane's own hedge: as long as the bank, and as wide as the picture has it.
        g.save();
        rectPath(f, 0.6, 2.6);
        g.clip();
        lanePiece(g, xy, scale, roads[0].lanes[f.lane], true);
        g.restore();
        return;
      }
      var center = xy(f.x, f.z),
        count = Math.max(1, Math.ceil(f.hw / (0.72 * f.hd))),
        step = (2 * f.hw) / count,
        size = 2.45 * f.hd * scale;
      for (var i = 0; i < count; i++) {
        var offset = (-f.hw + (i + 0.5) * step) * scale,
          left = center[0] + offset * Math.cos(f.a || 0) - size / 2,
          top = center[1] - offset * Math.sin(f.a || 0) - size / 2,
          plant = rnd() < 0.5 ? 'thorn' : 'bramble';
        if (shadow) foliageShadow(g, plant, left + scale, top + 1.35 * scale, size);
        else stamp(g, plant, left, top, size, size);
      }
    }
    function drawRect(f) {
      if (f.frontage) {
        rectFrame(f, 0, function (hw, hd) {
          if (scale >= 4 && climate && climate.garden) {
            const n = Math.max(1, Math.round(hw / (6 * hd)));
            const width = (2 * hw) / n;
            if (climate.garden(g, 'coping', -hw, -hd, width, 2 * hd)) {
              for (let i = 1; i < n; i++) climate.garden(g, 'coping', -hw + i * width, -hd, width, 2 * hd);
              return;
            }
          }
          // Pale stone coping, dark mortar and squared end piers.
          g.fillStyle = '#393832';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          g.fillStyle = '#b9ae96';
          g.fillRect(-hw, -hd, 2 * hw, hd * 1.54);
          if (scale < 4) return;
          var count = Math.max(2, Math.round((hw * 2) / scale / 0.85)),
            span = (2 * hw) / count;
          for (var i = 0; i < count; i++) {
            g.fillStyle = ['#b7ad99', '#c5b89c', '#a79f8f', '#c3beae'][i % 4];
            g.fillRect(-hw + i * span, -hd, span * 0.94, 1.53 * hd);
            g.fillStyle = '#f3ead5';
            g.fillRect(-hw + i * span, -hd, span * 0.94, 0.21 * hd);
            g.fillStyle = '#45423c';
            g.fillRect(-hw + (i + 0.94) * span, -hd, span * 0.06, hd * 1.54);
          }
          for (var side of [-1, 1]) {
            var x = side * (hw - hd);
            g.fillStyle = '#665f52';
            g.fillRect(x - hd, -hd, 2 * hd, 2 * hd);
            g.fillStyle = '#d3c9b2';
            g.fillRect(x - hd * 0.83, -hd * 0.94, hd * 1.66, hd * 1.6);
          }
        });
      } else if (
        roads[0] &&
        roads[0].region === 'urban' &&
        scale < 8 &&
        (f.type === 'floor' || f.type === 'bwall' || f.type === 'sill')
      ) {
        rectFrame(f, 0, function (hw, hd) {
          g.fillStyle = f.type === 'floor' ? '#806955' : '#584a41';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
        });
      } else if (f.parked || f.bench) {
        rectFrame(f, 0, function (hw, hd) {
          if (streetProp(g, f, hw, hd)) return;
          g.scale(hw, hd);
          g.fillStyle = '#282724';
          if (f.bench) {
            g.fillRect(-0.79, -1, 0.14, 2);
            g.fillRect(0.65, -1, 0.14, 2);
            for (var i = 0; i < 4; i++) {
              g.fillStyle = i === 3 ? '#59341d' : '#926343';
              g.fillRect(-1, -1 + i * 0.5, 2, 0.4);
            }
            return;
          }
          var paint = ['#423731', '#4c5c5c', '#434845', '#643d35'][f.parked - 1];
          for (var end of [-1, 1]) {
            g.fillStyle = '#252627';
            g.fillRect(-1, end * 0.62 - 0.16, 2, 0.32);
            g.fillStyle = '#c0b7a3';
            g.fillRect(-0.8, end * 0.95 - 0.05, 1.6, 0.1);
          }
          function panel(w, y, h, r, color) {
            g.fillStyle = color;
            g.beginPath();
            g.roundRect(-w, y, 2 * w, h, r);
            g.fill();
          }
          panel(0.92, -0.94, 1.88, 0.28, paint);
          panel(0.74, -0.54, 1.23, 0.18, '#242b2c');
          panel(0.63, -0.49, 0.21, 0.07, '#819295');
          panel(0.61, 0.42, 0.2, 0.09, '#637377');
          panel(0.67, -0.31, 0.8, 0.12, paint);
          g.fillStyle = '#f1deaf';
          for (var side of [-1, 1]) g.fillRect(0.64 * side - 0.1, -0.92, 0.2, 0.1);
          g.fillStyle = '#ffffff38';
          g.fillRect(-0.54, -0.25, 0.06, 0.63);
          g.fillRect(0, -0.9, 0.035, 0.33);
        });
      } else if (f.skin != null && climate && (f.skin < 16 ? climate.townReady() : climate.portReady())) {
        rectFrame(f, 0, function (hw, hd) {
          climate.prop(g, f.skin, -hw, -hd, hw * 2, hd * 2, f.z);
        });
      } else if (f.type === 'floor') {
        rectFrame(f, 0, function (hw, hd) {
          if (f.kind !== 'shed' && regional(g, 6, -hw, -hd, hw * 2, hd * 2)) return;
          if (atlas && village) {
            var rows = Math.max(1, Math.round(hd / Math.max(1, hw * 0.18))),
              height = (2 * hd) / rows;
            for (var row = 0; row < rows; row++)
              material(g, 'oakFloor', -hw, -hd + row * height, 2 * hw, height + 0.01);
            return;
          }
          g.fillStyle = f.kind === 'shed' ? '#5d5446' : '#67563f';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          g.strokeStyle = 'rgba(30,22,14,.35)';
          g.lineWidth = Math.max(1, 0.12 * scale);
          for (var u = -hw + 1.3 * scale; u < hw; u += 1.3 * scale) {
            g.beginPath();
            g.moveTo(u, -hd);
            g.lineTo(u, hd);
            g.stroke();
          }
          g.strokeStyle = 'rgba(20,14,8,.6)';
          g.lineWidth = 2;
          g.strokeRect(-hw, -hd, hw * 2, hd * 2);
        });
      } else if (f.type === 'cwall' && f.kind === 'stone') {
        // A dry-stone field or garden wall: irregular grey-brown stones.
        rectFrame(f, 1.1, function (hw, hd) {
          if (masonry(g, f, hw, hd)) return;
          g.fillStyle = '#6f6a5c';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          var st = Math.max(0.6 * scale, 1.5);
          for (var u = -hw; u < hw; u += st) {
            for (var row = 0; row < 2; row++) {
              g.fillStyle = ['#8d8775', '#7b7666', '#9b9481', '#857f6c'][Math.floor(rnd() * 4)];
              var sw = st * (0.7 + rnd() * 0.5);
              g.fillRect(u + (row ? st * 0.4 : 0), -hd + row * hd + hd * 0.1, Math.min(sw, hw - u), hd * 0.8);
            }
          }
          g.strokeStyle = 'rgba(40,36,28,.6)';
          g.lineWidth = 1;
          g.strokeRect(-hw, -hd, hw * 2, hd * 2);
        });
      } else if (f.type === 'cwall') {
        rectFrame(f, 1.6, function (hw, hd) {
          if (paintedWalls && masonry(g, f, hw, hd)) return;
          g.fillStyle = '#7d7e76';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          g.fillStyle = '#cfd0c6';
          g.fillRect(-hw, -hd, hw * 2, hd * 0.8);
          g.strokeStyle = 'rgba(40,42,38,.55)';
          g.lineWidth = 1;
          for (var u = -hw + 3 * scale; u < hw; u += 3 * scale) {
            g.beginPath();
            g.moveTo(u, -hd);
            g.lineTo(u, hd);
            g.stroke();
          }
          g.strokeStyle = '#34362f';
          g.lineWidth = 2;
          g.strokeRect(-hw, -hd, hw * 2, hd * 2);
        });
      } else if (f.type === 'hedgerow') {
        if (atlas && f.hd > 0) {
          drawHedge(f, false);
          return;
        }
        rectFrame(f, 2, function (hw, hd) {
          g.fillStyle = '#243a26';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
        });
        var q = xy(f.x, f.z),
          c = Math.cos(f.a || 0),
          s = Math.sin(f.a || 0);
        for (var u = -f.hw; u < f.hw; u += 0.8) {
          for (var n = 0; n < 2; n++) {
            var lz = (rnd() * 2 - 1) * f.hd * 0.8,
              lx = u + rnd() * 0.8;
            var X = q[0] + (lx * c - lz * s) * scale,
              Y = q[1] - (lx * s + lz * c) * scale;
            var lr = (0.5 + rnd() * 0.7) * scale;
            oval(
              X,
              Y,
              lr,
              lr * 0.85,
              ['#3d5a35', '#4f6c3c', '#31492c', '#667a47'][(u * 7 + n) & 3 || 0],
              rnd() * 6
            );
          }
        }
      } else if (f.type === 'bwall') {
        rectFrame(f, 2, function (hw, hd) {
          if (masonry(g, f, hw, hd)) return;
          g.fillStyle = '#6b5547';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          g.fillStyle = '#b39f8a';
          g.fillRect(-hw, -hd, hw * 2, hd * 0.8);
          g.strokeStyle = '#2b2018';
          g.lineWidth = 2;
          g.strokeRect(-hw, -hd, hw * 2, hd * 2);
        });
      } else if (f.type === 'sill') {
        rectFrame(f, 1, function (hw, hd) {
          if (paintedWalls && glazed(g, f, hw, hd)) return;
          g.fillStyle = '#a99f8a';
          g.fillRect(-hw, -hd, hw * 2, hd * 2);
          g.strokeStyle = '#6f8ea3';
          g.lineWidth = Math.max(1, 0.18 * scale);
          g.beginPath();
          g.moveTo(-hw + 2, 0);
          g.lineTo(hw - 2, 0);
          g.stroke();
        });
      }
    }
    var roundProps = [];
    for (var k = 0; k < features.length; k++) {
      var f = features[k];
      if (!overlaps(f) || (isGroundFeature(f) ? !GROUND : !OVER)) continue;
      reseed(k * 7919 + 13);
      var p = xy(f.x, f.z),
        r = (f.r || f.w) * scale;
      if (f.hw != null) {
        if (f.type === 'floor') drawRect(f);
        continue;
      }
      if (f.regional != null && regions) {
        g.save();
        var key = 'region' + f.regional;
        if (!silhouettes[key]) {
          var shadow = document.createElement('canvas');
          shadow.width = shadow.height = 144;
          var shade = shadow.getContext('2d');
          regional(shade, f.regional, 0, 0, 144, 144);
          shade.globalCompositeOperation = 'source-in';
          shade.fillStyle = '#101a16';
          shade.fillRect(0, 0, 144, 144);
          silhouettes[key] = shadow;
        }
        var offset = scale * Math.min(1.6, f.h / 5);
        g.globalAlpha = 0.34;
        g.translate(p[0] + cast[0] * offset, p[1] + cast[1] * offset);
        if (f.regional !== 3) g.rotate(f.x * 3.41 + f.z);
        g.drawImage(silhouettes[key], -r, -r, 2 * r, 2 * r);
        g.restore();
        g.save();
        g.translate(p[0], p[1]);
        if (f.regional !== 3) g.rotate(f.x * 3.41 + f.z);
        regional(g, f.regional, -r, -r, 2 * r, 2 * r);
        g.restore();
        continue;
      }
      // Draw round silhouettes over the shared shadow pass.
      if (
        climate &&
        (f.skin === 24 || (climate.shadowArt && (f.skin === 17 || f.skin === 27))) &&
        climate.portReady()
      ) {
        roundProps.push(f);
        continue;
      }
      if (f.skin != null && climate && climate.prop(g, f.skin, p[0] - r, p[1] - r, r * 2, r * 2)) continue;
      if (atlas && f.type === 'hedge') {
        var crown = chooseCrown(f, rnd),
          reach = r * 1.09;
        if (!stampOnly)
          foliageShadow(g, crown, p[0] - reach + cast[0] * scale, p[1] - reach + cast[1] * scale, reach * 2);
        stamp(g, crown, p[0] - reach, p[1] - reach, reach * 2, reach * 2);
        continue;
      }
      if (
        atlas &&
        (f.type === 'crater' ||
          f.type === 'foxhole' ||
          (f.type === 'wall' && ((f.h || 1) < 1 || paintedWalls)))
      ) {
        if (debris && f.type === 'wall' && scale >= 4) scatter(p, r);
        var isPit = f.type === 'foxhole',
          radius = f.type === 'wall' ? r * 1.1 : pitRadius(r);
        // A standing pile (1 m and more) casts its shadow as the procedural one did.
        if (!stampOnly && f.type === 'wall' && (f.h || 1) >= 1) {
          var fall = Math.min(2, f.h) * scale;
          foliageShadow(
            g,
            'rubble',
            p[0] - radius + cast[0] * fall,
            p[1] - radius + cast[1] * fall,
            radius * 2
          );
        }
        stamp(
          g,
          isPit ? 'pit' : f.type === 'wall' ? 'rubble' : 'crater',
          p[0] - radius,
          p[1] - radius,
          radius * 2,
          radius * 2
        );
        continue;
      }
      if (f.type === 'trench') {
        var q = xy(f.x2, f.z2),
          dx = q[0] - p[0],
          dy = q[1] - p[1];
        var len = Math.hypot(dx, dy),
          nx = -dy / len,
          ny = dx / len;
        if (atlas && len > 0) {
          // Fit complete repeats between the original endpoints. Mirror alternate
          // strips to join matching texels even on diagonal segments.
          var { span, repeats } = trenchLayout(len, r, scale);
          var pitch = len / repeats;
          stamp(g, 'crater', p[0] - span / 2, p[1] - span / 2, span, span);
          stamp(g, 'crater', q[0] - span / 2, q[1] - span / 2, span, span);
          g.save();
          g.translate(p[0], p[1]);
          g.rotate(Math.atan2(dy, dx));
          for (var strip = 0; strip < repeats; strip++) {
            g.save();
            g.translate((strip + (strip % 2)) * pitch, 0);
            if (strip % 2) g.scale(-1, 1);
            stamp(g, 'trench', 0, -span / 2, pitch + stripOverlap * scale, span);
            g.restore();
          }
          g.restore();
          continue;
        }
        stroke(p, q, r * 2 + 7 * scale, '#6e6248');
        stroke(p, q, r * 2 + 3 * scale, '#998365');
        stroke(p, q, r * 2, '#292a20');
        // The floor is most of the trench: a 0.5 m shadowed wall each side.
        stroke(p, q, Math.max(1, r * 2 - 1 * scale), '#494130');
        // Duckboards sit on the floor; revetments follow the banks, not across the opening.
        for (var d = 1; d < len; d += 2.2 * scale) {
          var x = p[0] + (dx * d) / len,
            y = p[1] + (dy * d) / len;
          stroke(
            [x - nx * r * 0.48, y - ny * r * 0.48],
            [x + nx * r * 0.48, y + ny * r * 0.48],
            scale,
            '#786a50'
          );
        }
        for (var side = -1; side <= 1; side += 2) {
          stroke(
            [p[0] + nx * r * side, p[1] + ny * r * side],
            [q[0] + nx * r * side, q[1] + ny * r * side],
            1.2 * scale,
            '#b09a70'
          );
          /* The parapet: sandbags the size of sandbags (about 0.75 by
             0.4 m), laid in three staggered courses along the bank, each
             with its own shading. They were 5 m pillows. */
          var ang = Math.atan2(dy, dx),
            BAG = 0.78 * scale;
          for (var course = 0; course < 3; course++) {
            var out = r + (0.55 + course * 0.62) * scale,
              stagger = course % 2 ? BAG / 2 : 0;
            for (var d = stagger; d < len; d += BAG) {
              var x = p[0] + (dx * d) / len + nx * out * side,
                y = p[1] + (dy * d) / len + ny * out * side,
                rot = ang + (rnd() - 0.5) * 0.18,
                shade = ['#9b8961', '#a39169', '#928057', '#a8966c'][Math.floor(rnd() * 4)];
              oval(x + 0.18 * scale, y + 0.18 * scale, 0.4 * scale, 0.23 * scale, '#504632', rot);
              oval(x, y, 0.37 * scale, 0.2 * scale, shade, rot);
            }
          }
        }
      } else if (f.type === 'foxhole' || f.type === 'crater') {
        // Ejected dirt halo surrounds a shaded, physically enterable depression.
        for (var j = 0; j < 24; j++) {
          var a = rnd() * Math.PI * 2,
            rr = r * (1 + rnd() * 0.45);
          oval(
            p[0] + Math.cos(a) * rr,
            p[1] + Math.sin(a) * rr,
            scale * (0.4 + rnd()),
            scale * 0.55,
            '#776447',
            a
          );
        }
        oval(p[0], p[1], r + 1.3 * scale, r + 1.3 * scale, '#9a8159');
        var pit = g.createRadialGradient(p[0] - r * 0.25, p[1] - r * 0.3, r * 0.1, p[0], p[1], r);
        pit.addColorStop(0, '#22271f');
        pit.addColorStop(0.65, '#3e392b');
        pit.addColorStop(1, '#776246');
        oval(p[0], p[1], r, r, pit);
        oval(p[0] + r * 0.2, p[1] + r * 0.35, r * 0.48, r * 0.2, 'rgba(155,130,85,.25)');
      } else if (f.type === 'wall' && (f.h || 1) < 1) {
        // Rubble from shelled masonry: a low mound of broken stone and brick.
        oval(p[0] + 1.2 * scale, p[1] + 1.2 * scale, r * 1.05, r * 0.85, 'rgba(20,25,17,.28)');
        oval(p[0], p[1], r, r * 0.82, '#5e5a4c', rnd() * 3);
        for (var rb = 0; rb < 26; rb++) {
          var ra = rnd() * Math.PI * 2,
            rrd = Math.sqrt(rnd()) * r * 1.05,
            sz2 = (0.25 + rnd() * 0.45) * scale;
          oval(
            p[0] + Math.cos(ra) * rrd,
            p[1] + Math.sin(ra) * rrd * 0.85,
            sz2,
            sz2 * (0.6 + rnd() * 0.4),
            ['#8e8877', '#a39b85', '#7c6f5e', '#94604a', '#6f6a5c'][Math.floor(rnd() * 5)],
            rnd() * 3
          );
        }
      } else if (f.type === 'wall') {
        // Existing walls have circular footprints: draw a ruined stone pile,
        // never a thin decorative wall that misrepresents solid terrain.
        oval(p[0] + 2 * scale, p[1] + 2 * scale, r, r, 'rgba(20,25,17,.3)');
        oval(p[0], p[1], r, r, '#55564a');
        g.save();
        g.beginPath();
        g.arc(p[0], p[1], r, 0, Math.PI * 2);
        g.clip();
        for (var yy = -r; yy < r; yy += 2.4 * scale) {
          for (var xx = -r; xx < r; xx += 3.5 * scale) {
            var offset = (Math.round(yy / (2.4 * scale)) % 2) * 1.6 * scale;
            g.fillStyle = ['#97917b', '#7f806b', '#aaa18a'][Math.floor(rnd() * 3)];
            g.fillRect(p[0] + xx + offset, p[1] + yy, 3 * scale, 1.9 * scale);
          }
        }
        g.restore();
      } else {
        // Dense hedgerow crowns, not decorative trees with invisible trunks.
        oval(p[0] + 2 * scale, p[1] + 3 * scale, r, r, 'rgba(14,24,14,.35)');
        oval(p[0], p[1], r, r, '#283d29');
        g.save();
        g.beginPath();
        g.arc(p[0], p[1], r, 0, Math.PI * 2);
        g.clip();
        for (var j = 0; j < 60; j++) {
          var a = rnd() * Math.PI * 2,
            rr = Math.sqrt(rnd()) * r;
          var x = p[0] + Math.cos(a) * rr,
            y = p[1] + Math.sin(a) * rr;
          var leaf = (0.5 + rnd() * 1.5) * scale;
          oval(x + scale, y + scale, leaf, leaf, '#263b27');
          oval(x, y, leaf, leaf * 0.8, ['#526340', '#647449', '#3d5535', '#768052'][j % 4], a);
        }
        g.restore();
      }
    }
    // Solid rectangles last so they sit above the floors they enclose:
    // all their shadows first, as one path filled once (where two shadows
    // overlap the ground is no darker), then the walls themselves.
    if (!OVER) return;
    if (!stampOnly) {
      g.beginPath();
      for (const item of roundProps) roundShadow(item);
      for (var m0 = 0; m0 < features.length; m0++) {
        var fs = features[m0];
        if (
          fs.type === 'breach' ||
          fs.hw == null ||
          fs.type === 'floor' ||
          fs.kind === 'nest' ||
          !overlaps(fs)
        )
          continue;
        if (atlas && fs.type === 'hedgerow' && fs.hd > 0) {
          reseed(m0 * 7919 + 13);
          drawHedge(fs, true);
        } else if ((fs.skin == null && !fs.parked && !fs.bench) || !propShadow(g, fs, xy(fs.x, fs.z), scale))
          rectShadow(fs);
      }
      g.fillStyle = 'rgba(14,20,12,.34)';
      g.fill('nonzero');
    }
    for (const item of roundProps) {
      const [x, y] = xy(item.x, item.z),
        radius = item.r * scale;
      climate.prop(g, item.skin, x - radius, y - radius, 2 * radius, 2 * radius);
    }
    for (var m = 0; m < features.length; m++) {
      var fm = features[m];
      if (
        fm.type === 'breach' ||
        fm.hw == null ||
        fm.type === 'floor' ||
        fm.type === 'building' ||
        fm.kind === 'nest' || // drawn by the game, with its gun (nests.js)
        !overlaps(fm)
      )
        continue;
      reseed(m * 7919 + 13);
      drawRect(fm);
    }
  }

  /* The whole map in one cached canvas (the 500 m arena page, and the
     lab's low-resolution backdrop under tiles that are still painting). */
  function painter() {
    var cache, key;
    return function (ctx, viewXy, viewScale, features, size, ratio, roads, scenery) {
      var k = ratio || 1,
        scale = viewScale * k;
      var nextKey =
        scale +
        ':' +
        size +
        ':' +
        features.length +
        ':' +
        !!atlas +
        ':' +
        !!ground +
        ':' +
        !!village +
        ':' +
        !!wheat;
      if (nextKey !== key) {
        cache = document.createElement('canvas');
        cache.width = cache.height = Math.ceil(size * scale);
        paintRegion(
          cache.getContext('2d'),
          function (x, z) {
            return [x * scale, (size - z) * scale];
          },
          scale,
          { x0: 0, x1: size, z0: 0, z1: size },
          features,
          roads,
          cache.width,
          cache.height,
          undefined,
          scenery
        );
        key = nextKey;
      }
      if (k === 1) ctx.drawImage(cache, 0, 0);
      else ctx.drawImage(cache, 0, 0, cache.width / k, cache.height / k);
    };
  }

  /* Tiles for a camera. Each tile is 512 px at a power-of-two resolution
     near the screen's (device px per metre), so the ground is sharp at every
     zoom and only what is on screen is ever painted. A low-resolution
     picture of the whole map sits underneath while new tiles paint (at most
     two per frame, so panning never stalls). */
  function tiles(features, size, roads, scenery) {
    var TILE = 512,
      DAMAGE_BLEED = 18, // m: a collapsed roof's shadow, and the next tile's edge, reach this far past it
      CELL = 32, // m: the grain of damage invalidation
      PATCH_MS = 3, // ms of overview repainting a draw may spend (one cell at least, four at most)
      dirty = new Map(),
      evictRects = [], // the squares whose cached tiles go at the next draw
      stats = { evicted: 0, patches: 0, overviewBuilds: 0, invalidations: 0 },
      // Tiles of both layers together: 112, or 64 on a touch screen (Ivan 2026-12-20, #1077); ?tileKeep=N.
      MAX = (function () {
        var q = typeof location !== 'undefined' && /[?&]tileKeep=(\d+)(&|$)/.exec(location.search);
        if (q) return Math.max(16, +q[1]);
        return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 64 : 112;
      })(),
      cache = new Map(),
      overviews = {},
      paintedAtlas = atlas,
      paintedGround = ground,
      paintedVillage = village,
      paintedRegions = regions,
      paintedSand = climate && climate.sandReady(),
      paintedPort = climate && climate.portReady(),
      paintedMaterials = climate && climate.materialRevision(),
      paintedTown = climate && climate.townReady(),
      paintedSurface = climate && climate.surfaceReady(),
      paintedWheat = wheat,
      overviewScale = Math.min(2, 2048 / size);
    function getOverview(layer) {
      if (overviews[layer]) return overviews[layer];
      var overview = (overviews[layer] = document.createElement('canvas'));
      stats.overviewBuilds++;
      overview.width = overview.height = Math.ceil(size * overviewScale);
      paintRegion(
        overview.getContext('2d'),
        function (x, z) {
          return [x * overviewScale, (size - z) * overviewScale];
        },
        overviewScale,
        { x0: 0, x1: size, z0: 0, z1: size },
        features,
        roads,
        overview.width,
        overview.height,
        layer,
        scenery
      );
      return overview;
    }
    function paintTile(L, tx, tz, layer) {
      var T = TILE / L,
        c = document.createElement('canvas');
      c.width = c.height = TILE;
      var ox = tx * T,
        top = (tz + 1) * T;
      paintRegion(
        c.getContext('2d'),
        function (x, z) {
          return [(x - ox) * L, (top - z) * L];
        },
        L,
        { x0: ox, x1: ox + T, z0: top - T, z1: top },
        features,
        roads,
        TILE,
        TILE,
        layer,
        scenery
      );
      return c;
    }
    /* view: {x0: world x at the left edge, z1: world z at the top edge,
       ppm: CSS px per metre, w, h: CSS px, dpr}. ctx is in CSS px.
       layer: 'ground' or 'over' (see paintRegion); both if omitted, in
       that order. Ground marks (blood, scorch) are drawn between them. */
    function draw(ctx, view, layer) {
      if (
        paintedAtlas !== atlas ||
        paintedGround !== ground ||
        paintedVillage !== village ||
        paintedRegions !== regions ||
        paintedSand !== (climate && climate.sandReady()) ||
        paintedPort !== (climate && climate.portReady()) ||
        paintedMaterials !== (climate && climate.materialRevision()) ||
        paintedTown !== (climate && climate.townReady()) ||
        paintedSurface !== (climate && climate.surfaceReady()) ||
        paintedWheat !== wheat
      ) {
        cache.forEach(dropCanvas);
        for (var ol in overviews) dropCanvas(overviews[ol]);
        cache.clear();
        overviews = {};
        paintedAtlas = atlas;
        paintedGround = ground;
        paintedVillage = village;
        paintedRegions = regions;
        paintedSand = climate && climate.sandReady();
        paintedPort = climate && climate.portReady();
        paintedMaterials = climate && climate.materialRevision();
        paintedTown = climate && climate.townReady();
        paintedSurface = climate && climate.surfaceReady();
        paintedWheat = wheat;
      }
      if (dirty.size || evictRects.length) flush();
      if (!layer) {
        draw(ctx, view, 'ground');
        draw(ctx, view, 'over');
        return;
      }
      var ppm = view.ppm,
        dev = ppm * (view.dpr || 1),
        L = Math.pow(2, Math.round(Math.log(Math.max(0.25, Math.min(64, dev))) / Math.LN2)),
        T = TILE / L,
        x1 = view.x0 + view.w / ppm,
        z0 = view.z1 - view.h / ppm;
      if (layer === 'ground') {
        ctx.fillStyle = '#26301f';
        ctx.fillRect(0, 0, view.w, view.h);
      }
      // Backdrop: the whole-map picture, cropped to the view.
      var ov = getOverview(layer),
        s = overviewScale,
        sx = Math.max(0, view.x0),
        sz = Math.min(size, view.z1),
        ex = Math.min(size, x1),
        ez = Math.max(0, z0);
      if (ex > sx && sz > ez)
        ctx.drawImage(
          ov,
          sx * s,
          (size - sz) * s,
          (ex - sx) * s,
          (sz - ez) * s,
          (sx - view.x0) * ppm,
          (view.z1 - sz) * ppm,
          (ex - sx) * ppm,
          (sz - ez) * ppm
        );
      if (dev <= s * 1.2) return; // the backdrop is already sharp enough
      var budget = 2, // new tiles painted per frame: panning never stalls a frame
        n = Math.ceil(size / T);
      for (var tz = Math.max(0, Math.floor(z0 / T)); tz <= Math.min(n - 1, Math.floor(view.z1 / T)); tz++)
        for (var tx = Math.max(0, Math.floor(view.x0 / T)); tx <= Math.min(n - 1, Math.floor(x1 / T)); tx++) {
          var key = layer + ':' + L + ':' + tx + ':' + tz,
            c = cache.get(key);
          if (!c && budget > 0) {
            budget--;
            c = paintTile(L, tx, tz, layer);
            cache.set(key, c);
            if (cache.size > MAX) {
              var gone = cache.keys().next().value;
              dropCanvas(cache.get(gone));
              cache.delete(gone);
            }
          } else if (c) {
            cache.delete(key); // refresh its place in the LRU order
            cache.set(key, c);
          }
          if (!c) continue;
          // Clip to the map so tiles past its edge show nothing.
          var wx0 = tx * T,
            wz1 = (tz + 1) * T,
            cw = Math.min(T, size - wx0),
            srcY = Math.max(0, wz1 - size) * L;
          /* Ground tiles overlap their neighbours by half a pixel so no
             seam shows; the transparent layer is placed exactly (overlapping
             there doubled the shadows along every seam). */
          var bleed = layer === 'ground' ? 0.25 : 0;
          ctx.drawImage(
            c,
            0,
            srcY,
            cw * L,
            Math.min(TILE - srcY, (Math.min(wz1, size) - (wz1 - T)) * L),
            (wx0 - view.x0) * ppm - bleed,
            (view.z1 - Math.min(wz1, size)) * ppm - bleed,
            cw * ppm + 2 * bleed,
            (Math.min(wz1, size) - (wz1 - T)) * ppm + 2 * bleed
          );
        }
    }
    /* Damage (#1083 review, risk 1). A hit never throws the map away. invalidate marks the 32 m cells of the map that
       the damaged thing can have changed (its footprint and DAMAGE_BLEED round it): a set, so any number of hits in a
       frame is at most the map's 256 cells and repeats cost nothing. The next draw lets go of the cached tiles that
       touch the newly marked cells, at every resolution (cheap: they repaint at two a frame, as when panning), and
       repaints marked cells of each whole-map overview in place, a few ms of them a draw (clipped, the same painter: 64 px
       square at the overview's 2 px a metre), so a burst of impacts is a trickle of tiny paints, never a full-map repaint, and the
       stale picture shows under a tile only until its cell's turn. */
    function invalidate(f) {
      var r = Math.hypot(f.hw || f.r || 0, f.hd || 0) + DAMAGE_BLEED,
        n = Math.ceil(size / CELL) - 1;
      stats.invalidations++;
      var q = { x0: f.x - r, x1: f.x + r, z0: f.z - r, z1: f.z + r },
        merged = false;
      for (var i = 0; i < evictRects.length && !merged; i++) {
        var p = evictRects[i];
        if (q.x0 <= p.x1 && q.x1 >= p.x0 && q.z0 <= p.z1 && q.z1 >= p.z0) {
          p.x0 = Math.min(p.x0, q.x0);
          p.x1 = Math.max(p.x1, q.x1);
          p.z0 = Math.min(p.z0, q.z0);
          p.z1 = Math.max(p.z1, q.z1);
          merged = true;
        }
      }
      if (!merged) evictRects.push(q);
      for (
        var cx = Math.max(0, Math.floor((f.x - r) / CELL));
        cx <= Math.min(n, Math.floor((f.x + r) / CELL));
        cx++
      )
        for (
          var cz = Math.max(0, Math.floor((f.z - r) / CELL));
          cz <= Math.min(n, Math.floor((f.z + r) / CELL));
          cz++
        )
          if (!dirty.has(cx + ',' + cz)) dirty.set(cx + ',' + cz, { cx: cx, cz: cz });
    }
    function flush() {
      if (evictRects.length) {
        var rects = evictRects;
        evictRects = [];
        cache.forEach(function (tile, key) {
          var parts = key.split(':').map(Number),
            span = TILE / parts[1],
            x = parts[2],
            z = parts[3];
          for (var k = 0; k < rects.length; k++) {
            var c = rects[k];
            if ((x + 1) * span < c.x0 || x * span > c.x1 || (z + 1) * span < c.z0 || z * span > c.z1)
              continue;
            dropCanvas(tile);
            cache.delete(key);
            stats.evicted++;
            return;
          }
        });
      }
      var t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      for (var n = 0; n < 4 && dirty.size; n++) {
        var first = dirty.entries().next().value;
        dirty.delete(first[0]);
        var cell = first[1],
          rect = {
            x0: cell.cx * CELL,
            x1: (cell.cx + 1) * CELL,
            z0: cell.cz * CELL,
            z1: (cell.cz + 1) * CELL
          };
        for (var layer in overviews) patchOverview(layer, rect);
        if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0 > PATCH_MS) break;
      }
    }
    function patchOverview(layer, r) {
      var ov = overviews[layer],
        s = overviewScale;
      if (!ov) return;
      var px0 = Math.max(0, Math.floor(r.x0 * s)),
        px1 = Math.min(ov.width, Math.ceil(r.x1 * s)),
        py0 = Math.max(0, Math.floor((size - r.z1) * s)),
        py1 = Math.min(ov.height, Math.ceil((size - r.z0) * s));
      if (px1 <= px0 || py1 <= py0) return;
      var g = ov.getContext('2d');
      g.save();
      g.beginPath();
      g.rect(px0, py0, px1 - px0, py1 - py0);
      g.clip();
      g.clearRect(px0, py0, px1 - px0, py1 - py0);
      paintRegion(
        g,
        function (x, z) {
          return [x * s, (size - z) * s];
        },
        s,
        { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 },
        features,
        roads,
        ov.width,
        ov.height,
        layer,
        scenery
      );
      g.restore();
      stats.patches++;
    }
    return {
      draw,
      invalidate,
      stats: function () {
        return Object.assign({ cached: cache.size, pending: dirty.size }, stats);
      }
    };
  }

  // Move the outer crown over its anchored trunk and shadow.
  var copses = new WeakMap(),
    species = new WeakMap();
  /* The sway's numbers for one crown (the game's breeze shader mirrors the motion: tools/defold/fx/breeze.vp):
     its leaf clusters (none on a regional crown), the wind and the clusters' colours. */
  function crownSway(f) {
    var winter = climate.options.season === 'winter',
      fall = climate.options.season === 'autumn';
    return {
      leaves: f.regional != null && regions ? 0 : climate.mobile ? 4 : 17,
      wind: climate.options.weather === 'storm' ? 1.8 : 1,
      dark: '#112310',
      light: winter ? '#ffffff' : fall ? '#fbc471' : '#d0d67e'
    };
  }
  // The crown's picture (its regional or species sprite, or prop 23) moved by (shift, lift) px.
  function crownPicture(g, f, p, s, shift, lift) {
    var span = f.r * 1.09 * s;
    g.globalAlpha = 0.84;
    if (f.regional != null && regions) {
      g.save();
      g.translate(p[0] + shift, p[1] + lift);
      g.rotate(f.x * 3.41 + f.z);
      regional(g, f.regional, -f.r * s, -f.r * s, 2 * f.r * s, 2 * f.r * s);
      g.restore();
      return;
    }
    if (f.skin === 23)
      climate.prop(g, 23, p[0] - f.r * s + shift, p[1] - f.r * s + lift, 2 * f.r * s, 2 * f.r * s);
    else if (species.has(f))
      stamp(g, species.get(f), p[0] - span + shift, p[1] - span + lift, span * 2, span * 2);
  }
  // The crowns in view (hedges), as breeze culls them.
  function crownsInView(view, terrain, visit) {
    var list = copses.get(terrain.features);
    if (!list || list.count !== terrain.features.length) {
      list = terrain.features.filter(function (f) {
        return f.type === 'hedge';
      });
      list.count = terrain.features.length;
      copses.set(terrain.features, list);
    }
    var s = view.ppm;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.type !== 'hedge') continue;
      if (
        f.x + f.r < view.x0 ||
        f.z - f.r > view.z1 ||
        f.x - f.r > view.x0 + view.w / s ||
        f.z + f.r < view.z1 - view.h / s
      )
        continue;
      visit(f);
    }
  }
  /* pick (the game's fx.js, optional): a crown is drawn only if pick(f) is true; the game sways the others
     itself (crownRest once, then its shader). */
  function breeze(g, xy, view, terrain, time, pick) {
    if (!atlas || !climate || view.ppm < (climate.mobile ? 11 : 6)) return;
    var s = view.ppm;
    g.save();
    crownsInView(view, terrain, function (f) {
      if (pick && !pick(f)) return;
      var sw = crownSway(f),
        wind = sw.wind;
      var p = xy(f.x, f.z);
      var gust = time * 2.2 - f.x * 0.41 - f.z * 0.17;
      var shift = s * Math.min(0.18, f.r * 0.05) * wind * Math.sin(gust);
      var lift = shift * 0.32 + 0.025 * s * Math.cos(1.9 * gust);
      crownPicture(g, f, p, s, shift, lift);
      for (var k = 0; k < sw.leaves; k++) {
        var a = k * 2.4 + f.x,
          r = (0.27 + 0.046 * (k % 10)) * f.r;
        var tilt = Math.sin(gust + 0.49 * r + Math.sin(a)) * wind;
        var x = p[0] + s * (Math.cos(a) * r + tilt * 0.13);
        var y = p[1] + s * (Math.sin(a) * r + tilt * 0.045);
        g.globalAlpha = 0.095 + 0.036 * tilt;
        g.fillStyle = k % 3 === 0 ? sw.dark : sw.light;
        g.beginPath();
        for (var j = 0; j < 6; j++) {
          var lx = x + s * Math.cos(3.8 * j) * 0.17;
          var ly = y + s * Math.sin(3.8 * j) * 0.17;
          g.moveTo(lx, ly);
          g.ellipse(lx, ly, 0.13 * s, 0.055 * s, a + 0.6 * tilt, 0, Math.PI * 2);
        }
        g.fill();
      }
    });
    g.restore();
  }
  // One crown's picture at rest (no shift, no lift, no leaves), for the game to keep and sway.
  function crownRest(g, xy, view, f) {
    if (!atlas || !climate) return;
    g.save();
    crownPicture(g, f, xy(f.x, f.z), view.ppm, 0, 0);
    g.restore();
  }

  return {
    wreckage,
    breeze: breeze,
    prepareCrowns,
    crownRest: crownRest,
    crownSway: crownSway,
    drawCrops: drawCrops,
    worldStamps: worldStamps,
    buildingTops,
    plainRoof,
    cropMask: cropMask,
    cropRuns,
    get regionPending() {
      return regionPending;
    },
    get furnished() {
      return !!regions;
    },
    roof: roof,
    masonry: masonry,
    painter: painter,
    tiles: tiles,
    shadowFootprint: shadowFootprint,
    paintRegion: paintRegion,
    // Release the roof and scar bitmaps at the end of a battle.
    release: function (terrain) {
      if (!terrain) return;
      for (const f of terrain.features || []) if (f.type === 'building') releaseRoof(f);
      const layer = terrain.damage && scarLayers.get(terrain.damage);
      if (layer) {
        for (const cell of layer.cells.values()) dropCanvas(cell.c);
        layer.cells.clear();
        scarLayers.delete(terrain.damage);
      }
    },
    // Checks only: the roof budget's clock.
    roofClock: function (fn) {
      roofNow = fn;
      roofWindow = { at: -1e9, n: 0 };
    },
    stats: function (terrain) {
      const layer = terrain && terrain.damage && scarLayers.get(terrain.damage);
      return {
        roofs: Object.assign({}, roofStats),
        scarCells: layer ? layer.cells.size : 0,
        scarsBaked: layer ? layer.baked : 0
      };
    }
  };
});
