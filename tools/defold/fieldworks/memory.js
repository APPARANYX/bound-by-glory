// Preview only. Estimate allocated WebGL 2D texture storage on the game canvas.
// No readbacks or GPU synchronization. This is not process RAM or residency.
(function () {
  if (new URLSearchParams(location.search).get('mem') !== '1') return;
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
  function draw() {
    const heap =
      (typeof Module !== 'undefined' && Module.HEAPU8) || (typeof HEAPU8 !== 'undefined' && HEAPU8);
    const textures = tracking ? mib(live) + '  peak ' + mib(peak) + (partial ? ' *' : '') : 'unavailable';
    card.textContent =
      'MEM  MiB   ·   estimates\nTextures ' +
      textures +
      '\n' +
      (detail || 'Loading battle…') +
      '\nWASM capacity ' +
      (heap ? mib(heap.buffer.byteLength) : 'n/a');
  }
  window.braidMemory = (bytes, budget, tiles, limit, luaKB, actorBytes, tileBytes) => {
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
    const bound = new Map();
    let storage = new WeakMap(),
      unit = gl.TEXTURE0;
    function hook(name, after) {
      const original = gl[name];
      if (!original) return;
      gl[name] = function (...args) {
        const result = original.apply(this, args);
        try {
          after(...args);
        } catch (_) {
          partial = true;
        }
        return result;
      };
    }
    function resize(tex, level, bytes, replace = false) {
      if (!tex || !Number.isFinite(bytes) || bytes < 0) {
        partial = true;
        return;
      }
      let levels = storage.get(tex);
      if (!levels) {
        levels = new Map();
        storage.set(tex, levels);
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
    const base = new WeakMap();
    hook('activeTexture', u => {
      unit = u;
    });
    hook('bindTexture', (target, tex) => {
      if (target === gl.TEXTURE_2D) bound.set(unit, tex);
    });
    hook('texImage2D', function (target, level, format, w, h, border, sourceFormat, type) {
      if (target !== gl.TEXTURE_2D) return;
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
    hook('compressedTexImage2D', (target, level, format, w, h, border, data, offset, length) => {
      if (target === gl.TEXTURE_2D)
        resize(
          bound.get(unit),
          level,
          typeof data === 'number' ? data : length || data.byteLength - (offset || 0)
        );
    });
    hook('deleteTexture', tex => {
      const old = storage.get(tex);
      if (old) for (const bytes of old.values()) live -= bytes;
      storage.delete(tex);
      base.delete(tex);
      for (const [key, current] of bound) if (current === tex) bound.delete(key);
    });
    canvas.addEventListener('webglcontextlost', () => {
      bound.clear();
      storage = new WeakMap();
      live = 0;
      tracking = false;
      unit = gl.TEXTURE0;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      tracking = true;
    });
    tracking = true;
  }
  const get = canvas.getContext;
  canvas.getContext = function (...args) {
    const gl = get.apply(this, args);
    if (gl && gl.texImage2D) {
      canvas.getContext = get;
      try {
        track(gl);
      } catch (_) {
        partial = true;
      }
    }
    return gl;
  };
  addEventListener('pagehide', event => {
    if (!event.persisted) clearInterval(timer);
  });
})();
