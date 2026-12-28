// G preview. No World queries, combat RNG, controller inputs or remote media.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidMortar = factory();
})(globalThis, function () {
  'use strict';
  // Self-contained so the Defold export can give the browser mixer this same function.
  function synth(ac, key) {
    const match = /^mortar\/(fall|burst)-([012])$/.exec(key);
    if (!match || !ac.createBuffer) return null;
    const fall = match[1] === 'fall',
      v = Number(match[2]),
      rate = 24000;
    const buffer = ac.createBuffer(1, fall ? rate : 2 * rate, rate),
      data = buffer.getChannelData(0);
    let seed = 479 + v * 913,
      low = 0,
      mid = 0,
      phase = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const t = i / rate,
        n = seed / 2147483648 - 1;
      low += 0.022 * (n - low);
      mid += 0.29 * (n - mid);
      if (fall) {
        phase += (2 * Math.PI * (1410 + v * 92 - 960 * t * t + 22 * Math.sin(34 * t) + 42 * low)) / rate;
        data[i] =
          0.155 *
          t *
          t *
          Math.min(1, 25 * (1 - t)) *
          (Math.sin(phase) + 0.32 * Math.sin(phase * 1.041) + 0.7 * mid + 0.6 * low);
      } else {
        phase += (2 * Math.PI * (44 + v * 4 + 108 * Math.exp(-38 * t))) / rate;
        const body = (0.76 * Math.sin(phase) + low * 4.2) * Math.exp(-4.8 * t);
        const crack = n * Math.exp(-t * 38) + mid * 1.4 * Math.exp(-t * 9);
        const tail = low * 2.5 * Math.exp(-t * 2.6);
        data[i] = 0.83 * Math.tanh(body + crack + tail) * Math.min(1, 25 * (2 - t));
      }
    }
    return buffer;
  }
  function disc(g, x, y, r, color, alpha) {
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Staged observer-only scenery, never a unit, report, objective or collider.
  function prop(g, p, s) {
    g.save();
    g.translate(p[0], p[1]);
    g.rotate(-0.38);
    const rect = (x, y, w, h, col) => {
      g.fillStyle = col;
      g.fillRect(s * x, s * y, s * w, s * h);
    };
    g.globalAlpha = 0.42;
    rect(-3, -1.45, 7.4, 4.1, '#171911');
    g.globalAlpha = 1;
    for (const y of [-2, 1.13]) {
      rect(-3.5, y, 7, 0.87, '#272922');
      for (let j = 0; j < 12; j++) rect(-3.4 + j * 0.57, y + 0.08, 0.38, 0.69, '#4c4b3d');
    }
    rect(-3.25, -1.48, 6.5, 2.96, '#36392c');
    rect(-3.1, -1.37, 6.1, 2.46, '#868361');
    for (let j = 0; j < 5; j++) rect(-2.95 + j * 0.28, -0.89, 0.13, 1.79, '#434838');
    rect(0.2, -0.21, 5.45, 0.42, '#27291f');
    rect(0.2, -0.21, 5.45, 0.2, '#b0ae88');
    disc(g, 0.3 * s, 0, 1.45 * s, '#33372c', 1);
    disc(g, 0.24 * s, -0.13 * s, 1.22 * s, '#747857', 1);
    disc(g, -0.17 * s, -0.5 * s, 0.48 * s, '#474b39', 1);
    disc(g, -0.2 * s, -0.55 * s, 0.34 * s, '#949674', 1);
    g.restore();
  }
  function plume(g, x, y, r, color, alpha) {
    if (alpha <= 0 || r <= 0) return;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.36, color);
    grad.addColorStop(1, 'rgba(76,59,44,0)');
    disc(g, x, y, r, grad, alpha);
  }
  function paint(g, xy, s, b, spectator) {
    if (spectator && b.supportScene) prop(g, xy(b.size * 0.5, b.size * 0.5), s);
    if (!b.mortar) return;
    for (const hit of b.mortar.bursts) {
      const t = b.time - hit.t;
      if (t < 0 || t >= 2) continue;
      const p = xy(hit.x, hit.z),
        r = hit.r * s,
        u = 1 - Math.exp(-8 * (t + 0.035));
      g.save();
      g.translate(p[0], p[1]);
      // Dust front, short incandescent core, then separate drifting smoke lobes.
      if (t < 0.5) {
        g.strokeStyle = '#ebc68c';
        g.lineWidth = Math.max(1, s * 0.5);
        g.globalAlpha = 0.52 * (1 - 2 * t);
        g.beginPath();
        g.arc(0, 0, 1.47 * r * u, 0, 2 * Math.PI);
        g.stroke();
      }
      for (let j = 0; j < 11; j++) {
        const a = j * 2.4 + hit.variant,
          d = r * (0.45 + 0.14 * (j % 4)) * u;
        plume(
          g,
          d * Math.cos(a),
          d * Math.sin(a),
          r * u * (0.51 + 0.07 * (j % 3)),
          '#a98b65',
          0.55 * Math.max(0, 1 - t)
        );
      }
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4 + hit.variant,
          d = r * (0.21 + 0.075 * (j % 5)) * u;
        plume(
          g,
          d * Math.cos(a) + r * t * 0.28,
          d * Math.sin(a) - r * t * 0.19,
          r * (0.21 + 0.34 * u + 0.09 * t),
          j % 2 ? '#413931' : '#746858',
          0.83 * (1 - t * 0.5)
        );
      }
      if (t < 0.45) {
        plume(g, 0, 0, r * (0.82 + 0.58 * u), '#f77628', 0.88 * Math.exp(-6 * t));
        plume(g, 0, 0, r * (0.34 + 0.42 * u), '#fff4b1', Math.exp(-7 * t));
      }
      for (let i = 0; i < 19; i++) {
        const q = t / (0.46 + 0.075 * (i % 8));
        if (q <= 0 || q >= 1) continue;
        const a = i * 2.4 + hit.variant,
          d = r * (0.55 + 0.16 * (i % 6)) * q * (2 - q);
        const x = d * Math.cos(a),
          y = d * Math.sin(a),
          sz = Math.max(1, s * (0.2 + 0.14 * (i % 3)));
        g.globalAlpha = 1 - q;
        g.fillStyle = i % 4 === 0 && t < 0.24 ? '#ffcf65' : '#38291a';
        g.fillRect(x, y - 1.65 * r * q * (1 - q), sz, sz * 1.6);
      }
      g.restore();
    }
  }
  return { paint, synth };
});
