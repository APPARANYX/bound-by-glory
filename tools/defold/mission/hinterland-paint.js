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
    for (const s of [...map.settlements, ...map.farms]) {
      if (!cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 40)) continue;
      // Farm paths, tree-lined yards, then textured roof sprites.
      path(g, s.local);
      g.strokeStyle = '#887a5a';
      g.lineWidth = 4.5;
      g.stroke();
      g.strokeStyle = '#c8ba96';
      g.lineWidth = 3.6;
      g.stroke();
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
