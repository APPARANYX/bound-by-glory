// Viewport-only art for the landscape prototype. The production Defold
// renderer is not replaced or mutated by this authoring preview.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hinterland.js'));
  else root.BraidHinterlandPaint = factory(root.BraidHinterland);
})(globalThis, function (H) {
  'use strict';
  const S = H.SIZE;
  const colors = {
    pasture: [120, 139, 77],
    meadow: [102, 133, 90],
    wheat: [173, 151, 89],
    soil: [125, 102, 76],
    wood: [48, 78, 43]
  };
  const atlasFrames = [
    [0, 0, 414, 417],
    [418, 0, 411, 417],
    [840, 0, 414, 417],
    [0, 418, 414, 412],
    [418, 418, 418, 412]
  ];
  const roofFrames = { clay: [20, 23, 594, 375], slate: [644, 23, 594, 375], tin: [644, 425, 594, 375] };
  function polygon(g, points) {
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
    g.closePath();
  }
  function path(g, points) {
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
  }
  function cover(b, v, pad = 0) {
    return b[0] <= v[2] + pad && b[2] >= v[0] - pad && b[1] <= v[3] + pad && b[3] >= v[1] - pad;
  }
  function rgb(c, tone) {
    return (
      'rgb(' +
      c.map((v, i) => Math.max(0, Math.min(255, Math.round(v + tone * (i === 2 ? 0.65 : 1))))).join(',') +
      ')'
    );
  }
  function paintTree(g, art, x, y, r, n, alpha = 1) {
    const sprite = art['terrain-normandy'];
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(13,28,15,.36)';
    g.beginPath();
    g.ellipse(x + r * 0.32, y + r * 0.4, r * 0.84, r * 0.7, 0, 0, Math.PI * 2);
    g.fill();
    if (sprite) g.drawImage(sprite, ...atlasFrames[n % atlasFrames.length], x - r, y - r, 2 * r, 2 * r);
    else {
      g.fillStyle = n % 2 ? '#536c33' : '#788848';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.85, n, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const materialCache = new WeakMap();
  function materials(art, createCanvas, Matrix) {
    if (materialCache.has(art)) return materialCache.get(art);
    const mats = {};
    for (const k of ['normandy-grass', 'normandy-earth', 'normandy-wheat']) {
      if (!art[k]) continue;
      const c = createCanvas(192, 192),
        g = c.getContext('2d');
      g.drawImage(art[k], 0, 0, 192, 192);
      mats[k] = c;
    }
    const forest = createCanvas(256, 256),
      fg = forest.getContext('2d');
    fg.fillStyle = '#2a472b';
    fg.fillRect(0, 0, 256, 256);
    const r = H.random(4798);
    for (let j = -1; j <= 12; j++)
      for (let i = -1; i <= 12; i++) {
        const x = i * 23 + 9 * r(),
          y = j * 23 + 9 * r(),
          size = 14 + r() * 12;
        paintTree(fg, art, x, y, size, Math.floor(r() * 3));
      }
    mats.forest = forest;
    const wc = createCanvas(192, 192),
      wg = wc.getContext('2d'),
      wr = H.random(2079);
    wg.fillStyle = '#55786c';
    wg.fillRect(0, 0, 192, 192);
    for (let i = 0; i < 3400; i++) {
      const x = wr() * 192,
        y = wr() * 192,
        a = wr();
      wg.fillStyle = a > 0.5 ? 'rgba(155,181,155,.07)' : 'rgba(28,64,62,.08)';
      wg.fillRect(x, y, 2 + wr() * 10, 0.5 + wr() * 2);
    }
    mats.water = wc;
    mats.Matrix = Matrix;
    materialCache.set(art, mats);
    return mats;
  }
  function pattern(g, tile, meters, Matrix) {
    if (!tile) return null;
    const p = g.createPattern(tile, 'repeat');
    if (p && p.setTransform && Matrix) {
      const s = meters / tile.width;
      p.setTransform(new Matrix([s, 0, 0, s, 0, 0]));
    }
    return p;
  }
  // Decorative boundary materials, using the same field-edge geometry.
  function paintBoundary(g, h, map, view, detailed) {
    path(g, h.points);
    if (h.kind === 'stone') {
      g.strokeStyle = '#42463b';
      g.lineWidth = 3.7;
      g.stroke();
      g.strokeStyle = '#9c9a83';
      g.lineWidth = 2.4;
      g.stroke();
    } else {
      g.strokeStyle = '#7e784c';
      g.lineWidth = 1.7;
      g.stroke();
      g.strokeStyle = '#c3ada0';
      g.lineWidth = 0.65;
      g.stroke();
    }
    if (!detailed) return;
    let walked = 0,
      next = 0;
    for (let i = 1; i < h.points.length; i++) {
      const a = h.points[i - 1],
        b = h.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.0001) continue;
      while (next < walked + len) {
        const t = (next - walked) / len,
          x = a[0] + (b[0] - a[0]) * t,
          y = a[1] + (b[1] - a[1]) * t;
        const n = H.hash(map.seed ^ 346, Math.round(x), Math.round(y));
        if (x >= view[0] - 4 && x <= view[2] + 4 && y >= view[1] - 4 && y <= view[3] + 4) {
          g.save();
          g.translate(x, y);
          g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
          if (h.kind === 'stone') {
            g.fillStyle = '#4f5045';
            g.fillRect(-0.7, -1.3, 2.1, 3.0);
            g.fillStyle = rgb([146, 145, 121], (n - 0.5) * 48);
            g.fillRect(-1.0, -1.6, 1.9 + n * 0.3, 2.4);
            g.fillStyle = 'rgba(224,220,188,.4)';
            g.fillRect(-0.8, -1.5, 1.65, 0.45);
          } else {
            g.fillStyle = '#4e4633';
            g.fillRect(-0.7, -1.6, 1.55, 3.8);
            g.fillStyle = '#c0aa80';
            g.fillRect(-0.45, -1.5, 0.95, 2.9);
          }
          g.restore();
        }
        next += h.kind === 'stone' ? 1.7 + n * 0.65 : 5.4 + n * 1.8;
      }
      walked += len;
    }
  }
  // Irregular, continuous banks and restrained green-blue inland water.
  // All components below are raster artwork, not elevation/collision surfaces.
  function channelShape(w, seed, extra, offset = 0) {
    const sides = [[], []],
      p = w.points;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(p.length - 1, i + 1)];
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy) || 1;
      const n = H.noise(seed ^ 427, p[i][0], p[i][1], 85);
      const n2 = H.noise(seed ^ 429, p[i][0], p[i][1], 43);
      const taper = w.kind === 'stream' ? Math.min(1, 0.22 + (4 * i) / (p.length - 1)) : 1;
      const width = Math.max(0.4, w.width * 0.5 * (0.69 + 0.62 * n) * taper + extra * (0.55 + 0.7 * n2));
      for (let j = 0; j < 2; j++) {
        const k = (j ? 1 : -1) * width + offset + Math.min(w.width * 0.12, 3) * (n2 - 0.5);
        sides[j].push([p[i][0] - (dy / len) * k, p[i][1] + (dx / len) * k]);
      }
    }
    return sides[0].concat(sides[1].reverse());
  }
  function paintBanks(g, map, v) {
    for (const w of map.waterways || []) {
      if (!cover(w.bounds, v, 48)) continue;
      const wide = w.kind === 'river' ? 22 : 11;
      for (const [extra, color] of [
        [wide, 'rgba(111,135,79,.19)'],
        [wide * 0.68, 'rgba(98,124,73,.22)'],
        [wide * 0.37, 'rgba(76,103,62,.34)'],
        [wide * 0.13, 'rgba(91,104,66,.70)']
      ]) {
        polygon(g, channelShape(w, map.seed, extra));
        g.fillStyle = color;
        g.fill();
      }
    }
  }
  function paintWater(g, map, v, detailed, art, waterTexture) {
    const rivers = map.waterways || [],
      ponds = map.ponds || [];
    for (const w of rivers) {
      if (!cover(w.bounds, v, 30)) continue;
      polygon(g, channelShape(w, map.seed, 1.2));
      g.fillStyle = '#929778';
      g.fill();
    }
    for (const w of rivers) {
      if (!cover(w.bounds, v, 30)) continue;
      polygon(g, channelShape(w, map.seed, 0));
      g.fillStyle = '#3e655b';
      g.fill();
      if (waterTexture) {
        g.globalAlpha = 0.64;
        g.fillStyle = waterTexture;
        g.fill();
        g.globalAlpha = 1;
      }
      polygon(g, channelShape(w, map.seed, -w.width * 0.18, -w.width * 0.035));
      g.fillStyle = 'rgba(48,81,74,.22)';
      g.fill();
    }
    // Blend clusters of riparian shrubs into the banks and add short water
    // glints; no continuous centre stripe or hard-edged canal appearance.
    for (const w of rivers) {
      if (!cover(w.bounds, v, 34)) continue;
      for (let i = 1; i < w.points.length - 1; i++) {
        const p = w.points[i],
          a = w.points[i - 1],
          b = w.points[i + 1],
          len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (p[0] < v[0] - 35 || p[0] > v[2] + 35 || p[1] < v[1] - 35 || p[1] > v[3] + 35) continue;
        const q = H.hash(map.seed ^ 857, Math.round(p[0]), Math.round(p[1]));
        if (q > 0.39) {
          const off = (w.width / 2 + 6 + q * 10) * (q > 0.67 ? 1 : -1),
            x = p[0] - ((b[1] - a[1]) / len) * off,
            y = p[1] + ((b[0] - a[0]) / len) * off;
          if ((map.bridges || []).some(d => Math.hypot(d.x - x, d.y - y) < d.length / 2 + 7)) continue;
          const r = 4.8 + q * 4;
          g.fillStyle = 'rgba(66,92,47,.3)';
          g.beginPath();
          g.ellipse(x, y, r * 1.8, r * 0.85, Math.atan2(b[1] - a[1], b[0] - a[0]), 0, Math.PI * 2);
          g.fill();
          if (q > 0.62 || detailed) paintTree(g, art, x, y, r * (q > 0.8 ? 1.22 : 0.72), q > 0.8 ? 2 : 3);
          else {
            g.fillStyle = '#879252';
            g.beginPath();
            g.ellipse(x, y, r, 2.4, Math.atan2(b[1] - a[1], b[0] - a[0]), 0, Math.PI * 2);
            g.fill();
          }
        }
        if (detailed && q < 0.28) {
          const off = (q - 0.14) * w.width * 1.8;
          const x = p[0] - ((b[1] - a[1]) / len) * off,
            y = p[1] + ((b[0] - a[0]) / len) * off;
          g.strokeStyle = 'rgba(194,210,169,.30)';
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + ((b[0] - a[0]) / len) * 5, y + ((b[1] - a[1]) / len) * 5);
          g.stroke();
        }
      }
    }
    for (const p of ponds) {
      if (!cover(p.bounds, v, 12)) continue;
      polygon(g, p.points);
      g.strokeStyle = '#657c4c';
      g.lineWidth = 11;
      g.stroke();
      g.strokeStyle = '#a09d73';
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = '#486c60';
      g.fill();
      const c = H.center(p.points),
        r = Math.max(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]) / 2;
      const grad = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], r);
      grad.addColorStop(0, '#355b56');
      grad.addColorStop(1, 'rgba(130,153,110,.55)');
      g.fillStyle = grad;
      g.fill();
    }
    for (const b of map.bridges || []) {
      if (!cover([b.x, b.y, b.x, b.y], v, b.length)) continue;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.angle);
      g.fillStyle = '#36483c';
      g.fillRect(-b.length / 2 + 2, -b.width / 2 + 2.5, b.length, b.width);
      g.fillStyle = b.kind === 'stone' ? '#9d9a82' : '#9e8560';
      g.fillRect(-b.length / 2, -b.width / 2, b.length, b.width);
      g.fillStyle = b.kind === 'stone' ? '#c8ba9b' : '#bfa27a';
      g.fillRect(-b.length / 2, -b.width * 0.31, b.length, b.width * 0.62);
      g.fillStyle = '#585b4d';
      g.fillRect(-b.length / 2, -b.width / 2, b.length, 1);
      g.fillRect(-b.length / 2, b.width / 2 - 1, b.length, 1);
      if (detailed) {
        g.strokeStyle = b.kind === 'stone' ? 'rgba(77,74,62,.35)' : 'rgba(68,47,29,.60)';
        g.lineWidth = 0.55;
        for (let x = -b.length / 2 + 2; x < b.length / 2; x += b.kind === 'stone' ? 3 : 1.5) {
          g.beginPath();
          g.moveTo(x, -b.width / 2 + 0.8);
          g.lineTo(x, b.width / 2 - 0.8);
          g.stroke();
        }
      }
      g.restore();
    }
  }
  function draw(ctx, map, view, art, createCanvas, Matrix) {
    const g = ctx,
      { width, height, x, y, scale } = view;
    const v = [
      x - width / (2 * scale),
      y - height / (2 * scale),
      x + width / (2 * scale),
      y + height / (2 * scale)
    ];
    const m = materials(art, createCanvas, Matrix);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#171e19';
    g.fillRect(0, 0, width, height);
    g.setTransform(scale, 0, 0, scale, width / 2 - x * scale, height / 2 - y * scale);
    g.beginPath();
    g.rect(0, 0, S, S);
    g.clip();
    g.fillStyle = '#677c49';
    g.fillRect(0, 0, S, S);
    const grass = pattern(g, m['normandy-grass'], 78, Matrix);
    const earth = pattern(g, m['normandy-earth'], 45, Matrix);
    const wheat = pattern(g, m['normandy-wheat'], 52, Matrix);
    const forest = pattern(g, m.forest, 92, Matrix);
    const detailed = scale >= 0.57;
    const near = scale >= 1.25;
    g.lineJoin = 'round';
    for (const p of map.parcels) {
      if (!cover(p.bounds, v, 3)) continue;
      polygon(g, p.points);
      g.fillStyle = rgb(colors[p.kind], p.tone);
      g.fill();
      if (p.kind === 'wood') {
        if (forest) {
          g.fillStyle = forest;
          g.globalAlpha = scale > 0.38 ? 0.85 : 0.68;
          g.fill();
          g.globalAlpha = 1;
        }
        if (detailed) {
          g.save();
          g.clip();
          const spacing = near ? 10 : 15;
          const x0 = Math.floor(Math.max(v[0] - 18, p.bounds[0] - 18) / spacing) * spacing;
          const y0 = Math.floor(Math.max(v[1] - 18, p.bounds[1] - 18) / spacing) * spacing;
          for (let yy = y0; yy <= Math.min(v[3] + 18, p.bounds[3] + 18); yy += spacing)
            for (let xx = x0; xx <= Math.min(v[2] + 18, p.bounds[2] + 18); xx += spacing) {
              const a = H.hash(map.seed + 31, xx, yy),
                b = H.hash(map.seed + 17, xx, yy);
              const px = xx + (a - 0.5) * spacing,
                py = yy + (b - 0.5) * spacing;
              if (H.inside(p.points, px, py)) paintTree(g, art, px, py, 5.8 + 6.3 * a, Math.floor(b * 3));
            }
          g.restore();
        }
      } else {
        const tex = p.kind === 'wheat' ? wheat : p.kind === 'soil' ? earth : grass;
        if (tex) {
          g.globalAlpha = p.kind === 'wheat' ? 0.33 : p.kind === 'soil' ? 0.44 : 0.37;
          g.fillStyle = tex;
          g.fill();
          g.globalAlpha = 1;
        }
        // Distinct plough and crop stripes, clipped to each irregular field.
        if (p.kind === 'wheat' || p.kind === 'soil' || (p.kind === 'pasture' && p.tone > 8)) {
          g.save();
          g.clip();
          const c = H.center(p.points),
            d = Math.hypot(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]);
          g.translate(...c);
          g.rotate(p.angle);
          const step = !detailed ? 6.2 : p.kind === 'soil' ? 2.1 : 3.2;
          g.strokeStyle = p.kind === 'soil' ? 'rgba(47,29,13,.22)' : 'rgba(65,54,24,.20)';
          g.lineWidth = !detailed ? 1.6 : p.kind === 'soil' ? 0.6 : 0.52;
          g.beginPath();
          for (let k = -d; k <= d; k += step) {
            g.moveTo(k, -d);
            g.lineTo(k, d);
          }
          g.stroke();
          g.restore();
        }
        if (map.version === 2 && (p.kind === 'pasture' || p.kind === 'meadow')) {
          const c = H.center(p.points),
            n = H.hash(map.seed ^ 537, Number(p.id.slice(1)), 0);
          if (n > 0.69) {
            g.save();
            g.clip();
            const rand = H.random((map.seed + Number(p.id.slice(1)) * 137) >>> 0);
            const radius = Math.min(30, Math.max(14, (p.bounds[2] - p.bounds[0]) * 0.19));
            const cx = c[0] + (rand() - 0.5) * radius,
              cy = c[1] + (rand() - 0.5) * radius;
            for (let i = 0; i < 3 + Math.floor(n * 3); i++) {
              const x = cx + (rand() - 0.5) * radius * 2,
                y = cy + (rand() - 0.5) * radius * 1.5;
              const d = 8 + rand() * 13;
              const gr = g.createRadialGradient(x, y, 0, x, y, d);
              gr.addColorStop(0, 'rgba(131,150,92,.30)');
              gr.addColorStop(1, 'rgba(100,123,76,0)');
              g.fillStyle = gr;
              g.fillRect(x - d, y - d, d * 2, d * 2);
              if (i < 2 && n > 0.94 && H.inside(p.points, x, y)) paintTree(g, art, x, y, 4 + rand() * 4, i);
            }
            g.restore();
          }
        }
        // Warm/cool patches avoid flat solid-colour cells.
        if (p.kind !== 'soil') {
          const c = H.center(p.points),
            d = Math.max(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]);
          const grad = g.createRadialGradient(c[0] - d * 0.2, c[1] - d * 0.2, 0, c[0], c[1], d * 0.75);
          grad.addColorStop(0, 'rgba(244,231,162,.08)');
          grad.addColorStop(1, 'rgba(35,49,19,.15)');
          polygon(g, p.points);
          g.fillStyle = grad;
          g.fill();
        }
      }
    }
    // Organic field-boundary texture. At overview zoom, paint lines only;
    // sprites are rendered at local scales and only for visible segments.
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const h of map.hedges) {
      if (!cover(h.bounds, v, 14)) continue;
      if (h.kind && h.kind !== 'hedge') {
        paintBoundary(g, h, map, v, detailed);
        continue;
      }
      path(g, h.points);
      g.strokeStyle = '#233c25';
      g.lineWidth = h.width + 1.8;
      g.stroke();
      g.strokeStyle = '#536d34';
      g.lineWidth = h.width * 0.6;
      g.stroke();
      if (detailed) {
        for (let i = 1; i < h.points.length; i++) {
          const a = h.points[i - 1],
            b = h.points[i],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            len = Math.hypot(dx, dy);
          const step = near ? 4.2 : 7.1;
          for (let k = 0; k < len; k += step) {
            const xx = a[0] + (dx * k) / len,
              yy = a[1] + (dy * k) / len;
            if (xx < v[0] - 10 || xx > v[2] + 10 || yy < v[1] - 10 || yy > v[3] + 10) continue;
            const j = H.hash(map.seed, Math.round(xx), Math.round(yy));
            paintTree(g, art, xx, yy, h.width * (0.6 + 0.34 * j), 3 + (j > 0.5 ? 1 : 0));
            if (j > 0.9) paintTree(g, art, xx + 1, yy + 1, 4.5 + j * 3, Math.floor(j * 2));
          }
        }
      }
    }
    // Settlement clearings are visual field breaks, with gardens and roofs.
    for (const s of [...map.settlements, ...map.farms]) {
      if (!cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 40)) continue;
      // Irregular grass around the small village, with less clearing away
      // from houses. Use the same ground art instead of a blank circular halo.
      const pts = Array.from({ length: 16 }, (_, j) => {
        const a = (j * Math.PI) / 8,
          r = s.radius * (0.7 + 0.2 * H.hash(map.seed + 17, Math.round(s.x), j));
        return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r];
      });
      polygon(g, pts);
      g.fillStyle = '#82925f';
      g.fill();
      if (grass) {
        g.globalAlpha = 0.45;
        g.fillStyle = grass;
        g.fill();
        g.globalAlpha = 1;
      }
      for (const b of s.buildings) {
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.angle);
        g.fillStyle = 'rgba(173,168,117,.69)';
        g.fillRect(-b.w / 2 - 5, -b.h / 2 - 5, b.w + 10, b.h + 10);
        if (grass) {
          g.globalAlpha = 0.31;
          g.fillStyle = grass;
          g.fillRect(-b.w / 2 - 5, -b.h / 2 - 5, b.w + 10, b.h + 10);
          g.globalAlpha = 1;
        }
        g.restore();
      }
    }
    if (map.waterways) paintBanks(g, map, v);
    // Shaded verges give old lanes an inset appearance in the artwork.
    for (const lane of map.lanes || []) {
      if (!cover(lane.bounds, v, 18)) continue;
      path(g, lane.points);
      g.strokeStyle = 'rgba(105,127,70,.38)';
      g.lineWidth = lane.width + 16;
      g.stroke();
      g.strokeStyle = 'rgba(63,82,47,.79)';
      g.lineWidth = lane.width + 8;
      g.stroke();
      g.strokeStyle = '#8a815f';
      g.lineWidth = lane.width + 3;
      g.stroke();
      if (detailed) {
        for (let i = 1; i < lane.points.length - 1; i++) {
          const q = lane.points[i],
            a = lane.points[i - 1],
            b = lane.points[i + 1];
          const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const k = H.hash(map.seed ^ 733, Math.round(q[0]), Math.round(q[1]));
          if (k > 0.54) {
            const off = (lane.width / 2 + 4 + k * 2) * (k > 0.78 ? -1 : 1);
            const x = q[0] - ((b[1] - a[1]) / d) * off,
              y = q[1] + ((b[0] - a[0]) / d) * off;
            if (x > v[0] - 12 && x < v[2] + 12 && y > v[1] - 12 && y < v[3] + 12)
              paintTree(g, art, x, y, 2 + k * 2.5, 3);
          }
        }
      }
    }
    // Road beds share endpoints and are painted before all detailed houses.
    for (const r of map.roads) {
      if (!cover(r.bounds, v, 16)) continue;
      path(g, r.points);
      g.strokeStyle = '#4e5339';
      g.lineWidth = r.width + 3.2;
      g.stroke();
    }
    for (const r of map.roads) {
      if (!cover(r.bounds, v, 16)) continue;
      path(g, r.points);
      g.strokeStyle = '#c6b691';
      g.lineWidth = r.width;
      g.stroke();
      if (earth && detailed) {
        g.globalAlpha = 0.32;
        g.strokeStyle = earth;
        g.stroke();
        g.globalAlpha = 1;
      }
      if (detailed) {
        g.strokeStyle = '#dfcfad';
        g.lineWidth = r.width * 0.35;
        g.stroke();
      }
    }
    if (map.waterways) {
      for (const s of [...map.settlements, ...map.farms]) {
        if (!cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 40)) continue;
        path(g, s.local);
        g.strokeStyle = '#887a5a';
        g.lineWidth = 4.5;
        g.stroke();
        g.strokeStyle = '#c8ba96';
        g.lineWidth = 3.6;
        g.stroke();
      }
      paintWater(g, map, v, detailed, art, pattern(g, m.water, 53, Matrix));
    }
    for (const s of [...map.settlements, ...map.farms]) {
      if (!cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 40)) continue;
      // Preserve the original layer ordering for version 1 saves.
      if (!map.waterways) {
        path(g, s.local);
        g.strokeStyle = '#887a5a';
        g.lineWidth = 4.5;
        g.stroke();
        g.strokeStyle = '#c8ba96';
        g.lineWidth = 3.6;
        g.stroke();
      }
      if (detailed) {
        for (const b of s.buildings) {
          g.save();
          g.translate(b.x, b.y);
          g.rotate(b.angle);
          g.strokeStyle = 'rgba(69,82,47,.75)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.moveTo(-b.w / 2 - 5, -b.h / 2 - 5);
          g.lineTo(b.w / 2 + 5, -b.h / 2 - 5);
          g.lineTo(b.w / 2 + 5, b.h / 2 + 4);
          g.stroke();
          g.restore();
        }
      }
      for (const t of s.orchard) paintTree(g, art, t.x, t.y, t.r, 0);
      for (const b of s.buildings) {
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.angle);
        g.fillStyle = 'rgba(14,23,16,.46)';
        g.fillRect(-b.w / 2 + 2.6, -b.h / 2 + 3, b.w, b.h);
        if (art['normandy-village']) {
          g.drawImage(art['normandy-village'], ...roofFrames[b.roof], -b.w / 2, -b.h / 2, b.w, b.h);
        } else {
          g.fillStyle = b.roof === 'clay' ? '#9e6345' : '#596061';
          g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        }
        g.strokeStyle = 'rgba(227,207,170,.7)';
        g.lineWidth = 0.5;
        g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        g.restore();
      }
    }
    g.restore();
    if (!view.terrainOnly) overlay(g, map, view);
    return v;
  }
  // The DOM can reuse a bounded terrain raster during interaction while labels
  // are always drawn fresh in screen space.
  function overlay(g, map, view) {
    const { width, height, x, y, scale } = view;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const pt = (px, py) => [(px - x) * scale + width / 2, (py - y) * scale + height / 2];
    const p0 = pt(0, 0),
      p1 = pt(S, S);
    g.strokeStyle = '#b3b38b';
    g.lineWidth = 1;
    g.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
    if (view.labels !== false) {
      // Only show non-marker settlement names at local zoom, to avoid clutter.
      if (scale > 0.48 && view.settlementNames !== false) {
        g.font = '11px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const s of map.settlements) {
          const [xx, yy] = pt(s.x, s.y);
          if (xx < 0 || xx > width || yy < 0 || yy > height) continue;
          if (map.markers.some(m => Math.hypot(m.x - s.x, m.y - s.y) < 70)) continue;
          g.lineWidth = 3;
          g.strokeStyle = '#263525';
          g.strokeText(s.name, xx, yy - 15);
          g.fillStyle = '#ede5cd';
          g.fillText(s.name, xx, yy - 15);
        }
      }
      for (const m of map.markers) {
        const [xx, yy] = pt(m.x, m.y);
        if (xx < -24 || xx > width + 24 || yy < -24 || yy > height + 24) continue;
        const selected = view.selected === m.id;
        g.beginPath();
        g.arc(xx, yy, selected ? 13 : 10, 0, Math.PI * 2);
        g.fillStyle = selected ? '#f1d58b' : '#232c24';
        g.fill();
        g.lineWidth = selected ? 2.8 : 1.7;
        g.strokeStyle = '#f0d99b';
        g.stroke();
        g.font = 'bold 12px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = selected ? '#212820' : '#fff0c0';
        g.fillText(m.id, xx, yy + 0.5);
        if (scale > 0.25 || selected) {
          g.font = '12px sans-serif';
          const name = m.name,
            w = g.measureText(name).width + 12;
          g.fillStyle = 'rgba(20,28,22,.88)';
          g.fillRect(xx - w / 2, yy + 14, w, 19);
          g.fillStyle = '#f8edce';
          g.fillText(name, xx, yy + 23.5);
        }
      }
    }
    g.restore();
  }
  return Object.freeze({ draw, overlay });
});
