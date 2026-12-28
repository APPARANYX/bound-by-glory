// Static pass only. World coordinates are in metres, +z north. None of these
// decorative variations enter BRAID's geometry, simulation clock or random stream.
(function () {
  'use strict';
  const tau = Math.PI * 2;
  const cache = new WeakMap();
  function random(seed) {
    let n = seed | 0;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) | 0;
      return (n >>> 0) / 4294967296;
    };
  }
  function context(w, h = w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }
  function wash(g, a, b, colors) {
    const grad = g.createLinearGradient(0, a, 0, b);
    colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
    return grad;
  }
  function dab(g, sprite, x, y, w, h = w) {
    g.drawImage(sprite, x - w / 2, y - h / 2, w, h);
  }
  function texture(g, tile, metres) {
    const p = g.createPattern(tile, 'repeat');
    const s = metres / tile.width;
    p.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
    return p;
  }
  function rect(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function stroke(g, path, color, width) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(path);
  }

  // Downsample each original atlas frame once. Lift the summer grass, cool
  // the shade under the trees, and leave sunlit leaves warm.
  function materials(art) {
    if (cache.has(art)) return cache.get(art);
    function sample(name, w, h, xywh, grade) {
      const g = context(w, h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(art[name], ...xywh, 0, 0, w, h);
      if (grade) {
        const buf = g.getImageData(0, 0, w, h);
        const a = buf.data;
        for (let i = 0; i < a.length; i += 4) {
          for (let c = 0; c < 3; c++) a[i + c] = a[i + c] * grade[c] + grade[c + 3];
        }
        g.putImageData(buf, 0, 0);
      }
      return g.canvas;
    }
    const grass = sample('normandy-grass', 768, 768, [0, 0, 1254, 1254], [1.51, 1.45, 1.37, -1, 4, 15]);
    const earth = sample('normandy-earth', 384, 384, [0, 0, 1254, 1254], [1.13, 1.1, 1.04, 6, 4, 0]);
    const wheat = sample('normandy-wheat', 512, 512, [0, 0, 1254, 1254], [0.64, 0.63, 0.59, 107, 95, 57]);
    const road = sample('normandy-earth', 384, 384, [0, 0, 1254, 1254], [1.29, 1.28, 1.21, 41, 41, 32]);
    const frames = [
      [0, 0, 414, 417],
      [418, 0, 411, 417],
      [840, 0, 414, 417],
      [0, 418, 414, 412],
      [418, 418, 418, 412],
      [842, 424, 412, 406],
      [0, 835, 415, 419],
      [432, 875, 380, 358]
    ];
    const sprites = frames.map((f, i) =>
      sample('terrain-normandy', 128, 128, f, i < 5 ? [1.12, 1.19, 1.1, -30, -14, 4] : null)
    );
    const woodland = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
      [2, 2]
    ].map(([x, y]) => sample('normandy-woodland', 54, 54, [x * 240 + 3, y * 240 + 3, 234, 234]));
    function stain(color) {
      const g = context(96);
      const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
      grad.addColorStop(0, color + 'ff');
      grad.addColorStop(0.5, color + 'cd');
      grad.addColorStop(1, color + '00');
      rect(g, 0, 0, 96, 96, grad);
      return g.canvas;
    }
    const shade = stain('#0c1714'),
      dust = stain('#ccb389');
    const shadows = sprites.slice(0, 3).map(s => {
      const g = context(96);
      g.drawImage(s, 0, 0, 96, 96);
      g.globalCompositeOperation = 'source-in';
      rect(g, 0, 0, 96, 96, '#0e181493');
      return g.canvas;
    });
    const data = {
      grass,
      earth,
      road,
      wheat,
      sprites,
      woodland,
      shade,
      shadows,
      dust,
      atlas: art['terrain-normandy']
    };
    cache.set(art, data);
    return data;
  }

  // Coherent patches of shade and dried grass at several scales. Cache only
  // the most recent meadow so editing a tree doesn't regenerate the grass.
  function meadow(g, m, mat) {
    const key = m.size + '/' + m.seed;
    if (key !== mat.key) {
      const rand = random(m.seed + 78413);
      // Small template previews should neither allocate a full-size ground
      // canvas nor evict the current map's cached background.
      const preview = g.canvas.width < 640;
      const n = Math.min(preview ? 320 : 1440, Math.ceil(m.size * 4));
      const ground = context(n);
      rect(ground, 0, 0, n, n, texture(ground, mat.grass, (92 * n) / m.size));
      for (const [span, opacity] of [
        [54, 0.46],
        [18, 0.34],
        [7, 0.25],
        [2, 0.16],
        [0.8, 0.12]
      ]) {
        const side = Math.max(3, Math.ceil(m.size / span));
        const layer = context(side),
          buf = layer.createImageData(side, side);
        const a = buf.data;
        for (let i = 0; i < a.length; i += 4) {
          const t = rand() * 2 - 1;
          a[i] = t > 0 ? 243 : 27;
          a[i + 1] = t > 0 ? 208 : 59;
          a[i + 2] = t > 0 ? 121 : 35;
          a[i + 3] = Math.abs(t) * 255 * opacity;
        }
        layer.putImageData(buf, 0, 0);
        ground.drawImage(layer.canvas, 0, 0, n, n);
      }
      if (preview) {
        g.drawImage(ground.canvas, 0, 0, m.size, m.size);
        return;
      }
      mat.base = ground.canvas;
      mat.key = key;
    }
    g.drawImage(mat.base, 0, 0, m.size, m.size);
  }

  function field(g, o, t, rand) {
    const crop = o.crop || ['wheat', 'plough', 'green', 'wheat'][Math.floor(rand() * 4)];
    const w = o.w,
      h = o.h,
      x = -w / 2,
      y = -h / 2;
    const soil = crop === 'plough',
      grass = crop === 'green';
    const tile = grass ? t.grass : soil ? t.earth : t.wheat;
    g.rotate((-(o.angle || 0) * Math.PI) / 180);
    const p = new Path2D();
    p.roundRect(x, y, w, h, Math.min(w / 5, h / 5, 2.8));
    stroke(g, p, '#6b51272b', 3.5);
    stroke(g, p, '#ecbb6e41', 1.7);

    rect(g, x, y, w, h, texture(g, tile, grass ? 70 : 45));
    if (grass) rect(g, x, y, w, h, '#31693466');
    if (soil) rect(g, x, y, w, h, '#6e39292b');
    const pitch = 0.98 + rand() * 0.47;
    const lanes = 6 + Math.floor(rand() * 6);
    const dark = grass ? '#20321b63' : soil ? '#351f1549' : '#81552248';
    for (let row = 0, cx = x + 1; cx < w / 2; row++, cx += pitch) {
      if (row % lanes === 0) {
        rect(g, cx, y, Math.min(pitch * lanes, w / 2 - cx), h, rand() < 0.5 ? '#ffdf7c0e' : '#371a0511');
        rect(g, cx, y, 0.35, h, dark);
        if (cx + pitch < w / 2) rect(g, cx + pitch, y, 0.35, h, dark);
      }
      const offset = rand() * 0.65;
      rect(g, cx, y + offset, pitch * (soil ? 0.31 : 0.24), h - 2 * offset, dark);
      rect(g, cx + 0.34, y + offset, 0.24, h - 2 * offset, '#ffecb13f');
    }
    const edge = Math.min(w / 5, h / 5, 3);
    g.strokeStyle = '#34240727';
    g.lineWidth = 0.56;
    g.strokeRect(x + edge, y + edge, w - 2 * edge, h - 2 * edge);
    g.strokeRect(x + edge + 0.9, y + edge + 0.9, w - 2 * edge - 1.8, h - 2 * edge - 1.8);
    rect(g, x, y, w, h, wash(g, y, -y, ['#29140525', '#f5d67709', '#61421415']));
  }

  // Paint all road beds together before the ruts, keeping junctions continuous.
  function roads(g, parts, t) {
    if (!parts.length) return;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const dirt = texture(g, t.road, 37);
    for (const part of parts) {
      const { o, x, y, dx, dy, length: L, rand } = part;
      const w = o.w;
      const p = new Path2D();
      p.moveTo(x, y);
      p.lineTo(x + dx, y + dy);
      stroke(g, p, '#5c402633', w + 2.6);
      stroke(g, p, '#cdb3817d', w + 1.1);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(dy, dx));
      g.globalAlpha = 0.46;
      for (let i = 0; i < L; i += 0.65 + rand() * 0.7) {
        const side = rand() > 0.5 ? 1 : -1;
        dab(g, t.dust, i, side * (w * 0.5 + rand() * 0.75), 1.6 + rand() * 3, 1.5 + rand() * 1.8);
      }
      g.restore();
      part.path = p;
    }
    for (const s of parts) stroke(g, s.path, dirt, s.o.w);
    for (const { o, x, y, dx, dy, length: L, rand } of parts) {
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(dy, dx));
      const w = o.w;
      const slip = rand() * tau;
      for (const side of [-1, 1]) {
        const p = new Path2D();
        const z = i => side * Math.min(1.25, w * 0.197) + 0.21 * Math.sin(i / 8 + slip);
        p.moveTo(0, z(0));
        for (let i = 2; i < L; i += 2) p.lineTo(i, z(i));
        p.lineTo(L, z(L));
        stroke(g, p, '#f7deb544', Math.min(w * 0.24, 1.3));
        stroke(g, p, '#78502b3e', 0.35);
        g.translate(0, 0.2);
        stroke(g, p, '#ffecbe4c', 0.17);
        g.translate(0, -0.2);
      }
      for (let i = 0; i < L; i += 0.4 + rand() * 0.5) {
        const a = (rand() - 0.5) * w;
        rect(g, i, a, 0.15 + rand() * 0.46, 0.14 + rand() * 0.18, rand() < 0.6 ? '#61433050' : '#fff5d466');
      }
      g.restore();
    }
    g.restore();
  }

  function barrier(g, s, t, village) {
    const { o, dx, dy, length: L, rand } = s;
    const w = o.w;
    if (L < 0.01) return;
    const wall = o.type === 'wall';
    const isHedge = o.type === 'hedge';
    const shift = wall ? 0.62 : isHedge ? 0.95 : 0.22;
    const p = new Path2D();
    p.moveTo(0, 0);
    p.lineTo(dx, dy);
    g.lineCap = wall ? 'butt' : 'round';
    g.save();
    g.translate(shift, shift * 1.4);
    stroke(g, p, '#121b1537', w + 1.2);
    stroke(g, p, '#141e1679', w + 0.25);
    g.restore();
    g.rotate(Math.atan2(dy, dx));
    if (isHedge) {
      rect(g, 0, -w * 0.46, L, w * 0.92, '#26331b');
      for (let i = 0; i <= L; i += Math.max(0.65, w * (0.35 + rand() * 0.27))) {
        const r = w * (1.04 + rand() * 0.57);
        dab(g, t.sprites[rand() < 0.5 ? 3 : 0], i, (rand() - 0.5) * 0.2 * w, r);
        dab(g, t.sprites[rand() < 0.5 ? 4 : 1], i + rand() * 0.45 * w, (rand() - 0.5) * 0.73 * w, r * 0.63);
      }
    } else if (wall) {
      const full = Math.max(2, 13 * w);
      rect(g, 0, -w * 0.5, L, w, '#514131');
      for (let i = 0; i < L; i += full) {
        const k = Math.min(full, L - i);
        g.drawImage(village, 21, 840, (1212 * k) / full, 82, i, -w * 0.53, k, w * 1.06);
      }
      rect(g, 0, -w * 0.5, L, 0.15, '#fff7d3a5');
      rect(g, 0, w * 0.35, L, 0.2, '#382a2299');
      for (let i = 0; i < L; i += 4.5 + rand() * 3) rect(g, i, -w * 0.5, 0.13, w, '#3f352680');
    } else {
      const count = Math.max(1, Math.round(L / (w * 1.68)));
      const step = L / count;
      rect(g, 0, -w * 0.5, L, w, '#49372b');
      for (let i = 0; i < count; i++) {
        g.drawImage(t.atlas, 859, 942, 349, 221, i * step, -w * 0.56, step + 0.1, w * 1.12);
      }
      rect(
        g,
        0,
        -w * 0.22,
        L,
        w * 0.44,
        wash(g, -w * 0.22, w * 0.22, ['#28140885', '#301a0f16', '#301a0f24'])
      );
    }
  }

  function house(g, o, t, rand, village) {
    const a = (-(o.angle || 0) * Math.PI) / 180,
      w = o.w,
      h = o.h,
      x = -w / 2,
      y = -h / 2;
    const roof = o.roof || ['clay', 'slate', 'clay', 'slate', 'tin'][Math.floor(rand() * 5)];
    const frame = { clay: [20, 23], slate: [644, 23], tin: [644, 425], broken: [20, 425] }[roof] || [20, 23];
    g.rotate(a);
    g.globalAlpha = 0.73;
    dab(g, t.dust, 0, 0, w + 14, h + 12);
    g.globalAlpha = 0.56;
    for (let i = 0; i < 9; i++) {
      dab(g, t.woodland[4], (rand() - 0.5) * (w + 5), (i % 2 ? y : -y) + rand() - 0.5, 2 + rand() * 3);
    }
    g.globalAlpha = 1;
    const dx = 2.6 * Math.cos(a) + 3.8 * Math.sin(a),
      dy = 3.8 * Math.cos(a) - 2.6 * Math.sin(a);
    g.fillStyle = '#0b14149c';
    // A single rectangle swept along the solar direction has a hexagonal shadow.
    const sx = dx < 0 ? x : -x,
      sy = dy < 0 ? y : -y;
    const shadow = new Path2D();
    shadow.moveTo(-sx, -sy);
    shadow.lineTo(sx, -sy);
    shadow.lineTo(sx + dx, -sy + dy);
    shadow.lineTo(sx + dx, sy + dy);
    shadow.lineTo(-sx + dx, sy + dy);
    shadow.lineTo(-sx, sy);
    shadow.closePath();
    stroke(g, shadow, '#0c151427', 1);
    g.fill(shadow);
    // The engine cuts a 3.4 m doorway on the front and back of each house.
    // Stone steps make those entrances legible when playing on foot.
    for (const sign of [-1, 1]) {
      g.save();
      g.scale(1, sign);
      rect(g, -1.78, -y, 3.56, 1.9, '#241f19bb');
      g.drawImage(village, 26, 842, 430, 77, -1.7, -y, 3.4, 1.68);
      rect(g, -1.7, -y + 0.8, 3.4, 0.13, '#463727dc');
      rect(g, -1.7, -y + 0.95, 3.4, 0.16, '#eddabcba');
      rect(g, -1.7, -y + 1.5, 3.4, 0.18, '#f7eacdc2');
      g.restore();
    }
    rect(g, x + dx * 0.13, y + dy * 0.13, w, h, '#c1ae90');
    rect(g, x - 0.35, y - 0.35, w + 0.7, h + 0.7, '#302720');
    g.drawImage(village, frame[0], frame[1], 588, 365, x, y, w, h);
    if (roof === 'clay') rect(g, x, y, w, h, '#ee6b292b');
    if (roof === 'slate') rect(g, x, y, w, h, '#5679973b');
    if (dy < 0) g.scale(1, -1);
    rect(g, x, y, w, -y, wash(g, y, 0, ['#fbe6b32b', '#fff0d95b']));
    rect(g, x, 0, w, -y, wash(g, 0, -y, ['#20161382', '#201b1d46']));
    rect(g, x, -0.19, w, 0.3, '#f2ddafbf');
    rect(g, x, 0.13, w, 0.2, '#241912a3');
    rect(g, x, y, w, 0.22, '#fff6de90');
    rect(g, x, -y - 0.22, w, 0.22, '#271914c9');
  }

  // On a persistent terrain canvas, clip to the changed objects and their
  // cast shadows. Comparing the unchanged prefix/suffix handles insertions,
  // undo and reordering without object IDs or a second full-size bitmap.
  const scenes = new WeakMap();
  function bounds(o, size) {
    const { x, z, x2 = x, z2 = z, w = 0, h = 0, r = 0 } = o;
    const pad = h ? Math.hypot(w, h) * 0.5 + 12 : r ? r * 2.6 + 2 : w * 1.5 + 6;
    return [
      Math.min(x, x2) - pad,
      size - Math.max(z, z2) - pad,
      Math.max(x, x2) + pad,
      size - Math.min(z, z2) + pad
    ];
  }
  function changedArea(prev, items, size) {
    if (!prev) return [0, 0, size, size];
    let i = 0,
      n = items.length,
      b = prev.length;
    while (i < n && i < b && items[i].key === prev[i].key) i++;
    while (n > i && b > i && items[n - 1].key === prev[b - 1].key) {
      n--;
      b--;
    }
    if (i === n && i === b) return null;
    let l = size,
      t = size,
      r = 0,
      d = 0;
    for (const { box } of [...items.slice(i, n), ...prev.slice(i, b)]) {
      l = Math.min(l, box[0]);
      t = Math.min(t, box[1]);
      r = Math.max(r, box[2]);
      d = Math.max(d, box[3]);
    }
    return [l, t, r, d];
  }

  // Use the same device-pixel tile boundaries for every paint, so clipping
  // antialiased lines never depends on the order of edits. No tile bitmaps.
  window.paintTerrain = function paintTerrain(g, m, art, incremental = false) {
    const objects = m.objects.filter(o => !['objective', 'us', 'ge'].includes(o.type));
    const { width, height } = g.canvas;
    if (!width || !height) {
      scenes.delete(g);
      return;
    }
    const matrix = g.getTransform(),
      scale = matrix.a;
    const { size, seed } = m;
    if (
      scale <= 0 ||
      Math.abs(width - size * scale) > 1 ||
      matrix.d !== scale ||
      matrix.b ||
      matrix.c ||
      matrix.e ||
      matrix.f
    ) {
      scenes.delete(g);
      paintRegion(g, m, art, objects);
      return;
    }
    const key = [size, seed, m.chapter, width, height, scale].join('/');
    const prior = incremental && scenes.get(g);
    const items = objects.map(o => ({ key: JSON.stringify(o), box: bounds(o, size) }));
    const dirty = changedArea(prior && prior.key === key && prior.items, items, size);
    if (!dirty) return;
    const step = Math.ceil(width / Math.max(1, Math.round(width / 510)));
    for (let y = 0; y < height; y += step)
      for (let x = 0; x < width; x += step) {
        const x1 = x / scale,
          y1 = y / scale,
          x2 = (x + step) / scale,
          y2 = (y + step) / scale;
        const intersects = ([l, t, r, b]) => l < x2 && t < y2 && r > x1 && b > y1;
        if (!intersects(dirty)) continue;
        g.save();
        g.resetTransform();
        const p = new Path2D();
        p.rect(x, y, step, step);
        g.clip(p);
        g.setTransform(matrix);
        paintRegion(
          g,
          m,
          art,
          objects.filter((_, i) => intersects(items[i].box))
        );
        g.restore();
      }
    if (incremental) scenes.set(g, { key, items });
    else scenes.delete(g);
  };

  function paintRegion(g, m, art, objects) {
    const t = materials(art);
    const village = art['normandy-village'];
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'low';
    meadow(g, m, t);
    const groups = Object.create(null);
    for (const o of objects) {
      const x = o.x,
        y = m.size - o.z,
        dx = (o.x2 ?? x) - x,
        dy = o.z - (o.z2 ?? o.z);
      const rand = random((m.seed * 337) ^ Math.imul((x * 64) | 0, 7139) ^ Math.imul((y * 64) | 0, 115429));
      (groups[o.type] ||= []).push({ o, x, y, dx, dy, length: Math.hypot(dx, dy), rand });
    }
    function draw(types, f) {
      for (const k of types)
        for (const part of groups[k] || []) {
          g.save();
          g.translate(part.x, part.y);
          f(part.o, part.rand, part);
          g.restore();
        }
    }
    draw(['field'], (o, r) => field(g, o, t, r));
    if (m.chapter === 1 || m.chapter === 2) RoadShore.draw(g, m, art);
    roads(g, groups.road || [], t);
    draw(['crater', 'foxhole'], (o, rand) => {
      const r = o.r;
      g.rotate(rand() * 0.66 - 0.33);
      g.globalAlpha = 0.53;
      dab(g, t.shade, 0, 0, r * 3.3);
      g.globalAlpha = 1;
      dab(g, t.sprites[o.type === 'crater' ? 6 : 7], 0, 0, r * 2.36);
    });
    draw(['trench', 'hedge', 'wall'], (o, r, p) => {
      if (!o.skin) return barrier(g, p, t, village);
      if (o.skin === 'tide') return;
      g.translate(p.dx / 2, p.dy / 2);
      g.rotate(Math.atan2(p.dy, p.dx) - (o.skin === 'craft' ? Math.PI / 2 : 0));
      if (o.skin === 'shingle' || o.skin === 'breach') {
        const w = o.w,
          l = p.length;
        if (o.skin === 'shingle') {
          rect(g, -l / 2, -0.6, l, 1.5, '#49312054');
          for (let i = 0; i < l * 11; i++) {
            const x = r() * l - l / 2,
              y = (r() - 0.5) * w * 1.45;
            g.fillStyle = ['#988569', '#af9d83', '#d2c1a0', '#594d3e', '#837b65'][Math.floor(r() * 5)];
            g.beginPath();
            g.ellipse(x, y, 0.18 + r() * 0.41, 0.13 + r() * 0.22, 0, 0, tau);
            g.fill();
          }
        } else {
          rect(g, -l / 2 + 1, 1 - w / 2, l, w, '#191b1cad');
          rect(g, -l / 2, -w / 2, l, w, '#696450');
          for (let x = -l / 2; x < l / 2; x += 3.6) {
            const k = Math.min(3.6, l / 2 - x);
            rect(g, x, -w / 2, k - 0.12, w - 0.18, r() > 0.6 ? '#aaa385' : '#969383');
            rect(g, x, -w / 2, k - 0.12, 0.22, '#eee3bf');
            rect(g, x + 0.2, -w / 2, 0.32, w - 0.2, '#65665b');
          }
          for (let j = 0; j < l * 6; j++)
            rect(g, (r() - 0.5) * l, (r() - 0.5) * w, 0.05 + r() * 0.22, 0.14, '#3328154a');
          const x = ((o.x < 230 ? 1 : -1) * l) / 2;
          for (let i = 0; i < 34; i++) {
            let u = x + (r() - 0.5) * 3.7,
              v = (r() - 0.5) * (w + 3);
            rect(g, u + 0.26, v + 0.24, 0.85, 0.58, '#31281e82');
            rect(g, u, v, 0.85, 0.58, r() < 0.5 ? '#777262' : '#b8a98d');
          }
        }
        return;
      }
      if (FieldArt.skins.includes(o.skin)) return FieldArt.base(g, { ...o, length: p.length }, art);
      RoadDefenses.base(
        g,
        {
          ...o,
          length: p.length,
          ...(o.skin === 'supplies' ? { w: p.length, h: o.w } : o.skin === 'craft' ? { h: p.length } : {})
        },
        art
      );
    });
    if (!globalThis.nativeNestArt)
      draw(['nest'], o => {
        g.rotate((o.angle * Math.PI) / 180);
        FieldArt.base(g, { ...o, skin: 'nest' }, art);
      });
    draw(['house'], (o, r) => {
      if (o.skin !== 'pillbox') return house(g, o, t, r, village);
      g.rotate((-o.angle * Math.PI) / 180);
      RoadDefenses.base(g, o, art);
      RoadDefenses.roof(g, o, art);
    });
    draw(['tree'], (o, rand, p) => {
      const r = o.r;
      const k = rand();
      p.kind = k < 0.56 ? 0 : k < 0.83 ? 1 : 2;
      g.globalAlpha = 0.76;
      dab(g, t.shade, r * 0.42, r * 0.57, r * 3.6);
      dab(g, t.shade, 0, 0, r * 2.7);
      for (let i = 0; i < 3; i++) {
        const a = rand() * tau;
        dab(
          g,
          t.woodland[Math.floor(rand() * 5)],
          Math.cos(a) * r * 0.9,
          Math.sin(a) * r * 0.9,
          r * (0.32 + rand() * 0.57)
        );
      }
      g.globalAlpha = 1;
      dab(g, t.shadows[p.kind], r * 0.62, r * 0.77, r * 2.13);
    });
    draw(['tree'], (o, rand, p) => {
      g.rotate((rand() - 0.5) * 1.54);
      const d = o.r * 2.1;
      dab(g, t.sprites[p.kind], 0, 0, d, d * (0.9 + rand() * 0.2));
    });
    g.restore();
  }
  // Palette samples are made by the map painter itself. Keep them tightly
  // framed and free of UI graphics so they read well on phone displays.
  window.paintSwatch = function paintSwatch(canvas, type, art) {
    const g = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    if (type === 'nest') {
      g.save();
      g.fillStyle = '#7e7c54';
      g.fillRect(0, 0, w, h);
      g.translate(w * 0.49, h * 0.38);
      g.scale(h / 6, h / 6);
      g.rotate(0.32);
      const nest = { skin: 'nest', x: 0, z: 0, side: 1, angle: 0 };
      FieldArt.base(g, nest, art);
      FieldArt.gun(g, nest, art);
      g.restore();
      return;
    }
    const line = { x: -2, z: 8, x2: 32, z2: 22 };
    const sample = {
      house: { w: 19, h: 11, roof: 'clay', angle: 18 },
      field: { w: 31, h: 25, crop: 'wheat', angle: -26, x: 11 },
      road: { ...line, w: 8.1 },
      hedge: { ...line, w: 4.8 },
      trench: { ...line, w: 7.4 },
      wall: { ...line, w: 3.8 },
      crater: { r: 7.4 },
      foxhole: { r: 7.2 },
      tree: { r: 8.1, x: 13, z: 16 }
    }[type];
    const objects = [{ type, x: 15, z: 15, ...sample }];
    if (type === 'tree') objects.unshift({ type, x: 22, z: 11, r: 4.5 }, { type, x: 6, z: 10, r: 4.1 });
    g.save();
    const scale = Math.max(w, h) / 30;
    g.translate((w - 30 * scale) / 2, (h - 30 * scale) / 2);
    g.scale(scale, scale);
    const mat = materials(art);
    const { base, key } = mat;
    paintRegion(g, { seed: 107, size: 30 }, art, objects);
    mat.base = base;
    mat.key = key;
    g.restore();
  };
})();
