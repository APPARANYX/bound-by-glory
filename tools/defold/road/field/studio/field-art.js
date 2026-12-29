// Original BRAID field defenses. Draw on a local canvas in world metres. Barrier
// endpoints lie on X. Nest (0,0) is the gun pivot. Its forward direction is -Y.
// Baked ground and moving gun are separate. No crew belongs to the artwork.
(function (root) {
  'use strict';
  const depths = Object.freeze({ sandbags: 0.72, logs: 1, teeth: 1.3, stakes: 1.8, gate: 1.9 });
  const { PI, cos, sin, hypot, atan2, min, max, round, ceil, abs } = Math;
  const tau = 2 * PI,
    iron = '#181c1b';
  const rng = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const seed = o =>
    Math.imul(round((o.x || 0) * 97), 17939) ^ Math.imul(round((o.z || 0) * 53), 42703) ^ 286567;
  function surface(w, h) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h).getContext('2d');
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }
  function sun(g, d) {
    const m = g.getTransform(),
      a = atan2(3.8, 2.6) - atan2(m.b, m.a);
    return [d * cos(a), d * sin(a)];
  }
  function path(v) {
    const p = new Path2D();
    p.moveTo(v[0], v[1]);
    for (let j = 2; j < v.length; j += 2) p.lineTo(v[j], v[j + 1]);
    return p;
  }
  function rect(g, c, x, y, w, h) {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  }
  function poly(g, c, ...v) {
    g.fillStyle = c;
    g.fill(path(v));
  }
  function oval(g, c, x, y, w, h = w, a = 0) {
    g.beginPath();
    g.ellipse(x, y, w, h, a, 0, tau);
    g.fillStyle = c;
    g.fill();
  }
  function line(g, c, w, ...v) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke(path(v));
  }
  function grad(g, x, y, X, Y, ...stops) {
    const p = g.createLinearGradient(x, y, X, Y);
    stops.forEach((c, i) => p.addColorStop(i / (stops.length - 1), c));
    return p;
  }
  function glow(g, x, y, w, h, c, t = 0.72) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const p = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    p.addColorStop(0, c);
    p.addColorStop(t, c.slice(0, 7) + '4a');
    p.addColorStop(1, c.slice(0, 7) + '00');
    rect(g, p, -1, -1, 2, 2);
    g.restore();
  }
  function bolt(g, x, y, r = 0.027) {
    oval(g, '#070905c4', x + 0.27 * r, y + 0.42 * r, r * 1.56);
    oval(g, '#c6c3ad', x, y, r);
    oval(g, '#484b41', x + 0.22 * r, y + 0.32 * r, r * 0.8);
  }
  let noise;
  function grain(g, x, y, w, h, alpha = 0.27, unit = 0.014) {
    if (!noise) {
      const s = surface(184, 184),
        r = rng(47642),
        buf = s.createImageData(184, 184),
        p = buf.data;
      for (let j = 0; j < p.length; j += 4) {
        const v = r() + r() - 0.96;
        p[j] = v < 0 ? 14 : 251;
        p[j + 1] = v < 0 ? 13 : 241;
        p[j + 2] = v < 0 ? 11 : 223;
        p[j + 3] = min(255, abs(v) * 420);
      }
      s.putImageData(buf, 0, 0);
      noise = s.canvas;
    }
    g.save();
    g.globalAlpha *= alpha;
    g.translate(x, y);
    g.scale(unit, unit);
    const p = g.createPattern(noise, 'repeat');
    rect(g, p, 0, 0, w / unit, h / unit);
    g.globalAlpha *= 0.61;
    g.scale(3.74, 3.74);
    rect(g, p, 0, 0, w / (3.74 * unit), h / (3.74 * unit));
    g.restore();
  }
  function scatter(g, r, x, y, w, h, n) {
    for (let i = 0; i < n; i++) {
      const a = x + (r() - 0.5) * w,
        b = y + (r() - 0.5) * h,
        d = 0.009 + r() * 0.039;
      oval(g, '#21180a61', a + 0.014, b + 0.024, d * 1.3, d * 0.86);
      oval(g, r() < 0.42 ? '#ccae76ac' : '#776044ac', a, b, d * 1.13, d * 0.81);
      if (d > 0.026)
        line(g, '#ffe3ac7a', 0.012, a - 0.72 * d, b, a - 0.45 * d, b - d * 0.48, a + 0.67 * d, b - d * 0.48);
    }
  }
  // Sandbags use small cached cloth swatches. Corrugation, seams, ties and dirt
  // are drawn at the same scale whether the map is painted in chunks or whole.
  const cloth = [];
  function sack(id) {
    if (cloth[id]) return cloth[id];
    const g = surface(148, 88),
      r = rng(541 + id * 3117);
    const tone = ['#b69f73', '#aa986e', '#ab9c76', '#bdab84', '#9b9569', '#b2a07d', '#c3ad81', '#a39371'][
      id % 8
    ];
    g.translate(74, 44);
    const s = new Path2D();
    s.moveTo(-60, 0);
    s.bezierCurveTo(-57, -16, -69, -39, -42, -32);
    s.bezierCurveTo(-30, -37 + r() * 8, 13, -30 - r() * 9, 39, -31);
    s.quadraticCurveTo(60, -32, 53, -17);
    s.lineTo(58, -10);
    s.lineTo(55, -2);
    s.lineTo(61, 17);
    s.quadraticCurveTo(59, 35, 45, 29);
    s.bezierCurveTo(9, 36, -27, 34 - r() * 4, -43, 29);
    s.quadraticCurveTo(-68, 38, -58, 19);
    s.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 8;
    g.strokeStyle = '#241b13c0';
    g.stroke(s);
    // Knotted, tucked burlap neck.
    poly(g, '#4b3d24', 48, -10, 59, -6, 67, -14, 71, 1, 69, 12, 57, 7, 50, 12);
    poly(g, '#a7915c', 57, -4, 67, -11, 69, -1, 62, 4, 69, 8, 60, 5);
    line(g, '#d1be94', 2, 60, -8, 60, 8);
    g.save();
    g.clip(s);
    rect(g, grad(g, 0, -34, 0, 34, '#50442d', tone, '#d8c39a', tone, tone, '#54452f'), -68, -38, 134, 82);
    rect(
      g,
      grad(g, -61, 0, 60, 0, '#302813be', '#64522f13', '#06050600', '#614f2d22', '#3526149e'),
      -65,
      -38,
      135,
      80
    );
    for (let j = 0; j < 13; j++) {
      const x = (r() - 0.5) * 117,
        y = (r() - 0.5) * 61;
      glow(g, x, y, 6 + 18 * r(), 3 + 10 * r(), r() > 0.28 ? '#5c432944' : '#f3dbae75', 0.17);
    }
    for (const k of [-1, 1]) {
      for (let j = 0; j < 11; j++) {
        const t = (r() - 0.5) * 52,
          xx = k * (54 - 4 * r()),
          yy = t * 0.65 + r() * 9 - 5,
          u = xx - k * (r() * 22 + 3);
        poly(g, '#45351e70', xx, t - 3, u, yy, xx, t + 4);
        line(g, '#f2deaf7e', 1.2, xx, t - 3, u, yy);
      }
      for (let j = 0; j < 8; j++) {
        const x = (r() - 0.5) * 93,
          v = k * (30 - r() * 9);
        poly(g, '#5943247a', x, k * 34, x + 5, v - 5 * k, x + 9, k * 33);
        line(g, '#ebcd8ca1', 1, x + 1, k * 29, x + 5, v - 5 * k);
      }
    }
    for (let i = -31; i < 34; i += 3) line(g, '#fbf0c02c', 0.7, -56, i - 1, 0, i + 1, 53, i);
    for (let i = -60; i < 60; i += 3) line(g, '#2a221732', 0.8, i, -32, i + 1, 0, i, 35);
    const y = 19 + r() * 7;
    line(g, '#36260ca6', 1.4, -53, y - 3, -32, y, 39, y - 1, 54, y - 5);
    for (let k = -44; k <= 45; k += 5) line(g, '#f8e0accc', 1.55, k, y - 3, k + 1, y + 1);
    grain(g, -63, -34, 126, 70, 0.32, 1.2);
    g.restore();
    g.lineWidth = 1.3;
    g.strokeStyle = '#d6c4868c';
    g.stroke(s);
    return (cloth[id] = g.canvas);
  }
  function bags(g, r, L, D) {
    const [dx, dy] = sun(g, 0.51);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const end = max(0, L / 2 - D * 0.38);
    line(g, '#22170c23', D * 1.32, -end + dx * 0.64, dy * 0.64, end + dx * 0.64, dy * 0.64);
    line(g, '#1a130c6a', D * 0.95, -end + dx, dy, end + dx, dy);
    line(g, '#21190eb5', D * 1.09, -end, 0, end, 0);
    const n = max(1, round(L / 0.78)),
      step = L / n,
      rows = max(1, min(5, round(D / 0.4))),
      d = D / rows;
    for (let k = 0; k < rows; k++) {
      const center = (k + 0.5) * d - D / 2;
      for (let j = 0; j < n + (k % 2); j++) {
        const lo = max(0.0, j - (k % 2) * 0.5),
          hi = min(n, j + 1 - (k % 2) * 0.5);
        const x = ((lo + hi) * step) / 2 - L / 2,
          y = center + (r() - 0.5) * d * 0.1;
        const w = step * (hi - lo) * 1.2,
          h = d * (1.16 + 0.11 * r());
        g.save();
        g.translate(x, y);
        g.rotate((r() - 0.5) * 0.15);
        if (r() < 0.5) g.scale(-1, 1);
        g.drawImage(sack((32 * r()) | 0), -w / 2, -h / 2, w, h);
        g.restore();
      }
    }
  }

  // Concrete, weathered faces around an off-centre chipped crown. The
  // footprint remains a straight row even when one casting is misaligned.
  function teeth(g, r, L, D) {
    const n = max(1, round(L / 1.68)),
      step = L / n;
    const [sx, sy] = sun(g, 1.11);
    for (let i = 0; i < n; i++) {
      g.save();
      g.translate((i + 0.5) * step - L / 2, (r() - 0.5) * 0.07);
      const w = min(0.72, step * 0.448),
        h = D * 0.49,
        c = w * (0.22 + 0.16 * r()),
        d = h * (0.28 + 0.08 * r());
      const a = (r() - 0.5) * 0.15;
      const dx = sx * cos(a) + sy * sin(a),
        dy = sy * cos(a) - sx * sin(a);
      g.rotate(a);
      glow(g, 0, 0.04, w * 1.81, h * 1.72, '#2b1908ae');
      scatter(g, r, 0, 0, 3.25 * w, 2.8 * h, 24);
      const bot = [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h]
      ];
      const top = [
        [-c, -d],
        [c, -d],
        [c, d],
        [-c, d]
      ];
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4,
          p = top[j],
          q = top[k];
        poly(g, '#17171079', ...bot[j], ...bot[k], q[0] + dx, q[1] + dy, p[0] + dx, p[1] + dy);
      }
      rect(g, '#17171042', dx - c, dy - d, 2 * c, 2 * d);
      rect(g, '#4b493ee0', -w - 0.045, -h - 0.044, 2 * w + 0.09, 2 * h + 0.095);
      const nrm = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0]
      ];
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4,
          p = bot[j],
          q = bot[k],
          u = top[j],
          v = top[k];
        g.save();
        g.clip(path([...p, ...q, ...v, ...u]));
        const [nx, ny] = nrm[j],
          dot = nx * dx + ny * dy;
        const tone =
          dot < -0.85
            ? ['#e5ddc6', '#c8c4b0', '#807456']
            : dot < -0.31
              ? ['#c5c1ae', '#b7b29d', '#6e6a4b']
              : dot < 0.18
                ? ['#afa98f', '#948c77', '#54523f']
                : dot < 0.78
                  ? ['#8e8771', '#757363', '#474432']
                  : ['#787362', '#646255', '#3c382b'];
        rect(g, grad(g, nx * c, ny * d, nx * w, ny * h, ...tone), -w, -h, 2 * w, 2 * h);
        const mix = (a, b, t) => a.map((v, m) => v + (b[m] - v) * t);
        for (let k = 1; k < 5; k++) {
          const t = k * 0.2;
          line(g, '#19160d35', 0.011, ...mix(u, p, t), ...mix(v, q, t));
          line(g, '#fce7b83c', 0.012, ...mix(u, p, t - 0.022), ...mix(v, q, t - 0.022));
        }
        for (let k = 0; k < 13; k++) {
          const t = r(),
            l = mix(u, v, t),
            b = mix(p, q, t);
          line(
            g,
            k % 3 ? '#473e251f' : '#fdf3ca19',
            0.011 + r() * 0.045,
            ...mix(l, b, r() * 0.3),
            ...mix(l, b, 0.36 + 0.64 * r())
          );
        }
        line(g, '#e5dcbc8c', 0.023, ...p, ...u);
        grain(g, -w, -h, 2 * w, 2 * h, 0.29, 0.016);
        g.restore();
      }
      const cap = path([-c + 0.08, -d, c, -d, c, d * 0.64, c * 0.72, d, -c, d, -c, -d * 0.65]);
      cap.closePath();
      g.save();
      g.clip(cap);
      rect(g, '#c6c0a7', -c, -d, 2 * c, 2 * d);
      grain(g, -c, -d, 2 * c, 2 * d, 0.29, 0.015);
      line(
        g,
        '#443f32b2',
        0.01,
        c * 0.8,
        d * 0.6,
        c * 0.1,
        d * 0.36,
        -c * 0.08,
        d * 0.1,
        c * 0.09,
        -d * 0.3,
        -c * 0.78,
        -d
      );
      g.restore();
      line(g, '#ffedc2a1', 0.024, -c, d, -c, -d * 0.65, -c + 0.08, -d, c, -d);
      if (r() < 0.64) {
        line(g, '#2420168b', 0.049, -0.08, 0.03, -0.065, -0.018, 0.055, 0.023, 0.07, 0.03);
        line(g, '#89573a', 0.029, -0.08, 0.02, -0.07, -0.045, 0.042, -0.03, 0.07, 0);
        line(g, '#ecd4aa', 0.01, -0.065, -0.058, 0.04, -0.042);
      }
      g.restore();
    }
  }

  // A bark-covered log, stripped along its crown and checked at the ends.
  function timber(g, r, L, d, pale = false) {
    const k = L * 0.5,
      h = d * 0.5;
    const p = path([
      -k,
      -h * 0.7,
      -k * 0.92,
      -h,
      -k * 0.36,
      -h * 0.93,
      0.24 * k,
      -h,
      0.93 * k,
      -h * 0.9,
      k,
      -h * 0.81,
      k,
      h * 0.87,
      0.8 * k,
      h,
      -0.24 * k,
      h * 0.98,
      -0.86 * k,
      h * 0.9,
      -k,
      h * 0.8
    ]);
    p.closePath();
    g.save();
    g.clip(p);
    rect(
      g,
      grad(
        g,
        0,
        -h,
        0,
        h,
        ...(pale
          ? ['#65402d', '#cead7e', '#a58361', '#806344', '#46291c']
          : ['#3b3022', '#9a7249', '#926341', '#673e29', '#301b14'])
      ),
      -k,
      -h,
      L,
      d
    );
    for (let j = 0; j < 18 + L * 6; j++) {
      const x = (r() - 0.59) * L,
        y = (r() - 0.5) * d,
        w = (0.035 + 0.33 * r()) * L;
      const a = (r() - 0.5) * d * 0.19;
      line(
        g,
        j % 4 ? '#391b1278' : '#faca838e',
        0.004 + 0.019 * r(),
        x,
        y,
        x + w * 0.34,
        y + a,
        x + w * 0.7,
        y - a * 0.35,
        x + w,
        y
      );
    }
    for (let j = 0; j < L * 0.8; j++) {
      const x = (r() - 0.5) * L,
        y = (r() - 0.5) * d * 0.57;
      oval(g, '#d4a264', x, y, 0.11, d * 0.118, 0.04);
      oval(g, '#442b1a', x, y, 0.088, d * 0.091, 0.04);
      oval(g, '#af7045', x - 0.01, y, 0.043, d * 0.068, 0.04);
      line(g, '#381f149e', 0.012, x - 0.07, y, x + 0.055, y + 0.011, x + 0.18, y + 0.025);
    }
    grain(g, -k, -h, L, d, 0.32);
    for (const a of [-1, 1]) {
      rect(g, '#caa06b', a * k, -h, -a * 0.045, d);
      for (let j = 0; j < 4; j++)
        line(
          g,
          '#28140ce0',
          0.012,
          a * k,
          (j / 5 - 0.33) * d,
          a * (k - 0.026 - r() * 0.1),
          (j / 5 - 0.33) * d + 0.012
        );
    }
    g.restore();
    g.strokeStyle = '#211a129a';
    g.lineWidth = 0.031;
    g.stroke(p);
  }
  function post(g, x, y, r) {
    oval(g, '#261807cc', x + 0.06, y + 0.07, r * 1.35);
    oval(g, '#4b2e20', x, y, r * 1.12);
    oval(g, '#c09966', x, y, r * 0.94);
    oval(g, '#8d603d', x - 0.011, y, r * 0.68);
    oval(g, '#b98250', x - 0.011, y, r * 0.55);
    oval(g, '#4b2715', x - 0.014, y, r * 0.18);
    line(g, '#271306', 0.015, x + 0.013, y - 0.009, x + r * 0.42, y - r * 0.35, x + r * 0.78, y - r * 0.54);
  }
  function logs(g, r, L, D) {
    const n = max(1, ceil(L / 4.6)),
      step = L / n,
      rows = max(2, min(6, round(D / 0.34))),
      d = D / rows;
    const [dx, dy] = sun(g, 0.91);
    const sh = new Path2D();
    sh.rect(-L / 2 + dx, -D / 2 + dy, L, D);
    sh.rect(-L / 2 + dx * 0.44, -D / 2 + dy * 0.44, L, D);
    g.fillStyle = '#150e087e';
    g.fill(sh);
    for (let j = 0; j < n; j++) {
      g.save();
      g.translate((j + 0.5) * step - L / 2, 0);
      for (let k = 0; k < rows; k++) {
        g.save();
        g.translate((r() - 0.5) * 0.12, (k + 0.5) * d - D / 2);
        g.rotate(0.024 * (r() - 0.5));
        timber(g, r, step - 0.13 * r(), d * 1.13, k === 1);
        g.restore();
      }
      for (const dir of [-1, 1]) {
        const x = dir * step * 0.34;
        for (const v of [-1, 1]) post(g, x, v * D * 0.5, 0.108);
        line(g, '#1c1d1acc', 0.092, x, -D * 0.43, x, D * 0.43);
        line(g, '#63422a', 0.065, x - 0.015, -D * 0.43, x - 0.015, D * 0.43);
        for (let k = 0; k < 3; k++) {
          const u = x + k * 0.032 - 0.037;
          line(g, '#302b22', 0.023, u, -D * 0.53, u - 0.01, 0, u + 0.016, D * 0.48);
          line(g, '#dac399', 0.009, u, -D * 0.52, u - 0.01, 0, u + 0.016, D * 0.48);
        }
      }
      if (j % 2 === 0 && step > 2) {
        const t = step * 0.26;
        g.save();
        g.rotate(atan2(D * 0.8, 2 * t));
        timber(g, r, hypot(2 * t, D * 0.8), 0.206, false);
        for (const dir of [-1, 1]) bolt(g, dir * t * 0.9, 0, 0.039);
        g.restore();
      }
      g.restore();
    }
  }
  function metal(g, x, y, u, v, d) {
    const a = atan2(v - y, u - x),
      w = hypot(v - y, u - x);
    g.save();
    g.translate(x, y);
    g.rotate(a);
    rect(g, iron, 0, -d * 0.62, w, d * 1.24);
    rect(g, grad(g, 0, -d / 2, 0, d / 2, '#b5b1a1', '#66665e', '#3e4643', '#161911'), 0, -d / 2, w, d);
    rect(g, '#dab795b5', 0, -d * 0.51, w, d * 0.115);
    for (let j = 0; j < w / 0.27; j++) {
      const b = (j * 0.895 + 0.016) % w;
      rect(g, '#984f2aae', b, -d * 0.21, min(0.078, w - b), d * 0.54);
    }
    g.restore();
  }
  function stakes(g, r, L, D) {
    const n = max(1, round(L / 1.36)),
      step = L / n;
    const [dx, dy] = sun(g, 1.49);
    for (let j = 0; j < n; j++) {
      g.save();
      g.translate((j + 0.5) * step - L / 2, 0);
      const x = (r() - 0.5) * min(0.42, step * 0.5),
        b = D * 0.44,
        y = -D * 0.48;
      const d = 0.25 + r() * 0.07;
      glow(g, 0, b, 0.47, 0.44, '#281a08af');
      scatter(g, r, 0, b, 1, 0.72, 9);
      line(g, '#1c140d42', d * 1.41, 0, b, x + dx, y + dy);
      line(g, '#1d1b13a9', d, 0, b, x + dx, y + dy);
      line(g, '#1c1c1694', 0.11, x - 0.16 + dx, y + dy, x + 0.16 + dx, y + dy);
      post(g, -0.22, 0.17, 0.118);
      post(g, 0.22, 0.15, 0.12);
      g.save();
      g.translate(0, 0.15);
      timber(g, r, 0.81, 0.18, true);
      g.restore();
      g.save();
      g.translate(x * 0.5, (y + b) * 0.5);
      g.rotate(atan2(y - b, x));
      const w = hypot(x, b - y);
      timber(g, r, w, d, r() > 0.64);
      for (const a of [-0.22, 0.14, 0.19]) {
        rect(g, '#2e2c20', a * w, -d * 0.57, 0.042, d * 1.14);
        rect(g, '#bca27f', a * w, -d * 0.57, 0.016, d * 1.1);
      }
      const k = w * 0.5;
      poly(
        g,
        iron,
        k - 0.29,
        -d * 0.59,
        k - 0.03,
        -d * 0.62,
        k + 0.14,
        0,
        k - 0.03,
        d * 0.63,
        k - 0.29,
        d * 0.59
      );
      poly(g, '#675846', k - 0.25, -d * 0.47, k - 0.04, -d * 0.51, k + 0.1, 0, k - 0.25, 0);
      line(g, '#e0d0a4c2', 0.018, k - 0.21, -d * 0.48, k - 0.02, -d * 0.48, k + 0.1, 0);
      bolt(g, k - 0.17, 0, 0.032);
      bolt(g, k - 0.07, 0, 0.024);
      // Thin crust of damp sand at the embedded end.
      for (let i = 0; i < 16; i++) rect(g, '#ad977585', -k + 0.29 * r(), (r() - 0.5) * 0.8 * d, 0.024, 0.028);
      g.restore();
      g.restore();
    }
  }
  function gate(g, r, L, D) {
    const n = max(1, round(L / 2.9)),
      step = L / n;
    const [dx, dy] = sun(g, 1.65);
    for (let j = 0; j < n; j++) {
      const w = step * 0.477,
        h = D * 0.46,
        top = -h * 0.82,
        back = h * 0.9;
      g.save();
      g.translate((j + 0.5) * step - L / 2, 0);
      const parts = max(4, round((2 * w) / 0.287));
      // Lattice shadow falling away from the raised fence. Braces descend
      // toward the back rollers. No side face is projected into the plan.
      for (let k = 0; k <= parts; k++) {
        const x = (2 * w * k) / parts - w;
        line(g, '#16191479', 0.075, x, -h, x + dx, top + dy);
      }
      for (let k = 0; k <= 3; k++)
        line(
          g,
          '#14151083',
          0.094,
          -w + (dx * k) / 3,
          -h + ((top + h + dy) * k) / 3,
          w + (dx * k) / 3,
          -h + ((top + h + dy) * k) / 3
        );
      line(g, '#1c1914a4', 0.13, -w + dx, top + dy, -w, back, w, back, w + dx, top + dy);
      for (const a of [-1, 1]) {
        const x = w * a;
        for (const y of [-h, back]) {
          oval(g, '#24221cac', x + 0.08, y + 0.09, 0.21, 0.19);
          rect(g, iron, x - 0.16, y - 0.14, 0.32, 0.28);
          rect(
            g,
            grad(g, x, y - 0.11, x, y + 0.105, '#382717', '#b8a486', '#714931', '#392a20'),
            x - 0.12,
            y - 0.11,
            0.24,
            0.22
          );
        }
        metal(g, x, -h, x, h, 0.115);
      }
      metal(g, -w, back, w, back, 0.085);
      metal(g, -w, -h, w, -h, 0.1);
      for (let k = 0; k <= parts; k++) {
        const x = (2 * w * k) / parts - w;
        metal(g, x, -h, x, top, 0.064);
      }
      // Upper and lower diagonals are separate, rusted angle iron.
      for (const a of [-1, 1]) {
        metal(g, a * w, top, a * w * 0.22, back, 0.099);
        metal(g, 0, top, a * w, back, 0.071);
        bolt(g, a * w * 0.22, back);
        bolt(g, a * w, back, 0.043);
      }
      metal(g, -w, top, w, top, 0.138);
      for (let k = 0; k <= parts; k++) {
        const x = (2 * w * k) / parts - w;
        bolt(g, x, top, 0.022);
        if (k % 2 === 0) {
          line(g, '#211c16', 0.033, x - 0.035, -h - 0.038, x + 0.03, top + 0.09);
          line(g, '#b59570', 0.012, x - 0.045, -h - 0.038, x + 0.02, top + 0.09);
        }
      }
      for (const a of [-1, 1]) {
        metal(g, a * w, top, a * w * 0.94, back, 0.14);
        bolt(g, a * w, top, 0.042);
      }
      for (let i = 0; i < 21; i++)
        rect(g, '#975332ba', (r() - 0.5) * w * 2, top + (r() - 0.5) * 0.09, 0.05 * r(), 0.023);
      g.restore();
    }
  }

  // Exact berm lines in the kit's nests.js projection. Soldiers, crew slots
  // and collision use this same pivot and conversion. Keep the rear open.
  const M = 1.14 / 80;
  const berms = [
    [
      [-34, -42],
      [-130, -12],
      [-190, 66],
      [-198, 168]
    ],
    [
      [20, -42],
      [104, -24],
      [164, 54],
      [182, 114],
      [152, 174]
    ]
  ];
  function ammo(g, x, y, a, green) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const w = 0.56,
      h = 0.298;
    rect(g, '#1b1815b3', -0.2, -0.071, w + 0.045, h + 0.044);
    rect(g, iron, -w * 0.53, -h * 0.55, w * 1.06, h * 1.1);
    rect(g, green ? '#656442' : '#53574b', -w / 2, -h / 2, w, h);
    line(g, '#bdb58b', 0.019, -w * 0.48, h * 0.44, -w * 0.48, -h * 0.45, w * 0.48, -h * 0.45);
    for (const a of [-1, 1]) {
      rect(g, '#24251f', a * 0.19 - 0.022, -0.15, 0.044, 0.31);
      rect(g, '#88886d', a * 0.19 - 0.022, -0.15, 0.023, 0.295);
      bolt(g, 0.12 * a, 0.01, 0.018);
    }
    rect(g, '#25291c', -0.13, -0.035, 0.26, 0.077);
    rect(g, '#86846c', -0.12, -0.029, 0.24, 0.046);
    for (let i = 0; i < 5; i++) rect(g, '#d6c48ea8', -0.13 + i * 0.03, 0.081, 0.019, 0.02);
    grain(g, -w / 2, -h / 2, w, h, 0.34);
    g.restore();
  }
  function nest(g, o, r) {
    const outline = path(
      [...berms[0]]
        .reverse()
        .concat(berms[1])
        .flat()
        .map(n => n * M)
    );
    for (let j = 0; j < 25; j++) outline.lineTo(2.22 - 0.202 * j, 2.33 + 0.18 * r() + 0.1 * sin(j * 2));
    outline.closePath();
    glow(g, 0, 1, 3.91, 2.46, '#3b271486', 0.85);
    g.save();
    g.clip(outline);
    rect(
      g,
      grad(g, 0, -0.7, 0, 2.47, '#392814d6', '#735438d0', '#674522b8', '#4a331670', '#644a241d'),
      -3,
      -0.7,
      6,
      3.25
    );
    grain(g, -3, -0.68, 6, 3.17, 0.29, 0.017);
    scatter(g, r, -0.18, 1.1, 5.7, 2.8, 92);
    // Worn planks and discarded cartridge cases lie under the live crew.
    for (let k = 0; k < 6; k++) {
      const x = -1.06 + k * 0.36,
        y = 1.49 + 0.13 * r();
      g.save();
      g.translate(x, y);
      g.rotate(0.054 * (r() - 0.5));
      rect(g, '#372915b3', -0.17, -0.66, 0.34, 1.31);
      rect(g, k % 2 === 0 ? '#795e3e' : '#87694a', -0.17, -0.7, 0.3, 1.29);
      for (let j = 0; j < 13; j++) {
        const x = -0.155 + 0.27 * r(),
          y = -0.68 + 0.73 * r();
        line(g, j % 3 ? '#23170658' : '#c8976661', 0.01, x, y, x + 0.012, y + 0.1 + r() * 0.48);
      }
      rect(g, '#edc89563', -0.167, -0.68, 0.02, 1.22);
      for (const a of [-1, 1]) bolt(g, 0, a * 0.51, 0.021);
      grain(g, -0.176, -0.68, 0.33, 1.27, 0.3);
      g.restore();
    }
    for (let i = 0; i < 45; i++) {
      const x = 0.45 + r() * 0.93,
        y = 0.17 + r() * 0.82;
      const a = r() * tau,
        u = x + 0.09 * cos(a),
        v = y + 0.09 * sin(a);
      line(g, '#191108ae', 0.035, x + 0.018, y + 0.02, u + 0.018, v + 0.02);
      line(g, '#cd9c50', 0.028, x, y, u, v);
      line(g, '#f3d384', 0.011, x, y, u, v);
    }
    g.restore();
    scatter(g, r, 0, 2.44, 4.7, 0.36, 51);
    for (const line of berms) {
      for (let i = 1; i < line.length; i++) {
        const [x, y] = line[i - 1],
          [a, b] = line[i],
          d = hypot(a - x, b - y) * M;
        g.save();
        g.translate((x + a) * 0.5 * M, (y + b) * 0.5 * M);
        g.rotate(atan2(b - y, a - x));
        scatter(g, r, 0, 0, d + 0.1, 1.27, 17);
        bags(g, r, d + 0.235, 0.686);
        g.restore();
      }
    }
    ammo(g, -1.884, 1.1, -0.181, !o.side);
    ammo(g, -1.79, 0.703, -0.252, !o.side);
    ammo(g, 1.69, 1.473, 0.242, !!o.side);
    // Fixed tripod and handwheel. The receiver and belt belong to gun().
    const [sx, sy] = sun(g, 0.5);
    const feet = o.side
      ? [
          [0, -0.51],
          [-0.56, 0.67],
          [0.56, 0.67]
        ]
      : [
          [0, -0.42],
          [-0.51, 0.65],
          [0.51, 0.65]
        ];
    for (const [x, y] of feet) {
      line(g, '#13140fb2', 0.095, x, y, sx, sy);
      oval(g, iron, x, y, 0.092, 0.056);
      metal(g, x, y, 0, 0, 0.073);
      bolt(g, x, y, 0.028);
    }
    metal(g, -0.437, 0.5, 0.437, 0.5, 0.061);
    if (o.side) for (const a of [-1, 1]) metal(g, a * 0.337, 0.19, a * 0.13, -0.16, 0.066);
    oval(g, '#121711', 0, 0, 0.157);
    oval(g, '#666557', 0, 0, 0.127);
    bolt(g, 0, 0, 0.083);
  }
  function gun(g, o) {
    const ge = !!o.side,
      r = rng(seed(o)),
      w = ge ? 0.105 : 0.14;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    if (o.wreck) {
      glow(g, 0, 0.14, 1.64, 1.19, '#090909e8', 0.53);
      for (let i = 0; i < 60; i++) {
        const x = r() * 1.54 - 0.74,
          y = r() * 1.21 - 0.53;
        line(g, i % 2 ? '#201e17ae' : '#35332cd1', 0.012 + r() * 0.063, x, y, x + r() * 0.09, y + 0.09 * r());
      }
      g.rotate(0.61);
    }
    const [sx, sy] = sun(g, 0.58);
    line(g, '#0c0f0c8a', 0.115, sx, sy - 0.879, sx, sy + 0.62);
    rect(g, '#100e0a91', sx - 0.136, sy - 0.205, 0.252, 0.572);
    // Feed box beside the receiver and a short, curved exposed belt.
    rect(g, '#1e1d16', -0.54, -0.22, 0.209, 0.4);
    rect(g, '#635f46', -0.52, -0.2, 0.166, 0.36);
    rect(g, '#28281c', -0.493, -0.179, 0.119, 0.32);
    if (!o.wreck) {
      const count = min(10, o.belt == null ? 10 : max(0, o.belt));
      for (let i = 0; i < count; i++) {
        const x = -0.093 - i * 0.037,
          y = -0.079 + 0.091 * sin(i * 0.36);
        line(g, '#171507', 0.04, x, y - 0.07, x, y + 0.081);
        line(g, '#c18c41', 0.027, x, y - 0.067, x, y + 0.068);
        rect(g, '#f4d796', x - 0.016, y + 0.047, 0.03, 0.016);
        rect(g, '#393c2c', x - 0.021, y, 0.043, 0.036);
      }
    }
    // Ventilated barrel shroud, ring sights and distinct muzzle profiles.
    rect(g, iron, -w * 0.54, -0.823, w * 1.08, 0.728);
    rect(
      g,
      grad(g, -w * 0.5, 0, w * 0.5, 0, '#4e564e', '#a4aaa2', '#5c635d', '#363c39', '#141a1a'),
      -w * 0.49,
      -0.809,
      w * 0.98,
      0.687
    );
    for (let i = 0; i < (ge ? 8 : 13); i++) {
      const y = -0.752 + i * (ge ? 0.069 : 0.043);
      if (ge) {
        oval(g, '#131915', -0.01, y, 0.021, 0.027);
        rect(g, '#111812', 0.028, y - 0.023, 0.014, 0.047);
        rect(g, '#abb09a', -0.027, y + 0.024, 0.038, 0.006);
      } else {
        for (let k = -1; k <= 1; k++) oval(g, '#18191b', k * 0.045, y + (k ? 0.017 : 0), 0.013, 0.014);
      }
    }
    if (ge) {
      poly(g, '#131715', -0.075, -0.9, 0.075, -0.9, 0.042, -0.795, -0.042, -0.795);
      line(g, '#858f87', 0.014, -0.036, -0.8, -0.063, -0.893);
    } else {
      rect(g, '#191e20', -0.05, -0.9, 0.1, 0.104);
      rect(g, '#797e77', -0.035, -0.897, 0.027, 0.083);
    }
    rect(g, '#141814', -0.085, -0.773, 0.17, 0.045);
    rect(g, '#93968a', -0.065, -0.78, 0.126, 0.017);
    rect(g, '#181e1b', -0.112, -0.221, 0.224, 0.555);
    rect(g, grad(g, -0.1, 0, 0.1, 0, '#a4a898', '#6e736c', '#3d4540', '#2b2e29'), -0.092, -0.2, 0.184, 0.522);
    rect(g, '#202620', -0.116, -0.145, 0.239, 0.128);
    rect(g, '#6b7166', -0.095, -0.14, 0.191, 0.087);
    for (const a of [-1, 1]) {
      rect(g, iron, 0.082 * a - 0.008, -0.021, 0.016, 0.268);
      bolt(g, 0.067 * a, -0.166, 0.018);
      bolt(g, 0.068 * a, 0.239, 0.016);
    }
    rect(g, iron, -0.045, 0.006, 0.09, 0.16);
    rect(g, '#7e8073', -0.036, 0.022, 0.059, 0.126);
    rect(g, '#1a201e', -0.056, 0.068, 0.114, 0.037);
    bolt(g, 0.132, 0.062, 0.041);
    if (ge) {
      rect(g, '#161b18', -0.056, 0.31, 0.112, 0.165);
      poly(g, '#241911', -0.073, 0.415, 0.07, 0.415, 0.091, 0.723, -0.09, 0.723);
      poly(g, '#895532', -0.05, 0.42, 0.052, 0.42, 0.063, 0.688, -0.069, 0.688);
      line(g, '#c48d5b', 0.014, -0.041, 0.437, -0.052, 0.68);
      line(g, '#623417', 0.024, 0.021, 0.446, 0.036, 0.676);
      rect(g, iron, -0.103, 0.694, 0.2, 0.041);
    } else {
      rect(g, '#252b21', -0.101, 0.29, 0.202, 0.122);
      rect(g, '#69715e', -0.09, 0.29, 0.171, 0.052);
      rect(g, '#171a14', -0.057, 0.339, 0.114, 0.17);
      rect(g, '#78482a', -0.036, 0.386, 0.071, 0.115);
      bolt(g, 0.0, 0.403, 0.016);
    }
    if (o.wreck) {
      rect(g, '#19160dcf', -0.08, -0.854, 0.166, 1.31);
      line(g, '#1e1e1d', 0.056, -0.11, -0.37, 0.034, -0.526, 0.28, -0.57);
    } else if (o.firing) {
      glow(g, 0, -0.99, 0.7, 0.72, '#ffd053ea', 0.58);
      poly(
        g,
        '#ffa332e6',
        -0.038,
        -0.89,
        -0.28,
        -1.355,
        -0.077,
        -1.194,
        0.016,
        -1.78,
        0.109,
        -1.168,
        0.294,
        -1.293,
        0.035,
        -0.89
      );
      poly(g, '#fff7c9', -0.033, -0.89, -0.118, -1.186, -0.013, -1.455, 0.134, -1.166, 0.035, -0.89);
    }
    g.restore();
  }
  const painters = Object.freeze({ sandbags: bags, teeth, logs, stakes, gate });
  function base(g, o) {
    const r = rng(seed(o)),
      k = o.skin;
    g.save();
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    if (k === 'nest') nest(g, o, r);
    else if (Object.prototype.hasOwnProperty.call(painters, k)) {
      const L = max(0.05, o.length || hypot((o.x2 ?? o.x) - o.x, (o.z2 ?? o.z) - o.z) || 3);
      painters[k](g, r, L, o.w || o.width || depths[k]);
    }
    g.restore();
  }
  root.FieldArt = Object.freeze({
    base,
    gun,
    depths,
    skins: Object.freeze([...Object.keys(depths), 'nest'])
  });
})(globalThis);
