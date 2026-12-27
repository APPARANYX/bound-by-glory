// Head 0-5 selects men, 6-11 selects women within each collection.
// The original sheets are the US roster and remain available on legacy saves.
const facesPerSheet = 6;
const faceSet = head => Math.floor(head / facesPerSheet);
// Portrait collections are independent from the two combat team IDs.
const portraitForces = ['Classic', 'US Army', 'German Army', 'British Army', 'Soviet Red Army'];
const armyArt = 'data:image/webp;base64,ARMIES_WEBP';
// Eye centres, tip of nose, mouth centre, temple centre and skin reference RGB.
const facePoints = [
  [213, 207, 316, 206, 266, 273, 264, 321, 263, [205, 155, 127]],
  [204, 201, 314, 201, 260, 265, 261, 321, 258, [150, 104, 81]],
  [215, 215, 313, 215, 264, 283, 264, 333, 263, [200, 151, 125]],
  [214, 210, 314, 209, 264, 280, 265, 324, 262, [198, 147, 120]],
  [210, 204, 315, 204, 263, 275, 263, 323, 260, [194, 143, 115]],
  [211, 203, 315, 202, 264, 274, 264, 320, 261, [180, 130, 102]],
  [210, 212, 313, 211, 264, 281, 263, 322, 261, [194, 141, 119]],
  [206, 208, 310, 207, 260, 268, 261, 320, 258, [160, 111, 88]],
  [212, 215, 311, 214, 262, 290, 262, 332, 259, [186, 137, 116]],
  [215, 210, 315, 209, 266, 282, 265, 322, 263, [185, 133, 108]],
  [212, 214, 314, 213, 266, 284, 264, 324, 261, [191, 139, 115]],
  [217, 211, 314, 211, 267, 281, 267, 322, 264, [188, 135, 107]]
];
// Indices of the original hair and eye colors in each thumbnail.
const nativeTint = [1, 0, 0, 1, 4, 0, 2, 0, 0, 1, 5, 0];
const nativeIris = [2, 0, 0, 1, 3, 1, 3, 0, 0, 1, 4, 0];
const skinLimit = 20;
// Match the exposed forehead on a borrowed haircut to the face underneath.
const foreheadRGB = [
  [213, 167, 140],
  [149, 106, 82],
  [197, 151, 124],
  [203, 155, 128],
  [203, 154, 126],
  [180, 131, 105],
  [206, 161, 138],
  [154, 108, 87],
  [195, 149, 124],
  [193, 146, 122],
  [202, 156, 136],
  [187, 138, 112]
];
const hairTones = [
  [31, 27, 26],
  [61, 42, 32],
  [94, 62, 40],
  [128, 65, 36],
  [151, 110, 65],
  [182, 148, 98],
  [128, 117, 102],
  [183, 181, 166]
];
const eyeTones = [
  [73, 44, 26],
  [120, 75, 39],
  [131, 106, 50],
  [82, 111, 72],
  [68, 110, 146],
  [117, 134, 139]
];
const faceShapes = ['Natural', 'Square', 'Oval', 'Round', 'Tapered', 'Long'];
const eyeShapes = ['Natural', 'Open', 'Narrow', 'Upturned', 'Downturned'];
const browShapes = ['Natural', 'Straight', 'Arched', 'Low', 'Raised'];
const hairStyles = ['Side part', 'Tight curls', 'Swept back', 'Waves', 'Crew cut', 'Shaved'];
const womenHairStyles = [
  'Side wave',
  'Pinned curls',
  'Center part',
  'Victory rolls',
  'Rolled quiff',
  'Braided crown'
];
const beardStyles = ['Clean shaven', 'Pencil moustache', 'Chevron moustache', 'Stubble', 'Short beard'];
const faceOptions = {
  head: facePoints,
  shape: faceShapes,
  hair: hairStyles,
  tint: hairTones,
  eyes: eyeShapes,
  iris: eyeTones,
  brows: browShapes,
  beard: beardStyles
};
const proportions = ['jaw', 'chin', 'spacing', 'nose', 'bridge', 'mouth', 'lips', 'expression'];
function cleanFace(raw) {
  const head = Number.isInteger(raw?.head) && facePoints[raw.head] ? raw.head : 0;
  const uniform = Number.isInteger(raw?.uniform) && portraitForces[raw.uniform] ? raw.uniform : 0;
  const origin = raw?.origin === uniform ? uniform : 0;
  const photo = rosterPhoto({ origin, head });
  const defaults = {
    hair: head % facesPerSheet,
    tint: photo?.[9] ?? nativeTint[head],
    iris: photo?.[10] ?? nativeIris[head]
  };
  const out = {};
  for (const k of [...Object.keys(faceOptions), ...proportions]) {
    const n = raw?.[k],
      max = faceOptions[k]?.length || 101;
    out[k] = Number.isInteger(n) && n >= 0 && n < max ? n : max === 101 ? 50 : (defaults[k] ?? 0);
  }
  // An old skin index is an absolute palette choice, never a signed percentage.
  const d = raw?.skinDelta;
  out.skinDelta = Number.isInteger(d) && Math.abs(d) <= skinLimit ? d : 0;
  out.uniform = uniform;
  out.origin = origin;
  if (faceSet(head)) out.beard = 0;
  return out;
}
function faceRamp(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
}
function faceBand(x, solid, outer) {
  return faceRamp((outer - Math.abs(x)) / (outer - solid));
}
// Estimated hairline, every 20 px from -100 to +100 relative to the temples.
const hairEdge = [
  [147, 109, 94, 98, 105, 111, 102, 97, 94, 106, 150],
  [132, 99, 88, 83, 78, 77, 76, 80, 87, 108, 146],
  [155, 119, 105, 99, 96, 96, 94, 96, 104, 120, 151],
  [145, 135, 111, 105, 112, 119, 108, 101, 103, 119, 150],
  [130, 103, 96, 94, 96, 99, 99, 97, 100, 111, 134],
  null, // Shaved
  [190, 153, 117, 105, 107, 111, 106, 104, 111, 137, 185],
  [185, 135, 109, 99, 93, 94, 94, 98, 123, 155, 197],
  [175, 126, 107, 99, 95, 94, 97, 105, 115, 136, 182],
  [190, 140, 118, 107, 105, 107, 104, 104, 117, 141, 191],
  [190, 133, 115, 105, 100, 100, 100, 102, 110, 143, 193],
  [193, 155, 124, 109, 104, 100, 98, 108, 134, 159, 194]
];
function hairBoundary(dx, style) {
  const column = Math.max(0, Math.min(9.999, (dx + 100) / 20)),
    i = Math.floor(column);
  const edge = hairEdge[style];
  return edge[i] + (edge[i + 1] - edge[i]) * (column - i) + Math.max(0, Math.abs(dx) - 100) * 5;
}
// Apply a percentage of each original channel to the midtones. Roll the
// adjustment off near white so a lightened face keeps its highlights.
function skinChannel(value, delta) {
  return value + value * (delta / 100) * (1 - (value / 255) ** 4);
}
// The six 512px photos have empty margins, with no shoulders above row 390.
// Stitch the unoccupied margins once, in output coordinates. Feather the
// overlaps so edits revealing the area behind an ear or hairline show fabric.
function portraitBackdrop(g, sheet) {
  const paper = g.createImageData(512, 512).data;
  for (let n = 0; n < 6; n++) {
    const left = n * 82;
    g.drawImage(sheet, (n % 3) * 512, n >= 3 ? 512 : 0, 102, 390, 0, 0, 102, 390);
    const strip = g.getImageData(0, 0, 102, 390).data;
    for (let x = 0; x < 102; x++) {
      const blend = n === 0 ? 1 : faceRamp(x / 20);
      for (let y = 0; y < 390; y++) {
        const i = 4 * (y * 512 + left + x),
          j = 4 * (y * 102 + x);
        for (let k = 0; k < 3; k++) paper[i + k] += (strip[j + k] - paper[i + k]) * blend;
        paper[i + 3] = 255;
      }
    }
  }
  // Continue the texture below shoulder height at the outside corners.
  for (let y = 390; y < 512; y++) {
    const source = (779 - y) * 2048;
    paper.copyWithin(y * 2048, source, source + 2048);
  }
  return paper;
}
// The side wave has highlights close to the cloth color. Use two short
// contour traces at 8 px spacing where the automatic mask loses its shape.
function outlineSideWave(mask) {
  const left = [
    143, 139, 132, 124, 121, 119, 118, 118, 117, 109, 105, 102, 101, 101, 105, 109, 108, 108, 113, 119, 119,
    122, 125
  ];
  const top = [
    83, 74, 60, 50, 44, 40, 38, 36, 33, 29, 24, 20, 17, 15, 14, 13, 13, 14, 16, 20, 22, 27, 33, 40, 51, 52,
    56, 62, 69, 80, 90, 103
  ];
  function edge(points, n) {
    const k = Math.floor(n / 8);
    return points[k] + ((n % 8) / 8) * (points[k + 1] - points[k]);
  }
  for (let y = 66; y < 242; y++) {
    const cut = edge(left, y - 66);
    for (let x = 96; x < 151; x++) mask[512 * y + x] = 255 * faceRamp((x - cut + 2.5) / 5);
  }
  for (let x = 130; x < 378; x++) {
    const cut = edge(top, x - 130);
    for (let y = 6; y < Math.min(75, cut + 10); y++) mask[512 * y + x] = 255 * faceRamp((y - cut + 3) / 6);
  }
}
// Left and right edges of the uniforms, read inward from the two sides of
// each sheet. Sample every 20 px to the epaulette, then every 10 up the collar.
// Only blend at the shirt itself. Including any surrounding photographic
// backdrop creates a second dark outline above the shoulders.
const shirtEdges = [
  [
    [478, 469, 460, 451, 441, 431, 425, 419, 411, 396, 380, 370, 366, 365, 365],
    [483, 475, 466, 457, 446, 434, 423, 412, 401, 387, 378, 371, 366, 365, 365]
  ],
  [
    [483, 475, 467, 458, 447, 436, 431, 426, 421, 410, 396, 382, 374, 370, 369],
    [486, 477, 469, 460, 450, 439, 433, 422, 412, 401, 388, 377, 373, 370, 369]
  ]
];
function shirtLine(x, face) {
  const side = Math.min(x, 511 - x);
  const edge = shirtEdges[faceSet(face)][x < 256 ? 0 : 1];
  const sample = Math.min(edge.length - 1, side < 100 ? side / 20 : 5 + (side - 100) / 10);
  const k = Math.floor(sample);
  return edge[k] + (sample - k) * ((edge[k + 1] ?? edge[k]) - edge[k]);
}
// Edges below the ears, sampled every 15 px from row 305 to 365.
// The shadows under the jaw are sometimes as neutral as the backdrop.
// Keep this contour independent of the brightness or hue of the skin.
const neckEdges = [
  [
    [161, 162, 160, 161, 161],
    [366, 366, 365, 364, 364]
  ],
  [
    [151, 152, 153, 154, 156],
    [367, 365, 363, 361, 361]
  ],
  [
    [163, 164, 168, 170, 172],
    [366, 365, 362, 360, 359]
  ],
  [
    [165, 166, 167, 168, 168],
    [365, 365, 363, 361, 361]
  ],
  [
    [157, 159, 159, 161, 163],
    [366, 364, 362, 362, 361]
  ],
  [
    [159, 162, 165, 166, 168],
    [367, 365, 361, 357, 358]
  ],
  [
    [164, 167, 173, 176, 176],
    [359, 357, 351, 349, 349]
  ],
  [
    [161, 163, 170, 173, 173],
    [358, 354, 349, 345, 344]
  ],
  [
    [160, 163, 168, 175, 180],
    [362, 360, 356, 346, 342]
  ],
  [
    [169, 173, 177, 180, 181],
    [359, 357, 351, 347, 345]
  ],
  [
    [165, 168, 173, 177, 177],
    [358, 356, 351, 347, 344]
  ],
  [
    [168, 172, 178, 184, 185],
    [362, 359, 353, 345, 342]
  ]
];
// Derive a soft silhouette from the unedited sheet, before applying tint or
// skin adjustments. The backdrop has low chroma and a narrow brightness range.
// Only accept runs along the outer edge, keeping eyes and inner shadows solid.
function portraitMask(pixels, face) {
  const mask = new Uint8ClampedArray(512 * 512);
  for (let y = 6; y <= 365; y++) {
    const row = 512 * y;
    let start = 512,
      end = 0,
      run = 0;
    for (let x = 104; x < 416; x++) {
      const i = (row + x) * 4,
        r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      const a = faceRamp(
        Math.max((57 - g) / 13, (g - 98) / 20, (r - g - 16) / 9, (6 - r + g) / 5, (r - b - 28) / 11)
      );
      mask[row + x] = 255 * a;
      run = a > 0.55 ? run + 1 : 0;
      if (run >= 3) {
        start = Math.min(start, x - 2);
        end = x;
      }
    }
    const limit = y < 185 ? 7 : 1;
    if (start <= end) {
      mask.fill(255, row + start, row + end + 1);
      mask.fill(0, row + 104, row + Math.max(104, start - limit));
      mask.fill(0, row + Math.min(416, end + limit + 1), row + 416);
    } else mask.fill(0, row + 104, row + 416);
  }
  // Rows span the inside of the face, but can also span open spaces between
  // two curls. Trim exposed cloth from above before tinting a bright style.
  for (let x = 104; x < 416; x++) {
    let run = 0;
    const crown = Math.abs(x - facePoints[face][8]) < 66 ? 48 : 104;
    for (let y = 6; y < crown; y++) {
      const i = 512 * y + x,
        r = pixels[i * 4],
        g = pixels[i * 4 + 1],
        b = pixels[i * 4 + 2];
      const cloth = faceBand(g - 78, 12, 25) * faceBand(r - g - 10, 5, 10) * faceBand(g - b - 10, 5, 10);
      run = cloth < 0.25 ? run + 1 : 0;
      if (run >= 3) break;
      mask[i] *= 1 - cloth;
    }
  }
  if (face === 6) outlineSideWave(mask);
  // The hollow above each ear of the bare scalp is open backdrop. Avoid
  // connecting the tip of the ear to the skull with an opaque horizontal line.
  if (face === 5) {
    for (let y = 190; y < 213; y++) {
      for (let x = 135; x <= 387; x++) {
        const dx = Math.abs(x - 261);
        if (dx < 112) continue;
        const j = 512 * y + x;
        const warmth = pixels[4 * j] - pixels[4 * j + 1];
        const gap = faceBand(y - 197, 3, 13) * faceRamp((dx - 112) / 5);
        mask[j] *= 1 - gap * (1 - faceRamp((warmth - 12) / 10));
      }
    }
  }
  // Trace each neck to its own collar. The shirt is stationary and the
  // original photo is fully opaque below the small edge transition.
  const lines = Array.from({ length: 512 }, (_, x) => shirtLine(x, face));
  for (let y = 305; y < 512; y++) {
    const t = Math.min(4, (y - 305) / 15),
      k = Math.min(3, Math.floor(t));
    const [left, right] = neckEdges[face].map(edge => edge[k] + (edge[k + 1] - edge[k]) * (t - k));
    const trace = faceRamp((y - 305) / 8);
    for (let x = 0; x < 512; x++) {
      const line = lines[x];
      const i = 512 * y + x;
      if (y >= line + 3) mask[i] = 255;
      else {
        const neck = faceRamp((Math.min(x - left, right - x) + 2) / 5);
        const alpha = Math.max(neck, faceRamp((y - line + 7) / 10));
        mask[i] += trace * (255 * alpha - mask[i]);
      }
    }
  }
  // Short gaps at the outer curls can miss the scanline threshold.
  // Close them vertically, then soften just the silhouette by one pixel.
  const joined = mask.slice();
  for (let y = 3; y < 185; y++) {
    for (let x = 96; x < 416; x++) {
      const i = y * 512 + x;
      const above = Math.max(mask[i - 512], mask[i - 1024], mask[i - 1536]);
      const below = Math.max(mask[i + 512], mask[i + 1024], mask[i + 1536]);
      joined[i] = Math.max(mask[i], Math.min(above, below));
    }
  }
  for (let y = 3; y < 382; y++) {
    for (let x = 96; x < 416; x++) {
      const i = y * 512 + x;
      mask[i] = (4 * joined[i] + joined[i - 512] + joined[i + 512] + joined[i - 1] + joined[i + 1]) / 8;
    }
  }
  return mask;
}
function drawFaceTile(g, sheets, face, width, height) {
  g.drawImage(
    sheets[faceSet(face)],
    (face % 3) * 512,
    face % facesPerSheet >= 3 ? 512 : 0,
    512,
    512,
    0,
    0,
    width,
    height
  );
}
// Shadow, median and highlight of the hair in each photograph, sampled
// inside the hairline. A lookup table moves these levels to a natural range
// for the new shade, preserving the order and contrast of individual strands.
const strandLevels = [
  [12, 30, 77],
  [12, 29, 58],
  [11, 22, 50],
  [13, 33, 72],
  [18, 45, 85],
  null,
  [11, 43, 90],
  [8, 24, 48],
  [10, 24, 55],
  [10, 31, 67],
  [25, 91, 139],
  [8, 26, 51]
];
const tintLevels = [
  [9, 24, 53],
  [11, 32, 71],
  [14, 44, 89],
  [16, 48, 97],
  [18, 61, 110],
  [23, 86, 138],
  [21, 68, 120],
  [29, 96, 155]
];
function hairLut(face, tint, photo) {
  const levels = photo ? photo[13] : strandLevels[face];
  if (!levels || tint === (photo?.[9] ?? nativeTint[face])) return null;
  const [lo, mid, hi] = levels;
  const [dark, body, light] = tintLevels[tint];
  const rgb = hairTones[tint];
  const strength = [0.65, 0.81, 0.74, 0.49, 0.86, 1.04, 0.72, 0.75][tint];
  const table = new Float32Array(256 * 3);
  for (let green = 0; green < 256; green++) {
    let l;
    if (green < lo) l = (dark * green) / lo;
    else if (green < mid) l = dark + ((body - dark) * (green - lo)) / (mid - lo);
    else if (green < hi) l = body + ((light - body) * (green - mid)) / (hi - mid);
    else l = light + ((228 - light) * (green - hi)) / (green - hi + 100);
    // Deep roots and specular reflections carry less chroma than the midtones.
    const chroma = (0.38 + 0.62 * faceRamp(l / 40)) * (1 - 0.87 * faceRamp((l - 72) / 124));

    for (let k = 0; k < 3; k++) table[3 * green + k] = l * (1 + (rgb[k] / rgb[1] - 1) * chroma * strength);
  }
  return table;
}
// Weight roots and the part by their source color. Treat highlights inside
// the style as hair even if they are brighter than nearby skin.
function strandMask(face, dx, y, line, r, g, b) {
  const ax = Math.abs(dx);
  // As the hairline turns down towards an ear, measure the taper across
  // the temple. A single bottom row leaves a black band on light shades.
  const temple = faceRamp((ax - 90) / 22);
  const side = temple * faceRamp((y - 116) / 44);
  const tip = faceSet(face) ? 244 : 237;
  const blend =
    Math.max(faceRamp((line + 14 - y) / 31), side) * faceRamp((tip - y - Math.max(0, ax - 114) * 0.84) / 53);
  if (!blend) return 0;
  // Where curls overlap, the silhouette can contain small gaps of cloth.
  const nearEdge = Math.max(faceRamp((62 - y) / 24), faceRamp((ax - 70) / 42));
  const cloth = faceBand(g - 78, 9, 24) * faceBand(r - g - 10, 3, 9) * faceBand(g - b - 10, 4, 10);
  const part = face === 8 ? faceBand(dx + 1, 4, 17) * faceRamp((g - 17) / 54) : 0;
  const pale = face === 4 || face === 10;
  const darkSkin = face === 1 || face === 7;
  const offset = pale ? 12 : darkSkin ? -4 : 0;
  const warm = faceRamp((r - g - 9 - offset) / 17);
  // Blond highlights also have warm tones. Keep their skin test closer
  // to the traced hairline, especially along the swept front of the quiff.
  const roots = pale ? faceRamp((y - line + 17) / 18) : faceRamp((y - line + 43) / 39);
  const templeSkin = faceRamp((ax - 71) / 24) * faceRamp((y - (pale ? 142 : 86)) / 51);
  const root = Math.max(roots, templeSkin);
  const skin = Math.max(warm * faceRamp((g - 18 - offset) / 37), faceRamp((r - b - 10 - offset * 1.7) / 21));
  return blend * (1 - root * skin) * (1 - part) * (1 - nearEdge * cloth);
}
// Smooth only the color coverage. The 9 x 9 moving average distinguishes
// interior highlights from bright pixels mixed with cloth or skin. Keep
// the original texture, outline and skin outside the mask untouched.
const hairRows = 244;
function dyeMask(pixels, face, alpha) {
  if (!hairEdge[face]) return null;
  const out = new Uint8ClampedArray(512 * hairRows);

  for (let x = 88; x < 432; x++) {
    const dx = x - facePoints[face][8],
      line = hairBoundary(dx, face);
    for (let y = 0; y < hairRows; y++) {
      const j = 512 * y + x;
      if (!alpha[j]) continue;
      const i = j * 4;
      out[j] = alpha[j] * strandMask(face, dx, y, line, pixels[i], pixels[i + 1], pixels[i + 2]);
    }
  }
  return softenDye(out, pixels);
}
function softenDye(out, pixels, height = hairRows) {
  const radius = 4,
    area = (2 * radius + 1) ** 2;
  // Sum across rows and then columns once per source style, before any tint.
  const rows = new Uint16Array(out.length);
  const margin = height > hairRows ? 38 : 80;
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let i = y * 512 + margin; i < y * 512 + 520 - margin; i++) {
      sum += out[i + radius] - out[i - radius - 1];
      rows[i] = sum;
    }
  }
  for (let x = margin + 8; x < 512 - margin; x++) {
    let sum = 0;
    for (let y = -radius; y < height; y++) {
      const j = 512 * y + x;
      if (y + radius < height) sum += rows[j + radius * 512];
      if (y > radius) sum -= rows[j - (radius + 1) * 512];
      if (y < 0 || !out[j]) continue;
      const mean = sum / area;
      const inside = faceRamp((mean / 255 - 0.28) / 0.72);
      const mixed = faceRamp((pixels[j * 4 + 1] - 14) / 37);
      // Keep skin pixels out, even next to a dense patch of hair.
      const amount = Math.min(out[j] * 1.14, 0.73 * out[j] + 0.27 * mean);
      out[j] = Math.min(amount, 255 * (1 - (1 - inside) * (0.26 + 0.56 * mixed)));
    }
  }
  return out;
}
function portraitInk(g, sheets, face, s, top, masks) {
  const photo = rosterPhoto(s, face);
  if (photo) rosterTile(g, sheets, s.origin, face);
  else drawFaceTile(g, sheets, face, 512, 512);
  const h = top && masks[face] ? (photo ? 375 : 256) : 512,
    img = g.getImageData(0, 0, 512, h),
    p = img.data;
  if (
    photo &&
    !top &&
    s.hair === face % facesPerSheet &&
    s.skinDelta === 0 &&
    s.tint === photo[9] &&
    s.iris === photo[10]
  ) {
    // Unedited prints already contain their original colors. Postpone
    // tracing the hairline until the player actually edits the picture.
    if (!masks[face]) masks[face] = {};
    return img;
  }
  if (photo && masks[face]?.dye === undefined) masks[face] = { dye: rosterDye(p, photo, face) };
  if (!masks[face]) {
    const alpha = portraitMask(p, face);
    masks[face] = { alpha, dye: dyeMask(p, face, alpha) };
  }
  const coverage = masks[face].dye;
  const [lx, ly, rx, ry, , , , , cx, ref] = faceLandmarks(s, face),
    tone = hairTones[s.tint],
    iris = eyeTones[s.iris];
  const baseSkin = rosterPhoto(s)?.[12] ?? foreheadRGB[s.head];
  const skinLut = (photo?.[12] ?? foreheadRGB[face]).map((mid, k) =>
    Float32Array.from({ length: 256 }, (_, v) => {
      if (top) {
        const target = baseSkin[k];
        v = v <= mid ? (v * target) / mid : target + ((255 - target) * (v - mid)) / (255 - mid);
      }
      return skinChannel(v, s.skinDelta);
    })
  );
  const dye = hairLut(face, s.tint, photo);
  for (let x = 0; x < 512; x++) {
    const dx = x - cx,
      ax = Math.abs(dx);
    if (ax >= (photo ? 212 : 170)) continue;
    const eyeX = x < (lx + rx) / 2 ? lx : rx,
      eyeY = eyeX === lx ? ly : ry,
      ex = x - eyeX;
    for (let y = 0; y < h; y++) {
      const i = (y * 512 + x) * 4,
        r = p[i],
        green = p[i + 1],
        b = p[i + 2];
      let skin = faceRamp((r - green - 13) / 18);
      if (y > 118 && y < 410 && ax < 107)
        skin = Math.max(skin, faceBand(dx, 84, 107) * faceBand(y - 254, 86, 136));
      if (y > 355) skin *= faceRamp((105 - ax - Math.max(0, y - 390) * 0.23) / 14);
      // Keep a borrowed hairstyle's highlights independent of the skin slider.
      const strand = coverage && i / 4 < coverage.length ? coverage[i / 4] / 255 : 0;
      if (photo) {
        const temple = faceBand(dx, 97, 139);
        const neck = faceRamp((y - 350) / 72);
        skin *= (temple + (faceBand(dx, 69, 99) - temple) * neck) * faceRamp((472 - y) / 56);
        if (photo[11]) skin *= faceRamp((y - 78) / 42);
        if (top && !photo[11])
          skin = Math.max(skin, faceRamp((r - green - 12) / 19) * temple * faceRamp((y - 10) / 32));
      }
      skin *= 1 - strand;
      const ey = y - eyeY;
      const eye = faceBand(ex, 13, 27) * faceBand(ey, 5, 11);
      skin *= 1 - eye;
      skin *= faceRamp((153 - ax) / 14);
      const a = skinLut[0][r],
        m = skinLut[1][green],
        c = skinLut[2][b];
      p[i] = r + (a - r) * skin;
      p[i + 1] = green + (m - green) * skin;
      p[i + 2] = b + (c - b) * skin;
      if (eye && s.iris !== (photo?.[10] ?? nativeIris[face])) {
        const d2 = ex * ex + ey * ey;
        if (d2 < 103) {
          const tint =
            0.82 *
            faceRamp((100 - d2) / 40) *
            faceRamp((d2 - 14) / 16) *
            faceRamp((ey + 6) / 5) *
            faceRamp((9 - ey) / 3) *
            faceRamp((133 - green) / 46);
          const lum = Math.min(0.86, 0.26 + green * 0.0065 + ey * 0.021);
          for (let k = 0; k < 3; k++) p[i + k] += (iris[k] * lum - p[i + k]) * tint;
        }
      }
      if (dye && strand) {
        for (let k = 0; k < 3; k++) {
          const target = dye[3 * green + k] + 0.12 * (p[i + k] - green);
          p[i + k] += (target - p[i + k]) * strand;
        }
      }
      if (!top && s.tint !== (photo?.[9] ?? nativeTint[face]) && Math.abs(ex) < 43 && ey < -6 && ey > -41) {
        const brow = faceBand(ex, 25, 43) * faceBand(ey + 20, 6, 16) * faceRamp((ref[1] * 0.68 - green) / 45);
        for (let k = 0; k < 3; k++) p[i + k] += (tone[k] * (0.16 + green * 0.007) - p[i + k]) * brow * 0.29;
      }
    }
  }
  return img;
}
// Each cut includes its original hairline. Blend across clear forehead, then
// slope past each brow to meet the sideburn without moving the eyes.
function facePrint(g, sheets, s, masks) {
  const hair = faceSet(s.head) * facesPerSheet + s.hair;
  const p = portraitInk(g, sheets, s.head, s, false, masks);
  const alpha = masks[s.head].alpha?.slice();
  if (!alpha && hair !== s.head) {
    fitRosterHair(p.data, portraitInk(g, sheets, hair, s, true, masks).data, s, hair);
  } else if (hair !== s.head) {
    const q = portraitInk(g, sheets, hair, s, true, masks).data;
    const shift = facePoints[hair][8] - facePoints[s.head][8];
    for (let x = 0; x < 512; x++) {
      const dx = Math.abs(x - facePoints[s.head][8]);
      let seam = 143 + 48 * faceRamp((dx - 68) / 39);
      if (faceSet(s.head)) {
        seam = 143 + 56 * faceRamp((dx - 62) / 37);
        // Carry the full side curl to the ear without including the donor brow.
        if (x < facePoints[s.head][8] && (hair === 6 || s.head === 6)) seam += 39 * faceRamp((dx - 112) / 22);
      }
      // Follow the shaved temple down to the ear. Match its height to the
      // receiving face without borrowing the donor's eyes or eyebrows.
      const shaved = hair === 5;
      if (shaved) seam = 143 + faceRamp((dx - 83) / 23) * (77 + 14 * faceBand(dx, 111, 127));
      for (let y = 0; y < seam + 15; y++) {
        const sy = shaved ? Math.round(y - [4, 5, 11, 7, -4][s.head] * faceRamp((y - 125) / 64)) : y;
        const i = 4 * (512 * y + x),
          j = 4 * (512 * sy + Math.min(511, Math.max(0, x + shift)));
        const mix = faceRamp((seam + 15 - y) / 30);
        const from = masks[s.head].alpha[i / 4] * (1 - mix),
          to = masks[hair].alpha[j / 4] * mix;
        alpha[i / 4] = from + to;
        if (!to) continue;
        const t = to / (from + to);
        for (let k = 0; k < 3; k++) p.data[i + k] += (q[j + k] - p.data[i + k]) * t;
      }
    }
  }
  g.putImageData(p, 0, 0);
  if (s.beard) fieldWhiskers(g, s.head, s.beard, hairTones[s.tint], rosterPhoto(s));
  const pixels = s.beard ? g.getImageData(0, 0, 512, 512).data : p.data;
  if (!alpha) return pixels;
  // Premultiply only after drawing facial hair. Sampling all four channels
  // together prevents a borrowed backdrop from bleeding into hair tips.
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i];
    if (a === 255) continue;
    for (let k = 0; k < 3; k++) pixels[i * 4 + k] *= a / 255;
    pixels[i * 4 + 3] = a;
  }
  return pixels;
}
// Continuous inverse maps on the painted sheet. Geometry is local to the
// feature and fades to the original portrait at the edge of its support.
function shapeFace(g, src, s, paper, coat) {
  const size = 512;
  const [lx, ly, rx, ry, nx, ny, mx, my, cx] = faceLandmarks(s);
  const fullPhoto = !!rosterPhoto(s);
  const dst = g.createImageData(size, size),
    pixels = dst.data;
  const [width, jaw, height] = [
    [0, 0, 0],
    [0.02, 0.105, -0.012],
    [-0.036, -0.065, 0.026],
    [0.055, 0.038, -0.064],
    [0.026, -0.14, 0],
    [-0.059, -0.044, 0.079]
  ][s.shape];
  const chin = (s.chin - 50) * 0.26,
    mandible = jaw + (s.jaw - 50) * 0.0022;
  const [opening, tilt] = [
    [0, 0],
    [-0.2, 0],
    [0.22, 0],
    [0, 0.145],
    [0, -0.14]
  ][s.eyes];
  const out = new Uint32Array(pixels.buffer),
    backdrop = new Uint32Array(paper.buffer),
    original = new Uint32Array(src.buffer);
  for (let row = 0; row < size; row++) {
    const y = row;
    const neck = faceRamp((y - 304) / 61);
    const v = y - (height * (y - 170) + chin * faceRamp((y - 316) / 83)) * faceBand(y - 260, 155, 240);
    const widen = width * faceBand(v - 225, 80, 160) + mandible * faceBand(v - 321, 23, 103);
    for (let col = 0; col < size; col++) {
      const pos = row * 512 + col;
      if (fullPhoto && (col < cx - 141 || col > cx + 141)) {
        out[pos] = original[pos];
        continue;
      }
      if (!fullPhoto && (col < 80 || col >= 432)) {
        if (y < 410) {
          out[pos] = backdrop[pos];
          continue;
        }
        if (y >= 497) {
          out[pos] = original[pos];
          continue;
        }
      }
      let x = col;
      const dx = x - cx;
      // Pin the shoulders and outer neck while allowing the chin to move.
      // Full photos already include a fixed background. Keep the inverse map
      // local to the face, tapering it before it can sample the backdrop.
      const falloff = fullPhoto
        ? faceBand(dx, 78, 125) * faceRamp((y - 99) / 70) * faceRamp((454 - y) / 45)
        : 1;
      const weight = (1 - neck * (1 - faceBand(dx, 40, 91))) * falloff;
      const contour = 0.52 + 0.48 * faceBand(dx, 60, 114);
      x -= dx * widen * contour * faceBand(dx, 123, 164) * faceRamp(Math.abs(dx) / 85) * weight;
      let z = y + (v - y) * weight;
      if (v > 143 && v < 252) {
        const sign = x < (lx + rx) / 2 ? -1 : 1;
        const ex = (x - (sign === -1 ? lx : rx)) * sign,
          ey = v - (sign === -1 ? ly : ry);
        const env = faceBand(ex, 20, 47);
        x -= sign * (s.spacing - 50) * 0.15 * env * faceBand(ey + 5, 18, 41);
        z += (opening * ey + tilt * ex) * env * faceBand(ey, 7, 21);
        if (ey < 0) {
          const brow =
            s.brows === 1
              ? ex * 0.095
              : s.brows === 2
                ? 6 - ex * ex * 0.009
                : s.brows === 3
                  ? -5
                  : s.brows === 4
                    ? 7
                    : 0;
          z += brow * faceBand(ey + 21, 7, 20) * faceBand(ex, 24, 42);
        }
      }
      if (v > 200 && v < ny + 40) {
        const u = x - nx,
          h = v - ny;
        const t = faceBand(u, 32, 60) * faceBand(h + 10, 18, 47);
        x -= u * (s.nose - 50) * 0.005 * t;
        z -= (s.bridge - 50) * 0.21 * t;
      }
      if (v > my - 39 && v < my + 39) {
        const u = x - mx,
          h = v - my,
          t = faceBand(u, 45, 79) * faceBand(h, 12, 37);
        x -= u * (s.mouth - 50) * 0.004 * t;
        z += ((s.expression - 50) * 0.22 * faceRamp(Math.abs(u) / 46) - h * (s.lips - 50) * 0.006) * t;
      }
      if (z === y && col === x && src[pos * 4 + 3] === 255) {
        out[pos] = original[pos];
        continue;
      }
      const u = Math.max(0, Math.min(510.999, x)),
        w = Math.max(0, Math.min(510.999, z));
      const i = ((w | 0) * 512 + (u | 0)) * 4,
        j = (row * size + col) * 4;
      const a = u - (u | 0),
        b = w - (w | 0);
      const p00 = (1 - a) * (1 - b),
        p10 = a * (1 - b),
        p01 = (1 - a) * b,
        p11 = a * b;
      const opacity = p00 * src[i + 3] + p10 * src[i + 7] + p01 * src[i + 2051] + p11 * src[i + 2055];
      if (opacity === 0) {
        out[pos] = backdrop[pos];
        continue;
      }
      const bg = 1 - opacity / 255;
      for (let k = 0; k < 3; k++)
        pixels[j + k] =
          p00 * src[i + k] +
          p10 * src[i + 4 + k] +
          p01 * src[i + 2048 + k] +
          p11 * src[i + 2052 + k] +
          (bg ? bg * paper[j + k] : 0);
      pixels[j + 3] = 255;
    }
  }
  if (coat) wearCoat(pixels, coat);
  g.putImageData(dst, 0, 0);
}

