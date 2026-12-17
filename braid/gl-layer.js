/* WebGL layer for the lab view (?webgl=1, off by default; ?webgl=0 or no flag draws everything with Canvas2D
 * as before). Ivan 2026-12-17: explore a port from Canvas2D to WebGL with KTX2 textures, Pixi as the
 * renderer. First slice: the ground tiles and the living men are drawn by Pixi on a canvas under the lab's own;
 * what lies between them (scenery, marks, orders, effects, shadows, the dead) is drawn by Canvas2D into one
 * band canvas that Pixi shows between the two; everything after the men (fog shade, house tops, weather, the
 * cone, hit feel, HUD) stays on the lab's canvas on top. The baked rifleman sheets load as KTX2 (ETC1S,
 * transcoded to ASTC on iPhone) when a .ktx2 sits beside the .webp; any other image or canvas becomes a plain
 * texture. Presentation only: nothing here reads or writes the battle.
 *
 * The painters are not rewritten. A recording context (record) takes the Canvas2D calls the tile and figure
 * code makes (transforms, globalAlpha, drawImage, fillRect) and turns each drawImage into a Pixi sprite with
 * the same matrix; any other call (paths, text) goes to a Canvas2D fallback with the same transform, so
 * nothing is lost, only drawn on the 2D side.
 *
 * BraidGL.stats() is for Kit: draw and frame times (both flag states), texture bytes, KTX2 loads, sprites. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidGL = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var search = (typeof location !== 'undefined' && location.search) || '',
    ON = /[?&]webgl=(1|on|true)(&|$)/i.test(search),
    // ?webglKtx=0: the rifleman sheets as plain WebP textures too (to weigh KTX2 alone).
    KTX = !/[?&]webglKtx=(0|off|false)(&|$)/i.test(search),
    PIXI_URL = 'vendor/pixi-braid.min.js?v=1',
    KTX_JS = 'vendor/ktx/libktx.js',
    KTX_WASM = 'vendor/ktx/libktx.wasm',
    KTX_SHEETS = /sprites\/rifleman\/(us|ge)\/[\w-]+\.webp(\?|$)/;

  var P = null, // the Pixi namespace once loaded
    app = null,
    glCanvas = null,
    host = null, // the lab's canvas
    failed = null,
    stage,
    groundLayer,
    bandSprite,
    menLayer,
    band = null, // { canvas, ctx, tex }
    W = 0,
    H = 0;

  var timing = { n: 0, draw: 0, frame: 0, upload: 0, render: 0, worstFrame: 0, lastAt: 0 },
    stats = {
      on: ON,
      ready: false,
      failed: null,
      ktx2: { loaded: 0, failed: 0, pending: 0, bytes: 0 },
      textures: 0,
      textureBytes: 0,
      sprites: 0,
      fallbackCalls: 0
    };

  /* ---- textures ---- */
  var texOf = typeof WeakMap === 'function' ? new WeakMap() : null, // image/canvas -> { tex, frames: Map }
    ktx = Object.create(null), // sheet url -> { state: 'loading'|'ready'|'failed', tex, frames }
    WHITE = null;

  function bytesOf(src) {
    var w = src.naturalWidth || src.width || 0,
      h = src.naturalHeight || src.height || 0;
    return w * h * 4;
  }
  function ktxFor(img) {
    if (!KTX || !img || !img.src) return null;
    var src = img.src;
    if (!KTX_SHEETS.test(src)) return null;
    var e = ktx[src];
    if (e) return e;
    e = ktx[src] = { state: 'loading', tex: null, frames: new Map() };
    stats.ktx2.pending++;
    var url = src.replace(/\.webp(\?|$)/, '.ktx2$1');
    P.Assets.load(url).then(
      function (t) {
        e.tex = t;
        e.state = 'ready';
        stats.ktx2.pending--;
        stats.ktx2.loaded++;
        var s = t.source,
          bpp = /astc|bc7|bc3|etc2-rgba8|bc2/.test(s.format)
            ? 1
            : /bc1|etc2-rgb8|bc4|eac-r11/.test(s.format)
              ? 0.5
              : 4;
        // The whole mip chain: about a third more than the top level.
        stats.ktx2.bytes += Math.round(
          s.pixelWidth * s.pixelHeight * bpp * (s.mipLevelCount > 1 ? 4 / 3 : 1)
        );
        stats.ktx2.format = s.format;
      },
      function () {
        e.state = 'failed';
        stats.ktx2.pending--;
        stats.ktx2.failed++;
      }
    );
    return e;
  }
  // The texture for a draw source, or null while it is not ready (the call then goes to Canvas2D).
  function entryFor(src) {
    var k = ktxFor(src);
    if (k) {
      if (k.state === 'ready') return k;
      if (k.state === 'loading') return null; // never upload the WebP meanwhile: its memory is what we weigh
    }
    if (src instanceof HTMLImageElement && !(src.complete && src.naturalWidth)) return null;
    var e = texOf.get(src);
    if (!e) {
      // Not Texture.from: that caches by source for good, and evicted ground tiles must be let go.
      e = { tex: new P.Texture({ source: P.TextureSource.from(src) }), frames: new Map() };
      texOf.set(src, e);
      stats.textures++;
      stats.textureBytes += bytesOf(src);
    }
    return e;
  }
  function frameTex(e, sx, sy, sw, sh, fullW, fullH) {
    if (sx === 0 && sy === 0 && sw === fullW && sh === fullH) return e.tex;
    var key = sx + ',' + sy + ',' + sw + ',' + sh,
      t = e.frames.get(key);
    if (!t) {
      // The source rect is in the draw source's pixels; a KTX2 sheet is the same size as its WebP.
      var bw = e.tex.source.width,
        bh = e.tex.source.height,
        x0 = Math.max(0, sx),
        y0 = Math.max(0, sy),
        x1 = Math.min(bw, sx + sw),
        y1 = Math.min(bh, sy + sh);
      if (x1 <= x0 || y1 <= y0) return null;
      t = new P.Texture({ source: e.tex.source, frame: new P.Rectangle(x0, y0, x1 - x0, y1 - y0) });
      e.frames.set(key, t);
    }
    return t;
  }

  /* ---- sprite pools, one per layer, reused every frame ---- */
  function pool(layer) {
    return { layer: layer, list: [], used: 0 };
  }
  function nextSprite(pl) {
    var s = pl.list[pl.used];
    if (!s) {
      s = new P.Sprite();
      pl.list.push(s);
      pl.layer.addChild(s);
    }
    pl.used++;
    s.visible = true;
    return s;
  }
  function endPool(pl) {
    for (var i = pl.used; i < pl.list.length; i++) pl.list[i].visible = false;
    stats.sprites += pl.used;
  }

  /* ---- the recording context ---- */
  function multiply(m, a, b, c, d, e, f) {
    return [
      m[0] * a + m[2] * b,
      m[1] * a + m[3] * b,
      m[0] * c + m[2] * d,
      m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4],
      m[1] * e + m[3] * f + m[5]
    ];
  }
  var mat = null;
  function setMatrix(s, m) {
    if (!mat) mat = new P.Matrix();
    mat.set(m[0], m[1], m[2], m[3], m[4], m[5]);
    s.setFromMatrix(mat);
  }
  /* A Canvas2D-shaped object over a sprite pool. fallback: the 2D context that gets every call it does not
     turn into a sprite (with the same transform and alpha at that moment). */
  function Recorder(pl) {
    this.pl = pl;
    this.fallback = null;
    this.m = [1, 0, 0, 1, 0, 0];
    this.alpha = 1;
    this.fill = '#000';
    this.stack = [];
  }
  var R = Recorder.prototype;
  R.reset = function (fallback) {
    this.fallback = fallback;
    this.m = [1, 0, 0, 1, 0, 0];
    this.alpha = 1;
    this.fill = '#000';
    this.stack.length = 0;
  };
  // Take the transform and alpha of a 2D context (the band the men are drawn among).
  R.syncFrom = function (g) {
    var t = g.getTransform();
    this.m = [t.a, t.b, t.c, t.d, t.e, t.f];
    this.alpha = g.globalAlpha;
  };
  R.save = function () {
    this.stack.push([this.m, this.alpha, this.fill]);
    if (this.fallback) this.fallback.save();
  };
  R.restore = function () {
    var s = this.stack.pop();
    if (s) {
      this.m = s[0];
      this.alpha = s[1];
      this.fill = s[2];
    }
    if (this.fallback) this.fallback.restore();
  };
  R.setTransform = function (a, b, c, d, e, f) {
    if (typeof a === 'object') this.m = [a.a, a.b, a.c, a.d, a.e, a.f];
    else this.m = [a, b, c, d, e, f];
  };
  R.resetTransform = function () {
    this.m = [1, 0, 0, 1, 0, 0];
  };
  R.getTransform = function () {
    var m = this.m;
    return typeof DOMMatrix === 'function'
      ? new DOMMatrix([m[0], m[1], m[2], m[3], m[4], m[5]])
      : { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] };
  };
  R.transform = function (a, b, c, d, e, f) {
    this.m = multiply(this.m, a, b, c, d, e, f);
  };
  R.translate = function (x, y) {
    this.m = multiply(this.m, 1, 0, 0, 1, x, y);
  };
  R.scale = function (x, y) {
    this.m = multiply(this.m, x, 0, 0, y, 0, 0);
  };
  R.rotate = function (a) {
    var c = Math.cos(a),
      s = Math.sin(a);
    this.m = multiply(this.m, c, s, -s, c, 0, 0);
  };
  Object.defineProperty(R, 'globalAlpha', {
    get: function () {
      return this.alpha;
    },
    set: function (v) {
      if (isFinite(v)) this.alpha = Math.max(0, Math.min(1, v));
    }
  });
  Object.defineProperty(R, 'fillStyle', {
    get: function () {
      return this.fill;
    },
    set: function (v) {
      this.fill = v;
    }
  });
  R.clearRect = function () {}; // each layer starts empty every frame
  R.fillRect = function (x, y, w, h) {
    if (typeof this.fill !== 'string') return this.toFallback('fillRect', arguments);
    var s = nextSprite(this.pl);
    s.texture = WHITE;
    s.tint = this.fill;
    s.alpha = this.alpha;
    setMatrix(s, multiply(this.m, w / WHITE.width, 0, 0, h / WHITE.height, x, y));
  };
  R.drawImage = function (img, a, b, c, d, e, f, g, h) {
    var en = img && entryFor(img);
    if (!en) return this.toFallback('drawImage', arguments);
    var fw = img.naturalWidth || img.width,
      fh = img.naturalHeight || img.height,
      sx = 0,
      sy = 0,
      sw = fw,
      sh = fh,
      dx,
      dy,
      dw,
      dh;
    if (arguments.length >= 9) {
      sx = a;
      sy = b;
      sw = c;
      sh = d;
      dx = e;
      dy = f;
      dw = g;
      dh = h;
    } else if (arguments.length >= 5) {
      dx = a;
      dy = b;
      dw = c;
      dh = d;
    } else {
      dx = a;
      dy = b;
      dw = fw;
      dh = fh;
    }
    if (!(sw > 0 && sh > 0 && dw && dh)) return;
    var t = frameTex(en, sx, sy, sw, sh, fw, fh);
    if (!t) return;
    var s = nextSprite(this.pl);
    s.texture = t;
    s.tint = 0xffffff;
    s.alpha = this.alpha;
    // The frame may have been cut at the source's edge: place what is left where it falls.
    var kx = dw / sw,
      ky = dh / sh,
      ox = (t.frame.x - sx) * kx,
      oy = (t.frame.y - sy) * ky;
    setMatrix(s, multiply(this.m, kx, 0, 0, ky, dx + ox, dy + oy));
  };
  R.toFallback = function (name, args) {
    var g = this.fallback;
    if (!g) return;
    stats.fallbackCalls++;
    var m = this.m;
    g.save();
    g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    g.globalAlpha = this.alpha;
    g.fillStyle = this.fill;
    g[name].apply(g, args);
    g.restore();
  };
  // Everything else a painter may call: on the 2D side, with this transform and alpha.
  [
    'beginPath',
    'closePath',
    'moveTo',
    'lineTo',
    'arc',
    'arcTo',
    'ellipse',
    'rect',
    'quadraticCurveTo',
    'bezierCurveTo'
  ].forEach(function (n) {
    // Path points take the transform at the time they are added, as in Canvas2D.
    R[n] = function () {
      var g = this.fallback;
      if (!g) return;
      var m = this.m;
      g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      g[n].apply(g, arguments);
    };
  });
  ['fill', 'stroke', 'clip', 'fillText', 'strokeText', 'strokeRect', 'setLineDash'].forEach(function (n) {
    R[n] = function () {
      var g = this.fallback;
      if (!g) return;
      stats.fallbackCalls++;
      var m = this.m;
      g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      g.globalAlpha = this.alpha;
      if (n === 'fill' || n === 'fillText') g.fillStyle = this.fill;
      g[n].apply(g, arguments);
    };
  });
  [
    'strokeStyle',
    'lineWidth',
    'lineCap',
    'lineJoin',
    'font',
    'textAlign',
    'textBaseline',
    'globalCompositeOperation',
    'imageSmoothingEnabled'
  ].forEach(function (n) {
    Object.defineProperty(R, n, {
      get: function () {
        return this.fallback ? this.fallback[n] : undefined;
      },
      set: function (v) {
        if (this.fallback) this.fallback[n] = v;
      }
    });
  });
  R.measureText = function (t) {
    return this.fallback ? this.fallback.measureText(t) : { width: 0 };
  };

  var groundPool, menPool, groundRec, menRec;

  /* ---- set up ---- */
  function loadScript(src, done) {
    var s = document.createElement('script');
    s.src = src;
    s.onload = function () {
      done(null);
    };
    s.onerror = function () {
      done(new Error('could not load ' + src));
    };
    document.head.appendChild(s);
  }
  function abs(u) {
    return new URL(u, location.href).href;
  }
  function init(canvas) {
    if (!ON || host || typeof document === 'undefined') return;
    host = canvas;
    loadScript(PIXI_URL, function (err) {
      if (err || !root().PIXI) return fail(err || new Error('no PIXI'));
      P = root().PIXI;
      try {
        if (P.setKTXTranscoderPath) P.setKTXTranscoderPath({ jsUrl: abs(KTX_JS), wasmUrl: abs(KTX_WASM) });
      } catch (e) {}
      app = new P.Application();
      app
        .init({
          preference: 'webgl',
          width: Math.max(1, host.width),
          height: Math.max(1, host.height),
          resolution: 1,
          autoDensity: false,
          antialias: false,
          backgroundColor: 0x0e1511,
          preserveDrawingBuffer: true, // the cone blur and the warps copy the scene after it is drawn
          autoStart: false,
          sharedTicker: false
        })
        .then(function () {
          app.ticker && app.ticker.stop();
          glCanvas = app.canvas;
          glCanvas.className = 'braid-gl';
          glCanvas.setAttribute('aria-hidden', 'true');
          var st = glCanvas.style;
          st.position = 'absolute';
          st.pointerEvents = 'none';
          st.background = '#0e1511';
          host.parentNode.insertBefore(glCanvas, host);
          if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
          host.style.background = 'transparent';
          stage = new P.Container();
          groundLayer = new P.Container();
          menLayer = new P.Container();
          WHITE = P.Texture.WHITE;
          var bc = document.createElement('canvas');
          band = { canvas: bc, ctx: bc.getContext('2d'), tex: null };
          bandSprite = new P.Sprite();
          stage.addChild(groundLayer, bandSprite, menLayer);
          groundPool = pool(groundLayer);
          menPool = pool(menLayer);
          groundRec = new Recorder(groundPool);
          menRec = new Recorder(menPool);
          stats.ready = true;
          stats.renderer = app.renderer.name || app.renderer.type;
          stats.astc = !!(app.renderer.gl && app.renderer.gl.getExtension('WEBGL_compressed_texture_astc'));
        })
        .catch(fail);
    });
  }
  function root() {
    return typeof window !== 'undefined' ? window : globalThis;
  }
  function fail(err) {
    failed = String((err && err.message) || err);
    stats.failed = failed;
    if (typeof console !== 'undefined') console.warn('BraidGL off:', failed);
    if (host) host.style.background = '';
    if (glCanvas && glCanvas.parentNode) glCanvas.parentNode.removeChild(glCanvas);
    glCanvas = null;
    app = null;
  }

  /* ---- a frame ---- */
  var frameOn = false;
  // Start a frame. main: the lab's 2D context. Returns false when the layer is not ready (draw as before).
  function begin(main) {
    frameOn = !!(ON && stats.ready && app && !failed);
    if (!frameOn) return false;
    stats.sprites = 0;
    stats.fallbackCalls = 0;
    var w = host.width,
      h = host.height;
    if (w !== W || h !== H) {
      W = w;
      H = h;
      app.renderer.resize(w, h);
      band.canvas.width = w;
      band.canvas.height = h;
      if (band.tex) band.tex.destroy(true);
      band.tex = new P.Texture({ source: P.TextureSource.from(band.canvas) });
      bandSprite.texture = band.tex;
    }
    var st = glCanvas.style;
    st.left = host.offsetLeft + 'px';
    st.top = host.offsetTop + 'px';
    st.width = host.offsetWidth + 'px';
    st.height = host.offsetHeight + 'px';
    st.transform = host.style.transform; // hitFeel shake moves both
    groundPool.used = 0;
    menPool.used = 0;
    // Paths or text the ground painter makes land at the bottom of the band.
    groundRec.reset(band.ctx);
    menRec.reset(band.ctx);
    band.ctx.setTransform(1, 0, 0, 1, 0, 0);
    band.ctx.globalAlpha = 1;
    band.ctx.globalCompositeOperation = 'source-over';
    band.ctx.clearRect(0, 0, w, h);
    return true;
  }
  // Draw the layers (call once the men are drawn, before anything copies the scene).
  function flush() {
    if (!frameOn) return;
    var t0 = performance.now();
    endPool(groundPool);
    endPool(menPool);
    band.tex.source.update();
    var t1 = performance.now();
    app.renderer.render(stage);
    var t2 = performance.now();
    timing.upload += t1 - t0;
    timing.render += t2 - t1;
    frameOn = false;
    flushed = true;
  }
  var flushed = false;

  /* Draw and frame times, both flag states (lab.js frame()). */
  function time(drawMs, now) {
    timing.n++;
    timing.draw += drawMs;
    if (timing.lastAt) {
      var f = now - timing.lastAt;
      timing.frame += f;
      if (f > timing.worstFrame) timing.worstFrame = f;
    }
    timing.lastAt = now;
  }
  function report(reset) {
    var n = Math.max(1, timing.n),
      out = {
        on: ON,
        ready: stats.ready,
        failed: stats.failed,
        renderer: stats.renderer,
        astc: stats.astc,
        frames: timing.n,
        drawMs: +(timing.draw / n).toFixed(2),
        frameMs: +(timing.frame / Math.max(1, n - 1)).toFixed(2),
        worstFrameMs: +timing.worstFrame.toFixed(1),
        uploadMs: +(timing.upload / n).toFixed(2),
        renderMs: +(timing.render / n).toFixed(2),
        sprites: stats.sprites,
        fallbackCalls: stats.fallbackCalls,
        ktx2: {
          loaded: stats.ktx2.loaded,
          failed: stats.ktx2.failed,
          pending: stats.ktx2.pending,
          format: stats.ktx2.format,
          MB: +(stats.ktx2.bytes / 1048576).toFixed(1)
        },
        plainTextures: stats.textures,
        plainTextureMBMade: +(stats.textureBytes / 1048576).toFixed(1),
        canvasMB: W ? +((W * H * 4 * 3) / 1048576).toFixed(1) : 0 // the GL canvas, its band and the lab's
      };
    if (reset) timing = { n: 0, draw: 0, frame: 0, upload: 0, render: 0, worstFrame: 0, lastAt: 0 };
    return out;
  }

  return {
    ON: ON,
    init: init,
    begin: begin,
    flush: flush,
    time: time,
    stats: report,
    // The recording contexts and the band (valid between begin and flush).
    ground: function () {
      return groundRec;
    },
    men: function () {
      return menRec;
    },
    bandCtx: function () {
      return band && band.ctx;
    },
    // The GL picture, for code that copies the scene (null when the layer is off this frame).
    sceneUnder: function () {
      return flushed && glCanvas && !failed ? glCanvas : null;
    },
    endFrame: function () {
      flushed = false;
    }
  };
});
