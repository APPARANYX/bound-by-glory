// Optional Normandy environment. Coordinates are metres and time is the Lab's presentation clock.
(function (root) {
  'use strict';
  const choices = {
    season: ['summer', 'spring', 'autumn', 'winter'],
    light: ['noon', 'dawn', 'sunset', 'dusk', 'night'],
    weather: ['clear', 'overcast', 'mist', 'rain', 'storm', 'snow'],
    water: ['inland', 'river', 'ocean']
  };
  const query = new URLSearchParams(location.search);
  const enabled = query.get('terrainArt') === 'normandy';
  const options = {};
  for (const [key, values] of Object.entries(choices)) {
    const value = query.get(key);
    options[key] = enabled && values.includes(value) ? value : values[0];
  }
  const { season, light, weather, water } = options;
  const winter = season === 'winter';
  const autumn = season === 'autumn';
  const spring = season === 'spring';
  const wet = weather === 'rain' || weather === 'storm';
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { sin, cos, PI } = Math;
  function random(i) {
    const n = sin(i * 78.233 + 4.35) * 43758.5453;
    return n - Math.floor(n);
  }
  function surface(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  // Regrade source pixels just once, preserving the sprite alpha and the detail in the shadows.
  function foliage(image, tree, roof) {
    if (roof && !winter) return image;
    if (!tree && !roof && water !== 'inland') textures[4] = image;
    if (season === 'summer') return image;
    const w = image.naturalWidth, h = roof ? 800 : tree ? 830 : image.naturalHeight;
    const c = surface(w, image.naturalHeight), g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    const frame = g.getImageData(0, 0, w, h), p = frame.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (tree && y >= 417 && x >= 836) continue; // rubble
        const i = (y * w + x) * 4;
        if (!p[i + 3]) continue;
        const v = p[i] * 0.33 + p[i + 1] * 0.56 + p[i + 2] * 0.11;
        if (winter) {
          const frost = tree || roof ? Math.max(0, Math.min(1, (v - 54) / 53)) : 0.7;
          const l = v * 0.78 + frost * (roof ? 128 : tree ? 106 : 153);
          p[i] = l * 0.92;
          p[i + 1] = l * 0.98;
          p[i + 2] = l * 1.06;
        } else if (autumn) {
          if (tree && x > 836) continue; // evergreen
          const red = tree && x < 415;
          p[i] = v * (red ? 1.65 : 1.31);
          p[i + 1] = v * (red ? 0.69 : 0.96);
          p[i + 2] = v * (tree ? 0.32 : 0.53);
        } else {
          p[i] *= 0.96;
          p[i + 1] *= 1.17;
          p[i + 2] *= 1.08;
        }
      }
    }
    g.putImageData(frame, 0, 0);
    if (!tree && !roof && water !== 'inland') textures[4] = c;
    return c;
  }

  const textures = [];
  if (winter || autumn || water !== 'inland') {
    const sheet = new Image();
    sheet.onload = function () {
      if (sheet.naturalWidth !== 1254 || sheet.naturalHeight !== 1254) return;
      for (const k of [0, 1, 2, 3]) {
        if (k < 2 ? water === 'inland' : k === 2 ? !winter : !autumn) continue;
        const tile = surface(512, 512);
        tile.getContext('2d').drawImage(sheet, 4 + (k % 2) * 627, 4 + (k >> 1) * 627, 619, 619, 0, 0, 512, 512);
        textures[k] = tile;
      }
    };
    sheet.src = 'sprites/terrain/normandy-seasons.webp?v=1';
  }
  function pattern(g, k, origin, width, angle, fallback) {
    if (!textures[k]) return fallback;
    const fill = g.createPattern(textures[k], 'repeat');
    if (!fill || !fill.setTransform) return fallback;
    const a = width * cos(angle) / textures[k].width, b = width * sin(angle) / textures[k].width;
    fill.setTransform({ a, b, c: -b, d: a, e: origin[0], f: origin[1] });
    return fill;
  }
  function meadow(g, xy, scale, region, w, h) {
    if (!winter && !autumn && !spring && !wet) return;
    g.save();
    const origin = xy(0, 0);
    if (winter || wet) {
      g.fillStyle = winter ? pattern(g, 2, origin, 22 * scale, 0.29, '#e3eaf1') : '#182929';
      g.globalAlpha = winter ? 0.56 : 0.25;
      g.fillRect(0, 0, w, h);
    }
    if (scale >= 3) {
      const litter = autumn && pattern(g, 3, origin, 8 * scale, -0.38, '#975322');
      for (let x = Math.floor(region.x0 / 6) - 1; x <= region.x1 / 6 + 1; x++) {
        for (let z = Math.floor(region.z0 / 6) - 1; z <= region.z1 / 6 + 1; z++) {
          const seed = x * 5821 + z * 13;
          const cx = x * 6 + random(seed) * 6, cz = z * 6 + random(seed + 1) * 6;
          if (wet && !winter && random(seed + 2) > 0.75) {
            const [a, b] = xy(cx, cz);
            g.globalAlpha = 0.45;
            for (let j = 0; j < 4; j++) {
              g.fillStyle = j ? '#778e91' : '#272d24';
              g.beginPath();
              g.ellipse(a + j * 0.19 * scale, b + random(seed + j) * scale * 0.19,
                scale * (j ? 0.39 : 0.9), scale * (j ? 0.16 : 0.29), -0.17, 0, 2 * PI);
              g.fill();
            }
          }
          if ((!spring && !autumn) || random(seed + 3) < 0.48) continue;
          for (let j = 0; j < 26; j++) {
            const r = random(seed + j + 4) * 1.6;
            const [a, b] = xy(cx + cos(j * 2.4) * r, cz + sin(j * 2.4) * r);
            g.fillStyle = litter || (j % 3 ? '#fff7df' : '#ffcf4a');
            g.globalAlpha = autumn ? 0.55 : 0.85;
            const d = scale * (autumn ? 0.09 + random(j) * 0.28 : 0.054);
            g.beginPath();
            g.ellipse(a, b, d, d * 0.65, j, 0, 2 * PI);
            g.fill();
          }
        }
      }
    }
    g.restore();
  }

  // The north margin is scenery only. Clip in world space before drawing anything.
  function shore(g, xy, view, size, time) {
    if (water === 'inland' || view.z1 <= size) return;
    const river = water === 'river', s = view.ppm, t = reduced ? 0 : time;
    const [ox, oy] = xy(0, size);
    const left = view.x0, right = left + view.w / s, depth = view.z1 - size;
    const step = Math.max(0.15, (right - left) / 640);
    const start = Math.floor(left / step) * step;
    const bank = x => (river ? 2.4 : 4.8) + 1.21 * sin(x * 0.21) + 0.55 * sin(x * 0.53)
      + 0.14 * sin(x * 2.1) + 0.07 * cos(x * 5.7);
    const far = x => 12 + 1.86 * sin(x * 0.24 + 1) + 0.6 * cos(0.7 * x);
    const tide = x => bank(x) + (river ? 0 : 0.62 * sin(t * 1.4 + x * 0.35) + 0.11 * sin(x * 2 + t));
    g.save();
    g.translate(ox, oy);
    g.scale(s, s);
    g.beginPath();
    g.rect(left, -depth, right - left, depth);
    g.clip();
    function band(low, high, fill, opacity) {
      g.beginPath();
      for (let x = start; x <= right + step; x += step) g.lineTo(x, -low(x));
      if (high) {
        for (let x = right + step; x >= start - step; x -= step) g.lineTo(x, -high(x));
      } else {
        g.lineTo(right + step, -depth - 24);
        g.lineTo(start, -depth - 24);
      }
      g.globalAlpha = opacity;
      g.fillStyle = fill;
      g.fill();
    }
    g.fillStyle = pattern(g, 1, [0, 0], 10, 0.15, '#c4b392');
    g.fillRect(left, -depth, right - left, depth);
    if (river) {
      g.fillStyle = winter ? '#c7d2d8bb' : '#393e1bd9';
      g.fillRect(left, -depth, right - left, depth);
    }
    band(x => bank(x) - 1.2, river ? far : null, '#503d2c', 0.35);
    const end = river ? far : null;
    band(tide, end, river ? '#35534c' : '#164452', 1);
    band(tide, end, pattern(g, 0, [t * (river ? 0.54 : 0.12), t * 0.24], river ? 8 : 15, -0.19, '#215563'), river ? 0.29 : 0.89);
    band(tide, end, pattern(g, 0, [0, t * 0.51], 22, 0.37, '#226177'), 0.24);
    for (let j = 1; j <= 6; j++) {
      band(tide, x => tide(x) + j * (river ? 0.21 : 0.66), river ? '#121d11' : '#8dcac0', 0.09);
    }
    if (river) band(x => far(x) - 0.7, far, '#17241e', 0.5);
    else {
      band(tide, x => tide(x) + 0.22 + 0.14 * sin(x * 4 + t), '#f2fffc', 0.72);
      band(x => tide(x) + 1.8, x => tide(x) + 1.97 + 0.22 * sin(x + t), '#ceeae8', 0.41);
    }
    // Continue the pasture into the margin with a broken fringe of marram grass.
    const fringe = x => Math.min(bank(x) * 0.68, 1.08 + 0.53 * sin(1.32 * x) + 0.21 * cos(x * 5.4) + 0.16 * sin(x * 19));
    const verge = pattern(g, winter ? 2 : 4, [0, 0], winter ? 22 : 28, 0.19, winter ? '#c6ced3' : '#555d3c');
    for (let k = 1; k <= 4; k++) band(() => 0, x => fringe(x) * k * 0.46, verge, 0.45);
    // Fixed metre cells keep the beach wrack, reeds and foam stable when panning.
    const count = s < 2 ? 0 : s < 9 ? 6 : 42;
    for (let i = Math.floor(left); count && i <= right; i++) {
      for (let j = 0; j < count; j++) {
        const n = i * 221 + j * 5, x = i + random(n), u = random(n + 1), v = random(n + 2);
        if (j % 4 === 0) {
          g.globalAlpha = 0.72;
          g.fillStyle = winter ? '#eceff3' : v > 0.5 ? '#998844' : '#484520';
          g.beginPath();
          g.ellipse(x, -fringe(x) - (v - 0.5) * 0.6, 0.048, u * 0.31, v - 0.8, 0, 2 * PI);
          g.fill();
        }
        if (river) {
          const y = j % 2 ? -bank(x) : -far(x);
          g.globalAlpha = 0.86;
          g.fillStyle = winter ? '#d8dad5' : u > 0.5 ? '#ac9757' : '#566036';
          g.beginPath();
          g.ellipse(x, y + (v - 0.5) * 0.8, 0.038, 0.1 + 0.26 * v, u - 0.6, 0, 2 * PI);
          g.fill();
        } else {
          g.globalAlpha = 0.38 + 0.46 * v;
          g.fillStyle = j % 6 ? '#efffff' : '#634f39';
          const y = j % 6 ? tide(x) + u * u * 1.3 + (j % 3 ? 0 : 1.8) : bank(x) - 1.45 - v;
          g.fillRect(x, -y, 0.04 + v * 0.13, 0.025 + u * 0.06);
        }
      }
    }
    g.restore();
  }

  const grades = {
    dawn: ['#ffd09569', '#db897428', '#35456d53'],
    sunset: ['#ffb54dae', '#d970403e', '#441e4b7d'],
    dusk: ['#e8978966', '#4f497f65', '#11284299'],
    night: ['#5178a685', '#132e54ae', '#05112ec4']
  };
  let haze;
  function atmosphere(g, w, h, time, ratio) {
    if (light === 'noon' && weather === 'clear') return;
    const t = reduced ? 0 : time;
    g.save();
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (weather !== 'clear') {
      g.fillStyle = ({ rain: '#243d5452', storm: '#0d213888', overcast: '#58647844',
        mist: '#d6d8c720', snow: '#becbda40' })[weather];
      g.fillRect(0, 0, w, h);
    }
    if (grades[light]) {
      const gradient = g.createLinearGradient(0, 0, w * 0.82, h);
      grades[light].forEach((c, i) => gradient.addColorStop(i / 2, c));
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
    }
    if (weather === 'mist' || weather === 'storm' || weather === 'snow' || light === 'dawn') {
      if (!haze) {
        haze = surface(320, 160);
        const fog = haze.getContext('2d');
        for (let i = 0; i < 25; i++) {
          const x = random(i) * 320, y = random(i + 42) * 160;
          for (const dx of [-320, 0, 320]) {
            const cloud = fog.createRadialGradient(x + dx, y, 0, x + dx, y, 57);
            cloud.addColorStop(0, weather === 'mist' ? '#eff0df48' : '#dee5ed1e');
            cloud.addColorStop(1, '#dee5ed00');
            fog.fillStyle = cloud;
            fog.fillRect(0, 0, 320, 160);
          }
        }
      }
      const offset = Math.floor(((t * 0.018) % 1) * w);
      g.drawImage(haze, offset - w, 0, w, h);
      g.drawImage(haze, offset, 0, w, h);
    }
    if (wet || weather === 'snow') {
      const gust = weather === 'storm';
      const count = Math.min(950, Math.floor(w * h / (gust ? 950 : 1800)));
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        const drift = (gust ? 390 : wet ? 150 : 21) * (1 + k * 0.3);
        g.strokeStyle = wet ? '#dfedff50' : '#ffffffca';
        g.lineWidth = wet ? 0.7 + k * 0.21 : 1 + k * 0.75;
        for (let i = k; i < count; i += 3) {
          const x = ((random(i) * w + t * drift + (wet ? 0 : 14 * (1 + sin(t + i)))) % (w + 28)) - 14;
          const y = ((random(i + 1117) * h + t * (wet ? 580 : 31) * (1 + k * 0.42)) % (h + 28)) - 14;
          g.moveTo(x, y);
          g.lineTo(x + (wet ? (gust ? 9 : 4) : 1), y + (wet ? 11 + k * 4 : 1.5));
        }
        g.stroke();
      }
    }
    g.restore();
  }
  root.BraidClimate = {
    choices, options, foliage, meadow, shore, atmosphere,
    harvest: !winter && !spring,
    surfaceReady: () => textures[winter ? 2 : 3]
  };
})(globalThis);