// Reuse only the current portrait and the colour pass for its sliders. No image
// files or pixel buffers go in the saved profile or in battle messages.
function faceRenderer(sheets, makeCanvas) {
  const pad = () => {
    const c = makeCanvas();
    c.width = c.height = 512;
    return c;
  };
  const ink = pad().getContext('2d', { willReadFrequently: true }),
    final = pad();
  const paper = portraitBackdrop(ink, sheets[0]),
    maskSets = portraitForces.map(() => []);
  let lastInk, lastPrint, pixels, coat, lastCoat;
  return (canvas, s) => {
    const key = [s.origin, s.head, s.skinDelta, s.hair, s.tint, s.beard, s.iris].join('/');
    const signature = JSON.stringify(s);
    if (lastInk !== key) {
      pixels = facePrint(ink, sheets, s, maskSets[s.origin || 0]);
      lastInk = key;
    }
    if (signature !== lastPrint) {
      const fitting = [s.origin, s.head, s.uniform].join('/');
      if (lastCoat !== fitting) {
        const photo = rosterPhoto(s);
        coat =
          s.uniform && (!photo || s.origin === 2)
            ? serviceCoat(ink, sheets[2], s.head, s.uniform, paper, photo)
            : null;
        lastCoat = fitting;
      }
      shapeFace(final.getContext('2d'), pixels, s, paper, coat);
      lastPrint = signature;
    }
    canvas.getContext('2d').drawImage(final, 0, 0, canvas.width, canvas.height);
  };
}
let studioArt;
function decodeSheet(src, width = 1536, height = 1024) {
  return new Promise((resolve, reject) => {
    const sheet = new Image();
    sheet.onload = () => {
      if (sheet.naturalWidth !== width || sheet.naturalHeight !== height)
        return reject(Error('Wrong face sheet size'));
      resolve(sheet);
    };
    sheet.onerror = () => reject(Error('Could not open face sheet'));
    sheet.src = src;
  });
}
function loadFaceArt() {
  if (!studioArt)
    studioArt = Promise.all([
      decodeSheet('data:image/webp;base64,FACES_WEBP'),
      decodeSheet('data:image/webp;base64,WOMEN_WEBP'),
      decodeSheet(armyArt, 1254, 1254),
      decodeSheet('data:image/webp;base64,GERMAN_WEBP', 1086, 1448),
      decodeSheet('data:image/webp;base64,BRITISH_WEBP', 1086, 1448),
      decodeSheet('data:image/webp;base64,SOVIET_WEBP', 1086, 1448)
    ]).then(sheets => ({ sheets, draw: faceRenderer(sheets, () => document.createElement('canvas')) }));
  return studioArt;
}
function showPortrait(canvas, face) {
  if (!canvas) return;
  // Cancel obsolete draws if a different choice is made while the sheet decodes.
  const pending = {};
  canvas.paintRequest = pending;
  loadFaceArt()
    .then(({ draw }) => {
      if (!canvas.isConnected || canvas.paintRequest !== pending) return;
      const gallery = canvas.id === 'fm-proof' ? '.bases' : '.faces';
      for (const tile of root.querySelectorAll(gallery + ' canvas[data-index]')) {
        const i = +tile.dataset.index;
        const choice =
          i === face.head && face.origin === face.uniform ? face : portraitPreset(face.uniform, i);
        const id = JSON.stringify(choice);
        if (tile.dataset.ready === id) continue;
        draw(tile, choice);
        tile.dataset.ready = id;
      }
      draw(canvas, face);
      if (canvas.id === 'fm-proof') {
        root.querySelector('[data-action="use-face"]').disabled = false;
        root.querySelector('.portrait-error').textContent = '';
      }
    })
    .catch(() => {
      if (!canvas.isConnected || canvas.paintRequest !== pending) return;
      if (canvas.id === 'fm-proof') root.querySelector('[data-action="use-face"]').disabled = true;
      else canvas.classList.remove('custom-photo');
      const hint = root.querySelector('.portrait-error');
      if (hint) hint.textContent = 'Portrait unavailable. Cancel to keep your current photo.';
    });
}
