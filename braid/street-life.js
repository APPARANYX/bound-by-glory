// Local scenery only. No actors, battle RNG, collision changes or wall clock.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BraidStreetLife = factory;
})(globalThis, function streetLife(climate) {
  'use strict';
  const { season, weather, light } = climate.options;
  const cold = season === 'winter' || weather === 'snow';
  const wet = weather === 'rain' || weather === 'storm';
  const evening = light === 'dusk' || light === 'night';
  const { sin, cos, PI } = Math;
  const layouts = new WeakMap();
  const frames = [
    [5, 76, 304, 193],
    [322, 12, 297, 297],
    [651, 56, 269, 233],
    [943, 0, 310, 311],
    [9, 331, 292, 284],
    [311, 378, 326, 181],
    [638, 354, 290, 265],
    [937, 345, 316, 247],
    [0, 639, 312, 288],
    [334, 644, 277, 288],
    [633, 634, 293, 296],
    [944, 635, 303, 290],
    [0, 942, 306, 310],
    [324, 981, 286, 252],
    [643, 951, 270, 300],
    [945, 944, 304, 303]
  ];
  let request, sheet;
  function prepare() {
    if (request) return;
    request = new Image();
    request.onload = function () {
      if (request.naturalWidth === 1254 && request.naturalHeight === 1254) sheet = request;
    };
    request.src = 'sprites/terrain/normandy-life.webp?v=1';
  }

  function plan(map) {
    if (layouts.has(map)) return layouts.get(map);
    const props = [],
      cells = new Map();
    const key = (x, z) => Math.floor(x / 8) * 1024 + Math.floor(z / 8);
    function keep(x, z, r) {
      const k = key(x, z);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ x, z, r });
    }
    // Leave both sides of every doorway and the mapped alleyways clear.
    for (const b of map.features)
      if (b.type === 'building') {
        for (const d of b.doors) {
          keep(d.x, d.z, 1.85);
          keep(d.ox, d.oz, 1.35);
        }
      }
    for (const block of map.scenery.blocks || [])
      for (const { from, to } of block.lanes) {
        const dx = to[0] - from[0],
          dz = to[1] - from[1],
          steps = Math.ceil(Math.hypot(dx, dz));
        for (let i = 0; i <= steps; i++) keep(from[0] + (dx * i) / steps, from[1] + (dz * i) / steps, 1.5);
      }
    // The movement road grid is coarse. Check actual kerb positions instead.
    function inStreet(x, z, radius) {
      for (const road of map.roads) {
        for (let i = 1; i < road.pts.length; i++) {
          const [ax, az] = road.pts[i - 1];
          const dx = road.pts[i][0] - ax;
          const dz = road.pts[i][1] - az;
          const q = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
          const t = Math.max(0, Math.min(1, q));
          if (Math.hypot(x - ax - t * dx, z - az - t * dz) < road.w / 2 + radius) return true;
        }
      }
      return false;
    }
    function place(id, x, z, w, a, phase) {
      // Store delicate goods under cover in winter and during storms.
      if (cold || weather === 'storm') {
        if (id === 0 || id === 1) return;
        if (id === 4 || id === 12) id = 7;
        if (id === 2 || id === 3 || id === 8) id = 10;
      }
      const r = w * 0.5;
      if (['bench', 'seat', 'flowers', 'bollard'].includes(id) && inStreet(x, z, r)) return;
      if (!map.free(x, z, r + 0.07) || map.buildingAtPoint(x, z)) return;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const near = cells.get(key(x + 8 * i, z + 8 * j));
          if (near && near.some(p => Math.hypot(x - p.x, z - p.z) < r + p.r + 0.08)) return;
        }
      keep(x, z, r);
      props.push({ id, x, z, w, a, phase });
    }
    for (const l of map.scenery.landmarks || [])
      if (l.name === 'MARCHÉ') {
        for (const sign of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            place(
              [2, 3, 12, 14, 2, 3][k + (sign > 0 ? 3 : 0)],
              l.x + (k - 1) * 1.45,
              l.z + sign * 4.1,
              1.06,
              0,
              k
            );
          }
          place(8, l.x + sign * 6, l.z + sign * 2, 2.25, sign * 0.38, 1);
          place(10, l.x + sign * 6.8, l.z - sign * 1.1, 1.6, 0, 2);
          place(12, l.x + sign * 5.1, l.z - sign * 2.3, 1.3, 0, 2);
        }
      }
    for (const b of map.features) {
      if (b.type !== 'building' || b.roofSkin === 16) continue;
      const a = b.a || 0,
        side = b.shopSide || 1,
        phase = b.x * 1.37 + b.z * 4.13;
      const pick = Math.floor((sin(phase) + 1) * 5000);
      const edge = b.hw - 1.52;
      function put(id, dx, off, w, turn = 0) {
        const dz = -side * Math.sign(off) * (b.hd + Math.abs(off));
        place(id, b.x + dx * cos(a) - dz * sin(a), b.z + dx * sin(a) + dz * cos(a), w, a + turn, phase + dx);
      }
      if (b.ruin) {
        put(11, edge, 1.43, 0.91, 0.36);
        if (pick % 2) put(13, -edge, 1.7, 1.16, -0.15);
        continue;
      }
      if (b.shop) {
        if (b.shop.startsWith('CAFÉ')) {
          for (const sign of [-1, 1]) {
            put(0, sign * 3.25, 1.9, 1.84, sign * 0.14);
            put(cold || wet ? 0 : 1, sign * 5.65, 2, 2.16);
          }
        } else {
          const goods = {
            BOULANGERIE: 3,
            'ÉPICERIE': 2,
            FLEURISTE: 12,
            LIBRAIRIE: 11,
            POSTES: 11,
            BOUCHERIE: 10,
            PHARMACIE: 4,
            TABAC: 11
          };
          const id = b.shop.startsWith('HÔTEL') ? 13 : (goods[b.shop] ?? 4);
          for (let i = 0; i < 2; i++) put(id, 2.94 + i * 1.38, 1.35, 1.13, i * 0.11);
          put(pick % 2 ? 5 : 12, -edge, 1.65, 1.68, -0.06);
        }
        put('lamp', -b.hw + 0.81, 1.05, 0.38);
      } else if (b.district === 'industrial' || b.blockRoof >= 2) {
        put(9, edge, 1.86, 1.84);
        put(10, -edge, 2.02, 2.13, 0.06);
        put(10, edge, -2, 2.11, -0.14);
      } else {
        put(cold ? 7 : [4, 5, 14, 4][pick % 4], edge, 1.59, 1.47, 0.08);
        if (pick % 3) put(pick % 2 ? 14 : 5, -edge, 1.57, 1.55);
        if (!wet && !cold && pick % 3 !== 0) {
          put('line', -edge + 1, -2.64, 3.68);
          put(6, edge, -1.54, 1.32, 0.34);
        } else put(7, -edge, -1.6, 1.6);
        if (!cold && pick % 2) put(15, edge, -4, 2.44);
        if (pick % 3 === 0) put('lamp', -edge, 1.07, 0.42);
      }
      if (pick % 4 === 0) put(11, edge - 1, 2.93, 0.75, phase);
    }
    // Add furniture after the original placements so they retain priority.
    for (const b of map.features) {
      if (b.frontage && b.hw >= 2.5) {
        const k = Math.floor(b.x * 7 + b.z);
        if (k % 4 !== 0) continue;
        const a = b.a || 0;
        const x = b.x + 1.55 * sin(a);
        const z = b.z - 1.55 * cos(a);
        place(k % 8 ? 'bench' : 'seat', x, z, 1.95, a, k);
        if (!cold) place('flowers', x + 1.62 * cos(a), z + 1.62 * sin(a), 0.83, a, k);
        continue;
      }
      if (b.type !== 'building' || b.ruin || b.district === 'industrial') continue;
      const a = b.a || 0;
      const side = b.shopSide || 1;
      const k = Math.floor(b.x * 17 + b.z * 5);
      const turn = a + (side < 0 ? PI : 0);
      function curb(id, u, v, width) {
        const dz = -side * (b.hd + v);
        place(id, b.x + u * cos(a) - dz * sin(a), b.z + u * sin(a) + dz * cos(a), width, turn, k);
      }
      const edge = b.hw - 1.4;
      if (k % 3 !== 0) curb(k % 2 ? 'bench' : 'seat', -edge, 1.86, 1.95);
      if (!cold && k % 2 === 0) curb('flowers', -edge + 1.62, 1.76, 0.81);
      if (b.shop || b.district === 'civic') {
        for (const sign of [-1, 1]) curb('bollard', sign * (b.hw - 0.5), 2.42, 0.48);
        if (!climate.cityArt) curb('grille', edge, 3.23, 0.74);
      }
    }
    layouts.set(map, props);
    return props;
  }

  function washing(g, t) {
    g.strokeStyle = '#352f23';
    g.lineWidth = 0.036;
    g.beginPath();
    g.moveTo(-1.76, 0);
    g.quadraticCurveTo(0, 0.24, 1.76, 0);
    g.stroke();
    for (const x of [-1.76, 1.76]) {
      g.fillStyle = '#59412c';
      g.fillRect(x - 0.065, -0.07, 0.13, 0.14);
    }
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.65,
        h = i % 2 ? 0.48 : 0.84;
      g.save();
      g.translate(x, 0.115 - 0.05 * x * x);
      g.transform(1, 0, 0.19 * sin(t * 2.4 + i), 0.87 + 0.12 * sin(t * 3.5 + i), 0, 0);
      g.fillStyle = '#251c1640';
      g.fillRect(-0.14, 0.19, 0.58, h);
      g.fillStyle = ['#eeead9', '#909faf', '#c6c3b4', '#b47665', '#fff4dc'][i];
      g.fillRect(-0.29, 0, 0.58, h);
      g.fillStyle = '#4a41372e';
      for (const a of [-0.18, 0.05, 0.2]) g.fillRect(a, 0, 0.038, h);
      g.fillRect(-0.29, h - 0.07, 0.58, 0.024);
      g.restore();
    }
  }

  function paint(g, xy, view, map, time) {
    const s = view.ppm,
      scene = map.scenery;
    if (!scene || !(scene.city || scene.urban || scene.port) || s < (climate.mobile ? 10 : 5)) return;
    prepare();
    if (!sheet) return;
    const t = climate.still ? 0 : time;
    for (const p of plan(map)) {
      if (
        p.x < view.x0 - 4 ||
        p.x > view.x0 + view.w / s + 4 ||
        p.z > view.z1 + 4 ||
        p.z < view.z1 - view.h / s - 4
      )
        continue;
      if (p.w * s < 9 && p.id !== 'lamp') continue;
      const [x, y] = xy(p.x, p.z);
      g.save();
      g.translate(x, y);
      g.scale(s, s);
      if (climate.shadowArt && climate.gardensReady() && typeof p.id === 'string') {
        const bench = p.id === 'bench' || p.id === 'seat';
        const length =
          p.id === 'lamp' ? 1.7 : bench ? 0.42 : p.id === 'bollard' ? 0.5 : p.id === 'flowers' ? 0.22 : 0;
        if (length) {
          const [dx, dy] = climate.cast;
          g.save();
          g.strokeStyle = '#13160f57';
          g.lineCap = 'round';
          g.lineWidth = p.id === 'lamp' ? 0.095 : bench ? 0.58 : p.w * 0.76;
          g.beginPath();
          if (bench) {
            g.translate(dx * length, dy * length);
            g.rotate(-p.a);
            g.moveTo(-0.72, 0);
            g.lineTo(0.72, 0);
          } else {
            g.moveTo(0, 0);
            g.lineTo(dx * length, dy * length);
          }
          g.stroke();
          g.restore();
        }
      }
      g.rotate(-p.a);
      if (p.id === 'line') washing(g, t + p.phase);
      else if (p.id === 'lamp') {
        if (evening) {
          const glow = g.createRadialGradient(0, 0, 0, 0, 0, 3.7);
          glow.addColorStop(0, '#ffda86de');
          glow.addColorStop(1, '#ffa83700');
          g.fillStyle = glow;
          g.fillRect(-3.7, -3.7, 7.4, 7.4);
        }
        if (climate.garden && climate.garden(g, 'lamp', -0.27, -0.27, 0.54, 0.54)) {
          g.restore();
          continue;
        }
        g.fillStyle = '#26241f';
        g.fillRect(-0.17, -0.17, 0.34, 0.34);
        g.fillStyle = evening ? '#fff2c0' : '#887963';
        g.fillRect(-0.11, -0.11, 0.22, 0.22);
      } else if (typeof p.id === 'string') {
        if (climate.garden) {
          const h = p.id === 'bench' || p.id === 'seat' ? p.w * 0.42 : p.w;
          climate.garden(g, p.id, -p.w / 2, -h / 2, p.w, h);
        }
      } else {
        const f = frames[p.id],
          w = p.w,
          h = (w * f[3]) / f[2];
        if (p.id === 11 && !wet && !cold) g.rotate(0.09 * sin(t * 1.8 + p.phase));
        g.fillStyle = '#1c171541';
        g.beginPath();
        g.ellipse(w * 0.065, h * 0.1, 0.47 * w, 0.41 * h, 0, 0, 2 * PI);
        g.fill();
        g.drawImage(sheet, ...f, -w / 2, -h / 2, w, h);
        if (p.id === 0 && !wet) {
          g.lineWidth = 0.027;
          for (let j = 0; j < 3; j++) {
            const u = (t * 0.54 + j / 3) % 1;
            g.strokeStyle = 'rgba(255,250,226,' + 0.58 * (1 - u) + ')';
            g.beginPath();
            g.arc(0.16 + u * 0.2, -0.3 * u, 0.04 + u * 0.1, u * 4, u * 4 + PI);
            g.stroke();
          }
        }
      }
      g.restore();
    }
  }
  return { paint, plan, ready: () => !!sheet };
});
