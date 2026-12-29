// Open the Road · overhead field works and beach stores.
// The caller sets a local, north-up world transform centred on each object.
// Buildings and boats use local +y as the front. Barrier endpoints lie on x.
// None of the weathering consumes simulation randomness.
(function (root) {
  'use strict';
  const tau = Math.PI * 2;
  const steel = '#333935';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function seed(o) {
    return (
      (Math.imul(Math.round((o.x || 0) * 17), 3407) ^ Math.imul(Math.round((o.z || 0) * 19), 9719)) >>> 0
    );
  }
  function rand(n) {
    return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  function surface(w, h) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h).getContext('2d');
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }
  function rect(g, x, y, w, h, c) {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  }
  function disc(g, x, y, r, c) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fill();
  }
  function path(points) {
    const p = new Path2D();
    for (let i = 0; i < points.length; i += 2) {
      if (i) p.lineTo(points[i], points[i + 1]);
      else p.moveTo(points[i], points[i + 1]);
    }
    return p;
  }
  function fill(g, p, color) {
    g.fillStyle = color;
    g.fill(p);
  }
  function poly(g, color, ...points) {
    fill(g, path(points), color);
  }
  function stroke(g, p, width, color) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(p);
  }
  function line(g, c, w, ...pts) {
    stroke(g, path(pts), w, c);
  }
  function grad(g, x, y, u, v, ...colors) {
    const t = g.createLinearGradient(x, y, u, v);
    colors.forEach((color, i) => t.addColorStop(i / (colors.length - 1), color));
    return t;
  }
  function bloom(g, x, y, w, h, color) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0, color);
    fade.addColorStop(0.62, color.slice(0, 7) + '33');
    fade.addColorStop(1, color.slice(0, 7) + '00');
    rect(g, -1, -1, 2, 2, fade);
    g.restore();
  }
  function bevel(g, x, y, w, h, k, lo, hi) {
    poly(g, lo, x + w, y, x + w, y + h, x, y + h, x + k, y + h - k, x + w - k, y + h - k, x + w - k, y + k);
    poly(g, hi, x, y, x + w, y, x + w - k, y + k, x + k, y + k, x + k, y + h - k, x, y + h);
  }
  function tileColor(g, w, h, color, hi = '#ebe1c584', lo = '#181c1bd6', edge = 0.08) {
    rect(g, -w / 2, -h / 2, w, h, color);
    bevel(g, -w / 2, -h / 2, w, h, edge, lo, hi);
  }
  function rounded(w, h, corner) {
    const x = w / 2,
      y = h / 2,
      k = Math.min(corner, x * 0.63, y * 0.63);
    const p = path([-x + k, -y, x - k, -y, x, -y + k, x, y - k, x - k, y, -x + k, y, -x, y - k, -x, -y + k]);
    p.closePath();
    return p;
  }
  // A seamless, deterministic stipple. Reuse across concrete pours, iron and boards.
  let patina;
  function grain(g, x, y, w, h, strength) {
    if (!patina) {
      const t = surface(192, 192),
        rnd = rand(61044);
      const buf = t.createImageData(192, 192),
        b = buf.data;
      for (let i = 0; i < b.length; i += 4) {
        const n = rnd() - 0.5;
        b[i] = n > 0 ? 254 : 15;
        b[i + 1] = n > 0 ? 238 : 17;
        b[i + 2] = n > 0 ? 201 : 19;
        b[i + 3] = 255 * Math.abs(n) * 1.7;
      }
      t.putImageData(buf, 0, 0);
      patina = t.canvas;
    }
    g.save();
    g.globalAlpha *= strength;
    g.translate(x, y);
    const pat = g.createPattern(patina, 'repeat');
    g.scale(0.035, 0.035);
    rect(g, 0, 0, w / 0.035, h / 0.035, pat);
    g.globalAlpha *= 0.62;
    g.scale(4, 4);
    g.imageSmoothingEnabled = true;
    rect(g, 0, 0, w / 0.14, h / 0.14, pat);
    g.restore();
  }
  function nail(g, x, y, r = 0.043) {
    disc(g, x, y, r * 1.5, '#171913c4');
    disc(g, x, y, r, '#beb292');
    disc(g, x + r * 0.25, y + r * 0.4, r * 0.77, '#42483d');
  }
  // Cast a silhouette in the same south-easterly sunlight as the other BRAID buildings.
  function sun(g, dist) {
    const t = g.getTransform(),
      a = Math.atan2(t.b, t.a),
      p = Math.atan2(3.8, 2.6) - a;
    return [Math.cos(p) * dist, Math.sin(p) * dist];
  }
  function crate(g, x, y, w, h, angle, wood, green = false) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    bloom(g, 0.05, 0.09, w * 0.97, h * 0.92, '#100e08b3');
    rect(g, -w / 2 + 0.13, -h / 2 + 0.2, w, h, '#171810a8');
    tileColor(g, w, h, wood, '#f2d498b8', '#302113d9', 0.09);
    for (let j = 1; j < 4; j++) {
      const cy = h * (j / 4 - 0.5);
      line(g, '#31231185', 0.022, -w * 0.45, cy, w * 0.45, cy);
      line(g, '#eee1b047', 0.017, -w * 0.45, cy + 0.026, w * 0.45, cy + 0.026);
    }
    for (const k of [-1, 1]) {
      const cx = k * w * 0.31;
      rect(g, cx - 0.05, -h / 2, 0.11, h, green ? '#a29e7f' : '#4c4734');
      rect(g, cx - 0.062, -h / 2, 0.022, h, '#f4e2b578');
      rect(g, cx + 0.04, -h / 2, 0.05, h, '#181b12c4');
      nail(g, cx, -h * 0.32, 0.026);
      nail(g, cx, h * 0.32, 0.026);
    }
    if (!green) {
      line(g, '#40362091', 0.12, -w * 0.43, -h * 0.35, w * 0.43, h * 0.35);
      line(g, '#dfb877', 0.085, -w * 0.43, -h * 0.38, w * 0.43, h * 0.32);
    }
    rect(g, -w * 0.16, -0.08, w * 0.3, 0.15, green ? '#d2c19a' : '#48371d');
    rect(g, -w * 0.14, -0.03, w * 0.18, 0.045, green ? '#434a34' : '#ccb083');
    grain(g, -w * 0.5, -h * 0.5, w, h, 0.19);
    g.restore();
  }
  function supplies(g, o, r) {
    g.save();
    g.scale((o.w || 3.5) / 3.5, (o.h || 2.5) / 2.5);
    bloom(g, 0.1, 0.2, 2.7, 2, '#261c109c');
    for (let i = 0; i < 14; i++) {
      const a = tau * r(),
        s = 1.15 + r() * 0.95;
      rect(
        g,
        Math.cos(a) * s,
        Math.sin(a) * s * 0.8,
        0.035 + r() * 0.08,
        0.04 + r() * 0.04,
        r() < 0.4 ? '#211e179c' : '#d6c89eaf'
      );
    }
    crate(g, -0.81, -0.58, 1.67, 0.98, -0.08, '#ad8353');
    crate(g, 0.93, -0.66, 1.51, 0.85, 0.15, '#616048', true);
    crate(g, -0.64, 0.59, 1.67, 0.99, 0.11, '#aa8758');
    crate(g, 0.36, 0.04, 1.58, 0.98, -0.21, '#bd995e');
    // Bound canvas tool rolls.
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(0.68 + i * 0.36, 0.85 - 0.05 * i);
      g.rotate(-0.26);
      const p = rounded(0.4, 0.95, 0.1);
      stroke(g, p, 0.08, '#262115ae');
      fill(g, p, grad(g, -0.2, 0, 0.2, 0, '#635d41', '#a6a16f', '#635e40', '#403c2c'));
      for (const sign of [-1, 1]) rect(g, -0.195, sign * 0.21, 0.39, 0.065, '#413425');
      g.restore();
    }
    g.restore();
  }
  // Landing craft, bow down. The ramp extends beyond the hull.
  function craft(g, o, r) {
    const w = o.w || 3.7,
      h = o.h || 11;
    g.save();
    g.scale(w / 3.7, h / 11);
    const hull = path([
      -1.02, -5.5, 1.02, -5.5, 1.62, -5.21, 1.83, -4.14, 1.85, 5.5, -1.85, 5.5, -1.83, -4.14, -1.62, -5.21
    ]);
    hull.closePath();
    // White water and intermittent reflected light beside the hull.
    for (const s of [-1, 1]) {
      g.save();
      g.scale(s, 1);
      for (let i = 0; i < 56; i++) {
        const y = -6.5 + r() * 11,
          xx = 1.79 + 0.36 * r() + Math.max(-y * 0.14, 0) * r();
        bloom(g, xx, y, 0.1 + 0.22 * r(), 0.22 + 0.25 * r(), '#d0e1d556');
        line(g, '#edf2dac7', 0.015 + r() * 0.06, xx, y, xx - r() * 0.09, y + 0.09 + r() * 0.34);
      }
      g.restore();
    }
    g.save();
    g.translate(0.48, 0.6);
    stroke(g, hull, 0.37, '#0b171d59');
    fill(g, hull, '#0b181bbb');
    g.restore();
    stroke(g, hull, 0.15, '#121d1f');
    fill(g, hull, '#515e60');
    g.save();
    g.clip(hull);
    rect(
      g,
      -1.82,
      -5.5,
      3.64,
      11,
      grad(g, -1.82, 0, 1.82, 0, '#e3e1c9', '#889091', '#5e6668', '#89938e', '#374248')
    );
    for (let i = 0; i < 38; i++) rect(g, -1.8, -5.32 + i * 0.28, 3.6, 0.03, '#16232451');
    // Inset well deck with battens, side ribs, worn runners and drain seams.
    rect(g, -1.59, -2.58, 3.18, 7.95, '#182226');
    rect(
      g,
      -1.42,
      -2.38,
      2.84,
      7.66,
      grad(g, -1.42, 0, 1.42, 0, '#272e2b', '#766855', '#887861', '#6c6456', '#53534d')
    );
    for (let i = -5; i <= 5; i++) {
      rect(g, i * 0.24 - 0.11, -2.36, 0.22, 7.59, r() < 0.45 ? '#a3907137' : '#151d202e');
      rect(g, i * 0.24 - 0.11, -2.36, 0.02, 7.59, '#d4c39968');
    }
    for (let i = 0; i < 9; i++) {
      const y = -2.14 + i * 0.88;
      rect(g, -1.65, y, 3.3, 0.055, '#202c2e9c');
      for (const s of [-1, 1]) {
        rect(g, s * 1.53 - 0.13, y - 0.09, 0.26, 0.27, '#374543');
        rect(g, s * 1.53 - 0.13, y - 0.09, 0.23, 0.11, '#bbc1ac');
      }
    }
    for (const s of [-1, 1]) {
      rect(g, s * 1.71 - 0.09, -4.4, 0.18, 9.9, '#b1b7af');
      for (let j = 0; j < 3; j++) nail(g, s * 1.72, 4.6 - j * 3.36, 0.055);
      rect(g, s * 0.89 - 0.055, -2.27, 0.11, 7.7, '#413b2f');
      rect(g, s * 0.89 - 0.05, -2.27, 0.038, 7.7, '#b3ac99');
    }
    rect(g, -1.54, -2.46, 3.08, 0.2, '#19242882');
    // Engine accessibility hatch with slats; two stern pintle rings.
    g.save();
    g.translate(-0.19, -3.52);
    tileColor(g, 1.52, 1.9, '#677371', '#adb8b3', '#253538', 0.12);
    for (let j = 0; j < 7; j++) {
      rect(g, -0.54, -0.49 + j * 0.15, 1.08, 0.098, '#253336');
      rect(g, -0.5, -0.5 + j * 0.15, 1.04, 0.031, '#bdc3b6');
    }
    g.restore();
    for (const s of [-1, 1]) {
      disc(g, s * 1.12, -4.69, 0.48, '#273337');
      disc(g, s * 1.12, -4.69, 0.402, '#8a9594');
      disc(g, s * 1.12, -4.69, 0.324, '#162226');
      rect(g, s * 1.12 - 0.16, -4.87, 0.27, 0.35, '#4e5955');
      line(g, '#1e2525', 0.096, s * 1.12, -4.61, s * 1.86, -5.35);
    }
    rect(g, 0.83, -3.94, 0.76, 1.47, '#344545');
    rect(g, 0.93, -3.88, 0.57, 0.43, '#817767');
    disc(g, 1.2, -2.91, 0.19, '#202c30');
    disc(g, 1.2, -2.91, 0.125, '#9a9981');
    grain(g, -1.85, -5.5, 3.7, 11, 0.21);
    g.restore();
    for (let i = 0; i < 24; i++)
      rect(g, r() < 0.5 ? -1.78 : 1.68, -4.42 + 9.31 * r(), 0.09, 0.05 + r() * 0.2, '#824d2f96');
    // Hinged, extended bow ramp.
    rect(g, -1.66, 5.35, 3.7, 2.91, '#19211f8f');
    g.save();
    g.translate(0, 6.57);
    tileColor(g, 3.65, 2.95, '#747a76', '#b3b4a6', '#2e3a3b', 0.15);
    for (let j = 0; j < 9; j++) {
      rect(g, -1.48, -1.26 + j * 0.288, 2.96, 0.099, '#243232b9');
      rect(g, -1.47, -1.27 + j * 0.288, 2.91, 0.036, '#d6d6c4c7');
    }
    for (const s of [-1, 1]) {
      rect(g, s * 0.91 - 0.07, -1.3, 0.14, 2.6, '#a59e8d');
      line(g, '#273432', 0.09, s * 1.81, -2.31, s * 1.75, 0.74);
    }
    for (let i = 0; i < 4; i++) rect(g, -1.57 + i * 0.88, -1.5, 0.55, 0.19, '#364546');
    grain(g, -1.79, -1.43, 3.58, 2.9, 0.24);
    g.restore();
    g.restore();
  }
  function barrierLength(o) {
    return o.length || Math.hypot((o.x2 ?? o.x) - o.x, (o.z2 ?? o.z) - o.z) || 2.4;
  }
  // Czech hedgehog. Draw the projected angle sections in depth order.
  // The near iron runs all the way across the bolted triangular gussets.
  function hedgehogs(g, o, r) {
    const L = barrierLength(o),
      n = Math.max(1, Math.round(L / 3.1)),
      step = L / n;
    const t = g.getTransform(),
      detailed = Math.hypot(t.a, t.b) >= 19;
    for (let j = 0; j < n; ++j) {
      const x = (j + 0.5) * step - L * 0.5,
        y = n === 1 ? 0 : (r() - 0.5) * 0.37;
      const a = (r() - 0.5) * 1.05 - 0.21,
        scale = clamp(step / 2.45, 0.64, 1) * (0.965 + r() * 0.05);
      const wear = rand((r() * 0x100000000) >>> 0);
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.scale(scale, scale);
      const [dx, dy] = sun(g, 1.08);
      const beams = [
        [0, 1.225, 0.245],
        [2.07, 0.99, 0.23],
        [-2.05, 1.035, 0.234]
      ];
      const row = (ang, fn) => {
        g.save();
        g.rotate(ang);
        fn();
        g.restore();
      };
      // A low contact shadow at each grounded tip and one continuous cast shadow.
      bloom(g, 0.07, 0.08, 1.1, 1.02, '#1b1511a0');
      const shadow = new Path2D();
      for (const [ang, l, w] of beams) {
        const u = l * Math.cos(ang),
          v = l * Math.sin(ang);
        bloom(g, -u, -v, 0.28, 0.24, '#1a1713ca');
        shadow.moveTo(-u, -v);
        shadow.lineTo(u + dx, v + dy);
      }
      g.save();
      g.lineCap = 'round';
      stroke(g, shadow, 0.37, '#2419100a');
      stroke(g, shadow, 0.314, '#24191021');
      stroke(g, shadow, 0.266, '#2119122f');
      stroke(g, shadow, 0.222, '#1c1b154f');
      g.restore();
      function bolt(u, v, q) {
        if (!detailed) return;
        disc(g, u + 0.013, v + 0.009, q * 1.39, '#151413be');
        disc(g, u, v, q * 1.18, '#191b1a');
        const pts = [];
        for (let k = 0; k < 6; k++)
          pts.push(u + q * Math.cos((k * tau) / 6), v + q * Math.sin((k * tau) / 6));
        poly(g, grad(g, u - q, v - q, u + q, v + q, '#bab5a1', '#727473', '#333432'), ...pts);
        line(g, '#ddd7bdba', 0.006, u - q, v, u - q * 0.5, v - q * 0.866, u + q * 0.5, v - q * 0.866);
      }
      function scuff(start, end, width) {
        if (!detailed) return;
        grain(g, start, -width / 2, end - start, width, 0.21);
        for (let k = 0; k < 38; ++k) {
          const u = start + (end - start - 0.07) * wear(),
            v = (wear() - 0.5) * (width - 0.02);
          rect(
            g,
            u,
            v,
            0.006 + wear() * 0.057,
            0.004 + wear() * 0.012,
            ['#dc8b5452', '#c8cbbe45', '#271d1863', '#753e224d'][k % 4]
          );
        }
      }
      function iron(k, top) {
        const [ang, l, w] = beams[k],
          h = w / 2;
        row(ang, () => {
          const b = top ? -0.038 : -l,
            e = top ? l : 0.038,
            len = e - b;
          const lip = k === 2 ? 0.065 : 0.047;
          const light = top
            ? ['#303437', '#474d51', '#686b69', '#555a5d']
            : ['#35383a', '#454949', '#393d3e', '#2b2e2f'];
          const face = grad(g, b, 0, e, 0, ...light);
          // L section with the return visibly foreshortened at the end.
          const z = top ? e : b,
            d = top ? 1 : -1;
          const end = z - 0.086 * d;
          const cut = path([b, -h, e, -h, e, h - lip, top ? end : e, h, top ? b : end, h, b, h - lip]);
          cut.closePath();
          stroke(g, cut, 0.033, '#191b1b');
          fill(g, cut, face);
          if (detailed) {
            g.save();
            g.clip(cut);
            rect(g, b, -h, len, w, grad(g, 0, -h, 0, h, '#979f9a4f', '#68696216', '#16151357', '#1012149e'));
            scuff(b, e, w);
            g.restore();
          }
          rect(g, b, -h, len, 0.014, top ? '#bcbfb3' : '#84877d');
          rect(g, b, h - lip - 0.007, len, 0.012, '#171918');
          const flange = path([b, h - lip, e, h - lip, top ? end : e, h, top ? b : end, h]);
          flange.closePath();
          fill(g, flange, grad(g, b, 0, e, 0, '#191b1c', '#242728', '#101214'));
          line(g, '#77776c', 0.009, b, h - lip, e, h - lip);
          // The exposed edge reads as a bent angle, never a square end cap.
          line(g, '#201e1b', 0.024, z, -h, z, h - lip, end, h);
          line(g, top ? '#ad9c84' : '#6e6154', 0.012, z - 0.006 * d, -h, z - 0.006 * d, h - lip, end, h);
          if (detailed) {
            for (const xx of [b + 0.03, e - 0.11])
              line(g, '#ba785952', 0.012, xx, -h + 0.017, xx + 0.065, -h + 0.017);
            if (k > 0) for (const v of [0.275, 0.4]) bolt(d * v, -0.03, 0.026);
          }
        });
      }
      for (let k = 1; k < 3; k++) iron(k, false);
      for (const k of [1, 2]) iron(k, true);
      for (const sign of [-1, 1]) {
        g.save();
        g.scale(sign, sign);
        const brace = path([
          -0.425, -0.063, -0.235, -0.425, 0.015, -0.457, 0.406, -0.08, 0.27, 0.028, -0.347, 0.05
        ]);
        brace.closePath();
        stroke(g, brace, 0.035, '#1a1b1a');
        fill(g, brace, grad(g, -0.28, -0.44, 0.12, 0.02, '#686864', '#4b4d4a', '#373a3b', '#1a1b1b'));
        if (detailed) {
          g.save();
          g.clip(brace);
          grain(g, -0.45, -0.5, 0.9, 0.58, 0.23);
          bloom(g, -0.18, -0.35, 0.17, 0.19, '#94522a7a');
          g.restore();
          line(g, '#b5ad9c', 0.009, -0.42, -0.062, -0.233, -0.417, 0.012, -0.45, 0.4, -0.078);
          for (const x of [-0.166, -0.038]) bolt(x, -0.305, 0.029);
          for (const x of [-0.224, 0.073]) bolt(x, -0.203, 0.029);
        }
        g.restore();
      }
      rect(g, -0.367, -0.096, 0.734, 0.248, '#18181788');
      iron(0, false);
      iron(0, true);
      if (detailed) {
        // Continuous top flange, including the overlap at the joint.
        rect(
          g,
          -0.16,
          -0.138,
          0.32,
          0.276,
          grad(
            g,
            0,
            -0.14,
            0,
            0.14,
            '#252827',
            '#4c5151',
            '#484c4b',
            '#414446',
            '#363939',
            '#272a2a',
            '#191a1c'
          )
        );
        rect(g, -0.16, -0.124, 0.32, 0.014, '#b3b3a6');
        rect(g, -0.16, 0.075, 0.32, 0.048, '#1d2021');
        rect(g, -0.16, 0.075, 0.32, 0.009, '#71766f');
        scuff(-0.168, 0.168, 0.135);
        rect(g, -0.17, -0.041, 0.34, 0.009, '#adab984b');
        for (const u of [-0.31, -0.19, -0.07, 0.07, 0.19, 0.31]) bolt(u, -0.024, 0.0295);
      }
      g.restore();
    }
  }

  function wire(g, o, r) {
    const L = barrierLength(o),
      height = clamp(o.w || 1.38, 0.9, 2.35),
      n = Math.max(1, Math.round(L / 3.15)),
      pitch = L / n;
    const [dx, dy] = sun(g, 1.25);
    g.save();
    g.translate(-L / 2, 0);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const bundles = new Path2D(),
      spikes = new Path2D(),
      posts = new Path2D();
    for (let k = 0; k < n; k++) {
      const x = k * pitch,
        xx = x + pitch,
        high = height * 0.27,
        drift = (r() - 0.5) * 0.19;
      for (const s of [-1, 1]) {
        bundles.moveTo(x, s * high);
        bundles.quadraticCurveTo(x + pitch * 0.54, s * high * 0.56 + drift, xx, s * high);
        bundles.moveTo(x, s * high);
        bundles.lineTo(xx, -s * high);
      }
      const coils = Math.max(1, Math.round(pitch / 0.39)),
        ds = pitch / coils;
      for (let j = 0; j < coils; j++) {
        const cx = x + (j + 0.5) * ds,
          cy = drift + (r() - 0.5) * 0.1,
          rad = height * (0.4 + r() * 0.14);
        bundles.moveTo(cx + 0.32, cy);
        bundles.ellipse(cx, cy, 0.32, rad, -0.29, 0, tau);
        const a = cx + 0.24,
          b = cy + (j % 2 ? 1 : -1) * rad * 0.88;
        spikes.moveTo(a - 0.1, b - 0.096);
        spikes.lineTo(a + 0.1, b + 0.096);
        spikes.moveTo(a + 0.08, b - 0.12);
        spikes.lineTo(a - 0.08, b + 0.12);
      }
    }
    for (let j = 0; j <= n; j++) {
      const x = j * pitch;
      posts.moveTo(x, height * -0.46);
      posts.lineTo(x, height * 0.46);
      line(g, '#1718137d', 0.19, x, 0, x + dx, dy);
    }
    g.save();
    g.translate(dx * 0.53, dy * 0.53);
    stroke(g, bundles, 0.072, '#1a1e1b7c');
    stroke(g, posts, 0.25, '#30291a85');
    g.restore();
    stroke(g, posts, 0.21, '#372d23');
    stroke(g, posts, 0.096, '#a78c64');
    stroke(g, bundles, 0.078, '#292921');
    stroke(g, spikes, 0.064, '#31291e');
    g.translate(-0.021, -0.025);
    stroke(g, bundles, 0.035, '#b3a485');
    for (let j = 0; j <= n; j++) {
      disc(g, pitch * j, 0, 0.16, '#241e19');
      disc(g, pitch * j - 0.021, -0.044, 0.092, '#a5865b');
    }
    g.restore();
  }
  // Pillboxes use the door and window widths from BraidTerrain.building.
  // Parallel walls: two 2.4 m firing apertures if there's room and a 3.4 m door.
  // End walls: one 2.4 m aperture. Wall extends 0.55 m on either side of the axis.
  function edges(g, w, h, fn) {
    for (let i = 0; i < 4; i++) {
      const door = i % 2 === 0,
        l = door ? w : h,
        dy = door ? h / 2 : w / 2;
      g.save();
      g.rotate((i * Math.PI) / 2);
      g.translate(0, -dy);
      const hasSlits = l >= (door ? 13 : 4.8);
      const offset = (l + 3.4) * 0.25;
      fn(l, door, hasSlits ? (door ? [-offset, offset] : [0]) : [], i);
      g.restore();
    }
  }
  function pillbox(g, o, r) {
    const { w, h } = o;
    const [dx, dy] = sun(g, 2.4),
      x = w / 2 + 0.54,
      y = h / 2 + 0.54,
      k = Math.min(w, h) * 0.14;
    const plan = rounded(2 * x, 2 * y, k);
    bloom(g, 0, 0, w * 0.96, h * 0.93, '#513b2888');
    // The outline of the swept roof is a single convex decagon. Project only
    // edges whose outward normal faces the shadow, joining them at the tangents.
    const corners = [
      [-x + k, -y],
      [x - k, -y],
      [x, -y + k],
      [x, y - k],
      [x - k, y],
      [-x + k, y],
      [-x, y - k],
      [-x, -y + k]
    ];
    const pts = [];
    for (let j = 0; j < 8; j++) {
      const [a, b] = corners[j],
        [u, v] = corners[(j + 1) % 8];
      const t = (v - b) * dx > (u - a) * dy ? 1 : 0;
      pts.push(a + t * dx, b + t * dy, u + t * dx, v + t * dy);
    }
    const cast = path(pts);
    cast.closePath();
    stroke(g, cast, 0.76, '#1a1b151c');
    stroke(g, cast, 0.32, '#15191336');
    fill(g, cast, '#121b1896');
    fill(g, plan, '#252825');
    stroke(g, plan, 0.21, '#211d14bc');
    // A dark, jointed concrete interior and light spilling through both doors.
    const floor = rounded(w - 0.76, h - 0.76, 0.26);
    g.save();
    g.clip(floor);
    fill(
      g,
      floor,
      grad(g, -w * 0.5, -h * 0.5, w * 0.35, h * 0.47, '#363c39', '#777363', '#5c5c50', '#494941')
    );
    for (let y = -h / 2 + 1; y < h / 2; y += 1.9) {
      line(g, '#2928208c', 0.045, -w / 2, y, w / 2, y);
      line(g, '#d6ceaa3a', 0.035, -w / 2, y + 0.04, w / 2, y + 0.04);
    }
    for (let x = 0; x < w / 2; x += 2.5)
      for (const k of [-1, 1]) line(g, '#20231c52', 0.045, x * k, -h / 2, x * k, h / 2);
    grain(g, -w / 2, -h / 2, w, h, 0.24);
    for (const s of [-1, 1]) {
      g.save();
      g.scale(1, s);
      rect(g, -w / 2, -h / 2, w, 0.96, grad(g, 0, -h / 2, 0, -h / 2 + 0.96, '#101918ed', '#15171500'));
      rect(g, -w / 2, -h / 2, 0.93, h, grad(g, -w / 2, 0, -w / 2 + 0.93, 0, '#181818e8', '#18181800'));
      poly(
        g,
        grad(g, 0, -h * 0.5, 0, 0, '#e7d6a7b9', '#ede2ac00'),
        -1.7,
        -h * 0.5,
        1.7,
        -h * 0.5,
        2.3,
        0,
        -1.1,
        0
      );
      g.restore();
    }
    for (let k = 0; k < 70; k++) {
      const x = (r() - 0.5) * (w - 1.2),
        y = (r() - 0.5) * (h - 1.2);
      rect(g, x, y, 0.03 + 0.09 * r(), 0.037, r() < 0.48 ? '#dfba7599' : '#2c322ca5');
    }
    if (w >= 10 && h >= 6) {
      crate(g, w / 2 - 1.32, -h / 2 + 1.21, 1.28, 0.89, 0.08, '#7f714b', true);
      crate(g, w / 2 - 1.48, -h / 2 + 2.12, 1.34, 0.8, -0.2, '#907048');
      crate(g, -w / 2 + 1.37, h / 2 - 1.38, 1.23, 0.88, -0.22, '#625f41', true);
      const cx = -w / 2 + 1.31,
        cy = -h / 2 + 1.42;
      disc(g, cx + 0.1, cy + 0.14, 0.59, '#252522');
      disc(g, cx, cy, 0.5, '#a39b80');
      disc(g, cx, cy, 0.45, '#413e33');
      disc(g, cx, cy, 0.39, '#726b55');
      nail(g, cx + 0.18, cy + 0.14, 0.065);
    }
    g.restore();
    g.save();
    const clip = new Path2D(plan);
    clip.rect(-1.79, -h / 2 - 2.24, 3.58, h + 4.48);
    g.clip(clip);
    edges(g, w, h, (len, door, slits, i) => {
      if (door) {
        rect(g, -1.76, -2.23, 3.52, 2.79, '#24261fee');
        for (let k = 0; k < 4; k++) {
          const y = -2.13 + k * 0.47;
          rect(g, -1.7, y, 3.4, 0.43, grad(g, -1.7, 0, 1.7, 0, '#777263', '#bcb59c', '#75705f'));
          rect(g, -1.7, y, 3.4, 0.088, '#d7d2b5');
        }
        rect(g, -1.69, -0.53, 3.38, 1.11, '#807e6d');
        rect(g, -1.68, -0.44, 3.36, 0.12, '#30312a');
        grain(g, -1.7, -2.13, 3.4, 2.7, 0.17);
      }
      // Draw the solid spans around the actual openings.
      let last = -len / 2 - 0.16;
      const holes = slits.map(x => [x - 1.2, x + 1.2]);
      if (door) holes.push([-1.7, 1.7]);
      holes.sort((a, b) => a[0] - b[0]);
      holes.push([len / 2 + 0.16, 0]);
      for (const [lo, hi] of holes) {
        rect(g, last, -0.55, lo - last, 1.1, i < 2 ? '#949285' : '#79796f');
        bevel(g, last, -0.55, lo - last, 1.1, 0.14, '#403f37', '#c7c0a8');
        grain(g, last, -0.55, lo - last, 1.1, 0.18);
        last = hi;
      }
      for (const cx of slits) {
        g.save();
        g.translate(cx, 0);
        rect(g, -1.2, -0.55, 2.4, 1.1, '#171e1d');
        rect(g, -1.1, -0.48, 2.2, 0.38, '#757367');
        rect(g, -1.12, 0.15, 2.24, 0.31, '#504f44');
        line(g, '#e5ce9bba', 0.065, -0.87, -0.41, 0.86, -0.41);
        for (const s of [-1, 1]) {
          g.save();
          g.scale(s, 1);
          poly(g, '#4a4b42', 0.73, 0, 1.2, -0.55, 1.2, 0.55, 0.73, 0.16);
          line(g, '#bdb59f', 0.09, 0.73, 0, 1.2, -0.55);
          g.restore();
        }
        g.restore();
      }
    });
    g.restore();
  }
  function hatch(g, x, y, rad) {
    g.save();
    g.translate(x, y);
    g.scale(rad, rad);
    disc(g, 0.18, 0.23, 1.13, '#1d201c9e');
    disc(g, 0, 0, 1.04, '#2a3028');
    disc(g, 0, 0, 0.97, grad(g, -0.74, -0.72, 0.74, 0.84, '#e0d7be', '#969482', '#3f433b', '#212621'));
    disc(g, 0, 0, 0.76, '#171e18');
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      nail(g, 0.86 * Math.cos(a), 0.86 * Math.sin(a), 0.041);
    }
    for (let j = -3; j <= 3; j++) {
      const y = j * 0.187,
        w = Math.sqrt(0.725 * 0.725 - y * y);
      rect(g, -w, y - 0.06, w * 2, 0.116, '#515a4e');
      rect(g, -w, y - 0.068, w * 2, 0.042, '#afa993');
    }
    g.restore();
  }
  function net(g, x, y, w, h, r) {
    const k = Math.max(8, Math.round(w / 0.38)),
      v = Math.max(8, Math.round(h / 0.38));
    const p = [];
    for (let j = 0; j <= v; j++) {
      const row = [];
      const t = j / v;
      for (let i = 0; i <= k; i++) {
        const u = i / k,
          sag = (t * 0.27 + u * 0.22) * Math.sin((u - 0.25 * t) * Math.PI * 3);
        row.push([
          x + u * w - 0.55 * t + (r() - 0.5) * 0.08,
          y + t * (1 - u * 0.7) * h + sag + (r() - 0.5) * 0.087
        ]);
      }
      p.push(row);
    }
    const mesh = new Path2D();
    for (let j = 0; j <= v; j++)
      for (let i = 0; i <= k; i++) {
        const [px, py] = p[j][i];
        if (i) {
          mesh.moveTo(px, py);
          mesh.lineTo(...p[j][i - 1]);
        }
        if (j) {
          mesh.moveTo(px, py);
          mesh.lineTo(...p[j - 1][i]);
        }
      }
    g.save();
    g.translate(0.13, 0.18);
    stroke(g, mesh, 0.104, '#161e1495');
    g.restore();
    stroke(g, mesh, 0.052, '#534f35');
    const dyes = [
      '#393c25',
      '#777043',
      '#616538',
      '#6d6941',
      '#4c542e',
      '#a69867',
      '#95805a',
      '#6c663d',
      '#535734'
    ];
    for (let j = 0; j < v; j++)
      for (let i = 0; i < k; i++) {
        if (r() < 0.23) continue;
        const [xx, yy] = p[j][i];
        g.save();
        g.translate(xx, yy);
        g.rotate((r() - 0.5) * 1.4);
        const c = dyes[Math.floor(r() * dyes.length)],
          f = 0.14 + r() * 0.24,
          a = 0.27 + r() * 0.42;
        rect(g, 0.018, 0.097, a, f, '#1f241cb3');
        poly(g, c, 0, 0.03, a * 0.4, -0.03, a, 0.07, a * 0.93, f, a * 0.46, f - 0.04, 0, f + 0.02);
        line(g, '#e0d79652', 0.055, 0.02, 0.02, a * 0.45, 0.02, a * 0.8, 0.06);
        g.restore();
      }
    for (const [xx, yy] of [p[0][0], p[0][k], p[v][0], p[v][k]]) nail(g, xx, yy, 0.079);
  }
  function slab(g, o, r) {
    const w = o.w,
      h = o.h,
      a = w / 2,
      b = h / 2,
      k = Math.min(w, h) * 0.155;
    const full = rounded(w + 1.13, h + 1.13, k),
      inner = rounded(w - 0.36, h - 0.36, k * 0.65);
    stroke(g, full, 0.16, '#27271feb');
    fill(g, full, grad(g, -a, -b, a, b, '#c3bda6', '#a1a18a', '#737668', '#41433b'));
    g.save();
    g.clip(full);
    // The shell is seen in plan, with a sunlit bevel on the north-westerly rim.
    poly(
      g,
      '#ede5c778',
      -a - 0.65,
      -b - 0.65,
      a + 0.65,
      -b - 0.65,
      a - 1,
      -b + 1,
      -a + 1,
      -b + 1,
      -a + 1,
      b - 1,
      -a - 0.65,
      b + 0.65
    );
    poly(
      g,
      '#1c211d70',
      a + 0.65,
      -b - 0.65,
      a + 0.65,
      b + 0.65,
      -a - 0.65,
      b + 0.65,
      -a + 1,
      b - 1,
      a - 1,
      b - 1,
      a - 1,
      -b + 1
    );
    stroke(g, inner, 0.21, '#393a31aa');
    fill(g, inner, grad(g, -a, -b, a, b, '#b7b3a1', '#878978', '#979788', '#797d70'));
    stroke(g, inner, 0.065, '#cdc8b0');
    g.save();
    g.clip(inner);
    for (let i = 0; i < Math.ceil(w / 1.72); i++) {
      const x = -a + i * 1.72;
      rect(g, x, -b, 0.052, h, '#30372d52');
      rect(g, x + 0.052, -b, 0.034, h, '#f4e7d05e');
      for (let j = 0; j < h; j += 0.285) rect(g, x, j - b, 1.72, 0.26, r() < 0.5 ? '#c6c8b312' : '#292a2811');
    }
    for (let y = -b + 1.53; y < b; y += 3.44) {
      rect(g, -a, y, w, 0.04, '#252e244b');
      rect(g, -a, y + 0.047, w, 0.032, '#d8d4c260');
    }
    for (let i = 0; i < 75; i++) {
      const x = r() * w - a,
        y = r() * h - b;
      bloom(g, x, y, 0.23 + r() * 2, 0.19 + r() * 0.9, r() < 0.5 ? '#e0d3a734' : '#34392247');
    }
    for (let i = 0; i < 9; i++) {
      let x = r() * w - a,
        y = r() * h - b,
        angle = r() * tau;
      for (let n = 0; n < 8; n++) {
        const xx = x + Math.cos(angle) * 0.34,
          yy = y + Math.sin(angle) * 0.34;
        line(g, '#27261f77', 0.044, x, y, xx, yy);
        line(g, '#f6ead03d', 0.027, x, y + 0.05, xx, yy + 0.05);
        x = xx;
        y = yy;
        angle += (r() - 0.5) * 1.75;
      }
    }
    g.restore();
    grain(g, -a - 0.6, -b - 0.6, w + 1.2, h + 1.2, 0.28);
    for (let i = 0; i < Math.round(w * h * 0.69); i++) {
      const x = r() * w - a,
        y = r() * h - b,
        u = 0.014 + r() * 0.084;
      disc(g, x, y + u * 0.47, u * 1.36, '#e0dcc04c');
      disc(g, x, y, u, '#31332d80');
    }
    // Flared gun openings remain readable at the map's default zoom.
    edges(g, w, h, (length, door, slits) => {
      for (const x of slits) {
        g.save();
        g.translate(x, 0);
        poly(g, '#e2d9bb93', -1.48, -0.56, 1.48, -0.56, 0.66, 0.51, -0.66, 0.51);
        poly(g, '#232620', -1.27, -0.56, 1.27, -0.56, 0.63, 0.36, -0.63, 0.36);
        poly(g, '#535346', -1.08, -0.55, 1.08, -0.55, 0.78, -0.24, -0.78, -0.24);
        rect(g, -0.69, -0.18, 1.38, 0.47, '#111919');
        rect(g, -0.74, 0.24, 1.48, 0.11, '#484941');
        g.restore();
      }
      if (door) {
        rect(g, -1.77, -0.58, 3.54, 0.32, '#262922');
        rect(g, -1.75, -0.19, 3.5, 0.14, '#dfd5b8');
        for (const s of [-1, 1]) rect(g, s * 1.57 - 0.09, -0.53, 0.18, 0.66, '#4b4e43');
      }
    });
    const big = w >= 9 && h >= 7;
    hatch(g, big ? w * 0.263 : 0, big ? h * 0.146 : 0, Math.min(0.9, h * 0.11));
    if (big) {
      hatch(g, w * 0.33, -h * 0.251, 0.48);
      const x = -w * 0.19,
        y = h * 0.19;
      g.save();
      g.translate(x, y);
      rect(g, -0.96, -0.66, 2.45, 1.84, '#1a211ea8');
      tileColor(g, 2.32, 1.76, '#5c6358', '#dad3ae', '#202722', 0.14);
      tileColor(g, 1.98, 1.44, '#73796b', '#383b32', '#929885', 0.11);
      grain(g, -0.92, -0.64, 1.84, 1.28, 0.35);
      for (const s of [-1, 1]) {
        rect(g, -1.21, s * 0.45 - 0.1, 0.44, 0.2, steel);
        rect(g, -1.22, s * 0.45 - 0.13, 0.39, 0.072, '#b3b498');
        nail(g, 0.94, s * 0.58, 0.054);
      }
      rect(g, 0.47, -0.26, 0.18, 0.52, '#191d1c');
      rect(g, 0.43, -0.29, 0.1, 0.51, '#b9b19a');
      g.restore();
      if (r() > 0.47) {
        g.translate(0.23, -0.13);
        g.scale(-1, -1);
      }
      net(g, -a + 0.14, -b + 0.33, w * (0.43 + r() * 0.26), h * (0.38 + r() * 0.15), r);
    }
    g.restore();
  }
  // Rasterise the cap as a single sprite so partial opacity reveals everything
  // beneath it evenly, without ghosting from its overlapping paint strokes.
  const caps = new Map();
  function roof(g, o) {
    if (o.skin !== 'pillbox') return;
    const w = o.w + 1.6,
      h = o.h + 1.6,
      s = seed(o);
    const key = [w, h, s].join('/');
    let cap = caps.get(key);
    if (!cap) {
      const scale = Math.min(34, 768 / Math.max(w, h));
      const b = surface(Math.ceil(w * scale), Math.ceil(h * scale));
      b.translate(b.canvas.width / 2, b.canvas.height / 2);
      b.scale(b.canvas.width / w, b.canvas.height / h);
      slab(b, o, rand(s + 8237));
      cap = b.canvas;
      if (caps.size >= 12) caps.delete(caps.keys().next().value);
      caps.set(key, cap);
    }
    g.drawImage(cap, -w / 2, -h / 2, w, h);
  }
  const items = { wire, hedgehog: hedgehogs, craft, supplies, pillbox };
  function base(g, o) {
    if (!Object.prototype.hasOwnProperty.call(items, o.skin)) return;
    g.save();
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    items[o.skin](g, o, rand(seed(o) + 941));
    g.restore();
  }
  root.RoadDefenses = Object.freeze({ base, roof });
})(globalThis);
