// Preview only. Estimate allocated WebGL 2 and WebGPU 2D texture storage on the game canvas.
// No readbacks or GPU synchronization. This is not process RAM or residency.
(function () {
  const options = new URLSearchParams(location.search);
  if (options.get('mem') !== '1' || options.get('graphicsStats') === '0') return;
  const canvas = document.getElementById('canvas');
  const card = document.createElement('div');
  card.id = 'braid-memory';
  card.style.cssText =
    'position:fixed;z-index:9999;left:max(8px,env(safe-area-inset-left));top:calc(env(safe-area-inset-top) + 14%);background:rgba(8,14,12,.91);border-left:2px solid #f0c86e;color:#f3eed5;padding:6px 9px;white-space:pre;font:600 clamp(11px,3.1vw,14px)/1.38 ui-monospace,monospace;pointer-events:none';
  document.body.appendChild(card);
  const mib = n => (n / 1048576).toFixed(1);
  let live = 0,
    peak = 0,
    partial = false,
    tracking = false,
    luaPeak = 0,
    detail = '';
  // Lifetime estimates since context acquisition / device configuration.
  // No claim about swapchain images, driver residency or asynchronous frees.
  let backend = null,
    generation = 0,
    handles = 0,
    losses = 0,
    recoveries = 0,
    resumes = 0,
    pending = 0,
    sequence = 0,
    lost = false,
    recovering = false,
    metrics = {},
    uploads = 0;
  const available = () => tracking && !partial;
  window.braidMemorySnapshot = () => ({
    backend,
    generation,
    losses,
    recoveries,
    resumes,
    uploads: tracking ? uploads : null,
    state: lost ? 'lost' : pending ? 'awaiting-draw' : tracking ? 'active' : 'unavailable',
    knownBytes: tracking ? live : null,
    knownPeakBytes: tracking ? peak : null,
    partial,
    handles: available() ? handles : null,
    liveBytes: available() ? live : null,
    peakBytes: available() ? peak : null,
    residentTiles: null,
    pendingBytes: null,
    queueDepth: null,
    ...metrics
  });
  function reset() {
    handles = live = peak = luaPeak = uploads = 0;
    detail = '';
    metrics = {};
    partial = false;
  }
  function lose() {
    if (lost) return;
    reset();
    tracking = false;
    lost = true;
    pending = 0;
    losses++;
    draw();
  }
  function start(name) {
    reset();
    generation++;
    backend = name;
    tracking = true;
    if (lost) {
      recovering = true;
      pending = ++sequence;
    }
    lost = false;
    draw();
  }
  // Only an acknowledgement from the render script completes a recovery.
  window.braidMemoryRecovering = () => recovering;
  window.braidMemoryPoll = () => (lost ? -1 : pending);
  window.braidMemoryDraw = id => {
    if (!pending || pending !== id || lost) return;
    if (recovering) recoveries++;
    else resumes++;
    pending = 0;
    recovering = false;
    draw();
  };
  function resume() {
    if (!tracking || lost || !window.braidGraphics) return;
    if (!pending) pending = ++sequence;
    if (typeof CUSTOM_PARAMETERS !== 'undefined') CUSTOM_PARAMETERS.resize_window_callback?.();
  }
  document.addEventListener?.('visibilitychange', () => {
    if (!document.hidden) resume();
  });
  addEventListener('pageshow', event => {
    if (event.persisted) resume();
  });
  addEventListener('orientationchange', resume);
  function draw() {
    const heap =
      (typeof Module !== 'undefined' && Module.HEAPU8) || (typeof HEAPU8 !== 'undefined' && HEAPU8);
    const textures = available() ? mib(live) + '  peak ' + mib(peak) : 'unavailable';
    card.textContent =
      'MEM  MiB · estimates · ' +
      (backend || 'waiting') +
      '\nTextures ' +
      textures +
      '\n' +
      (detail || 'Loading battle…') +
      '\nWASM capacity ' +
      (heap ? mib(heap.buffer.byteLength) : 'n/a') +
      '\nRetiring ' +
      (metrics.pendingBytes == null ? 'n/a' : mib(metrics.pendingBytes)) +
      '  Queue ' +
      (metrics.queueDepth ?? 'n/a') +
      '\nLoss ' +
      losses +
      '  Redraw ' +
      recoveries +
      '  ' +
      window.braidMemorySnapshot().state +
      (lost ? ' · waiting for engine' : '');
  }
  window.braidMemory = (bytes, budget, tiles, limit, luaKB, actorBytes, tileBytes, deferred, depth) => {
    if (!tracking) return;
    metrics = {
      residentTiles: tiles,
      tileLimit: limit,
      actorBytes,
      tileBytes,
      cacheBytes: bytes,
      cacheLimit: budget,
      pendingBytes: deferred >= 0 ? deferred : null,
      queueDepth: depth ?? null
    };
    luaPeak = Math.max(luaPeak, luaKB);
    detail =
      'Actors (RGBA) ' +
      mib(bytes) +
      '/' +
      Math.round(budget / 1048576) +
      '  Tiles ' +
      tiles +
      '/' +
      limit +
      '\nPayload MiB: actors ' +
      mib(actorBytes) +
      '  tiles ' +
      mib(tileBytes) +
      '\nLua ' +
      mib(luaKB * 1024) +
      '  peak ' +
      mib(luaPeak * 1024);
    draw();
  };
  draw();
  const timer = setInterval(draw, 1000);
  function track(gl) {
    start('webgl2');
    const bound = new Map();
    const owners = new WeakMap();
    hook(
      'createTexture',
      tex => {
        if (tex) owners.set(tex, generation);
      },
      true
    );
    let storage = new WeakMap(),
      unit = gl.TEXTURE0;
    function hook(name, after, resultOnly = false) {
      const original = gl[name];
      if (!original) return;
      const wrapped = function (...args) {
        const result = original.apply(this, args);
        try {
          if (tracking) {
            if (resultOnly) after(result);
            else after(...args);
          }
        } catch (_) {
          partial = true;
        }
        return result;
      };
      gl[name] = wrapped;
      if (gl[name] !== wrapped) partial = true;
    }
    function resize(tex, level, bytes, replace = false) {
      if (!tex) return;
      if (!Number.isFinite(bytes) || bytes < 0) {
        partial = true;
        return;
      }
      let levels = storage.get(tex);
      if (!levels) {
        levels = new Map();
        storage.set(tex, levels);
        handles++;
      }
      if (replace) {
        for (const n of levels.values()) live -= n;
        levels.clear();
      }
      live += bytes - (levels.get(level) || 0);
      levels.set(level, bytes);
      peak = Math.max(peak, live);
    }
    function bpp(format) {
      switch (format) {
        case gl.ALPHA:
        case gl.LUMINANCE:
        case gl.R8:
        case gl.RED:
          return 1;
        case gl.LUMINANCE_ALPHA:
        case gl.RG8:
        case gl.RG:
        case gl.R16F:
        case gl.RGBA4:
        case gl.RGB565:
        case gl.RGB5_A1:
        case gl.DEPTH_COMPONENT16:
          return 2;
        case gl.RGB:
        case gl.RGB8:
        case gl.SRGB8:
          return 3;
        case gl.RGBA:
        case gl.RGBA8:
        case gl.SRGB8_ALPHA8:
        case gl.DEPTH24_STENCIL8:
        case gl.RG16F:
        case gl.R32F:
          return 4;
        case gl.RGBA16F:
        case gl.RG32F:
          return 8;
        case gl.RGBA32F:
          return 16;
        default:
          partial = true;
          return 4;
      }
    }
    function levels(w, h, count, stride) {
      let bytes = 0;
      for (let i = 0; i < count; i++) {
        bytes += w * h * stride;
        w = Math.max(1, Math.floor(w / 2));
        h = Math.max(1, Math.floor(h / 2));
      }
      return bytes;
    }
    let base = new WeakMap();
    hook('activeTexture', u => {
      unit = u;
    });
    hook('bindTexture', (target, tex) => {
      if (target !== gl.TEXTURE_2D) return;
      if (tex && owners.has(tex) && owners.get(tex) !== generation) {
        bound.delete(unit);
        return;
      }
      if (tex) owners.set(tex, generation);
      bound.set(unit, tex);
    });
    hook('texImage2D', function (target, level, format, w, h, border, sourceFormat, type) {
      if (target !== gl.TEXTURE_2D) return;
      uploads++;
      if (arguments.length === 6) {
        type = h;
        w = border.width;
        h = border.height;
      }
      let stride = bpp(format);
      if (
        type === gl.UNSIGNED_SHORT_5_6_5 ||
        type === gl.UNSIGNED_SHORT_4_4_4_4 ||
        type === gl.UNSIGNED_SHORT_5_5_5_1
      )
        stride = 2;
      else if (format === gl.RGBA || format === gl.RGB)
        stride *= type === gl.FLOAT ? 4 : type === gl.HALF_FLOAT ? 2 : 1;
      const tex = bound.get(unit);
      resize(tex, level, w * h * stride);
      if (level === 0 && tex) base.set(tex, [w, h, stride]);
    });
    hook('texStorage2D', (target, n, format, w, h) => {
      if (target !== gl.TEXTURE_2D) return;
      const tex = bound.get(unit);
      resize(tex, 0, levels(w, h, n, bpp(format)), true);
      base.delete(tex);
    });
    hook('generateMipmap', target => {
      if (target !== gl.TEXTURE_2D) return;
      const tex = bound.get(unit),
        info = base.get(tex);
      if (!info) return;
      let [w, h, stride] = info;
      for (let i = 1; w > 1 || h > 1; i++) {
        w = Math.max(1, Math.floor(w / 2));
        h = Math.max(1, Math.floor(h / 2));
        resize(tex, i, w * h * stride);
      }
    });
    hook('texSubImage2D', () => uploads++);
    hook('compressedTexSubImage2D', () => uploads++);
    hook('compressedTexImage2D', (target, level, format, w, h, border, data, offset, length) => {
      if (target === gl.TEXTURE_2D) {
        uploads++;
        resize(
          bound.get(unit),
          level,
          typeof data === 'number' ? data : length || data.byteLength - (offset || 0)
        );
      }
    });
    hook('deleteTexture', tex => {
      const old = storage.get(tex);
      if (old) for (const bytes of old.values()) live -= bytes;
      if (old) handles--;
      storage.delete(tex);
      base.delete(tex);
      for (const [key, current] of bound) if (current === tex) bound.delete(key);
    });
    canvas.addEventListener('webglcontextlost', event => {
      event?.preventDefault?.();
      bound.clear();
      storage = new WeakMap();
      base = new WeakMap();
      unit = gl.TEXTURE0;
      lose();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (lost) start('webgl2');
    });
  }
  function bytesFor(t) {
    const format = t.format;
    const astc = /^astc-(\d+)x(\d+)-unorm(?:-srgb)?$/.exec(format);
    const stride = astc
      ? 16
      : /^(rgba8|bgra8|rg16|r32|depth32float$|rgb10a2|rg11b10)/.test(format)
        ? 4
        : /^(rgba16|rg32)/.test(format)
          ? 8
          : /^rgba32/.test(format)
            ? 16
            : /^(r16|rg8|depth16)/.test(format)
              ? 2
              : /^r8/.test(format)
                ? 1
                : null;
    if (!stride || t.dimension === '3d') return null;
    let total = 0,
      w = t.width,
      h = t.height;
    for (let level = 0; level < (t.mipLevelCount || 1); level++) {
      total += Math.ceil(w / (astc ? +astc[1] : 1)) * Math.ceil(h / (astc ? +astc[2] : 1)) * stride;
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    return total * (t.depthOrArrayLayers || 1) * (t.sampleCount || 1);
  }
  function gpu(surface) {
    let active;
    const configure = surface.configure;
    surface.configure = function (config) {
      const result = configure.apply(this, arguments);
      const device = config.device;
      if (active === device) return result;
      if (active) lose();
      active = device;
      start('webgpu');
      const epoch = generation;
      const current = () => tracking && generation === epoch;
      try {
        device.lost.then(() => {
          if (current()) lose();
        });
        const create = device.createTexture;
        const wrapper = function (...args) {
          const texture = create.apply(this, args);
          if (!current()) return texture;
          try {
            const size = bytesFor(texture);
            if (!Number.isSafeInteger(size) || size <= 0) {
              partial = true;
              draw();
              return texture;
            }
            const destroy = texture.destroy;
            let disposed = false;
            const release = function (...args) {
              const out = destroy.apply(this, args);
              if (!disposed && current()) {
                live -= size;
                handles--;
              }
              disposed = true;
              return out;
            };
            texture.destroy = release;
            if (texture.destroy !== release) partial = true;
            handles++;
            live += size;
            peak = Math.max(peak, live);
          } catch {
            partial = true;
          }
          return texture;
        };
        device.createTexture = wrapper;
        if (device.createTexture !== wrapper) partial = true;
        const q = device.queue;
        if (q?.writeTexture) {
          const write = q.writeTexture;
          const wrappedWrite = function (...args) {
            const out = write.apply(this, args);
            if (current()) uploads++;
            return out;
          };
          q.writeTexture = wrappedWrite;
          if (q.writeTexture !== wrappedWrite) uploads = null;
        } else uploads = null;
      } catch {
        partial = true;
      }
      return result;
    };
  }
  const get = canvas.getContext;
  const seen = new WeakSet();
  canvas.getContext = function (...args) {
    const surface = get.apply(this, args);
    if (surface && !seen.has(surface)) {
      seen.add(surface);
      try {
        if (args[0] === 'webgpu') gpu(surface);
        else if (args[0] === 'webgl2' && surface.texImage2D) track(surface);
      } catch {
        partial = true;
      }
    }
    return surface;
  };
  addEventListener('pagehide', event => {
    if (!event.persisted) clearInterval(timer);
  });
})();
