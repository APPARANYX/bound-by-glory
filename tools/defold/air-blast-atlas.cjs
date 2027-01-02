// Offline only. Bake lit density volumes and two loose debris fields into the
// existing air-bomb texture slot. Rows and cell numbers match air_blast.lua.
const { png } = require('../terrain-bake/png.js');
const cell = 256,
  size = 4 * cell;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = x => x * x * (3 - 2 * x);

module.exports = function blastAtlas(smokeOnly = false) {
  const out = Buffer.alloc(size * size * 4);
  let seed = 7189;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grid = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  function line(i, t) {
    return lerp(grid[i & 65535], grid[(i + 1) & 65535], t);
  }
  function noise(x, y, z) {
    const a = Math.floor(x),
      b = Math.floor(y),
      c = Math.floor(z);
    const u = smooth(x - a),
      v = smooth(y - b),
      w = smooth(z - c);
    const i = a + 173 * b + 3517 * c;
    return lerp(lerp(line(i, u), line(i + 173, u), v), lerp(line(i + 3517, u), line(i + 3690, u), v), w);
  }
  function offset(id, i) {
    return 4 * ((id >> 2) * cell * size + (id % 4) * cell + (i >> 8) * size + (i % cell));
  }
  function volume(id, base, sun, opacity) {
    const jet = id >= 8 && id <= 10;
    const n = cell * cell;
    const light = new Float32Array(n).fill(1);
    const transmission = new Float32Array(n).fill(1);
    const lit = new Float32Array(n);
    // Front to back. Carry incident light diagonally from the upper left
    // through each slice, then accumulate scattered light along the view.
    for (let k = 0; k < 96; k++) {
      const z = 1 - k / 48;
      for (let i = n - 1; i >= 0; i--) {
        const x = ((i % cell) - 127.5) / 124,
          y = ((i >> 8) - 127.5) / 124;
        const edge = clamp((0.985 - Math.max(Math.abs(x), Math.abs(y))) * 9);
        const tilt = jet ? 0.12 * noise(y * 3, z * 3, id) : 0;
        const r = jet
          ? Math.sqrt(((x + tilt) ** 2 + z * z) / (0.58 - 0.35 * y) ** 2 + y * y)
          : Math.sqrt(x * x + y * y + z * z);
        if (r > 1.2 || !edge) {
          light[i] = 1;
          continue;
        }
        const u = x * (jet ? 7 : 3.2) + 39 * id,
          v = y * (jet ? 3.1 : 3.2),
          w = z * 3.8;
        const warp = noise(u * 0.61, v * 0.61, w * 0.61);
        let a = u + 0.68 * warp,
          b = v - 0.54 * warp,
          c = w;
        let density = 0.72 - r + 0.25 * warp + (jet ? 0.05 * y : 0);
        for (let octave = 0, amp = 0.48; octave < 5; octave++, amp *= 0.59) {
          density += amp * (Math.abs(noise(a, b, c)) - 0.25);
          const aa = a;
          a = 1.65 * a + 1.25 * b + 11;
          b = 1.65 * b - 1.25 * aa - 31;
          c = c * 2.07 + 1;
        }
        const incoming = 0.6 * light[i - 2 * cell - 2] + 0.4 * light[i - 3 * cell - 1];
        const alpha = clamp(density * opacity) * edge;
        light[i] = incoming * (1 - alpha);
        lit[i] += transmission[i] * alpha * incoming;
        transmission[i] *= 1 - alpha;
      }
    }
    for (let i = 0; i < n; i++) {
      const p = offset(id, i),
        alpha = 1 - transmission[i];
      if (alpha < 0.003) continue;
      const diffuse = clamp(lit[i] / alpha);
      const f = id === 13 ? 1 - diffuse : diffuse;
      const grain = (random() - 0.5) * (jet ? 48 : 8);
      for (let j = 0; j < 3; j++) out[p + j] = Math.min(255, Math.max(0, base[j] + f * sun[j] + grain));
      // Soil breaks into flecks toward the free ends of the fans.
      const breakup = jet ? 0.72 * (1 - (i >> 8) / cell) ** 2 * random() : 0;
      out[p + 3] = 255 * alpha * (1 - breakup);
    }
  }
  if (smokeOnly) {
    // Only used by the FX sheet baker. Leave the air page and its random sequence untouched.
    volume(0, [98, 102, 106], [156, 151, 144], 0.52);
    volume(1, [122, 126, 130], [133, 129, 124], 0.32);
    return out;
  }
  for (let i = 0; i < 4; i++) volume(i, [19, 19, 22], [125, 125, 121], 1.65);
  for (let i = 4; i < 6; i++) volume(i, [29, 20, 15], [138, 99, 72], 1.6);
  for (let i = 6; i < 8; i++) volume(i, [88, 69, 52], [139, 139, 132], 0.32);
  for (let i = 8; i < 11; i++) volume(i, [31, 20, 13], [130, 92, 63], 1.28);
  volume(13, [197, 55, 8], [120, 187, 156], 1.5);
  for (let i = 0; i < cell * cell; i++) {
    const d = Math.hypot((i % cell) - 127.5, (i >> 8) - 127.5) / 124;
    const f = clamp(1 - d);
    out.set([19, 15, 14, 255 * smooth(f)], offset(12, i));
    out.set([255, 119 + 136 * f, 40 + 195 * f ** 3, 255 * f ** 2], offset(14, i));
  }
  for (const id of [11, 15]) {
    for (let j = 0; j < 650; j++) {
      const angle = random() * 2 * Math.PI,
        r = 18 + random() * 100;
      const x = Math.round(128 + r * Math.cos(angle)),
        y = Math.round(128 + r * Math.sin(angle));
      const shade = 19 + random() * 60;
      const length = 1 + Math.floor(random() ** 5 * 3);
      for (let t = 0; t < length; t++) {
        const i = (y - Math.round(t * Math.sin(angle))) * cell + x - Math.round(t * Math.cos(angle));
        out.set([shade, shade * 0.76, shade * 0.55, (230 - t * 42) * (1 - r / 200)], offset(id, i));
      }
    }
  }
  const sheet = Buffer.concat([out, require('./demolition-atlas.cjs')()]);
  return png(size, size + 256, sheet, 4, { adaptive: true, level: 6 });
};
