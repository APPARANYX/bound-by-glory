// Surface pass for the truck baker's overhead view. All coordinates below are in its
// 167 x 398 paint template, before game scaling. Never change the cutout or the riders.
const clamp = v => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
function grain(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y);
  return mix(
    mix(grain(i, j), grain(i + 1, j), x - i),
    mix(grain(i, j + 1), grain(i + 1, j + 1), x - i),
    y - j
  );
}

function wear(g, [left, top, w, h], part) {
  const image = g.getImageData(left, top, w, h);
  const pixels = image.data;
  const wheels = part.endsWith('wheels'),
    us = part === 'us body';
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = 4 * (w * j + i);
      if (pixels[k + 3] < 16) continue;
      const x = ((i + 0.5) * 167) / w,
        y = ((j + 0.5) * 398) / h;
      const u = x + (us ? 137 : 0),
        d = Math.abs(x - 83.5);
      const speck = grain(i, j + (us ? 43 : 0));
      const stain = noise(u / 17, y / 22),
        grit = noise(u / 3, y / 4);
      const l = (pixels[k] + pixels[k + 1] + pixels[k + 2]) / 3;
      let r = pixels[k],
        green = pixels[k + 1],
        b = pixels[k + 2];
      function coat(rr, gg, bb, a) {
        r = mix(r, rr, a);
        green = mix(green, gg, a);
        b = mix(b, bb, a);
      }
      // Keep deep shadows in recesses. Dirt builds on the running boards and gets
      // flung over the fender crowns. The star fades along with the bonnet paint.
      const light = clamp(l / 83);
      const hood = 24 + 0.29 * y;
      const fender = y < 106 && d > hood;
      const step = y >= 110 && y < 178 && d > 56;
      const bed = y > 188 && y < 390;
      const bench = bed && d > 55 && d < 69;
      const cross = Math.min(Math.abs(y - 218), Math.abs(y - 291), Math.abs(y - 344), Math.abs(y - 367));
      const timber = bed && cross > 3 && (bench || (d < 53 && Math.abs(d - 30) > 4));
      if (!wheels) {
        if (!us) coat(l * 0.69, l * 0.74, l * 0.73, 0.85);
        if (us && l > 174) coat(184, 170, 132, 0.43 + 0.52 * grit * speck);
        if (timber) {
          // Old unpainted wood shows mainly on the seat tops. Leave the steel
          // rails, ribs and crossbars in the truck's paint.
          const board = Math.floor(x / 13);
          const wood = 0.46 + 0.36 * grain(board, 5) + 0.48 * (noise(u / 1.8, y / 31) - 0.5);
          const seam = x % 13 < 1.3 ? 0.55 : 1;
          const level = (bench ? 50 + 0.62 * l : 22 + 0.95 * l) * wood * seam;
          coat(1.33 * level, 1.05 * level, 0.72 * level, bench ? 0.83 : 0.72);
        }
        // Worn ridges, small chips and thin runoff streaks, with distinct patterns per side.
        const ridge = bed
          ? Math.min(Math.abs(d - 74), Math.abs(d - 54), Math.abs(d - 30), cross)
          : y < 97
            ? Math.min(d, Math.abs(d - hood), Math.abs(y - 15))
            : Math.min(Math.abs(d - 55), Math.abs(y - 115), Math.abs(y - 174));
        const wash = noise(u / 2.6, y / 24);
        const patina = (stain - 0.5) * 36 + (grit - 0.5) * 18 + (wash - 0.5) * 14 + (speck - 0.5) * 21;
        const fade = patina * (0.35 + 0.65 * light);
        r += fade;
        green += fade * 0.9;
        b += fade * 0.74;
        if (ridge < 2.5 && grit + speck * 0.45 > 0.8) {
          coat(76, 49, 31, 0.72);
          if (ridge < 1.3 && speck > 0.44) coat(189, 174, 140, 0.82);
        }
      }
      const splash = wheels
        ? 0.92
        : step
          ? 1
          : fender
            ? 0.76
            : bed && d > 69
              ? 0.77
              : y > 381 || y < 15
                ? 0.9
                : 0.14;
      const mud = clamp((grit * 0.53 + stain * 0.38 + speck * 0.32 - 0.39) * 2.7);
      const earth = 0.56 + 0.46 * light + 0.32 * (speck - 0.5);
      coat(121 * earth, 92 * earth, 62 * earth, splash * mud * 0.85);
      if (speck > 0.93 && mud > 0.35) coat(181, 154, 110, 0.87 * splash);
      pixels[k] = r;
      pixels[k + 1] = green;
      pixels[k + 2] = b;
    }
  g.putImageData(image, left, top);
}

// One reusable plume fits in the empty space above the rider rows.
function weather(g, frames) {
  for (const name of ['us body', 'ge body', 'front wheels', 'rear wheels'])
    for (const rect of frames[name].rects) wear(g, rect, name);
  const x = 350,
    y = 100,
    size = 120;
  for (const f of Object.values(frames))
    for (const [a, b, w, h] of f.rects)
      if (a < x + size && a + w > x && b < y + size && b + h > y) throw new Error('No space for truck dust');
  const puff = g.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const t = clamp(1 - Math.hypot(i - size / 2, j - size / 2) / (size / 2));
      const n = noise(i / 14, j / 14) * 0.75 + noise(i / 5, j / 5) * 0.25;
      puff.data.set([203, 178, 136, 255 * clamp((t + n * 0.65 - 0.45) * 1.3) * t], 4 * (j * size + i));
    }
  g.putImageData(puff, x, y);
  frames['road dust'] = { centre: [0, 0], size: [1, 1], rects: [[x, y, size, size]] };
}
module.exports = { weather };
