// Optional Normandy environment. Coordinates are metres and time is the Lab's presentation clock.
(function (root) {
  'use strict';
  const choices = {
    life: ['on', 'off'],
    detail: ['auto', 'mobile', 'full'],
    film: ['off', 'period', 'grain'],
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
  if (enabled && query.get('scenario') === 'ardennes' && !query.has('season')) options.season = 'winter';
  const { season, light, weather, water } = options;
  const cast = { dawn: [-3.1, 1.1], sunset: [3.4, 1.25], dusk: [3.9, 1.4], night: [0.32, 0.38] }[light] || [
    1, 1
  ];
  const shadowArt = enabled && query.get('propShadows') !== '0';
  const mobile =
    enabled &&
    (options.detail === 'mobile' ||
      (options.detail === 'auto' &&
        typeof matchMedia === 'function' &&
        matchMedia('(pointer: coarse) and (max-width: 1024px)').matches));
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
    const w = image.naturalWidth,
      h = roof ? 800 : tree ? 830 : image.naturalHeight;
    const c = surface(w, image.naturalHeight),
      g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    const frame = g.getImageData(0, 0, w, h),
      p = frame.data;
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

  // Grade each source once. Translucent cutouts retain their original alpha.
  function seasonalProps(image, marine) {
    if (season === 'summer') return image;
    const c = surface(image.width, image.height),
      g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    const pixels = g.getImageData(0, 0, c.width, c.height),
      p = pixels.data;
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      const x = (i / 4) % c.width,
        y = Math.floor(i / 4 / c.width);
      const foliage = marine
        ? (x > 930 && y > 365 && y < 688) || (x > 357 && x < 556 && y > 670 && y < 964)
        : y > 320 && y < 612 && x > 314;
      if (winter) {
        const l = (p[i] + p[i + 1] * 2 + p[i + 2]) / 4;
        const f = Math.min(1, Math.max(0, (l - 51) / 90)) * (foliage ? 0.87 : 0.63);
        for (let k = 0; k < 3; k++) p[i + k] = p[i + k] * (1 - f) + (195 + k * 12 + l * 0.16) * f;
      } else if (foliage && p[i + 1] > p[i + 2]) {
        p[i] *= autumn ? 1.52 : 0.93;
        p[i + 1] *= autumn ? 0.84 : 1.17;
      }
    }
    g.putImageData(pixels, 0, 0);
    return c;
  }

  // Feather opposite borders of a repeating material in source space.
  function tileable(image) {
    const w = image.naturalWidth || image.width,
      h = image.naturalHeight || image.height,
      c = surface(w, h),
      g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    const pixels = g.getImageData(0, 0, w, h),
      p = pixels.data;
    function join(n, length, stride, line) {
      const band = Math.min(32, Math.floor(length / 5));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < band; j++) {
          const a = 4 * (line * i + j * stride),
            b = 4 * (line * i + (length - 1 - j) * stride);
          const f = 0.5 * (1 - j / band) ** 2;
          for (let k = 0; k < 3; k++) {
            const d = (p[b + k] - p[a + k]) * f;
            p[a + k] += d;
            p[b + k] -= d;
          }
        }
      }
    }
    join(h, w, 1, w);
    join(w, h, w, 1);
    g.putImageData(pixels, 0, 0);
    return c;
  }

  let stock;
  function finish(g, w, h, time, ratio) {
    if (options.film === 'off') return;
    g.save();
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = '#c6aa77';
    g.globalAlpha = 0.31;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.075;
    g.fillStyle = '#344c51';
    g.fillRect(0, 0, w, h);
    if (options.film === 'grain') {
      if (!stock) {
        const c = surface(192, 192),
          ctx = c.getContext('2d');
        const frame = ctx.createImageData(192, 192);
        for (let i = 0; i < frame.data.length; i += 4) {
          const v = random(i) * 255;
          frame.data.set([v, v, v, 255], i);
        }
        ctx.putImageData(frame, 0, 0);
        stock = c;
      }
      const phase = reduced ? 0 : Math.floor(time * 16);
      g.translate(-Math.floor(random(phase) * 192), -Math.floor(random(phase + 61) * 192));
      g.fillStyle = g.createPattern(stock, 'repeat');
      g.globalAlpha = 0.053;
      g.fillRect(0, 0, w + 192, h + 192);
    }
    g.restore();
  }

  const textures = [];
  let seasonsLoaded = false;
  function loadSeasons() {
    if (seasonsLoaded) return;
    seasonsLoaded = true;
    loadSheet('seasons', 0);
  }
  if (winter || autumn || water !== 'inland') loadSeasons();
  function loadSheet(name, offset) {
    const sheet = new Image();
    sheet.onload = function () {
      if (sheet.naturalWidth !== 1254 || sheet.naturalHeight !== 1254) return;
      for (let k = 0; k < 4; k++) {
        if (!offset && ((k === 2 && !winter) || (k === 3 && !autumn))) continue;
        const size = mobile && offset === 9 ? 256 : 512;
        const tile = surface(size, size);
        tile
          .getContext('2d')
          .drawImage(sheet, 4 + (k % 2) * 627, 4 + (k >> 1) * 627, 619, 619, 0, 0, size, size);
        textures[k + offset] = k === 0 && offset === 5 ? tile : tileable(tile);
      }
    };
    sheet.src = 'sprites/terrain/normandy-' + name + '.webp?v=1';
  }
  function pattern(g, k, origin, width, angle, fallback) {
    if (!textures[k]) return fallback;
    const fill = g.createPattern(textures[k], 'repeat');
    if (!fill || !fill.setTransform) return fallback;
    const a = (width * cos(angle)) / textures[k].width,
      b = (width * sin(angle)) / textures[k].width;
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
          const cx = x * 6 + random(seed) * 6,
            cz = z * 6 + random(seed + 1) * 6;
          if (wet && !winter && random(seed + 2) > 0.75) {
            const [a, b] = xy(cx, cz);
            g.globalAlpha = 0.45;
            for (let j = 0; j < 4; j++) {
              g.fillStyle = j ? '#778e91' : '#272d24';
              g.beginPath();
              g.ellipse(
                a + j * 0.19 * scale,
                b + random(seed + j) * scale * 0.19,
                scale * (j ? 0.39 : 0.9),
                scale * (j ? 0.16 : 0.29),
                -0.17,
                0,
                2 * PI
              );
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
  // All pattern transforms use world metres. River stones stay put beneath
  // moving highlights. The whitewater sheet is screened over the sea.
  const infrastructure = enabled && query.get('infrastructure') !== '0' && query.get('textures') !== '0';
  let spans, freight;
  let tideStarted = false;
  let spanStarted = false;
  let freightStarted = false;
  function prepareRoute(bridges, railView) {
    if (!infrastructure || typeof Image === 'undefined') return;
    if (!tideStarted) {
      tideStarted = true;
      // Lab resets reuse this sheet across water and rail scenarios.
      loadSheet('tide', 9);
    }
    if ((bridges || railView) && !spanStarted) {
      spanStarted = true;
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth === 1261 && image.naturalHeight === 1247) spans = image;
      };
      image.src = 'sprites/terrain/normandy-spans.webp?v=1';
    }
    if (railView && !freightStarted) {
      freightStarted = true;
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth !== 1254 || image.naturalHeight !== 1254) return;
        freight = winter ? seasonalProps(image, false) : image;
        materialRevision++;
      };
      image.src = 'sprites/terrain/normandy-freight.webp?v=1';
    }
  }
  function current(g, fill, low, high, ocean, t, s) {
    if (!textures[9]) return;
    const base = ocean ? 9 : 10;
    const drift = ocean ? [0.09 * t, -0.23 * t] : [0, 0];
    fill(low, high, pattern(g, base, drift, ocean ? 17 : 7, 0.08), ocean ? 0.87 : 0.69);
    if (s < (mobile ? 8 : 4)) return;
    g.save();
    g.globalCompositeOperation = 'screen';
    fill(low, high, pattern(g, 9, [t * (ocean ? -0.13 : 0.63), -t * 0.06], 9, -0.31), ocean ? 0.33 : 0.39);
    g.restore();
  }
  function wash(g, fill, crest, sign, t, s, strength = 1) {
    if (!textures[11] || s < (mobile ? 6 : 3)) return;
    g.save();
    g.globalCompositeOperation = 'screen';
    const foam = pattern(g, 11, [t * 0.14, t * sign * 0.4], 8, 0.13);
    for (const depth of [2.2, 0.91]) {
      const edge = x => crest(x) + sign * depth * (1 + 0.19 * sin(2.4 * x + t));
      fill(crest, edge, foam, strength * (depth > 1 ? 0.31 : 0.63));
    }
    g.restore();
  }

  function deck(g, b, index) {
    const width = b.hw * 2;
    const height = b.hd * 2;
    const left = b.x - b.hw;
    const top = -b.z - b.hd;
    const [u, v] = [
      [633, 3],
      [3, 627],
      [633, 627]
    ][index];
    for (let j = 0; j < 3; j++) {
      g.drawImage(spans, u, v, 623, 616, left, top + (j * height) / 3, width, height / 3 + 0.01);
    }
    if (winter || wet) {
      g.fillStyle = winter ? '#dde6efa1' : '#12212d47';
      g.fillRect(left, top, width, height);
    }
  }

  // Rail bed anchored to the station's local frame. The passing loop
  // closes back onto the main line beyond the stationary locomotive.
  function railBed(g, bottom, top, s) {
    const start = Math.max(0, Math.floor(bottom / 6) * 6);
    const end = Math.min(500, top);
    const bed = (x, z, h) => {
      g.drawImage(spans, 3, 3, 623, (615 * h) / 6, x - 3, -z - h, 6, h + 0.01);
      if (winter || wet) {
        g.fillStyle = winter ? '#e5edf682' : '#18252d33';
        g.fillRect(x - 3, -z - h, 6, h);
      }
    };
    for (let z = start; z < end; z += 6) bed(192, z, Math.min(6, 500 - z));
    if (top < 292 || bottom > 364 || s < 3) return;
    const at = z => 192 - 5.3 * Math.min(1, (z - 292) / 18, (364 - z) / 18);
    // Crop to the wooden ties where the two ballast beds meet.
    for (let z = 292; z < 364; z += 6) {
      const dx = at(z + 6) - at(z);
      g.save();
      g.translate(at(z), -z);
      g.transform(1, 0, -dx / 6, 1, 0, 0);
      g.beginPath();
      g.rect(-3, -6, 4.94, 6);
      g.clip();
      bed(0, 0, 6);
      g.restore();
    }
    for (const x of [191.09, 192.99]) {
      g.fillStyle = '#473429';
      g.fillRect(x - 0.09, -364, 0.18, 72);
      g.fillStyle = '#bba993';
      g.fillRect(x - 0.05, -364, 0.08, 72);
    }
  }

  function shore(g, xy, view, size, time) {
    if (water === 'inland' || view.z1 <= size) return;
    prepareRoute(false, false);
    const river = water === 'river',
      s = view.ppm,
      t = reduced ? 0 : time;
    const [ox, oy] = xy(0, size);
    const left = view.x0,
      right = left + view.w / s,
      depth = view.z1 - size;
    const step = Math.max(0.15, (right - left) / 640);
    const start = Math.floor(left / step) * step;
    const bank = x =>
      (river ? 2.4 : 4.8) +
      1.21 * sin(x * 0.21) +
      0.55 * sin(x * 0.53) +
      0.14 * sin(x * 2.1) +
      0.07 * cos(x * 5.7);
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
    band(
      tide,
      end,
      pattern(g, 0, [t * (river ? 0.54 : 0.12), t * 0.24], river ? 8 : 15, -0.19, '#215563'),
      river ? 0.29 : 0.89
    );
    band(tide, end, pattern(g, 0, [0, t * 0.51], 22, 0.37, '#226177'), 0.24);
    current(g, band, tide, end, !river, t, s);
    for (let j = 1; j <= 6; j++) {
      band(tide, x => tide(x) + j * (river ? 0.21 : 0.66), river ? '#121d11' : '#8dcac0', 0.09);
    }
    if (river) band(x => far(x) - 0.7, far, '#17241e', 0.5);
    else {
      wash(g, band, tide, 1, t, s);
      band(tide, x => tide(x) + 0.22 + 0.14 * sin(x * 4 + t), '#f2fffc', 0.72);
      band(
        x => tide(x) + 1.8,
        x => tide(x) + 1.97 + 0.22 * sin(x + t),
        '#ceeae8',
        0.41
      );
    }
    // Continue the pasture into the margin with a broken fringe of marram grass.
    const fringe = x =>
      Math.min(bank(x) * 0.68, 1.08 + 0.53 * sin(1.32 * x) + 0.21 * cos(x * 5.4) + 0.16 * sin(x * 19));
    const verge = pattern(g, winter ? 2 : 4, [0, 0], winter ? 22 : 28, 0.19, winter ? '#c6ced3' : '#555d3c');
    for (let k = 1; k <= 4; k++)
      band(
        () => 0,
        x => fringe(x) * k * 0.46,
        verge,
        0.45
      );
    // Fixed metre cells keep the beach wrack, reeds and foam stable when panning.
    const count = s < 2 ? 0 : mobile || s < 9 ? 6 : 42;
    for (let i = Math.floor(left); count && i <= right; i++) {
      for (let j = 0; j < count; j++) {
        const n = i * 221 + j * 5,
          x = i + random(n),
          u = random(n + 1),
          v = random(n + 2);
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

  // World-space strips. The tide is foam over a fixed bank, never a moving collision edge.
  let crossingsLoaded = false;
  function course(g, xy, view, map, time) {
    const c = map.watercourse;
    if (!c) return;
    const s = view.ppm,
      sea = c.sea,
      top = view.z1,
      bottom = top - view.h / s;
    const left = Math.max(0, view.x0),
      right = Math.min(map.size, view.x0 + view.w / s);
    if (right <= left || bottom > (sea ? 80 : 272) || (!sea && top < 228)) return;
    prepareRoute(c.bridges.length > 0 || !!c.piers?.length, false);
    if (!crossingsLoaded) {
      crossingsLoaded = true;
      loadSeasons();
      loadSheet('crossings', 5);
    }
    const [x0, y0] = xy(0, 0),
      t = reduced ? 0 : time;
    g.save();
    g.translate(x0, y0);
    g.scale(s, s);
    g.beginPath();
    g.rect(left, -top, right - left, top - bottom);
    g.clip();
    const step = Math.max(mobile ? 0.4 : 0.125, 2 ** Math.ceil(Math.log2(1.5 / s)));
    const first = Math.floor(left / step),
      last = Math.ceil(right / step);
    const hi = c.north,
      lo = sea ? () => Math.min(-5, bottom - 1) : c.south;
    function strip(lower, upper, fill, alpha = 1) {
      g.beginPath();
      for (let i = first; i <= last; i++) g.lineTo(i * step, -upper(i * step));
      for (let i = last; i >= first; i--) g.lineTo(i * step, -lower(i * step));
      g.fillStyle = fill;
      g.globalAlpha = alpha;
      g.fill();
    }
    const sand = pattern(g, 1, [0, 0], 11, 0.14, '#c5ad8d');
    const gravel = pattern(g, 7, [0, 0], 5, 0.43, '#867764');
    const reeds = pattern(g, 6, [0, 0], 4, 0.13, '#636035');
    const fringe = x => 0.6 * sin(1.3 * x) + 0.23 * cos(4.1 * x) + 0.12 * sin(14 * x);
    if (sea) {
      for (let i = 0; i < 4; i++) {
        strip(hi, x => hi(x) + 20 + i + 2 * fringe(x), sand, i ? 0.25 : 1);
      }
      const tracks = pattern(g, 8, [0, 0], 9, 0, '#a29278');
      for (const lane of [120, 250, 380]) {
        g.fillStyle = tracks;
        for (let k = 0; k < 5; k++) {
          g.globalAlpha = 0.23;
          g.fillRect(lane - 4.5 + k * 0.5, -hi(lane) - 21 + k, 9 - k, 20 - 2 * k);
        }
      }
      strip(hi, x => hi(x) + 3 + fringe(x), '#574534', 0.42);
    } else {
      strip(
        x => lo(x) - 1.3 - fringe(x),
        x => hi(x) + 1.3 + fringe(x),
        gravel
      );
    }
    if (view.cut) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      const more = view.cut > 1 ? view.cut - 1 : 0;
      strip(
        x => lo(x) - more,
        x => hi(x) + more,
        '#000'
      );
      g.restore();
    } else flow();
    function flow() {
      strip(lo, hi, sea ? '#1e5264' : '#334d42');
      strip(
        lo,
        hi,
        pattern(g, 0, [sea ? 0 : t * 0.61, sea ? -t * 0.58 : 0], sea ? 18 : 9, -0.12, '#215560'),
        sea ? 0.89 : 0.34
      );
      strip(lo, hi, pattern(g, 0, [t * 0.25, -t * 0.09], 14, 0.35, '#25504e'), 0.21);
      current(g, strip, lo, hi, sea, t, s);
      if (sea) {
        strip(lo, () => c.deepEdge, '#071d30', 0.64);
        for (let j = 1; j <= 6; j++) strip(x => hi(x) - 2 * j, hi, '#91cab0', 0.085);
        if (textures[11] && s >= (mobile ? 6 : 3)) {
          // Crests travel shoreward and fade before recycling offshore.
          const count = mobile ? 2 : 3;
          for (let j = 0; j < count; j++) {
            const phase = (t * 0.12 + j / count) % 1;
            const crest = x => {
              const distance = (1 - phase) * (9 + sin(x * 0.41 + t));
              return hi(x) - distance + 0.55 * sin(x * 0.64 + t) + 0.42 * fringe(x);
            };
            wash(g, strip, crest, -1, t, s, sin(PI * phase) ** 2);
          }
          const swash = x => hi(x) + 0.66 * sin(t * 1.53 + x * 0.42) + 0.24 * fringe(x);
          wash(g, strip, swash, -1, t, s);
          strip(x => swash(x) - 0.25 - 0.22 * sin(x * 3 + t), swash, '#f0fff9', 0.48);
        } else {
          for (let j = 0; j < 3; j++) {
            const crest = x => hi(x) - j * 3.1 + 0.66 * sin(t * 1.53 + x * 0.42 + j) + 0.15 * fringe(x);
            strip(x => crest(x) - 0.42 - 0.24 * sin(x * 3 + t), crest, '#f0fff9', 0.85 - j * 0.24);
          }
        }
      } else {
        if (textures[10] && s >= 4) {
          for (const d of [0.32, 0.8, 1.5]) {
            strip(lo, x => lo(x) + d * (1 + 0.32 * fringe(x)), '#102820', 0.17);
            strip(x => hi(x) - d * (1 - 0.3 * fringe(x)), hi, '#13241c', 0.18);
          }
        } else {
          strip(lo, x => lo(x) + 0.9, '#102820', 0.47);
          strip(x => hi(x) - 1, hi, '#13241c', 0.5);
        }
      }
    }
    if (s >= 2) {
      g.beginPath();
      for (let i = Math.floor(left * 9); i < right * 9; i++) {
        const x = i / 9,
          u = random(i),
          v = random(i + 121);
        const y = sea ? hi(x) + 20 + 2 * fringe(x) : i % 2 ? hi(x) + 1 : lo(x) - 1;
        if (sin(x * 0.83) + u > 0.38) {
          g.moveTo(x + 0.36, -y);
          g.ellipse(x, -y, 0.36, 0.12 + v * 0.73, 0, 0, 2 * PI);
        }
      }
      g.fillStyle = reeds;
      g.globalAlpha = 0.89;
      g.fill();
      g.fillStyle = '#efffff';
      for (let i = Math.floor(left * 18); !view.cut && i < right * 18; i++) {
        const x = i / 18,
          v = random(i),
          u = random(i + 61);
        const y = sea
          ? hi(x) - v * v * 2 + 0.66 * sin(t * 1.53 + x * 0.42)
          : lo(x) + 1 + v * (hi(x) - lo(x) - 2);
        g.globalAlpha = sea ? 0.69 : 0.18 * (1 + sin(t * 2 + i));
        g.fillRect(x, -y, 0.06 + u * (sea ? 0.15 : 0.39), 0.03 + v * 0.05);
      }
    }
    if (wet && !reduced && s >= 8 && !view.cut) {
      for (let j = Math.floor(left * 3); j <= right * 3; j++) {
        const x = j / 3,
          z = hi(x) - 1 - random(j) * (sea ? 36 : 7);
        rainRing(g, x, -z, 0.32, (t * 1.7 + random(j + 29)) % 1);
      }
    }
    const rotation = c.bridges.length ? Math.abs(Math.round(c.bridges[0].x)) % 3 : 0;
    for (const [index, b] of c.bridges.entries()) {
      if (b.x + 7 < left || b.x - 7 > right) continue;
      const x = b.x - b.hw,
        y = -b.z - b.hd;
      g.globalAlpha = 1;
      if (spans) {
        const reach = { dawn: -2.8, sunset: 2.9, dusk: 3.3, night: 0.35 }[light] || 1.1;
        for (const d of [0.36, 0.72, 1]) {
          g.fillStyle = '#10191642';
          g.fillRect(x + reach * d, y + 0.9 * d, 2 * b.hw, 2 * b.hd);
        }
      } else {
        g.fillStyle = '#10191685';
        g.fillRect(x + 1.1, y + 0.9, 2 * b.hw, 2 * b.hd);
      }
      if (spans) {
        deck(g, b, (index + rotation) % 3);
        continue;
      }
      for (let i = 0; i < 3; i++) {
        const sy = y + (i * 2 * b.hd) / 3;
        if (textures[5]) g.drawImage(textures[5], x, sy, b.hw * 2, (b.hd * 2) / 3 + 0.01);
        else {
          g.fillStyle = '#887158';
          g.fillRect(x, sy, 2 * b.hw, (b.hd * 2) / 3);
        }
        for (const px of [x, x + b.hw * 2 - 0.32]) {
          g.fillStyle = '#423328';
          g.fillRect(px, sy, 0.32, (b.hd * 2) / 3);
          g.fillStyle = '#c5ad85';
          g.fillRect(px, sy, 0.12, (b.hd * 2) / 3);
          for (let j = 0; j < 3; j++) {
            g.fillStyle = '#30251d';
            g.fillRect(px - 0.1, sy + j * 2.4, 0.52, 0.5);
            g.fillStyle = '#aa916d';
            g.fillRect(px - 0.12, sy + j * 2.4, 0.4, 0.38);
          }
        }
      }
    }
    g.restore();
  }

  // Individual insets exclude adjoining props, especially the tall vehicles.
  const frames = [
    [35, 30, 245, 267],
    [334, 25, 272, 279],
    [646, 24, 278, 277],
    [945, 19, 295, 285],
    [13, 331, 284, 281],
    [320, 318, 298, 294],
    [625, 322, 306, 291],
    [935, 316, 304, 296],
    [80, 617, 152, 303],
    [330, 625, 274, 298],
    [699, 618, 164, 309],
    [941, 618, 305, 303],
    [92, 931, 133, 317],
    [399, 928, 140, 319],
    [621, 939, 310, 303],
    [935, 930, 308, 316]
  ];
  const marine = [
    [60, 0, 198, 369],
    [330, 40, 282, 319],
    [714, 0, 158, 356],
    [1016, 35, 157, 310],
    [25, 370, 265, 314],
    [310, 380, 320, 291],
    [680, 360, 205, 320],
    [930, 364, 324, 326],
    [22, 689, 279, 280],
    [359, 673, 195, 290],
    [598, 756, 340, 145],
    [939, 763, 310, 143],
    [8, 1010, 296, 222],
    [330, 968, 264, 286],
    [606, 963, 336, 284],
    [1000, 930, 190, 324]
  ];
  let portSheet, portPending;
  function preparePort() {
    if (portPending) return;
    portPending = new Image();
    portPending.onload = function () {
      if (portPending.naturalWidth === 1254 && portPending.naturalHeight === 1254)
        portSheet = seasonalProps(portPending, true);
    };
    portPending.src = 'sprites/terrain/normandy-port.webp?v=1';
  }
  let town, pending, stones;
  function prepare() {
    if (pending) return;
    pending = new Image();
    pending.onload = function () {
      if (pending.naturalWidth === 1254 && pending.naturalHeight === 1254)
        town = seasonalProps(pending, false);
    };
    pending.src = 'sprites/terrain/normandy-town.webp?v=1';
  }
  // Normalized plan views. Exclude the front-facing dormer on the sheet.
  const cuts = {
    beacon: [12, 9, 393, 395],
    stack: [431, 9, 389, 393],
    spire: [850, 16, 381, 375],
    pots: [19, 435, 374, 374],
    glass: [439, 432, 369, 380],
    hatch: [19, 849, 374, 384],
    drain: [433, 849, 380, 381],
    canvas: [845, 850, 395, 382]
  };
  let details,
    pavingRequest,
    granite,
    materialRevision = 0;
  const textured =
    enabled &&
    query.get('villageArt') !== '0' &&
    query.get('textures') !== '0' &&
    typeof Image !== 'undefined';
  if (textured) {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth !== 1254 || image.naturalHeight !== 1254) return;
      details = winter ? seasonalProps(image, false) : image;
      materialRevision++;
    };
    image.src = 'sprites/terrain/normandy-details.webp?v=1';
  }
  // One transparent plan view per seeded parked-car colour, nose toward local north.
  const cityArt = textured && query.get('cityArt') !== '0';
  const carCuts = [
    [25, 21, 173, 434],
    [237, 20, 162, 434],
    [442, 17, 165, 439],
    [646, 42, 164, 406]
  ];
  let cars, carRequest;
  function prepareCars() {
    if (!cityArt || carRequest) return;
    carRequest = new Image();
    carRequest.onload = () => {
      if (carRequest.naturalWidth !== 836 || carRequest.naturalHeight !== 471) return;
      cars = winter ? seasonalProps(carRequest, false) : carRequest;
      materialRevision++;
    };
    carRequest.src = 'sprites/terrain/normandy-cars.webp?v=1';
  }
  function car(g, variant, x, y, w, h) {
    const cut = carCuts[variant - 1];
    if (!cars || !cut) return false;
    g.drawImage(cars, ...cut, x, y, w, h);
    return true;
  }
  const gardenCuts = {
    bench: [26, 40, 584, 335],
    seat: [633, 42, 606, 334],
    lamp: [27, 421, 278, 305],
    bollard: [321, 425, 285, 302],
    flowers: [619, 416, 307, 318],
    grille: [938, 421, 305, 310],
    coping: [6, 765, 1244, 212],
    fence: [10, 1025, 1232, 197]
  };
  let gardens, gardenRequest;
  function prepareGardens() {
    if (!textured || gardenRequest || query.get('gardens') === '0') return;
    gardenRequest = new Image();
    gardenRequest.onload = () => {
      if (gardenRequest.naturalWidth !== 1254 || gardenRequest.naturalHeight !== 1254) return;
      gardens = winter ? seasonalProps(gardenRequest, false) : gardenRequest;
      materialRevision++;
    };
    gardenRequest.src = 'sprites/terrain/normandy-gardens.webp?v=1';
  }
  function garden(g, name, x, y, w, h) {
    // Any map may ask (terrain-art.js's concrete walls): the sheet loads on first use.
    prepareGardens();
    if (!gardens) return false;
    g.drawImage(gardens, ...gardenCuts[name], x, y, w, h);
    return true;
  }
  function detail(g, name, x, y, w, h) {
    if (!details) return false;
    g.drawImage(details, ...cuts[name], x, y, w, h);
    return true;
  }
  function disc(g, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r, 0, 2 * PI);
    g.fill();
  }
  // Paint once for the harbor tile cache. Radial masonry, gallery rail,
  // lantern and copper roof all share the beam's world-space centre.
  function lighthouse(g, x, y, r) {
    if (detail(g, 'beacon', x - r, y - r, 2 * r, 2 * r)) return;
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    disc(g, 1, '#413e36');
    for (let i = 0; i < 32; i++) {
      g.rotate(PI / 16);
      g.fillStyle = ['#786f60', '#938775', '#b1a08b'][i % 3];
      g.fillRect(0.72, -0.083, 0.26, 0.166);
    }
    disc(g, 0.8, '#e1d8bf');
    disc(g, 0.74, '#585950');
    disc(g, 0.7, '#b8afa0');
    for (let i = 0; i < 24; i++) {
      g.rotate(PI / 12);
      g.fillStyle = '#383734';
      g.fillRect(0.55, -0.014, 0.21, 0.028);
    }
    disc(g, 0.57, '#3a3430');
    disc(g, 0.535, '#f7cf80');
    disc(g, 0.48, '#67251c');
    disc(g, 0.44, '#ab3f2d');
    for (let i = 0; i < 12; i++) {
      g.rotate(PI / 6);
      g.fillStyle = '#702919';
      g.fillRect(0, -0.009, 0.44, 0.018);
    }
    disc(g, 0.105, '#362e27');
    disc(g, 0.068, '#e1bb76');
    g.restore();
  }
  function prop(g, index, x, y, w, h, worldZ) {
    if (index === 26 && garden(g, 'fence', x, y, w, h)) return true;
    if (index === 13 && freight && Number.isFinite(worldZ)) {
      const car = Math.abs(Math.round(worldZ)) % 3;
      g.drawImage(freight, 84 + 395 * car, 0, 299, 1249, x, y, w, h);
      return true;
    }
    if (index === 17 && portSheet) {
      lighthouse(g, x + w / 2, y + h / 2, Math.min(w, h) / 2);
      return true;
    }
    const sheet = index < 16 ? town : portSheet;
    const source = index < 16 ? frames[index] : marine[index - 16];
    if (!sheet || !source) return false;
    g.drawImage(sheet, ...source, x, y, w, h);
    return true;
  }
  function cobbles(g) {
    if (textured && !pavingRequest) {
      pavingRequest = new Image();
      pavingRequest.onload = () => {
        if (pavingRequest.naturalWidth !== 512 || pavingRequest.naturalHeight !== 512) return;
        granite = tileable(pavingRequest);
        materialRevision++;
      };
      pavingRequest.src = 'sprites/terrain/normandy-setts.webp?v=1';
    }
    if (!granite && !stones) {
      stones = surface(512, 512);
      const p = stones.getContext('2d');
      p.fillStyle = '#393934';
      p.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 32; j++) {
        for (let i = -1; i < 16; i++) {
          const n = j * 16 + ((i + 16) % 16);
          const v = Math.round(93 + random(n) * 45);
          const x = 32 * i + (j % 2) * 16,
            y = 16 * j;
          p.fillStyle = 'rgb(' + (v + 4) + ',' + v + ',' + (v - 8) + ')';
          p.beginPath();
          p.roundRect(x, y, 30.5, 14.8, 3 + random(n + 3) * 2);
          p.fill();
          p.fillStyle = '#fffce52e';
          p.fillRect(x + 4, y + 1, 22, 1.4);
        }
      }
    }
    return patternFromStone(g);
  }
  function patternFromStone(g) {
    const pat = g.createPattern(granite || stones, 'repeat');
    if (!pat || !pat.setTransform) return '#827e75';
    pat.setTransform({ a: 0.012, d: 0.012, b: 0, c: 0, e: 0, f: 0 });
    return pat;
  }
  /* The Defold client (tools/defold) moves the water, rain rings and mooring ropes itself, over ground painted
     once: a view with cut leaves them out (the water a hole its own moving water shows through), and moving()
     lists the rings a map has. The Lab passes neither. */
  let cutting = false,
    gathering = null;
  function moving(g, view, map, time) {
    gathering = [];
    try {
      district(g, (x, z) => [x * view.ppm, -z * view.ppm], view, map, time);
      return gathering;
    } finally {
      gathering = null;
    }
  }
  function rainRing(g, x, y, radius, phase) {
    if (gathering) return void gathering.push(g.place(x, y, radius, phase));
    if (cutting) return;
    g.save();
    g.globalAlpha = 0.66 * (1 - phase);
    g.strokeStyle = '#d9e7ea';
    g.lineWidth = 0.024;
    g.beginPath();
    g.ellipse(x, y, radius * phase, radius * phase * 0.57, 0.12, 0, 2 * PI);
    g.stroke();
    g.restore();
  }
  // Baked below the roads and floors. Use the same world origin for every
  // tile, so that a single courtyard can straddle several zoom tiles.
  function courts(g, xy, scale, bounds, scenery) {
    const [ox, oy] = xy(0, 0);
    g.save();
    g.translate(ox, oy);
    g.scale(scale, scale);
    const paving = scale >= 3 ? cobbles(g) : '#918b7f';
    for (const b of scenery.blocks) {
      const poly = b.poly;
      if (
        poly.every(p => p[0] < bounds.x0) ||
        poly.every(p => p[0] > bounds.x1) ||
        poly.every(p => p[1] < bounds.z0) ||
        poly.every(p => p[1] > bounds.z1)
      )
        continue;
      // Retain village gardens outside the square and civic plots.
      if (scenery.kind === 'urban-village' && !['civic', 'market', 'commercial'].includes(b.district))
        continue;
      g.beginPath();
      for (const [x, z] of poly) g.lineTo(x, -z);
      g.closePath();
      if (b.garden) {
        const [x, z] = b.garden,
          r = scenery.kind === 'metropolitan' ? 3.2 : 4.8;
        g.moveTo(x + r, -z);
        g.arc(x, -z, r, 0, 2 * PI);
        g.closePath();
      }
      g.fillStyle = paving;
      g.fill('evenodd');
      g.fillStyle = winter
        ? '#e2e7ea96'
        : wet
          ? '#192d3b55'
          : b.bombed
            ? '#36261947'
            : b.district === 'industrial'
              ? '#50443738'
              : '#eecf9838';
      g.fill('evenodd');
      if (b.garden) {
        g.beginPath();
        g.arc(b.garden[0], -b.garden[1], scenery.kind === 'metropolitan' ? 3.2 : 4.8, 0, PI * 2);
        g.lineWidth = 0.25;
        g.strokeStyle = '#575044';
        g.stroke();
      }
    }
    g.restore();
  }
  // One 16 m repeat, in road-local coordinates. The outer two metres are
  // flagstones, then a granite kerb and a shallow half-metre drainage run.
  let pavementTile;
  function pavementStrip() {
    if (pavementTile) return pavementTile;
    const c = surface(1024, 176);
    const p = c.getContext('2d');
    p.fillStyle = '#514c42';
    p.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 16; i++) {
      for (let row = 0; row < 3; row++) {
        const x = i * 64;
        const y = row * 64;
        const h = row === 2 ? 16 : 64;
        const n = i + row * 16;
        const v = Math.round(155 + random(n) * 24 - (row === 2 ? 21 : 0));
        p.fillStyle = 'rgb(' + (v + 8) + ',' + v + ',' + (v - 15) + ')';
        p.beginPath();
        p.roundRect(x + 1, y + 1, 62, h - 2, 1 + 3 * random(n + 81));
        p.fill();
        p.fillStyle = '#fff7dc77';
        p.fillRect(x + 3, y + 1, 58, 1.5);
        p.fillRect(x + 1, y + 3, 1, h - 6);
        p.fillStyle = '#342d284d';
        p.fillRect(x + 2, y + h - 3, 60, 2);
      }
    }
    const trough = p.createLinearGradient(0, 144, 0, 176);
    trough.addColorStop(0, '#27231e');
    trough.addColorStop(0.29, wet ? '#273239' : '#524e46');
    trough.addColorStop(0.86, wet ? '#778684' : '#898274');
    trough.addColorStop(1, '#524e46');
    p.fillStyle = trough;
    p.fillRect(0, 144, 1024, 32);
    if (wet) {
      p.fillStyle = '#bed1d577';
      p.fillRect(0, 157, 1024, 2);
    }
    // A recessed iron frame with bars across the flow.
    p.fillStyle = '#211f1b';
    p.fillRect(415, 144, 56, 32);
    p.fillStyle = '#726859';
    p.fillRect(417, 146, 52, 28);
    p.fillStyle = '#161512';
    for (let x = 420; x < 467; x += 6) p.fillRect(x, 149, 4, 22);
    stoneGrain(c, p);
    if (winter || wet) {
      p.fillStyle = winter ? '#e7edf1a8' : '#18304548';
      p.fillRect(0, 0, c.width, winter ? 144 : 128);
    }
    pavementTile = c;
    return c;
  }
  function stoneGrain(c, p) {
    const pixels = p.getImageData(0, 0, c.width, c.height);
    const data = pixels.data;
    for (let j = 0; j < data.length; j += 4) {
      const x = (j / 4) % c.width;
      const y = Math.floor(j / 4 / c.width);
      const grain = 38 * (random(j) - 0.5) + 7 * sin(x * 0.11 + sin(y * 0.13)) * cos(y * 0.09);
      for (let k = 0; k < 3; k++) data[j + k] += grain;
    }
    p.putImageData(pixels, 0, 0);
  }
  let jointStone;
  function roundSlab() {
    if (jointStone) return jointStone;
    const c = surface(256, 256);
    const p = c.getContext('2d');
    p.fillStyle = winter ? '#d8dde0' : wet ? '#878983' : '#b2aa9c';
    p.fillRect(0, 0, 256, 256);
    stoneGrain(c, p);
    jointStone = c;
    return c;
  }
  // Centre the fan on the building-side edges of both walks. Cache on the
  // full road list so the joints do not move as streets leave the viewport.
  const junctions = new WeakMap();
  function sidewalkJoints(roads) {
    if (junctions.has(roads)) return junctions.get(roads);
    const cuts = new Map();
    const miters = new Map();
    const walks = [],
      joints = [];
    for (const road of roads) {
      const {
        pts: [[x, z], [u, v]],
        w,
        unpaved
      } = road;
      const len = Math.hypot(u - x, v - z);
      if (unpaved || !len) continue;
      const dx = (u - x) / len,
        dz = (v - z) / len;
      for (const side of [-1, 1]) {
        const gaps = [];
        const corners = [];
        const offset = side * (w / 2 + 2.5);
        const angle = Math.atan2(side * dx, side * dz);
        const a = x - dz * offset,
          b = z + dx * offset;
        for (const walk of walks) {
          const det = dx * walk.dz - dz * walk.dx;
          if (Math.abs(det) < 0.05) continue;
          const ax = walk.a - a,
            az = walk.b - b;
          const t = (ax * walk.dz - az * walk.dx) / det;
          const r = (ax * dz - az * dx) / det;
          if (t < 0 || t > len || r < 0 || r > walk.len) continue;
          const sweep = Math.atan2(sin(walk.angle - angle), cos(walk.angle - angle));
          joints.push([a + t * dx, b + t * dz, angle, sweep]);
          // Each edge of the channel meets its counterpart on the angle
          // bisector. Cut from that diagonal until the crossing road takes over.
          const slope = Math.tan(Math.abs(sweep) / 2);
          const reachRoad = Math.max(2.75 * slope, (2.75 - 2 * cos(sweep)) / Math.abs(det));
          function miter(at, sign, length) {
            const inner = at + sign * 2 * slope;
            const outer = at + sign * 2.75 * slope;
            if (Math.min(inner, outer) < 0 || Math.max(inner, outer) > length) return;
            return [inner, outer, at + sign * reachRoad];
          }
          // Keep the existing end cap if either street ends before the join.
          const here = miter(t, Math.sign(walk.side * det), len);
          const there = miter(r, -Math.sign(side * det), walk.len);
          if (here && there) {
            corners.push(here);
            walk.corners.push(there);
          }
          // A narrow fan leaves one walk projecting past the other. Stop
          // both runs on their radii and resume under the opposite curb.
          if (Math.abs(sweep) <= PI / 2) {
            const reach = 2.04 / Math.abs(det);
            const end = t + Math.sign(walk.side * det) * reach;
            const other = r - Math.sign(side * det) * reach;
            gaps.push([Math.min(t, end), Math.max(t, end)]);
            walk.gaps.push([Math.min(r, other), Math.max(r, other)]);
          }
        }
        walks.push({ a, b, dx, dz, len, angle, road, side, gaps, corners });
      }
    }
    for (const { road, side, len, gaps, corners } of walks) {
      if (corners.length) {
        if (!miters.has(road)) miters.set(road, {});
        miters.get(road)[side] = corners;
      }
      if (!gaps.length) continue;
      const runs = [];
      let start = 0;
      for (const [from, to] of gaps.sort((a, b) => a[0] - b[0])) {
        if (from > start) runs.push([start, from]);
        start = Math.max(start, to);
      }
      if (start < len) runs.push([start, len]);
      if (!cuts.has(road)) cuts.set(road, {});
      cuts.get(road)[side] = runs;
    }
    const layout = { joints, cuts, miters };
    junctions.set(roads, layout);
    return layout;
  }
  // Prefilter thin joints before zooming out to avoid broken, sparkling lines.
  const pavementLevels = new Map();
  function sidewalks(g, roads, s, joints, { cuts, miters }) {
    const ppm = s < 6 ? 4 : s < 12 ? 8 : s < 24 ? 16 : s < 48 ? 32 : 64;
    if (ppm === 64) pavementLevels.set(ppm, pavementStrip());
    else if (!pavementLevels.has(ppm)) {
      const tile = surface(16 * ppm, 2.75 * ppm);
      const p = tile.getContext('2d');
      p.imageSmoothingQuality = 'high';
      p.drawImage(pavementStrip(), 0, 0, tile.width, tile.height);
      pavementLevels.set(ppm, tile);
    }
    const pattern = g.createPattern(pavementLevels.get(ppm), 'repeat');
    if (!pattern || !pattern.setTransform) return false;
    pattern.setTransform({ a: 1 / ppm, d: 1 / ppm, b: 0, c: 0, e: 0, f: 0 });

    function strips(gutter) {
      for (const road of roads) {
        const {
          pts: [[x, z], [u, v]],
          w
        } = road;
        const length = Math.hypot(u - x, v - z);
        g.save();
        g.translate(x, -z);
        g.rotate(Math.atan2(z - v, u - x));
        g.fillStyle = pattern;
        for (const side of [-1, 1]) {
          g.save();
          g.scale(1, side);
          g.translate(0, -w / 2 - 2.5);
          if (gutter) {
            for (const [inner, outer, end] of miters.get(road)?.[side] || []) {
              g.beginPath();
              g.rect(-1, 1, length + 2, 3);
              g.moveTo(inner, 2);
              g.lineTo(outer, 2.75);
              g.lineTo(end, 2.75);
              g.lineTo(end, 2);
              g.closePath();
              g.clip('evenodd');
            }
            g.fillRect(0, 2, length, 0.75);
          } else {
            const runs = cuts.get(road)?.[side];
            if (!runs) g.fillRect(0, 0, length, 2.04);
            else
              for (const [start, end] of runs) {
                // Fit whole slabs between the two cut lines.
                const count = Math.max(1, Math.round(end - start));
                g.save();
                g.translate(start, 0);
                g.scale((end - start) / count, 1);
                g.fillRect(0, 0, count, 2.04);
                g.restore();
              }
          }
          g.restore();
        }
        g.restore();
      }
    }
    strips(false);
    for (const [x, z, angle, sweep] of joints) {
      g.save();
      g.translate(x, -z);
      g.rotate(angle + sweep / 2);
      const half = Math.abs(sweep) / 2;
      // The two radii run perpendicular to the curbs. Finish the remaining
      // wedge out to their intersection, including on diagonal streets.
      const tip = Math.min(6, 2 / cos(half));
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(2 * cos(half), -2 * sin(half));
      g.lineTo(tip, 0);
      g.lineTo(2 * cos(half), 2 * sin(half));
      g.closePath();
      g.clip();
      g.drawImage(roundSlab(), 0, -2, tip, 4);
      g.strokeStyle = '#514c42';
      g.lineWidth = 0.055;
      g.stroke();
      g.beginPath();
      for (let r = 2; r < tip; r++) {
        const limit = Math.max(0, half - Math.acos(2 / r));
        g.moveTo(r * cos(limit), -r * sin(limit));
        g.arc(0, 0, r, -limit, limit);
      }
      g.lineWidth = 0.032;
      g.stroke();
      g.restore();
    }
    strips(true);
    return true;
  }
  // World metres in the district frame. Paint curbs before road beds so
  // intersecting streets have continuous crossings. Keep all floors exposed.
  function streets(g, map, s, left, right, bottom, top, time) {
    const stone = s >= 3 ? cobbles(g) : '#827d74';
    const wetStone = winter ? '#d7e1e787' : wet ? '#18304560' : '#483c321a';
    const line = (a, b, w, style) => {
      g.beginPath();
      g.moveTo(a[0], -a[1]);
      g.lineTo(b[0], -b[1]);
      g.strokeStyle = style;
      g.lineWidth = w;
      g.stroke();
    };
    g.save();
    g.lineCap = 'round';
    for (const b of map.scenery.blocks) {
      for (const lane of b.lanes) line(lane.from, lane.to, lane.width, stone);
    }
    const square = map.scenery.landmarks.find(l => l.name === 'MARCHÉ');
    if (square) {
      g.save();
      g.translate(square.x, -square.z);
      g.fillStyle = stone;
      g.beginPath();
      g.arc(0, 0, 9, 0, 2 * PI);
      g.fill();
      for (const r of [4, 7.7]) {
        g.strokeStyle = '#c7bc9b';
        g.lineWidth = 0.32;
        g.beginPath();
        g.arc(0, 0, r, 0, PI * 2);
        g.stroke();
      }
      for (const sign of [-1, 1]) {
        if (details) {
          detail(g, 'canvas', -2.5, sign * 6 - 1.5, 5, 3);
        } else
          for (let k = 0; k < 10; k++) {
            g.fillStyle = k % 2 ? '#ded0ac' : sign < 0 ? '#853b32' : '#395851';
            g.fillRect(-2.5 + k * 0.5, sign * 6 - 1.5, 0.51, 3);
          }
        g.fillStyle = '#211b163b';
        g.fillRect(-2.5, sign * 6, 5, 1.5);
      }
      g.restore();
    }
    // All passes share the exact centerlines used by terrain.onRoad.
    // Draw the complete curb network before cutting the crossings through it.
    const roads = map.roads.filter(
      ({ unpaved, pts: [[x, z], [u, v]] }) =>
        !unpaved &&
        Math.max(x, u) + 12 >= left &&
        Math.min(x, u) - 12 <= right &&
        Math.max(z, v) + 12 >= bottom &&
        Math.min(z, v) - 12 <= top
    );
    const pass = (extra, color) => {
      for (const {
        pts: [a, b],
        w
      } of roads)
        line(a, b, w + extra, color);
    };
    pass(5.2, '#564e42');
    const slabs = cityArt && s >= 3 && roads.length > 0;
    if (!slabs && granite && s >= 3) {
      pass(4.8, stone);
      pass(4.8, winter ? '#e7edf1ba' : '#e1cda66b');
    } else pass(4.8, winter ? '#c3c5be' : '#a39a89');
    const layout = slabs && sidewalkJoints(map.roads);
    const joints =
      slabs &&
      layout.joints.filter(([x, z]) => x >= left - 6 && x <= right + 6 && z >= bottom - 6 && z <= top + 6);
    const inset = slabs && sidewalks(g, roads, s, joints, layout) ? 0.5 : 0;
    if (!inset) pass(0.5, '#463f38');
    pass(-inset, stone);
    pass(-inset, wetStone);
    for (const {
      pts: [[x, z], [u, v]],
      tram,
      w
    } of roads) {
      const length = Math.hypot(u - x, v - z);
      g.save();
      g.translate(x, -z);
      g.rotate(Math.atan2(z - v, u - x));
      if (!inset && !tram && length > 24 && s >= 8 && !winter) {
        detail(g, 'drain', length * 0.41, w / 2 - 1.38, 1.15, 1.15);
      }
      if (tram)
        for (const d of [-2.4, -1, 1, 2.4]) {
          g.fillStyle = '#262523';
          g.fillRect(0, d - 0.14, length, 0.28);
          g.fillStyle = '#bab7a8';
          g.fillRect(0, d, length, 0.1);
        }
      if (wet && s > 3)
        for (let i = 0; i < length / 8; i++) {
          const n = x * 73 + z * 31 + i,
            px = length * random(n),
            py = (random(n + 82) - 0.5) * w * 0.72;
          g.fillStyle = '#cedadd38';
          g.beginPath();
          g.ellipse(px, py, 1.2, 0.4, 0.2, 0, 2 * PI);
          g.fill();
          if (!reduced) rainRing(g, px, py, 0.34, (time * 2 + random(n + 16)) % 1);
        }
      g.restore();
    }
    g.restore();
  }
  function district(g, xy, view, map, time = 0) {
    if (!map.scenery) return;
    cutting = !!view.cut;
    prepare();
    if (map.scenery.city || map.scenery.urban) prepareBlocks();
    if (map.scenery.urban || map.scenery.port || map.scenery.city) {
      prepareGardens();
      prepareSigns();
    }
    if (map.scenery.urban) {
      preparePort();
      prepareCars();
    }
    const s = view.ppm,
      [ox, oy] = xy(0, 0);
    const left = view.x0,
      right = left + view.w / s;
    let top = view.z1,
      bottom = top - view.h / s;
    g.save();
    g.translate(ox, oy);
    g.scale(s, s);
    if (map.scenery.urban) {
      const cached =
        g.painters &&
        !wet &&
        g.painters.roads(g, map, s, left, right, bottom, top, materialRevision, streets, BraidGL.release);
      if (!cached) streets(g, map, s, left, right, bottom, top, time);
    }
    if (map.scenery.port) {
      if (wet && s >= 4) {
        for (let i = 0; i < 80; i++) {
          const x = 85 + 320 * random(i + 38),
            z = 86 + 3.3 * (random(i) - 0.5);
          if (x < left - 2 || x > right + 2 || z < bottom - 1 || z > top + 1) continue;
          g.fillStyle = '#859aaa75';
          g.beginPath();
          g.ellipse(x, -z, 0.47 + random(i + 728), 0.32, 0.13, 0, 2 * PI);
          g.fill();
          if (!reduced) rainRing(g, x, -z, 0.39, (time * 1.9 + random(i)) % 1);
        }
      }
      preparePort();
      moorings(g, map, reduced ? 0 : time);
    }
    if (map.scenery.city) {
      prepareRoute(false, true);
      const pavement = s >= 4 ? cobbles(g) : '#827e75';
      function paving(x, z, w, h) {
        if (x + w < left || x > right || z + h < bottom || z > top) return;
        const x1 = Math.max(left, x),
          z1 = Math.max(bottom, z);
        g.fillStyle = winter ? '#c8d2da68' : '#544b3c55';
        for (let j = Math.floor(x1); j < Math.min(right, x + w); j++) {
          const depth = 0.24 + random(j + z) * 0.74;
          g.fillRect(j, -z, 1, depth);
          g.fillRect(j, -z - h - depth, 1, depth);
        }
        for (let j = Math.floor(z1); j < Math.min(top, z + h); j++) {
          const depth = 0.21 + random(j + x) * 0.63;
          g.fillRect(x - depth, -j, depth, 1);
          g.fillRect(x + w, -j, depth, 1);
        }
        g.fillStyle = pavement;
        g.fillRect(x1, -Math.min(top, z + h), Math.min(right, x + w) - x1, Math.min(top, z + h) - z1);
        if (winter) {
          g.fillStyle = '#c7d5e766';
          g.fillRect(x, -z - h, w, h);
        }
        if (wet) {
          g.fillStyle = '#16232d6e';
          g.fillRect(x, -z - h, w, h);
          for (let i = 0; i < 22; i++) {
            const n = x * 475 + z * 36 + i;
            const px = x + w * random(n),
              pz = z + h * random(n + 311);
            if (px < left - 3 || px > right + 3 || pz > top + 3 || pz < bottom - 3) continue;
            g.fillStyle = '#b4cdde49';
            g.beginPath();
            g.ellipse(px, -pz, 0.4 + random(n + 66), 0.14 + random(n + 45) * 0.3, 0.4 * sin(n), 0, 2 * PI);
            g.fill();
            if (s >= 9 && !reduced) rainRing(g, px, -pz, 0.28, (time * 1.9 + random(n + 8)) % 1);
          }
        }
      }
      g.fillStyle = granite && s >= 4 ? pavement : '#726c60';
      for (const rd of map.roads) {
        const [[x, z], [x2, z2]] = rd.pts;
        g.fillRect(x - 6, -z2 - 6, x2 - x + 12, z2 - z + 12);
      }
      const offset = map.scenery.dz || 0;
      g.fillRect(233, -267 - offset, 34, 34);
      if (granite && s >= 4) {
        g.fillStyle = winter ? '#dce3e78c' : '#362c204d';
        for (const {
          pts: [[x, z], [x2, z2]]
        } of map.roads) {
          g.fillRect(x - 6, -z2 - 6, x2 - x + 12, z2 - z + 12);
        }
      }
      for (const rd of map.roads) {
        const [[x, z], [x2, z2]] = rd.pts;
        paving(x - 5, z - 5, x2 - x + 10, z2 - z + 10);
      }
      g.save();
      g.translate(0, -offset);
      bottom -= offset;
      top -= offset;
      paving(234, 234, 32, 32);
      for (const z of [242, 255]) {
        g.fillStyle = winter ? '#bbbfc1' : '#98917f';
        g.fillRect(266, -z - 3, 85, 3);
        g.fillStyle = '#423d3799';
        g.fillRect(266, -z - (z === 242 ? 3 : 0), 85, 0.12);
        if (s > 3) {
          for (let x = 266; x < 351; x += 1.4) {
            g.fillStyle = '#49433d50';
            g.fillRect(x, -z - 3, 0.054, 3);
          }
        }
      }
      paving(195, 219, 8, 70);
      paving(181, 219, 8, 70);
      if (textures[12] && s >= 4) {
        for (const side of [-1, 1]) {
          g.save();
          g.translate(192 + side * 3, -219);
          g.transform(0, -1, -side, 0, 0, 0);
          for (let i = 0; i < 14; i++) g.drawImage(textures[12], i * 5, -3, 5.01, 3);
          if (winter || wet) {
            g.fillStyle = winter ? '#e1eaf28f' : '#11233546';
            g.fillRect(0, -3, 70, 3);
          }
          g.restore();
        }
      }
      if (spans && right > 183 && left < 196) {
        railBed(g, bottom, top, s);
      } else if (right > 188 && left < 196) {
        g.fillStyle = '#454039';
        g.fillRect(189, -500, 6, 500);
        g.fillStyle = '#765847';
        for (let i = Math.max(0, Math.floor(bottom)); i < Math.min(500, top); i++)
          g.fillRect(190.35, -i, 3.3, 0.37);
        for (const x of [191.2, 192.8]) {
          g.fillStyle = '#261e1b';
          g.fillRect(x - 0.08, -500, 0.29, 500);
          g.fillStyle = '#bdb7a7';
          g.fillRect(x, -500, 0.12, 500);
        }
      }
      g.restore();
      bottom += offset;
      top += offset;
    }
    if (town && s > (mobile ? 6 : 2)) {
      if (g.painters && !map.scenery.litter.some(d => d.sprite === 17)) {
        g.painters.district(
          g,
          map.scenery.litter,
          town,
          frames,
          marine,
          portSheet,
          gardens,
          gardenCuts,
          winter,
          left,
          right,
          top,
          bottom
        );
      } else
        for (const d of map.scenery.litter) {
          if (d.x < left - 5 || d.x > right + 5 || d.z < bottom - 5 || d.z > top + 5) continue;
          if (winter && (d.sprite === 6 || d.sprite === 7)) continue;
          g.save();
          g.translate(d.x, -d.z);
          g.rotate(d.a);
          prop(g, d.sprite, -d.size / 2, -d.size / 2, d.size, d.size);
          g.restore();
        }
    }
    g.restore();
  }

  let blocks, blockRequest;
  function prepareBlocks() {
    if (blockRequest) return;
    blockRequest = new Image();
    blockRequest.onload = function () {
      if (blockRequest.naturalWidth === 1254 && blockRequest.naturalHeight === 1254)
        blocks = seasonalProps(blockRequest, false);
    };
    blockRequest.src = 'sprites/terrain/normandy-blocks.webp?v=1';
  }
  function flue(g, x, y, r) {
    if (detail(g, 'stack', x - r, y - r, 2 * r, 2 * r)) return;
    g.save();
    g.translate(x, y);
    disc(g, r, '#3f362f');
    disc(g, r * 0.93, '#b58260');
    g.fillStyle = '#6f503b';
    for (let i = 0; i < 20; i++) {
      g.rotate(PI / 10);
      g.fillRect(0.78 * r, 0, 0.15 * r, 0.023 * r);
    }
    disc(g, r * 0.8, '#653b2b');
    disc(g, r * 0.69, '#191718');
    g.restore();
  }
  function works(g, b, w, h, shade) {
    const s = w / (b.hw + 0.45);
    // Add steel seams and glazed roof lights over the corrugated material.
    const n = Math.max(2, Math.round((2 * w) / (s * 4)));
    const span = (2 * w) / n;
    for (let i = 0; i < n; i++) {
      const x = -w + i * span;
      g.fillStyle = '#312f2d';
      g.fillRect(x, -h, span * 0.07, 2 * h);
      if (b.blockRoof === 2 || i === 0 || i === n - 1) {
        const count = Math.max(2, Math.floor(h / s));
        for (let j = 0; j < count; j++) {
          g.fillStyle = j % 3 ? '#819095' : '#697776';
          const y = -h + ((j + 0.07) * 2 * h) / count;
          if (detail(g, 'glass', x + span * 0.1, y, span * 0.32, (1.84 * h) / count)) continue;
          g.fillRect(x + span * 0.1, y, span * 0.32, (1.84 * h) / count);
          g.fillStyle = '#d6e5d855';
          g.fillRect(x + span * 0.1, y, span * 0.04, (1.84 * h) / count);
        }
      }
    }
    // Paint all shadows first so one stack never darkens another cap.
    if (b.blockRoof !== 3 && b.roofSkin !== 30) return;
    let stacks;
    if (b.roofSkin === 30) stacks = [[3, -4, 1.37]];
    else if (b.district) stacks = [[0, 0, 1.72]];
    else {
      stacks = [
        [-1, -6.9, 1.72],
        [-1, 2.3, 1.72]
      ];
    }
    if (shade) {
      for (const [x, y, r] of stacks) shade(g, x * s, y * s, r * s, w, h, true);
    }
    for (const [x, y, r] of stacks) flue(g, x * s, y * s, r * s);
  }
  function townRoof(g, building, w, h) {
    if (!blocks || building.blockRoof == null) return false;
    const k = building.blockRoof;
    g.save();
    if (building.x % 2) g.scale(-1, 1);
    if (building.z < 250) g.scale(1, -1);
    // Avoid the atlas edges with baked-in chimney sidewalls.
    g.drawImage(blocks, k ? 750 : 128, 5, k ? 490 : 364, 617, -w, -h, w * 2, h * 2);
    g.fillStyle = ['#9658342e', '#1b292f35', '#81775b26', '#3b45252e'][Math.floor(building.x) % 4];
    g.fillRect(-w, -h, 2 * w, 2 * h);
    if (building.shop && building.x % 3) {
      const u = w / 8;
      for (let i = 0; i < 1 + (building.x % 3); i++) {
        const x = (i * 3 - 3) * u,
          y = -0.52 * h;
        if (detail(g, 'glass', x, y, u * 1.8, u * 1.6)) continue;
        g.fillStyle = '#302d2bbd';
        g.fillRect(x, y, u * 1.8, u * 1.6);
        g.fillStyle = '#99afad';
        g.fillRect(x + 0.11 * u, y + 0.09 * u, u * 1.32, u * 1.08);
        g.fillStyle = '#536364';
        g.fillRect(x + 0.72 * u, y, 0.11 * u, u * 1.2);
      }
    }
    g.restore();
    return true;
  }
  // Single painted fascia per name, row-major. Keep lettering upright on both
  // sides of the street. Only the canvas valance reverses with the frontage.
  const signNames = [
    'CAFÉ',
    'ÉPICERIE',
    'PHARMACIE',
    'BOULANGERIE',
    'TABAC',
    'LIBRAIRIE',
    'FLEURISTE',
    'MAIRIE',
    'BANQUE',
    'HÔTEL',
    'CAFÉ DU MARCHÉ',
    'HÔTEL DU NORD',
    'BOUCHERIE',
    'MERCERIE',
    'POSTES',
    'LE PETIT JOURNAL',
    'CAFÉ DU PORT'
  ];
  /* Sign sheet (#1084 review, risk 5). A load that errors, or arrives the wrong size, is not final: the failed
     request is dropped (so prepareSigns can ask again) and the next ask waits out a backoff of 2 s, 8 s, 30 s, then
     60 s, so a missing file is tried about once a minute at most, never in a burst. Each try asks for the same WebP
     under a new query so no cache holds the failure; the old painter draws meanwhile, and a later success paints
     the signs at once (materialRevision). The ?webgl=1 KTX2 copy has its own bounded retry (gl-layer.js), and the
     WebP is what draws while it fails. */
  const SIGN_BACKOFF_MS = [2000, 8000, 30000, 60000];
  let signs,
    signRequest,
    signTries = 0,
    signFailedAt = 0,
    signNow = () => Date.now();
  function prepareSigns() {
    if (!cityArt || signs || signRequest) return;
    if (
      signTries &&
      signNow() - signFailedAt < SIGN_BACKOFF_MS[Math.min(signTries, SIGN_BACKOFF_MS.length) - 1]
    )
      return;
    const request = (signRequest = new Image());
    const fail = () => {
      if (signRequest !== request) return;
      signRequest = null;
      signTries++;
      signFailedAt = signNow();
    };
    request.onload = () => {
      if (request.naturalWidth !== 1024 || request.naturalHeight !== 792) return fail();
      signTries = 0;
      signs = winter ? seasonalProps(request, false) : request;
      materialRevision++;
    };
    request.onerror = fail;
    request.src = 'sprites/terrain/normandy-signs.webp?v=1' + (signTries ? '&r=' + signTries : '');
  }
  function frontage(g, b, w, h) {
    if (!b.shop || w < 24) return;
    const s = w / (b.hw + 0.45);
    const edge = b.shopSide * (h - 1.05 * s);
    const half = Math.min(w * 0.89, 5.7 * s);
    const ink = ['#123e36', '#6a2b22', '#263952', '#5a4325'][b.shopColor];
    g.save();
    g.translate(0, edge);
    const frame = signs ? signNames.indexOf(b.shop) : -1;
    if (frame >= 0) {
      g.fillStyle = '#140e09a8';
      g.fillRect(-half + 0.05 * s, (-0.73 - 0.245 * b.shopSide) * s, 2 * half, 1.62 * s);
      g.drawImage(
        signs,
        (frame % 2) * 512 + 2,
        Math.floor(frame / 2) * 88 + 2,
        508,
        84,
        -half,
        (-0.81 - 0.245 * b.shopSide) * s,
        2 * half,
        1.62 * s
      );
    } else {
      g.fillStyle = '#241e18';
      g.fillRect(-half, -1.08 * s, 2 * half, 2.19 * s);
      g.fillStyle = ink;
      g.fillRect(-half + 0.09 * s, -s, 2 * half - 0.18 * s, 2 * s);
    }
    if (details) {
      g.save();
      g.scale(1, b.shopSide);
      for (let i = 0; i < 3; i++)
        detail(g, 'canvas', -half + (i * 2 * half) / 3, 0.52 * s, (2 * half) / 3, 0.53 * s);
      g.restore();
    } else
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? '#e2d4a9' : ink;
        g.fillRect(-half + (i * half) / 8, b.shopSide > 0 ? 0.61 * s : -s, half / 8, 0.39 * s);
      }
    if (frame < 0) {
      g.fillStyle = '#fff0bb';
      g.font = 'bold ' + Math.max(6, s * 0.97) + 'px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(b.shop, 0, -0.15 * s * b.shopSide, half * 1.86);
    }
    g.restore();
  }
  function panes(g, xy, view, map, time) {
    if ((light !== 'dusk' && light !== 'night') || view.ppm < (mobile ? 6 : 3)) return;
    const s = view.ppm,
      [ox, oy] = xy(0, 0);
    g.save();
    g.translate(ox, oy);
    g.scale(s, s);
    for (const f of map.features) {
      if (
        f.type !== 'sill' ||
        f.openRoom ||
        f.x < view.x0 - 3 ||
        f.x > view.x0 + view.w / s + 3 ||
        f.z > view.z1 + 3 ||
        f.z < view.z1 - view.h / s - 3
      )
        continue;
      const key = f.x + f.z * 13;
      if (random(key) < 0.32) continue;
      g.save();
      g.translate(f.x, -f.z);
      g.rotate(-f.a);
      const halo = g.createRadialGradient(0, 0, 0, 0, 0, 2.4);
      halo.addColorStop(0, '#ffbd528c');
      halo.addColorStop(1, '#feaa3900');
      g.fillStyle = halo;
      g.fillRect(-2.4, -2.4, 4.8, 4.8);
      g.fillStyle = '#422c1c';
      g.fillRect(-f.hw, -0.3, f.hw * 2, 0.6);
      g.fillStyle = '#ffdc8c';
      for (let j = 0; j < 4; j++) {
        g.globalAlpha = 0.68 + 0.24 * random(key + j) + 0.045 * sin((reduced ? 0 : time) * 2 + key);
        g.fillRect(-f.hw + 0.06 + (f.hw * j) / 2, -0.22, f.hw / 2 - 0.11, 0.44);
      }
      g.restore();
    }
    g.restore();
  }

  // Preserve the original port art while spans load, on failure, or with infrastructure off.
  function legacyPier(g, pier) {
    const width = 2 * pier.hw;
    for (let i = 0; i < 10; i++) {
      const x = pier.x - pier.hw,
        y = -pier.end + i * width;
      g.fillStyle = '#594437';
      g.fillRect(x, y, width, width + 0.01);
      if (i === 2 || i === 9) prop(g, 20, x, y, width, width + 0.015);
      else if (portSheet) {
        const sy = 522 + (i % 3) * 10;
        for (let j = 0; j < 2; j++)
          g.drawImage(portSheet, 33, sy, 248, 93, x, y + (j * width) / 2, width, width / 2 + 0.01);
        for (const px of [x + 0.39, x + width - 0.39]) {
          g.fillStyle = '#382518';
          g.beginPath();
          g.arc(px, y + 0.38, 0.26, 0, 2 * PI);
          g.fill();
          g.fillStyle = '#b59b75';
          g.beginPath();
          g.arc(px - 0.04, y + 0.32, 0.19, 0, 2 * PI);
          g.fill();
        }
      }
    }
  }

  function moorings(g, map, time) {
    for (const pier of map.watercourse.piers) {
      if (!infrastructure || !spans) {
        legacyPier(g, pier);
        continue;
      }
      const width = 2 * pier.hw,
        length = pier.end - pier.start,
        count = Math.ceil(length / width),
        step = length / count;
      g.save();
      g.translate(pier.x - pier.hw, -pier.end);
      g.fillStyle = '#594437';
      g.fillRect(0, 0, width, length);
      // Use clean transverse timber. The port sprite includes a bollard and a rope coil.
      for (let i = 0; i < count; i++) {
        g.save();
        g.translate(0, i * step);
        if (i % 2) {
          g.translate(width, 0);
          g.scale(-1, 1);
        }
        const h = step + (i + 1 < count ? 0.02 : 0);
        const offset = Math.floor(80 * random(pier.x + i));
        g.drawImage(spans, 633, 3 + offset, 623, 536, 0, 0, width, h);
        g.restore();
      }
      if (winter || wet) {
        g.fillStyle = winter ? '#dde6efa1' : '#12212d47';
        g.fillRect(0, 0, width, length);
      }
      // Paired pile caps along the outer beams, including the seaward end.
      if (portSheet) {
        for (let i = 0; i <= count; i++) {
          const y = 0.4 + ((length - 0.8) * i) / count;
          for (const x of [0.33, width - 0.33]) {
            if (shadowArt) {
              g.beginPath();
              g.strokeStyle = '#17130e66';
              g.lineWidth = 0.52;
              g.lineCap = 'round';
              g.moveTo(x, y);
              g.lineTo(x + cast[0] * 0.36, y + cast[1] * 0.36);
              g.stroke();
            }
            g.save();
            g.beginPath();
            g.arc(x, y, 0.29, 0, 2 * PI);
            g.clip();
            g.drawImage(portSheet, x < 1 ? 46 : 228, 371, 42, 42, x - 0.3, y - 0.3, 0.6, 0.6);
            g.restore();
          }
        }
      }
      g.restore();
    }
    g.lineWidth = 0.053;
    g.strokeStyle = '#29241c';
    const posts = map.scenery.posts;
    for (let i = 1; !cutting && i < posts.length; i++) {
      const x = posts[i - 1],
        end = posts[i];
      for (const off of [-0.3, 0.3]) {
        g.beginPath();
        g.moveTo(x, -82 + off);
        g.quadraticCurveTo(x + 9, -81 + off + 0.1 * sin(time), end, -82 + off);
        g.stroke();
      }
    }
    // Striped canvas above the café terrace.
    prop(g, 28, 257 + map.scenery.dx, -101, 14, 3.1);
  }

  // The lighthouse's turning beam alone, at `turn` radians (harborLights turns it with time: beamTurn).
  const beamTurn = t => 0.46 * t + 0.5;
  function beamLight(g, turn) {
    g.save();
    g.translate(238, -48);
    g.rotate(turn);
    const beam = g.createLinearGradient(0, 0, 56, 0);
    beam.addColorStop(0, '#fffddde0');
    beam.addColorStop(1, '#ffe9b900');
    g.fillStyle = beam;
    for (let j = 0; j < 12; j++) {
      const spread = 1.9 + j * 0.72;
      g.globalAlpha = 0.067 - j * 0.0046;
      g.beginPath();
      g.moveTo(0, -0.38);
      g.lineTo(56, -spread);
      g.lineTo(56, spread);
      g.lineTo(0, 0.38);
      g.fill();
    }
    g.restore();
  }
  /* The beam for a client that turns it itself (tools/defold): drawn at rest (turn 0), and where it turns
     about and how: { x, z, rate, from } in metres and radians; null where there is none. */
  function harborBeam(g, xy, view, map) {
    if (!(map.scenery && map.scenery.port) || (light !== 'night' && light !== 'dusk')) return null;
    const [ox, oy] = xy(0, 0);
    g.save();
    g.translate(ox, oy);
    g.scale(view.ppm, view.ppm);
    g.translate(map.scenery.dx, 0);
    beamLight(g, 0);
    g.restore();
    return { x: map.scenery.dx + 238, z: 48, rate: reduced ? 0 : 0.46, from: 0.5 };
  }
  // noBeam: without the lighthouse's beam (harborBeam's client draws it).
  function harborLights(g, xy, view, map, time, noBeam) {
    if (view.ppm < 1) return;
    const [ox, oy] = xy(0, 0),
      t = reduced ? 0 : time;
    const night = light === 'night' || light === 'dusk';
    g.save();
    g.translate(ox, oy);
    g.scale(view.ppm, view.ppm);
    function glow(x, y, r, strength) {
      const light = g.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, '#fff0b3');
      light.addColorStop(0.23, '#ffbe5791');
      light.addColorStop(1, '#ff9d4100');
      g.globalAlpha = strength;
      g.fillStyle = light;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    if (night) {
      for (const x of map.scenery.posts) {
        glow(x, -82, 6, 0.76 + 0.035 * sin(t * 4 + x));
        glow(x, -82, 0.62, 1);
        if (wet) {
          for (let j = 0; j < 18; j++) {
            g.globalAlpha = 0.36 * random(j + x);
            g.fillStyle = '#ffd681';
            g.fillRect(x - random(j + x) * 0.8, -84 - 0.28 * j, 0.33 + random(j + 38), 0.13);
          }
        }
      }
      g.translate(map.scenery.dx, 0);
      for (const [x, z] of [
        [260, 98],
        [264, 98],
        [268, 98],
        [242, 99],
        [294, 94]
      ]) {
        glow(x, -z, 4, 0.68);
        g.fillStyle = '#ffdf86';
        g.fillRect(x - 0.6, -z, 1.2, 0.29);
      }
      if (!noBeam) beamLight(g, beamTurn(t));
      glow(238, -48, 5, 0.88);
    }
    // Gulls trace staggered ellipses over the tide line. No flight path reads unit positions.
    if (!night && !reduced && weather !== 'storm') {
      for (let j = 0; j < 7; j++) {
        const a = 0.14 * t + j * 0.18;
        const x = 236 + 23 * cos(a) + 4 * sin(j * 3),
          y = -38 + 12 * sin(a) + 4 * cos(j * 5);
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(12 * cos(a), -23 * sin(a)) + PI / 2);
        g.globalAlpha = 0.87;
        g.strokeStyle = '#f7f3df';
        g.lineWidth = 0.12;
        const span = 0.65 + 0.18 * cos(t * 5 + j);
        g.beginPath();
        g.moveTo(-span, 0.16);
        g.quadraticCurveTo(-0.29, -0.2, 0, 0);
        g.quadraticCurveTo(0.29, -0.2, span, 0.16);
        g.stroke();
        g.restore();
      }
    }
    g.restore();
  }

  function air(g, xy, view, map, time) {
    if (!map.scenery || view.ppm < (mobile ? 5 : 2)) return;
    const s = view.ppm,
      t = reduced ? 0 : time;
    const visible = (x, z) =>
      x >= view.x0 - 10 &&
      x <= view.x0 + view.w / s + 10 &&
      z <= view.z1 + 10 &&
      z >= view.z1 - view.h / s - 10;
    g.save();

    if (map.scenery.region === 'desert' && !reduced && !wet && !winter && weather !== 'snow') {
      const lo = Math.floor((view.x0 - 25) / 32),
        hi = Math.ceil((view.x0 + view.w / s) / 32);
      for (let i = lo; i <= hi; i++)
        for (let j = Math.floor((view.z1 - view.h / s) / 16) - 1; j <= view.z1 / 16; j++) {
          const n = i * 931 + j;
          const u = (random(n) + t * 0.135) % 1;
          const [px, py] = xy(i * 32 + 24 * u, j * 16 + random(n + 15) * 16 + 1.6 * u);
          g.globalAlpha = Math.sin(u * PI) * 0.26;
          const dust = g.createRadialGradient(px, py, 0, px, py, 8 * s);
          dust.addColorStop(0, '#ffdfad');
          dust.addColorStop(1, '#ffdfad00');
          g.fillStyle = dust;
          g.fillRect(px - 8 * s, py - 8 * s, 16 * s, 16 * s);
        }
    }
    const fountain = map.scenery.urban
      ? map.scenery.landmarks.find(l => l.name === 'MARCHÉ')
      : map.scenery.city
        ? { x: 250, z: 250 + map.scenery.dz }
        : null;
    if (fountain && visible(fountain.x, fountain.z)) {
      const [cx, cy] = xy(fountain.x, fountain.z);
      g.lineWidth = 0.044 * s;
      g.strokeStyle = '#dbf6ec';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.45 + i / 3) % 1;
        g.globalAlpha = 0.5 * (1 - k);
        g.beginPath();
        g.arc(cx, cy, s * (0.83 + 1.98 * k), 0, 2 * PI);
        g.stroke();
      }
    }
    for (const [x, z] of map.scenery.smoke) {
      if (map.damage && map.buildingAt(x, z)?.collapsed) continue;
      if (!visible(x, z)) continue;
      for (let i = 0; i < 14; i++) {
        const k = (t * 0.15 + i / 14) % 1;
        const [a, b] = xy(x + k * 5 + 0.42 * sin(t + i), z + k * 5);
        const r = s * (1 + k * 2.4);
        const cloud = g.createRadialGradient(a, b, 0, a, b, r);
        cloud.addColorStop(0, '#161b19aa');
        cloud.addColorStop(1, '#27282000');
        g.globalAlpha = 0.53 * (1 - k);
        g.fillStyle = cloud;
        g.fillRect(a - r, b - r, 2 * r, 2 * r);
        if (!wet && !winter && x !== 192 && x > 100 && x !== 297) {
          g.globalAlpha = 1 - k;
          g.fillStyle = '#ffac44';
          g.fillRect(a, b, 0.055 * s, 0.09 * s);
        }
      }
    }
    for (const f of map.features) {
      if (f.type !== 'hedge' || f.h < 4 || !visible(f.x, f.z)) continue;
      const [x, y] = xy(f.x, f.z);
      if (weather === 'clear' && ['sunset', 'dawn'].includes(light)) {
        const ray = g.createLinearGradient(x, y, x + 9 * s, y + 9 * s);
        ray.addColorStop(0, '#ffdc9077');
        ray.addColorStop(1, '#ffe6aa00');
        g.globalAlpha = 0.49 + 0.06 * sin(t + f.x);
        g.fillStyle = ray;
        for (const dx of [-2, 0, 1]) {
          g.beginPath();
          g.moveTo(x + dx * s, y);
          g.lineTo(x + (dx + 8) * s, y + 10 * s);
          g.lineTo(x + (dx + 11) * s, y + 10 * s);
          g.fill();
        }
        const r = 1.5 * s;
        const glint = g.createRadialGradient(x, y, 0, x, y, r);
        glint.addColorStop(0, '#fff6b8bb');
        glint.addColorStop(1, '#ffc45700');
        g.fillStyle = glint;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
        if (f.x % 3 === 0) {
          g.lineWidth = 0.07 * s;
          g.strokeStyle = '#ffca6c66';
          g.beginPath();
          g.arc(x + 3 * s, y + 3 * s, 0.75 * s, 0, PI * 2);
          g.stroke();
        }
      }
      if (wet || winter || weather === 'snow') continue;
      for (let i = 0; i < 11; i++) {
        const k = (0.18 * t + random(f.x + i)) % 1;
        g.globalAlpha = 0.78 * sin(PI * k);
        g.fillStyle = autumn ? '#e89a40' : '#f5dfab';
        const d = (autumn ? 0.14 : 0.05) * s;
        g.fillRect(x + (k * 7 + sin(i) * 2) * s, y + (k * 5 + sin(i + t) * 0.5) * s, d, d * 0.69);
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
  function prepareHaze() {
    if (!haze) {
      haze = surface(320, 160);
      const fog = haze.getContext('2d');
      for (let i = 0; i < 25; i++) {
        const x = random(i) * 320,
          y = random(i + 42) * 160;
        for (const dx of [-320, 0, 320]) {
          const cloud = fog.createRadialGradient(x + dx, y, 0, x + dx, y, 57);
          cloud.addColorStop(0, weather === 'mist' ? '#eff0df48' : '#dee5ed1e');
          cloud.addColorStop(1, '#dee5ed00');
          fog.fillStyle = cloud;
          fog.fillRect(0, 0, 320, 160);
        }
      }
    }
    return haze;
  }
  let gradeTile, flashTile, aspect;
  function nativeAtmosphere(g, w, h, t, ratio) {
    // These textures depend only on the aspect ratio. Reuse their sources after resize.
    const update = aspect !== w / h;
    aspect = w / h;
    const tint = {
      rain: '#243d5452',
      storm: '#0d213888',
      overcast: '#58647844',
      mist: '#d6d8c720',
      snow: '#becbda40'
    }[weather];
    const grade = grades[light];
    const storm = weather === 'storm' && !reduced;
    if (update && (grade || storm)) {
      const raster = (tile, radial) => {
        const c = tile || surface(256, 256);
        const b = c.getContext('2d');
        b.setTransform(256 / w, 0, 0, 256 / h, 0, 0);
        b.clearRect(0, 0, w, h);
        const gradient = radial
          ? b.createRadialGradient(0.27 * w, 0, 0, 0.27 * w, 0, w + h)
          : b.createLinearGradient(0, 0, w * 0.82, h);
        (radial ? ['#ebf5ff', '#779fec'] : grade).forEach((color, i) =>
          gradient.addColorStop(radial ? i : i / 2, color)
        );
        b.fillStyle = gradient;
        b.fillRect(0, 0, w, h);
        return c;
      };
      if (grade) gradeTile = raster(gradeTile, false);
      if (storm) flashTile = raster(flashTile, true);
    }
    const phase = (t % 17) - 3;
    const flash = storm &&
      phase >= 0 &&
      phase < 1.1 && { art: flashTile, alpha: 0.39 * Math.min(1, phase / 0.09) * (1 - phase / 1.1) ** 2 };
    const fog =
      (weather === 'mist' || weather === 'storm' || weather === 'snow' || light === 'dawn') && prepareHaze();
    g.painters.atmosphere(g, w, h, ratio, t, gradeTile, tint, flash, fog);
    if (wet || weather === 'snow') {
      const gust = weather === 'storm';
      g.painters.weather(
        g,
        w,
        h,
        ratio,
        t,
        wet,
        gust,
        Math.min(mobile ? 245 : 950, Math.floor((w * h) / (gust ? 950 : 1800))),
        random
      );
    }
  }
  function atmosphere(g, w, h, time, ratio) {
    if (light === 'noon' && weather === 'clear') return;
    const t = reduced ? 0 : time;
    if (g.painters) return nativeAtmosphere(g, w, h, t, ratio);
    g.save();
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (weather !== 'clear') {
      g.fillStyle = {
        rain: '#243d5452',
        storm: '#0d213888',
        overcast: '#58647844',
        mist: '#d6d8c720',
        snow: '#becbda40'
      }[weather];
      g.fillRect(0, 0, w, h);
    }
    // One soft pulse, tied to scene time so a paused storm stays still.
    if (weather === 'storm' && !reduced) {
      const phase = (time % 17) - 3;
      if (phase >= 0 && phase < 1.1) {
        const flash = g.createRadialGradient(0.27 * w, 0, 0, 0.27 * w, 0, w + h);
        flash.addColorStop(0, '#ebf5ff');
        flash.addColorStop(1, '#779fec');
        g.globalAlpha = 0.39 * Math.min(1, phase / 0.09) * (1 - phase / 1.1) ** 2;
        g.fillStyle = flash;
        g.fillRect(0, 0, w, h);
        g.globalAlpha = 1;
      }
    }
    if (grades[light]) {
      const gradient = g.createLinearGradient(0, 0, w * 0.82, h);
      grades[light].forEach((c, i) => gradient.addColorStop(i / 2, c));
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
    }
    if (weather === 'mist' || weather === 'storm' || weather === 'snow' || light === 'dawn') {
      prepareHaze();
      const offset = Math.floor(((t * 0.018) % 1) * w);
      g.drawImage(haze, offset - w, 0, w, h);
      g.drawImage(haze, offset, 0, w, h);
    }
    if (wet || weather === 'snow') {
      const gust = weather === 'storm';
      const count = Math.min(mobile ? 245 : 950, Math.floor((w * h) / (gust ? 950 : 1800)));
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
  function relief(g, xy, s, bounds, w, h, region) {
    const sand = region === 'desert';
    if (sand || region === 'ardennes') loadSeasons();
    g.save();
    if (sand || region === 'ardennes') {
      g.globalAlpha = sand ? 0.96 : winter ? 0.48 : 0.18;
      g.fillStyle = pattern(g, sand ? 1 : 2, xy(0, 0), 21 * s, 0.33, sand ? '#d3ae7d' : '#d6e1e7');
      g.fillRect(0, 0, w, h);
    }
    if (sand || region === 'tuscany') {
      g.globalAlpha = 1;
      g.fillStyle = sand ? '#e2a35839' : '#b8964245';
      g.fillRect(0, 0, w, h);
      // Shaded dune ridges and agricultural terraces in world coordinates.
      for (let z = 0; z <= 540; z += sand ? 37 : 23) {
        if (z < bounds.z0 - 32 || z > bounds.z1 + 32) continue;
        for (const sign of [-1, 1]) {
          g.beginPath();
          for (let x = Math.floor(bounds.x0 / 2) * 2 - 6; x < bounds.x1 + 8; x += 2) {
            const y = z + 14 * sin(x / 48 + z / 60) + 3 * sin(x / 17 + z / 22) + sign * 0.7;
            g.lineTo(...xy(x, y));
          }
          g.strokeStyle = sign > 0 ? '#fff0ba36' : '#50341549';
          g.lineWidth = (sand ? 2.8 : 1.3) * s;
          g.stroke();
        }
      }
    }
    g.restore();
  }
  root.BraidClimate = {
    courts,
    relief,
    sandReady: () => textures[1],
    enabled,
    mobile,
    finish,
    tileable,
    seasonalProps,
    still: reduced,
    choices,
    options,
    foliage,
    meadow,
    shore,
    course,
    atmosphere,
    district,
    moving,
    // A water material (0 water, 1 sand, 2 snow, 4 grass, 9 waves, 10 river bed, 11 foam), once its sheet is in.
    waterTexture: k => {
      loadSeasons();
      prepareRoute(false, false);
      return textures[k];
    },
    prop,
    air,
    prepare,
    panes,
    detail,
    garden,
    gardensReady: () => !!gardens,
    cityArt,
    car,
    carsReady: () => !!cars,
    cast,
    shadowArt,
    materialRevision: () => materialRevision,
    works,
    townRoof,
    frontage,
    blocksReady: () => blocks,
    harborLights,
    harborBeam,
    portReady: () => portSheet,
    townReady: () => town,
    // Checks only: the sign sheet's retry state, and its clock.
    signState: () => ({ loaded: !!signs, tries: signTries, waiting: !!signRequest }),
    signClock: fn => (signNow = fn),
    harvest: !winter && !spring,
    surfaceReady: () => textures[winter ? 2 : 3]
  };
})(globalThis);
