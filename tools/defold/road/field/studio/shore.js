// Normandy intertidal layer. World inputs are in metres east and south.
// The front and rear edges of the beach follow the campaign chart itself.
// Everything below is deterministic surface art, independent of the battle RNG.
(function (root) {
  'use strict';
  const { min, max, abs, sin, cos, sqrt, hypot, PI } = Math;
  const clamp = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  function ramp(x) {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  }
  function rng(seed) {
    let state = seed | 0;
    return () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  }
  function water(chapter, x) {
    const X = x * 1.6;
    return (
      93.75 +
      0.625 * ((chapter === 1 ? 150 : 80) + 5 * sin(X * 0.019) + 2.3 * cos(X * 0.078) + 1.25 * sin(X * 0.136))
    );
  }
  function shingle(chapter, x) {
    const X = x * 1.6;
    return 93.75 + 0.625 * ((chapter === 1 ? 324 : 153) + 8 * sin((X - 385) * 0.019) + 3.4 * cos(X * 0.058));
  }
  function bluff(x) {
    const X = x * 1.6;
    return (
      93.75 +
      0.625 * (394 + 6 * cos(X * 0.03) - 12 * sin((X - 36) * 0.018) + 4 * sin(X * 0.08) + 2 * cos(X * 0.11))
    );
  }
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  // Read a grayscale relief from each in-game tile, at equal resolution.
  const sources = new WeakMap();
  function materials(art) {
    let t = sources.get(art);
    if (t) return t;
    const g = canvas(512, 512).getContext('2d', { willReadFrequently: true });
    function frame(name, x, y, width) {
      const img = art['normandy-' + name];
      const v = new Float32Array(512 * 512);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, x, y, width, width, 0, 0, 512, 512);
      const p = g.getImageData(0, 0, 512, 512).data;
      for (let i = 0, j = 0; i < p.length; i += 4, j++) v[j] = p[i] * 0.25 + p[i + 1] * 0.5 + p[i + 2] * 0.25;
      return v;
    }
    t = {
      sea: frame('tide', 0, 0, 627),
      foam: frame('tide', 0, 627, 627),
      pebbles: frame('tide', 627, 0, 627),
      soil: frame('earth', 0, 0, 1254),
      tuft: frame('grass', 0, 0, 1254)
    };
    sources.set(art, t);
    return t;
  }
  function at(img, u, v) {
    return img[((u | 0) & 511) + (((v | 0) & 511) << 9)];
  }
  // Precompute continuous noise for drift lines, tidal bars and mottled dunes.
  const grid = new Float32Array(65536);
  const seed = rng(149531);
  for (let k = 0; k < grid.length; k++) grid[k] = seed() * 2 - 1;
  function noise(x, y) {
    x += 1024;
    y += 1024;
    const ix = x | 0,
      iy = y | 0,
      a = ix & 255,
      b = (ix + 1) & 255,
      c = (iy & 255) << 8,
      d = ((iy + 1) & 255) << 8;
    x -= ix;
    y -= iy;
    const f = x * x * (3 - 2 * x),
      g = y * y * (3 - 2 * y);
    const s = grid[a + c] * (1 - f) + grid[b + c] * f,
      t = grid[a + d] * (1 - f) + grid[b + d] * f;
    return s * (1 - g) + t * g;
  }
  // A short, white lip and a wider, broken band of entrained bubbles behind.
  function crest(d, w) {
    const u = d / w;
    if (u > 0) return max(0, 1 - u * 2.6);
    return 1 / (1 + u * u * 0.86);
  }
  function make(art, chapter, width) {
    const t = materials(art),
      one = chapter === 1;
    const top = one ? 187.5 : 143.75;
    const height = Math.ceil(width * (one ? 0.823 : 0.719));
    const sheet = canvas(width, height);
    const g = sheet.getContext('2d');
    const density = width / 500,
      step = 1 / density;
    const image = g.createImageData(width, height),
      p = image.data;
    const rand = rng(84012 + chapter * 2321);
    const shore = [],
      bank = [],
      ridge = [],
      ridgeWidth = [],
      fronts = [];
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) * step;
      const rough = 0.31 * noise(x * 1.2, 3) + 0.15 * noise(x * 3.6, 41);
      const y = water(chapter, x),
        smooth = top + 3.2 * sin(x * 0.0304);
      shore.push(y + rough);
      bank.push(shingle(chapter, x) + noise(x * 0.76, 295) * 0.75 + rough);
      ridge.push(bluff(x));
      ridgeWidth.push(23.5 + 6 * sin(x * 0.064));
      fronts.push([
        0.42 * rough + y + 0.49 * noise(13, x * 0.37),
        smooth * 0.56 + y * 0.44 - 5.5 + 1.63 * noise(x * 0.053, 38) + 0.44 * noise(x * 0.48, 74),
        smooth * 0.55 + y * 0.45 - 14 + 2.48 * sin(x * 0.097) + 1.35 * noise(7, x * 0.12),
        smooth * 0.35 + y * 0.65 - 26 + 3.95 * sin(x * 0.066) + 1.9 * noise(71, x * 0.094),
        smooth - 41 + 3.6 * noise(19, x * 0.027) + 3.59 * sin(x * 0.12),
        0.93 + 0.23 * sin(x * 0.29) + 0.41 * noise(91, x * 0.047),
        0.79 + 0.42 * noise(x * 0.082, 197),
        0.4 + 0.73 * noise(x * 0.05, 121),
        0.21 + 0.9 * noise(x * 0.054, 221),
        0.03 + 0.55 * noise(x * 0.099, 24)
      ]);
    }
    let k = 0;
    for (let j = 0; j < height; j++) {
      const y = (j + 0.5) * step;
      for (let i = 0; i < width; i++, k += 4) {
        const x = (i + 0.5) * step,
          d = y - shore[i],
          e = y - bank[i];
        let r = 0,
          b = 0,
          h = 0,
          a = 255;
        const dr = rand() - 0.5;
        const fine = noise(x * 0.67, y * 0.9);
        const detail = noise(x * 0.21 + 59, y * 0.34);
        const mid = noise(x * 0.091, y * 0.145);
        const broad = noise(x * 0.026, y * 0.05);
        if (d < 1.8) {
          // Two offset patches of open sea displace one another; only the
          // surf band samples the close-up lace in the tide atlas.
          const u = x + 1.62 * broad + 0.51 * mid + 0.13 * detail + 2.7 * noise(x * 0.012 + 41, y * 0.013);
          const v = y + 1.2 * mid + 0.35 * detail + 0.19 * fine + 2.2 * noise(x * 0.013, y * 0.016 + 72);
          const sea = at(t.sea, 5 * u + 0.94 * v + 1000, 6 * v - 0.4 * u + 400);
          const chop = at(t.sea, 8 * u - 1.35 * v + 2200, 10 * v + 2.3 * u + 600);
          let l = (sea - 59) * 0.79 + (chop - 59) * 0.43 + dr * 9;
          const sandbar = noise(x * 0.012 + 20, y * 0.045) * 0.66 + broad * 0.33 + mid * 0.18;
          const zone = ramp((d + 82 + 14 * sandbar) * 0.013);
          const bay = ramp((d + 26 + 5 * broad) / 30);
          const shift = sandbar * 12 + 7 * noise(x * 0.029, 117 + y * 0.015);
          l = l * (1 - 0.36 * zone) + shift;
          r = 32 + 35 * zone + 40 * bay + l;
          h = 57 + 53 * zone + 19 * bay + l;
          b = 66 + 49 * zone + 8 * bay + l;
          if (d > -55) {
            const film = at(t.foam, 5.8 * u - 2.8 * v + 1200, 8.6 * v + 1.4 * u + 813);
            const swash = at(t.foam, 7.4 * y + 2.1 * u + 195, 10.2 * u + v * 1.6 + 137);
            const holes = clamp((film - 30) * 0.0064) * 0.74 + clamp((swash - 38) * 0.0088) * 0.33;
            const front = fronts[i];
            const ripple = 0.39 * detail + 0.42 * fine + 0.3 * dr + 0.45 * mid;
            const d0 = y - front[0] + 0.47 * ripple;
            const d1 = y - front[1] + ripple;
            const d2 = y - front[2] + 1.35 * ripple + 0.32 * mid;
            const d3 = y - front[3] + 1.65 * ripple + 0.4 * broad;
            const d4 = y - front[4] + 1.9 * ripple + mid;
            const f0 = crest(d0, 1.15) * front[5],
              f1 = crest(d1, 2.86) * front[6],
              f2 = crest(d2, 2.05) * max(0, front[7]),
              f3 = crest(d3, 1.94) * max(0, front[8]),
              f4 = crest(d4, 1.57) * max(0, front[9]);
            const suds = ramp((d + 38) / 34) * 0.34 + ramp((d + 9) / 7) * 0.31;
            const froth = clamp(
              (f0 + f1 + f2 + f3 + f4) * (0.73 + holes * 0.78 + sea * 0.002 + dr * 0.3) +
                suds * holes +
                max(0, (chop - 118) * 0.005)
            );
            const dark =
              1 -
              0.24 * (crest(d1 - 1.2, 1.12) + crest(d2 - 1.55, 1.41) * 0.8 + crest(d3 - 1.55, 1.4) * 0.45);
            const bubbles = 233 + 24 * holes + dr * 18;
            r = r * dark * (1 - froth) + bubbles * froth;
            h = h * dark * (1 - froth) + (bubbles + 4) * froth;
            b = b * dark * (1 - froth) + (bubbles + 2) * froth;
          }
        }
        if (d > -0.75 && e < 14) {
          // Beach face. Warm dry quartz, damp drift lines, slate and broken flint.
          const grit = at(t.soil, x * 14 + y * 1.2, y * 15 - x * 1.1 + 780) - 101;
          const stone = at(t.pebbles, 700 + x * 16 - 3 * y, y * 13 + 1.3 * x) - 71;
          const face = d / (bank[i] - shore[i]);
          const streak = noise(x * 0.041 + 132, y * 0.45 + detail * 0.58 + mid);
          const damp =
            1 - ramp((face - 0.11) * 4.2 + 0.16 * broad + 0.11 * mid + 0.059 * detail + 0.05 * streak);
          const salt = 1 - ramp((d - 2 + mid * 3 + detail * 1.3 + fine * 0.62 + dr * 0.6) / 7);
          const gravel = ramp((e + 11 + 3 * mid + 3 * broad + 1.6 * detail + fine) * 0.115);
          const chip = at(t.soil, x * 5.34 - y * 2.15 + 800, y * 6.3 + x * 3) - 101;
          const silt =
            3 * mid +
            6 * broad +
            3.4 * detail +
            5 * fine +
            dr * 18 +
            grit * 0.55 +
            chip * 0.28 +
            streak * (2 + damp * 6);
          const beachLight = silt - 44 * damp - 9 * salt - 11 * gravel + gravel * stone * 0.63;
          const mixed = clamp((d + 0.2) * 1.6 + dr * 0.21 + fine * 0.53 + detail * 0.24);
          r = r * (1 - mixed) + (204 + beachLight - salt * 17) * mixed;
          h = h * (1 - mixed) + (181 + beachLight + 8 * damp + 2 * salt) * mixed;
          b = b * (1 - mixed) + (139 + beachLight + 21 * damp + 23 * salt) * mixed;
          if (e > -10) {
            const shift = e + 0.94 * detail + 1.9 * mid + fine * 0.78 + 0.5 * dr;
            const pebbles = ramp((shift + 6) * 0.25);
            const sun = ramp((shift + 6) * 0.22) - ramp((shift + 0.8) * 0.26);
            const tuft = at(t.tuft, x * 15, y * 16) - 71;
            const rubble = -54 * pebbles + 35 * sun + pebbles * (tuft * 1.38 - 7 * mid);
            const marram = ramp((shift - 1.1) * 0.32 + tuft * 0.024 + 0.31 * detail);
            r += rubble - 34 * marram;
            h += rubble - 1 * marram;
            b += rubble - 6 * marram;
            a = 255 * (1 - ramp((shift - 3.6) * 0.15));
          }
        } else if (e >= 14) a = 0;
        if (e > 12) {
          // Eroded bluff faces and the opening of the Vierville draw.
          // In the second chapter follow two elongated arcs instead of a
          // single horizontal scarp, allowing the road to climb between them.
          let dist;
          if (one) dist = (y - ridge[i]) / ridgeWidth[i];
          else {
            const east = x > 253;
            const cx = east ? 509.4 : -6.25,
              cy = east ? 261.25 : 318.125;
            const ax = east ? 233.75 : 253.75,
              ay = east ? 45.625 : 85;
            const dx = (x - cx) / ax,
              dy = min(0, (y - cy) / ay);
            const n = sqrt(dx * dx + dy * dy),
              L = 1 / sqrt((dx / ax) ** 2 + (dy / ay) ** 2 + 1e-8);
            dist = ((1 - n) * n * L + (east ? 1 : 0)) / (east ? 19.5 : 24);
            if (y > cy) dist -= (y - cy) * 0.009;
            if ((east && y > cy + 22) || (!east && y > cy + 13)) dist = -3;
          }
          if (dist > -0.76 && dist < 1.83) {
            const u =
              dist +
              0.055 * fine +
              0.047 * detail +
              0.09 * mid +
              0.064 * broad +
              0.047 * noise(x * 0.45 + 78, y * 0.13);
            const ledge = ramp((u + 0.25) * 2.6) * (1 - ramp((u - 0.91) * 2.4));
            const crest = ramp((u - 0.61) * 2.8) * (1 - ramp((u - 0.99) * 3));
            const shaft = noise(x * 0.26 + 0.48 * mid, y * 0.045 + 143);
            const spine = noise(x * 0.87 + 0.68 * mid, y * 0.072 + 177);
            const tuft = at(t.tuft, x * 12 + 180, y * 11) - 71;
            const dust = at(t.soil, x * 9 + y * 1.9, y * 7 - x * 1.32 + 930) - 101;
            const weathering = 7 * detail + 20 * shaft + 11 * spine + 5 * fine + dr * 14 + 12 * broad;
            const rock =
              ramp(0.69 + shaft * 0.65 + (0.29 + u) * 0.11 + fine * 0.18 + mid * 0.3) * (1 - 0.6 * crest);
            const light = weathering + 43 * crest + tuft * 0.75 + dust * 0.84;
            r = 99 + 49 * rock + light;
            h = 104 + 16 * rock + light;
            b = 56 + 35 * rock + light;
            a = 251 * ledge * ramp((e - 12) / 6) * (one ? 1 : ramp(((x > 253 ? 276 : 329) - y) / 11));
          } else a = 0;
        }
        p[k] = r;
        p[k + 1] = h;
        p[k + 2] = b;
        p[k + 3] = a;
      }
    }
    g.putImageData(image, 0, 0);
    g.scale(density, density);
    details(g, chapter, width);
    return sheet;
  }
  function details(g, chapter, width) {
    const rand = rng(chapter * 653 + 90187),
      one = chapter === 1;
    const count = width < 650 ? 0.16 : 1;
    const pebble = ['#483e33', '#796953', '#706c57', '#9d8f72', '#d2b993', '#58534c', '#f4e0b1'];
    const drift = ['#43372c', '#685942', '#383529', '#595036', '#6c5941'];
    const choose = a => a[(rand() * a.length) | 0];
    const scatter = () => rand() + rand() + rand() - 1.5;
    const rock = (x, y, r, color) => {
      g.fillStyle = '#241d1969';
      g.fillRect(x + 0.33 * r, y + 0.4 * r, r, r * 0.79);
      g.fillStyle = color;
      g.fillRect(x, y, r, r * 0.76);
      if (r > 0.3) {
        g.fillStyle = '#fff3cd8a';
        g.fillRect(x + 0.07 * r, y, r * 0.79, r * 0.23);
      }
    };
    function trace(p, w, colour) {
      g.lineWidth = w;
      g.strokeStyle = colour;
      g.stroke(p);
    }
    g.lineJoin = 'round';
    g.lineCap = 'round';
    // Short crests, with dark lee faces and broken points of reflected light.
    for (let j = 0; j < 430 * count; j++) {
      const x = rand() * 500,
        y = rand() * (water(chapter, x) - 24);
      const u = 1.8 + rand() * 8,
        slope = rand() * 0.65 - 0.3;
      g.globalAlpha = 0.2 + rand() * 0.32;
      for (let i = 0; i < u; i += 0.09 + rand() * 0.36) {
        const dy = y + i * slope + sin((i / u) * PI) * 0.59 + scatter() * 0.36;
        g.fillStyle = '#1a2621a4';
        g.fillRect(x + i, dy + 0.22, 0.47, 0.22);
        g.fillStyle = '#e5fcf4';
        g.fillRect(x + i, dy, 0.2 + rand() * 0.6, 0.12 + rand() * 0.21);
      }
    }
    // Low wind ripples become discontinuous parallel marks at low tide.
    for (let j = 0; j < (one ? 130 : 55) * count; j++) {
      const x = rand() * 512 - 12,
        d = water(chapter, x);
      const y = d + 6 + rand() * (shingle(chapter, x) - d - 12);
      const angle = rand() * 0.52 - 0.29;
      g.save();
      g.translate(x, y);
      g.rotate(angle);
      const n = 3 + rand() * 7,
        offset = rand() * 7;
      for (let k = 0; k < n; k++) {
        const L = 4 + rand() * 14,
          a = rand() * 4;
        const p = new Path2D();
        for (let u = 0; u <= L; u += 0.53) {
          const v = k * 0.46 + sin(u * 0.32 + offset + k * 0.4) * 0.45 + scatter() * 0.14;
          p.lineTo(a + u, v);
        }
        g.globalAlpha = 0.021 + rand() * 0.064;
        trace(p, 0.23, '#f8e5c0');
        g.translate(0, 0.17);
        trace(p, 0.19, '#644833');
        g.translate(0, -0.17);
      }
      g.restore();
    }
    // Drift lines and isolated tangles of kelp.
    for (let j = 0; j < (one ? 120 : 78) * count; j++) {
      const x = rand() * 500,
        edge = water(chapter, x);
      const height = shingle(chapter, x) - edge;
      const y = edge + 8 + rand() ** 1.7 * (height - 16);
      const len = 3 + rand() * 9;
      for (let k = 0; k < len * 2; k++) {
        const sx = rand() * len,
          sy = sin(0.57 * sx) * 0.42 + scatter() * 1.45;
        g.globalAlpha = 0.48 + rand() * 0.3;
        rock(x + sx, y + sy, 0.14 + rand() ** 3 * 0.38, rand() < 0.25 ? choose(pebble) : choose(drift));
      }
      if (rand() < 0.52) {
        g.save();
        g.translate(x, y);
        g.rotate(rand() * 2 - 0.94);
        const w = 0.4 + rand() * 2.26;
        g.globalAlpha = 0.71;
        g.fillStyle = '#352618';
        g.fillRect(0.07, 0.08, w + 0.15, 0.29);
        g.fillStyle = '#a07e5b';
        g.fillRect(0, 0, w, 0.25);
        g.fillStyle = '#e0c493';
        g.fillRect(0, 0, w, 0.09);
        g.restore();
      }
    }
    g.globalAlpha = 0.58;
    for (let i = 0; i < (one ? 5750 : 2820) * count; i++) {
      const x = rand() * 500,
        d = water(chapter, x),
        y = d + rand() * (shingle(chapter, x) - d);
      const r = 0.05 + rand() ** 3 * 0.32;
      g.fillStyle = choose(pebble);
      g.fillRect(x, y, r * 1.36, r);
    }
    // Mark the high-water line in scattered shingle. No collision here.
    for (let j = 0; j < 12360 * count; j++) {
      const x = rand() * 500,
        y = shingle(chapter, x);
      const spread = 2.8 + 1.7 * sin(x * 0.089) + 1.5 * cos(x * 0.31);
      const sy = y - 2 + scatter() * spread + (rand() < 0.14 ? -rand() * 8 : 0);
      const r = 0.14 + rand() ** 3 * 0.33;
      g.globalAlpha = 0.4 + rand() * 0.39;
      rock(x, sy, r, choose(pebble));
    }
    // Thin dark clefts and angular occlusion at the edge of the bluffs.
    for (let k = 0; k < 470 * count; k++) {
      const x = rand() * 500;
      let a = x,
        y = bluff(x),
        u = 0,
        v = 23.5 + 6 * sin(x * 0.064);
      if (!one) {
        const east = x > 258,
          t = (x / 500) * 3.1;
        if (east) {
          a = 509.4 - 233.75 * sin(t - 1.56);
          y = 261.25 - 45.625 * cos(t - 1.56);
          u = 17 * sin(t - 1.56);
          v = 18 * cos(t - 1.56);
        } else {
          a = -6.25 + 253.75 * sin(t);
          y = 318.125 - 85 * cos(t);
          u = -22 * sin(t);
          v = 22 * cos(t);
        }
      }
      const n = 0.16 + rand() * 0.81;
      const p = new Path2D();
      for (let f = n * 0.32; f < n; f += 0.037) {
        p.lineTo(a + u * f + scatter() * 0.55, y + v * f + scatter() * 0.64);
      }
      g.globalAlpha = 0.06 + rand() * 0.14;
      trace(p, rand() * 0.64 + 0.35, '#2f281e');
      g.translate(-0.43, -0.1);
      trace(p, 0.39, '#f7e0a6');
      g.translate(0.43, 0.1);
      g.globalAlpha = 0.65;
      for (let j = 0; j < 5; j++) {
        rock(a + scatter() * 2.8, y + scatter() * 1.8, 0.16 + rand() ** 2 * 0.73, choose(pebble));
      }
    }
    // Dry grass tufts group at the dune edge and on the exposed bluff.
    const shades = ['#6b702f', '#686732', '#5a5f2f', '#747538', '#494e23', '#958c50'];
    for (let j = 0; j < 1650 * count; j++) {
      const x = rand() * 500;
      const side = rand();
      const y =
        one && side > 0.55
          ? bluff(x) + 23 + 6 * sin(x * 0.064) + scatter() * 6
          : shingle(chapter, x) + 4.2 + scatter() * 7;
      const clump = 0.33 + rand() ** 2 * 1.06;
      g.globalAlpha = 0.33 + rand() * 0.48;
      g.fillStyle = '#20230d73';
      g.beginPath();
      g.ellipse(x + clump * 0.27, y + clump * 0.48, clump, clump * 0.78, 0, 0, PI * 2);
      g.fill();
      const shade = choose(shades);
      for (let k = 0; k < 8; k++) {
        const sx = x + scatter() * clump,
          sy = y + scatter() * clump;
        const w = 0.32 + rand() * 0.31;
        g.fillStyle = shade;
        g.fillRect(sx, sy, w, w);
        g.fillStyle = rand() < 0.24 ? '#ffebadad' : '#c9c270aa';
        g.fillRect(sx, sy, w * 0.72, 0.17);
      }
    }
    // Shallow ruts from prior traffic. The second beach is a busy stockpile.
    function tracks(u, v, bx, by, ex, ey, weight) {
      const L = Math.ceil(hypot(u - bx, v - by) + hypot(bx - ex, by - ey));
      const offset = rand() * 8;
      for (const d of [-1, 1]) {
        const p = new Path2D();
        for (let k = 0; k <= L; k++) {
          const t = k / L,
            s = 1 - t;
          const dx = (bx - u) * s + (ex - bx) * t,
            dy = (by - v) * s + (ey - by) * t;
          const scale =
            (d * 0.93 + 0.087 * sin(k * 0.32 + offset) + 0.094 * scatter()) / max(0.001, hypot(dx, dy));
          const x = s * s * u + 2 * s * t * bx + t * t * ex + dy * scale,
            y = s * s * v + 2 * s * t * by + t * t * ey - dx * scale;
          if (y < water(chapter, x) + 2) continue;
          p.lineTo(x, y);
        }
        g.globalAlpha = weight;
        trace(p, 0.95, '#80613b70');
        trace(p, 0.39, '#422c20a1');
        g.translate(-0.12, -0.18);
        trace(p, 0.19, '#f0d194da');
        g.translate(0.12, 0.18);
      }
    }
    if (one) {
      tracks(-9, 271, 58, 262, 128, 222, 0.39);
      tracks(375, 228, 403, 257, 486, 256, 0.35);
      tracks(375, 226, 420, 257, 510, 252, 0.32);
    } else {
      tracks(17, 153, 43, 170, 161, 188, 0.43);
      tracks(21, 153, 59, 169, 149, 188, 0.36);
      tracks(27, 159, 75, 162, 158, 191, 0.4);
      tracks(127, 148, 132, 166, 156, 189, 0.51);
      tracks(138, 150, 132, 171, 159, 192, 0.49);
      tracks(233, 151, 216, 179, 162, 189, 0.48);
      tracks(251, 148, 228, 183, 164, 187, 0.36);
      tracks(223, 157, 257, 176, 509, 166, 0.32);
    }
    g.globalAlpha = 1;
  }

  let last = null,
    preview = null;
  function draw(g, m, art) {
    if (!m || (m.chapter !== 1 && m.chapter !== 2)) return;
    const baked = art['shore-' + m.chapter];
    if (baked) {
      g.drawImage(baked, 0, 0, m.size, (baked.height * m.size) / baked.width);
      return;
    }
    const quick = g.canvas.width < 640;
    const width = quick ? 500 : min(2050, max(1350, g.canvas.width));
    let c = quick ? preview : last;
    if (!c || c.art !== art || c.chapter !== m.chapter || c.width !== width) {
      c = { chapter: m.chapter, art, width, sheet: make(art, m.chapter, width) };
      if (quick) preview = c;
      else last = c;
    }
    g.drawImage(c.sheet, 0, 0, m.size, (c.sheet.height * m.size) / width);
  }
  root.RoadShore = Object.freeze({ draw, water, shingle, bake: make });
})(globalThis);
