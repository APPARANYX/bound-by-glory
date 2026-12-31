// Shared between the campaign map and Defold's terrain painter.
// Local axes are metres along the obstruction and across it.
(function (root) {
  'use strict';
  function draw(g, s) {
    const l = s.length || 2,
      w = s.w || 1,
      h = l / 2,
      d = w / 2;
    let seed = Math.round(s.x * 3101 + s.z * 2803) | 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function rect(color, x, y, a, b) {
      g.fillStyle = color;
      g.fillRect(x, y, a, b);
    }
    function chips(n, colors, scale, edges = false, span = l) {
      for (let i = 0; i < n; i++) {
        const x = edges ? (i % 2 ? 1 : -1) * h * (0.76 + random() * 0.3) : span * (random() - 0.5);
        const y = w * (random() - 0.5);
        const a = scale * (0.3 + random() * 0.82);
        g.save();
        g.translate(x, y);
        g.rotate(random() * 3.14);
        rect('#21190f80', -a * 0.44, -a * 0.24, a * 1.05, a * 0.69);
        rect(colors[Math.floor(random() * colors.length)], -a * 0.5, -a * 0.39, a, a * 0.67);
        rect('#fff9d62b', -a * 0.5, -a * 0.39, a, 0.024);
        g.restore();
      }
    }
    const stone = ['#988d76', '#665e51', '#ada287', '#847963', '#645a50'];
    const earth = ['#6d5538', '#54432d', '#756549', '#4a412f', '#78603f'];
    g.save();
    if (s.skin === 'marker') {
      rect('#2e291fc0', -0.07, -0.09, 0.28, 0.34);
      rect('#8a7049', -0.1, -0.1, 0.2, 0.2);
      if (s.done) {
        rect('#373e2b', -0.55, -0.37, 1.1, 0.75);
        rect('#faf0c6', -0.45, -0.075, 0.9, 0.15);
        rect('#faf0c6', -0.075, -0.3, 0.15, 0.6);
      }
    } else if (s.skin === 'wire') {
      if (!s.done) root.RoadDefenses.base(g, s);
      else
        for (const sign of [-1, 1]) {
          g.save();
          g.translate(sign * (h - 0.14), 0);
          root.RoadDefenses.base(g, { ...s, length: 0.36 });
          g.restore();
        }
    } else if (s.done) {
      if (s.skin === 'teeth') {
        // Baked only into the completed overlay. Leave a legible, open lane
        // between two concentrations of broken concrete at its shoulders.
        for (let i = 0; i < 42; i++) {
          const x = (random() - 0.5) * (l - 1.8);
          const y = (random() - 0.5) * w;
          g.beginPath();
          g.ellipse(x, y, 0.55 + random() * 1.28, 0.31 + random() * 0.75, random(), 0, 2 * Math.PI);
          g.fillStyle = '#2a201736';
          g.fill();
        }
        chips(78, stone, 0.23);
        for (const sign of [-1, 1]) {
          g.save();
          g.translate(sign * (h - 1.1), 0);
          for (let i = 0; i < 3; i++) {
            g.translate(-sign * 0.48, (random() - 0.5) * 1.25);
            chips(12, stone, 0.48 + random() * 0.28, false, 2.6);
          }
          g.restore();
        }
      } else if (s.skin === 'rubble') {
        rect('#93785977', -h, -d, l, w);
        for (let i = 0; i < 2; i++) rect('#372d2130', l * (i ? 0.21 : -0.25), -d, 0.16, w);
        chips(28, stone, 0.22, true);
      } else {
        rect('#513f294d', -h, -d, l, w);
        chips(42, s.skin === 'bank' ? earth : stone, 0.28, true);
      }
    } else if (s.skin === 'teeth') {
      root.FieldArt.base(g, s);
    } else if (s.skin === 'wall') {
      rect('#211a14a0', -h + 0.18, -d + 0.19, l, w + 0.1);
      const n = Math.ceil(l / 1.35);
      for (let i = 0; i < n; i++) {
        const x = -h + (i * l) / n;
        rect('#4c483e', x, -d, l / n, w);
        rect('#999380', x + 0.025, -d, l / n - 0.05, w - 0.11);
        rect('#cbc8ac', x + 0.025, -d, l / n - 0.05, 0.085);
        for (let j = 0; j < 2; j++) rect('#4d4d45', x + 0.24, (j ? -0.24 : 0.24) * w, 0.085, 0.08);
      }
      chips(15, stone, 0.08);
    } else if (s.skin === 'bank') {
      rect('#31281998', -h, -d + 0.12, l, w);
      rect('#635032', -h, -d, l, w * 0.88);
      chips(Math.floor(l * 34), earth, 0.32);
      chips(Math.floor(l * 15), ['#565735', '#717249', '#49482c'], 0.16);
    } else {
      rect('#342d2480', -h, -d, l, w);
      chips(Math.ceil(l * 18), stone, 0.42);
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(l * (random() - 0.5) * 0.7, w * (random() - 0.5) * 0.55);
        g.rotate(random() - 0.5);
        rect('#3c2d1f', -0.57, -0.06, 1.14, 0.18);
        rect('#976d42', -0.54, -0.1, 1.06, 0.13);
        g.restore();
      }
    }
    g.restore();
  }
  root.BraidEngineerArt = Object.freeze({ draw });
})(globalThis);
