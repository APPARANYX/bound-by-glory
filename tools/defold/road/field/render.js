// Runs inside the exported Defold worker factory. A battle gets one sheet,
// requested by the paint worker only. The host waits for Image.onload before
// returning any ground tiles and the engine's normal roof fade handles cover.
const beachArt = {
  // The editor's fields replace the random plots, including when left empty.
  // Keep the texture and furrows in each field's own frame across tile edges.
  paintFields(g, xy, scale, region, plots, groundPattern, ground, wheat) {
    const textures = {};
    for (const f of plots) {
      const angle = (f.angle * Math.PI) / 180,
        c = Math.cos(angle),
        s = Math.sin(angle),
        hw = f.w / 2,
        hd = f.h / 2,
        rx = Math.abs(c) * hw + Math.abs(s) * hd,
        rz = Math.abs(s) * hw + Math.abs(c) * hd;
      if (f.x + rx < region.x0 || f.x - rx > region.x1 || f.z + rz < region.z0 || f.z - rz > region.z1)
        continue;
      const crop = gameView.variant('field', f.crop),
        grass = crop === 'green',
        soil = crop === 'plough',
        [x, y] = xy(f.x, f.z);
      if (!(crop in textures)) {
        const sheet = grass ? ground && ground.grass : soil ? ground && ground.earth : wheat;
        textures[crop] = sheet && groundPattern(g, sheet, [0, 0], (grass ? 28 : 12) * scale, 0);
      }
      g.save();
      g.translate(x, y);
      g.rotate(-angle);
      g.fillStyle = textures[crop] || (grass ? '#63874a' : soil ? '#896347' : '#d3ad58');
      g.fillRect(-hw * scale, -hd * scale, f.w * scale, f.h * scale);
      g.scale(scale, scale);
      g.fillStyle = grass ? '#31693466' : soil ? '#6e392944' : '#f5c26833';
      g.fillRect(-hw, -hd, f.w, f.h);
      // Only visit the rows crossing this tile. Keep paired tractor tracks
      // visible at a distance and bring out individual rows up close.
      const left = (c > 0 ? region.x0 : region.x1) - f.x,
        bottom = (s > 0 ? region.z0 : region.z1) - f.z,
        low = left * c + bottom * s,
        high = low + Math.abs(c) * (region.x1 - region.x0) + Math.abs(s) * (region.z1 - region.z0);
      g.fillStyle = grass ? '#20321b61' : soil ? '#351f1559' : '#81552254';
      for (let i = Math.max(0, Math.floor((low + hw - 1) / 1.2)); i * 1.2 <= f.w - 1.3; i++) {
        const u = 0.8 + i * 1.2 - hw;
        if (u > high) break;
        if (i % 8 < 2) g.fillRect(u, -hd + 0.5, 0.44, f.h - 1);
        else if (scale >= 3) g.fillRect(u, -hd + 0.5, 0.18, f.h - 1);
      }
      g.restore();
    }
  },

  // Same three tall tree stamps as fieldworks/breakable.cjs (atlas columns
  // 2, 3, 4). Choose by terrain index once, even when the tile painter skips
  // the retained tree. Neither the physics radius nor the trunk moves.
  crowns: new WeakMap(),
  indexTrees(features) {
    const names = ['spruce', 'ash', 'oak'];
    features.forEach((f, i) => {
      if (f.canopy) this.crowns.set(f, gameView.variant('tree', names[i % names.length]));
    });
  },
  init(raw, opts) {
    const map = opts.missionMap;
    map.scenery = { missionFields: map.fields, smoke: [], litter: [] };
    if (raw.chapter === 1) map.scenery.pollen = opts.beachPollen === true;
    if (opts.__paint && (raw.chapter === 1 || raw.chapter === 2)) {
      this.sheet = new Image();
      this.sheet.src = 'sprites/terrain/shore-' + raw.chapter + '.webp';
      this.span = map.size;
    }
  },
  ground(g, xy, L) {
    const pic = this.sheet;
    if (!pic || !pic.naturalWidth) return;
    const [x, y] = xy(0, this.span);
    const span = this.span * L;
    if (y > g.canvas.height || y + (span * pic.height) / pic.width < 0) return;
    g.drawImage(pic, x, y, span, (span * pic.height) / pic.width);
  },
  roof(g, room, L) {
    if (!room.pillbox || room.collapsed) return false;
    g.save();
    g.scale(L, L);
    globalThis.RoadDefenses.roof(g, {
      skin: 'pillbox',
      x: room.x,
      z: room.z,
      w: 2 * room.hw,
      h: 2 * room.hd
    });
    g.restore();
    return true;
  },
  // Bake a handful of chipped stones once in the tile painter. The lowest
  // of the tilted faces defines the surface, including a broken top plane.
  stones() {
    let seed = 8491;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    return Array.from({ length: 20 }, () => {
      const c = document.createElement('canvas');
      const n = 72;
      c.width = c.height = n;
      const g = c.getContext('2d'),
        img = g.createImageData(n, n);
      const height = new Float32Array(n * n);
      const planes = [[rand() * 0.55 - 0.275, rand() * 0.55 - 0.275, 8 + rand() * 7]];
      const tone = 99 + rand() * 69,
        warmth = rand() * 15,
        tilt = rand() * 6;
      for (let j = 0; j < 9; j++) {
        const a = tilt + ((j + rand() * 0.65) * 2 * Math.PI) / 9;
        const slope = 0.65 + rand();
        planes.push([Math.cos(a) * slope, Math.sin(a) * slope, (18 + rand() * 9) * slope]);
      }
      for (let y = 1; y < n - 1; y++)
        for (let x = 1; x < n - 1; x++) {
          let h = 100;
          for (const [u, v, d] of planes) h = Math.min(h, d + u * (x - 32) + v * (y - 31));
          height[y * n + x] = Math.max(
            0,
            h + 0.58 * Math.sin(x * 0.66 + Math.sin(y * 0.57) * 2 + tilt) + rand() * 1.35 - 0.84
          );
        }
      for (let i = n + 1; i < n * (n - 1); i++) {
        const h = height[i],
          k = 4 * i;
        if (!h) {
          // Soften the shadow under the lip and trail it down the slope.
          let a = 0;
          for (let j = 1; j <= 7; j++) if (height[i - j * (n + 1)] > 0) a += 21;
          img.data.set([32, 24, 18, a], k);
          continue;
        }
        const dx = height[i + 1] - height[i - 1],
          dy = height[i + n] - height[i - n];
        const light = (2.1 + dx * 0.78 + dy) / Math.hypot(2, dx, dy);
        const value =
          (tone + rand() * 22 - 11) *
          (0.43 + 0.63 * Math.max(-0.32, light)) *
          (0.72 + 0.28 * Math.min(1, h / 6));
        img.data.set([value + warmth, value - 1, value - warmth - 6, 255], k);
      }
      g.putImageData(img, 0, 0);
      return c;
    });
  },
  // Follow the authored shingle, from scattered chips to overlapping slabs.
  shingle(g, len, depth, rnd) {
    const stones = (this.rockStamps ||= this.stones());
    const phase = rnd() * 6;
    for (const [density, size, spread] of [
      [54, 0.32, 1.65],
      [19, 0.66, 1.08],
      [5.5, 1.14, 0.7]
    ]) {
      const count = Math.ceil(len * density);
      for (let i = 0; i < count; i++) {
        const x = len * ((i + rnd()) / count - 0.5);
        const y = depth * ((rnd() - 0.5) * spread + 0.12 * Math.sin(phase + x * 1.9));
        const w = size * (0.44 + rnd() * 0.8),
          h = w * (0.55 + rnd() * 0.55);
        const stone = stones[Math.floor(rnd() * stones.length)];
        g.save();
        g.translate(x, y);
        g.rotate(rnd() * 1.15 - 0.575);
        g.drawImage(stone, -w * 0.45, -h * 0.43, w, h);
        g.restore();
      }
    }
  },
  water(raw, water) {
    if (raw.chapter !== 1) return water;
    const surf = raw.objects.filter(o => o.skin === 'tide').map(o => [o.x, o.z, o.x2, o.z2]);
    if (!surf.length) return water;
    // The beach is inside the map. It replaces the menu's off-map shore.
    return { rings: water?.rings || [], ropes: water?.ropes || [], rain: water?.rain, surf, size: raw.size };
  },
  local(g, f, xy, L) {
    // House geometry is generated floor, building, wall pieces. The
    // concrete floor shows through the detached roof when a soldier enters.
    if (f.concrete && f.type !== 'floor') return true;
    const skin = gameView.variant('works', f.concrete ? 'pillbox' : f.works);
    if (!skin || f.type === 'breach') return false;
    if (skin === 'tide') return true;
    const [sx, sy] = xy(f.x, f.z),
      angle = f.a || 0,
      len = 2 * f.hw,
      depth = 2 * f.hd;
    const obj = {
      skin,
      x: f.x - f.hw * Math.cos(angle),
      z: f.z - f.hw * Math.sin(angle),
      length: len,
      w: depth
    };
    if (skin === 'pillbox') Object.assign(obj, { x: f.x, z: f.z, w: len, h: depth });
    if (skin === 'craft') obj.h = len;
    if (skin === 'supplies') Object.assign(obj, { w: len, h: depth });
    g.save();
    g.translate(sx, sy);
    g.scale(L, L);
    g.rotate(-angle - (skin === 'craft' ? Math.PI / 2 : 0));
    if (skin === 'shingle' || skin === 'breach') {
      let seed = Math.imul(Math.round(obj.x * 33), 38689) ^ Math.imul(Math.round(obj.z * 151), 7919);
      const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      if (skin === 'shingle') {
        this.shingle(g, len, depth, rnd);
      } else {
        g.fillStyle = '#191b1cad';
        g.fillRect(-f.hw + 0.85, 1 - f.hd, len, depth);
        g.fillStyle = '#696450';
        g.fillRect(-f.hw, -f.hd, len, depth);
        for (let x = -f.hw; x < f.hw; x += 3.6) {
          const w = Math.min(f.hw - x, 3.6);
          g.fillStyle = rnd() > 0.6 ? '#aaa385' : '#969383';
          g.fillRect(x, -f.hd, w - 0.12, depth - 0.15);
          g.fillStyle = '#eee3bf';
          g.fillRect(x, -f.hd, w - 0.1, 0.22);
        }
        const end = (obj.x < 230 ? 1 : -1) * f.hw;
        for (let k = 0; k < 34; k++) {
          const x = end + (rnd() - 0.5) * 3.7,
            y = (rnd() - 0.5) * (depth + 3);
          g.fillStyle = '#31281e82';
          g.fillRect(x + 0.26, y + 0.24, 0.85, 0.58);
          g.fillStyle = rnd() < 0.5 ? '#777262' : '#b8a98d';
          g.fillRect(x, y, 0.85, 0.58);
        }
      }
    } else if (['sandbags', 'teeth', 'logs', 'stakes', 'gate'].includes(skin)) {
      globalThis.FieldArt.base(g, obj, {});
    } else {
      globalThis.RoadDefenses.base(g, obj, {});
    }
    g.restore();
    return true;
  }
};
