/* BRAID Lab GPU test (Ivan 2026-12-17): one button that runs the same scripted scenes under each renderer
 * setting and gives back a report to download. Canvas2D against Pixi, full-size against half-size soldier
 * sheets, antialiasing on against off.
 *
 * Renderer flags are read when the page loads, so each setting is its own page load: the plan and the
 * results so far live in sessionStorage, and the page reloads itself with the next setting's flags. A
 * setting whose page dies part way (an iPhone memory reset) is recorded as "page reset" and the test
 * goes on with the next one.
 *
 * Scenes, each measured for MEASURE_S after SETTLE_S: the map at fit with the battle running, the map at
 * 8x panning across it, and the player view walking. Frame intervals are timed here (requestAnimationFrame),
 * the same way under every setting; BraidGL.stats() adds draw time and texture memory where it has them.
 * Presentation only: nothing here changes the battle.
 */
(function () {
  'use strict';
  var KEY = 'braidGpuBench',
    QUICK = /[?&]benchQuick=1(&|$)/.test(location.search), // a short run, to check the test itself
    SETTLE_S = QUICK ? 0.5 : 2,
    MEASURE_S = QUICK ? 1.5 : 8,
    READY_S = 25,
    RENDER_FLAGS =
      /^(webgl|webglKtx|webglHalf|webglAA|webglFx|webglSeg|webglRetained|webglScene|webglShaders|webglNative)$/;
  var ARMS = [
    { id: 'canvas2d', label: 'Canvas2D', q: 'webgl=0' },
    { id: 'pixi-full-fxaa', label: 'Pixi, full sprites, FXAA', q: 'webgl=1&webglHalf=0&webglAA=fxaa' },
    { id: 'pixi-full-noaa', label: 'Pixi, full sprites, AA off', q: 'webgl=1&webglHalf=0&webglAA=0' },
    { id: 'pixi-small-fxaa', label: 'Pixi, small sprites, FXAA', q: 'webgl=1&webglHalf=1&webglAA=fxaa' },
    { id: 'pixi-small-noaa', label: 'Pixi, small sprites, AA off', q: 'webgl=1&webglHalf=1&webglAA=0' },
    // The multisampling AA of before (Ivan 12-17 swapped it for FXAA), for comparison.
    { id: 'pixi-small-msaa', label: 'Pixi, small sprites, MSAA', q: 'webgl=1&webglHalf=1&webglAA=msaa' }
  ];
  var SCENES = ['map fit', 'map 8x panning', 'player walking'];

  /* Why a screen came out grey (Ivan 2026-12-17: "find the cause of the grey screen too?"). Collected from page
     load (this script is not deferred, so it runs before the Lab's own scripts): page errors and rejected
     promises, console errors and warnings, files that failed to load, lost WebGL contexts, and every canvas the
     page makes (weakly held, so this does not keep them alive) to add up canvas memory. iOS Safari stops drawing
     a 2D canvas once all canvases together pass its canvas memory limit, and says so only in its own console. */
  var diag = { errors: [], failed: [], lost: 0, canvases: [] };
  function note(list, text) {
    text = String(text).slice(0, 200);
    if (list.length < 25 && list.indexOf(text) < 0) list.push(text);
  }
  // Only while a test is running (each setting reloads the page, so this is in place from load), so a normal
  // Lab page is left alone.
  var benchRunning = (function () {
    try {
      var p = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      return !!(p && p.running);
    } catch (e) {
      return false;
    }
  })();
  if (benchRunning) {
    window.addEventListener(
      'error',
      function (e) {
        var t = e.target;
        if (t && t !== window && (t.src || t.href))
          note(diag.failed, (t.tagName || '') + ' ' + (t.src || t.href));
        else
          note(
            diag.errors,
            'error: ' + (e.message || e) + (e.filename ? ' @ ' + e.filename + ':' + e.lineno : '')
          );
      },
      true
    );
    window.addEventListener('unhandledrejection', function (e) {
      var r = e.reason;
      note(diag.errors, 'rejected: ' + ((r && (r.message || r.stack)) || r));
    });
    window.addEventListener(
      'webglcontextlost',
      function () {
        diag.lost++;
      },
      true
    );
    // groupCollapsed: PixiJS puts its deprecation warnings' text there and the stack in a warn after it.
    ['error', 'warn', 'groupCollapsed'].forEach(function (lvl) {
      var orig = console[lvl];
      if (!orig) return;
      console[lvl] = function () {
        try {
          var text = Array.prototype.filter
            .call(arguments, function (a) {
              return !(typeof a === 'string' && /^[a-z-]+:[^;]*;/.test(a)); // %c style strings
            })
            .map(function (a) {
              return a && a.message ? a.message : typeof a === 'object' ? safeJson(a) : String(a);
            })
            .join(' ')
            .replace(/%[cs]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          // A bare stack trace says nothing on its own.
          if (text && !/^at /.test(text))
            note(diag.errors, (lvl === 'error' ? 'error' : 'warn') + ': ' + text);
        } catch (e) {}
        return orig.apply(console, arguments);
      };
    });
    function safeJson(a) {
      try {
        return JSON.stringify(a);
      } catch (e) {
        return String(a);
      }
    }
    // Images made in script (new Image) are not in the page, so their load errors never reach window: watch
    // each src as it is set. Fetches (Pixi loads KTX2 that way) by their status.
    try {
      var srcProp = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        enumerable: srcProp.enumerable,
        get: srcProp.get,
        set: function (v) {
          if (!this.__benchWatch) {
            this.__benchWatch = true;
            this.addEventListener('error', function () {
              note(diag.failed, 'IMG ' + this.src);
            });
          }
          srcProp.set.call(this, v);
        }
      });
    } catch (e) {}
    if (window.fetch) {
      var fetch0 = window.fetch;
      window.fetch = function (input) {
        var url = typeof input === 'string' ? input : (input && input.url) || String(input);
        return fetch0.apply(this, arguments).then(
          function (r) {
            if (!r.ok) note(diag.failed, r.status + ' ' + url);
            return r;
          },
          function (e) {
            note(diag.failed, 'fetch failed (' + ((e && e.message) || e) + ') ' + url);
            throw e;
          }
        );
      };
    }
    if (typeof WeakRef === 'function') {
      var make = document.createElement;
      document.createElement = function (tag) {
        var n = make.apply(document, arguments);
        if (diag.canvases.length < 4000 && String(tag).toLowerCase() === 'canvas')
          diag.canvases.push(new WeakRef(n));
        return n;
      };
    }
  }
  // Failed loads by HTTP status, where the browser reports it (Safari does not; there the error event above has them).
  function failedLoads() {
    var out = diag.failed.slice();
    try {
      performance.getEntriesByType('resource').forEach(function (r) {
        if (r.responseStatus >= 400) note(out, r.responseStatus + ' ' + r.name);
      });
    } catch (e) {}
    return out;
  }
  function canvasMemory() {
    var n = 0,
      px = 0,
      big = 0;
    diag.canvases.forEach(function (w) {
      var c = w.deref();
      if (!c || !c.width) return;
      n++;
      px += c.width * c.height;
      big = Math.max(big, c.width * c.height);
    });
    document.querySelectorAll('canvas').forEach(function (c) {
      if (
        diag.canvases.some(function (w) {
          return w.deref() === c;
        })
      )
        return;
      n++;
      px += c.width * c.height;
      big = Math.max(big, c.width * c.height);
    });
    // 4 bytes a pixel.
    return { canvases: n, MB: Math.round((px * 4) / 1048576), biggestMB: Math.round((big * 4) / 1048576) };
  }
  // Can the page still draw on a brand-new 2D canvas? If not, canvas memory is used up.
  function freshCanvasDraws() {
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 2;
      var g = c.getContext('2d');
      if (!g) return false;
      g.fillStyle = '#ff0000';
      g.fillRect(0, 0, 2, 2);
      return g.getImageData(0, 0, 1, 1).data[0] > 200;
    } catch (e) {
      return false;
    }
  }
  function cause(src) {
    var v = el('view'),
      g = null;
    try {
      g = v && v.getContext('2d');
    } catch (e) {}
    return {
      shown: src && src.className ? 'canvas.' + src.className : 'view',
      view: v
        ? v.width +
          'x' +
          v.height +
          ' (css ' +
          v.clientWidth +
          'x' +
          v.clientHeight +
          ', dpr ' +
          devicePixelRatio +
          ')'
        : 'none',
      viewContextLost: g && g.isContextLost ? g.isContextLost() : 'n/a',
      freshCanvasDraws: freshCanvasDraws(),
      canvasMemory: canvasMemory(),
      webglLost: diag.lost
    };
  }

  function load() {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || 'null');
    } catch (e) {
      return null;
    }
  }
  function save(plan) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(plan));
    } catch (e) {}
  }
  function clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch (e) {}
  }
  // The page's own query with the renderer flags replaced by the arm's.
  function urlFor(arm, base) {
    var keep = (base || '')
      .replace(/^\?/, '')
      .split('&')
      .filter(function (kv) {
        return kv && !RENDER_FLAGS.test(kv.split('=')[0]);
      });
    return location.pathname + '?' + keep.concat(arm.q.split('&')).join('&');
  }
  function wait(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  function el(id) {
    return document.getElementById(id);
  }
  function key(type, k) {
    window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
  }
  function setZoom(v) {
    var s = el('mapZoom');
    if (!s) return;
    s.value = v;
    s.dispatchEvent(new Event('change'));
  }
  function glStats(reset) {
    try {
      return typeof BraidGL !== 'undefined' && BraidGL.stats ? BraidGL.stats(reset) : null;
    } catch (e) {
      return null;
    }
  }

  /* Did the screen show anything? The battlefield (not the page's HUD) shrunk to a small grid: a near-flat
     grid (luminance spread under FLAT) means nothing was drawn, as on an iPhone where Canvas2D ran out of canvas
     memory and the player view came out plain grey (Ivan 2026-12-17). Then that scene's times are not to be
     trusted: drawing nothing is cheap. */
  var FLAT = 4;
  function screenCheck() {
    var src = null,
      gl = glStats(false);
    try {
      // Pixi's own canvas, read in the animation frame Pixi drew it (measure's last tick runs after the Lab's
      // frame), before the browser presents and clears it.
      if (gl && gl.on) src = document.querySelector('canvas.braid-gl');
      if (!src) src = el('view');
      if (!src || !src.width) return unreadable('no battlefield canvas to sample', src);
      var n = 24,
        h = Math.max(1, Math.round((n * src.height) / src.width)),
        c = document.createElement('canvas');
      c.width = n;
      c.height = h;
      var g = c.getContext('2d');
      if (!g) return unreadable('the sampling canvas got no 2D context', src);
      g.drawImage(src, 0, 0, n, h);
      var d = g.getImageData(0, 0, n, h).data,
        sum = 0,
        sq = 0,
        k = 0;
      for (var i = 0; i < d.length; i += 4) {
        var y = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
        sum += y;
        sq += y * y;
        k++;
      }
      var mean = sum / k,
        sd = Math.sqrt(Math.max(0, sq / k - mean * mean));
      var out = { spread: +sd.toFixed(1), mean: Math.round(mean), blank: sd < FLAT };
      if (out.blank) out.cause = cause(src);
      return out;
    } catch (e) {
      return unreadable('could not read the screen: ' + String((e && e.message) || e), src);
    }
  }
  // The screen could not be sampled at all: neither a confirmed picture nor a confirmed blank, and the times
  // do not count either way. Keep whatever diagnostics can still be gathered.
  function unreadable(reason, src) {
    var out = { unreadable: true, error: reason };
    try {
      out.cause = cause(src);
    } catch (e) {
      out.causeError = String((e && e.message) || e);
    }
    return out;
  }

  // Frame intervals over ms, by requestAnimationFrame.
  function measure(ms) {
    return new Promise(function (done) {
      var times = [],
        last = 0,
        end = performance.now() + ms;
      glStats(true);
      function tick(now) {
        if (last) times.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else {
          var s = times.slice().sort(function (a, b) {
              return a - b;
            }),
            pick = function (q) {
              return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(1) : null;
            },
            sum = times.reduce(function (a, b) {
              return a + b;
            }, 0),
            gl = glStats(false);
          done({
            screen: screenCheck(),
            frames: times.length,
            fps: +((times.length * 1000) / Math.max(1, sum)).toFixed(1),
            medianMs: pick(0.5),
            p95Ms: pick(0.95),
            p99Ms: pick(0.99),
            worstMs: s.length ? +s[s.length - 1].toFixed(1) : null,
            over33ms: times.filter(function (t) {
              return t > 33.4;
            }).length,
            drawMs: gl ? gl.drawMs : null,
            ktx2MB: gl && gl.on && gl.ktx2 ? gl.ktx2.MB : null,
            plainMB: gl && gl.on && gl.plain ? gl.plain.MB : null,
            heapMB:
              performance.memory && performance.memory.usedJSHeapSize
                ? Math.round(performance.memory.usedJSHeapSize / 1048576)
                : null
          });
        }
      }
      requestAnimationFrame(tick);
    });
  }

  // Pixi ready (or failed), its sheets loaded; Canvas2D: a short settle.
  async function ready(on) {
    var t0 = performance.now();
    while (performance.now() - t0 < READY_S * 1000) {
      var s = glStats(false);
      if (!on) {
        if (performance.now() - t0 > 3000) return true;
      } else if (s && (s.failed || (s.ready && (!s.ktx2 || s.ktx2.pending === 0)))) return !s.failed;
      await wait(250);
    }
    return false;
  }

  async function runArm(plan) {
    var arm = ARMS[plan.i],
      on = /webgl=1/.test(arm.q),
      res = { arm: arm.id, label: arm.label, scenes: {} };
    overlay('GPU test ' + (plan.i + 1) + '/' + ARMS.length + ': ' + arm.label + ' (loading)');
    var ok = await ready(on);
    var gl = glStats(false);
    res.renderer = on ? (gl && gl.renderer) || 'not ready' : 'canvas2d';
    res.ready = ok;
    if (gl && on) {
      res.half = gl.half;
      res.antialias =
        gl.antialias === undefined ? 'n/a (this head has no webglAA)' : gl.aaMode || gl.antialias;
      res.astc = gl.astc;
    }
    if (!ok && on)
      res.note = 'Pixi did not become ready in ' + READY_S + ' s' + (gl && gl.failed ? ': ' + gl.failed : '');
    var run = el('run');
    if (run) run.click();
    // 1: the map at fit, the battle running.
    setZoom('1');
    overlay('GPU test ' + (plan.i + 1) + '/' + ARMS.length + ': ' + arm.label + ' (' + SCENES[0] + ')');
    await wait(SETTLE_S * 1000);
    res.scenes[SCENES[0]] = await measure(MEASURE_S * 1000);
    // 2: 8x, panning (the whole view moves every frame).
    setZoom('8');
    overlay('GPU test ' + (plan.i + 1) + '/' + ARMS.length + ': ' + arm.label + ' (' + SCENES[1] + ')');
    await wait(SETTLE_S * 1000);
    key('keydown', 'd');
    res.scenes[SCENES[1]] = await measure(MEASURE_S * 1000);
    key('keyup', 'd');
    setZoom('1');
    // 3: the player view, walking forward.
    overlay('GPU test ' + (plan.i + 1) + '/' + ARMS.length + ': ' + arm.label + ' (' + SCENES[2] + ')');
    key('keydown', 'p');
    key('keyup', 'p');
    await wait(SETTLE_S * 1000);
    key('keydown', 'w');
    res.scenes[SCENES[2]] = await measure(MEASURE_S * 1000);
    key('keyup', 'w');
    var g2 = glStats(false);
    if (g2 && g2.unsupported && Object.keys(g2.unsupported).length) res.unsupported = g2.unsupported;
    res.errors = diag.errors.slice();
    res.failedLoads = failedLoads();
    res.canvasMemory = canvasMemory();
    if (diag.lost) res.webglLost = diag.lost;
    return res;
  }

  function env() {
    var gl = null,
      info = {};
    try {
      var c = document.createElement('canvas');
      gl = c.getContext('webgl2') || c.getContext('webgl');
      var dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
      info.gpu = dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : gl
          ? gl.getParameter(gl.RENDERER)
          : 'none';
      info.webgl2 = !!(
        gl &&
        typeof WebGL2RenderingContext !== 'undefined' &&
        gl instanceof WebGL2RenderingContext
      );
    } catch (e) {}
    info.userAgent = navigator.userAgent;
    info.screen = screen.width + 'x' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x';
    info.viewport = innerWidth + 'x' + innerHeight;
    info.coarsePointer = matchMedia('(pointer: coarse)').matches;
    return info;
  }

  function why(c) {
    var w = [];
    if (c.freshCanvasDraws === false)
      w.push('a new canvas cannot draw either (a clue to canvas memory running out, not proof)');
    if (c.viewContextLost === true) w.push('the view canvas lost its context');
    if (c.webglLost) w.push('WebGL context lost ' + c.webglLost + 'x');
    if (!w.length) w.push('no failure seen by the page');
    return (
      w.join('; ') +
      ' (view ' +
      c.view +
      ', ' +
      c.canvasMemory.canvases +
      ' canvases ' +
      c.canvasMemory.MB +
      ' MB, showing ' +
      c.shown +
      ')'
    );
  }

  function report(plan) {
    var lines = ['BRAID Lab GPU test', 'When: ' + plan.started, 'Page: ' + plan.base, ''];
    var e = plan.env || {};
    lines.push(
      'Device: ' + e.userAgent,
      'GPU: ' + e.gpu + (e.webgl2 ? ' (WebGL2)' : ''),
      'Screen: ' + e.screen + ', viewport ' + e.viewport,
      ''
    );
    lines.push(
      'Frame times per scene: median / p95 / worst ms, fps, frames over 33 ms. Draw = CPU ms to issue a frame. Mem = soldier KTX2 + other GPU textures MB, JS heap MB.',
      ''
    );
    plan.results.forEach(function (r) {
      lines.push('## ' + r.label + (r.renderer ? '  [' + r.renderer + ']' : ''));
      if (r.crashed) lines.push('   PAGE RESET (the page reloaded part way: likely out of memory)');
      if (r.note) lines.push('   ' + r.note);
      if (r.half !== undefined) lines.push('   half-size sheets: ' + r.half + ', antialias: ' + r.antialias);
      Object.keys(r.scenes || {}).forEach(function (k) {
        var s = r.scenes[k];
        if (s.screen && s.screen.blank)
          lines.push(
            '   ' + (k + ':').padEnd(16) + ' BLANK SCREEN (nothing drawn: these times do not count)'
          );
        if (s.screen && s.screen.unreadable)
          lines.push(
            '   ' +
              (k + ':').padEnd(16) +
              ' UNREADABLE SCREEN (' +
              s.screen.error +
              '; not checked for blank: these times do not count)'
          );
        if (s.screen && s.screen.causeError)
          lines.push('   ' + ''.padEnd(16) + ' why: unavailable (' + s.screen.causeError + ')');
        if (s.screen && s.screen.cause) lines.push('   ' + ''.padEnd(16) + ' why: ' + why(s.screen.cause));
        lines.push(
          '   ' +
            (k + ':').padEnd(16) +
            (s.screen && (s.screen.blank || s.screen.unreadable) ? ' [NOT COUNTED]' : '') +
            ' median ' +
            s.medianMs +
            ' / p95 ' +
            s.p95Ms +
            ' / worst ' +
            s.worstMs +
            ' ms, ' +
            s.fps +
            ' fps, ' +
            s.over33ms +
            ' over 33 ms' +
            (s.drawMs != null ? ', draw ' + s.drawMs + ' ms' : '') +
            (s.ktx2MB != null ? ', mem ' + s.ktx2MB + ' + ' + s.plainMB + ' MB' : '') +
            (s.heapMB != null ? ', heap ' + s.heapMB + ' MB' : '')
        );
      });
      if (r.unsupported) lines.push('   unsupported calls: ' + JSON.stringify(r.unsupported));
      if (r.canvasMemory)
        lines.push(
          '   canvases: ' +
            r.canvasMemory.canvases +
            ', ' +
            r.canvasMemory.MB +
            ' MB (biggest ' +
            r.canvasMemory.biggestMB +
            ' MB)'
        );
      if (r.webglLost) lines.push('   WebGL context lost ' + r.webglLost + 'x');
      (r.failedLoads || []).forEach(function (f) {
        lines.push('   FAILED LOAD: ' + f);
      });
      (r.errors || []).forEach(function (e) {
        lines.push('   ' + e);
      });
      lines.push('');
    });
    lines.push('Raw:', JSON.stringify({ env: plan.env, results: plan.results }, null, 1));
    return lines.join('\n');
  }

  var box = null;
  function overlay(text, actions) {
    if (!box) {
      box = document.createElement('div');
      box.className = 'braid-gpu-bench';
      box.style.cssText =
        'position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:99999;' +
        'background:rgba(10,16,12,.94);color:#dfe8d6;border:1px solid #4d6b47;border-radius:8px;padding:10px;' +
        'font:12px/1.4 ui-monospace,monospace;max-height:60vh;overflow:auto;white-space:pre-wrap';
      document.body.appendChild(box);
    }
    box.textContent = text;
    (actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.textContent = a[0];
      b.style.cssText = 'margin:8px 8px 0 0;padding:6px 10px';
      b.addEventListener('click', a[1]);
      box.appendChild(b);
    });
  }

  function download(text) {
    var blob = new Blob([text], { type: 'text/plain' }),
      a = document.createElement('a'),
      stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    a.href = URL.createObjectURL(blob);
    a.download = 'braid-gpu-test-' + stamp + '.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 4000);
  }

  function finish(plan) {
    var text = report(plan);
    clear();
    overlay(text.split('\nRaw:')[0], [
      [
        'Download report',
        function () {
          download(text);
        }
      ],
      [
        'Close',
        function () {
          box.remove();
          box = null;
        }
      ]
    ]);
  }

  async function resume() {
    /* Only a page that loaded with a test already running carries it on (Kit 7810733722): the page where the
       test was started is about to navigate away, and if its resume timer fired before the navigation
       committed it would claim the first setting, so the real first page would then read it as a reset. */
    if (!benchRunning) return;
    var plan = load();
    if (!plan || !plan.running) return;
    if (plan.inArm === plan.i) {
      // This setting's page was loaded before and never finished: it died (memory) and reloaded.
      plan.results.push({ arm: ARMS[plan.i].id, label: ARMS[plan.i].label, crashed: true, scenes: {} });
      plan.i++;
      plan.inArm = -1;
      save(plan);
      if (plan.i >= ARMS.length) return finish(plan);
      location.replace(urlFor(ARMS[plan.i], plan.base));
      return;
    }
    plan.inArm = plan.i;
    save(plan);
    var res;
    try {
      res = await runArm(plan);
    } catch (e) {
      res = {
        arm: ARMS[plan.i].id,
        label: ARMS[plan.i].label,
        note: 'error: ' + (e && e.message),
        scenes: {}
      };
    }
    plan = load() || plan;
    plan.results.push(res);
    plan.i++;
    plan.inArm = -1;
    save(plan);
    if (plan.i >= ARMS.length) return finish(plan);
    location.replace(urlFor(ARMS[plan.i], plan.base));
  }

  function start() {
    var mins = Math.ceil((ARMS.length * (SCENES.length * (SETTLE_S + MEASURE_S) + 10)) / 60);
    if (
      !confirm(
        'GPU test: ' +
          ARMS.length +
          ' renderer settings x ' +
          SCENES.length +
          ' scenes, about ' +
          mins +
          ' minutes. The page reloads between settings; leave it in front. Start?'
      )
    )
      return;
    var plan = {
      running: true,
      started: new Date().toISOString(),
      base: location.search,
      env: env(),
      i: 0,
      inArm: -1,
      results: []
    };
    save(plan);
    location.replace(urlFor(ARMS[0], plan.base));
  }

  function addButton() {
    var anchor = el('export');
    if (!anchor || el('gpuTest')) return;
    var b = document.createElement('button');
    b.id = 'gpuTest';
    b.textContent = 'GPU test';
    b.title =
      'Times Canvas2D against Pixi (sprite size, antialiasing) on scripted scenes; download the report';
    b.addEventListener('click', function () {
      var plan = load();
      if (plan && plan.running) {
        if (confirm('A GPU test is running. Stop it?')) {
          clear();
          location.reload();
        }
        return;
      }
      start();
    });
    anchor.insertAdjacentElement('afterend', b);
  }

  /* Renderer setting (Ivan 2026-12-17: players pick by their machine): Canvas2D, or Pixi with FXAA, MSAA or
     no antialiasing. Renderer flags are read at page load, so a change reloads the page with them. */
  var RENDERS = [
    { v: 'canvas2d', label: 'Canvas2D', q: { webgl: '0', webglAA: null } },
    { v: 'fxaa', label: 'Pixi, FXAA', q: { webgl: '1', webglAA: null } },
    { v: 'msaa', label: 'Pixi, MSAA', q: { webgl: '1', webglAA: 'msaa' } },
    { v: 'off', label: 'Pixi, no AA', q: { webgl: '1', webglAA: '0' } }
  ];
  function currentRender() {
    var p = new URLSearchParams(location.search);
    // No flag: what the page is drawing with (Pixi by default, Canvas2D where WebGL is missing).
    var on = p.has('webgl') ? p.get('webgl') === '1' : typeof BraidGL !== 'undefined' && !!BraidGL.ON;
    if (!on) return 'canvas2d';
    var aa = (p.get('webglAA') || '').toLowerCase();
    return aa === 'msaa' ? 'msaa' : /^(0|off|false)$/.test(aa) ? 'off' : 'fxaa';
  }
  function addRenderSelect() {
    var anchor = el('gpuTest') || el('export');
    if (!anchor || el('renderMode')) return;
    var lab = document.createElement('label'),
      sel = document.createElement('select');
    sel.id = 'renderMode';
    sel.title = 'Renderer and antialiasing (reloads the page)';
    RENDERS.forEach(function (r) {
      var o = document.createElement('option');
      o.value = r.v;
      o.textContent = r.label;
      sel.appendChild(o);
    });
    sel.value = currentRender();
    sel.addEventListener('change', function () {
      var r = RENDERS.filter(function (x) {
          return x.v === sel.value;
        })[0],
        p = new URLSearchParams(location.search);
      Object.keys(r.q).forEach(function (k) {
        if (r.q[k] == null) p.delete(k);
        else p.set(k, r.q[k]);
      });
      location.assign(location.pathname + '?' + p.toString() + location.hash);
    });
    lab.appendChild(document.createTextNode('render '));
    lab.appendChild(sel);
    anchor.insertAdjacentElement('afterend', lab);
  }

  /* Line weight (Ivan 2026-12-17): under FXAA, how much heavier thin lines, rings and particles are drawn
     (BraidGL FINE, 1 = as drawn, default 1.5). Live, kept per browser; shown only with Pixi FXAA, since MSAA
     and AA off keep the widths of before. */
  function addLineWeight() {
    var GL = typeof BraidGL !== 'undefined' ? BraidGL : null,
      anchor = el('renderMode');
    if (!GL || !GL.ON || !GL.FXAA || !GL.setFine || !anchor || el('lineWeight')) return;
    var lab = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('span');
    input.type = 'range';
    input.id = 'lineWeight';
    input.min = '1';
    input.max = '2.5';
    input.step = '0.1';
    input.value = String(GL.FINE);
    input.title = 'How much heavier thin lines, rings and particles are drawn under FXAA';
    out.textContent = (+GL.FINE).toFixed(1) + 'x';
    input.addEventListener('input', function () {
      out.textContent = GL.setFine(input.value).toFixed(1) + 'x';
    });
    lab.appendChild(document.createTextNode('lines '));
    lab.appendChild(input);
    lab.appendChild(out);
    anchor.parentNode.insertAdjacentElement('afterend', lab);
  }

  function boot() {
    addButton();
    addRenderSelect();
    addLineWeight();
    // After lab.js has wired its controls.
    setTimeout(resume, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
