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
    if (fall) {
      // Wind through three moving resonances. The thin pitched core frays into
      // the rushing air at the end, with no periodic vibrato or detuned pair.
      const tau = (2 * Math.PI) / rate;
      let flutter = 0,
        rumble = 0,
        slow = 0;
      function band(width) {
        const decay = Math.exp((-Math.PI * width) / rate);
        const gain = Math.sqrt(2 * (1 - decay * decay));
        let x = 0,
          y = 0;
        return (n, hz) => {
          const c = Math.cos(tau * hz) * decay,
            s = Math.sin(tau * hz) * decay;
          const next = x * c - y * s + gain * n;
          y = y * c + x * s;
          x = next;
          return y;
        };
      }
      const whistle = band(28 + 6 * v),
        breath = band(360),
        throat = band(125);
      for (let i = 0; i < rate; i++) {
        seed = (1664525 * seed + 1013904223) >>> 0;
        const t = i / rate,
          n = seed / 2147483648 - 1;
        slow += 0.003 * (n - slow);
        flutter += 0.007 * (slow - flutter);
        mid += 0.33 * (n - mid);
        low += 0.057 * (mid - low);
        rumble += 0.016 * (low - rumble);
        const slide = Math.pow(t, 1.65 + v * 0.2);
        const hz = 1090 + 74 * v - (790 + 52 * v) * slide + 340 * flutter;
        phase += tau * hz;
        const note = (0.53 * Math.sin(phase) + 0.72 * whistle(n, hz)) * (1 - 0.55 * slide);
        const rush = breath(n, 1.8 * hz) * 0.4 + 0.64 * (mid - low);
        const weight = throat(n, 135 + 260 * (1 - slide)) * 0.57 + 4 * (low - rumble);
        const swell = t * (0.48 + 0.52 * t) * Math.min(1, (rate - 1 - i) / 420);
        data[i] = 0.62 * Math.tanh(swell * (note + t * (rush + t * weight)) * 0.39);
      }
      return buffer;
    }
    for (let i = 0; i < data.length; i++) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const t = i / rate,
        n = seed / 2147483648 - 1;
      low += 0.022 * (n - low);
      mid += 0.29 * (n - mid);
      phase += (2 * Math.PI * (44 + v * 4 + 108 * Math.exp(-38 * t))) / rate;
      const body = (0.76 * Math.sin(phase) + low * 4.2) * Math.exp(-4.8 * t);
      const crack = n * Math.exp(-t * 38) + mid * 1.4 * Math.exp(-t * 9);
      const tail = low * 2.5 * Math.exp(-t * 2.6);
      data[i] = 0.83 * Math.tanh(body + crack + tail) * Math.min(1, 25 * (2 - t));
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
  // Stable clusters for the packed Defold recorder and the Lab. Sample the
  // same clods on every draw, including when the camera zooms or time pauses.
  function soil(g, hit, r, t) {
    if (t <= 0 || t >= 1.32) return;
    let seed = (Math.round(hit.x * 100) ^ (Math.round(hit.z * 100) << 16) ^ (hit.variant * 917)) >>> 0;
    function rand() {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const turn = rand() * 2 * Math.PI;
    for (let j = 0; j < 8; j++) {
      const direction = turn + ((j + rand() * 0.9) * Math.PI) / 4;
      const reach = r * (0.68 + 0.8 * rand()),
        lift = r * (0.12 + 0.34 * rand());
      const span = 0.58 + 0.5 * rand();
      // A ragged, short-lived fan of fine soil behind each group.
      if (t < 0.6) {
        const d = reach * (1 - Math.exp(-5 * t));
        for (let k = 1; k <= 3; k++) {
          const f = k * 0.24;
          plume(
            g,
            d * f * Math.cos(direction),
            d * f * Math.sin(direction) - lift * t * f,
            r * (0.09 + 0.36 * t) * (1.55 - f),
            '#61432a',
            0.44 * (1 - t / 0.6)
          );
        }
      }
      for (let k = 0; k < 5; k++) {
        const a = direction + (rand() - 0.5) * 0.48;
        const q = t / (span * (0.66 + 0.55 * rand()));
        const d = reach * (0.58 + rand() * 0.52) * q * (2 - q);
        const h = lift * 4 * q * (1 - q);
        const spin = a + (rand() - 0.5) * 13 * q;
        const size = r * (k === 0 ? 0.026 + rand() * 0.021 : 0.008 + rand() * 0.012);
        const shade = rand();
        if (q >= 1) continue;
        const x = Math.cos(a) * d,
          y = Math.sin(a) * d;
        const fade = Math.min(1, (1 - q) * 4);
        if (k === 0) plume(g, x, y, size * 1.65, '#26190e', 0.24 * fade);
        g.save();
        g.translate(x, y - h);
        g.rotate(spin);
        g.scale(1, 0.76 + 0.37 * shade + 0.25 * Math.sin(spin));
        g.globalAlpha = fade * (k === 0 ? 0.96 : 0.78);
        g.fillStyle = shade < 0.35 ? '#39291b' : shade < 0.73 ? '#543921' : '#785135';
        g.beginPath();
        g.moveTo(-size, -0.12 * size);
        g.lineTo(-0.25 * size, -0.72 * size);
        g.lineTo(size, 0.18 * size);
        if (k === 0) {
          g.lineTo(0.32 * size, 0.66 * size);
          g.lineTo(-0.61 * size, 0.44 * size);
        }
        g.closePath();
        g.fill();
        if (k === 0) {
          g.fillStyle = t < 0.18 ? '#d09252' : '#98734b';
          g.beginPath();
          g.moveTo(-size, -0.12 * size);
          g.lineTo(-0.25 * size, -0.72 * size);
          g.lineTo(0.55 * size, -0.14 * size);
          g.closePath();
          g.fill();
        }
        g.restore();
      }
    }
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
      soil(g, hit, r, t);
      if (t < 0.45) {
        plume(g, 0, 0, r * (0.82 + 0.58 * u), '#f77628', 0.88 * Math.exp(-6 * t));
        plume(g, 0, 0, r * (0.34 + 0.42 * u), '#fff4b1', Math.exp(-7 * t));
      }
      g.restore();
    }
  }
  return { paint, prop, synth };
});
