// All points are in one 512-pixel print, in the same order as the 3 x 2 sheet.
// Eye centres, tip of nose, mouth centre, temple centre and skin reference RGB.
const facePoints = [
  [213, 207, 316, 206, 266, 273, 264, 321, 263, [205, 155, 127]],
  [204, 201, 314, 201, 260, 265, 261, 321, 258, [150, 104, 81]],
  [215, 215, 313, 215, 264, 283, 264, 333, 263, [200, 151, 125]],
  [214, 210, 314, 209, 264, 280, 265, 324, 262, [198, 147, 120]],
  [210, 204, 315, 204, 263, 275, 263, 323, 260, [194, 143, 115]],
  [211, 203, 315, 202, 264, 274, 264, 320, 261, [180, 130, 102]]
];
// Indices of the original hair and eye colors in each thumbnail.
const nativeTint = [1, 0, 0, 1, 4, 0];
const nativeIris = [2, 0, 0, 1, 3, 1];
const skinLimit = 20;
// Match the exposed forehead on a borrowed haircut to the face underneath.
const foreheadRGB = [
  [213, 167, 140],
  [149, 106, 82],
  [197, 151, 124],
  [203, 155, 128],
  [203, 154, 126],
  [180, 131, 105]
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
  const defaults = { hair: head, tint: nativeTint[head], iris: nativeIris[head] };
  const out = {};
  for (const k of [...Object.keys(faceOptions), ...proportions]) {
    const n = raw?.[k],
      max = faceOptions[k]?.length || 101;
    out[k] = Number.isInteger(n) && n >= 0 && n < max ? n : max === 101 ? 50 : (defaults[k] ?? 0);
  }
  // An old skin index is an absolute palette choice, never a signed percentage.
  const d = raw?.skinDelta;
  out.skinDelta = Number.isInteger(d) && Math.abs(d) <= skinLimit ? d : 0;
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
  [130, 103, 96, 94, 96, 99, 99, 97, 100, 111, 134]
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
  const paper = g.createImageData(512, 468).data;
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
  for (let y = 390; y < 468; y++) {
    const source = (779 - y) * 2048;
    paper.copyWithin(y * 2048, source, source + 2048);
  }
  return paper;
}
// Derive a soft silhouette from the unedited sheet, before applying tint or
// skin adjustments. The backdrop has low chroma and a narrow brightness range.
// Only accept runs along the outer edge, keeping eyes and inner shadows solid.
function portraitMask(pixels) {
  const mask = new Uint8ClampedArray(512 * 468);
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
  // Feather the stationary shoulders into the paper, without letting
  // a different shirt replace the open space beside the previous head.
  for (let x = 0; x < 512; x++) {
    const side = Math.min(x, 511 - x);
    const shoulder = Math.max(365, 458 - 0.47 * side - 1.28 * Math.max(0, side - 110));
    const neck = mask[365 * 512 + x];
    for (let y = 366; y < 468; y++) {
      mask[512 * y + x] = Math.max(neck, 255 * faceRamp((y - shoulder) / 10));
    }
  }
  // Short gaps at the outer curls can miss the scanline threshold.
  // Close them vertically, then soften just the silhouette by one pixel.
  const joined = mask.slice();
  for (let y = 3; y < 185; y++) {
    for (let x = 104; x < 416; x++) {
      const i = y * 512 + x;
      const above = Math.max(mask[i - 512], mask[i - 1024], mask[i - 1536]);
      const below = Math.max(mask[i + 512], mask[i + 1024], mask[i + 1536]);
      joined[i] = Math.max(mask[i], Math.min(above, below));
    }
  }
  for (let y = 3; y < 365; y++) {
    for (let x = 104; x < 416; x++) {
      const i = y * 512 + x;
      mask[i] = (4 * joined[i] + joined[i - 512] + joined[i + 512] + joined[i - 1] + joined[i + 1]) / 8;
    }
  }
  return mask;
}
function portraitInk(g, atlas, face, style, s, top, masks) {
  g.drawImage(atlas, (face % 3) * 512, face >= 3 ? 512 : 0, 512, 512, 0, 0, 512, 512);
  const h = top && masks[face] ? 225 : 512,
    img = g.getImageData(0, 0, 512, h),
    p = img.data;
  if (!masks[face]) masks[face] = portraitMask(p);
  const [lx, ly, rx, ry, , , , , cx, ref] = facePoints[face],
    tone = hairTones[s.tint],
    iris = eyeTones[s.iris];
  const skinLut = foreheadRGB[face].map((mid, k) =>
    Float32Array.from({ length: 256 }, (_, v) => {
      if (top) {
        const target = foreheadRGB[s.head][k];
        v = v <= mid ? (v * target) / mid : target + ((255 - target) * (v - mid)) / (255 - mid);
      }
      return skinChannel(v, s.skinDelta);
    })
  );
  const hairLight = [44, 34, 35, 41, 68][style];
  for (let x = 0; x < 512; x++) {
    const dx = x - cx,
      ax = Math.abs(dx);
    if (ax >= 153) continue;
    const line = style === 5 ? -100 : hairBoundary(dx, style);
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
      if (eye && s.iris !== nativeIris[face]) {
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
      // Below the part, mix the photographic hair with the selected hue.
      // Protect ears and background near the tips of the sideburns.
      if (s.tint !== nativeTint[face] && style !== 5 && y < 218 && y < line + 22) {
        const topEdge = style === 4 ? 20 : style === 1 ? 20 : 12;
        const radius = [137, 129, 143, 138, 126][style];
        const leftOrRight = faceRamp((radius + 3 - ax) / 10);
        const cap = faceRamp((y - topEdge - 89 * (ax / radius) ** 3 + 6) / 14);
        const edge = faceRamp((line + 19 - y) / 22);
        const lock = faceRamp((line + 3 - y) / 14);
        const pigment = Math.max(lock, faceRamp((30 - (r - green)) / 13));
        const dark = faceRamp((79 - green) / 28);
        const hairMask = style === 4 ? Math.max(dark, faceRamp((r - green - 12) / 11)) : dark;
        const alpha = cap * edge * pigment * leftOrRight * faceRamp((212 - y) / 25) * hairMask;
        const lum = Math.max(0.01, green / hairLight);
        const multiplier = Math.min(1.22, 0.79 * lum + 0.035);
        for (let k = 0; k < 3; k++)
          p[i + k] += (tone[k] * multiplier + 0.33 * (p[i + k] - green) - p[i + k]) * alpha;
      }
      if (!top && s.tint !== nativeTint[face] && Math.abs(ex) < 43 && ey < -6 && ey > -41) {
        const brow = faceBand(ex, 25, 43) * faceBand(ey + 20, 6, 16) * faceRamp((ref[1] * 0.68 - green) / 45);
        for (let k = 0; k < 3; k++) p[i + k] += (tone[k] * (0.24 + green * 0.009) - p[i + k]) * brow * 0.42;
      }
    }
  }
  return img;
}
// Each cut includes its original hairline. Blend across clear forehead, then
// slope past each brow to meet the sideburn without moving the eyes.
function facePrint(g, atlas, s, masks) {
  const p = portraitInk(g, atlas, s.head, s.head, s, false, masks);
  const alpha = masks[s.head].slice();
  if (s.hair !== s.head) {
    const q = portraitInk(g, atlas, s.hair, s.hair, s, true, masks).data;
    const shift = facePoints[s.hair][8] - facePoints[s.head][8];
    for (let x = 0; x < 512; x++) {
      const dx = Math.abs(x - facePoints[s.head][8]);
      const seam = 143 + 48 * faceRamp((dx - 68) / 39);
      for (let y = 0; y < seam + 15; y++) {
        const i = 4 * (512 * y + x),
          j = 4 * (512 * y + Math.min(511, Math.max(0, x + shift)));
        const mix = faceRamp((seam + 15 - y) / 30);
        const from = masks[s.head][i / 4] * (1 - mix),
          to = masks[s.hair][j / 4] * mix;
        alpha[i / 4] = from + to;
        if (!to) continue;
        const t = to / (from + to);
        for (let k = 0; k < 3; k++) p.data[i + k] += (q[j + k] - p.data[i + k]) * t;
      }
    }
  }
  g.putImageData(p, 0, 0);
  if (s.beard) fieldWhiskers(g, s.head, s.beard, hairTones[s.tint]);
  const pixels = s.beard ? g.getImageData(0, 0, 512, 512).data : p.data;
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
function shapeFace(g, src, s, paper) {
  const size = 512;
  const [lx, ly, rx, ry, nx, ny, mx, my, cx] = facePoints[s.head];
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
      if (col < 80 || col >= 432) {
        if (y < 410) {
          out[pos] = backdrop[pos];
          continue;
        }
        if (y >= 468) {
          out[pos] = original[pos];
          continue;
        }
      }
      let x = col;
      const dx = x - cx;
      // Pin the shoulders and outer neck while allowing the chin to move.
      const weight = 1 - neck * (1 - faceBand(dx, 40, 91));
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
      const bg = y < 468 ? 1 - opacity / 255 : 0;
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
  g.putImageData(dst, 0, 0);
}

// Reuse only the current portrait and the colour pass for its sliders. No image
// files or pixel buffers go in the saved profile or in battle messages.
function faceRenderer(sheet, makeCanvas) {
  const pad = () => {
    const c = makeCanvas();
    c.width = c.height = 512;
    return c;
  };
  const ink = pad().getContext('2d', { willReadFrequently: true }),
    final = pad();
  const paper = portraitBackdrop(ink, sheet),
    masks = [];
  let lastInk, lastPrint, pixels;
  return (canvas, s) => {
    const key = [s.head, s.skinDelta, s.hair, s.tint, s.beard, s.iris].join('/');
    const signature = JSON.stringify(s);
    if (lastInk !== key) {
      pixels = facePrint(ink, sheet, s, masks);
      lastInk = key;
    }
    if (signature !== lastPrint) {
      shapeFace(final.getContext('2d'), pixels, s, paper);
      lastPrint = signature;
    }
    canvas.getContext('2d').drawImage(final, 0, 0, canvas.width, canvas.height);
  };
}
let studioArt;
function loadFaceArt() {
  if (!studioArt)
    studioArt = new Promise((resolve, reject) => {
      const sheet = new Image();
      sheet.onload = () => {
        if (sheet.naturalWidth !== 1536 || sheet.naturalHeight !== 1024)
          return reject(Error('Wrong face sheet size'));
        resolve({ sheet, draw: faceRenderer(sheet, () => document.createElement('canvas')) });
      };
      sheet.onerror = () => reject(Error('Could not open face sheet'));
      sheet.src = 'data:image/webp;base64,FACES_WEBP';
    });
  return studioArt;
}
function showPortrait(canvas, face) {
  if (!canvas) return;
  // Cancel obsolete draws if a different choice is made while the sheet decodes.
  const pending = {};
  canvas.paintRequest = pending;
  loadFaceArt()
    .then(({ sheet, draw }) => {
      if (!canvas.isConnected || canvas.paintRequest !== pending) return;
      draw(canvas, face);
      for (const tile of root.querySelectorAll('.bases canvas:not([data-ready])')) {
        const i = +tile.dataset.index;
        tile
          .getContext('2d')
          .drawImage(sheet, (i % 3) * 512, i >= 3 ? 512 : 0, 512, 512, 0, 0, tile.width, tile.height);
        tile.dataset.ready = '1';
      }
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
