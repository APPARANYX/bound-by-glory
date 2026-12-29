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
      const grass = f.crop === 'green',
        soil = f.crop === 'plough',
        [x, y] = xy(f.x, f.z);
      if (!(f.crop in textures)) {
        const sheet = grass ? ground && ground.grass : soil ? ground && ground.earth : wheat;
        textures[f.crop] = sheet && groundPattern(g, sheet, [0, 0], (grass ? 28 : 12) * scale, 0);
      }
      g.save();
      g.translate(x, y);
      g.rotate(-angle);
      g.fillStyle = textures[f.crop] || (grass ? '#63874a' : soil ? '#896347' : '#d3ad58');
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
      if (f.canopy) this.crowns.set(f, names[i % names.length]);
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
  local(g, f, xy, L) {
    // House geometry is generated floor, building, wall pieces. The
    // concrete floor shows through the detached roof when a soldier enters.
    if (f.concrete && f.type !== 'floor') return true;
    const skin = f.concrete ? 'pillbox' : f.works;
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
        g.fillStyle = '#4b342958';
        g.fillRect(-f.hw, -0.35, len, 1.1);
        for (let i = 0; i < len * 10; i++) {
          const x = rnd() * len - f.hw,
            y = depth * (rnd() - 0.5) * 1.45;
          g.fillStyle = ['#988569', '#af9d83', '#d2c1a0', '#594d3e', '#837b65'][Math.floor(rnd() * 5)];
          g.beginPath();
          g.ellipse(x, y, 0.18 + rnd() * 0.41, 0.13 + rnd() * 0.22, 0, 0, 2 * Math.PI);
          g.fill();
        }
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
