/* Map-only authoring preview; no live simulation or browser QA launcher. */
(function () {
  'use strict';
  const H = BraidHinterland,
    Painter = BraidHinterlandPaint;
  const shared = new URLSearchParams(location.search).get('sharedExplorerView') === '1';
  let renderer,
    host,
    generation = 0,
    nativeSurface = false;
  let S = H.SIZE;
  const el = id => document.getElementById(id),
    canvas = el('map'),
    ctx = canvas.getContext('2d', { alpha: shared });
  const mobile = innerWidth <= 780 || matchMedia('(pointer: coarse)').matches;
  function discard(surface) {
    if (surface) surface.width = surface.height = 1;
  }
  const makeCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    if (mobile) c.getContext('2d', { willReadFrequently: true });
    return c;
  };
  const assets = {},
    allSheets = Object.keys(Painter.sheetFrames),
    extraSheets = ['normandy-blocks', 'camp', 'trucks'];
  let keys = allSheets.filter(k => !extraSheets.includes(k));
  // Never decode the truck or fieldworks sheets for a civilian landscape.
  // Keep the old map usable until all art for the next one is available.
  async function loadExtras(next) {
    const requested = allSheets.filter(k => {
      if (k === 'normandy-blocks') return !!next.blocks;
      if (k === 'camp') return !!next.camps?.length;
      if (k === 'trucks') return next.camps?.some(c => c.base);
      return true;
    });
    for (const k of requested) {
      if (!extraSheets.includes(k) || assets[k]) continue;
      msg('Loading ' + k + '…');
      assets[k] = await new Promise((resolve, reject) => {
        const image = new Image();
        const fail = () => {
          clearTimeout(timer);
          reject(new Error('Could not load ' + k + '. Please retry.'));
        };
        const timer = setTimeout(fail, 20000);
        image.onload = () => {
          clearTimeout(timer);
          if (Painter.validSheet(k, image)) resolve(image);
          else fail();
        };
        image.onerror = fail;
        image.src = globalThis.HinterlandArtSources?.[k] || BraidScenery.sheetUrl(k);
      });
    }
    return requested;
  }
  function retainSheets(list) {
    keys = list;
    for (const k of extraSheets) if (!keys.includes(k)) delete assets[k];
  }
  const state = { x: S / 2, y: S / 2, scale: 0.2, width: 1, height: 1, labels: true, selected: null };
  const storage = 'bbg.hinterland.preview.v4',
    priorStorage = 'bbg.hinterland.preview.v3',
    legacy = 'bbg.hinterland.preview.v2';
  let lastSaved = null,
    savedDraft = false,
    saveWarning = '',
    busy = true;
  function lockControls(value) {
    busy = value;
    for (const id of [
      'generate',
      'apply',
      'random',
      'import',
      'move',
      'rename',
      'keepMap',
      ...Object.keys(H.choices)
    ])
      el(id).disabled = value;
  }
  lockControls(true);
  let map,
    overview,
    rawOverview,
    windArt,
    frame = 0,
    timer = 0,
    ratio = 1,
    placing = false,
    dirty = false,
    protectedDraft = false,
    presentedMap = null,
    deferredSave = null,
    ready = false;
  let lastRender = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let motionEnabled = !reducedMotion.matches,
    motionFrame = 0,
    scene = null,
    detailCanvas = null,
    lastMotionTime = -Infinity;
  function stopMotion() {
    generation++;
    if (nativeSurface) {
      nativeSurface = false;
      document.documentElement.dataset.surface = 'pending';
      el('surface').textContent = 'Updating terrain…';
    }
    if (motionFrame) cancelAnimationFrame(motionFrame);
    motionFrame = 0;
    scene = null;
    lastMotionTime = -Infinity;
  }
  function composeScene(time) {
    if (!scene) return;
    const { view, motion } = scene;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (nativeSurface) ctx.clearRect(0, 0, canvas.width, canvas.height);
    else ctx.drawImage(detailCanvas, 0, 0);
    if (motion) Painter.paintMotion(ctx, map, view, windArt, motion, time);
    Painter.atmosphere(ctx, map, view, time);
    Painter.overlay(ctx, map, state);
  }
  function animationTick(now) {
    motionFrame = 0;
    if (!scene || !ready || document.hidden || !motionEnabled) return;
    if (now - lastMotionTime >= 33) {
      try {
        composeScene(now / 1000);
      } catch (e) {
        recoverDetail(e);
        return;
      }
      lastMotionTime = now;
    }
    motionFrame = requestAnimationFrame(animationTick);
  }
  function updateMotionButton() {
    const control = el('motion');
    control.textContent = motionEnabled ? 'Motion on' : 'Motion off';
    control.setAttribute('aria-pressed', String(motionEnabled));
  }
  function showRiver() {
    if (!map?.waterways?.length) return;
    const bridge = map.bridges.find(
      b => b.kind === 'stone' && b.x > 300 && b.y > 300 && b.x < S - 300 && b.y < S - 300
    );
    const c = bridge
      ? [bridge.x, bridge.y]
      : map.waterways[0].points[Math.floor(map.waterways[0].points.length / 2)];
    state.x = c[0];
    state.y = c[1];
    state.scale = Math.max(fitScale() * 5, 2.3 * ratio);
    limit();
    schedule();
  }

  function showVillage() {
    if (map?.blocks) return showExample(map.docks ? 'dock' : 'block');
    if (map?.scars) return showExample('crater');
    if (map?.coast) return showExample('coast');
    if (!map) return;
    const site =
      Painter.scenery(map)
        .sites.filter(s => s.kind === 'village')
        .sort((a, b) => b.buildings.length - a.buildings.length)[0] || Painter.scenery(map).sites[0];
    state.x = site.x;
    state.y = site.y;
    state.scale = Math.max(fitScale() * 5, 2.3 * ratio);
    limit();
    schedule();
  }
  function showLane() {
    if (!map?.lanes?.length) return;
    const lane = map.lanes.find(l => l.points.length >= 5) || map.lanes[0];
    const c = lane.points[Math.floor(lane.points.length / 2)];
    state.x = c[0];
    state.y = c[1];
    state.scale = Math.max(fitScale() * 5, 2.8 * ratio);
    limit();
    schedule();
  }
  // Browse the visible landscape, including relocated lots and clipped hedges.
  // This index holds references only and never becomes part of a saved map.
  const finder = el('sceneryType');
  let samples, example;
  function indexScenery() {
    const layout = Painter.scenery(map);
    const plots = layout.placed;
    samples = {
      base: (map.camps || []).filter(c => c.base),
      truck: (map.camps || [])
        .filter(c => c.base)
        .map(c => ({
          x: c.x + 26 * c.size * Math.cos(c.angle || 0),
          y: c.y + 26 * c.size * Math.sin(c.angle || 0)
        })),
      trench: (map.camps || [])
        .filter(c => c.trenches)
        .map(c => ({
          x: c.x + 47 * c.size * Math.sin(c.angle || 0),
          y: c.y - 47 * c.size * Math.cos(c.angle || 0)
        })),
      defenses: (map.camps || []).filter(c => c.defenses),
      coast: map.coast ? [0.3, 0.7, 0.5].map(f => ({ x: S * f, y: H.shorelineY(map, S * f) + 22 })) : [],
      block: (map.blocks || [])
        .filter(b => b.kind !== 'camp')
        .sort((a, b) => Math.hypot(a.x - S / 2, a.y - S / 2) - Math.hypot(b.x - S / 2, b.y - S / 2)),
      dock: map.docks || [],
      crater: map.scars || [],
      pond: map.ponds || [],
      tree: layout.sites.flatMap(s => s.orchard || []),
      garden: plots.filter(b => b.role === 'cottage' || b.role === 'garden'),
      house: plots,
      bridge: map.bridges || [],
      river: (map.waterways || []).filter(w => w.kind === 'river'),
      stream: (map.waterways || []).filter(w => w.kind === 'stream'),
      road: map.roads,
      lane: map.lanes || [],
      field: map.parcels.filter(f => f.kind !== 'wood'),
      ditch: layout.ditches,
      fence: layout.hedges.filter(h => h.kind === 'fence'),
      hedge: layout.hedges.filter(h => h.kind === 'hedge'),
      wall: layout.hedges.filter(h => h.kind === 'stone')
    };
    for (const item of layout.props) (samples[item.kind] ??= []).push(item);
    example = -1;
    const ids = Object.keys(samples).filter(k => samples[k].length);
    finder.innerHTML = ids
      .map(k => '<option value="' + k + '">' + BraidScenery.objects[k].label + '</option>')
      .join('');
    finder.value = ids[0];
  }
  function showExample(k) {
    if (!ready || !Object.hasOwn(samples, k) || !samples[k].length) return;
    if (finder.value !== k) example = -1;
    finder.value = k;
    example = (example + 1) % samples[k].length;
    const o = samples[k][example];
    const point =
      k === 'dock'
        ? [o.x, o.y - o.length * 0.36]
        : k === 'block'
          ? [o.x, o.y]
          : k === 'pond' || k === 'field'
            ? H.center(o.points)
            : o.points
              ? o.points[Math.floor(o.points.length / 2)]
              : [o.x, o.y];
    [state.x, state.y] = point;
    state.scale =
      (Object.hasOwn(BraidScenery.props, k)
        ? 8
        : {
            base: 2.35,
            defenses: 2.35,
            truck: 10,
            trench: 5,
            block: 1.3,
            coast: 1.6,
            dock: 1.7,
            crater: 2,
            garden: 8,
            tree: 8,
            house: 7,
            field: 2,
            pond: 3.5
          }[k] || 4) * ratio;
    if (innerWidth <= 780) el('sidebar').classList.remove('open');
    limit();
    schedule();
  }
  finder.addEventListener('change', () => {
    example = -1;
    showExample(finder.value);
  });
  el('nextScenery').addEventListener('click', () => showExample(finder.value));
  function showFields() {
    const ditches = map && Painter.scenery(map).ditches;
    if (!ditches?.length) return;
    const d = ditches.reduce((a, b) => (a.length >= b.length ? a : b));
    [state.x, state.y] = d.points[Math.floor(d.points.length / 2)];
    state.scale = Math.max(fitScale() * 5, 4 * ratio);
    limit();
    schedule();
  }
  const pointer = new Map();
  // A gesture remains multi-touch until its final pointer is gone, even if
  // that pointer never moved or another pointer was cancelled.
  let multiGesture = false;
  const msg = (s, show = true) => {
    el('status').textContent = s;
    el('status').hidden = !show;
  };
  const clamp = (n, l, h) => Math.max(l, Math.min(h, n));
  const fitScale = () => (Math.min(state.width, state.height) * 0.96) / S;
  const readout = s => {
    el('readout').style.color = saveWarning ? '#ffcf83' : '';
    el('readout').textContent =
      saveWarning || s + (protectedDraft ? '  ·  Temporary map — saved draft protected' : '');
  };
  function limit() {
    const mx = Math.min(S / 2, state.width / (2 * state.scale)),
      my = Math.min(S / 2, state.height / (2 * state.scale));
    state.x = clamp(state.x, mx, S - mx);
    state.y = clamp(state.y, my, S - my);
  }
  function setScale(s, px = state.width / 2, py = state.height / 2) {
    const a = worldAt(px, py),
      old = state.scale;
    state.scale = clamp(s, fitScale(), 8 * ratio);
    if (old !== state.scale) {
      state.x = a.x - (px - state.width / 2) / state.scale;
      state.y = a.y - (py - state.height / 2) / state.scale;
      limit();
      schedule();
    }
  }
  function worldAt(px, py) {
    return {
      x: state.x + (px - state.width / 2) / state.scale,
      y: state.y + (py - state.height / 2) / state.scale
    };
  }
  function position(e) {
    const b = canvas.getBoundingClientRect();
    return { x: (e.clientX - b.left) * ratio, y: (e.clientY - b.top) * ratio };
  }
  function fit() {
    state.x = S / 2;
    state.y = S / 2;
    state.scale = fitScale();
    schedule();
  }
  function scaleLabel() {
    const candidates = [10, 20, 50, 100, 200, 500, 1000, 2000];
    const val = candidates.reduce((a, b) =>
      Math.abs((a * state.scale) / ratio - 105) < Math.abs((b * state.scale) / ratio - 105) ? a : b
    );
    el('distance').textContent = val >= 1000 ? val / 1000 + ' km' : val + ' m';
    el('bar').style.width = (val * state.scale) / ratio + 'px';
  }
  const titles = {
    country: 'Countryside',
    city: 'Metropolitan city',
    port: 'Port',
    beach: 'Beach',
    wasteland: 'No man’s land',
    allies: 'Allies',
    axis: 'Axis',
    off: 'Off',
    both: 'Both',
    normandy: 'Normandy',
    ardennes: 'Ardennes',
    tuscany: 'Italy · Tuscany',
    polders: 'Netherlands · Polders',
    desert: 'North Africa · Oasis',
    normal: 'Standard'
  };
  const caption = v => titles[v] || v[0].toUpperCase() + v.slice(1);
  const sky = ['season', 'light', 'weather'];
  const picking = () => {
    const fallback = map?.options || H.settings();
    return H.settings(
      Object.fromEntries(
        Object.keys(H.choices).map(k => {
          const raw = el(k).value;
          return [k, raw === '' ? fallback[k] : ['size', 'count'].includes(k) ? Number(raw) : raw];
        })
      )
    );
  };
  function summary() {
    const o = H.settings(map.options);
    el('place').textContent =
      o.layout !== 'country'
        ? caption(o.layout) +
          ' · ' +
          ({ desert: 'Oasis', tuscany: 'Tuscany', polders: 'Polders' }[o.region] || caption(o.region))
        : o.region === 'normandy'
          ? 'Normandy Hinterland'
          : caption(o.region);
    el('conditions').textContent = [S / 1000 + ' × ' + S / 1000 + ' km', ...sky.map(k => caption(o[k]))].join(
      ' · '
    );
    const type = el('layout').value;
    const built = type === 'city' || type === 'port';
    for (const [key, hide, title] of [
      ['settlement', type === 'wasteland', built ? 'Block density' : 'Settlements'],
      ['woodland', type === 'wasteland', built ? 'Parks' : 'Woodland'],
      ['water', type === 'port', built ? 'River width' : 'Rivers and ponds']
    ]) {
      const label = el(key).parentElement;
      if (label) {
        label.hidden = hide;
        label.firstChild.nodeValue = title;
      }
    }
    el('pending').hidden = Object.keys(H.choices).every(k => sky.includes(k) || String(o[k]) === el(k).value);
  }
  function syncChoices() {
    const o = H.settings(map.options);
    for (const k of Object.keys(o)) el(k).value = String(o[k]);
    summary();
  }
  function checkSurface(g) {
    if (!g || g.isContextLost?.()) throw new Error('Drawing surface unavailable');
  }
  // Only retire the previous map once both terrain and seasonal art are ready.
  function seasonOverview(raw, opts) {
    let next = raw,
      trees;
    try {
      if (opts && (opts.season !== 'summer' || opts.region === 'desert')) {
        const n = raw.width;
        next = makeCanvas(n, n);
        const g = next.getContext('2d');
        checkSurface(g);
        g.drawImage(raw, 0, 0);
        Painter.seasonSurface(g, n, n, opts.season, opts.region);
        checkSurface(g);
      }
      trees = Painter.windSprites(assets, opts, makeCanvas);
    } catch (e) {
      if (next !== raw) discard(next);
      throw e;
    }
    if (overview !== rawOverview) discard(overview);
    if (rawOverview !== raw) discard(rawOverview);
    if (windArt && windArt !== assets) discard(windArt['terrain-normandy']);
    rawOverview = raw;
    overview = next;
    windArt = trees;
  }
  function drawOverview(next, n, direct) {
    const raw = makeCanvas(n, n);
    try {
      const g = raw.getContext('2d', { alpha: false });
      checkSurface(g);
      Painter.draw(
        g,
        next,
        {
          width: n,
          height: n,
          x: next.size / 2,
          y: next.size / 2,
          scale: n / next.size,
          overview: true,
          renderer,
          direct,
          labels: false,
          terrainOnly: true
        },
        assets,
        makeCanvas,
        DOMMatrix
      );
      checkSurface(g);
      seasonOverview(raw, next.options);
    } catch (e) {
      discard(raw);
      throw e;
    }
  }
  for (const [key, values] of Object.entries(H.choices)) {
    const control = el(key);
    control.innerHTML = values
      .map(v => {
        const text = key === 'size' ? v / 1000 + ' km' : key === 'count' ? v || 'Auto' : caption(v);
        return '<option value="' + v + '">' + text + '</option>';
      })
      .join('');
    control.addEventListener('change', async () => {
      if (!ready || busy) return;
      if (!sky.includes(key)) {
        summary();
        return;
      }
      if (map.version < 3) {
        readout('Generate a new landscape to use conditions with this older layout.');
        return;
      }
      // Preserve the layout identity and its cached scenery, even after marker edits.
      const previous = map.options || H.settings();
      const next = H.settings({ ...previous, [key]: control.value });
      if (key === 'season') {
        try {
          seasonOverview(rawOverview, next);
        } catch (e) {
          control.value = previous.season;
          readout('Kept the previous season. ' + e.message);
          return;
        }
      }
      stopMotion();
      map.options = next;
      map.version = Math.max(map.version, 4);
      summary();
      schedule();
      await save();
    });
  }
  // Crop before scaling so a street view never requests a map-sized blit.
  function blit(g) {
    const { width, height, x, y, scale } = state;
    const left = width / 2 - x * scale,
      top = height / 2 - y * scale;
    const extent = S * scale,
      k = overview.width / extent;
    const dx = Math.max(0, left),
      dy = Math.max(0, top);
    const w = Math.min(width, left + extent) - dx,
      h = Math.min(height, top + extent) - dy;
    if (w > 0 && h > 0) g.drawImage(overview, (dx - left) * k, (dy - top) * k, w * k, h * k, dx, dy, w, h);
  }
  function fast() {
    if (!map || !overview) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#171e19';
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    blit(ctx);
    Painter.atmosphere(ctx, map, state);
    Painter.overlay(ctx, map, state);
    scaleLabel();
  }
  function detail() {
    if (!map || !overview) return;
    const full = state.scale / fitScale() >= 1.65;
    const moving = motionEnabled && !document.hidden;
    const skyMoves = moving && map.options && !['clear', 'overcast'].includes(map.options.weather);
    if (!full && !skyMoves && !host) {
      fast();
      return;
    }
    const start = performance.now();
    stopMotion();
    // An opaque canvas may export RGB. Keep a transparent column outside
    // the visible crop so even an opaque landscape travels as RGBA.
    const width = state.width + (host ? 1 : 0);
    if (!detailCanvas) detailCanvas = makeCanvas(width, state.height);
    if (detailCanvas.width !== width) detailCanvas.width = width;
    if (detailCanvas.height !== state.height) detailCanvas.height = state.height;
    const view = { ...state, terrainOnly: true, direct: mobile };
    const motion = full && moving && map.waterways && state.scale >= 0.57 ? Painter.createMotion() : null;
    const base = detailCanvas.getContext('2d', { alpha: !!host });
    checkSurface(base);
    if (full) {
      Painter.draw(base, map, { ...view, motion, renderer }, assets, makeCanvas, DOMMatrix);
      if (map.options)
        Painter.seasonSurface(base, state.width, state.height, map.options.season, map.options.region);
    } else {
      base.setTransform(1, 0, 0, 1, 0, 0);
      base.fillStyle = '#171e19';
      base.fillRect(0, 0, state.width, state.height);
      blit(base);
    }
    checkSurface(base);
    scene = { view, motion };
    composeScene(moving ? performance.now() / 1000 : 0);
    if (host && renderer) {
      // One static viewport per settled camera, never a PNG per animation tick.
      const ticket = generation;
      const current = () => ticket === generation && !!scene;
      const done = ok => {
        if (!current()) return;
        nativeSurface = ok;
        document.documentElement.dataset.surface = ok ? 'defold' : 'fallback';
        el('surface').textContent = ok
          ? 'Defold · Drag to pan · Pinch to zoom'
          : 'Preview fallback · Pan to retry';
        composeScene(moving ? performance.now() / 1000 : 0);
        if (ok) {
          presentedMap = map;
          if (deferredSave === map) {
            deferredSave = null;
            save();
          }
        }
      };
      try {
        base.setTransform(1, 0, 0, 1, 0, 0);
        base.clearRect(view.width, 0, 1, view.height);
        detailCanvas.toBlob(blob => {
          if (!current()) return;
          if (!blob) return done(false);
          host.explorerTile(
            window,
            blob,
            canvas.getBoundingClientRect(),
            current,
            done,
            view.width,
            view.height
          );
        });
      } catch {
        done(false);
      }
    }
    if (skyMoves || (motion && (motion.trees.length || motion.water.length || motion.ripples.length)))
      motionFrame = requestAnimationFrame(animationTick);
    lastRender = Math.round(performance.now() - start);
    scaleLabel();
  }
  function dropDetail() {
    stopMotion();
    discard(detailCanvas);
    detailCanvas = null;
  }
  function recoverDetail(error) {
    dropDetail();
    fast();
    readout('Showing overview. Pan or zoom to retry detail. ' + error.message);
  }
  canvas.addEventListener('contextrestored', () => {
    dropDetail();
    schedule();
  });
  function schedule() {
    if (!ready) return;
    stopMotion();
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        fast();
      });
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!ready || pointer.size) return;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      try {
        detail();
      } catch (e) {
        dropDetail();
        try {
          detail();
        } catch (err) {
          recoverDetail(err);
        }
      }
    }, 150);
  }
  let lastWidth, lastHeight;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const prior = fitScale();
    let next = Math.min(mobile ? 1.25 : 1.5, window.devicePixelRatio || 1);
    if (shared) next = Math.min(next, (host ? 2047 : 2048) / rect.width, 2048 / rect.height);
    if (lastWidth === rect.width && lastHeight === rect.height && next === ratio) return;
    lastWidth = rect.width;
    lastHeight = rect.height;
    ratio = next;
    state.width = Math.max(1, Math.round(rect.width * ratio));
    state.height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== state.width) canvas.width = state.width;
    if (canvas.height !== state.height) canvas.height = state.height;
    state.scale = clamp((state.scale / Math.max(prior, 0.00001)) * fitScale(), fitScale(), 8 * ratio);
    limit();
    schedule();
  }
  new ResizeObserver(resize).observe(el('mapArea'));
  // Compare against the exact bytes we opened, inside a cross-tab lock
  // where available. Never resolve a conflict by silently taking the last writer.
  function save(explicit = false) {
    if (protectedDraft && !explicit) return false;
    if (host && presentedMap !== map) {
      if (!explicit) deferredSave = map;
      return false;
    }
    const source = map,
      bytes = JSON.stringify(H.snapshot(source));
    const fail = () => {
      saveWarning = 'Storage unavailable. Export a copy to keep your edits.';
      readout('');
      return false;
    };
    const write = () => {
      if (map !== source || (protectedDraft && !explicit)) return false;
      try {
        const actual = localStorage.getItem(storage);
        if (actual !== lastSaved) {
          protectedDraft = true;
          if (actual !== null) savedDraft = true;
          lastSaved = actual;
          saveWarning =
            'Another tab changed the draft. Export this copy or choose Keep map to replace the saved draft.';
          refresh();
          return false;
        }
        localStorage.setItem(storage, bytes);
        lastSaved = bytes;
        savedDraft = true;
        saveWarning = '';
        protectedDraft = false;
        refresh();
        return true;
      } catch {
        return fail();
      }
    };
    try {
      const locks = globalThis.navigator?.locks;
      return locks ? locks.request(storage, write).catch(fail) : write();
    } catch {
      return fail();
    }
  }
  function approveReplacement() {
    if (busy) return false;
    // A failed first render leaves no current map. Allow the recovery controls
    // to make a fresh temporary map, but keep any bytes that were already
    // saved protected until the user explicitly chooses Keep map.
    if (!map) {
      protectedDraft = savedDraft;
      return true;
    }
    if (!ready) return false;
    if (protectedDraft)
      return confirm('Replace the saved draft and discard any unsaved edits in this temporary map?');
    return !dirty || confirm('Replace the current landscape and its marker edits?');
  }
  el('keepMap').addEventListener('click', async () => {
    if (host && presentedMap !== map) {
      readout('Wait for the Defold view or export a copy. Your saved draft is unchanged.');
      return;
    }
    if (
      !ready ||
      !protectedDraft ||
      !confirm('Replace the saved draft with this temporary map and its edits?')
    )
      return;
    lockControls(true);
    try {
      if (await save(true)) readout('Saved seed ' + map.seed + ' and its marker edits.');
    } finally {
      lockControls(false);
    }
  });
  function refresh() {
    el('keepMap').hidden = !protectedDraft;
    const stats = el('stats');
    stats.replaceChildren();
    const rows = [
      [(S / 1000) ** 2 + ' km²', 'Map area · v' + map.version],
      [map.parcels.length.toLocaleString(), 'Field parcels'],
      [map.settlements.length + map.farms.length, 'Settlements & farms'],
      [map.markers.length, 'Map markers']
    ];
    if (map.blocks) rows.splice(1, 2, [map.blocks.length, 'City blocks'], [map.roads.length, 'Streets']);
    if (map.scars) rows[2] = [map.scars.length, 'Craters'];
    if (map.camps?.length)
      rows.push(
        [map.spawns.length, 'Spawn bases'],
        [map.camps.filter(c => c.trenches).length, 'Trench sites']
      );
    if (map.docks) rows.push([map.docks.length, 'Piers']);
    if (map.waterways?.length)
      rows.push([map.waterways.length, 'Waterways'], [map.bridges.length, 'Bridges']);
    for (const [v, k] of rows) {
      const box = document.createElement('div');
      box.className = 'stat';
      const b = document.createElement('b');
      b.textContent = v;
      const s = document.createElement('span');
      s.textContent = k;
      box.append(b, s);
      stats.append(box);
    }
    const list = el('markers');
    list.replaceChildren();
    for (const m of map.markers) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = state.selected === m.id ? 'active' : '';
      const tag = document.createElement('span'),
        name = document.createElement('span');
      tag.className = 'marker-id';
      tag.textContent = m.id;
      name.textContent = m.name;
      b.append(tag, name);
      b.addEventListener('click', () => focus(m.id));
      list.append(b);
    }
    const m = map.markers.find(m => m.id === state.selected);
    el('editor').classList.toggle('open', !!m);
    if (m) el('markerName').value = m.name;
    el('move').textContent = placing ? 'Cancel move' : 'Move marker';
    const artCount = keys.filter(k => assets[k]).length;
    readout(
      'Seed ' +
        map.seed +
        '  ·  ' +
        artCount +
        '/' +
        keys.length +
        ' campaign sheets loaded  ·  Map-only preview'
    );
  }
  function focus(id, zoom = true) {
    const m = map.markers.find(m => m.id === id);
    if (!m) return;
    state.selected = id;
    state.labels = true;
    el('labels').setAttribute('aria-pressed', 'true');
    if (zoom) {
      state.x = m.x;
      state.y = m.y;
      state.scale = Math.max(fitScale() * 4.8, 1.0 * ratio);
      limit();
      if (innerWidth <= 780) el('sidebar').classList.remove('open');
    }
    refresh();
    schedule();
  }
  async function prepare(next, { persist = true, protect = false } = {}) {
    ready = false;
    pointer.clear();
    multiGesture = false;
    canvas.classList.remove('drag');
    stopMotion();
    clearTimeout(timer);
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    lockControls(true);
    msg('Drawing the new landscape…');
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 10)));
    try {
      const requested = await loadExtras(next);
      if (shared && !renderer) {
        try {
          renderer = await openExplorerView(mobile);
          document.documentElement.dataset.sceneView = renderer.revision;
          el('surface').textContent = host ? 'Preparing Defold…' : 'Shared terrain · Standalone preview';
        } catch (error) {
          console.warn('Explorer terrain fallback', error.message);
          el('surface').textContent = 'Preview fallback · Generate to retry';
        }
      }
      const start = performance.now();
      dropDetail();
      const n = mobile ? 768 : Math.min(1440, Math.round(next.size * 1.08));
      try {
        drawOverview(next, n, mobile);
      } catch (error) {
        console.warn('Retrying terrain at lower resolution', error);
        await new Promise(resolve => requestAnimationFrame(resolve));
        drawOverview(next, 512, true);
      }
      const ms = Math.round(performance.now() - start);
      retainSheets(requested);
      map = next;
      S = map.size;
      syncChoices();
      saveWarning = '';
      state.selected = null;
      placing = false;
      canvas.classList.remove('place');
      el('seed').value = map.seed;
      state.x = state.y = S / 2;
      state.scale = fitScale();
      el('riverView').disabled = !map.waterways?.length;
      el('riverView').hidden = !!map.docks;
      el('villageView').textContent = map.docks
        ? 'Docks'
        : map.blocks
          ? 'District'
          : map.coast
            ? 'Beach'
            : map.scars
              ? 'Crater'
              : 'Village';
      el('baseView').hidden = !map.camps?.length;
      el('baseView').textContent = map.spawns?.length ? 'HQ' : 'Works';
      el('laneView').hidden = !!map.blocks;
      el('fieldView').hidden = !!map.blocks || !!map.scars;
      el('laneView').disabled = !map.lanes?.length;
      indexScenery();
      el('fieldView').disabled = !Painter.scenery(map).ditches?.length;
      ready = true;
      dirty = !!next.edited;
      protectedDraft = protect;
      deferredSave = presentedMap = null;
      refresh();
      fast();
      if (persist) await save();
      if (host || (motionEnabled && map.options?.weather !== 'clear')) schedule();
      readout(
        'Seed ' +
          map.seed +
          '  ·  ' +
          ms.toLocaleString() +
          ' ms preview render  ·  ' +
          keys.filter(k => assets[k]).length +
          '/' +
          keys.length +
          ' art sheets'
      );
      msg('', false);
    } catch (e) {
      retainSheets(keys);
      ready = !!map;
      if (ready && map !== next) {
        msg('', false);
        syncChoices();
        el('seed').value = map.seed;
        schedule();
        readout('Could not draw the new map. Kept the current map. ' + e.message);
        return;
      }
      // There is no current map after a first-render failure. Keep an already
      // saved draft protected while leaving Generate/Random/Import available
      // as recovery paths.
      protectedDraft = savedDraft;
      msg('Could not draw the landscape: ' + e.message);
      console.error(e);
    } finally {
      lockControls(false);
    }
  }
  async function regenerate(seed) {
    if (busy || (map && !ready)) return;
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      readout('Choose a whole seed from 0 to 4294967295.');
      return;
    }
    if (!approveReplacement()) return;
    lockControls(true);
    try {
      msg('Generating seed ' + seed + '…');
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 10)));
      const o = picking();
      const temporary = !map && savedDraft;
      await prepare(H.create(seed, o), { persist: !temporary, protect: temporary });
      if (innerWidth <= 780 && ready) el('sidebar').classList.remove('open');
    } catch (e) {
      msg(e.message);
      lockControls(false);
    }
  }
  el('generate').addEventListener('click', () =>
    regenerate(String(el('seed').value).trim() ? Number(el('seed').value) : NaN)
  );
  el('apply').addEventListener('click', () => el('generate').click());
  el('seed').addEventListener('keydown', e => {
    if (e.key === 'Enter') el('generate').click();
  });
  el('random').addEventListener('click', () => regenerate(crypto.getRandomValues(new Uint32Array(1))[0]));
  el('fit').addEventListener('click', fit);
  el('riverView').addEventListener('click', showRiver);
  el('baseView').addEventListener('click', () =>
    showExample(samples.base.length ? 'base' : samples.trench.length ? 'trench' : 'defenses')
  );
  el('villageView').addEventListener('click', showVillage);
  el('laneView').addEventListener('click', showLane);
  el('fieldView').addEventListener('click', showFields);
  el('motion').addEventListener('click', () => {
    motionEnabled = !motionEnabled;
    updateMotionButton();
    schedule();
  });
  reducedMotion.addEventListener?.('change', e => {
    motionEnabled = !e.matches;
    updateMotionButton();
    schedule();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMotion();
    else schedule();
  });
  updateMotionButton();
  el('plus').addEventListener('click', () => setScale(state.scale * 1.5));
  el('minus').addEventListener('click', () => setScale(state.scale / 1.5));
  el('labels').addEventListener('click', () => {
    state.labels = !state.labels;
    el('labels').setAttribute('aria-pressed', String(state.labels));
    schedule();
  });
  el('drawer').addEventListener('click', () => el('sidebar').classList.toggle('open'));
  el('mobileClose').addEventListener('click', () => el('sidebar').classList.remove('open'));
  el('rename').addEventListener('click', () => {
    if (!ready || busy) return;
    const m = map.markers.find(m => m.id === state.selected),
      name = el('markerName').value.trim();
    if (m && name && name.length <= 50) {
      m.name = name;
      dirty = true;
      save();
      refresh();
      schedule();
    }
  });
  el('move').addEventListener('click', () => {
    if (!ready || busy) return;
    placing = !placing;
    canvas.classList.toggle('place', placing);
    refresh();
    if (placing && innerWidth <= 780) el('sidebar').classList.remove('open');
    if (placing) readout('Tap an open spot on the map to move the selected marker.');
  });
  el('export').addEventListener('click', () => {
    if (!map) return;
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(H.snapshot(map), null, 2)], { type: 'application/json' })
      ),
      a = document.createElement('a');
    a.href = url;
    a.download =
      'Hinterland-' +
      (map.version === 5 ? map.options.layout + '-' : '') +
      (map.options?.region || 'normandy') +
      '-' +
      S / 1000 +
      'km-' +
      map.seed +
      '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  el('legacy').addEventListener('click', async () => {
    if (!approveReplacement()) return;
    try {
      const old = H.restore(JSON.parse(localStorage.getItem(legacy)));
      await prepare(old, { persist: false, protect: true });
      readout('Older landscape opened. The original copy remains available.');
    } catch (e) {
      readout('Could not read the older landscape. ' + e.message);
    }
  });
  el('import').addEventListener('click', () => el('file').click());
  el('file').addEventListener('change', async () => {
    const f = el('file').files[0];
    el('file').value = '';
    if (!f) return;
    if (f.size > 100000) {
      readout('Landscape saves must be under 100 KB.');
      return;
    }
    if (busy || (map && !ready)) return;
    try {
      const data = await f.text();
      if (!approveReplacement()) return;
      const temporary = !map && savedDraft;
      await prepare(H.restore(JSON.parse(data)), { persist: !temporary, protect: temporary });
    } catch (e) {
      readout('Import failed: ' + e.message);
    }
  });
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const p = position(e);
      setScale(state.scale * Math.exp(-e.deltaY * 0.0018), p.x, p.y);
    },
    { passive: false }
  );
  canvas.addEventListener('pointerdown', e => {
    if (!ready) return;
    // A touch can end while the main thread is painting the landscape.
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (error) {
      if (error.name === 'InvalidStateError' || error.name === 'NotFoundError') return;
      throw error;
    }
    const p = position(e);
    if (!pointer.size) multiGesture = false;
    pointer.set(e.pointerId, { ...p, startX: p.x, startY: p.y, moved: false });
    if (pointer.size > 1) multiGesture = true;
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', e => {
    const prior = pointer.get(e.pointerId);
    if (!prior) return;
    const p = position(e),
      dx = p.x - prior.x,
      dy = p.y - prior.y;
    if (pointer.size === 2) {
      const other = [...pointer.entries()].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(prior.x - other.x, prior.y - other.y),
        now = Math.hypot(p.x - other.x, p.y - other.y);
      if (before > 6) setScale((state.scale * now) / before, (p.x + other.x) / 2, (p.y + other.y) / 2);
    } else if (pointer.size === 1 && !placing) {
      state.x -= dx / state.scale;
      state.y -= dy / state.scale;
      limit();
      schedule();
    }
    pointer.set(e.pointerId, {
      ...prior,
      ...p,
      moved: prior.moved || Math.hypot(p.x - prior.startX, p.y - prior.startY) >= 7 * ratio
    });
  });
  function release(e, cancelled = false) {
    const p = pointer.get(e.pointerId);
    if (!p) return; // e.g. lost capture after an already handled pointerup
    const tap = pointer.size === 1 && !multiGesture && !cancelled && !p.moved;
    pointer.delete(e.pointerId);
    if (!pointer.size) {
      multiGesture = false;
      canvas.classList.remove('drag');
    }
    if (tap) {
      const end = position(e);
      if (Math.hypot(end.x - p.startX, end.y - p.startY) >= 7 * ratio) {
        schedule();
        return;
      }
      const q = worldAt(end.x, end.y);
      if (placing && !busy) {
        const m = map.markers.find(m => m.id === state.selected);
        if (m && q.x >= 0 && q.x <= S && q.y >= 0 && q.y <= S) {
          m.x = Math.round(q.x * 10) / 10;
          m.y = Math.round(q.y * 10) / 10;
          placing = false;
          dirty = true;
          canvas.classList.remove('place');
          save();
          refresh();
        }
      } else if (state.labels) {
        const m = map.markers.find(m => Math.hypot(m.x - q.x, m.y - q.y) * state.scale < 15 * ratio);
        if (m) focus(m.id, false);
      }
    }
    schedule();
  }
  canvas.addEventListener('pointerup', e => release(e));
  canvas.addEventListener('pointercancel', e => release(e, true));
  canvas.addEventListener('lostpointercapture', e => release(e, true));
  canvas.addEventListener('keydown', e => {
    if (e.key === 'f' || e.key === 'F') fit();
    else if (e.key === '+' || e.key === '=') setScale(state.scale * 1.5);
    else if (e.key === '-') setScale(state.scale / 1.5);
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      state.x += ((e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) * 120) / state.scale;
      state.y += ((e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0) * 120) / state.scale;
      limit();
      schedule();
    }
  });
  async function start() {
    if (shared && window.parent && window.parent !== window) {
      try {
        if (window.parent.braidMenu?.explorerTile) {
          host = window.parent.braidMenu;
          el('exitExplorer').hidden = false;
          el('exitExplorer').addEventListener('click', () => host.closeExplorer());
        }
      } catch {} // A standalone, cross-origin embed has no engine.
    }
    resize();
    // The packaged HTML uses the project's existing terrain sheets; the
    // portable preview can supply the same bytes as local data URLs.
    await Promise.all(
      keys.map(
        k =>
          new Promise(resolve => {
            const image = new Image();
            image.onload = () => {
              if (Painter.validSheet(k, image)) assets[k] = image;
              else console.error('Invalid campaign sheet dimensions: ' + k);
              resolve();
            };
            image.onerror = resolve;
            image.src = (globalThis.HinterlandArtSources || {})[k] || BraidScenery.sheetUrl(k);
          })
      )
    );
    let saved, draft;
    const query = new URLSearchParams(location.search),
      requested = query.get('seed'),
      seed = requested === null ? null : requested.trim() ? Number(requested) : NaN;
    // The query selects a view, not permission to replace an existing save.
    // Always read the saved draft, including through a matching seed link.
    try {
      el('legacy').hidden = !localStorage.getItem(legacy);
      saved = localStorage.getItem(storage);
      lastSaved = saved;
      if (!saved) saved = localStorage.getItem(priorStorage);
      if (saved) {
        savedDraft = true;
        draft = H.restore(JSON.parse(saved));
      }
    } catch {}
    try {
      if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)) {
        await prepare(draft || H.create(), { persist: false, protect: !!saved && !draft });
        readout('Invalid seed in link. Showing the saved or default landscape.');
        return;
      }
      const match = draft && (seed === null || seed === draft.seed);
      const input = match ? { ...draft.options } : {};
      let geometry = false,
        changed = false;
      for (const key of Object.keys(H.choices)) {
        if (!query.has(key)) continue;
        const raw = query.get(key);
        const val = ['size', 'count'].includes(key) && raw.trim() ? Number(raw) : raw;
        if (!H.choices[key].includes(val)) {
          await prepare(draft || H.create(), { persist: false, protect: !!saved && !draft });
          readout('Invalid ' + key + ' in link. Using saved or default settings.');
          return;
        }
        if ((input[key] ?? H.settings()[key]) !== val) {
          changed = true;
          if (!sky.includes(key)) geometry = true;
        }
        input[key] = val;
      }
      if (match && !geometry && (!changed || draft.version >= 3)) {
        if (changed) {
          draft.options = H.settings(input);
          draft.version = Math.max(draft.version, 4);
        }
        await prepare(draft, { persist: false, protect: changed });
      } else {
        const protect = !!saved;
        await prepare(H.create(seed ?? draft?.seed ?? 107, input), { persist: !protect, protect });
      }
      const initial = query.get('view') || globalThis.HinterlandInitialView;
      if (ready && initial === 'river' && map.docks) showExample('dock');
      else if (ready && initial === 'river') showRiver();
      else if (ready && initial === 'village') showVillage();
      else if (ready && initial === 'lane') showLane();
      else if (ready && initial === 'fields') showFields();
      else if (ready && initial) showExample(initial);
    } catch (e) {
      msg(e.message);
    }
  }
  start();
})();
