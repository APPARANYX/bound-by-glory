// Viewport-only art for the landscape prototype. The production Defold
// renderer is not replaced or mutated by this authoring preview.
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./hinterland.js'), require('./scenery-library.js'));
  else root.BraidHinterlandPaint = factory(root.BraidHinterland, root.BraidScenery);
})(globalThis, function (H, library) {
  'use strict';

  const colors = {
    pasture: [120, 139, 77],
    meadow: [102, 133, 90],
    wheat: [173, 151, 89],
    soil: [125, 102, 76],
    wood: [48, 78, 43]
  };
  const ground = {
    ardennes: { ...colors, wood: [39, 67, 49], pasture: [102, 126, 75], meadow: [93, 124, 78] },
    tuscany: {
      ...colors,
      pasture: [157, 149, 83],
      wheat: [190, 156, 86],
      soil: [148, 105, 73],
      meadow: [134, 145, 78]
    },
    polders: { ...colors, pasture: [103, 145, 77], meadow: [96, 141, 91], soil: [114, 88, 65] },
    desert: { ...colors, pasture: [188, 159, 109], soil: [202, 171, 118], meadow: [139, 151, 84] }
  };
  const { objects, atlasFrames, woodlandFrames, sheetFrames, sheetSizes, validSheet } = library;
  const { variants: roofFrames, detailFrames } = objects.house;
  const { waterFrames, crossingFrames } = objects.river.surface;
  const { variants: spanFrames } = objects.bridge;
  const laneFrame = objects.lane.frame;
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
      fade = g.createRadialGradient(96, 96, 5, 96, 96, 96);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.48, 'rgba(0,0,0,.64)');
    fade.addColorStop(0.81, 'rgba(0,0,0,.13)');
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
  // Cache a soft cast shadow from each crown's own transparency. Padding
  // keeps the penumbra inside the tile. No circular footprint is painted.
  function foliageShadow(sprite, frame, createCanvas) {
    const mask = createCanvas(80, 80),
      g = mask.getContext('2d');
    g.drawImage(sprite, ...frame, 0, 0, 80, 80);
    const shade = createCanvas(96, 96),
      ctx = shade.getContext('2d');
    // A few offset samples work even on devices without canvas filters.
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        ctx.globalAlpha = 0.032 * Math.exp(-(i * i + j * j) / 5);
        ctx.drawImage(mask, 8 + i * 1.5, 8 + j * 1.5);
      }
    // Tint once after accumulation so low-alpha draws can't grey out the shadow.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#112013';
    ctx.fillRect(0, 0, 96, 96);
    return shade;
  }
  function castShadow(g, art, x, y, r, n) {
    const tile = art.shadows?.[n % atlasFrames.length];
    if (tile) g.drawImage(tile, x - r * 0.91, y - r * 0.79, r * 2.4, r * 2.4);
  }
  function paintTree(g, art, x, y, r, n, alpha = 1, wind = 0) {
    if (art.shared) return art.shared.tree(x, y, r, n);
    const sprite = art['terrain-normandy'];
    g.globalAlpha = alpha;
    if (art.small && !wind) {
      g.drawImage(art.small[n % atlasFrames.length], x - r, y - r, (28 * r) / 11, (29 * r) / 11);
      g.globalAlpha = 1;
      return;
    }
    castShadow(g, art, x, y, r, n);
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
        g.drawImage(sprite, ...(art.frames || atlasFrames)[n % atlasFrames.length], -r, -r, 2 * r, 2 * r);
        g.restore();
      } else
        g.drawImage(
          sprite,
          ...(art.frames || atlasFrames)[n % atlasFrames.length],
          x - r,
          y - r,
          2 * r,
          2 * r
        );
    } else {
      g.fillStyle = n % 2 ? '#536c33' : '#788848';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.85, n, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // A soft contact shadow across the deck fades to nothing at the two
  // approaches. Bake once so stone and timber share the same falloff at
  // every zoom, including browsers without Canvas filter support.
  function bridgeShadow(createCanvas) {
    const tile = createCanvas(256, 96),
      g = tile.getContext('2d');
    const cross = g.createLinearGradient(0, 0, 0, 96);
    for (const [t, alpha] of [
      [0, 0],
      [0.08, 0.035],
      [0.19, 0.22],
      [0.3, 0.4],
      [0.5, 0.44]
    ]) {
      const color = 'rgba(16,30,23,' + alpha + ')';
      cross.addColorStop(t, color);
      if (t < 0.5) cross.addColorStop(1 - t, color);
    }
    g.fillStyle = cross;
    g.fillRect(0, 0, 256, 96);
    const ends = g.createLinearGradient(0, 0, 256, 0);
    ends.addColorStop(0, 'transparent');
    ends.addColorStop(0.16, 'black');
    ends.addColorStop(0.84, 'black');
    ends.addColorStop(1, 'transparent');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = ends;
    g.fillRect(0, 0, 256, 96);
    return tile;
  }
  function furnishings(map, sites, available) {
    const S = map.size ?? H.SIZE;
    const props = [],
      taken = index();
    const clear = (x, y, r) => !taken.any(x, y, r, o => Math.hypot(o.x - x, o.y - y) <= r + o.radius);
    function place(kind, variant, x, y, angle) {
      const [, , w, h] = library.props[kind].variants[variant];
      const radius = Math.hypot(w, h) / 2 + 0.48;
      if (
        x < radius ||
        y < radius ||
        x > S - radius ||
        y > S - radius ||
        (map.coast && y < H.shorelineY(map, x) + Math.min(S * 0.078, 113) + 12) ||
        !available(x, y, radius) ||
        !clear(x, y, radius)
      )
        return false;
      const obj = { kind, variant, x, y, angle, radius };
      props.push(obj);
      taken.add([x - radius, y - radius, x + radius, y + radius], obj);
      return true;
    }
    if (map.version >= 3) {
      for (const s of sites) {
        const farm = s.kind === 'farm';
        for (const b of s.buildings) {
          if (b.role === 'church') continue;
          const rand = H.random(map.seed ^ Math.round(b.x * 739 + b.y * 43));
          const market = b.role === 'market';
          if (!market && rand() > (farm ? 0.64 : 0.21)) continue;
          // A trading cart and its stock, or a work pile beside a farm gate.
          const goods = market
            ? [
                ['cart', 'produce'],
                ['crates', 'wood'],
                ['barrels', 'oak']
              ]
            : farm && rand() < 0.55
              ? [
                  ['cart', 'straw'],
                  ['firewood', 'split']
                ]
              : [rand() < 0.6 ? ['firewood', 'split'] : ['barrels', 'oak'], ['crates', 'wood']];
          const side = rand() < 0.5 ? 1 : -1;
          const c = Math.cos(b.angle),
            d = Math.sin(b.angle);
          for (const [kind, variant] of goods) {
            const front = market || kind === 'cart';
            for (const sign of [side, -side]) {
              const u = sign * (front ? b.yardW * 0.4 : b.radius + 3 + rand() * 1.4);
              const v = front ? b.radius + 2.5 + rand() * 1.5 : (rand() - 0.5) * b.yardH;
              if (
                place(
                  kind,
                  variant,
                  b.x + c * u - d * v,
                  b.y + d * u + c * v,
                  b.angle + (rand() - 0.5) * 0.68
                )
              )
                break;
            }
            if (!market && rand() < 0.36) break;
          }
        }
      }
      for (const p of map.parcels) {
        if (p.kind !== 'wheat') continue;
        const rand = H.random((map.seed ^ (Number(p.id.slice(1)) * 137)) >>> 0);
        if (rand() > 0.44) continue;
        const [cx, cy] = H.center(p.points);
        for (let j = 0; j < 18; j++) {
          const x = cx + (rand() - 0.5) * 130,
            y = cy + (rand() - 0.5) * 120;
          if (!H.inside(p.points, x, y) || sites.some(s => Math.hypot(s.x - x, s.y - y) < s.radius * 0.8))
            continue;
          if (p.points.some((a, i) => segmentDistance(x, y, a, p.points[(i + 1) % p.points.length]) < 3.5))
            continue;
          place('bale', 'bound', x, y, p.angle + 0.18 * rand());
        }
      }
    }
    return { props, clear };
  }

  // Draw bound straw from the campaign haystack. Use its central fibres,
  // keep a ragged outline, and light the edge facing the field's sun.
  function boundStraw(image, frame, createCanvas, seed) {
    const tile = createCanvas(96, 132),
      g = tile.getContext('2d'),
      rand = H.random(seed);
    const pts = [];
    for (const [ax, ay, bx, by] of [
      [6, 4, 88, 4],
      [91, 7, 91, 124],
      [88, 127, 6, 127],
      [4, 124, 4, 7]
    ]) {
      for (let i = 0; i < 22; i++)
        pts.push([
          ax + ((bx - ax) * i) / 22 + rand() * 5 - 2.5,
          ay + ((by - ay) * i) / 22 + rand() * 5 - 2.5
        ]);
    }
    polygon(g, pts);
    g.clip();
    const [x, y, w, h] = frame;
    g.drawImage(image, x + w * 0.22, y + h * 0.2, w * 0.56, h * 0.6, 0, 0, 96, 132);
    const light = g.createLinearGradient(0, 0, 96, 0);
    for (const [at, col] of [
      [0, '#fff2adbc'],
      [0.17, '#fada865e'],
      [0.5, '#efc46735'],
      [0.78, '#89611d22'],
      [0.9, '#553411aa'],
      [1, '#40270edf']
    ])
      light.addColorStop(at, col);
    g.fillStyle = light;
    g.fillRect(0, 0, 96, 132);
    const end = g.createLinearGradient(0, 0, 0, 132);
    end.addColorStop(0, '#ffecaaab');
    end.addColorStop(0.18, '#ffe69b00');
    end.addColorStop(0.81, '#5f350600');
    end.addColorStop(0.9, '#4c2907a0');
    end.addColorStop(1, '#311c06e3');
    g.fillStyle = end;
    g.fillRect(0, 0, 96, 132);
    for (let i = 0; i < 220; i++) {
      const a = rand() * 96,
        b = rand() * 132;
      g.strokeStyle = rand() < 0.52 ? '#fcebb071' : '#633b115c';
      g.lineWidth = 0.5 + rand() * 1.6;
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(a + rand() * 10 - 5, b + 4 + rand() * 16);
      g.stroke();
    }
    for (const ty of [31 + rand() * 6, 87 + rand() * 6]) {
      g.strokeStyle = '#54320fce';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, ty);
      g.quadraticCurveTo(61, ty - 6, 96, ty + 3);
      g.stroke();
      g.strokeStyle = '#f1dda3';
      g.lineWidth = 1.6;
      g.translate(0, -2);
      g.stroke();
      g.translate(0, 2);
    }
    return tile;
  }
  function propTiles(art, createCanvas) {
    const tiles = {};
    for (const [kind, def] of Object.entries(library.props)) {
      tiles[kind] = {};
      for (const [variant, [key, frame, w, h]] of Object.entries(def.variants)) {
        if (!art[key]) continue;
        const images =
          kind === 'bale'
            ? [17, 53, 107].map(seed => boundStraw(art[key], frame, createCanvas, seed))
            : [croppedTile(art[key], frame, createCanvas)];
        tiles[kind][variant] = images.map(image => ({
          image,
          w,
          h,
          shadow: foliageShadow(image, [0, 0, image.width, image.height], createCanvas)
        }));
      }
    }
    return tiles;
  }
  function paintProps(g, layout, tiles, v) {
    for (const o of layout.props) {
      const { x, y, angle, variant } = o,
        options = tiles[o.kind][variant];
      if (!options || !cover([x, y, x, y], v, 6)) continue;
      const { image, shadow, w, h } = options[Math.floor(H.hash(975, x, y) * options.length)];
      g.save();
      g.translate(x + 0.76, y + 1.06);
      g.rotate(angle);
      g.drawImage(shadow, -w * 0.68, -h * 0.68, w * 1.36, h * 1.36);
      g.restore();
      g.save();
      g.translate(x, y);
      g.rotate(angle);
      g.drawImage(shadow, -w * 0.57, -h * 0.52, w * 1.2, h * 1.2);
      g.drawImage(image, -w / 2, -h / 2, w, h);
      g.restore();
    }
  }

  // Work in the original lane cell. The track stays untouched. Continue
  // the bank into the transparent margin with mottled, dithered coverage.
  function laneShoulders(sheet, createCanvas) {
    if (!sheet) return null;
    const [sx, sy, w, h] = laneFrame;
    const tile = createCanvas(w, h),
      ctx = tile.getContext('2d');
    ctx.drawImage(sheet, sx, sy, w, h, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h),
      data = pixels.data;
    for (let y = 0; y < h; y++)
      for (const side of [-1, 1]) {
        const edge = side < 0 ? 136 : w - 137;
        for (let j = 1; j <= 122; j++) {
          const x = edge + side * j;
          const rough = H.noise(879, x, y, 32) - 0.5;
          const t = Math.max(0, Math.min(1, 1 - j / (98 + rough * 47)));
          const fade = t * t * (3 - 2 * t);
          const i = (y * w + x) * 4;
          const d = H.hash(45, x >> 2, y >> 2);
          const opacity = fade * 0.52 + (d < fade ? 0.48 : 0);
          const u = edge - side * (1 + Math.floor(j * 0.28 + H.noise(79, x, y, 12) * 16));
          const source = (y * w + u) * 4;
          // A transparent source texel carries no colour. Replace its
          // entire missing fraction before raising coverage at the bank.
          const mix = 1 - data[i + 3] / 255;
          for (let k = 0; k < 3; k++)
            data[i + k] = Math.round(data[i + k] * (1 - mix) + data[source + k] * mix);
          data[i + 3] = Math.round(Math.max(data[i + 3], data[source + 3]) * opacity);
        }
      }
    ctx.putImageData(pixels, 0, 0);
    return tile;
  }
  // Draw light-catching blades and cool hollows over the parcel tint.
  // Build a seamless relief tile once from the same campaign grass sheet.
  function grassMaterial(image, createCanvas) {
    if (!image) return [];
    const n = 512,
      tile = createCanvas(n, n),
      g = tile.getContext('2d');
    g.drawImage(image, 0, 0, n, n);
    const pixels = g.getImageData(0, 0, n, n),
      p = pixels.data;
    // Crossfade the two pairs of opposing margins before extracting detail.
    for (const stride of [1, n]) {
      for (let row = 0; row < n; row++) {
        for (let j = 0; j < 20; j++) {
          const a = 4 * (row * (n / stride) + stride * j),
            b = a + 4 * stride * (n - 1 - 2 * j);
          const t = 0.5 * (1 - j / 20) ** 2;
          for (let k = 0; k < 3; k++) {
            const delta = (p[b + k] - p[a + k]) * t;
            p[a + k] += delta;
            p[b + k] -= delta;
          }
        }
      }
    }
    let total = 0;
    for (let i = 0; i < p.length; i += 4) total += p[i] + 2 * p[i + 1] + p[i + 2];
    const mean = total / (4 * n * n);
    for (let i = 0; i < p.length; i += 4) {
      const light = (p[i] + 2 * p[i + 1] + p[i + 2]) * 0.25 - mean;
      const straw = p[i] - p[i + 1] + 8;
      p[i] = light > 0 ? 195 + straw * 2 : 22;
      p[i + 1] = light > 0 ? 207 : 39;
      p[i + 2] = light > 0 ? 119 - straw : 19;
      p[i + 3] = Math.min(220, Math.abs(light) * 6.25);
    }
    g.putImageData(pixels, 0, 0);
    // Pre-filter for distant cameras. No per-frame readback or new randomness.
    const levels = [tile];
    for (let size = n / 2; size >= 8; size /= 2) {
      const next = createCanvas(size, size);
      next.getContext('2d').drawImage(levels[levels.length - 1], 0, 0, size, size);
      levels.push(next);
    }
    return levels;
  }
  function grassLayers(g, levels, scale, Matrix) {
    if (!levels.length) return [];
    // Match the campaign's two rotated grass scales. The large layer
    // carries lighter and darker clumps through the wide views.
    return [
      [28, 0.19, 0.77],
      [43, -0.67, 0.6],
      [117, 0.92, 0.38]
    ].map(([span, angle, opacity]) => {
      const level = Math.max(
        0,
        Math.min(levels.length - 1, Math.floor(Math.log2(levels[0].width / (span * scale))))
      );
      return [pattern(g, levels[level], span, Matrix, angle), opacity];
    });
  }
  function grassDetail(g, layers, strength, bounds, local = false) {
    for (const [texture, opacity] of layers) {
      textureFill(g, texture, opacity * strength, bounds, local);
    }
    // Do not carry a large pattern through subsequent sprite saves.
    // Native canvas can copy the underlying surface on every restore.
    g.fillStyle = '#000';
    g.globalAlpha = 1;
  }
  // A few reusable grass masks at different rotations. Broad undulations,
  // short tufts and single-cell dither break up the outline at different zooms.
  function meadowPatch(source, seed, createCanvas) {
    const n = 192,
      tile = createCanvas(n, n),
      g = tile.getContext('2d');
    if (source) g.drawImage(source, 0, 0, n, n);
    const pixels = g.getImageData(0, 0, n, n),
      out = pixels.data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = 4 * (y * n + x),
          u = Math.abs(x - 96) / 96,
          v = Math.abs(y - 96) / 96;
        const broad = H.noise(seed, x, y, 46) - 0.5;
        const tufts = H.noise(seed ^ 71, x, y, 11) - 0.5;
        const grain = H.hash(seed ^ 89, x, y) - 0.5;
        const dist = Math.max(u, v) + 0.19 * Math.min(u, v);
        const t = Math.min(
          1,
          Math.max(0, (0.81 - dist + broad * 0.37 + tufts * 0.24 + grain * 0.14) * 3.3),
          (1 - Math.max(u, v)) * 9
        );
        const tone = H.noise(seed ^ 47, x, y, 25) * 21 + tufts * 17 + grain * 13 - 11;
        for (let k = 0; k < 3; k++)
          out[i + k] = [123, 137, 79][k] + tone + (source ? (out[i + k] - [88, 102, 56][k]) * 0.31 : 0);
        out[i + 3] = Math.round(247 * t * t * (3 - 2 * t));
      }
    g.putImageData(pixels, 0, 0);
    return tile;
  }
  function paintGreen(g, s, m, seed, view) {
    const rnd = H.random(seed ^ Math.round(s.x * 179 + s.y * 373));
    const stamp = (x, y, w, h, a, alpha) => {
      // Consume the draw before culling so the next yard keeps its texture.
      const tile = m.turf[Math.floor(rnd() * m.turf.length)];
      if (cover([x, y, x, y], view, Math.hypot(w, h) + 1)) drawBankPatch(g, tile, x, y, w, h, a, alpha);
    };
    const street = s.local,
      first = street[0],
      last = street[street.length - 1];
    const angle = Math.atan2(last[1] - first[1], last[0] - first[0]);
    // The grass follows the street and the actual rotated yards, including
    // lots moved away from a junction by the setback pass.
    stamp(s.x, s.y, s.radius * 1.03, s.radius * 0.78, angle, 0.91);
    for (const b of s.buildings) {
      stamp(b.x, b.y, b.yardW * (1.2 + rnd() * 0.47), b.yardH * (1.3 + rnd() * 0.52), b.angle, 0.91);
      if (b.drive) {
        const [a, z] = b.drive;
        stamp(
          (a[0] + z[0]) / 2,
          (a[1] + z[1]) / 2,
          Math.hypot(a[0] - z[0], a[1] - z[1]) * 0.84 + 4,
          8 + rnd() * 6,
          Math.atan2(z[1] - a[1], z[0] - a[0]),
          0.72
        );
      }
    }
  }
  function stonePiers(g, art, at, w, h, angle) {
    const sheet = art['normandy-village'];
    if (!sheet) return;
    const [x, y, , size] = objects.wall.frame;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const [px, py] = at(sx * w, sy * h);
        g.save();
        g.translate(px, py);
        g.rotate(angle);
        // Two courses of the wall's own limestone and a smaller cap above.
        for (let i = 0; i < 3; i++) {
          const r = 1.22 - 0.115 * i;
          g.fillStyle = i === 0 ? '#281e1166' : '#241d15a8';
          g.fillRect(-r + 0.13, -r + 0.19, r * 2, r * 2);
          const offset = 86 * Math.floor(H.hash(273 + i, px, py) * 13);
          g.drawImage(sheet, x + offset, y, size, size, -r, -r, 2 * r, 2 * r);
          g.strokeStyle = i === 2 ? '#f7e7beaa' : '#645443aa';
          g.lineWidth = 0.08;
          g.strokeRect(-r, -r, 2 * r, 2 * r);
          g.translate(-0.075, -0.08);
        }
        g.restore();
      }
  }
  const materialCache = new WeakMap();
  function materials(art, createCanvas, Matrix) {
    if (materialCache.has(art)) return materialCache.get(art);
    const mats = { bridgeShadow: bridgeShadow(createCanvas) };
    // Native gradients are dithered in device pixels. Bake the broad
    // field wash once so its dither moves with the field when panning.
    mats.fieldWash = createCanvas(192, 192);
    const wash = mats.fieldWash.getContext('2d');
    const tint = wash.createRadialGradient(76.8, 76.8, 0, 96, 96, 72);
    tint.addColorStop(0, 'rgba(244,231,162,.08)');
    tint.addColorStop(1, 'rgba(35,49,19,.15)');
    wash.fillStyle = tint;
    wash.fillRect(0, 0, 192, 192);
    for (const k of ['normandy-grass', 'normandy-earth', 'normandy-wheat']) {
      if (!art[k]) continue;
      const c = createCanvas(192, 192),
        g = c.getContext('2d');
      g.drawImage(art[k], 0, 0, 192, 192);
      mats[k] = c;
    }
    // Pre-filter distant crowns once, avoiding repeated 414px source
    // samples for every 3px tree. Keep the original frame coordinates.
    if (art['terrain-normandy']) {
      mats.shadows = atlasFrames.map(f => foliageShadow(art['terrain-normandy'], f, createCanvas));
      mats.small = atlasFrames.map((f, n) => {
        const c = createCanvas(28, 29),
          ctx = c.getContext('2d');
        castShadow(ctx, mats, 11, 11, 11, n);
        ctx.drawImage(art['terrain-normandy'], ...f, 0, 0, 22, 22);
        return c;
      });
    }
    mats.lane = laneShoulders(art['normandy-lanes'], createCanvas);
    mats.relief = grassMaterial(art['normandy-grass'], createCanvas);
    mats.turf = [3, 131, 27, 241, 97, 457].map(seed =>
      meadowPatch(mats['normandy-grass'], seed, createCanvas)
    );
    mats.props = propTiles(art, createCanvas);
    mats.flowers = softPatch(art['normandy-gardens'], objects.garden.gardenFrames.flowers, createCanvas);
    mats.setts = croppedTile(art['normandy-setts'], objects.garden.setts, createCanvas);
    mats.pavers = croppedTile(art['normandy-tide'], waterFrames.pavers, createCanvas);
    mats.leaves = croppedTile(art['normandy-woodland'], woodlandFrames.leaves, createCanvas);
    mats.logPatch = croppedTile(art['normandy-woodland'], woodlandFrames.logs, createCanvas);
    mats.foam = softPatch(art['normandy-tide'], waterFrames.foam, createCanvas);
    mats.soilPatch = softPatch(art['normandy-crossings'], crossingFrames.soil, createCanvas);
    mats.flow = softPatch(art['normandy-tide'], waterFrames.current, createCanvas);
    mats.water = croppedTile(art['normandy-seasons'], waterFrames.water, createCanvas);
    mats.current = croppedTile(art['normandy-tide'], waterFrames.current, createCanvas);
    for (const [k, f] of Object.entries(crossingFrames))
      mats[k] = croppedTile(art['normandy-crossings'], f, createCanvas);
    mats.reedPatch = softPatch(art['normandy-crossings'], crossingFrames.reeds, createCanvas);
    mats.shinglePatch = softPatch(art['normandy-crossings'], crossingFrames.shingle, createCanvas);
    mats.mossPatch = softPatch(art['normandy-woodland'], woodlandFrames.moss, createCanvas);
    mats.fernPatch = softPatch(art['normandy-woodland'], woodlandFrames.fern, createCanvas);

    mats.sand = croppedTile(art['normandy-seasons'], library.landscapeFrames.sand[1], createCanvas);
    mats.deckEnds = {};
    for (const [kind, frame] of Object.entries(spanFrames)) {
      const deck = croppedTile(art['normandy-spans'], frame, createCanvas);
      mats.deckEnds[kind] = deck && deck.getContext('2d').getImageData(96, 96, 1, 1).data[3] > 0;
    }
    if (art['normandy-village']) {
      mats.roofs = {};
      for (const [key, frame] of Object.entries(roofFrames)) {
        const tile = createCanvas(28, 28);
        tile.getContext('2d').drawImage(art['normandy-village'], ...frame, 0, 0, 28, 28);
        mats.roofs[key] = tile;
      }
    }
    mats.Matrix = Matrix;
    materialCache.set(art, mats);
    return mats;
  }
  // Avoid transformed CanvasPatterns on touch devices. Reuse small blocks of
  // the original artwork at distant zooms to bound the number of image draws.
  const blocks = new WeakMap();
  function directBrush(tile, meters, angle, { v, scale, density, createCanvas, scratch }) {
    if (meters * scale < 4) return null;
    const step = Math.min(tile.width, Math.max(1, Math.floor(meters * density)));
    const brush = { tile, span: meters, angle, v, step, source: tile, scratch };
    if (step >= 160 && step === tile.width) return brush;
    // A single source can be used at two different spacings in one draw.
    if (!blocks.has(tile)) blocks.set(tile, new Map());
    const variants = blocks.get(tile);
    let block = variants.get(meters);
    if (!block || block.step !== step) {
      // Align source edges on integer pixels at this zoom. Keep only the
      // current resolution for each spacing. Most parcels fit in one block.
      const size = step * (Math.ceil(160 / step) + 1);
      const image = block?.image || createCanvas(size, size);
      if (block) image.width = image.height = size;
      const ctx = image.getContext('2d');
      for (let y = 0; y < size; y += step)
        for (let x = 0; x < size; x += step) ctx.drawImage(tile, x, y, step, step);
      block = { image, step };
      variants.set(meters, block);
    }
    brush.tile = block.image;
    return brush;
  }
  function textureFill(g, brush, opacity, bounds, local = false) {
    if (!brush) return;
    if (!brush.tile) {
      g.fillStyle = brush;
      g.globalAlpha = opacity;
      g.fill();
      g.globalAlpha = 1;
      return;
    }
    const { tile, span, angle, v, step } = brush;
    // Clip the original path, then bound the repeat grid in texture coordinates.
    // Yards already have their own local transform and a small bounding box.
    let [l, t, r, b] = bounds || v;
    if (!local) {
      l = Math.max(l - 6, v[0]);
      t = Math.max(t - 6, v[1]);
      r = Math.min(r + 6, v[2]);
      b = Math.min(b + 6, v[3]);
    }
    if (l >= r || t >= b) return;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const u = ((l + r) * c + (t + b) * s) / 2,
      w = ((t + b) * c - (l + r) * s) / 2;
    const du = (Math.abs(c) * (r - l) + Math.abs(s) * (b - t)) / 2;
    const dw = (Math.abs(s) * (r - l) + Math.abs(c) * (b - t)) / 2;
    // Applying opacity to overlapping, rotated images leaves a dark lattice.
    // Assemble on integer pixels first. The final draw alone rotates, clips
    // and tints, including at the edges of semitransparent grass relief.
    let sheet = tile;
    const k = step / span;
    const left = Math.floor((u - du) * k) - 2,
      top = Math.floor((w - dw) * k) - 2;
    const width = Math.ceil((u + du) * k) - left + 2,
      height = Math.ceil((w + dw) * k) - top + 2;
    const phase = x => ((x % step) + step) % step;
    let sx = phase(left),
      sy = phase(top);
    if (sx + width > tile.width || sy + height > tile.height) {
      sheet = brush.scratch;
      // A rotated yard can be wider than a very small viewport.
      if (local && (width > sheet.width || height > sheet.height)) {
        sheet.width = sheet.height = Math.max(width, height);
      }
      const ctx = sheet.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      for (let y = -sy; y < height; y += tile.height)
        for (let x = -sx; x < width; x += tile.width) ctx.drawImage(tile, x, y);
      sx = sy = 0;
    }
    g.save();
    g.clip();
    g.rotate(angle);
    g.globalAlpha = opacity;
    g.drawImage(sheet, sx, sy, width, height, left / k, top / k, width / k, height / k);
    g.restore();
  }
  function pattern(g, tile, meters, Matrix, angle = 0) {
    if (!tile) return null;
    if (Matrix?.direct) return directBrush(tile, meters, angle, Matrix);
    const p = g.createPattern(tile, 'repeat');
    if (p && p.setTransform && Matrix) {
      const s = meters / tile.width;
      const c = Math.cos(angle) * s,
        si = Math.sin(angle) * s;
      p.setTransform(new Matrix([c, si, -si, c, 0, 0]));
    }
    return p;
  }
  // Setbacks apply to illustrated building lots and boundaries only. They
  // never change the stored landscape, road polylines, or marker positions.
  const sceneryCache = new WeakMap();
  const laneWidth = lane => Math.max(22, lane.width * 3.2);
  function segmentDistance(x, y, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      den = dx * dx + dy * dy;
    const t = den ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / den)) : 0;
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  }
  function index() {
    const cell = 80,
      bins = new Map();
    const key = (x, y) => x + ',' + y;
    return {
      add(box, item) {
        for (let y = Math.floor(box[1] / cell); y <= Math.floor(box[3] / cell); y++)
          for (let x = Math.floor(box[0] / cell); x <= Math.floor(box[2] / cell); x++) {
            const k = key(x, y);
            if (!bins.has(k)) bins.set(k, []);
            bins.get(k).push(item);
          }
      },
      any(x, y, r, test) {
        const visited = new Set();
        for (let iy = Math.floor((y - r) / cell); iy <= Math.floor((y + r) / cell); iy++)
          for (let ix = Math.floor((x - r) / cell); ix <= Math.floor((x + r) / cell); ix++)
            for (const item of bins.get(key(ix, iy)) || []) {
              if (visited.has(item)) continue;
              visited.add(item);
              if (test(item)) return true;
            }
        return false;
      }
    };
  }
  function scenery(map) {
    const S = map.size ?? H.SIZE;
    if (sceneryCache.has(map)) return sceneryCache.get(map);
    const roads = index(),
      treeRoads = index(),
      water = index(),
      lots = index(),
      sites = new Map();
    const roadSegments = [],
      streets = [],
      paths = index();
    function addPath(idx, points, radius, list) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        const item = { a, b, radius };
        idx.add(
          [
            Math.min(a[0], b[0]) - radius,
            Math.min(a[1], b[1]) - radius,
            Math.max(a[0], b[0]) + radius,
            Math.max(a[1], b[1]) + radius
          ],
          item
        );
        if (list) list.push(item);
      }
    }
    for (const r of map.roads) {
      addPath(roads, r.points, r.width * 0.72, roadSegments);
      addPath(treeRoads, r.points, r.width * 0.48, streets);
    }
    for (const lane of map.lanes || []) addPath(roads, lane.points, laneWidth(lane) / 2 + 1, roadSegments);
    const allSites = [...map.settlements, ...map.farms];
    for (const site of allSites) {
      addPath(roads, site.local, 4.5 * 0.72, roadSegments);
      addPath(treeRoads, site.local, 4.5 * 0.48, streets);
    }
    for (const w of map.waterways || []) addPath(water, w.points, w.width * 0.74 + 8);
    for (const p of map.ponds || []) {
      const c = H.center(p.points),
        r = Math.max(...p.points.map(q => Math.hypot(c[0] - q[0], c[1] - q[1]))) + 7;
      addPath(water, [c, c], r);
    }
    const nearPath = (idx, x, y, r) => idx.any(x, y, r, o => segmentDistance(x, y, o.a, o.b) < r + o.radius);
    const roadClear = (x, y, r) => !nearPath(roads, x, y, r);
    const lotClear = (x, y, r) => !lots.any(x, y, r, o => Math.hypot(x - o.x, y - o.y) < o.radius + r);
    const placed = [];
    let moved = 0,
      omitted = 0;
    for (const site of allSites) {
      const buildings = [];
      for (const b of site.buildings) {
        const yardW = b.w + 6,
          yardH = b.h + 6,
          radius = Math.hypot(yardW / 2, yardH / 2) + 1.2;
        const clear = (x, y) =>
          x >= radius &&
          y >= radius &&
          x <= S - radius &&
          y <= S - radius &&
          roadClear(x, y, radius + 2) &&
          !nearPath(water, x, y, radius) &&
          lotClear(x, y, radius + 0.8);
        let x = b.x,
          y = b.y,
          found = clear(x, y);
        // Prefer the original lot where its artwork fits. Search local
        // decorative garden locations deterministically if it doesn't.
        for (let d = 5; !found && d <= 95; d += 5) {
          const n = Math.max(12, Math.ceil((d * 2 * Math.PI) / 5));
          for (let j = 0; j < n; j++) {
            const a = b.angle + (j * 2 * Math.PI) / n;
            x = b.x + d * Math.cos(a);
            y = b.y + d * Math.sin(a);
            if (clear(x, y)) {
              found = true;
              break;
            }
          }
        }
        if (!found) {
          omitted++;
          continue;
        }
        if (x !== b.x || y !== b.y) moved++;
        const o = { ...b, x, y, yardW, yardH, radius };
        lots.add([x - radius, y - radius, x + radius, y + radius], o);
        buildings.push(o);
        placed.push(o);
      }
      sites.set(site.id, { ...site, buildings });
    }
    // Find a clear approach to the nearest street for each garden gate.
    // Keep paths out of neighbouring gardens and cut a gap in any hedge.
    if (map.version >= 3)
      for (const b of placed) {
        let best = 86,
          entry;
        for (const { a, b: end } of streets) {
          const dx = end[0] - a[0],
            dy = end[1] - a[1];
          const u = Math.min(
            1,
            Math.max(0, ((b.x - a[0]) * dx + (b.y - a[1]) * dy) / (dx * dx + dy * dy || 1))
          );
          const q = [a[0] + dx * u, a[1] + dy * u],
            d = Math.hypot(q[0] - b.x, q[1] - b.y);
          if (d >= best) continue;
          const from = [b.x, b.y];
          const boxRadius = d / 2 + 3;
          if (
            lots.any(
              (q[0] + b.x) / 2,
              (q[1] + b.y) / 2,
              boxRadius,
              o => o !== b && segmentDistance(o.x, o.y, from, q) < o.radius + 2
            )
          )
            continue;
          if (
            water.any(
              (q[0] + b.x) / 2,
              (q[1] + b.y) / 2,
              boxRadius,
              o => segmentDistance(o.a[0], o.a[1], from, q) < o.radius + 16
            )
          )
            continue;
          best = d;
          entry = q;
        }
        if (!entry) continue;
        b.angle = Math.atan2(entry[1] - b.y, entry[0] - b.x) - Math.PI / 2;
        const gate = [b.x - (Math.sin(b.angle) * b.yardH) / 2, b.y + (Math.cos(b.angle) * b.yardH) / 2];
        b.drive = [gate, entry];
        addPath(paths, b.drive, 1.6);
      }
    for (const site of sites.values())
      site.orchard = site.orchard.filter(
        t => roadClear(t.x, t.y, t.r + 1) && lotClear(t.x, t.y, t.r + 1) && !nearPath(water, t.x, t.y, t.r)
      );
    const hedges = [];
    for (const h of map.hedges) {
      // Split only at artwork conflicts. Keep the rest of the original
      // boundary continuous, including bends and existing openings.
      const pad = h.kind === 'stone' ? 2.1 : h.kind === 'fence' ? 1.4 : Math.max(8, h.width + 1);
      let pts = [],
        part = 0;
      function flush() {
        if (pts.length > 1)
          hedges.push({ ...h, id: h.id + ':' + part++, points: pts, bounds: H.bounds(pts) });
        pts = [];
      }
      for (let i = 1; i < h.points.length; i++) {
        const a = h.points[i - 1],
          b = h.points[i],
          len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(len / 4));
        for (let j = 0; j < steps; j++) {
          const p = [a[0] + ((b[0] - a[0]) * j) / steps, a[1] + ((b[1] - a[1]) * j) / steps];
          const q = [a[0] + ((b[0] - a[0]) * (j + 1)) / steps, a[1] + ((b[1] - a[1]) * (j + 1)) / steps];
          const x = (p[0] + q[0]) / 2,
            y = (p[1] + q[1]) / 2,
            r = pad + len / (steps * 2);
          if (
            !roadClear(x, y, r + 1) ||
            !lotClear(x, y, r) ||
            nearPath(paths, x, y, r) ||
            nearPath(water, x, y, r - 3)
          ) {
            flush();
            continue;
          }
          if (!pts.length) pts.push(p);
          pts.push(q);
        }
      }
      flush();
    }
    const treeClear = (x, y, r) =>
      // Canopies may shade the illustrated lane's outer foliage, unlike
      // garden lots which must clear its whole textured shoulder.
      !nearPath(treeRoads, x, y, r * 0.68 + 1) &&
      !nearPath(paths, x, y, r * 0.55) &&
      lotClear(x, y, r * 1.24 + 1) &&
      !nearPath(water, x, y, r * 0.7);
    // Use surviving boundaries so a culled hedge cannot hide an open seam.
    const occupied = index();
    for (const h of hedges) addPath(occupied, h.points, Math.max(6, h.width));
    for (const s of sites.values())
      for (const t of s.orchard)
        addPath(
          occupied,
          [
            [t.x, t.y],
            [t.x, t.y]
          ],
          t.r
        );
    const clearOfAccess = (x, y, r) => roadClear(x, y, r) && lotClear(x, y, r) && !nearPath(paths, x, y, r);
    const openGround = (x, y, r) => clearOfAccess(x, y, r) && !nearPath(water, x, y, r);
    const ditches =
      map.version >= 3 && !map.scars
        ? fieldDitches(map, (x, y, r) => openGround(x, y, r) && !nearPath(occupied, x, y, r))
        : [];
    for (const ditch of ditches) addPath(occupied, ditch.points, 2.8);
    const { props, clear } = furnishings(
      map,
      [...sites.values()],
      (x, y, r) => openGround(x, y, r) && !nearPath(occupied, x, y, r)
    );
    const result = {
      props,
      ditches,
      sites: [...sites.values()],
      hedges,
      placed,
      roadSegments,
      moved,
      omitted,
      roadClear,
      treeClear: (x, y, r) => treeClear(x, y, r) && clear(x, y, r * 0.92),
      lotClear,
      clearOfAccess,
      openGround
    };
    sceneryCache.set(map, result);
    return result;
  }
  // Pair reversed parcel edges after the shared field warp. The two sides
  // agree to sub-mm precision, but their float representations can differ.
  // Keep this derived drawing layer out of the seed and mission formats.
  function fieldDitches(map, free) {
    const edges = new Map(),
      ditches = [];
    const key = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000);
    const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    for (const field of map.parcels) {
      if (field.kind === 'wood' || (map.options?.region === 'desert' && field.kind === 'soil')) continue;
      const points = field.points;
      for (let i = 0; i < points.length; i++) {
        const p = key(points[i]),
          q = key(points[(i + 1) % points.length]);
        if (p === q) continue;
        const id = p < q ? p + ':' + q : q + ':' + p;
        const partner = edges.get(id);
        if (!partner) edges.set(id, field);
        else edges.set(id, { first: partner, second: field });
      }
    }
    // Walk each shared run once, splitting at other boundary materials,
    // tracks and buildings. Do not fill intentional openings between rails.
    for (const field of map.parcels) {
      if (field.kind === 'wood' || (map.options?.region === 'desert' && field.kind === 'soil')) continue;
      const points = field.points;
      const neighbours = points.map((a, i) => {
        const p = key(a),
          q = key(points[(i + 1) % points.length]);
        const pair = edges.get(p < q ? p + ':' + q : q + ':' + p);
        if (pair?.first !== field) return null;
        const b = pair.second;
        return field.kind !== b.kind || field.tone !== b.tone ? b.id : null;
      });
      const start = neighbours.findIndex((b, i) => b !== neighbours[(i + points.length - 1) % points.length]);
      if (start < 0) continue;
      let pts = [],
        length = 0;
      function flush(other) {
        // Let the ground blend handle isolated stubs between setbacks.
        if (length >= 18)
          ditches.push({ points: pts, bounds: H.bounds(pts), fields: [field.id, other], length });
        pts = [];
        length = 0;
      }
      for (let k = 0; k < points.length; k++) {
        const i = (start + k) % points.length,
          j = (i + 1) % points.length,
          other = neighbours[i];
        if (!other) continue;
        const a = points[i],
          b = points[j],
          len = distance(a, b),
          steps = Math.max(1, Math.ceil(len / 3));
        const dx = (b[0] - a[0]) / steps,
          dy = (b[1] - a[1]) / steps;
        for (let n = 0; n < steps; n++) {
          const x = a[0] + n * dx,
            y = a[1] + n * dy;
          if (!free(x + dx / 2, y + dy / 2, 2.8 + len / (steps * 2))) {
            flush(other);
            continue;
          }
          if (!pts.length) pts.push([x, y]);
          pts.push([x + dx, y + dy]);
          length += len / steps;
        }
        if (neighbours[j] !== other) flush(other);
      }
    }
    return ditches;
  }

  // Mix only the finished ground along field edges, including the gaps left
  // at gates and ditch ends. Ditches, roads, water and crowns are drawn later.
  // A distance mask combines touching edges once, even at three-way joins.
  function featherFields(g, map, v, scale, width, height) {
    const S = map.size ?? H.SIZE;
    const radius = Math.max(2, 4.5 * scale),
      pad = radius / scale;
    const mask = new Uint8Array(width * height);
    let changed = false;
    for (const p of map.parcels) {
      if (!cover(p.bounds, v, pad)) continue;
      const points = p.points;
      for (let i = 0; i < points.length; i++) {
        const a = points[i],
          b = points[(i + 1) % points.length];
        // Each interior edge is traversed in opposite directions.
        if (a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1])) continue;
        if ((a[0] === b[0] && (a[0] === 0 || a[0] === S)) || (a[1] === b[1] && (a[1] === 0 || a[1] === S)))
          continue;
        const ax = (a[0] - v[0]) * scale - 0.5,
          ay = (a[1] - v[1]) * scale - 0.5;
        const dx = (b[0] - a[0]) * scale,
          dy = (b[1] - a[1]) * scale;
        const x0 = Math.max(0, Math.ceil(ax - radius)),
          x1 = Math.min(width - 1, Math.floor(ax + dx + radius));
        const y0 = Math.max(0, Math.ceil(ay + Math.min(0, dy) - radius)),
          y1 = Math.min(height - 1, Math.floor(ay + Math.max(0, dy) + radius));
        if (x1 < x0 || y1 < y0) continue;
        const inv = 1 / (dx * dx + dy * dy);
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const u = x - ax,
              w = y - ay,
              t = Math.min(1, Math.max(0, (u * dx + w * dy) * inv));
            const r = u - t * dx,
              s = w - t * dy;
            const strength = 1 - (r * r + s * s) / (radius * radius);
            if (strength <= 0) continue;
            const k = y * width + x;
            mask[k] = Math.max(mask[k], Math.round(255 * strength * strength));
            changed = true;
          }
      }
    }
    if (!changed) return;
    // Sample the actual neighbouring crop colours and rows, never a border
    // colour. Anchor broken tufts and fine dither to metres so panning stays stable.
    const pixels = g.getImageData(0, 0, width, height),
      out = pixels.data,
      src = out.slice();
    const left = Math.max(0, Math.ceil(-v[0] * scale)),
      right = Math.min(width - 1, Math.floor((S - v[0]) * scale) - 1);
    const top = Math.max(0, Math.ceil(-v[1] * scale)),
      bottom = Math.min(height - 1, Math.floor((S - v[1]) * scale) - 1);
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const k = y * width + x;
        if (!mask[k]) continue;
        const wx = v[0] + (x + 0.5) / scale,
          wy = v[1] + (y + 0.5) / scale;
        const seed = map.seed ^ 1931;
        const tx = H.noise(seed, wx, wy, 1.35) - 0.5,
          ty = H.noise(seed ^ 5, wx, wy, 1.35) - 0.5;
        const nx = Math.floor(wx * 6),
          ny = Math.floor(wy * 6);
        const cx = x + scale * (tx * 2.4 + (H.hash(seed, nx, ny) - 0.5) * 1.65);
        const cy = y + scale * (ty * 2.4 + (H.hash(seed ^ 5, nx, ny) - 0.5) * 1.65);
        let red = 0,
          green = 0,
          blue = 0;
        for (let j = 0; j < fieldKernel.length; j++) {
          const sx = Math.min(right, Math.max(left, Math.round(cx + radius * fieldKernel[j][0])));
          const sy = Math.min(bottom, Math.max(top, Math.round(cy + radius * fieldKernel[j][1])));
          const idx = 4 * (sy * width + sx);
          red += src[idx];
          green += src[idx + 1];
          blue += src[idx + 2];
        }
        const alpha = mask[k] / 255;
        out[4 * k] += alpha * (red / fieldKernel.length - src[4 * k]);
        out[4 * k + 1] += alpha * (green / fieldKernel.length - src[4 * k + 1]);
        out[4 * k + 2] += alpha * (blue / fieldKernel.length - src[4 * k + 2]);
      }
    g.putImageData(pixels, 0, 0);
  }
  const fieldKernel = [
    [0.54, 0.18],
    [-0.54, -0.18],
    [0.18, -0.54],
    [-0.18, 0.54],
    [0.09, 0.16],
    [-0.09, -0.16],
    [0.16, -0.09],
    [-0.16, 0.09]
  ];

  function paintDitch(g, d, v, seed, m, detailed, earth, grass) {
    if (!cover(d.bounds, v, 6)) return;
    const pts = d.points;
    if (!detailed) {
      path(g, pts);
      g.strokeStyle = 'rgba(56,60,33,.62)';
      g.lineWidth = 2.4;
      g.stroke();
      return;
    }
    // Taper both ends, expose soil on the lit bank, and deepen the shaded
    // side. A shifting, occasionally damp bottom breaks up the field seam.
    const banks = [[], [], [], [], [], []];
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i],
        a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy) || 1;
      const u = H.noise(seed ^ 804, x, y, 9),
        j = H.hash(seed ^ 47, Math.round(x * 10), Math.round(y * 10));
      const taper = Math.min(1, (i + 0.15) / 2, (pts.length - i - 0.85) / 2);
      const width = taper * (0.61 + u * 0.56),
        bias = (j - 0.5) * 0.52;
      const offsets = [
        -1.81 - j * 0.5,
        -1.19 - j * 0.26,
        -0.32 - j * 0.22,
        0.18 + j * 0.22,
        0.93 + j * 0.42,
        1.92 + j * 0.35
      ];
      for (let k = 0; k < banks.length; k++) {
        const t = offsets[k] * width + bias;
        banks[k].push([x - (dy / len) * t, y + (dx / len) * t]);
      }
    }
    function strip(i, j, color, texture) {
      polygon(g, banks[i].concat(banks[j].slice().reverse()));
      g.fillStyle = color;
      g.fill();
      if (texture) {
        textureFill(g, texture, 0.32, d.bounds);
      }
    }
    strip(0, 5, 'rgba(78,91,41,.42)', grass);
    strip(1, 4, '#715d3f', earth);
    strip(1, 2, 'rgba(43,43,25,.68)');
    strip(3, 4, 'rgba(199,168,101,.34)');
    strip(2, 3, '#41442d');
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i],
        q = H.hash(seed ^ 93, Math.round(x), Math.round(y));
      const [a, b] = banks[q < 0.5 ? 0 : 5][i],
        next = pts[i + 1],
        angle = Math.atan2(next[1] - y, next[0] - x);
      if (q < 0.38 || q > 0.64)
        drawBankPatch(
          g,
          m.reedPatch,
          (x + a * 2) / 3,
          (y + b * 2) / 3,
          1.85 + q * 1.7,
          0.45 + q * 0.56,
          angle,
          0.79
        );
      const bank = banks[q < 0.5 ? 4 : 1][i];
      drawBankPatch(g, m.mossPatch, bank[0], bank[1], 2.9 + q, 0.7 + q * 0.48, angle, 0.65);
      if (H.hash(seed ^ 405, Math.round(x), Math.round(y)) > 0.71)
        drawBankPatch(g, m.fernPatch, a, b, 1.9 + q, 1.7, angle + q, 0.94);
      if (H.noise(seed ^ 753, x, y, 17) > 0.52) drawBankPatch(g, m.flow, x, y, 2.1, 0.49, angle, 0.77);
    }
  }

  // Only the artwork moves; these lists are rebuilt for the visible camera.
  // Never change the generated map or persist animation phases in its save.
  // Grade the finished terrain once per settled view. The same transform
  // is applied to moving crowns before animation, never per animation frame.
  function seasonSurface(g, width, height, season, region) {
    if (season === 'summer' && region !== 'desert') return;
    for (let row = 0; row < height; row += 128) {
      const data = g.getImageData(0, row, width, Math.min(128, height - row)),
        pixels = data.data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        const r = pixels[i],
          green = pixels[i + 1],
          b = pixels[i + 2],
          value = 0.28 * r + 0.58 * green + 0.14 * b;
        // Leave cool blue water and the near-black surround intact.
        if (value < 32 || (b > r + 5 && green < b + 16)) continue;
        const leaf =
          Math.min(1, Math.max(0, (green - b - 5) / 26)) * Math.min(1, Math.max(0, (green - r + 13) / 13));
        const sun = Math.max(0, Math.min(1, (value - 45) / 100));
        let red = r,
          gg = green,
          blue = b;
        if (region === 'desert') {
          red += leaf * (33 + 41 * sun);
          gg += leaf * sun * 17;
          blue += leaf * (10 + 24 * sun);
        }
        if (season === 'autumn') {
          red += leaf * (22 + 57 * sun);
          gg -= leaf * (18 - 7 * sun);
          blue -= leaf * 10;
        } else if (season === 'spring') {
          red += leaf * sun * 10;
          gg += leaf * (9 + 19 * sun);
          blue += leaf * 12;
        } else if (season === 'winter') {
          const frost = Math.min(0.91, Math.max(0, (value - 37) / 89)) * (0.48 + 0.52 * leaf);
          const snow = 138 + value * 0.55;
          red += (snow - red) * frost;
          gg += (snow + 7 - gg) * frost;
          blue += (snow + 15 - blue) * frost;
          red += leaf * 6;
          gg -= leaf * 7;
          blue += leaf * 13;
        }
        pixels[i] = red;
        pixels[i + 1] = gg;
        pixels[i + 2] = blue;
      }
      g.putImageData(data, 0, row);
    }
  }
  function windSprites(art, opts, createCanvas) {
    if (!opts || (opts.season === 'summer' && opts.region !== 'desert') || !art['terrain-normandy'])
      return art;
    const c = createCanvas(3 * 160, 320),
      g = c.getContext('2d');
    const frames = atlasFrames.map((frame, i) => {
      const dest = [(i % 3) * 160, Math.floor(i / 3) * 160, 160, 160];
      g.drawImage(art['terrain-normandy'], ...frame, ...dest);
      return dest;
    });
    seasonSurface(g, c.width, c.height, opts.season, opts.region);
    return { 'terrain-normandy': c, frames };
  }
  // Screen effects are clipped to the landscape and drawn below UI labels.
  const lightWash = {
    dawn: ['#ffca8e47', '#9173ab28'],
    sunset: ['#95486624', '#ffab5255'],
    dusk: ['#30467b85', '#a9677766'],
    night: ['#0b193aba', '#17294aa9']
  };
  const skyWash = {
    overcast: '#929caa2b',
    mist: '#dce1d979',
    rain: '#32486045',
    storm: '#1d314b87',
    snow: '#d6e8f059'
  };
  function atmosphere(g, map, view, time = 0) {
    const opts = map.options;
    if (!opts || (opts.light === 'noon' && opts.weather === 'clear')) return;
    const { light, weather } = opts,
      { width: w, height: h, x, y, scale } = view;
    const span = map.size * scale,
      left = w / 2 - x * scale,
      top = h / 2 - y * scale;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(left, top, span, span);
    g.clip();
    const wash = style => {
      g.fillStyle = style;
      g.fillRect(0, 0, w, h);
    };
    if (skyWash[weather]) wash(skyWash[weather]);
    if (weather === 'mist' || weather === 'overcast' || weather === 'storm') {
      const radius = Math.max(w, h) * 0.48;
      for (let i = 0; i < 9; i++) {
        const cx = ((H.hash(map.seed, i, 17) * (w + 2 * radius) + time * 5) % (w + 2 * radius)) - radius;
        const cy = H.hash(map.seed, i, 56) * h;
        const haze = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
        haze.addColorStop(0, weather === 'mist' ? '#f8f9ee63' : '#1a25432d');
        haze.addColorStop(1, weather === 'mist' ? '#f8f9ee00' : '#1a254300');
        wash(haze);
      }
    }
    if (lightWash[light]) {
      const gradient = g.createLinearGradient(0, h * 0.2, w, h * 0.75);
      gradient.addColorStop(0, lightWash[light][0]);
      gradient.addColorStop(1, lightWash[light][1]);
      wash(gradient);
      if (light === 'night' || light === 'dusk') {
        const layout = scenery(map);
        for (const b of layout.placed) {
          const cx = left + (b.x - Math.sin(b.angle) * b.h * 0.52) * scale,
            cy = top + (b.y + Math.cos(b.angle) * b.h * 0.52) * scale;
          const r = Math.max(2, Math.min(70, scale * 8));
          if (cx < -r || cx > w + r || cy < -r || cy > h + r || H.hash(map.seed, b.x | 0, b.y | 0) < 0.34)
            continue;
          const lamp = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          lamp.addColorStop(0, '#ffde98ab');
          lamp.addColorStop(0.13, '#ffb54f66');
          lamp.addColorStop(1, '#ff923200');
          g.fillStyle = lamp;
          g.fillRect(cx - r, cy - r, r * 2, r * 2);
          if (scale > 1) {
            g.save();
            g.translate(cx, cy);
            g.rotate(b.angle);
            g.fillStyle = '#ffe7ac';
            g.fillRect(-scale * 0.6, -scale * 0.16, scale * 1.2, Math.max(0.85, scale * 0.32));
            g.restore();
          }
        }
      }
    }
    const snow = weather === 'snow',
      storm = weather === 'storm';
    if (snow || storm || weather === 'rain') {
      const count = Math.min(storm ? 660 : 380, Math.ceil((w * h) / (storm ? 1850 : 3400)));
      g.fillStyle = '#fffef1bb';
      g.strokeStyle = storm ? '#c1d2ed66' : '#d2e2f555';
      g.lineWidth = 1.05;
      g.beginPath();
      for (let i = 0; i < count; i++) {
        const speed = 0.6 + H.hash(map.seed, i, 23) * 0.8;
        const cx =
          ((H.hash(map.seed, i, 19) * (w + 50) + time * (snow ? 18 : storm ? 302 : 117) * speed) % (w + 50)) -
          24;
        const cy =
          ((H.hash(map.seed, i, 20) * (h + 40) + time * (snow ? 39 : storm ? 685 : 480) * speed) % (h + 40)) -
          20;
        if (snow) {
          const sx = cx + Math.sin(time + i) * 7;
          g.moveTo(sx + speed * 1.55, cy);
          g.arc(sx, cy, speed * 1.55, 0, Math.PI * 2);
        } else {
          g.moveTo(cx, cy);
          g.lineTo(cx + (storm ? 8 : 2.8) * speed, cy + (storm ? 17 : 11) * speed);
        }
      }
      if (snow) g.fill();
      else g.stroke();
    }
    g.restore();
  }
  function createMotion() {
    return { trees: [], water: [], ripples: [], limit: 160 };
  }
  function sceneTree(g, art, x, y, r, n, motion, priority = false) {
    if (
      motion &&
      motion.trees.length < motion.limit &&
      cover([x, y, x, y], motion.view, 0) &&
      (priority || H.hash(921, Math.round(x), Math.round(y)) > 0.64)
    ) {
      // Moving crowns use the static ground shadow once. The animation
      // pass receives the original art, without the cached ground layer.
      castShadow(g, art, x, y, r, n);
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
        const off = (u - 0.5) * half * 0.85;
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
    const S = map.size ?? H.SIZE;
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
      // Move an actual feathered tide texture down each reach. Keep its
      // footprint inside the stream and clear of the static bridge layer.
      const radius = Math.min(5.8, m.half * 0.52, m.len * 0.29);
      if (motion.flow && !inBridge(map, px, py, radius + 2)) {
        drawBankPatch(g, motion.flow, px, py, radius, radius * 0.58, Math.atan2(m.dy, m.dx), a * 0.58);
      }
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
    for (const m of motion.ripples) lap(g, motion.foam, m, time);
    for (const t of motion.trees) {
      const gust = Math.sin(time * 0.9 + t.x * 0.004 + t.y * 0.002);
      const ripple = Math.sin(time * 1.75 + t.phase);
      paintTree(g, art, t.x, t.y, t.r, t.n, 1, 0.68 * gust + 0.32 * ripple);
    }
    g.restore();
  }
  // Decorative boundary materials, using the same field-edge geometry.
  function paintBoundary(g, h, art, v, detailed) {
    const sheet = art['normandy-village'],
      stone = h.kind === 'stone',
      width = stone ? 1.9 : 0.68;
    if (!sheet || !detailed) {
      path(g, h.points);
      g.strokeStyle = stone ? '#68675a' : '#756449';
      g.lineWidth = width;
      g.stroke();
      return;
    }
    const frame = stone ? objects.wall.frame : objects.fence.rail;
    const repeat = stone ? 12 : 5.5;
    for (let i = 1; i < h.points.length; i++) {
      const a = h.points[i - 1],
        b = h.points[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      if (
        len < 0.001 ||
        !cover([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], v, 4)
      )
        continue;
      g.save();
      g.translate(...a);
      g.rotate(Math.atan2(dy, dx));
      for (let x = 0; x < len; x += repeat) {
        const d = Math.min(repeat, len - x);
        const shade = g.createLinearGradient(0, 0, 0, width * 0.5 + 0.62);
        shade.addColorStop(0, 'rgba(25,29,20,.46)');
        shade.addColorStop(1, 'rgba(25,29,20,0)');
        g.fillStyle = shade;
        g.fillRect(x, 0, d, width * 0.5 + 0.62);
        g.drawImage(
          sheet,
          frame[0],
          frame[1],
          (frame[2] * d) / repeat,
          frame[3],
          x,
          -width / 2,
          d + 0.01,
          width
        );
      }
      if (!stone) {
        for (let x = 0; x < len; x += repeat)
          g.drawImage(sheet, ...objects.fence.post, x - 0.53, -0.53, 1.06, 1.06);
      }
      g.restore();
    }
  }
  function paintRoad(g, r, earth, detailed) {
    path(g, r.points);
    if (earth) {
      for (let band = 4; band >= 0; band--) {
        g.globalAlpha = band ? 0.12 + (4 - band) * 0.105 : 0.83;
        g.lineWidth = r.width * (0.8 + 0.16 * band);
        g.strokeStyle = earth.tile ? '#917555' : earth;
        g.stroke();
      }
      g.globalAlpha = 1;
    } else {
      g.strokeStyle = '#8a7a58';
      g.lineWidth = r.width;
      g.stroke();
    }
    if (!detailed) return;
    if (earth?.tile) {
      const { source, v } = earth;
      for (let i = 1; i < r.points.length; i++) {
        const [x, y] = r.points[i - 1],
          [xx, yy] = r.points[i];
        if (!cover([Math.min(x, xx), Math.min(y, yy), Math.max(x, xx), Math.max(y, yy)], v, r.width))
          continue;
        const len = Math.hypot(xx - x, yy - y);
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(yy - y, xx - x));
        g.globalAlpha = 0.68;
        for (let d = 0; d < len - 0.001; d += 12) {
          const n = Math.min(len - d, 12);
          g.drawImage(
            source,
            0,
            0,
            (source.width * n) / 12,
            source.height,
            d,
            -r.width * 0.38,
            n + 0.02,
            r.width * 0.76
          );
        }
        g.restore();
      }
    }
    for (const side of [-1, 1]) {
      const pts = r.points.map((p, i) => {
        const a = r.points[Math.max(0, i - 1)],
          b = r.points[Math.min(r.points.length - 1, i + 1)];
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy) || 1;
        return [p[0] - (dy / len) * side * r.width * 0.22, p[1] + (dx / len) * side * r.width * 0.22];
      });
      path(g, pts);
      g.strokeStyle = 'rgba(57,41,25,.29)';
      g.lineWidth = 0.35;
      g.stroke();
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
  function thresholds(g, b, m, art, detailed) {
    const stone = b.kind === 'stone',
      w = b.width;
    const texture = stone ? m.setts : m['normandy-earth'];
    for (const sign of [-1, 1]) {
      g.save();
      g.translate((sign * b.length) / 2, 0);
      g.rotate(sign === 1 ? 0 : Math.PI);
      // Taper a worn apron onto the lane, then finish the deck with a sill
      // and two capped returns. The central opening stays unobstructed.
      if (detailed) {
        drawBankPatch(g, m.soilPatch, 1, 0, 5, w * 0.71, 0, 0.58);
        drawBankPatch(g, m.shinglePatch, 1.1, -w * 0.34, 3.7, w * 0.29, 0.17, 0.64);
        drawBankPatch(g, m.shinglePatch, 1.2, w * 0.34, 4, w * 0.24, -0.14, 0.58);
      }
      g.fillStyle = 'rgba(36,28,20,.55)';
      g.fillRect(-0.57, -w * 0.52, 1.64, w * 1.04);
      g.fillStyle = stone ? '#bcae91' : '#8b7354';
      g.fillRect(-0.65, -w * 0.5, 1.33, w);
      if (texture) g.drawImage(texture, 0, 0, texture.width * 0.21, texture.height, -0.65, -w * 0.5, 1.33, w);
      g.fillStyle = 'rgba(242,224,177,.55)';
      g.fillRect(-0.62, -w * 0.49, 0.19, w * 0.98);
      if (stone && detailed) {
        g.fillStyle = 'rgba(40,36,27,.55)';
        const courses = Math.round(w / 1.45);
        for (let i = 1; i < courses; i++) g.fillRect(-0.63, -w / 2 + (w * i) / courses, 1.3, 0.1);
      }
      for (const side of [-1, 1]) {
        g.save();
        g.translate(0, side * (w / 2 - 0.35));
        g.rotate(side * 0.17);
        const length = stone ? 3.2 : 1.9;
        g.drawImage(m.bridgeShadow, -1.6, -1.1, length + 2, 3.4);
        if (stone && art['normandy-village'])
          g.drawImage(art['normandy-village'], ...objects.wall.frame, -1.2, -0.62, length, 0.99);
        g.fillStyle = stone ? '#554f43' : '#49382b';
        g.fillRect(-0.91, -0.87, 1.92, 1.84);
        g.fillStyle = stone ? '#c0b79d' : '#987d56';
        g.fillRect(-0.82, -0.81, 1.55, 1.54);
        if (texture) g.drawImage(texture, -0.74, -0.74, 1.38, 1.38);
        g.fillStyle = '#dfceaa';
        g.fillRect(-0.79, -0.8, 1.56, 0.17);
        if (!stone) {
          g.fillStyle = '#3b342a';
          g.fillRect(-0.19, -0.19, 0.38, 0.38);
        }
        g.restore();
      }
      g.restore();
    }
  }
  function paintBanks(g, map, v, mats, Matrix) {
    for (const w of map.waterways || []) {
      if (!cover(w.bounds, v, 48)) continue;
      const wide = w.kind === 'river' ? 15 : 8;
      for (const [extra, color] of [
        [wide, 'rgba(111,135,79,.045)'],
        [wide * 0.68, 'rgba(98,124,73,.07)'],
        [wide * 0.37, 'rgba(76,103,62,.10)'],
        [wide * 0.13, 'rgba(91,104,66,.14)']
      ]) {
        polygon(g, channelShape(w, map.seed, extra));
        g.fillStyle = color;
        g.fill();
      }
      // Break up the old continuous reed band with soft individual clumps.
      const soil = pattern(g, mats.soil, 9, Matrix),
        gravel = pattern(g, mats.shingle, 6, Matrix);
      polygon(g, channelShape(w, map.seed, w.kind === 'river' ? 3.7 : 1.8));
      g.fillStyle = 'rgba(99,105,71,.13)';
      g.fill();
      if (soil) {
        textureFill(g, soil, 0.13);
      }
      if (gravel) {
        polygon(g, channelShape(w, map.seed, w.kind === 'river' ? 2.2 : 1.0));
        textureFill(g, gravel, 0.15);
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
  const shapes = new WeakMap();
  function waterOutline(w, seed) {
    if (!shapes.has(w)) shapes.set(w, channelShape(w, seed, 0));
    return shapes.get(w);
  }
  function insideWater(w, seed, x, y) {
    if (!cover(w.bounds, [x, y, x, y], w.width)) return false;
    return H.inside(waterOutline(w, seed), x, y);
  }
  function paintBankPatches(g, map, w, v, mats) {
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
        const off = side * (profile.half + 1.6 + q * 1.9);
        const x = p[0] - (dy / len) * off,
          y = p[1] + (dx / len) * off;
        if (
          inBridge(map, x, y, 7) ||
          !scenery(map).roadClear(x, y, 4) ||
          map.waterways.some(other => other !== w && insideWater(other, map.seed, x, y))
        )
          continue;
        const sand = w.kind === 'river' ? 3.8 : 2.1;
        if (q > 0.38)
          drawBankPatch(g, mats.shinglePatch, x, y, sand + q * 4, sand * 0.57 + q * 1.2, angle, 0.64);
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
            0.65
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
            0.65
          );
      }
    }
  }
  // Use the actual paired edges of the visible channel. The reverse bank
  // runs in the opposite direction, so +normal always points into water.
  function shoreline(g, map, w, v, mats, motion, detailed, pond = false) {
    // A pond has a single closed perimeter wound like the channel polygon.
    const poly = pond ? w.points : waterOutline(w, map.seed),
      half = poly.length / 2;
    const river = w.kind === 'river',
      atlas = mats.shingle;
    for (let i = 0; i < (pond ? poly.length : poly.length - 1); i++) {
      if (!pond && i === half - 1) continue;
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        x = (a[0] + b[0]) / 2,
        y = (a[1] + b[1]) / 2;
      if (!cover([x, y, x, y], v, 12) || inBridge(map, x, y, 5)) continue;
      if (map.waterways.some(o => o !== w && insideWater(o, map.seed, x, y))) continue;
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      if (len < 0.12) continue;
      const ux = dx / len,
        uy = dy / len,
        angle = Math.atan2(dy, dx);
      const opposite = poly[poly.length - 1 - i];
      const depth = pond
        ? 1.15
        : Math.min(river ? 1.65 : 0.68, Math.hypot(opposite[0] - a[0], opposite[1] - a[1]) * 0.2);
      const rand = H.random((map.seed ^ Math.imul(i + 1, 37397) ^ Math.round(w.points[0][0] * 907)) >>> 0);
      const q = rand(),
        grit = H.noise(map.seed ^ 553, x, y, 17);
      const scale = (pond ? 0.93 : river ? 1 : 0.62) * (0.67 + grit * 0.72);
      // Ragged shallows: a broken gravel shelf, wet earth and isolated reeds
      // straddle the real waterline instead of tracing it with another fill.
      if (!detailed && i % 2) continue;
      const patch = (tile, along, inset, rx, ry, alpha) => {
        drawBankPatch(
          g,
          tile,
          x + ux * along - uy * inset,
          y + uy * along + ux * inset,
          rx,
          ry,
          angle,
          alpha
        );
      };
      patch(mats.shinglePatch, 0, -0.7 * scale, 3.5 + q * 4, scale * (1.5 + q * 2.5), 0.45 + grit * 0.45);
      if (!detailed) continue;
      patch(
        mats.soilPatch,
        (q - 0.5) * 4,
        -1.7 * scale,
        3.5 + q * 2,
        scale * (1 + rand() * 2),
        0.28 + q * 0.32
      );
      if (grit < 0.56 || q < 0.28)
        patch(
          mats.reedPatch,
          q * 3 - 1,
          -(2 + rand() * 2) * scale,
          2 + rand() * 4,
          scale * (1.5 + rand() * 2),
          0.84
        );
      patch(mats.flow, (q - 0.5) * 3, depth * 0.56, 2 + rand() * 3, depth * (0.7 + q), 0.29 + q * 0.24);
      const cluster = grit + q * 0.54 > 0.84;
      if (cluster && atlas) {
        const count = 3 + Math.floor(rand() * 6);
        for (let j = 0; j < count; j++) {
          const along = (rand() - 0.5) * 6,
            inset = (rand() * 2.5 - 1.8) * scale;
          const px = x + ux * along - uy * inset,
            py = y + uy * along + ux * inset;
          const r = scale * (j === 0 ? 1 + rand() * 0.59 : 0.26 + rand() * 0.67);
          if (inBridge(map, px, py, r + 1)) continue;
          bankStone(g, atlas, px, py, r, rand, inset > 0);
        }
      }
      if (depth < 0.38 || q < 0.25 || len < 1 || inBridge(map, x, y, 7)) continue;
      const ripple = {
        x,
        y,
        ux,
        uy,
        depth: depth * (0.63 + 0.37 * grit + 0.17 * q),
        span: len * (0.16 + 0.17 * rand()),
        phase: rand(),
        rate: pond ? 0.12 + rand() * 0.09 : 0.24 + rand() * 0.16,
        strength: pond ? 0.3 + q * 0.23 : cluster ? 0.85 : 0.55,
        sign: pond ? 0 : i < half ? 1 : -1
      };
      if (motion && motion.ripples.length < 192) motion.ripples.push(ripple);
      else lap(g, mats.foam, ripple, 0);
    }
  }
  function bankStone(g, tile, x, y, r, rand, wet) {
    const pts = [];
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4,
        s = 0.69 + rand() * 0.36;
      pts.push([Math.cos(a) * s * r, Math.sin(a) * s * r * 0.81]);
    }
    g.save();
    g.translate(x, y);
    g.rotate(rand() * Math.PI);
    g.save();
    g.translate(0.24 * r, 0.29 * r);
    polygon(g, pts);
    g.fillStyle = 'rgba(19,26,19,.54)';
    g.fill();
    g.restore();
    polygon(g, pts);
    g.clip();
    const crop = 24 + rand() * 22;
    g.drawImage(tile, rand() * 135, rand() * 135, crop, crop, -r, -r, 2 * r, 2 * r);
    const light = g.createLinearGradient(-r * 0.3, -r * 0.86, r * 0.38, r * 0.87);
    light.addColorStop(0, 'rgba(247,232,194,.81)');
    light.addColorStop(0.36, 'rgba(190,181,147,.42)');
    light.addColorStop(0.64, 'rgba(89,82,71,.28)');
    light.addColorStop(1, 'rgba(36,31,24,.8)');
    g.fillStyle = light;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    if (wet) {
      g.fillStyle = 'rgba(47,78,65,.32)';
      g.fillRect(-r, -r, 2 * r, 2 * r);
    }
    g.restore();
  }
  // A short broken crest advances toward the bank and dies away. Small
  // downstream drift follows the current on both sides. Never tile a line.
  function lap(g, foam, m, time) {
    const t = (m.phase + time * m.rate) % 1,
      alpha = m.strength * Math.sin(t * Math.PI) ** 2;
    if (alpha < 0.025) return;
    const d = m.depth * (1.18 - 0.79 * t),
      offset = (t - 0.5) * m.sign * Math.min(0.6, m.span * 0.35),
      x = m.x - m.uy * d + m.ux * offset,
      y = m.y + m.ux * d + m.uy * offset;
    const span = m.span * (0.48 + 0.71 * t);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(m.uy, m.ux));
    if (foam) {
      g.globalAlpha = alpha * 0.82;
      g.drawImage(foam, -span * 1.25, -0.33 * m.depth, span * 2.5, 0.66 * m.depth);
    }
    g.globalAlpha = alpha;
    g.strokeStyle = '#dedfba';
    g.lineWidth = Math.min(0.23, 0.19 * m.depth);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-span, 0.11 * m.depth);
    g.quadraticCurveTo(-span * 0.47, -0.19 * m.depth, span * 0.29, -0.04 * m.depth);
    g.moveTo(0.46 * span, -0.032 * m.depth);
    g.lineTo(0.83 * span, 0.04 * m.depth);
    g.stroke();
    g.restore();
  }
  function paintWater(g, map, v, detailed, art, mats, motion, Matrix) {
    const rivers = map.waterways || [],
      ponds = map.ponds || [];
    for (const w of rivers) {
      if (!cover(w.bounds, v, 30)) continue;
      polygon(g, waterOutline(w, map.seed));
      g.fillStyle = '#35534c';
      g.fill();
      for (const [tile, meters, angle, alpha] of [
        [mats.water, 9, -0.12, 0.34],
        [mats.water, 14, 0.35, 0.21],
        [mats.current, 7, 0.08, 0.69]
      ]) {
        const texture = pattern(g, tile, meters, Matrix, angle);
        if (texture) {
          textureFill(g, texture, alpha);
        }
      }
      polygon(g, channelShape(w, map.seed, -w.width * 0.18, -w.width * 0.035));
      g.fillStyle = 'rgba(30,55,51,.17)';
      g.fill();
      collectWater(motion, map, w, v);
    }
    // Blend clusters of riparian shrubs into the banks and add short water
    // glints; no continuous centre stripe or hard-edged canal appearance.
    for (const w of rivers) {
      if (!cover(w.bounds, v, 34)) continue;
      paintBankPatches(g, map, w, v, mats);
      shoreline(g, map, w, v, mats, motion, detailed);
      for (let i = 1; i < w.points.length - 1; i++) {
        const p = w.points[i],
          a = w.points[i - 1],
          b = w.points[i + 1],
          len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (p[0] < v[0] - 35 || p[0] > v[2] + 35 || p[1] < v[1] - 35 || p[1] > v[3] + 35) continue;
        const q = H.hash(map.seed ^ 857, Math.round(p[0]), Math.round(p[1]));
        if (q > 0.17) {
          const off = (channelProfile(w, map.seed, i).half + 7 + q * 8) * (q > 0.58 ? 1 : -1),
            x = p[0] - ((b[1] - a[1]) / len) * off,
            y = p[1] + ((b[0] - a[0]) / len) * off;
          if (map.coast && y < H.shorelineY(map, x) + 18) continue;
          if ((map.bridges || []).some(d => Math.hypot(d.x - x, d.y - y) < d.length / 2 + 7)) continue;
          const layout = scenery(map);
          if (
            !layout.roadClear(x, y, 6) ||
            !layout.lotClear(x, y, 8) ||
            rivers.some(other => insideWater(other, map.seed, x, y))
          )
            continue;
          const r = 4.8 + q * 4;
          if (detailed)
            for (let j = 0; j < 4; j++) {
              const z = H.hash(map.seed ^ 812, i, j),
                bx = x + (z - 0.5) * 19,
                by = y + Math.sin(j * 4 + q) * 8;
              if (
                layout.roadClear(bx, by, 4) &&
                layout.lotClear(bx, by, 5) &&
                !rivers.some(o => insideWater(o, map.seed, bx, by))
              )
                sceneTree(g, art, bx, by, 2.2 + z * 2, 3 + (j % 2), null);
            }
          sceneTree(g, art, x, y, r * (q > 0.8 ? 1.22 : 0.72), q > 0.8 ? 2 : 3, motion, true);
          art.shared?.flush();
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
      if (!cover(p.bounds, v, 30)) continue;
      const c = H.center(p.points);
      // Vary the width of damp soil and emergent vegetation around each bay.
      // Keep the original polygon as the true waterline.
      const fringe = [];
      for (const [x, y] of p.points) {
        const dx = x - c[0],
          dy = y - c[1],
          len = Math.hypot(dx, dy) || 1;
        const ux = dx / len,
          uy = dy / len,
          angle = Math.atan2(dy, dx) + Math.PI / 2;
        const q = H.noise(map.seed ^ 492, x, y, 18),
          j = H.hash(map.seed ^ 183, Math.round(x), Math.round(y));
        const d = 1.5 + q * 4;
        drawBankPatch(g, mats.soilPatch, x, y, 10, 6 + j * 4, angle, 0.66);
        drawBankPatch(g, mats.reedPatch, x + ux * d, y + uy * d, 6 + j * 6, 3 + q * 6, angle, 0.43 + q * 0.5);
        if (q > 0.48 && j > 0.31) {
          const r = 2.2 + j * 4,
            tx = x + ux * (d + r + 1 + 4 * j),
            ty = y + uy * (d + r + 1 + 4 * j);
          if (scenery(map).clearOfAccess(tx, ty, r + 2) && !H.inside(p.points, tx, ty))
            fringe.push({ x: tx, y: ty, r, n: j > 0.87 ? 1 : 3 + (j > 0.62 ? 1 : 0) });
        }
      }
      polygon(g, p.points);
      g.fillStyle = '#39594f';
      g.fill();
      for (const [tile, size, opacity] of [
        [mats.water, 14, 0.39],
        [mats.current, 8, 0.49]
      ]) {
        const texture = pattern(g, tile, size, Matrix, 0.17);
        if (texture) {
          textureFill(g, texture, opacity, p.bounds);
        }
      }
      const radius = Math.max(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]) / 2;
      const grad = g.createRadialGradient(...c, 0, ...c, radius);
      grad.addColorStop(0, 'rgba(23,45,45,.38)');
      grad.addColorStop(1, 'rgba(125,146,92,.22)');
      g.fillStyle = grad;
      g.fill();
      shoreline(g, map, p, v, mats, motion, detailed, true);
      // A light breeze catches the centre of the pond. The short travel
      // stays within the inner basin and never follows the perimeter.
      if (motion) {
        const wind = H.random(map.seed ^ Math.round(c[0] * 581 + c[1]));
        const basin = Math.min(
          ...p.points.map((a, i) => segmentDistance(c[0], c[1], a, p.points[(i + 1) % p.points.length]))
        );
        for (let i = 0; i < Math.floor(basin * 0.62) && motion.water.length < 320; i++) {
          const theta = wind() * Math.PI * 2,
            r = Math.sqrt(wind()) * (basin - 7);
          const dx = 7,
            dy = 1.65;
          motion.water.push({
            x: c[0] + Math.cos(theta) * r - dx / 2,
            y: c[1] + Math.sin(theta) * r - dy / 2,
            dx,
            dy,
            len: Math.hypot(dx, dy),
            off: 0,
            half: 5,
            phase: wind(),
            seed: wind(),
            speed: 0.74 + wind() * 0.43
          });
        }
      }
      for (const t of fringe) sceneTree(g, art, t.x, t.y, t.r, t.n, motion);
      art.shared?.flush();
    }
    for (const b of map.bridges || []) {
      if (!cover([b.x, b.y, b.x, b.y], v, b.length)) continue;
      g.save();
      // Keep the light direction in world space as the bridge rotates.
      g.save();
      g.translate(b.x + 1.65, b.y + 2.15);
      g.rotate(b.angle);
      g.drawImage(mats.bridgeShadow, -b.length / 2, -b.width * 0.81, b.length, b.width * 1.62);
      g.restore();
      g.translate(b.x, b.y);
      g.rotate(b.angle);
      const span = art['normandy-spans'];
      if (span) {
        // Source tile's road direction is vertical. Rotate by a quarter turn.
        g.save();
        g.rotate(Math.PI / 2);
        for (let j = 0; j < 3; j++)
          g.drawImage(
            span,
            ...spanFrames[b.kind],
            -b.width / 2,
            -b.length / 2 + (j * b.length) / 3,
            b.width,
            b.length / 3 + 0.01
          );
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
      if (mats.deckEnds[b.kind]) thresholds(g, b, mats, art, detailed);
      g.restore();
    }
  }
  function paintLaneArt(g, map, v, sheet) {
    if (!sheet) return;
    // Repeat the full campaign straight cell at its natural aspect. Slice
    // along the centreline so gentle curves don't stretch the whole atlas.
    for (const lane of map.lanes || []) {
      const width = laneWidth(lane);
      if (!cover(lane.bounds, v, width)) continue;
      const total = lane.points
        .slice(1)
        .reduce((t, b, i) => t + Math.hypot(b[0] - lane.points[i][0], b[1] - lane.points[i][1]), 0);
      let walked = 0;
      for (let i = 1; i < lane.points.length; i++) {
        const a = lane.points[i - 1],
          b = lane.points[i],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy);
        if (len < 0.001) continue;
        if (
          cover(
            [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
            v,
            width
          )
        ) {
          for (let d = 0; d < len; ) {
            let phase = (walked + d) % width;
            // A floating-point remainder just below a full repeat is the
            // start of the next cell, not the end of the entire road segment.
            if (width - phase < 1e-6) phase = 0;
            const step = Math.min(len - d, width - phase, 4);
            if (step < 0.000001) break;
            g.save();
            g.translate(a[0] + (dx * d) / len, a[1] + (dy * d) / len);
            g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
            g.globalAlpha = Math.min(1, (walked + d + step / 2) / 7, (total - walked - d - step / 2) / 7);
            g.drawImage(
              sheet,
              0,
              (phase / width) * laneFrame[3],
              laneFrame[2],
              (step / width) * laneFrame[3],
              -width / 2,
              0,
              width,
              step + 0.87
            );
            g.restore();
            d += step;
          }
        }
        walked += len;
      }
    }
  }
  // Front doors, gates and the first point of the drive share the same
  // local axis. Leave the gate clear even on narrow plots.
  function entrance(g, b, m, rand) {
    const w = b.yardW / 2,
      h = b.yardH / 2,
      door = b.h / 2 - 0.15;
    const publicFront = b.role === 'market' || b.role === 'church';
    const extent = b.drive ? Math.hypot(b.drive[1][0] - b.x, b.drive[1][1] - b.y) : h;
    // Broken gravel edges flank a compacted centre. The street draws over
    // the meeting point so the end of the path disappears into the verge.
    for (let y = door; y < extent; y += 1.25) {
      const drift = (rand() - 0.5) * 0.38;
      drawBankPatch(g, m.soilPatch, drift, y, 2.1 + rand() * 0.48, 2.9, Math.PI, 0.87);
      drawBankPatch(g, m.shinglePatch, drift, y, 1.5 + rand() * 0.3, 2.4, rand() * 0.4, 0.61);
      drawBankPatch(g, m.soilPatch, drift, y, 1.23, 1.92, 0, 0.65);
      if (rand() < 0.42)
        drawBankPatch(g, m.mossPatch, (rand() < 0.5 ? 1 : -1) * 1.36, y, 0.62, 1.03, rand(), 0.86);
    }
    if (!m.pavers) return;
    // Weathered limestone has individual joints, worn edges and lichen.
    // Use a broad apron outside shops and smaller landings at cottages.
    if (publicFront) {
      for (let x = 1 - w; x < w - 1; x += 5) {
        const d = Math.min(5, w - 1 - x);
        g.drawImage(m.setts || m.pavers, 0, 0, (192 * d) / 5, 192, x, door, d, 2.58);
      }
    }
    const n = publicFront ? 2 : 3 + Math.floor(rand() * 3);
    const length = Math.min(extent - door, 3.1 + rand() * 2.3);
    for (let i = 0; i < n; i++) {
      const width = (publicFront ? 2.6 : 1.45) + rand() * 0.43;
      const depth = Math.min(1.28, (length / n) * 0.91);
      g.save();
      g.translate((rand() - 0.5) * 0.2, door + ((i + 0.5) * length) / n);
      g.rotate((rand() - 0.5) * 0.14);
      g.fillStyle = 'rgba(38,31,20,.47)';
      g.fillRect(-width / 2 + 0.07, -depth / 2 + 0.13, width, depth);
      g.drawImage(m.pavers, rand() * 102, rand() * 120, 88, 55, -width / 2, -depth / 2, width, depth);
      g.fillStyle = 'rgba(244,223,176,.46)';
      g.fillRect(-width / 2, -depth / 2, width, 0.09);
      g.restore();
    }
  }

  // Shade and plant each plot in local metres. Small groups, bare spots
  // and a change of sides keep neighbours from sharing a planting pattern.
  function garden(g, b, m, seed) {
    const w = b.yardW / 2,
      h = b.yardH / 2;
    const rand = H.random((seed ^ Math.round(b.x * 763 + b.y * 349)) >>> 0);
    const residential = b.role === 'garden' || b.role === 'cottage';
    const side = rand() < 0.5 ? -1 : 1;
    for (const sign of [-1, 1]) {
      const x = sign * (w - 1.55);
      const kitchen = residential && sign === side && (b.role === 'garden' || rand() < 0.48);
      const start = -h + 1.25 + rand() * 2;
      const end = h - 1.3 - rand() * 2;
      for (let y = start; y < end; y += 1 + rand() * 0.85) {
        drawBankPatch(
          g,
          kitchen ? m.soilPatch : m.mossPatch,
          x + rand() * 0.37 - 0.18,
          y,
          1.6,
          2.3,
          rand() * 0.38,
          0.91
        );
        if (kitchen) drawBankPatch(g, m.mossPatch, x, y, 1.4, 1.9, rand(), 0.72);
      }
      if (!kitchen && b.role === 'cottage' && rand() < 0.55)
        drawBankPatch(g, m.logPatch, x, start + 1.3, 2.25, 1.08, Math.PI / 2, 0.95);
      for (let y = start; y < end; y += 1.55 + rand() * 2.6) {
        const centre = x + rand() * 0.7 - 0.35;
        const count = 2 + Math.floor(rand() * 4);
        for (let i = 0; i < count; i++) {
          const px = centre + rand() * 1.05 - 0.52,
            py = y + rand() * 1.45 - 0.72;
          const r = 0.44 + rand() * (kitchen ? 0.53 : 0.86);
          drawBankPatch(g, m.mossPatch, px + 0.15, py + 0.18, r * 1.18, r, rand() * 6, 0.95);
          drawBankPatch(g, rand() < 0.52 ? m.leaves : m.fernPatch, px, py, r, r * 0.93, rand() * 6);
          if (!kitchen && rand() < 0.52) drawBankPatch(g, m.flowers, px, py, r * 1.22, r, rand() * 6, 0.94);
        }
      }
    }
    for (const sign of [-1, 1]) {
      drawBankPatch(g, m.mossPatch, sign * w * 0.55, h - 1.08, w * 0.34, 1.52, 0, 0.84);
      if (rand() < 0.7) drawBankPatch(g, m.leaves, sign * 2.73, h - 1.25, 1.12, 1.1, rand() * 6, 0.98);
    }
    if (b.role === 'cottage' && rand() < 0.58) {
      // Laundry hangs in the gap between the roof and the back hedge.
      const offset = rand() * 1.4 - 0.7;
      g.fillStyle = '#584832';
      g.fillRect(offset - 3.4, -h + 1.92, 6.8, 0.11);
      for (let i = 0; i < 4; i++) {
        const x = offset - 3.15 + 1.65 * i,
          y = -h + 1.95;
        g.fillStyle = 'rgba(28,32,18,.37)';
        g.fillRect(x + 0.13, y + 0.15, 1.26, 0.85);
        g.fillStyle = i % 3 ? '#e7dfc7' : '#93acb4';
        g.fillRect(x, y, 1.26, 0.55 + rand() * 0.34);
      }
    }
    entrance(g, b, m, rand);
  }
  // A rotated lot can cast a shadow or overhang the viewport. Include
  // the whole approach for side trees even if its house is offscreen.
  function visibleLot(b, v, pad = 9) {
    return cover([b.x, b.y, b.x, b.y], v, b.radius + pad);
  }
  function visibleApproach(b, v) {
    if (!b.drive) return false;
    const [x, y] = b.drive[1];
    return cover([Math.min(b.x, x), Math.min(b.y, y), Math.max(b.x, x), Math.max(b.y, y)], v, 20);
  }
  function icon(g, art, id, x, y, w, h, a = 0) {
    const [sheet, frame] = library.landscapeFrames[id];
    if (!art[sheet]) return;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.drawImage(art[sheet], ...frame, -w / 2, -h / 2, w, h);
    g.restore();
  }
  function roof(g, art, m, x, y, w, h, a, key, detailed) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    if (detailed) g.drawImage(m.bridgeShadow, -w * 0.62 + 1.8, -h * 0.73 + 2.3, w * 1.3, h * 1.6);
    g.fillStyle = '#51483a';
    g.fillRect(-w / 2 + 0.9, -h / 2 + 1.1, w, h);
    if (library.landscapeFrames[key]) icon(g, art, key, 0, 0, w, h);
    else if (art.shared) art.shared.localRoof(w, h, key);
    else if (!detailed && m.roofs?.[key]) g.drawImage(m.roofs[key], -w / 2, -h / 2, w, h);
    else if (art['normandy-village'])
      g.drawImage(art['normandy-village'], ...roofFrames[key], -w / 2, -h / 2, w, h);
    if (detailed && key !== 'ruin' && key !== 'mill') {
      g.fillStyle = '#473b32';
      g.fillRect(w * 0.24, -h * 0.25, 1.6, 1.6);
      g.strokeStyle = '#b9a484';
      g.lineWidth = 0.33;
      g.strokeRect(w * 0.24, -h * 0.25, 1.6, 1.6);
    }
    g.restore();
  }
  // Each outer parcel already meets the river, a through street or the
  // waterfront. The game's metropolitan planner owns the streets and lots
  // inside it. Only compact drawing coordinates survive the planning pass.
  const geometry = library.game.urbanGeometry();
  const urbanCache = new WeakMap();
  function urbanBlock(block) {
    if (urbanCache.has(block)) return urbanCache.get(block);
    const rng = H.random(block.seed),
      int = (a, b) => a + Math.floor(rng() * (b - a + 1));
    const streets = [];
    const target = Math.min(4, Math.max(1, Math.round(geometry.area(block.points) / 7300)));
    const { blocks } = geometry.plan(
      [block.points],
      target,
      (a, b, w) => streets.push([a, b, w]),
      rng,
      int,
      false,
      true,
      [],
      null,
      10
    );
    const parcels = blocks.map(({ x, z, lots, lanes, sides }) => {
      const roofs = lots.map(({ p, u, hw, hd }) => [...p, 2 * hw, 2 * hd, Math.atan2(u[1], u[0])]);
      const yard = [];
      for (let i = 0; i < 20 && yard.length < 5; i++) {
        const p = i === 0 ? [x, z] : [x + int(-24, 24), z + int(-24, 24)];
        const { dot, delta, length } = geometry;
        if (
          sides.every(e => dot(delta(p, e.p), e.n) > e.inset + 4) &&
          lots.every(
            b => Math.abs(dot(delta(p, b.p), b.u)) > b.hw + 4 || Math.abs(dot(delta(p, b.p), b.n)) > b.hd + 4
          ) &&
          yard.every(q => length(delta(p, q)) > 8)
        )
          yard.push(p);
      }
      return { roofs, lanes, yard };
    });
    const plan = { streets, parcels };
    urbanCache.set(block, plan);
    return plan;
  }
  function drawDistricts(g, map, v, m, art, repeat, detailed, motion) {
    const pavement = pattern(g, m.setts, 12, repeat, 0.04),
      turf = pattern(g, m['normandy-grass'], 30, repeat, 0.19);
    const streets = map.roads.filter(r => cover(r.bounds, v, 16));
    for (const block of map.blocks) {
      if (!cover(block.bounds, v, 12)) continue;
      const { x, y, kind, points } = block,
        rand = H.random(block.seed);
      const green = kind === 'park' || kind === 'camp';
      const inner = points.map(p => {
        const k = 1 - 14 / Math.hypot(x - p[0], y - p[1]);
        return [x + (p[0] - x) * k, y + (p[1] - y) * k];
      });
      polygon(g, inner);
      g.fillStyle = green
        ? '#748149'
        : kind === 'housing'
          ? ['#95896b', '#877d60', '#9d927b'][Math.floor(rand() * 3)]
          : '#a29882';
      g.fill();
      textureFill(g, green ? turf : pavement, 0.39, block.bounds);
      g.lineWidth = 1.6;
      g.strokeStyle = '#b7a88a';
      g.stroke();
      if (kind === 'camp') continue;
      const point = (u, t) =>
        [0, 1].map(
          k =>
            (1 - t) * ((1 - u) * inner[0][k] + u * inner[1][k]) +
            t * ((1 - u) * inner[3][k] + u * inner[2][k])
        );
      if (green || kind === 'square') {
        for (const [a, b] of [
          [0, 2],
          [1, 3]
        ]) {
          path(g, [inner[a], [x, y], inner[b]]);
          g.strokeStyle = green ? '#b7ac81' : '#86775f';
          g.lineWidth = green ? 3.5 : 2;
          g.stroke();
        }
        icon(g, art, 'fountain', x, y, 12, 12);
        if (!green) {
          for (let i = 0; i < 8; i++) {
            const t = (i + 0.7) / 9;
            for (const side of [0.12, 0.88]) {
              const [tx, ty] = point(t, side);
              icon(g, art, i % 3 ? 'umbrella' : 'cart', tx, ty, 5.8, 5.8, rand() * 0.3);
            }
          }
          for (const u of [0.09, 0.91])
            for (const v of [0.32, 0.68]) {
              const [tx, ty] = point(u, v);
              roof(g, art, m, tx, ty, 16, 13, Math.PI / 2, 'slate', detailed);
            }
        }
        for (let j = 0; j < (green ? 35 : 16); j++) {
          const u = 0.06 + 0.87 * rand(),
            t = 0.07 + 0.86 * rand();
          if (Math.min(Math.abs(u - t), Math.abs(u + t - 1)) < 0.12) continue;
          const [tx, ty] = point(u, t);
          if (green || j % 3 === 0) sceneTree(g, art, tx, ty, 4.5 + rand() * 5, j % 2, motion);
          else {
            art.shared?.flush();
            icon(g, art, j % 2 ? 'umbrella' : 'cart', tx, ty, 5, 5, rand());
          }
        }
        art.shared?.flush();
        continue;
      }
      if (kind === 'warehouse') {
        for (const u of [0.22, 0.5, 0.78]) {
          const [a, b] = point(u, 0.55);
          roof(g, art, m, a, b, 23, 39, -0.06, u === 0.5 ? 'mill' : 'tin', detailed);
          icon(g, art, 'van', a, b - 26, 4, 8, 0.1);
          for (let i = 0; i < 4; i++) icon(g, art, 'crates', a - 10 + i * 3, b + 24, 3.2, 3.2, i * 0.2);
        }
        continue;
      }
      const district = urbanBlock(block);
      for (const [a, b, width] of district.streets) streets.push({ points: [a, b], width });
      for (const parcel of district.parcels) {
        const style = rand() < (map.options.region === 'tuscany' ? 0.83 : 0.47) ? 'terrace' : 'townhouse';
        if (detailed)
          for (const lane of parcel.lanes) {
            path(g, [lane.from, lane.to]);
            g.lineWidth = lane.width;
            g.strokeStyle = '#b6a588';
            g.stroke();
          }
        for (const [tx, ty, w, h, angle] of parcel.roofs) {
          const q = rand();
          roof(
            g,
            art,
            m,
            tx,
            ty,
            w,
            h,
            angle,
            q < 0.07 ? 'ruin' : q < 0.25 ? 'tin' : q < 0.41 ? 'clay' : style,
            detailed
          );
        }
        for (const [i, [tx, ty]] of parcel.yard.entries()) {
          if (i === 0) icon(g, art, block.seed % 2 ? 'cart' : 'crates', tx, ty, 4, 4, rand());
          else sceneTree(g, art, tx, ty, 5 + 2 * rand(), i % 2, motion);
        }
        art.shared?.flush();
      }
    }
    // All curbs first, all road surfaces second. A through street must
    // never paint a sidewalk across the end of a local street.
    g.save();
    g.lineJoin = g.lineCap = 'round';
    for (const curb of [true, false]) {
      g.strokeStyle = curb ? '#b8ae99' : '#716b61';

      for (const r of streets) {
        path(g, r.points);
        g.lineWidth = r.width + (curb ? 3 : 0);
        g.stroke();
      }
    }
    g.restore();
  }
  function drawCoast(g, map, v, m, art, repeat, detailed, motion) {
    const S = map.size,
      port = !!map.docks;
    const strip = (offset, variation, color, brush, alpha) => {
      const line = map.coast.map(([x, y]) => [
        x,
        y + offset + variation * (H.noise(map.seed ^ 793, x, 0, 48) - 0.5)
      ]);
      polygon(g, [[0, 0], [S, 0], ...line.reverse()]);
      g.fillStyle = color;
      g.fill();
      if (brush) textureFill(g, brush, alpha, [0, 0, S, S * 0.43]);
    };
    if (!port) {
      const sand = pattern(g, m.sand, 31, repeat, 0.07);
      const beach = Math.min(S * 0.078, 113);
      strip(beach + 8, 30, 'rgba(169,153,108,.64)', sand, 0.36);
      strip(beach, 27, '#ceb78d', sand, 0.79);
      strip(19, 9, '#ae9671', sand, 0.59);
      strip(7, 4, '#9c8f76', sand, 0.36);
      for (let i = 0; i < map.coast.length; i++) {
        const [x, y] = map.coast[i],
          q = H.hash(map.seed ^ 341, i, 0);
        if (!cover([x, y, x, y], v, 180)) continue;
        drawBankPatch(g, m.turf[i % 5], x, y + beach * (0.73 + q * 0.47), 8 + q * 16, 8 + q * 16, q, 0.83);
        if (q < 0.45) drawBankPatch(g, m.reedPatch, x, y + beach * 0.94, 6 + q * 8, 4 + q * 7, q, 0.77);
        if (q > 0.67)
          drawBankPatch(
            g,
            m.shinglePatch,
            x,
            y + 10 + H.noise(map.seed, x, y, 56) * 38,
            5 + q * 8,
            2 + q * 3,
            q * 0.4,
            0.35
          );
      }
    }
    strip(0, 0, '#305960', pattern(g, m.water, 36, repeat, 0.08), 0.62);
    if (port) {
      g.fillStyle = '#645d4b';
      g.fillRect(0, S * 0.29 - 2, S, 10);
      g.fillStyle = '#c3b99c';
      g.fillRect(0, S * 0.29 - 2, S, 1.4);
      for (const { x, y, width: w, length: L } of map.docks) {
        if (!cover([x - 35, y - L - 12, x + 35, y], v, 30)) continue;
        g.fillStyle = 'rgba(10,25,31,.51)';
        g.fillRect(x - w / 2 + 3, y - L + 2, w, L);
        const count = Math.ceil(L / w);
        for (let i = 0; i < count; i++) {
          const cy = y - ((i + 0.5) * L) / count;
          icon(g, art, 'pier', x, cy, w, L / count + 1.1);
          if (i % 3 === 1) icon(g, art, 'nets', x, cy, w * 0.55, w * 0.54, i);
          if (i % 3 === 0)
            icon(
              g,
              art,
              i % 2 ? 'skiff' : 'dinghy',
              x + (i % 2 ? 1 : -1) * (w * 0.5 + 6),
              cy,
              6,
              14,
              i % 2 ? 0.05 : 3.13
            );
        }
        if (w > 16) icon(g, art, 'lighthouse', x, y - L, 12, 12);
        else icon(g, art, 'crates', x, y - L + 4, 6, 6);
        icon(g, art, 'nets', x - 17, y + 4, 9, 8, 0.06);
        if (w > 16) {
          g.fillStyle = '#554a3b';
          g.fillRect(x - w / 2 - 34, y - L + 14, 36, 8);
          for (let i = 0; i < 4; i++)
            icon(g, art, 'pier', x - w / 2 - 5 - i * 8, y - L + 18, 9, 9, Math.PI / 2);
          icon(g, art, 'skiff', x - w / 2 - 23, y - L + 28, 8, 21, Math.PI / 2);
        }
      }
    } else {
      for (const [width, alpha] of [
        [34, 0.12],
        [19, 0.15],
        [8, 0.24],
        [2, 0.48]
      ]) {
        path(
          g,
          map.coast.map(([x, y]) => [x, y - width * 0.5])
        );
        g.lineWidth = width;
        g.strokeStyle = 'rgba(167,206,182,' + alpha + ')';
        g.stroke();
      }
      for (let i = 1; i < map.coast.length; i++) {
        const [x, y] = map.coast[i],
          q = H.hash(map.seed ^ 72, i, 0);
        if (!cover([x, y, x, y], v, 32)) continue;
        const a = Math.atan2(y - map.coast[i - 1][1], 5);
        drawBankPatch(g, m.foam, x, y - 2 - q * 2, 7 + q * 7, 2 + q * 3, a, 0.86);
        if (q > 0.32) drawBankPatch(g, m.foam, x, y - 13 - q * 4, 7 + q * 8, 2 + q * 3, a, 0.37);
        if (motion)
          motion.ripples.push({
            x,
            y,
            ux: -Math.cos(a),
            uy: -Math.sin(a),
            phase: q,
            rate: 0.21 + q * 0.09,
            depth: 6,
            strength: 0.95,
            span: 9,
            sign: 1
          });
      }
    }
  }
  function parkedTrucks(g, c, art, m) {
    if (!art.trucks) return;
    const { parts, poses } = library.game.truck;
    for (const [x, y, angle] of poses[c.side]) {
      g.save();
      g.translate(26 + x, y);
      g.rotate(angle);
      g.drawImage(m.bridgeShadow, -1.9, -3.9, 5, 9);
      for (const layer of [parts['rear wheels'], parts['front wheels'], objects.truck.variants[c.side]]) {
        const {
          rect,
          centre: [right, forward],
          size: [w, h]
        } = layer;
        g.drawImage(art.trucks, ...rect, right - w / 2, -forward - h / 2, w, h);
      }
      g.restore();
    }
  }
  function drawTrench(g, art) {
    const sheet = art['terrain-normandy'];
    if (!sheet) return;
    // Convert north-positive game stamps to preview coordinates exactly once.
    // Use the Meeting returns as an intact group along the rear of the lot.
    g.save();
    g.translate(0, -47);
    g.scale(0.84, 0.84);
    for (const [x, z, w, h, a, ...rect] of objects.trench.stamps) {
      g.save();
      g.translate(x, -z);
      g.rotate(-a);
      if (w < 0) g.scale(-1, 1);
      g.drawImage(sheet, ...rect, -Math.abs(w) / 2, -h / 2, Math.abs(w), h);
      g.restore();
    }
    for (const [x, z] of library.game.bays) icon(g, art, 'bay', x, -z, 4.9, 4.9);
    g.restore();
  }
  function drawCamp(g, c, art, m, detailed) {
    if (c.drive) {
      const from = [c.x - Math.sin(c.angle) * 42 * c.size, c.y + Math.cos(c.angle) * 42 * c.size];
      paintRoad(g, { points: [from, c.drive], width: 5 }, null, detailed);
    }
    g.save();
    g.translate(c.x, c.y);
    g.rotate(c.angle || 0);
    g.scale(c.size, c.size);
    const blue = c.side === 'allies',
      color = blue ? '#447eac' : '#a14f3f';
    if (c.base) {
      for (let j = -1; j <= 1; j++) drawBankPatch(g, m.soilPatch, j * 22, 0, 51, 68, j * 0.08, 0.96);
      g.fillStyle = '#9e916f';
      g.fillRect(-38, -32, 76, 64);
      if (m.pavers) {
        g.globalAlpha = 0.31;
        g.drawImage(m.pavers, -38, -32, 76, 64);
        g.globalAlpha = 1;
      }
      g.lineWidth = 4.5;
      g.strokeStyle = 'rgba(176,162,130,.56)';
      path(g, [
        [0, c.drive ? 44 : 54],
        [0, -19]
      ]);
      g.stroke();
      path(g, [
        [-36, 0],
        [36, 0]
      ]);
      g.stroke();
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const y = -21 + j * 21;
          if (side === 1 && j === 1) {
            parkedTrucks(g, c, art, m);
            continue;
          }
          if (j === 0) {
            g.drawImage(m.bridgeShadow, side * 26 - 6, y - 5, 14, 14);
            icon(g, art, 'tent', side * 26, y, 10, 10, side * 0.09);
          } else
            roof(g, art, m, side * 26, y, 19, 11, 0, j === 2 ? 'tin' : blue ? 'slate' : 'clay', detailed);
          if (side === -1 && j === 2) {
            g.fillStyle = '#f4f0da';
            g.fillRect(-29, y - 2.8, 6, 5.6);
            g.fillStyle = '#45667a';
            g.fillRect(-26.7, y - 2, 1.4, 4);
            g.fillRect(-28, y - 0.7, 4, 1.4);
          }
          icon(g, art, j === 1 ? 'radio' : j === 0 ? 'stores' : 'crates', side * 12, y, 4.5, 4.5, j * 0.05);
        }
      }
      roof(g, art, m, 0, -20, 17, 14, 0, 'slate', detailed);
      g.fillStyle = color;
      g.fillRect(-8.5, -21.4, 17, 2.8);
      for (let j = 0; j < 5; j++) icon(g, art, 'crates', 18 + j * 4, 30, 3.8, 3.8, j * 0.07);
      g.fillStyle = '#514831';
      g.fillRect(-6, -5, 1, 10);
      g.fillStyle = color;
      g.fillRect(-5, -5, 8, 5);
      g.strokeStyle = '#e8ddbb';
      g.lineWidth = 0.5;
      g.strokeRect(-5, -5, 8, 5);
    }
    if (c.defenses) {
      const points = [
        [-6, 36],
        [-40, 36],
        [-40, -36],
        [40, -36],
        [40, 36],
        [6, 36]
      ];
      paintBoundary(g, { kind: 'stone', points }, art, [-65, -65, 65, 65], true);
      for (const x of [-40, 40])
        for (const y of [-36, 36]) {
          roof(g, art, m, x, y, 7, 7, 0.1, 'tin', detailed);
          g.fillStyle = color;
          g.fillRect(x - 2, y - 2, 4, 4);
        }
    }
    if (c.trenches) drawTrench(g, art);
    g.restore();
  }
  function draw(ctx, map, view, art, createCanvas, Matrix) {
    const S = map.size ?? H.SIZE;
    const g = ctx,
      { width, height, x, y, scale } = view;
    const v = [
      x - width / (2 * scale),
      y - height / (2 * scale),
      x + width / (2 * scale),
      y + height / (2 * scale)
    ];
    const region = map.options?.region,
      palette = map.scars ? { soil: [114, 101, 81] } : ground[region] || colors;
    const m = materials(art, createCanvas, Matrix);
    const shared = view.renderer?.begin(ctx, S, view, art, m);
    art = { ...art, shared, shadows: m.shadows, small: view.overview || scale < 0.57 ? m.small : null };
    const layout = scenery(map),
      sites = layout.sites;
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
    let repeat = Matrix;
    if (view.direct) {
      // One reusable scratch surface for all materials, bounded by the
      // rotated viewport. No map-sized intermediate or per-parcel allocation.
      const diagonal = Math.ceil(Math.hypot(width, height));
      const side = Math.min(diagonal, 1536) + 6;
      const density = scale * Math.min(1, 1536 / diagonal);
      const scratch = (m.scratch ??= createCanvas(side, side));
      if (scratch.width < side) scratch.width = scratch.height = side;
      repeat = { direct: true, v, scale, density, createCanvas, scratch };
    }
    const layers = grassLayers(g, m.relief, scale, repeat);
    const grass = pattern(g, m['normandy-grass'], 28, repeat, 0.19);
    const earth = pattern(g, m['normandy-earth'], 12, repeat, -0.31);
    const wheat = pattern(g, m['normandy-wheat'], 52, repeat);

    const motion = view.motion && map.waterways && scale >= 0.57 ? view.motion : null;
    if (motion) {
      motion.view = v;
      motion.flow = m.flow;
      motion.foam = m.foam;
    }
    const detailed = !view.overview && scale >= 0.57;

    if (map.blocks) {
      g.fillStyle = '#93897a';
      g.fillRect(0, 0, S, S);
      g.beginPath();
      g.rect(0, 0, S, S);
      textureFill(g, pattern(g, m.setts, 13, repeat), 0.49);
    }
    const crowns = [],
      clearings = index();
    // All parcel fills and crop strokes are ground artwork. The crown queue
    // is selected by tree centres, never by clipping the sprite to a parcel.
    const addCrown = (x, y, r, n, wood = false) => {
      if (cover([x, y, x, y], v, r * 1.64 + 1)) crowns.push({ x, y, r, n, wood });
    };
    g.lineJoin = 'round';
    for (const p of map.parcels) {
      if (!cover(p.bounds, v, 26)) continue;
      polygon(g, p.points);
      g.fillStyle = rgb(palette[p.kind], p.tone);
      g.fill();
      if (p.kind === 'wood') {
        // Wooded soil is not an image of treetops. Retain texture beneath
        // the canopy at every zoom level without baking sliced crowns in.
        if (grass) {
          textureFill(g, grass, 0.24, p.bounds);
        }
        grassDetail(g, layers, 0.54, p.bounds);
        // Same lattice and crown radii at every zoom. Never reseed on a camera change.
        const spacing = 10;
        const margin = spacing * 2.7;
        const x0 = Math.floor(Math.max(v[0] - margin, p.bounds[0] - spacing) / spacing) * spacing;
        const y0 = Math.floor(Math.max(v[1] - margin, p.bounds[1] - spacing) / spacing) * spacing;
        for (let yy = y0; yy <= Math.min(v[3] + margin, p.bounds[3] + spacing); yy += spacing)
          for (let xx = x0; xx <= Math.min(v[2] + margin, p.bounds[2] + spacing); xx += spacing) {
            const a = H.hash(map.seed + 31, xx, yy),
              b = H.hash(map.seed + 17, xx, yy);
            const px = xx + (a - 0.5) * spacing,
              py = yy + (b - 0.5) * spacing;
            if (H.inside(p.points, px, py)) {
              const r = 5.8 + 6.3 * a;
              addCrown(px, py, r, region === 'ardennes' && a > 0.23 ? 2 : Math.floor(b * 3), true);
            }
          }
      } else {
        const tex = p.kind === 'wheat' ? wheat : p.kind === 'soil' ? earth : grass;
        if (tex) {
          textureFill(g, tex, p.kind === 'wheat' ? 0.33 : p.kind === 'soil' ? 0.44 : 0.37, p.bounds);
        }

        g.fillStyle = '#000';
        // Distinct plough and crop stripes, clipped to each irregular field.
        if (
          p.kind === 'wheat' ||
          (p.kind === 'soil' && region !== 'desert' && !map.scars) ||
          (p.kind === 'pasture' && p.tone > 8)
        ) {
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
        if (map.version >= 2 && (p.kind === 'pasture' || p.kind === 'meadow')) {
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
              drawBankPatch(g, m.turf[i], x, y, d * 1.25, d * 0.81, p.angle + i, 0.24);
              if (i < 2 && n > 0.94 && H.inside(p.points, x, y)) addCrown(x, y, 4 + rand() * 4, i, true);
            }
            g.restore();
          }
        }
        // Warm/cool patches avoid flat solid-colour cells.
        if (p.kind !== 'soil') {
          const c = H.center(p.points),
            d = Math.max(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]);
          g.save();
          polygon(g, p.points);
          g.clip();
          g.drawImage(m.fieldWash, c[0] - d, c[1] - d, 2 * d, 2 * d);
          g.restore();
        }
      }
    }
    if (map.version >= 3) featherFields(g, map, v, scale, width, height);
    // Lay continuous detail across the blended colours. A single fill for
    // adjoining meadows prevents the transition from blurring the blades.
    g.beginPath();
    for (const p of map.parcels) {
      if ((p.kind !== 'meadow' && p.kind !== 'pasture') || !cover(p.bounds, v, 1)) continue;
      g.moveTo(...p.points[0]);
      for (let j = 1; j < p.points.length; j++) g.lineTo(...p.points[j]);
      g.closePath();
    }
    grassDetail(g, layers, 1);
    // Feather road verges into the parcels. Short uneven runs of scrub
    // fill the gaps between fields without growing into junctions.
    if (map.version >= 3 && !map.blocks && !map.scars) {
      for (const r of map.roads) {
        if (!cover(r.bounds, v, 30)) continue;
        const rand = H.random(map.seed ^ (Number(r.id.slice(1)) * 1307));
        for (let i = 1; i < r.points.length; i++) {
          const a = r.points[i - 1],
            b = r.points[i],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            len = Math.hypot(dx, dy);
          if (len < 1) continue;
          for (let k = 0; k < len; k += 7) {
            const q = rand(),
              t = rand(),
              side = t > 0.5 ? 1 : -1;
            const d = (r.width * 0.75 + 6 + q * 7) * side;
            const x = a[0] + (k * dx - d * dy) / len,
              y = a[1] + (k * dy + d * dx) / len;
            if (!cover([x, y, x, y], v, 18)) continue;
            if (detailed && layout.openGround(x, y, 2))
              drawBankPatch(g, m.mossPatch, x, y, 9 + q * 8, 4 + t * 4, Math.atan2(dy, dx), 0.27);
            if (q > (region === 'desert' ? 0.965 : 0.69) && layout.openGround(x, y, 4.5))
              addCrown(x, y, 3.1 + 4 * t, Math.floor(t * 5));
          }
        }
      }
    }
    // The polyline places the foliage but is never painted. Empty ends
    // and setbacks must reveal ground at every zoom, including the pan cache.
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (map.scars) {
      // Broad irregular washes join groups of smaller hollows.
      for (const p of map.scars) {
        if (!cover([p.x, p.y, p.x, p.y], v, 130)) continue;
        if (p.angle < 3)
          drawBankPatch(g, m.reedPatch, p.x, p.y, 45 + p.r * 5, 24 + p.r * 2, p.angle * 0.22, 0.28);
        if (p.angle > 2)
          drawBankPatch(g, m.soilPatch, p.x, p.y, 65 + p.r * 4, 31 + p.r * 3, p.angle * 0.27, 0.5);
      }
      for (const p of map.scars) {
        if (!cover([p.x, p.y, p.x, p.y], v, 55)) continue;
        drawBankPatch(g, m.soilPatch, p.x, p.y, p.r * 4.2, p.r * 3.7, p.angle, 0.96);
        drawBankPatch(g, m.shinglePatch, p.x, p.y, p.r * 2.5, p.r * 2.1, p.angle, 0.79);
        if (detailed) {
          for (let j = 0; j < 6; j++) {
            const a = p.angle + 2.4 * j,
              d = p.r * (0.79 + 0.26 * j);
            const tx = p.x + Math.cos(a) * d,
              ty = p.y + Math.sin(a) * d;
            if (j % 2) icon(g, art, 'rubble', tx, ty, 3 + j, 3 + j, a);
            else drawBankPatch(g, m.reedPatch, tx, ty, p.r * 1.6, p.r * 0.64, a, 0.68);
          }
        }
        icon(g, art, 'crater', p.x, p.y, p.r * 2, p.r * 2, p.angle);
        if (p.r > 11) icon(g, art, 'stump', p.x + p.r, p.y - p.r, 6, 6, p.angle);
        if (p.angle < 0.33) icon(g, art, 'ruin', p.x + 16, p.y + 12, 15, 15, p.angle);
        if (p.angle < 1.1) icon(g, art, 'rubble', p.x + 8, p.y + 7, 9, 10, p.angle);
      }
    }
    for (const d of layout.ditches) paintDitch(g, d, v, map.seed, m, detailed, earth, grass);
    for (const h of layout.hedges) {
      if (!cover(h.bounds, v, 16)) continue;
      if (h.kind && h.kind !== 'hedge') {
        paintBoundary(g, h, art, v, detailed);
        continue;
      }
      for (let i = 1; i < h.points.length; i++) {
        const a = h.points[i - 1],
          b = h.points[i],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy);
        if (len < 0.01) continue;
        const xx = (a[0] + b[0]) / 2,
          yy = (a[1] + b[1]) / 2;
        if (!cover([xx, yy, xx, yy], v, 16)) continue;
        const j = H.hash(map.seed, Math.round(xx), Math.round(yy));
        const k = H.hash(map.seed ^ 0x4b7, Math.round(xx), Math.round(yy));
        const jitter = (k - 0.5) * h.width * 0.48;
        const cx = xx - (jitter * dy) / len,
          cy = yy + (jitter * dx) / len;
        addCrown(cx, cy, Math.max(len * 0.78, h.width * (0.64 + 0.32 * j)), 3 + (k > 0.5 ? 1 : 0));
        if (j > 0.9) addCrown(cx + 1, cy + 1, 4.5 + j * 3, Math.floor(k * 2));
      }
    }
    // Each lawn's footprint follows the buildings. Its texture stays fixed
    // in metres, even when the same mask covers a village or a cottage.
    const visibleSites = sites.filter(s =>
      cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 120)
    );
    if (visibleSites.length && detailed && layers.length) {
      const surface = (m.greens ??= createCanvas(width, height));
      if (surface.width !== width) surface.width = width;
      if (surface.height !== height) surface.height = height;
      const green = surface.getContext('2d');
      green.save();
      green.clearRect(0, 0, width, height);
      green.setTransform(scale, 0, 0, scale, width / 2 - x * scale, height / 2 - y * scale);
      for (const site of visibleSites) paintGreen(green, site, m, map.seed, v);
      green.globalCompositeOperation = 'source-atop';
      green.beginPath();
      green.rect(0, 0, S, S);
      grassDetail(green, layers, 0.96);
      green.restore();
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(surface, 0, 0);
      g.restore();
    } else for (const site of visibleSites) paintGreen(g, site, m, map.seed, v);
    for (const s of visibleSites) {
      // Irregular grass around the small village, with less clearing away
      // from houses. Use the same ground art instead of a blank circular halo.
      const pts = Array.from({ length: 16 }, (_, j) => {
        const a = (j * Math.PI) / 8,
          r = s.radius * (0.7 + 0.2 * H.hash(map.seed + 17, Math.round(s.x), j));
        return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r];
      });
      const clearing = { points: pts, bounds: H.bounds(pts) };
      clearings.add(clearing.bounds, clearing);

      if (map.version >= 3) {
        // Old garden trees, scrub and worn ground around the green. Reject
        // whole crowns that would grow into a house, road or driveway.
        const rng = H.random(map.seed ^ Math.round(s.y * 309 + s.x));
        for (let i = 0; i < s.radius * 2.7; i++) {
          const a = rng() * Math.PI * 2,
            d = Math.sqrt(rng()) * s.radius * 1.1;
          const x = s.x + Math.cos(a) * d,
            y = s.y + Math.sin(a) * d,
            r = 2.2 + rng() * 5.7;
          // Include rotated moss and the outermost companion shrubs.
          if (!cover([x, y, x, y], v, r * 2.5 + 6) || !layout.openGround(x, y, r)) continue;
          addCrown(x, y, r, i % 5);
          if (detailed) {
            drawBankPatch(g, m.mossPatch, x, y, r * 1.8, r * 1.6, a, 0.64);
            for (let j = 0; j < 3; j++) {
              const xx = x + Math.sin(a + j * 1.5) * r,
                yy = y + Math.cos(a + j * 1.5) * r;
              if (layout.openGround(xx, yy, 2.1)) addCrown(xx, yy, 2.2 + j * 0.37, 3 + (j % 2));
            }
          }
        }
        if (detailed && cover([s.x, s.y, s.x, s.y], v, 30)) {
          drawBankPatch(g, m.shinglePatch, s.x, s.y, s.kind === 'village' ? 22 : 14, 13, s.x, 0.48);
          drawBankPatch(g, m.mossPatch, s.x - 8, s.y + 8, 14, 10, s.y, 0.52);
        }
      }
      for (const b of s.buildings) {
        if (!visibleLot(b, v, 16) && !visibleApproach(b, v)) continue;
        if (b.role && detailed) {
          // Blend the house into its surroundings with a trampled apron,
          // scattered fruit trees and broken runs of shrubs beside the path.
          const rand = H.random(Math.round(b.y * 937 + b.x * 127));
          const ca = Math.cos(b.angle),
            sa = Math.sin(b.angle);
          const at = (u, v) => [b.x + u * ca - v * sa, b.y + u * sa + v * ca];
          const w = b.yardW / 2,
            h = b.yardH / 2;
          drawBankPatch(g, m.soilPatch, b.x, b.y, w + 6, h + 6, b.angle, 0.58);
          for (const side of [-1, 1]) {
            const sideTree = rand() > 0.56;
            for (let j = 0; j < 7; j++) {
              const [x, y] = at(side * (w + 2 + rand() * 2.8), -h + j * 3 + rand() * 1.7);
              if (!layout.openGround(x, y, 1.6)) continue;
              drawBankPatch(g, m.fernPatch, x, y, 4, 3, rand() * 6, 0.62);
              if (sideTree || j < 2) addCrown(x, y, 1.9 + rand() * 1.25, 3 + (j % 2));
            }
          }
          if (b.drive) {
            const d = Math.hypot(b.drive[1][0] - b.x, b.drive[1][1] - b.y);
            const side = rand() > 0.5 ? -1 : 1;
            for (let j = h + 6; j < d - 4; j += 3.2) {
              const [x, y] = at(side * (4 + rand()), j);
              if (!layout.openGround(x, y, 1.8)) continue;
              addCrown(x, y, 2.1 + rand() * 1.1, 3);
            }
            const apron = at(0, h + 2);
            drawBankPatch(g, m.shinglePatch, ...apron, 5, 7, b.angle, 0.51);
            if (d > h + 16) {
              const [x, y] = at(-side * 8, h + 9);
              if (layout.openGround(x, y, 4.6)) addCrown(x, y, 5.5, 1);
            }
          }
        }
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.angle);
        g.fillStyle = b.role === 'garden' ? '#839052' : b.role === 'cottage' ? '#9a8c5c' : '#ae9e79';
        g.fillRect(-b.yardW / 2, -b.yardH / 2, b.yardW, b.yardH);
        const yard = [-b.yardW / 2, -b.yardH / 2, b.yardW / 2, b.yardH / 2];
        g.beginPath();
        g.rect(yard[0], yard[1], b.yardW, b.yardH);
        textureFill(g, grass, 0.31, yard, true);
        grassDetail(g, layers, 0.86, yard, true);
        if (detailed && b.role) garden(g, b, m, map.seed);
        // Keep the house shadow under trees and enclosures.
        g.drawImage(m.bridgeShadow, -b.w * 0.62 + 1.6, -b.h * 0.79 + 1.95, b.w * 1.24, b.h * 1.58);
        g.restore();
      }
    }
    if (map.coast) drawCoast(g, map, v, m, art, repeat, detailed, motion);
    if (map.waterways) paintBanks(g, map, v, m, repeat);
    if (map.blocks) drawDistricts(g, map, v, m, art, repeat, detailed, motion);
    else for (const r of map.roads) if (cover(r.bounds, v, 16)) paintRoad(g, r, earth, detailed);
    if (map.waterways) {
      if (detailed && !map.blocks) {
        paintLaneArt(g, map, v, m.lane);
        // Preserve junctions where a side street joins a sunken lane.
        for (const r of map.roads)
          if (cover(r.bounds, v, 14)) {
            path(g, r.points);
            g.strokeStyle = earth?.tile ? '#897357' : earth || '#897357';
            g.globalAlpha = 0.46;
            g.lineWidth = r.width * 0.54;
            g.stroke();
            g.globalAlpha = 1;
          }
      }
      for (const s of sites) {
        if (cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 120))
          paintRoad(g, { points: s.local, width: 4.5 }, earth, detailed);
      }
      g.strokeStyle = '#000';
      paintWater(g, map, v, detailed, art, m, motion, repeat);
      if (map.coast && !map.docks) {
        // Dissolve the end of each estuary into the moving surf.
        for (const w of map.waterways)
          for (const [x, y] of [w.points[0], w.points.at(-1)]) {
            const tide = H.shorelineY(map, x);
            if (Math.abs(y - tide) > 26 || !cover([x, y, x, y], v, 60)) continue;
            drawBankPatch(g, m.flow, x, tide - 3, w.width * 1.08, 19, 0.06, 0.87);
            drawBankPatch(g, m.foam, x, tide - 6, w.width * 0.93, 4, -0.12, 0.5);
          }
      }
    }
    if (!map.waterways) {
      for (const s of sites) {
        if (cover([s.x - s.radius, s.y - s.radius, s.x + s.radius, s.y + s.radius], v, 120))
          paintRoad(g, { points: s.local, width: 4.5 }, earth, detailed);
      }
    }
    g.strokeStyle = '#000';
    if (detailed) paintProps(g, layout, m.props, v);
    // Whole crowns and their shadows now sit above every field, bank, and
    // clearing ground pass. Only the outer map boundary clips artwork.
    // Stable sorting makes overlaps independent of field iteration order.
    crowns.sort((a, b) => a.y - b.y || a.x - b.x || a.r - b.r || a.n - b.n);
    for (const t of crowns) {
      if (map.camps?.some(c => Math.hypot(t.x - c.x, t.y - c.y) < 64 * c.size + t.r)) continue;
      if (map.coast && t.y < H.shorelineY(map, t.x) + Math.min(110, S * 0.074)) continue;
      if (!layout.treeClear(t.x, t.y, t.r)) continue;
      if (t.wood && clearings.any(t.x, t.y, 0, c => H.inside(c.points, t.x, t.y))) continue;
      sceneTree(g, art, t.x, t.y, t.r, t.n, motion);
    }
    shared?.flush();
    for (const s of visibleSites) {
      if (detailed) {
        for (const b of s.buildings) {
          if (!visibleLot(b, v)) continue;
          shared?.flush();
          const c = Math.cos(b.angle),
            si = Math.sin(b.angle),
            w = b.yardW / 2,
            h = b.yardH / 2;
          const at = (x, y) => [b.x + x * c - y * si, b.y + x * si + y * c];
          // Leave the entrance on the street side. Mix old stone enclosures,
          // rails and mature hedging along the back fences.
          const wall = b.role === 'church' || b.role === 'market';
          for (const points of [
            [at(-w, h), at(-w, -h), at(w, -h), at(w, h)],
            [at(-w, h), at(-2, h)],
            [at(2, h), at(w, h)]
          ])
            paintBoundary(g, { kind: wall ? 'stone' : 'fence', points }, art, v, true);
          if (wall) stonePiers(g, art, at, w, h, b.angle);
          if (b.role === 'garden' || b.role === 'cottage') {
            const rand = H.random(map.seed ^ Math.round(b.x * 594 + b.y * 13));
            for (let j = -w + 1; j < w; j += 1.8 + rand() * 1.9) {
              const [tx, ty] = at(j, -h + 0.22 + rand() * 0.75);
              const high = rand() > 0.78;
              paintTree(
                g,
                art,
                tx,
                ty,
                high ? 2.9 + rand() * 0.85 : 1.5 + rand() * 0.96,
                high ? Math.floor(rand() * 3) : 3 + Math.floor(rand() * 2)
              );
            }
            for (const side of [-1, 1]) {
              const start = rand() * (h * 0.5);
              for (let y = -h + 3 + start; y < h - 2; y += 2.1 + rand() * 3.7) {
                if (rand() < 0.28) continue;
                const [tx, ty] = at(side * (w - 1.06 - rand() * 0.78), y);
                paintTree(g, art, tx, ty, 1.04 + rand() * 0.75, 3 + Math.floor(rand() * 2));
              }
            }
          }
        }
      }
      for (const t of s.orchard)
        if (cover([t.x, t.y, t.x, t.y], v, t.r * 1.64 + 1)) sceneTree(g, art, t.x, t.y, t.r, 0, motion, true);
      for (const b of s.buildings) {
        if (!visibleLot(b, v)) continue;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.angle);
        if (shared) shared.roof(b.x, b.y, b.w, b.h, b.angle, b.roof);
        else if (art['normandy-village']) {
          g.drawImage(art['normandy-village'], ...roofFrames[b.roof], -b.w / 2, -b.h / 2, b.w, b.h);
        } else {
          g.fillStyle = b.roof === 'clay' ? '#9e6345' : '#596061';
          g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        }
        if (b.roof !== 'tin' && detailed) {
          const cx = -b.w * 0.23,
            cy = -b.h * 0.2;
          g.fillStyle = 'rgba(25,21,18,.35)';
          g.fillRect(cx + 0.5, cy + 0.5, 1.8, 1.8);
          g.fillStyle = '#aa9b80';
          g.fillRect(cx, cy, 1.4, 1.4);
          g.fillStyle = '#4b4434';
          g.fillRect(cx + 0.35, cy + 0.35, 0.7, 0.7);
        }
        if (b.role && art['normandy-details']) {
          const draw = (frame, x, y, w, h) =>
            g.drawImage(art['normandy-details'], ...detailFrames[frame], x, y, w, h);
          if (b.role === 'church') {
            g.fillStyle = 'rgba(27,28,25,.48)';
            g.fillRect(3, -2, 10, 10);
            draw('steeple', 0.5, -5, 10, 10);
          } else if (b.role === 'market') {
            draw('awning', -3.25, b.h / 2 - 1.2, 6.5, 3.3);
          } else if (detailed && b.roof === 'tin') draw('skylight', 0, -b.h * 0.3, 3, 2);
          else if (detailed) draw('hatch', 0.3, b.h * 0.12, 2.8, 2.5);
        }
        g.strokeStyle = 'rgba(227,207,170,.35)';
        g.lineWidth = 0.5;
        g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        g.restore();
      }
    }
    shared?.flush();
    for (const camp of map.camps || []) {
      if (!cover([camp.x, camp.y, camp.x, camp.y], v, camp.drive ? 325 : 90)) continue;
      if (motion)
        motion.trees = motion.trees.filter(
          t => Math.abs(t.x - camp.x) > 60 * camp.size || Math.abs(t.y - camp.y) > 60 * camp.size
        );
      drawCamp(g, camp, art, m, detailed);
    }
    g.restore();
    if (!view.terrainOnly) {
      if (map.options) seasonSurface(g, width, height, map.options.season, map.options.region);
      atmosphere(g, map, view);
      overlay(g, map, view);
    }
    return v;
  }
  // The DOM can reuse a bounded terrain raster during interaction while labels
  // are always drawn fresh in screen space.
  function overlay(g, map, view) {
    const S = map.size ?? H.SIZE;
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
      for (const spawn of map.spawns || []) {
        const [sx, sy] = pt(spawn.x, spawn.y);
        const allied = spawn.side === 'allies';
        g.fillStyle = allied ? '#284f69' : '#813e33';
        g.strokeStyle = '#f7e9c1';
        g.lineWidth = 1.5;
        const label = scale > 0.25 ? (allied ? 'Allied HQ' : 'Axis HQ') : 'HQ',
          w = scale > 0.25 ? 69 : 28;
        g.fillRect(sx - w / 2, sy - 10, w, 20);
        g.strokeRect(sx - w / 2, sy - 10, w, 20);
        g.font = 'bold 12px sans-serif';
        g.fillStyle = '#fff4d6';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(label, sx, sy);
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
  return Object.freeze({
    draw,
    overlay,
    seasonSurface,
    windSprites,
    atmosphere,
    createMotion,
    paintMotion,
    scenery,
    urbanBlock,
    channelShape,
    validSheet,
    sheetFrames,
    sheetSizes
  });
});
