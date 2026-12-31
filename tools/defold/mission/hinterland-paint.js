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
  const crossingFrames = {
    shingle: [5, 632, 616, 616],
    reeds: [632, 5, 616, 616],
    soil: [632, 632, 616, 616]
  };
  const spanFrames = { stone: [5, 628, 620, 613], timber: [636, 5, 619, 613] };
  const woodlandFrames = { moss: [480, 480, 240, 240], fern: [0, 0, 240, 240] };
  function croppedTile(image, frame, createCanvas) {
    if (!image) return null;
    const c = createCanvas(192, 192),
      g = c.getContext('2d');
    g.drawImage(image, ...frame, 0, 0, 192, 192);
    return c;
  }
  function softPatch(image, frame, createCanvas) {
    const c = croppedTile(image, frame, createCanvas);
    if (!c) return null;
    const g = c.getContext('2d'),
      fade = g.createRadialGradient(96, 96, 32, 96, 96, 96);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.66, 'rgba(0,0,0,.85)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, 192, 192);
    g.globalCompositeOperation = 'source-over';
    return c;
  }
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
  function paintTree(g, art, x, y, r, n, alpha = 1, wind = 0) {
    const sprite = art['terrain-normandy'];
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(13,28,15,.36)';
    g.beginPath();
    g.ellipse(x + r * 0.32, y + r * 0.4, r * 0.84, r * 0.7, 0, 0, Math.PI * 2);
    g.fill();
    if (sprite) {
      if (wind) {
        g.save();
        g.translate(x, y);
        g.transform(
          1 + wind * 0.018,
          wind * 0.028,
          wind * 0.072,
          1 - wind * 0.022,
          wind * r * 0.065,
          -Math.abs(wind) * r * 0.025
        );
        g.drawImage(sprite, ...atlasFrames[n % atlasFrames.length], -r, -r, 2 * r, 2 * r);
        g.restore();
      } else g.drawImage(sprite, ...atlasFrames[n % atlasFrames.length], x - r, y - r, 2 * r, 2 * r);
    } else {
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
    for (const [k, f] of Object.entries(crossingFrames))
      mats[k] = croppedTile(art['normandy-crossings'], f, createCanvas);
    mats.reedPatch = softPatch(art['normandy-crossings'], crossingFrames.reeds, createCanvas);
    mats.shinglePatch = softPatch(art['normandy-crossings'], crossingFrames.shingle, createCanvas);
    mats.mossPatch = softPatch(art['normandy-woodland'], woodlandFrames.moss, createCanvas);
    mats.fernPatch = softPatch(art['normandy-woodland'], woodlandFrames.fern, createCanvas);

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
  // Only the artwork moves; these lists are rebuilt for the visible camera.
  // Never change the generated map or persist animation phases in its save.
  function createMotion() {
    return { trees: [], water: [], limit: 160 };
  }
  function sceneTree(g, art, x, y, r, n, motion, priority = false) {
    if (
      motion &&
      motion.trees.length < motion.limit &&
      (priority || motion.trees.length < 72) &&
      (priority ||
        (H.hash(921, Math.round(x), Math.round(y)) > 0.93 &&
          !(motion.woodExclude || []).some(b => cover(b, [x, y, x, y], r + 3))))
    ) {
      motion.trees.push({ x, y, r, n, phase: H.hash(337, Math.round(x), Math.round(y)) * Math.PI * 2 });
    } else paintTree(g, art, x, y, r, n);
  }
  function inBridge(map, x, y, pad) {
    return (map.bridges || []).some(b => {
      const dx = x - b.x,
        dy = y - b.y,
        c = Math.cos(b.angle),
        s = Math.sin(b.angle);
      return Math.abs(dx * c + dy * s) < b.length / 2 + pad && Math.abs(-dx * s + dy * c) < b.width / 2 + pad;
    });
  }
  function channelProfile(w, seed, i) {
    const p = w.points[i],
      n = H.noise(seed ^ 427, ...p, 85),
      n2 = H.noise(seed ^ 429, ...p, 43);
    const taper = w.kind === 'stream' ? Math.min(1, 0.22 + (4 * i) / (w.points.length - 1)) : 1;
    return { half: Math.max(0.4, w.width * 0.5 * (0.69 + 0.62 * n) * taper), n2 };
  }
  function collectWater(motion, map, w, v) {
    if (!motion) return;
    for (let i = 1; i < w.points.length; i++) {
      const a = w.points[i - 1],
        b = w.points[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      if (
        len < 0.01 ||
        !cover(
          [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
          v,
          w.width + 6
        )
      )
        continue;
      const p = channelProfile(w, map.seed, i - 1),
        q = channelProfile(w, map.seed, i);
      const half = Math.min(p.half, q.half);
      const count = w.kind === 'river' ? 3 : 1;
      for (let j = 0; j < count; j++) {
        if (motion.water.length >= 320) return;
        const u = H.hash(map.seed ^ 587, i, j + Math.round(w.points[0][0]));
        const z = H.hash(map.seed ^ 289, i, j + Math.round(w.points[0][1]));
        const off = (u - 0.5) * half * 1.45;
        motion.water.push({
          x: a[0],
          y: a[1],
          dx,
          dy,
          len,
          off,
          half,
          phase: z,
          seed: u,
          speed: w.kind === 'river' ? 3.5 : 2.4
        });
      }
    }
  }
  function paintMotion(g, map, view, art, motion, time = 0) {
    if (!motion) return;
    const { width, height, x, y, scale } = view;
    g.save();
    g.setTransform(scale, 0, 0, scale, width / 2 - x * scale, height / 2 - y * scale);
    g.beginPath();
    g.rect(0, 0, S, S);
    g.clip();
    // Each short reflection follows its local channel tangent. Fade in/out
    // at each sample boundary so the animation never snaps across the bank.
    for (const m of motion.water) {
      const t = (m.phase + (time * m.speed) / m.len) % 1;
      const a = Math.sin(Math.PI * t) ** 2,
        nx = -m.dy / m.len,
        ny = m.dx / m.len;
      const px = m.x + m.dx * t + nx * m.off,
        py = m.y + m.dy * t + ny * m.off;
      const glint = Math.min(m.len * 0.18, Math.max(0.6, m.half * (0.16 + 0.19 * m.seed)));
      if (a < 0.04 || inBridge(map, px, py, glint + 1)) continue;
      g.strokeStyle = 'rgba(206,223,193,' + (a * (0.12 + m.seed * 0.18)).toFixed(3) + ')';
      g.lineWidth = Math.max(0.22, Math.min(0.51, m.half * 0.065));
      g.beginPath();
      g.moveTo(px - (m.dx / m.len) * glint * 0.45, py - (m.dy / m.len) * glint * 0.45);
      g.quadraticCurveTo(
        px + nx * 0.22,
        py + ny * 0.22,
        px + (m.dx / m.len) * glint * 0.55,
        py + (m.dy / m.len) * glint * 0.55
      );
      g.stroke();
    }
    for (const t of motion.trees) {
      const gust = Math.sin(time * 0.9 + t.x * 0.004 + t.y * 0.002);
      const ripple = Math.sin(time * 1.75 + t.phase);
      paintTree(g, art, t.x, t.y, t.r, t.n, 1, 0.68 * gust + 0.32 * ripple);
    }
    g.restore();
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
    function at(i, t) {
      const a = p[i],
        b = p[Math.min(i + 1, p.length - 1)];
      const px = a[0] + (b[0] - a[0]) * t,
        py = a[1] + (b[1] - a[1]) * t;
      const before = p[Math.max(0, i - 1)],
        after = p[Math.min(p.length - 1, i + 2)];
      const dx = (b[0] - before[0]) * (1 - t) + (after[0] - a[0]) * t;
      const dy = (b[1] - before[1]) * (1 - t) + (after[1] - a[1]) * t;
      const len = Math.hypot(dx, dy) || 1;
      const n = H.noise(seed ^ 427, px, py, 85),
        n2 = H.noise(seed ^ 429, px, py, 43);
      const taper = w.kind === 'stream' ? Math.min(1, 0.22 + (4 * (i + t)) / (p.length - 1)) : 1;
      const half = w.width * 0.5 * (0.69 + 0.62 * n) * taper;
      for (let j = 0; j < 2; j++) {
        const bank = H.noise(seed ^ (j ? 1787 : 1921), px, py, 22);
        const width = Math.max(
          0.35,
          half * (0.78 + 0.44 * bank) +
            extra * (0.42 + 1.0 * n2) +
            Math.min(w.width * 0.07, 1.9) * (bank - 0.5)
        );
        const k = (j ? 1 : -1) * width + offset + Math.min(w.width * 0.12, 3) * (n2 - 0.5);
        sides[j].push([px - (dy / len) * k, py + (dx / len) * k]);
      }
    }
    for (let i = 0; i < p.length - 1; i++) {
      const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 5));
      for (let j = 0; j < n; j++) at(i, j / n);
    }
    at(p.length - 2, 1);
    return sides[0].concat(sides[1].reverse());
  }
  function paintBanks(g, map, v, mats, Matrix) {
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
      const reed = pattern(g, mats.reeds, 12, Matrix),
        soil = pattern(g, mats.soil, 9, Matrix),
        gravel = pattern(g, mats.shingle, 6, Matrix);
      if (reed) {
        polygon(g, channelShape(w, map.seed, wide * 0.53));
        g.fillStyle = reed;
        g.globalAlpha = 0.19;
        g.fill();
        g.globalAlpha = 1;
      }
      polygon(g, channelShape(w, map.seed, w.kind === 'river' ? 5.3 : 2.0));
      g.fillStyle = 'rgba(99,105,71,.64)';
      g.fill();
      if (soil) {
        g.fillStyle = soil;
        g.globalAlpha = 0.36;
        g.fill();
        g.globalAlpha = 1;
      }
      if (gravel) {
        polygon(g, channelShape(w, map.seed, w.kind === 'river' ? 2.2 : 1.0));
        g.fillStyle = gravel;
        g.globalAlpha = 0.36;
        g.fill();
        g.globalAlpha = 1;
      }
    }
  }
  function drawBankPatch(g, img, x, y, rx, ry, angle, alpha = 1) {
    if (!img) return;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.globalAlpha = alpha;
    g.drawImage(img, -rx, -ry, rx * 2, ry * 2);
    g.restore();
  }
  function paintBankRocks(g, map, w, v, mats, detailed) {
    for (let i = 1; i < w.points.length - 1; i++) {
      const p = w.points[i],
        a = w.points[i - 1],
        b = w.points[i + 1],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy) || 1;
      if (!cover([p[0], p[1], p[0], p[1]], v, w.width + 28)) continue;
      const angle = Math.atan2(dy, dx),
        profile = channelProfile(w, map.seed, i);
      for (const side of [-1, 1]) {
        const q = H.hash(map.seed ^ 982, Math.round(p[0]) + side, Math.round(p[1]));
        const off = side * (profile.half + 2.9 + q * 3.5);
        const x = p[0] - (dy / len) * off,
          y = p[1] + (dx / len) * off;
        if (inBridge(map, x, y, 7)) continue;
        const sand = w.kind === 'river' ? 3.8 : 2.1;
        if (q > 0.38)
          drawBankPatch(g, mats.shinglePatch, x, y, sand + q * 4, sand * 0.57 + q * 1.2, angle, 0.76);
        if (q > 0.66)
          drawBankPatch(
            g,
            mats.mossPatch,
            x - ((side * dy) / len) * 3.5,
            y + ((side * dx) / len) * 3.5,
            3 + q * 2.8,
            2.8 + q * 1.7,
            angle + q,
            0.91
          );
        if (q < 0.39)
          drawBankPatch(
            g,
            mats.reedPatch,
            x - ((side * dy) / len) * 2.5,
            y + ((side * dx) / len) * 2.5,
            4 + q * 6,
            2.7 + q * 3.0,
            angle,
            0.92
          );
        if (q < 0.23)
          drawBankPatch(
            g,
            mats.fernPatch,
            x - ((side * dy) / len) * 5,
            y + ((side * dx) / len) * 5,
            3.1 + q * 4,
            2.6 + q * 3,
            angle + q * 6,
            0.92
          );
        if (detailed && q > 0.7 && mats.shingle) {
          // A handful of distinct weathered stones with true shingle texture,
          // rather than repeated piles or painted rectangles.
          const r = 0.72 + q * 0.85;
          for (let k = 0; k < 3; k++) {
            const h = H.hash(map.seed ^ 1203, i, k + side * 21),
              px = x + (dx / len) * (k - 1) * 2.5,
              py = y + ((side * dy) / len) * (h - 0.5) * 1.4;
            g.save();
            g.translate(px, py);
            g.rotate(h * 6.28);
            g.fillStyle = 'rgba(24,36,29,.42)';
            g.beginPath();
            g.ellipse(0.35, 0.48, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
            g.fill();
            g.beginPath();
            g.ellipse(0, 0, r, r * 0.72, h, 0.0, Math.PI * 2);
            g.clip();
            g.drawImage(mats.shingle, Math.floor(h * 96), Math.floor(q * 82), 54, 54, -r, -r, 2 * r, 2 * r);
            g.restore();
          }
        }
      }
    }
  }
  function paintWater(g, map, v, detailed, art, waterTexture, mats, motion) {
    const rivers = map.waterways || [],
      ponds = map.ponds || [];
    for (const w of rivers) {
      if (!cover(w.bounds, v, 30)) continue;
      polygon(g, channelShape(w, map.seed, 1.2));
      g.fillStyle = '#64765c';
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
      collectWater(motion, map, w, v);
    }
    // Blend clusters of riparian shrubs into the banks and add short water
    // glints; no continuous centre stripe or hard-edged canal appearance.
    for (const w of rivers) {
      if (!cover(w.bounds, v, 34)) continue;
      paintBankRocks(g, map, w, v, mats, detailed);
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
          if (q > 0.62 || detailed)
            sceneTree(g, art, x, y, r * (q > 0.8 ? 1.22 : 0.72), q > 0.8 ? 2 : 3, motion, true);
          else {
            g.fillStyle = '#879252';
            g.beginPath();
            g.ellipse(x, y, r, 2.4, Math.atan2(b[1] - a[1], b[0] - a[0]), 0, Math.PI * 2);
            g.fill();
          }
        }
        if (detailed && q < 0.28 && !motion) {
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
      const span = art['normandy-spans'];
      if (span) {
        // Source tile's road direction is vertical. Rotate by a quarter turn.
        g.save();
        g.rotate(Math.PI / 2);
        g.drawImage(span, ...spanFrames[b.kind], -b.width / 2, -b.length / 2, b.width, b.length);
        g.restore();
      } else {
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
      }
      g.restore();
    }
  }
  function paintLaneArt(g, map, v, art) {
    const sheet = art['normandy-lanes'];
    if (!sheet) return;
    // Narrow cropped campaign lane atlas along the existing drawn centreline.
    // This is an illustration, with no terrain-height or collision semantics.
    for (const lane of map.lanes || []) {
      if (!cover(lane.bounds, v, 24)) continue;
      for (let i = 1; i < lane.points.length; i++) {
        const a = lane.points[i - 1],
          b = lane.points[i],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy);
        if (
          len < 0.01 ||
          !cover(
            [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
            v,
            18
          )
        )
          continue;
        const width = lane.width + 9;
        g.save();
        g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
        g.globalAlpha = 0.92;
        g.drawImage(sheet, 105, 1, 302, 510, -width / 2, -len / 2 - 0.4, width, len + 0.8);
        g.restore();
      }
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
    const motion = view.motion && map.waterways && scale >= 0.57 ? view.motion : null;
    if (motion) {
      motion.woodExclude = [...map.roads, ...map.waterways, ...map.lanes]
        .filter(o => cover(o.bounds, v, 35))
        .map(o => o.bounds);
      for (const site of [...map.settlements, ...map.farms]) {
        const b = [site.x - site.radius, site.y - site.radius, site.x + site.radius, site.y + site.radius];
        if (cover(b, v, 48)) motion.woodExclude.push(b);
      }
    }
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
              if (H.inside(p.points, px, py))
                sceneTree(g, art, px, py, 5.8 + 6.3 * a, Math.floor(b * 3), motion);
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
    if (map.waterways) paintBanks(g, map, v, m, Matrix);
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
      g.strokeStyle = map.waterways ? '#aa9876' : '#c6b691';
      g.lineWidth = r.width;
      g.stroke();
      if (earth && detailed) {
        g.globalAlpha = map.waterways ? 0.74 : 0.32;
        g.strokeStyle = earth;
        g.stroke();
        g.globalAlpha = 1;
      }
      if (detailed) {
        g.strokeStyle = map.waterways ? 'rgba(218,196,153,.3)' : '#dfcfad';
        g.lineWidth = r.width * 0.35;
        g.stroke();
      }
    }
    if (map.waterways) {
      if (detailed) paintLaneArt(g, map, v, art);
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
      paintWater(g, map, v, detailed, art, pattern(g, m.water, 53, Matrix), m, motion);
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
      for (const t of s.orchard) sceneTree(g, art, t.x, t.y, t.r, 0, motion, true);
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
  return Object.freeze({ draw, overlay, createMotion, paintMotion });
});
