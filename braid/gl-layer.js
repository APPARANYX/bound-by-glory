/* WebGL renderer for the lab view (the default where WebGL is available; ?webgl=0 draws with Canvas2D as before).
 * Ivan 2026-12-17: port Braid from Canvas2D to WebGL with KTX2 textures, Pixi as the renderer, every on-screen
 * Canvas2D call mapped to Pixi.
 *
 * Native painters receive shared atlas textures and attach their persistent objects in
 * Lab order. webglNative=0 selects #1043. The context below still serves dynamic paths,
 * masks, procedural fallbacks and the HUD. webglRetained=0 restores the #1042 path.
 *
 * What stays Canvas2D: painting done once into offscreen canvases (ground tiles, the painted scenery, the
 * procedural figures, the effect masks). Those canvases become textures; a canvas drawn on again is uploaded
 * again (every Canvas2D draw call marks its canvas changed). Effects that read the finished scene (cone blur,
 * fog shade, dug-in, spotted shimmer, blast warp) get it from Pixi (snapshot) at the resolution they use.
 *
 * Memory (Ivan 2026-12-17, the page reset on iPhone when play started): the baked men prefer KTX2 (their
 * WebP loads only if compression is disabled or fails), half-size on coarse pointers unless webglHalf=0, the
 * ground tiles' canvases are emptied once on the GPU and their textures freed when the tile cache drops them,
 * and Pixi's own texture GC is off (it would re-upload from an emptied canvas).
 *
 * BraidGL.stats(reset) is for Kit: draw and frame times in both flag states, texture MB, KTX2 loads, objects. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidGL = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var search = (typeof location !== 'undefined' && location.search) || '',
    /* Default renderer (Ivan 2026-12-18, #905 7860435171): Pixi on WebGL with FXAA wherever the browser can
       make a WebGL context; Canvas2D where it cannot (glProbe), or when Pixi fails to start (fail()).
       ?webgl=0 forces Canvas2D for comparison; ?webgl=1 forces Pixi, as before. */
    glFlag = /[?&]webgl=(0|1|on|off|true|false)(&|$)/i.exec(search),
    GL_LOST = !/[?&]glLost=(0|false|off)(&|$)/i.test(search),
    ON = glFlag ? !/^(0|off|false)$/i.test(glFlag[1]) : glProbe(),
    // ?webglKtx=0: the baked sheets as plain WebP textures (to weigh KTX2 alone).
    KTX = !/[?&]webglKtx=(0|off|false)(&|$)/i.test(search),
    RETAIN = ON && !/[?&]webglRetained=0(&|$)/i.test(search),
    NATIVE = RETAIN && !/[?&]webglNative=0(&|$)/i.test(search),
    FLATTEN = RETAIN && !/[?&]webglScene=0(&|$)/i.test(search),
    SHADERS = RETAIN && !/[?&]webglShaders=0(&|$)/i.test(search),
    /* webglRadial (Ivan 2026-12-17): radial gradients as Canvas2D draws them. Pixi's own ramp first floods its
       whole texture with the last stop's colour and lays the gradient over it, so a gradient that runs from
       clear to a colour (a vignette, an edge marker fading in) came out as a flat tint, and inside a non-zero
       inner circle showed that colour where Canvas2D paints nothing. Each radial ramp is now painted by a 2D
       canvas onto a clear texture. ?webglRadial=0: Pixi's ramp, as before. */
    RADIAL_FIX = !/[?&]webglRadial=(0|off|false)(&|$)/i.test(search),
    touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    aaFlag = /[?&]webglAA=(0|1|on|off|true|false|fxaa|msaa)(&|$)/i.exec(search),
    /* Antialiasing on everywhere (Ivan 2026-12-17). Default FXAA: one edge-smoothing pass over the finished
       picture (Ivan 12-17: soldier and objective rings, text; the desktop GPU test showed multisampling, which
       smooths every edge as it is drawn, cost half the frame rate on big screens). ?webglAA=msaa is the
       multisampling of before, ?webglAA=0 turns antialiasing off. */
    AA_MODE = !RETAIN
      ? 'off'
      : !aaFlag
        ? 'fxaa'
        : /^(0|off|false)$/i.test(aaFlag[1])
          ? 'off'
          : /^msaa$/i.test(aaFlag[1])
            ? 'msaa'
            : 'fxaa',
    AA = AA_MODE !== 'off',
    MSAA = AA_MODE === 'msaa',
    FXAA = AA_MODE === 'fxaa',
    /* Under FXAA, fine detail is drawn a little heavier so the smoothing does not wash it out (Ivan 12-17):
       thin strokes (rings, stems, tracers) and small particles, by FINE. MSAA and AA off keep the widths of
       before. ?webglFine=1 turns it off, ?webglFine=2 doubles. Text skips the FXAA pass (CRISP_TEXT): it is
       drawn on top of the smoothed picture, sharp; ?webglCrispText=0 smooths it with the rest. */
    fineFlag = /[?&]webglFine=([0-9.]+)(&|$)/.exec(search),
    // The player's line weight setting (the slider in the header, kept per browser) unless the URL sets one.
    fineStored = (function () {
      try {
        return +localStorage.getItem('braidLineWeight') || 0;
      } catch (e) {
        return 0;
      }
    })(),
    FINE = FXAA ? clampFine(fineFlag ? +fineFlag[1] || 1 : fineStored || 1.5) : 1,
    CRISP_TEXT = FXAA && !/[?&]webglCrispText=0(&|$)/i.test(search),
    halfFlag = /[?&]webglHalf=(0|1|on|off|true|false)(&|$)/i.exec(search),
    HALF = halfFlag ? /^(1|on|true)$/i.test(halfFlag[1]) : touch,
    /* ?webglFx=0: the player view's blurred effects read the scene back to the CPU (readPixels) and run on
       Canvas2D canvases, as in the first port. Default: they stay on the GPU (layers below), no readback. */
    FX = !/[?&]webglFx=(0|off|false)(&|$)/i.test(search),
    // ?webglSeg=0: many-line paths (crop stems) as Graphics strokes again, not one mesh of quads.
    SEG = !/[?&]webglSeg=(0|off|false)(&|$)/i.test(search),
    PIXI_URL = 'vendor/pixi-braid.min.js?v=2',
    KTX_JS = 'vendor/ktx/libktx.js',
    KTX_WASM = 'vendor/ktx/libktx.wasm',
    /* The sheets with KTX2 copies (NAME.ktx2, the phone's NAME.m.ktx2): the men's, the painted shop signs (#1084)
       and the destruction fragments (#1083, loaded only with ?destruction=1). Any other image goes up as a plain
       texture. */
    TERRAIN_SHEET = /sprites\/terrain\//,
    KTX_TRIES = 3,
    KTX_RETRY = (function () {
      var q = typeof location !== 'undefined' && /[?&]ktxRetry=(\d+)(&|$)/.exec(location.search);
      return q ? +q[1] : 300; // frames: about 5 s at 60 fps
    })(),
    SHEET =
      /sprites\/((rifleman|scout|sergeant|gunner|medic)\/(us|ge)\/[\w-]+|terrain\/normandy-(signs|damage))\.webp(\?|$)/;

  var painters = null;
  function nativeTexture(src, rect) {
    var entry = entryFor(src);
    return !entry ? null : rect ? frameTex(entry, rect[0], rect[1], rect[2], rect[3]) : entry.tex;
  }
  function nativeAttach(ctx, node) {
    ctx.place(node);
    ctx.g = null;
  }
  function initPainters() {
    if (!NATIVE || typeof BraidPixiPainters !== 'function') return;
    painters = BraidPixiPainters(P, nativeTexture, nativeAttach, quad, bindQuad);
    ctxGL.painters = painters;
  }
  var P = null,
    app = null,
    glCanvas = null,
    host = null,
    failed = null,
    rootC = null, // the frame's container
    textC = null, // CRISP_TEXT: the frame's text, drawn after the FXAA pass
    W = 0,
    H = 0,
    active = false;

  var timing = { n: 0, draw: 0, frame: 0, render: 0, snap: 0, worstFrame: 0, lastAt: 0, gpuLast: 0 },
    GPU_SYNC = /[?&]hitchLog=(1|true|on)(&|$)/i.test(search),
    syncPx = new Uint8Array(4),
    stats = {
      ready: false,
      failed: null,
      ktx2: { loaded: 0, failed: 0, pending: 0, bytes: 0, format: null },
      plain: { live: 0, bytes: 0, uploads: 0, freedCanvases: 0 },
      objects: 0,
      snapshots: 0,
      layerRenders: 0,
      gradients: 0,
      snapshotTextures: 0,
      unsupported: {}
    };
  function miss(what) {
    stats.unsupported[what] = (stats.unsupported[what] || 0) + 1;
  }

  /* ---- canvases drawn on are uploaded again ----
     Every Canvas2D call that changes pixels bumps its canvas's __glv; a texture made from that canvas is
     re-uploaded when it is drawn and its __glv moved. */
  function markDrawing() {
    var protos = [];
    if (typeof CanvasRenderingContext2D !== 'undefined') protos.push(CanvasRenderingContext2D.prototype);
    if (typeof OffscreenCanvasRenderingContext2D !== 'undefined')
      protos.push(OffscreenCanvasRenderingContext2D.prototype);
    var names = [
      'fillRect',
      'strokeRect',
      'clearRect',
      'fill',
      'stroke',
      'drawImage',
      'putImageData',
      'fillText',
      'strokeText'
    ];
    /* Patterns and gradients made by a Canvas2D context (and kept, like the daylight pattern made before Pixi
       was ready) remember what they were made from, so the Pixi context can paint them too. */
    protos.forEach(function (pr) {
      var cp = pr.createPattern,
        cl = pr.createLinearGradient,
        cr = pr.createRadialGradient;
      if (cp && !cp.__gl) {
        pr.createPattern = function (src, rep) {
          var o = cp.apply(this, arguments);
          if (o) madeFrom.set(o, new Pattern(src, rep));
          return o;
        };
        pr.createPattern.__gl = true;
      }
      [
        ['createLinearGradient', cl, 'linear'],
        ['createRadialGradient', cr, 'radial']
      ].forEach(function (d) {
        if (!d[1] || d[1].__gl) return;
        pr[d[0]] = function () {
          var o = d[1].apply(this, arguments);
          madeFrom.set(o, new Gradient(d[2], Array.prototype.slice.call(arguments)));
          return o;
        };
        pr[d[0]].__gl = true;
      });
    });
    if (typeof CanvasGradient !== 'undefined' && !CanvasGradient.prototype.addColorStop.__gl) {
      var acs = CanvasGradient.prototype.addColorStop;
      CanvasGradient.prototype.addColorStop = function (o, c) {
        acs.call(this, o, c);
        var mine = madeFrom.get(this);
        if (mine) mine.addColorStop(o, c);
      };
      CanvasGradient.prototype.addColorStop.__gl = true;
    }
    if (typeof CanvasPattern !== 'undefined' && !CanvasPattern.prototype.setTransform.__gl) {
      var pst = CanvasPattern.prototype.setTransform;
      CanvasPattern.prototype.setTransform = function (m) {
        pst.call(this, m);
        var mine = madeFrom.get(this);
        if (mine) mine.setTransform(m);
      };
      CanvasPattern.prototype.setTransform.__gl = true;
    }
    protos.forEach(function (pr) {
      names.forEach(function (n) {
        var f = pr[n];
        if (typeof f !== 'function' || f.__gl) return;
        var w = function () {
          var c = this.canvas;
          if (c) c.__glv = (c.__glv || 0) + 1;
          return f.apply(this, arguments);
        };
        w.__gl = true;
        pr[n] = w;
      });
    });
  }

  var madeFrom = typeof WeakMap === 'function' ? new WeakMap() : null; // native pattern/gradient -> ours

  /* ---- textures ---- */
  var plain = typeof Map === 'function' ? new Map() : null, // canvas/image -> entry
    ktx = Object.create(null), // sheet url -> entry
    WHITE = null,
    toFree = [], // static canvases drawn this frame: emptied once uploaded
    /* ktxFree (Ivan's phone, #1077: a long battle ended in a white page with ~260 MB of sheets): Pixi keeps each
       KTX2 sheet's compressed data in page memory after the upload, so every sheet cost twice. Once a sheet is
       on the GPU its page copy is let go (Pixi's texture GC is off here, so it is never uploaded again).
       ?ktxKeep=1 keeps the copies. */
    KTX_FREE = typeof location === 'undefined' || !/[?&]ktxKeep=(1|true|on)(&|$)/i.test(location.search),
    ktxToFree = [];
  /* ktxBudget (Kit on #1078: a long battle loaded 394 sheets, ~930 MB on desktop, and lost the WebGL context;
     Ivan's phone reached ~260 MB): the sheets on the GPU are kept under a budget, 128 MB on a touch screen and
     512 MB otherwise (?ktxBudget=N in MB). Every second, while over it, the sheet drawn longest ago (and not in
     the last 5 s) is let go; drawn again, it loads again (the man shows his held or procedural frame meanwhile). */
  var KTX_BUDGET = (function () {
      var q = typeof location !== 'undefined' && /[?&]ktxBudget=(\d+)(&|$)/.exec(location.search);
      if (q) return Math.max(16, +q[1]) * 1048576;
      var touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      return (touch ? 128 : 512) * 1048576;
    })(),
    ktxTrimAt = 0;
  function ktxTrim() {
    if (stats.ktx2.bytes <= KTX_BUDGET || epoch - ktxTrimAt < 60) return;
    ktxTrimAt = epoch;
    var list = [];
    for (var u in ktx) {
      var e = ktx[u];
      if (e.state === 'ready' && e.bytes && epoch - e.lastUse > 300) list.push(e);
    }
    list.sort(function (a, b) {
      return a.lastUse - b.lastUse;
    });
    for (var i = 0; i < list.length && stats.ktx2.bytes > KTX_BUDGET; i++) {
      var g = list[i];
      delete ktx[g.url];
      stats.ktx2.bytes -= g.bytes;
      stats.ktx2.loaded--;
      stats.ktx2.evicted = (stats.ktx2.evicted || 0) + 1;
      g.state = 'gone';
      g.frames.forEach(function (t) {
        t.destroy(false);
      });
      g.frames.clear();
      try {
        P.Assets.unload(g.kurl);
      } catch (err) {
        miss('ktx unload');
      }
    }
  }
  function ktxDropCpu(e) {
    if (!KTX_FREE || !e || e.cpuFreed || !e.tex || !app) return;
    var s = e.tex.source;
    try {
      if (app.renderer.texture && app.renderer.texture.initSource) app.renderer.texture.initSource(s); // on the GPU first
    } catch (err) {
      return;
    }
    e.cpuFreed = true;
    if (s && s.resource && s.resource.length) {
      s.resource = [];
      stats.ktx2.cpuFreed = (stats.ktx2.cpuFreed || 0) + 1;
    }
  }

  function sizeOf(src) {
    return [src.naturalWidth || src.width || 0, src.naturalHeight || src.height || 0];
  }
  function ktxEntry(src) {
    if (!KTX) return null;
    var url = src && src.src;
    if (!url || !SHEET.test(url)) return null;
    var e = ktx[url],
      tries = 0;
    if (e) {
      /* ktxRetry (#1084 review, risk 5): a terrain sheet (signs, damage) whose KTX2 failed is tried again, at most
         KTX_TRIES times, with a growing wait (KTX_RETRY frames, then 3x, 9x), under a new query so no cache holds
         the failure. The WebP draws as it did while it fails; a later success replaces it. The soldier sheets keep
         their one try. */
      if (e.state !== 'failed' || !TERRAIN_SHEET.test(url) || e.tries >= KTX_TRIES || epoch < e.retryAt)
        return e;
      tries = e.tries;
    }
    e = ktx[url] = { state: 'loading', tex: null, frames: new Map(), k: 1, tries: tries };
    stats.ktx2.pending++;
    var kurl = url.replace(/\.webp(\?|$)/, (HALF ? '.m.ktx2' : '.ktx2') + '$1');
    if (tries) kurl += (kurl.indexOf('?') < 0 ? '?' : '&') + 'r=' + tries;
    e.kurl = kurl;
    e.url = url;
    e.lastUse = epoch;
    P.Assets.load(kurl).then(
      function (t) {
        if (ktx[url] !== e) return; // let go while it loaded (ktxBudget)
        e.tex = t;
        e.state = 'ready';
        stats.ktx2.pending--;
        stats.ktx2.loaded++;
        var s = t.source,
          bpp = /bc1|etc2-rgb8|bc4|eac-r11/.test(s.format) ? 0.5 : /rgba8|bgra8/.test(s.format) ? 4 : 1;
        e.bytes = Math.round(s.pixelWidth * s.pixelHeight * bpp * (s.mipLevelCount > 1 ? 4 / 3 : 1));
        stats.ktx2.bytes += e.bytes;
        stats.ktx2.format = s.format;
      },
      function () {
        e.state = 'failed';
        e.tries++;
        e.retryAt = epoch + KTX_RETRY * Math.pow(3, e.tries - 1);
        stats.ktx2.pending--;
        stats.ktx2.failed++;
        // The atlas can now replace this stand-in with its original WebP.
        console.warn('BraidGL: KTX2 sheet failed: ' + kurl);
      }
    );
    return e;
  }
  // The texture for a draw source, or null while it is not ready (nothing is drawn for it this frame).
  function entryFor(src) {
    if (src.__glLayer) return src.entry();
    var k = ktxEntry(src);
    if (k) {
      if (k.state === 'ready') {
        if (!k.full) {
          // Rects come in the WebP's pixels; the phone set is half that.
          var full = sizeOf(src);
          k.full = full;
          k.k = full[0] ? k.tex.source.width / full[0] : 1;
        }
        k.lastUse = epoch; // ktxBudget: least recently drawn sheets go first
        if (KTX_FREE && !k.cpuFreed && !k.freeQueued) {
          k.freeQueued = true;
          ktxToFree.push(k);
        }
        return k;
      }
      if (k.state === 'loading' || src.__glSheet) return null;
    }
    if (src.__glSheet) return null; // a sheet stand-in whose KTX2 failed: nothing to draw
    if (
      typeof HTMLImageElement !== 'undefined' &&
      src instanceof HTMLImageElement &&
      !(src.complete && src.naturalWidth)
    )
      return null;
    var e = plain.get(src);
    if (!e) {
      var sz = sizeOf(src);
      if (!sz[0] || !sz[1]) return null;
      var source = P.TextureSource.from(src);
      /* Painted sheets and the big map pictures are drawn far smaller than their pixels: mipmaps, as Canvas2D's
         downscaling smooths them (without, roofs and stamps sparkle). Canvases redrawn every frame get none. */
      var mips = !(src instanceof HTMLCanvasElement) || sz[0] > 1024 || sz[1] > 1024;
      if (mips) {
        source.autoGenerateMipmaps = true;
        source.style.mipmapFilter = 'linear';
      }
      e = {
        tex: new P.Texture({ source: source }),
        frames: new Map(),
        k: 1,
        v: src.__glv || 0,
        bytes: Math.round(sz[0] * sz[1] * 4 * (mips ? 4 / 3 : 1)),
        full: sz
      };
      plain.set(src, e);
      stats.plain.live++;
      stats.plain.bytes += e.bytes;
      stats.plain.uploads++;
    } else if ((src.__glv || 0) !== e.v && !e.freed) {
      e.v = src.__glv || 0;
      e.tex.source.update();
      stats.plain.uploads++;
    }
    if (src.__glStatic && !e.freed) toFree.push(src);
    return e;
  }
  // Let a canvas go (terrain-art drops a tile from its cache): its texture is destroyed.
  function release(src) {
    var e = plain && plain.get(src);
    if (!e) return;
    plain.delete(src);
    stats.plain.live--;
    stats.plain.bytes -= e.bytes;
    e.frames.forEach(function (t) {
      t.destroy(false);
    });
    e.tex.destroy(true);
  }
  function frameTex(e, sx, sy, sw, sh) {
    var full = e.full;
    if (sx === 0 && sy === 0 && sw === full[0] && sh === full[1]) return e.tex;
    var key = sx + ',' + sy + ',' + sw + ',' + sh,
      t = e.frames.get(key);
    if (t) return t;
    var k = e.k,
      bw = e.tex.source.width,
      bh = e.tex.source.height,
      x0 = Math.max(0, sx * k),
      y0 = Math.max(0, sy * k),
      x1 = Math.min(bw, (sx + sw) * k),
      y1 = Math.min(bh, (sy + sh) * k);
    if (x1 <= x0 || y1 <= y0) return null;
    t = new P.Texture({ source: e.tex.source, frame: new P.Rectangle(x0, y0, x1 - x0, y1 - y0) });
    if (e.frames.size > 2000) e.frames.clear();
    e.frames.set(key, t);
    return t;
  }

  /* ---- colours ---- */
  var colorCache = Object.create(null),
    colorKeys = 0;
  // [0xRRGGBB, alpha] for a CSS colour string.
  function color(v) {
    if (typeof v !== 'string') return null;
    var c = colorCache[v];
    if (c) return c;
    try {
      var pc = new P.Color(v);
      c = [pc.toNumber(), pc.alpha];
    } catch (e) {
      c = parseRgba(v);
    }
    if (colorKeys++ > 4000) {
      colorCache = Object.create(null);
      colorKeys = 0;
    }
    return (colorCache[v] = c);
  }
  function parseRgba(v) {
    var m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i.exec(v);
    if (!m) return [0, 1];
    var a = m[4] == null ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : +m[4];
    return [((+m[1] & 255) << 16) | ((+m[2] & 255) << 8) | (+m[3] & 255), a];
  }

  /* ---- gradients and patterns (made by the context, painted by Pixi) ---- */
  function Gradient(type, args) {
    this.type = type;
    this.args = args;
    this.stops = [];
  }
  Gradient.prototype.addColorStop = function (o, c) {
    this.stops.push({ offset: Math.max(0, Math.min(1, +o)), color: c });
  };
  function Pattern(src, rep) {
    this.src = src;
    this.rep = rep || 'repeat';
  }
  Pattern.prototype.setTransform = function (m) {
    this.m = m;
  };

  function clampFine(v) {
    return Math.max(1, Math.min(3, Math.round(v * 10) / 10));
  }

  /* ---- pools ---- */
  var pools = { sprite: [], graphics: [], text: [] },
    used = { sprite: 0, graphics: 0, text: 0 },
    textCache = new Map(),
    holders = [],
    holdersUsed = 0,
    alphaFilters = [];
  function take(kind) {
    var list = pools[kind],
      o = list[used[kind]];
    if (!o) {
      o =
        kind === 'sprite'
          ? new P.Sprite()
          : kind === 'graphics'
            ? new P.Graphics()
            : new P.Text({ text: '' });
      list.push(o);
    }
    used[kind]++;
    o.visible = true;
    o.alpha = 1;
    o.blendMode = 'normal';
    if (kind === 'graphics') o.clear();
    return o;
  }
  function takeHolder() {
    var h = holders[holdersUsed];
    if (!h) {
      h = new P.Container();
      holders.push(h);
    }
    h.__i = holdersUsed;
    holdersUsed++;
    h.visible = true;
    return h;
  }

  /* ---- the context ---- */
  var M0 = [1, 0, 0, 1, 0, 0];
  function mul(m, a, b, c, d, e, f) {
    return [
      m[0] * a + m[2] * b,
      m[1] * a + m[3] * b,
      m[0] * c + m[2] * d,
      m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4],
      m[1] * e + m[3] * f + m[5]
    ];
  }
  function invert(m) {
    var det = m[0] * m[3] - m[1] * m[2] || 1e-9;
    return [
      m[3] / det,
      -m[1] / det,
      -m[2] / det,
      m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det,
      (m[1] * m[4] - m[0] * m[5]) / det
    ];
  }
  var BLEND = {
    'source-over': 'normal',
    lighter: 'add',
    screen: 'screen',
    multiply: 'multiply',
    'destination-out': 'erase',
    // Registered on the renderer at init (plain blend functions; Canvas2D's also clear outside the drawn
    // area, so they are used only where the source covers the whole target, as lab.js's layers do).
    'destination-in': 'destination-in',
    'source-in': 'source-in',
    'source-atop': 'source-atop',
    saturation: 'saturation',
    'soft-light': 'soft-light',
    'hard-light': 'hard-light',
    overlay: 'overlay',
    darken: 'darken',
    lighten: 'lighten',
    color: 'color',
    luminosity: 'luminosity',
    hue: 'hue',
    'color-dodge': 'color-dodge',
    'color-burn': 'color-burn',
    difference: 'difference',
    exclusion: 'exclusion'
  };
  var pixMat = null,
    scratch = null, // a 2D context for measureText
    frameFills = [];
  function scratchCtx() {
    if (!scratch) scratch = document.createElement('canvas').getContext('2d');
    return scratch;
  }

  function Ctx(root, layer) {
    this.root = root;
    this.layer = layer || null;
    this.reset();
  }
  var C = Ctx.prototype;
  C.braidGL = true;
  C.reset = function () {
    this.m = M0.slice();
    this.alpha = 1;
    this._fill = '#000';
    this._stroke = '#000';
    this.lineWidth = 1;
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.miterLimit = 10;
    this.dash = [];
    this.lineDashOffset = 0;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
    this.gco = 'source-over';
    this.imageSmoothingEnabled = true;
    this.imageSmoothingQuality = 'low';
    this.tint = null;
    this.stack = [];
    this.par = this.root;
    this.g = null; // the open Graphics (consecutive paths share it)
    this.path = [];
    this.cur = null;
  };
  Object.defineProperty(C, 'canvas', {
    get: function () {
      return host;
    }
  });
  Object.defineProperty(C, 'globalAlpha', {
    get: function () {
      return this.alpha;
    },
    set: function (v) {
      if (isFinite(v)) this.alpha = Math.max(0, Math.min(1, +v));
    }
  });
  Object.defineProperty(C, 'fillStyle', {
    get: function () {
      return this._fill;
    },
    set: function (v) {
      this._fill = v;
    }
  });
  Object.defineProperty(C, 'strokeStyle', {
    get: function () {
      return this._stroke;
    },
    set: function (v) {
      this._stroke = v;
    }
  });
  Object.defineProperty(C, 'globalCompositeOperation', {
    get: function () {
      return this.gco;
    },
    set: function (v) {
      if (v !== this.gco) {
        this.gco = v;
        this.g = null;
      }
    }
  });
  Object.defineProperty(C, 'filter', {
    get: function () {
      return 'none';
    },
    set: function (v) {
      if (v && v !== 'none') miss('filter');
    }
  });
  ['shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY'].forEach(function (n) {
    Object.defineProperty(C, n, {
      get: function () {
        return n === 'shadowColor' ? 'rgba(0,0,0,0)' : 0;
      },
      set: function (v) {
        if (v && n === 'shadowBlur') miss('shadowBlur');
      }
    });
  });
  C.save = function () {
    this.stack.push({
      m: this.m,
      alpha: this.alpha,
      fill: this._fill,
      stroke: this._stroke,
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      lineJoin: this.lineJoin,
      dash: this.dash,
      lineDashOffset: this.lineDashOffset,
      font: this.font,
      textAlign: this.textAlign,
      textBaseline: this.textBaseline,
      gco: this.gco,
      par: this.par,
      tint: this.tint
    });
  };
  C.restore = function () {
    var s = this.stack.pop();
    if (!s) return;
    this.m = s.m;
    this.alpha = s.alpha;
    this._fill = s.fill;
    this._stroke = s.stroke;
    this.lineWidth = s.lineWidth;
    this.lineCap = s.lineCap;
    this.lineJoin = s.lineJoin;
    this.dash = s.dash;
    this.lineDashOffset = s.lineDashOffset;
    this.font = s.font;
    this.textAlign = s.textAlign;
    this.textBaseline = s.textBaseline;
    if (this.gco !== s.gco || this.par !== s.par) this.g = null;
    this.gco = s.gco;
    this.par = s.par;
    this.tint = s.tint;
  };
  C.setTransform = function (a, b, c, d, e, f) {
    if (a && typeof a === 'object') this.m = [a.a, a.b, a.c, a.d, a.e, a.f];
    else if (arguments.length === 0) this.m = M0.slice();
    else this.m = [a, b, c, d, e, f];
  };
  C.resetTransform = function () {
    this.m = M0.slice();
  };
  C.getTransform = function () {
    var m = this.m;
    return typeof DOMMatrix === 'function'
      ? new DOMMatrix([m[0], m[1], m[2], m[3], m[4], m[5]])
      : { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] };
  };
  C.transform = function (a, b, c, d, e, f) {
    this.m = mul(this.m, a, b, c, d, e, f);
  };
  C.translate = function (x, y) {
    this.m = mul(this.m, 1, 0, 0, 1, x, y);
  };
  C.scale = function (x, y) {
    this.m = mul(this.m, x, 0, 0, y, 0, 0);
  };
  C.rotate = function (a) {
    var c = Math.cos(a),
      s = Math.sin(a);
    this.m = mul(this.m, c, s, -s, c, 0, 0);
  };
  C.setLineDash = function (d) {
    this.dash = d && d.length ? (d.length % 2 ? d.concat(d) : d.slice()) : [];
  };
  C.getLineDash = function () {
    return this.dash.slice();
  };
  C.createLinearGradient = function (x0, y0, x1, y1) {
    return new Gradient('linear', [x0, y0, x1, y1]);
  };
  C.createRadialGradient = function (x0, y0, r0, x1, y1, r1) {
    return new Gradient('radial', [x0, y0, r0, x1, y1, r1]);
  };
  C.createConicGradient = function () {
    miss('conicGradient');
    return new Gradient('linear', [0, 0, 1, 0]);
  };
  C.createPattern = function (src, rep) {
    return new Pattern(src, rep);
  };
  C.measureText = function (t) {
    var s = scratchCtx();
    s.font = this.font;
    return s.measureText(t);
  };
  C.getImageData = function (x, y, w, h) {
    miss('getImageData');
    return scratchCtx().createImageData(Math.max(1, w), Math.max(1, h));
  };
  C.createImageData = function (w, h) {
    return scratchCtx().createImageData(w, h);
  };
  C.putImageData = function () {
    miss('putImageData');
  };
  C.isPointInPath = function () {
    return false;
  };
  // Braid's own: a silhouette tint for the next sprites (atlas shadows), null to stop.
  C.braidTint = function (c) {
    this.tint = c;
  };

  /* Braid's own: draw what follows (until restore) as one group, shown at alpha as a whole, as Canvas2D code
     does by drawing into a canvas of its own and laying that over at an alpha (the men's shadows). */
  C.braidGroup = function () {
    if (this === ctxGL) finishRun();
    var h = takeHolder();
    this.par.addChild(h);
    this.par = h;
    this.group = h;
    this.g = null;
  };
  C.braidGroupEnd = function (alpha) {
    var h = this.group;
    if (!h) return;
    var f = alphaFilters[h.__i] || (alphaFilters[h.__i] = new P.AlphaFilter({ alpha: alpha }));
    f.alpha = alpha;
    h.filters = [f];
    this.group = null;
  };
  // Keep consecutive sprite runs intact within each painter. A vector, clip or
  // parent change breaks a run, so it cannot move a sprite past its occluder.
  var runs = new Map(),
    scope = '',
    serial = 0,
    current = null,
    epoch = 0;
  var reused = 0,
    unchanged = 0,
    created = 0,
    passes = 0,
    warps = 0;
  function finishRun() {
    if (!current) return;
    var c = current.group;
    while (c.children.length > current.count) c.removeChildAt(c.children.length - 1).destroy();
    current = null;
  }
  C.braidPhase = function (name) {
    if (!RETAIN) return;
    finishRun();
    scope = name;
    serial = 0;
  };
  function retainedSprite(ctx, t, m, alpha, tint) {
    if (!current || current.group.parent !== ctx.par) {
      finishRun();
      var key = scope + '/' + serial++,
        run = runs.get(key);
      // A repeated phase (e.g. a second view of one actor) must not steal its first draw.
      while (run && run.epoch === epoch) {
        key = scope + '/' + serial++;
        run = runs.get(key);
      }
      if (!run) {
        run = { group: new P.Container(), epoch: 0, count: 0 };
        runs.set(key, run);
      }
      current = run;
      run.epoch = epoch;
      run.count = 0;
      ctx.par.addChild(run.group);
    }
    var s = current.group.children[current.count++];
    if (!s) {
      s = new P.Sprite();
      current.group.addChild(s);
      created++;
    } else reused++;
    if (s.texture !== t) s.texture = t;
    s.tint = tint == null ? 0xffffff : tint;
    s.alpha = alpha;
    s.blendMode = BLEND[ctx.gco] || 'normal';
    if (!BLEND[ctx.gco]) miss('gco:' + ctx.gco);
    var old = s.braidMatrix;
    if (
      old &&
      old[0] === m[0] &&
      old[1] === m[1] &&
      old[2] === m[2] &&
      old[3] === m[3] &&
      old[4] === m[4] &&
      old[5] === m[5]
    )
      unchanged++;
    else {
      if (!pixMat) pixMat = new P.Matrix();
      pixMat.set(m[0], m[1], m[2], m[3], m[4], m[5]);
      s.setFromMatrix(pixMat);
      s.braidMatrix = m;
    }
    stats.objects++;
    ctx.g = null;
    return s;
  }
  function retireRuns() {
    finishRun();
    runs.forEach(function (run, key) {
      if (run.epoch !== epoch) {
        run.group.destroy({ children: true });
        runs.delete(key);
      }
    });
  }

  // Full texture quads only. Pixi supplies the projection (including RT flip),
  // camera and local transforms. Keep one uniform set per outstanding draw.
  var quadVertex = `
    in vec2 aPosition;
    in vec2 aUV;
    uniform mat3 uProjectionMatrix;
    uniform mat3 uWorldTransformMatrix;
    uniform mat3 uTransformMatrix;
    out vec2 vUV;
    void main() {
      vUV = aUV;
      vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.);
      gl_Position = vec4(p.xy, 0., 1.);
    }`;
  var blurFragment = `
    in vec2 vUV;
    uniform sampler2D uTexture;
    uniform vec4 uParams;
    out vec4 finalColor;
    void main() {
      vec4 sum = vec4(0.);
      for (int i = -8; i <= 8; ++i) {
        if (abs(float(i)) > uParams.z) continue;
        vec2 q = vUV + float(i) * uParams.xy;
        if (all(greaterThanEqual(q,vec2(0.))) && all(lessThanEqual(q,vec2(1.))))
          sum += texture(uTexture,q);
      }
      finalColor = sum / (2. * uParams.z + 1.);
    }`;
  var warpFragment = `
    in vec2 vUV;
    uniform sampler2D uTexture;
    uniform vec4 uParams;
    uniform vec4 uShape;
    out vec4 finalColor;
    void main() {
      vec2 d = 2. * vUV - 1.;
      float r = length(d);
      if (r > 1.) discard;
      float a = uParams.x;
      float m;
      vec2 shift = vec2(0.);
      if (uParams.w > 0.) {
        float q = (r - uParams.y) / uParams.z;
        m = 1. + a * exp(-q*q);
      } else {
        float i = (1. - r) * uShape.w;
        float t = uParams.y;
        m = 1. + a * (uShape.y * (1. - r*r) + uShape.z * sin(t*26. + i*1.1));
        shift = a * .06 * vec2(sin(t*19. + i*.7), cos(t*23. + i*1.3));
      }
      vec2 uv = uShape.x * (vec2(1.) + (d-shift)/m);
      if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) discard;
      finalColor = texture(uTexture,uv);
    }`;
  var blurQuad,
    warpQuads = [];
  /* FXAA (the console version of Lottes' FXAA): finds edges by luminance in a 3x3 cross and blends along
     them, in one pass. uParams.xy = one pixel in uv. */
  var fxaaFragment = `
    in vec2 vUV;
    uniform sampler2D uTexture;
    uniform vec4 uParams;
    out vec4 finalColor;
    void main() {
      vec2 px = uParams.xy;
      vec3 L = vec3(0.299, 0.587, 0.114);
      vec4 m = texture(uTexture, vUV);
      float lNW = dot(texture(uTexture, vUV + vec2(-1., -1.) * px).rgb, L);
      float lNE = dot(texture(uTexture, vUV + vec2(1., -1.) * px).rgb, L);
      float lSW = dot(texture(uTexture, vUV + vec2(-1., 1.) * px).rgb, L);
      float lSE = dot(texture(uTexture, vUV + vec2(1., 1.) * px).rgb, L);
      float lM = dot(m.rgb, L);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      if (lMax - lMin < max(0.0312, lMax * 0.125)) { finalColor = m; return; }
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
      float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1. / 128.);
      float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + reduce);
      dir = clamp(dir * rcp, vec2(-8.), vec2(8.)) * px;
      vec4 a = 0.5 * (texture(uTexture, vUV + dir * (1. / 3. - 0.5)) + texture(uTexture, vUV + dir * (2. / 3. - 0.5)));
      vec4 b = a * 0.5 + 0.25 * (texture(uTexture, vUV - dir * 0.5) + texture(uTexture, vUV + dir * 0.5));
      float lB = dot(b.rgb, L);
      finalColor = (lB < lMin || lB > lMax) ? a : b;
    }`;
  var fxaaQuad = null,
    fxaaRt = null;
  // The frame into a texture, then one FXAA pass onto the screen.
  function fxaaRender() {
    if (!fxaaRt) fxaaRt = P.RenderTexture.create({ width: W, height: H });
    else if (fxaaRt.width !== W || fxaaRt.height !== H) fxaaRt.resize(W, H);
    app.renderer.render({
      container: rootC,
      target: fxaaRt,
      clear: true,
      clearColor: [0.055, 0.082, 0.067, 1]
    });
    if (!fxaaQuad) {
      fxaaQuad = quad(fxaaFragment, fxaaRt);
      fxaaQuad.stage = new P.Container();
      fxaaQuad.stage.addChild(fxaaQuad);
    }
    bindQuad(fxaaQuad, fxaaRt, [1 / W, 1 / H, 0, 0]);
    fxaaQuad.scale.set(W, H);
    app.renderer.render(fxaaQuad.stage);
    if (textC && textC.children.length) app.renderer.render({ container: textC, clear: false });
  }
  function quad(fragment, texture) {
    var shader = P.Shader.from({
      gl: { vertex: quadVertex, fragment: fragment },
      resources: {
        uTexture: texture.source,
        effect: {
          uParams: { value: new Float32Array(4), type: 'vec4<f32>' },
          uShape: { value: new Float32Array(4), type: 'vec4<f32>' }
        }
      }
    });
    return new P.Mesh({ geometry: new P.MeshGeometry(), shader: shader });
  }
  function bindQuad(mesh, tex, params, shape) {
    var res = mesh.shader.resources;
    res.uTexture = tex.source;
    res.effect.uniforms.uParams.set(params);
    if (shape) res.effect.uniforms.uShape.set(shape);
    res.effect.update();
  }
  function blurPass(src, dst, dx, dy, taps, vertical) {
    var tex = src.entry().tex;
    if (!blurQuad) {
      blurQuad = quad(blurFragment, tex);
      blurQuad.stage = new P.Container();
      blurQuad.stage.addChild(blurQuad);
    }
    bindQuad(blurQuad, tex, [dx / src.width, dy / src.height, taps, 0]);
    blurQuad.scale.set(dst.width, dst.height);
    // Horizontal scratch is consumed immediately. The vertical result must survive
    // subsequent shade/mask draws, including reads made before compositing.
    var target = dst.rt;
    if (vertical) {
      if (!dst.blurBase) {
        var rt = P.RenderTexture.create({ width: dst.width, height: dst.height });
        dst.blurBase = new P.Sprite(rt);
        dst.blurEntry = { tex: rt, frames: new Map(), k: 1, full: [dst.width, dst.height] };
      }
      target = dst.blurEntry.tex;
      dst.cont.removeChildren();
      dst.ctx.g = null;
      dst.ctx.par = dst.cont;
      dst.cont.addChild(dst.blurBase);
    }
    app.renderer.render({ container: blurQuad.stage, target, clear: true, clearColor: [0, 0, 0, 0] });
    dst.dirty = target !== dst.rt;
    stats.layerRenders++;
    passes++;
  }
  function shaderBlur(src, tmp, dst, r) {
    if (!SHADERS || !active || !src.__glLayer || !tmp.__glLayer || !dst.__glLayer) return false;
    var taps = Math.max(1, Math.min(8, Math.ceil(r)));
    blurPass(src, tmp, r / taps, 0, taps);
    blurPass(tmp, dst, 0, r / taps, taps, true);
    return true;
  }
  function shaderWarp(src, cx, cy, radius, params, shape) {
    if (!SHADERS || !active || !src.__glLayer) return false;
    var tex = src.entry().tex;
    var mesh = warpQuads[warps] || (warpQuads[warps] = quad(warpFragment, tex));
    warps++;
    bindQuad(mesh, tex, params, shape);
    mesh.scale.set(2 * radius);
    mesh.position.set(cx - radius, cy - radius);
    ctxGL.place(mesh);
    ctxGL.g = null;
    return true;
  }

  /* placing objects, in draw order */
  C.place = function (o) {
    if (this === ctxGL) finishRun();
    var b = BLEND[this.gco];
    if (!b) miss('gco:' + this.gco);
    o.blendMode = b || 'normal';
    this.par.addChild(o);
    if (this.layer) this.layer.dirty = true;
    stats.objects++;
  };
  C.graphics = function () {
    // Consecutive paths share one Graphics while the blend mode and the clip stay the same.
    var ch = this.par.children;
    if (this.g && ch[ch.length - 1] === this.g) return this.g;
    var g = take('graphics');
    this.place(g);
    this.g = g;
    return g;
  };
  C.sprite = function (t, m, alpha, tint) {
    if (RETAIN && this === ctxGL && scope) return retainedSprite(this, t, m, alpha, tint);
    var s = take('sprite');
    s.texture = t;
    s.tint = tint == null ? 0xffffff : tint;
    s.alpha = alpha;
    if (!pixMat) pixMat = new P.Matrix();
    pixMat.set(m[0], m[1], m[2], m[3], m[4], m[5]);
    s.setFromMatrix(pixMat);
    this.place(s);
    this.g = null;
    return s;
  };

  /* paths, kept in device pixels */
  C.pt = function (x, y) {
    var m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  };
  C.scaleOf = function () {
    var m = this.m;
    return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  };
  C.beginPath = function () {
    this.path = [];
    this.cur = null;
  };
  C.moveTo = function (x, y) {
    var p = this.pt(x, y);
    this.cur = { pts: [p[0], p[1]], closed: false };
    this.path.push(this.cur);
  };
  C.lineTo = function (x, y) {
    if (!this.cur) return this.moveTo(x, y);
    var p = this.pt(x, y);
    this.cur.pts.push(p[0], p[1]);
  };
  C.closePath = function () {
    if (!this.cur) return;
    this.cur.closed = true;
    var p = this.cur.pts;
    this.cur = { pts: [p[0], p[1]], closed: false };
    this.path.push(this.cur);
  };
  C.rect = function (x, y, w, h) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  };
  C.roundRect = function (x, y, w, h) {
    this.rect(x, y, w, h);
  };
  C.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    var TAU = Math.PI * 2,
      sweep = a1 - a0;
    if (!ccw) sweep = sweep >= TAU ? TAU : ((sweep % TAU) + TAU) % TAU;
    else sweep = -sweep >= TAU ? -TAU : -(((-sweep % TAU) + TAU) % TAU);
    var dev = Math.max(rx, ry) * this.scaleOf(),
      n = Math.max(2, Math.min(256, Math.ceil(Math.abs(sweep) * Math.sqrt(Math.max(1, dev)) * 1.1))),
      cr = Math.cos(rot || 0),
      sr = Math.sin(rot || 0);
    for (var i = 0; i <= n; i++) {
      var a = a0 + (sweep * i) / n,
        ex = rx * Math.cos(a),
        ey = ry * Math.sin(a),
        px = x + ex * cr - ey * sr,
        py = y + ex * sr + ey * cr;
      // An arc joins the current point with a line, as in Canvas2D.
      this.lineTo(px, py);
    }
  };
  C.arc = function (x, y, r, a0, a1, ccw) {
    this.ellipse(x, y, r, r, 0, a0, a1, ccw);
  };
  C.arcTo = function (x1, y1) {
    this.lineTo(x1, y1);
  };
  C.lastUser = function () {
    var p = this.cur.pts,
      inv = invert(this.m),
      x = p[p.length - 2],
      y = p[p.length - 1];
    return [inv[0] * x + inv[2] * y + inv[4], inv[1] * x + inv[3] * y + inv[5]];
  };
  C.quadraticCurveTo = function (cx, cy, x, y) {
    if (!this.cur) this.moveTo(cx, cy);
    var s = this.lastUser();
    for (var i = 1, n = 12; i <= n; i++) {
      var t = i / n,
        u = 1 - t;
      this.lineTo(u * u * s[0] + 2 * u * t * cx + t * t * x, u * u * s[1] + 2 * u * t * cy + t * t * y);
    }
  };
  C.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
    if (!this.cur) this.moveTo(c1x, c1y);
    var s = this.lastUser();
    for (var i = 1, n = 16; i <= n; i++) {
      var t = i / n,
        u = 1 - t;
      this.lineTo(
        u * u * u * s[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
        u * u * u * s[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y
      );
    }
  };

  // A Pixi fill or stroke style for a Canvas2D style at this alpha, or null if nothing would show.
  C.style = function (v, a) {
    if (v && typeof v === 'object' && madeFrom && madeFrom.has(v)) v = madeFrom.get(v);
    if (typeof v === 'string') {
      var c = color(v);
      return c && c[1] * a > 0 ? { color: c[0], alpha: c[1] * a } : null;
    }
    if (v instanceof Gradient) {
      if (!v.stops.length) return null;
      var ar = v.args,
        sc = this.scaleOf(),
        m = new P.Matrix(),
        base,
        inst;
      try {
        if (v.type === 'linear') {
          var s0 = this.pt(ar[0], ar[1]),
            s1 = this.pt(ar[2], ar[3]),
            dx = s1[0] - s0[0],
            dy = s1[1] - s0[1],
            dist = Math.sqrt(dx * dx + dy * dy);
          if (!(dist > 0)) return null;
          base = gradientBase(v, 'L', 0, 0, 0);
          // The canonical ramp runs 0..256 px along x: stretched to the gradient's length, turned and placed.
          m.scale(dist / GRAD_SIZE, 1);
          m.rotate(Math.atan2(dy, dx));
          m.translate(s0[0], s0[1]);
        } else {
          var c0 = this.pt(ar[0], ar[1]),
            c1 = this.pt(ar[3], ar[4]),
            r1 = ar[5] * sc;
          if (!(r1 > 0)) return null;
          base = gradientBase(v, 'R', (c0[0] - c1[0]) / r1, (c0[1] - c1[1]) / r1, (ar[2] * sc) / r1);
          // The canonical disc fills 256 px about its centre: scaled to the outer circle's box and placed.
          m.scale((2 * r1) / GRAD_SIZE, (2 * r1) / GRAD_SIZE);
          m.translate(c1[0] - r1, c1[1] - r1);
        }
      } catch (e) {
        miss('gradient');
        return null;
      }
      if (!base) return null;
      // Its own transform over the shared ramp texture (a FillGradient still, so Pixi clamps it at the edge).
      inst = Object.create(base);
      inst.transform = m;
      return { fill: inst, alpha: a * gradScale };
    }
    if (v instanceof Pattern) {
      var en = entryFor(v.src);
      if (!en) return null;
      try {
        /* One FillPattern per texture, kept (destroying one destroys its texture); it sets the texture's
           repeat. Each fill gets its own matrix: a FillPattern's own is shared by every fill made from it,
           so a pattern drawn twice in a frame at two scales (the mist's two layers) would take the last. */
        var fp = en.pattern || (en.pattern = new P.FillPattern(en.tex, v.rep)),
          m = this.m,
          pm = new P.Matrix(m[0], m[1], m[2], m[3], m[4], m[5]);
        if (v.m) pm.append(new P.Matrix(v.m.a, v.m.b, v.m.c, v.m.d, v.m.e, v.m.f));
        return { texture: fp.texture, matrix: pm, textureSpace: 'global', color: 0xffffff, alpha: a };
      } catch (e) {
        miss('pattern: ' + ((e && e.message) || e));
        return null;
      }
    }
    return null;
  };
  /* Gradient ramps, cached by their stops and shape. A new FillGradient paints a canvas (256 x 256 for a radial
     one) and uploads it: made for every gradient every frame, as at first, that was a texture upload per
     gradient per frame (a man's trodden gap in the wheat is one). Now each look is made once, and every use
     places the same texture with its own transform.
     gradAlpha (lag census, 2026-12-20): a look that fades (smoke as it builds and thins, a glow dying) changed
     its stops' alpha every frame, so it was a new 256 x 256 ramp painted and uploaded every frame, and the cache
     filled with them. The stops' highest alpha is taken out into the fill's alpha: the ramp is made once at full
     strength and the fade is the fill's alpha (the same pixels: a ramp is linear in its stops' alpha).
     ?gradAlpha=0 keys on the stops as they are, as before. */
  var GRAD_SIZE = 256,
    GRAD_ALPHA =
      typeof location === 'undefined' || !/[?&]gradAlpha=(0|false|off)(&|$)/i.test(location.search),
    gradScale = 1,
    gradCache = typeof Map === 'function' ? new Map() : null,
    /* gradKeep (Ivan's phone, #1077: a long battle ended in a white "A problem occurred" page): a radial ramp is
       a 256 x 256 canvas and its texture, about 0.5 MB, so 512 of them could hold ~256 MB. A touch screen keeps
       the 96 most recently used (~48 MB at most); ?gradKeep=N sets it. */
    GRAD_KEEP = (function () {
      var q = typeof location !== 'undefined' && /[?&]gradKeep=(\d+)(&|$)/.exec(location.search);
      if (q) return Math.max(8, +q[1]);
      var touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      return touch ? 96 : 512;
    })();
  function gradientBase(v, kind, ix, iy, ir) {
    var key = kind,
      list = [],
      top = 0;
    for (var i = 0; i < v.stops.length; i++) {
      var st = v.stops[i],
        c = color(st.color) || [0, 1];
      list.push({ offset: st.offset, c: c });
      if (c[1] > top) top = c[1];
    }
    gradScale = 1;
    if (GRAD_ALPHA && top > 0) {
      /* The stops' alpha in steps of 1/64 (a ramp has 256 levels): smoke writes each stop's alpha rounded to 3
         decimals, so the ratio between its stops shifts a little every frame and would still make a new ramp. */
      if (top < 1) gradScale = top;
      for (var k = 0; k < list.length; k++)
        list[k].c = [list[k].c[0], Math.round((list[k].c[1] / gradScale) * 64) / 64];
    }
    list.sort(function (p, q) {
      return p.offset - q.offset;
    });
    for (var j = 0; j < list.length; j++)
      key += '|' + list[j].offset.toFixed(4) + ':' + list[j].c[0] + ':' + list[j].c[1].toFixed(3);
    if (kind === 'R') key += '|' + ix.toFixed(3) + ',' + iy.toFixed(3) + ',' + ir.toFixed(3);
    var g = gradCache.get(key);
    if (g) {
      gradCache.delete(key); // most recently used last
      gradCache.set(key, g);
      return g;
    }
    var stops = list.map(function (s) {
      var c = s.c;
      return {
        offset: s.offset,
        color: new P.Color([((c[0] >> 16) & 255) / 255, ((c[0] >> 8) & 255) / 255, (c[0] & 255) / 255, c[1]])
      };
    });
    var h = GRAD_SIZE / 2;
    /* Pixi's own ramp floods its texture with the last stop's colour, which is harmless when that stop is
       clear (smoke, glows, the hit flash all match Canvas2D): only a ramp ending in colour (a vignette) needs
       the Canvas2D-painted one, which costs more to make (Kit, #1049). */
    if (kind === 'R' && RADIAL_FIX && list.length && list[list.length - 1].c[1] > 0) {
      g = radialRamp(list, ix, iy, ir);
      if (g) {
        stats.gradients++;
        gradCache.set(key, g);
        trimGradients();
        return g;
      }
    }
    g =
      kind === 'L'
        ? new P.FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: GRAD_SIZE, y: 0 },
            colorStops: stops,
            textureSpace: 'global'
          })
        : new P.FillGradient({
            type: 'radial',
            center: { x: h + ix * h, y: h + iy * h },
            innerRadius: ir * h,
            outerCenter: { x: h, y: h },
            outerRadius: h,
            colorStops: stops,
            textureSpace: 'global'
          });
    g.buildGradient();
    stats.gradients++;
    gradCache.set(key, g);
    trimGradients();
    return g;
  }
  function trimGradients() {
    if (gradCache.size > GRAD_KEEP) {
      var old = gradCache.keys().next().value,
        og = gradCache.get(old);
      gradCache.delete(old);
      // Uses this frame still hold its texture: let it go once the frame has drawn.
      frameFills.push(og);
    }
  }
  /* webglRadial: the canonical radial ramp (outer circle filling the 256 px square, inner circle at (ix, iy)
     and radius ir in units of the outer radius) painted by Canvas2D itself on a clear canvas, so the inside of
     the inner circle stays clear and the pad beyond the outer circle is the last stop, exactly as Canvas2D.
     A FillGradient still (the instance's transform places it), with this texture in place of its own; its
     buildGradient then does nothing. */
  function radialRamp(list, ix, iy, ir) {
    if (typeof document === 'undefined') return null;
    var h = GRAD_SIZE / 2,
      cv = document.createElement('canvas');
    cv.width = cv.height = GRAD_SIZE;
    var c2 = cv.getContext('2d');
    if (!c2) return null;
    var rg = c2.createRadialGradient(h + ix * h, h + iy * h, Math.max(0, ir * h), h, h, h);
    for (var i = 0; i < list.length; i++) {
      var c = list[i].c;
      rg.addColorStop(
        Math.max(0, Math.min(1, list[i].offset)),
        'rgba(' + ((c[0] >> 16) & 255) + ',' + ((c[0] >> 8) & 255) + ',' + (c[0] & 255) + ',' + c[1] + ')'
      );
    }
    c2.fillStyle = rg;
    c2.fillRect(0, 0, GRAD_SIZE, GRAD_SIZE);
    var g = new P.FillGradient({
      type: 'radial',
      center: { x: h, y: h },
      innerRadius: 0,
      outerCenter: { x: h, y: h },
      outerRadius: h,
      colorStops: [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 1, color: 'rgba(0,0,0,0)' }
      ],
      textureSpace: 'global'
    });
    g.texture = new P.Texture({ source: new P.CanvasSource({ resource: cv, addressMode: 'clamp-to-edge' }) });
    g.transform = new P.Matrix();
    g.buildGradient(); // a no-op now: it builds only when it has no texture
    return g;
  }
  function solidSubs(path) {
    return path.filter(function (s) {
      return s.pts.length >= 6;
    });
  }
  C.fill = function (a, b) {
    var rule = typeof a === 'string' ? a : b;
    var st = this.style(this._fill, this.alpha);
    if (!st) return;
    var subs = solidSubs(this.path);
    if (!subs.length) return;
    var g = this.graphics();
    if (rule === 'evenodd' && subs.length > 1) {
      g.poly(subs[0].pts, true).fill(st);
      for (var i = 1; i < subs.length; i++) g.poly(subs[i].pts, true).cut();
      return;
    }
    for (var j = 0; j < subs.length; j++) g.poly(subs[j].pts, true).fill(st);
  };
  C.stroke = function () {
    var st = this.style(this._stroke, this.alpha);
    if (!st) return;
    var sc = this.scaleOf(),
      w = this.lineWidth * sc;
    if (!(w > 0)) return;
    // FINE: thin lines gain most (x FINE), thick ones at most (FINE - 1) x 2.5 px.
    if (FINE !== 1) w += (FINE - 1) * Math.min(w, 2.5);
    st.width = Math.max(0.5, w);
    st.cap = this.lineCap;
    st.join = this.lineJoin;
    if (SEG && !this.dash.length && st.color != null && this.segments(st, w)) return;
    var g = this.graphics(),
      dash = this.dash.length
        ? this.dash.map(function (d) {
            return d * sc;
          })
        : null;
    for (var i = 0; i < this.path.length; i++) {
      var s = this.path[i],
        p = s.pts;
      if (p.length < 4) continue;
      if (s.closed) p = p.concat([p[0], p[1]]);
      if (dash) dashed(g, p, dash, this.lineDashOffset * sc, st);
      else g.poly(p, false).stroke(st);
    }
  };
  /* A path of many short straight lines (the crops' stems: thousands a frame) as one mesh of quads, built
     straight into its buffers. As Graphics strokes each one is its own tessellated stroke with round caps,
     which is what made walking through wheat chug. Caps are squared off (half the width past each end): at
     a pixel or two wide they look the same. False when the path is anything else. */
  var meshes = [],
    meshesUsed = 0;
  C.segments = function (st, w) {
    var path = this.path,
      n = 0;
    for (var i = 0; i < path.length; i++) {
      var q = path[i].pts;
      if (q.length === 4 && !path[i].closed) n++;
      else if (q.length > 2 || path[i].closed) return false;
    }
    if (n < 32) return false;
    var m = meshes[meshesUsed];
    if (!m) {
      m = meshes[meshesUsed] = {
        pos: new Float32Array(0),
        uv: null,
        idx: null,
        geo: null,
        mesh: null,
        cap: 0
      };
    }
    meshesUsed++;
    if (m.cap < n) {
      var cap = Math.max(n, Math.ceil(m.cap * 1.5), 256);
      m.pos = new Float32Array(cap * 8);
      m.uv = new Float32Array(cap * 8);
      m.idx = new Uint32Array(cap * 6);
      for (var k = 0; k < cap; k++) {
        var b = k * 4,
          o = k * 6;
        m.idx[o] = b;
        m.idx[o + 1] = b + 1;
        m.idx[o + 2] = b + 2;
        m.idx[o + 3] = b;
        m.idx[o + 4] = b + 2;
        m.idx[o + 5] = b + 3;
      }
      m.cap = cap;
      if (m.mesh) m.mesh.destroy({ children: false, texture: false });
      m.geo = new P.MeshGeometry({ positions: m.pos, uvs: m.uv, indices: m.idx });
      m.mesh = new P.Mesh({ geometry: m.geo, texture: WHITE });
    }
    var pos = m.pos,
      hw = Math.max(0.5, w) / 2,
      j = 0;
    for (var s2 = 0; s2 < path.length; s2++) {
      var p = path[s2].pts;
      if (p.length !== 4) continue;
      var x0 = p[0],
        y0 = p[1],
        x1 = p[2],
        y1 = p[3],
        dx = x1 - x0,
        dy = y1 - y0,
        len = Math.sqrt(dx * dx + dy * dy) || 1,
        ux = (dx / len) * hw,
        uy = (dy / len) * hw;
      // Ends pushed out by half the width (the cap), sides by half the width (the normal).
      x0 -= ux;
      y0 -= uy;
      x1 += ux;
      y1 += uy;
      pos[j] = x0 - uy;
      pos[j + 1] = y0 + ux;
      pos[j + 2] = x1 - uy;
      pos[j + 3] = y1 + ux;
      pos[j + 4] = x1 + uy;
      pos[j + 5] = y1 - ux;
      pos[j + 6] = x0 + uy;
      pos[j + 7] = y0 - ux;
      j += 8;
    }
    // Only the quads in use are drawn: the index buffer is cut to them.
    var geo = m.geo;
    geo.positions = pos;
    geo.indices = m.idx.subarray(0, n * 6);
    geo.getBuffer('aPosition').update();
    var me = m.mesh;
    me.tint = st.color;
    me.alpha = st.alpha;
    me.visible = true;
    this.place(me);
    this.g = null;
    return true;
  };
  function dashed(g, p, dash, off, st) {
    var total = 0;
    for (var k = 0; k < dash.length; k++) total += dash[k];
    if (!(total > 0)) return g.poly(p, false).stroke(st);
    var di = 0,
      left = dash[0],
      on = true;
    off = ((off % total) + total) % total;
    while (off > 0) {
      if (off >= left) {
        off -= left;
        di = (di + 1) % dash.length;
        left = dash[di];
        on = !on;
      } else {
        left -= off;
        off = 0;
      }
    }
    var px = p[0],
      py = p[1],
      run = on ? [px, py] : null;
    for (var i = 2; i < p.length; i += 2) {
      var x = p[i],
        y = p[i + 1],
        len = Math.hypot(x - px, y - py),
        t = 0;
      while (len - t > left) {
        t += left;
        var qx = px + ((x - px) * t) / len,
          qy = py + ((y - py) * t) / len;
        if (on) {
          run.push(qx, qy);
          if (run.length >= 4) g.poly(run, false).stroke(st);
          run = null;
        } else run = [qx, qy];
        on = !on;
        di = (di + 1) % dash.length;
        left = dash[di];
      }
      left -= len - t;
      if (on) run.push(x, y);
      px = x;
      py = y;
    }
    if (on && run && run.length >= 4) g.poly(run, false).stroke(st);
  }
  C.withRect = function (x, y, w, h, fn) {
    var path = this.path,
      cur = this.cur;
    this.beginPath();
    this.rect(x, y, w, h);
    fn.call(this);
    this.path = path;
    this.cur = cur;
  };
  C.fillRect = function (x, y, w, h) {
    if (!w || !h) return;
    var c = typeof this._fill === 'string' ? color(this._fill) : null;
    if (c) {
      if (!(c[1] * this.alpha > 0)) return;
      // A tinted white quad: it batches with the sprites.
      this.sprite(WHITE, mul(this.m, w / WHITE.width, 0, 0, h / WHITE.height, x, y), c[1] * this.alpha, c[0]);
      return;
    }
    this.withRect(x, y, w, h, this.fill);
  };
  C.strokeRect = function (x, y, w, h) {
    this.withRect(x, y, w, h, this.stroke);
  };
  C.clearRect = function (x, y, w, h) {
    // Clearing the whole screen before anything is drawn is the frame's own clear; any other clear erases.
    var p0 = this.pt(x, y),
      p1 = this.pt(x + w, y + h),
      L = this.layer;
    // A layer cleared whole starts again empty (lowCanvas in lab.js does this before each use).
    if (
      L &&
      Math.min(p0[0], p1[0]) <= 0 &&
      Math.min(p0[1], p1[1]) <= 0 &&
      Math.max(p0[0], p1[0]) >= L.width &&
      Math.max(p0[1], p1[1]) >= L.height
    ) {
      this.root.removeChildren();
      this.par = this.root;
      this.g = null;
      L.dirty = true;
      return;
    }
    if (
      !L &&
      rootC.children.length === 0 &&
      Math.min(p0[0], p1[0]) <= 0 &&
      Math.min(p0[1], p1[1]) <= 0 &&
      Math.max(p0[0], p1[0]) >= W &&
      Math.max(p0[1], p1[1]) >= H
    )
      return;
    var gco = this.gco,
      f = this._fill,
      a = this.alpha;
    this.gco = 'destination-out';
    this.g = null;
    this._fill = '#000';
    this.alpha = 1;
    this.fillRect(x, y, w, h);
    this._fill = f;
    this.alpha = a;
    this.gco = gco;
    this.g = null;
  };
  C.clip = function (a, b) {
    if (this === ctxGL) finishRun();
    var rule = typeof a === 'string' ? a : b,
      subs = solidSubs(this.path),
      mask = take('graphics');
    if (subs.length) {
      mask.poly(subs[0].pts, true).fill(0xffffff);
      for (var i = 1; i < subs.length; i++)
        if (rule === 'evenodd') mask.poly(subs[i].pts, true).cut();
        else mask.poly(subs[i].pts, true).fill(0xffffff);
    }
    var holder = takeHolder();
    holder.addChild(mask);
    holder.mask = mask;
    this.par.addChild(holder);
    this.par = holder;
    this.g = null;
  };

  C.drawImage = function (img, a, b, c, d, e, f, g, h) {
    if (!img) return;
    var en = entryFor(img);
    if (!en) return;
    var full = en.full,
      sx = 0,
      sy = 0,
      sw = full[0],
      sh = full[1],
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
      dw = sw;
      dh = sh;
    }
    if (!(sw > 0 && sh > 0 && dw && dh)) return;
    var t = frameTex(en, sx, sy, sw, sh);
    if (!t) return;
    // Where the frame was cut at the source's edge, place what is left where it falls.
    var k = en.k,
      kx = dw / sw,
      ky = dh / sh,
      ox = (t.frame.x / k - sx) * kx,
      oy = (t.frame.y / k - sy) * ky,
      tint = this.tint ? (color(this.tint) || [0])[0] : null;
    this.sprite(t, mul(this.m, kx / k, 0, 0, ky / k, dx + ox, dy + oy), this.alpha, tint);
  };

  /* text */
  function parseFont(f) {
    var m = /([\d.]+)px\s+(.+)$/i.exec(f || '10px sans-serif');
    return {
      size: m ? +m[1] : 10,
      family: m ? m[2].replace(/['"]/g, '') : 'sans-serif',
      weight: /\bbold\b|\b[6-9]00\b/i.test(f) ? 'bold' : 'normal'
    };
  }
  C.text = function (t, x, y, kind) {
    t = String(t);
    if (!t) return;
    var style = kind === 'fill' ? this._fill : this._stroke,
      c = color(typeof style === 'string' ? style : '#fff');
    if (!c || !(c[1] * this.alpha > 0)) return;
    var sc = this.scaleOf(),
      key = this.font + '|' + kind + '|' + (kind === 'stroke' ? this.lineWidth : ''),
      ts = textCache.get(key);
    if (!ts) {
      var fnt = parseFont(this.font);
      ts = new P.TextStyle({
        fontFamily: fnt.family,
        fontSize: fnt.size,
        fontWeight: fnt.weight,
        fill: kind === 'fill' ? 0xffffff : 0x000000,
        stroke: kind === 'stroke' ? { color: 0xffffff, width: this.lineWidth } : undefined
      });
      textCache.set(key, ts);
    }
    var o = take('text');
    if (o.style !== ts) o.style = ts;
    if (o.text !== t) o.text = t;
    var res = Math.max(1, Math.min(4, Math.round(sc * 2) / 2));
    if (o.resolution !== res) o.resolution = res;
    o.tint = c[0];
    o.alpha = c[1] * this.alpha;
    var al = this.textAlign,
      bl = this.textBaseline;
    o.anchor.set(
      al === 'center' ? 0.5 : al === 'right' || al === 'end' ? 1 : 0,
      bl === 'middle' ? 0.5 : bl === 'top' || bl === 'hanging' ? 0 : bl === 'bottom' ? 1 : 0.78
    );
    if (!pixMat) pixMat = new P.Matrix();
    var m = mul(this.m, 1, 0, 0, 1, x, y);
    pixMat.set(m[0], m[1], m[2], m[3], m[4], m[5]);
    o.setFromMatrix(pixMat);
    // Text on the screen itself goes over the FXAA pass, sharp (text inside a group or a layer stays put).
    var par = this.par;
    if (CRISP_TEXT && textC && this === ctxGL && par === rootC) this.par = textC;
    this.place(o);
    this.par = par;
    this.g = null;
  };
  C.fillText = function (t, x, y) {
    this.text(t, x, y, 'fill');
  };
  C.strokeText = function (t, x, y) {
    this.text(t, x, y, 'stroke');
  };

  var ctxGL = null;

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
  function win() {
    return typeof window !== 'undefined' ? window : globalThis;
  }
  // Can this browser make a WebGL context? The test context is let go at once. No document (Node checks): no.
  function glProbe() {
    if (typeof document === 'undefined' || !document.createElement) return false;
    try {
      var c = document.createElement('canvas'),
        gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  }
  function init(canvas) {
    if (!ON || host || typeof document === 'undefined') return;
    host = canvas;
    markDrawing();
    loadScript(PIXI_URL, function (err) {
      if (err || !win().PIXI) return fail(err || new Error('no PIXI'));
      P = win().PIXI;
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
          antialias: MSAA,
          backgroundColor: 0x0e1511,
          useBackBuffer: true, // saturation and soft-light (hit feel, weather) read what is under them
          textureGCActive: false, // it would re-upload ground tiles from emptied canvases
          autoStart: false,
          sharedTicker: false
        })
        .then(function () {
          if (app.ticker) app.ticker.stop();
          glCanvas = app.canvas;
          glCanvas.className = 'braid-gl';
          glCanvas.setAttribute('aria-hidden', 'true');
          var st = glCanvas.style;
          st.position = 'absolute';
          st.pointerEvents = 'none';
          st.background = '#0e1511';
          host.parentNode.insertBefore(glCanvas, host);
          /* glLost (review of #1042, 2026-12-20): a phone can take the WebGL context away (the page
             backgrounded, memory pressure). fail() only ran at startup, so the lab went on drawing into a dead
             context: a blank map, no fallback. Now a lost context turns the renderer off for this page, and
             draw() (lab.js) draws the next frame with Canvas2D as ?webgl=0 does. A reload gets Pixi again.
             ?glLost=0: as before (Pixi may restore the context itself). */
          if (GL_LOST)
            glCanvas.addEventListener('webglcontextlost', function (ev) {
              if (ev && ev.preventDefault) ev.preventDefault();
              fail(new Error('webgl context lost'));
            });
          if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
          host.style.background = 'transparent';
          rootC = new P.Container();
          textC = new P.Container();
          WHITE = P.Texture.WHITE;
          var gl = app.renderer.gl;
          ctxGL = new Ctx(rootC, null);
          initPainters();
          var bm = app.renderer.state && app.renderer.state.blendModesMap;
          if (gl && bm) {
            bm['destination-in'] = [gl.ZERO, gl.SRC_ALPHA];
            bm['source-in'] = [gl.DST_ALPHA, gl.ZERO];
            bm['source-atop'] = [gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA];
          }
          stats.ready = true;
          stats.renderer = app.renderer.name || app.renderer.type;
          stats.astc = !!(gl && gl.getExtension('WEBGL_compressed_texture_astc'));
          // The lab canvas is only the input surface now: cleared once, then left alone.
          var hc = host.getContext('2d');
          hc.setTransform(1, 0, 0, 1, 0, 0);
          hc.clearRect(0, 0, host.width, host.height);
        })
        .catch(fail);
    });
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
  // Start a frame: true when draw() should draw to ctx() (Pixi), false to draw with Canvas2D as before.
  function begin() {
    active = !!(ON && stats.ready && app && !failed);
    if (!active) return false;
    var w = host.width,
      h = host.height;
    if (w !== W || h !== H) {
      W = w;
      H = h;
      app.renderer.resize(w, h);
    }
    var st = glCanvas.style;
    st.left = host.offsetLeft + 'px';
    st.top = host.offsetTop + 'px';
    st.width = host.offsetWidth + 'px';
    st.height = host.offsetHeight + 'px';
    st.transform = host.style.transform; // hitFeel shake moves both
    // Last frame's objects go back to their pools.
    rootC.removeChildren();
    if (textC) textC.removeChildren();
    if (sceneBase && !flattened) {
      sceneBase.destroy(true);
      sceneBase = null;
    }
    flattened = false;
    epoch++;
    if (painters) painters.begin();
    scope = '';
    reused = unchanged = created = passes = warps = 0;
    for (var hi = 0; hi < holdersUsed; hi++) {
      holders[hi].removeChildren();
      holders[hi].mask = null;
      holders[hi].filters = null;
    }
    holdersUsed = 0;
    meshesUsed = 0;
    used.sprite = used.graphics = used.text = 0;
    frameFills.forEach(function (g) {
      if (g.destroy) g.destroy();
    });
    frameFills = [];
    stats.objects = 0;
    for (var li = 0; li < layerList.length; li++) {
      layerList[li].cont.removeChildren();
      layerList[li].ctx.reset();
    }
    /* Snapshots: a size not used last frame is let go, and of a size used, only as many as were used are kept.
       (A blast's warp grows every frame: kept by size, every size it passed through stayed on the GPU.) */
    for (var sk in snapPool) {
      var list = snapPool[sk],
        keep = snapUsed[sk] || 0;
      for (var si = keep; si < list.length; si++) list[si].free();
      list.length = keep;
      if (!keep) delete snapPool[sk];
      snapUsed[sk] = 0;
    }
    ctxGL.reset();
    return true;
  }
  function end() {
    if (!active) return;
    var t0 = performance.now();
    retireRuns();
    if (painters) painters.end();
    if (FXAA) fxaaRender();
    else app.renderer.render(rootC);
    /* hitchLog (lab.js ?hitchLog=1): read one pixel back so the CPU waits for the GPU to finish this frame;
       the render call plus that wait is the frame's GPU time (Safari has no GPU timer). It costs a stall, so
       only with the log on. */
    if (GPU_SYNC) {
      var gl = app.renderer.gl;
      if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
      timing.gpuLast = performance.now() - t0;
    }
    timing.render += performance.now() - t0;
    // Release sampler references before the snapshot pool or a resized layer frees its target.
    for (var wq = 0; wq < warps; wq++) warpQuads[wq].shader.resources.uTexture = WHITE.source;
    if (blurQuad) blurQuad.shader.resources.uTexture = WHITE.source;
    // Static canvases (ground tiles) are on the GPU now: their pixels on the CPU are let go.
    for (var i = 0; i < toFree.length; i++) {
      var c = toFree[i],
        e = plain.get(c);
      if (e && !e.freed) {
        e.freed = true;
        c.width = c.height = 1;
        stats.plain.freedCanvases++;
      }
    }
    toFree.length = 0;
    for (var kf = 0; kf < ktxToFree.length; kf++) ktxDropCpu(ktxToFree[kf]);
    ktxToFree.length = 0;
    ktxTrim();
    trim('sprite');
    trim('graphics');
    trim('text');
    active = false;
  }
  // A big frame (zoomed out) can leave many pooled objects idle: let most of them go.
  function trim(kind) {
    var list = pools[kind];
    if (list.length > used[kind] * 2 + 256) {
      list.splice(used[kind] + 256).forEach(function (o) {
        o.destroy();
      });
    }
  }
  /* ---- layers: offscreen canvases on the GPU ----
     lab.js's player-view effects (fog shade, soft cone) blur and mask the scene in small offscreen canvases.
     Under ?webgl=1 those are layers: a context like the frame's that draws into a render texture. A layer is
     rendered when it is drawn somewhere (as Canvas2D copies a canvas's pixels at drawImage), so later draws
     into it do not change what was drawn before. Its texture is kept between frames (wispMask reads last
     frame's). Nothing comes back to the CPU. */
  var layers = Object.create(null),
    layerList = [];
  function Layer(cont) {
    this.__glLayer = true;
    this.cont = cont; // null: a snapshot, already rendered
    this.ctx = cont ? new Ctx(cont, this) : null;
    if (this.ctx && painters && SHADERS) this.ctx.painters = painters;
    this.width = 0;
    this.height = 0;
    this.rt = null;
    this.en = null;
    this.dirty = false;
  }
  Layer.prototype.getContext = function () {
    return this.ctx;
  };
  Layer.prototype.size = function (w, h) {
    w = Math.max(1, w | 0);
    h = Math.max(1, h | 0);
    if (this.rt && this.width === w && this.height === h) return;
    if (this.blurBase) {
      this.blurBase.destroy();
      this.blurEntry.frames.forEach(function (t) {
        t.destroy(false);
      });
      this.blurEntry.tex.destroy(true);
      this.blurBase = this.blurEntry = null;
    }
    if (this.rt) {
      if (this.en)
        this.en.frames.forEach(function (t) {
          t.destroy(false);
        });
      this.rt.destroy(true);
    }
    this.width = w;
    this.height = h;
    this.rt = P.RenderTexture.create({ width: w, height: h });
    this.en = null;
    this.dirty = !!this.cont;
  };
  Layer.prototype.free = function () {
    if (this.en)
      this.en.frames.forEach(function (t) {
        t.destroy(false);
      });
    if (this.rt) this.rt.destroy(true);
    this.rt = this.en = null;
    stats.snapshotTextures--;
  };
  Layer.prototype.entry = function () {
    if (!this.rt) return null;
    // A single base needs no copy. Overlays render to a different target so
    // downstream layers can still sample the pristine blur without feedback.
    if (this.blurBase && this.cont.children.length === 1 && this.cont.children[0] === this.blurBase)
      return this.blurEntry;
    if (this.dirty && this.cont) {
      app.renderer.render({ container: this.cont, target: this.rt, clear: true, clearColor: [0, 0, 0, 0] });
      this.dirty = false;
      stats.layerRenders++;
    }
    if (!this.en) this.en = { tex: this.rt, frames: new Map(), k: 1, full: [this.width, this.height] };
    return this.en;
  };
  function layer(name, w, h) {
    var L = layers[name];
    if (!L) {
      L = layers[name] = new Layer(new P.Container());
      layerList.push(L);
    }
    L.size(w, h);
    return L;
  }

  /* The scene drawn so far this frame, as a layer (GPU, ?webglFx default) or a Canvas2D canvas (?webglFx=0),
     for the effects that blur or bend it. Each call this frame gets its own texture: what was drawn from an
     earlier one keeps its pixels. */
  var snapPool = Object.create(null),
    snapUsed = Object.create(null);
  function snapshotLayer(tw, th) {
    var key = tw + 'x' + th,
      list = snapPool[key] || (snapPool[key] = []),
      i = snapUsed[key] || 0;
    snapUsed[key] = i + 1;
    var L = list[i];
    if (!L) {
      L = list[i] = new Layer(null);
      L.size(tw, th);
      stats.snapshotTextures++;
    }
    return L;
  }
  /* The scene drawn so far this frame, as a Canvas2D canvas, for the effects that blur or bend it: scale of
     the device pixels, and the rect in device pixels (default: all). */
  var snapRt = Object.create(null),
    snapM = null;
  // Freeze the already painted prefix once on the first scene read. Subsequent
  // effects and final presentation see the same pixels in the same order.
  // Never flatten inside a clip/group, or sample the current render target.
  var sceneBase = null,
    flattened = false;
  function freezeScene() {
    if (!FLATTEN || !FX || flattened || ctxGL.par !== rootC || !rootC.children.length) return;
    if (!sceneBase) sceneBase = P.RenderTexture.create({ width: W, height: H, antialias: MSAA });
    else if (sceneBase.width !== W || sceneBase.height !== H) sceneBase.resize(W, H);
    app.renderer.render({
      container: rootC,
      target: sceneBase,
      clear: true,
      clearColor: [0.055, 0.082, 0.067, 1]
    });
    rootC.removeChildren();
    var base = take('sprite');
    base.texture = sceneBase;
    base.tint = 0xffffff;
    base.setFromMatrix(new P.Matrix());
    rootC.addChild(base);
    ctxGL.g = null;
    flattened = true;
  }
  function snapshot(scale, x, y, w, h) {
    if (!active) return null;
    var t0 = performance.now();
    if (x == null) {
      x = 0;
      y = 0;
      w = W;
      h = H;
    }
    var tw = Math.max(1, Math.ceil(w * scale)),
      th = Math.max(1, Math.ceil(h * scale)),
      key = tw + 'x' + th,
      L = FX ? snapshotLayer(tw, th) : null,
      rt = L ? L.rt : snapRt[key];
    if (!rt) {
      var keys = Object.keys(snapRt);
      if (keys.length > 6) {
        snapRt[keys[0]].destroy(true);
        delete snapRt[keys[0]];
      }
      rt = snapRt[key] = P.RenderTexture.create({ width: tw, height: th });
    }
    finishRun();
    freezeScene();
    if (!snapM) snapM = new P.Matrix();
    snapM.set(scale, 0, 0, scale, -x * scale, -y * scale);
    app.renderer.render({
      container: rootC,
      target: rt,
      clear: true,
      clearColor: [0.055, 0.082, 0.067, 1],
      transform: snapM
    });
    if (L) {
      timing.snap += performance.now() - t0;
      stats.snapshots++;
      return L;
    }
    var c = app.renderer.extract.canvas({ target: rt });
    timing.snap += performance.now() - t0;
    stats.snapshots++;
    return c;
  }

  /* The scene drawn so far, w x h pixels read back to the CPU (RGBA bytes): the body camera's exposure meter
     (camera.js), at most every 0.2 s. Never per frame. */
  var meterRt = null,
    meterM = null;
  function meter(w, h) {
    if (!active) return null;
    if (!meterRt || meterRt.width !== w || meterRt.height !== h) {
      if (meterRt) meterRt.destroy(true);
      meterRt = P.RenderTexture.create({ width: w, height: h });
    }
    finishRun();
    freezeScene();
    if (!meterM) meterM = new P.Matrix();
    meterM.set(w / W, 0, 0, h / H, 0, 0);
    app.renderer.render({
      container: rootC,
      target: meterRt,
      clear: true,
      clearColor: [0.055, 0.082, 0.067, 1],
      transform: meterM
    });
    return app.renderer.extract.pixels({ target: meterRt }).pixels;
  }

  /* Draw and frame times, both flag states (lab.js frame()). */
  // Rolling interval window, sorted only when stats are requested.
  var intervals = new Float32Array(4096),
    samples = 0;
  function percentile(q) {
    if (!samples) return 0;
    var sorted = intervals.slice(0, Math.min(samples, intervals.length)).sort();
    return +sorted[Math.ceil(sorted.length * q) - 1].toFixed(2);
  }
  function time(drawMs, now) {
    timing.n++;
    timing.draw += drawMs;
    if (timing.lastAt) {
      var f = now - timing.lastAt;
      intervals[samples++ % intervals.length] = f;
      timing.frame += f;
      if (f > timing.worstFrame) timing.worstFrame = f;
    }
    timing.lastAt = now;
  }
  function report(reset) {
    var n = Math.max(1, timing.n),
      out = {
        nativePainters: painters ? painters.stats() : null,
        retained: RETAIN,
        sceneCached: flattened,
        scenePixels: sceneBase ? sceneBase.width * sceneBase.height : 0,
        shaders: SHADERS,
        antialias: AA,
        aaMode: AA_MODE,
        fine: FINE,
        crispText: CRISP_TEXT,
        runs: runs.size,
        reusedSprites: reused,
        unchangedTransforms: unchanged,
        newSprites: created,
        blurPasses: passes,
        warpPasses: warps,
        p95FrameMs: percentile(0.95),
        medianFrameMs: percentile(0.5),
        on: ON,
        ready: stats.ready,
        failed: stats.failed,
        renderer: stats.renderer,
        astc: stats.astc,
        half: HALF,
        frames: timing.n,
        drawMs: +(timing.draw / n).toFixed(2),
        frameMs: +(timing.frame / Math.max(1, n - 1)).toFixed(2),
        worstFrameMs: +timing.worstFrame.toFixed(1),
        renderMs: +(timing.render / n).toFixed(2),
        snapshotMs: +(timing.snap / n).toFixed(2),
        snapshotsTotal: stats.snapshots,
        layerRenders: stats.layerRenders,
        gradientsMade: stats.gradients,
        gradientsKept: gradCache ? gradCache.size : 0,
        gradientsKeep: GRAD_KEEP,
        snapshotTextures: stats.snapshotTextures,
        fx: FX,
        objects: stats.objects,
        ktx2: {
          loaded: stats.ktx2.loaded,
          failed: stats.ktx2.failed,
          pending: stats.ktx2.pending,
          format: stats.ktx2.format,
          MB: +(stats.ktx2.bytes / 1048576).toFixed(1),
          pageCopiesFreed: stats.ktx2.cpuFreed || 0,
          evicted: stats.ktx2.evicted || 0,
          budgetMB: Math.round(KTX_BUDGET / 1048576)
        },
        plain: {
          live: stats.plain.live,
          MB: +(stats.plain.bytes / 1048576).toFixed(1),
          uploads: stats.plain.uploads,
          freedCanvases: stats.plain.freedCanvases
        },
        unsupported: stats.unsupported
      };
    if (reset) samples = 0;
    if (reset) timing = { n: 0, draw: 0, frame: 0, render: 0, snap: 0, worstFrame: 0, lastAt: 0 };
    return out;
  }

  return {
    ON: ON,
    HALF: HALF,
    get FINE() {
      return FINE;
    },
    FXAA: FXAA,
    /* The line weight slider: live, FXAA only (MSAA and AA off keep the widths of before), kept per browser.
       Returns the weight in use. */
    setFine: function (v) {
      if (!FXAA) return FINE;
      FINE = clampFine(+v || 1);
      try {
        localStorage.setItem('braidLineWeight', String(FINE));
      } catch (e) {}
      return FINE;
    },
    init: init,
    begin: begin,
    end: end,
    ctx: function () {
      return ctxGL;
    },
    active: function () {
      return active;
    },
    shaderBlur: shaderBlur,
    shaderWarp: shaderWarp,
    snapshot: snapshot,
    meter: meter,
    // A GPU layer for lab.js's lowCanvas (null under ?webglFx=0 or when Pixi is not drawing this frame).
    layer: function (name, w, h) {
      return FX && active ? layer(name, w, h) : null;
    },
    release: release,
    // Debug: a layer's pixels as a canvas (reads back: never per frame).
    peek: function (name) {
      var L = layers[name];
      return L && L.rt ? app.renderer.extract.canvas({ target: L.entry().tex }) : null;
    },
    // Atlas stand-ins stay compressed unless this specific URL has failed.
    useSheets: function (im) {
      var entry = im && ktx[im.src];
      return ON && KTX && !failed && (!entry || entry.state !== 'failed');
    },
    // True once a stand-in's KTX2 has loaded (and starts its load).
    ready: function (im) {
      if (!P) return false;
      var e = ktxEntry(im);
      return !!(e && e.state === 'ready');
    },
    sheet: function (url, w, h) {
      return { src: abs(url), complete: true, naturalWidth: w, naturalHeight: h, __glSheet: true };
    },
    time: time,
    stats: report,
    /* preloadBar (lab.js): load a KTX2 stand-in's sheet and put it on the GPU now, not at its first draw; then
       done(ok, bytes on the GPU). Waits for Pixi and for the load. */
    warm: function (im, done) {
      (function wait() {
        if (failed || !ON) return done(false, 0);
        if (!P || !app || !stats.ready) return void setTimeout(wait, 50);
        var e = ktxEntry(im);
        if (!e || e.state === 'failed') return done(false, 0);
        if (e.state !== 'ready') return void setTimeout(wait, 30);
        var s = e.tex.source,
          bpp = /bc1|etc2-rgb8|bc4|eac-r11/.test(s.format) ? 0.5 : /rgba8|bgra8/.test(s.format) ? 4 : 1;
        try {
          if (app.renderer.texture && app.renderer.texture.initSource) app.renderer.texture.initSource(s);
        } catch (err) {
          return done(false, 0);
        }
        ktxDropCpu(e);
        done(
          true,
          Math.round(s.pixelWidth * s.pixelHeight * bpp * (s.mipLevelCount > 1 ? 4 / 3 : 1)),
          s.format
        );
      })();
    },
    // hitchLog (lab.js): running totals, cheap enough to read every frame: canvas uploads, KTX2 sheets loaded.
    counts: function () {
      return [stats.plain.uploads, stats.ktx2.loaded, timing.gpuLast];
    }
  };
});
