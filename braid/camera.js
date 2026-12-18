// A lens over the already visible Lab frame. No camera transform, hit testing or simulation writes.
(function (root) {
  'use strict';
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function buffer(w, h, read = false) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: read });
  }
  function stock() {
    const g = buffer(128, 128),
      pixels = g.createImageData(128, 128);
    let seed = 481;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = seed >>> 24;
      pixels.data.set([v, v, v, 255], i);
    }
    g.putImageData(pixels, 0, 0);
    return g.canvas;
  }
  // Rounded falloff in screen coordinates keeps the central sight line clear even on ultrawide screens.
  function falloff(g, w, h, start, end) {
    g.save();
    g.scale(w / 2, h / 2);
    const grad = g.createRadialGradient(1, 1, 0, 1, 1, 1.41);
    grad.addColorStop(0, start);
    grad.addColorStop(0.52, start);
    grad.addColorStop(1, end);
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 2);
    g.restore();
  }
  root.BraidCamera = function ({ mobile = false, still = false, film = 'off' } = {}) {
    let prev,
      meter,
      edge,
      tint,
      bloom,
      small,
      noise,
      target = 0,
      exposure = 0,
      roll = 0,
      lastMeter = -1;
    let readable = true;
    let dims;
    function resize(w, h, gl) {
      const scale = Math.min(0.6, (mobile ? 384 : 800) / Math.max(w, h));
      const x = Math.max(1, Math.round(w * scale)),
        y = Math.max(1, Math.round(h * scale));
      dims = { x, y, sx: Math.max(1, Math.round(x / 5)), sy: Math.max(1, Math.round(y / 5)) };
      if (!noise && film !== 'grain') noise = stock();
      if (gl) return; // ?webgl=1: the buffers are the Lab's GPU layers, asked for each frame (opticsGL)
      edge = buffer(x, y);
      if (!mobile) tint = buffer(x, y);
      small = buffer(Math.max(1, Math.round(x / 5)), Math.max(1, Math.round(y / 5)));
      bloom = buffer(small.canvas.width, small.canvas.height);
      if (!meter) meter = buffer(12, 8, true);
    }
    // ?webgl=1: the frame so far, read back small from Pixi (never per frame: at most every 0.2 s, 0.4 on a phone).
    function measureGL(io) {
      const px = io.meter(48, 32);
      if (!px) return 0;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      return clamp((110 - sum / (px.length / 4)) / 620, -0.09, 0.07);
    }
    function measure(source) {
      if (!readable) return 0;
      meter.drawImage(source, 0, 0, 12, 8);
      let data;
      try {
        data = meter.getImageData(0, 0, 12, 8).data;
      } catch {
        readable = false;
        return 0;
      }
      let sum = 0;
      for (let i = 0; i < data.length; i += 4)
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      // Small, bounded correction. Night stays dark and snow stays bright.
      return clamp((110 - sum / 96) / 620, -0.09, 0.07);
    }
    function optics(g, w, h, aim) {
      const x = edge.canvas.width,
        y = edge.canvas.height;
      edge.clearRect(0, 0, x, y);
      edge.drawImage(g.canvas, 0, 0, x, y);
      // Bloom comes from the current frame only. Never reuse a previous view through fog.
      const sw = small.canvas.width,
        sh = small.canvas.height;
      small.clearRect(0, 0, sw, sh);
      small.drawImage(edge.canvas, 0, 0, sw, sh);
      if ('filter' in bloom) {
        bloom.save();
        bloom.clearRect(0, 0, sw, sh);
        bloom.filter = 'brightness(64%) contrast(440%) blur(1.6px)';
        bloom.drawImage(small.canvas, 0, 0);
        bloom.restore();
        g.globalCompositeOperation = 'screen';
        g.globalAlpha = aim ? 0.1 : 0.19;
        g.drawImage(bloom.canvas, 0, 0, w, h);
      }
      // A softly masked second projection bends only the outer field.
      // Split cyan and red by a fraction of a texel, without shifting the original frame.
      if (tint && !aim) {
        tint.save();
        tint.clearRect(0, 0, x, y);
        tint.drawImage(edge.canvas, -0.9, -0.9, x + 1.8, y + 1.8);
        tint.globalCompositeOperation = 'multiply';
        tint.fillStyle = '#ff0000';
        tint.fillRect(0, 0, x, y);
        tint.restore();
        edge.save();
        edge.globalCompositeOperation = 'multiply';
        edge.fillStyle = '#00ffff';
        edge.fillRect(0, 0, x, y);
        edge.globalCompositeOperation = 'lighter';
        edge.drawImage(tint.canvas, 0, 0);
        edge.restore();
      }
      edge.save();
      edge.globalCompositeOperation = 'destination-in';
      falloff(edge, x, y, '#0000', '#000');
      edge.restore();
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = aim ? 0.15 : 0.54;
      g.translate(w / 2, h / 2);
      g.rotate(roll);
      const k = aim ? 1.006 : 1.018 + Math.abs(roll) * Math.max(w / h, h / w);
      g.scale(k, k);
      g.drawImage(edge.canvas, -w / 2, -h / 2, w, h);
      g.restore();
    }
    /* ?webgl=1 (Ivan 2026-12-18: the body camera under Pixi). The same optics, drawn with the Lab's GPU layers
       (io.layer, io.blur, io.scene: lab.js lowCanvas, blurLow, GL.snapshot) instead of canvases read on the
       CPU. Canvas filters do not exist there, so the bloom's brightness/contrast cut is the blurred copy
       multiplied by itself (x^4 keeps only the bright parts). No layer is drawn into one it was drawn from. */
    function opticsGL(g, w, h, aim, io) {
      const { x, y, sx, sy } = dims;
      const E = io.layer('lensEdge', x, y);
      E.getContext('2d').drawImage(io.scene(x / w), 0, 0, x, y);
      const S = io.layer('lensSmall', sx, sy);
      S.getContext('2d').drawImage(E, 0, 0, sx, sy);
      const B = io.blur(S, io.layer('lensBlurTmp', sx, sy), io.layer('lensBlur', sx, sy), 1.6);
      const H = io.layer('lensBloom', sx, sy),
        hg = H.getContext('2d');
      hg.drawImage(B, 0, 0);
      hg.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 3; i++) hg.drawImage(B, 0, 0);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = aim ? 0.1 : 0.19;
      g.drawImage(H, 0, 0, w, h);
      const O = io.layer('lensOuter', x, y),
        og = O.getContext('2d');
      og.drawImage(E, 0, 0);
      if (!mobile && !aim) {
        const T = io.layer('lensTint', x, y),
          tg = T.getContext('2d');
        tg.drawImage(E, -0.9, -0.9, x + 1.8, y + 1.8);
        tg.globalCompositeOperation = 'multiply';
        tg.fillStyle = '#ff0000';
        tg.fillRect(0, 0, x, y);
        og.globalCompositeOperation = 'multiply';
        og.fillStyle = '#00ffff';
        og.fillRect(0, 0, x, y);
        og.globalCompositeOperation = 'lighter';
        og.drawImage(T, 0, 0);
      }
      og.globalCompositeOperation = 'destination-in';
      falloff(og, x, y, '#0000', '#000');
      og.globalCompositeOperation = 'source-over';
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = aim ? 0.15 : 0.54;
      g.translate(w / 2, h / 2);
      g.rotate(roll);
      const k = aim ? 1.006 : 1.018 + Math.abs(roll) * Math.max(w / h, h / w);
      g.scale(k, k);
      g.drawImage(O, -w / 2, -h / 2, w, h);
      g.restore();
    }
    // io (lab.js, ?webgl=1 only): { gl(), layer, blur, scene, meter }. Without it, or with Pixi off, Canvas2D.
    function paint(g, b, view, time, aim, io) {
      const { width: w, height: h } = g.canvas;
      if (!w || !h) return;
      const gl = !!(io && io.gl());
      const resized = !prev || prev.w !== w || prev.h !== h || prev.gl !== gl;
      const who = view ? view.m : null,
        face = view ? view.face : 0;
      const reset = resized || prev.b !== b || prev.who !== who || time < prev.time || time - prev.time > 1;
      const dt = reset ? 0 : time - prev.time;
      if (resized) resize(w, h, gl);
      if (reset) roll = 0;
      else if (dt > 0) {
        const delta = face - prev.face;
        const velocity = Math.atan2(Math.sin(delta), Math.cos(delta)) / dt;
        const lag = clamp(velocity * 0.003, -0.009, 0.009);
        roll += (lag - roll) * (1 - Math.exp(-dt * 10));
      }
      if (still || aim || !view) roll = 0;
      if (reset || time - lastMeter >= (mobile ? 0.4 : 0.2)) {
        target = still ? 0 : gl ? measureGL(io) : measure(g.canvas);
        lastMeter = time;
      }
      exposure = reset ? target : exposure + (target - exposure) * (1 - Math.exp(-dt * 3.5));
      prev = { b, who, w, h, time, face, gl };
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      if (gl) opticsGL(g, w, h, aim, io);
      else optics(g, w, h, aim);
      function wash(mode, color, amount) {
        g.globalCompositeOperation = mode;
        g.globalAlpha = amount;
        g.fillStyle = color;
        g.fillRect(0, 0, w, h);
      }
      wash('soft-light', '#d9b693', film === 'off' ? 0.32 : 0.12);
      wash('multiply', '#a9bcc5', 0.19);
      wash(exposure > 0 ? 'screen' : 'multiply', exposure > 0 ? '#cfdee7' : '#151a20', Math.abs(exposure));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = aim ? 0.62 : 1;
      falloff(g, w, h, '#09111c00', '#060c18a6');
      if (noise) {
        const phase = still ? 0 : Math.floor(time * 16);
        g.translate(-((phase * 53) % 128), -((phase * 31) % 128));
        g.globalAlpha = mobile ? 0.023 : 0.036;
        g.fillStyle = g.createPattern(noise, 'repeat');
        g.fillRect(0, 0, w + 128, h + 128);
      }
      g.restore();
    }
    return {
      paint,
      reset: () => {
        prev = null;
      }
    };
  };
})(globalThis);
