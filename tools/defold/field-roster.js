// Measured in each 362px source cell, two pixels inside the sheet dividers.
// Eyes, nose, mouth, chin, natural hair and iris, hairline at seven temple offsets,
// skin, hair luminance percentiles, and (for the field-grey jacket) collar width.
// prettier-ignore
const rosterPhotos = [
  // German Army
  [
    [144,147,219,146,182,194,182,230,286,4,4,[112,73,78,60,57,52,91],[199,155,136],[36,80,124],117,250],
    [149,152,220,152,185,196,186,229,285,1,1,[122,97,100,78,80,72,111],[202,157,132],[14,29,55],116,253],
    [150,149,223,148,187,204,187,237,291,7,5,[122,74,59,55,53,62,112],[204,157,136],[62,103,143],120,251],
    [146,144,220,143,182,192,184,228,283,2,2,[123,82,106,76,68,63,110],[195,154,134],[21,52,95],120,250],
    [147,135,222,134,185,181,186,217,276,1,1,[100,64,63,59,56,52,98],[197,150,131],[26,49,77],115,261],
    [146,136,220,135,183,187,183,224,279,0,5,null,[202,163,147],null,123,249],
    [148,156,222,156,185,202,185,235,283,5,4,[135,115,87,74,70,78,122],[198,158,140],[47,107,161],129,242],
    [150,147,223,146,187,193,187,229,284,3,3,[134,100,77,70,67,81,124],[198,153,135],[21,44,77],118,254],
    [151,155,223,155,188,201,189,235,282,1,1,[133,92,73,69,69,84,135],[193,152,134],[25,48,99],124,249],
    [148,157,222,154,186,204,187,239,292,0,1,[134,102,82,75,71,83,134],[195,155,134],[17,33,58],127,245],
    [150,157,221,157,186,207,186,242,290,5,2,[127,88,82,72,70,85,130],[193,153,136],[23,61,128],129,244],
    [147,155,220,153,185,206,184,239,286,6,4,[134,96,77,68,76,94,137],[194,151,132],[22,73,102],125,246],
  ],
  // British Army
  [
    [145,150,217,151,181,200,181,237,292,3,3,[112,70,57,55,54,58,111],[200,157,142],[33,68,107]],
    [142,142,225,143,182,187,182,227,288,0,0,[111,69,51,48,52,67,105],[144,106,95],[15,29,48]],
    [147,147,221,147,184,200,185,230,289,0,1,[121,76,69,63,64,74,112],[180,129,107],[12,30,58]],
    [147,148,224,150,186,198,187,230,291,6,5,[111,80,72,69,64,82,122],[187,135,123],[24,58,103]],
    [145,149,220,149,185,198,184,231,288,4,4,[107,62,73,77,76,71,105],[202,160,143],[43,81,116]],
    [143,131,223,130,184,179,185,220,279,0,0,null,[186,137,117],null],
    [150,149,227,149,188,199,188,233,286,1,5,[134,104,77,62,61,80,132],[197,154,137],[12,31,56]],
    [145,152,225,151,185,199,186,237,289,0,0,[134,85,72,62,59,79,140],[162,115,96],[9,26,53]],
    [147,150,223,149,189,199,189,233,282,1,3,[127,89,71,76,70,88,132],[200,154,136],[28,46,108]],
    [154,166,228,165,191,217,192,250,299,3,2,[138,102,92,88,84,100,144],[200,156,138],[13,55,89]],
    [150,158,225,158,188,209,187,238,289,4,1,[135,88,82,78,71,78,121],[193,146,129],[30,71,138]],
    [154,161,230,161,194,208,193,242,292,0,0,[129,104,86,76,80,94,140],[188,139,116],[15,33,69]],
  ],
  // Soviet Red Army
  [
    [145,155,219,154,182,204,182,237,287,1,4,[124,81,81,73,73,76,119],[202,165,149],[16,37,77]],
    [151,149,227,149,189,197,189,230,290,6,0,[113,83,68,77,67,77,119],[187,140,128],[24,46,84]],
    [155,157,230,156,193,207,194,242,297,0,0,[124,87,79,76,79,86,117],[192,152,132],[12,26,50]],
    [150,144,228,142,189,190,190,226,288,5,5,[126,92,95,70,65,67,118],[197,157,144],[26,90,156]],
    [148,146,222,145,186,205,187,236,291,0,1,[113,76,83,78,71,78,117],[188,140,123],[11,22,43]],
    [148,133,226,132,187,183,187,220,282,0,3,null,[192,147,137],null],
    [149,149,226,148,188,199,189,236,287,2,3,[123,100,76,67,62,83,125],[198,159,145],[16,35,66]],
    [149,155,227,154,189,204,189,235,290,4,4,[136,81,69,69,75,77,117],[204,169,160],[45,78,123]],
    [150,152,227,152,189,205,191,242,293,0,0,[126,88,72,60,75,95,129],[193,156,140],[21,37,99]],
    [151,158,232,156,193,208,194,244,292,0,4,[133,95,77,79,75,88,131],[199,164,152],[22,46,73]],
    [150,159,228,157,190,204,191,242,295,6,2,[135,98,87,78,74,90,129],[203,159,144],[27,77,152]],
    [151,166,226,164,190,215,190,247,294,3,2,[142,100,83,74,87,99,142],[199,164,154],[25,60,95]],
  ],
];

// Keep head local to its twelve-person collection. Origin zero is the old
// shared studio, including saves in which a uniform was added to a classic head.
const printPoint = n => Math.round(((n - 2) * 512) / 358);
function rosterPhoto(s, head = s.head) {
  return rosterPhotos[s.origin - 2]?.[head];
}
function faceLandmarks(s, head = s.head) {
  const photo = rosterPhoto(s, head);
  if (!photo) return facePoints[head];
  const points = photo.slice(0, 8).map(printPoint);
  return [...points, Math.round((points[0] + points[2]) / 2), photo[12]];
}
function rosterTile(g, sheets, origin, head) {
  // A two-pixel inset on every side excludes the contact sheet's rule.
  g.drawImage(
    sheets[origin + 1],
    (head % 3) * 362 + 2,
    Math.floor(head / 3) * 362 + 2,
    358,
    358,
    0,
    0,
    512,
    512
  );
}
function rosterDye(p, photo, head) {
  if (!photo[11]) return null;
  const line = photo[11].map(printPoint);
  const cx = printPoint((photo[0] + photo[2]) / 2);
  const eye = printPoint(photo[1]);
  const tint = photo[9];
  const height = faceSet(head) ? 350 : hairRows;
  const out = new Uint8ClampedArray(height * 512);
  const pale = tint >= 4;
  const red = tint === 3;
  const female = faceSet(head);
  // The backdrop color is local to this actual photo. Reject its neutral
  // highlights at the silhouette and feather the coverage into the roots.
  for (let y = 0; y < height; y++) {
    const row = 512 * y;
    const paper = (p[(row + 20) * 4 + 1] + p[(row + 492) * 4 + 1]) * 0.5;
    for (let x = female ? 49 : 88; x < (female ? 467 : 424); x++) {
      const d = x - cx,
        ax = Math.abs(d);
      const f = Math.min(5.999, Math.max(0, 3 + d / 34));
      const j = Math.floor(f);
      const edge = line[j] + (line[j + 1] - line[j]) * (f - j);
      const i = (row + x) * 4;
      const r = p[i],
        g = p[i + 1],
        b = p[i + 2];
      const outer = Math.max(faceRamp((ax - 74) / 33), faceRamp((56 - y) / 23));
      const cloth = faceBand(g - paper, 10, 30) * faceBand(r - g - 17, 3, 11) * faceBand(g - b - 12, 3, 10);
      const temple = faceRamp((ax - 89) / 22);
      const tip = eye + (female ? 27 + 113 * faceRamp((ax - 111) / 31) : 15) - Math.max(0, ax - 162) * 0.45;
      const taper = Math.max(faceRamp((edge + 17 - y) / 34), temple) * faceRamp((tip - y) / 43);
      const hair = faceRamp((photo[12][1] * 0.87 - g) / 46);
      const warm = faceRamp((r - g - 15) / 19);
      const skin = warm * faceRamp((g - 39) / 54) * faceRamp((y - edge + (pale || red ? 20 : 38)) / 31);
      const neutral = faceBand(r - g - 16, 7, 14) * faceBand(g - b - 12, 6, 15);
      const nearPaper = faceBand(g - paper, 18, 43) * neutral;
      const dark = photo[13][2] < 82;
      const occlusion = dark ? faceRamp((g - photo[13][2] * 0.78) / 38) : 0;
      const roots = dark ? faceRamp((g - photo[13][2] * 0.8) / 51) * faceRamp((y - edge + 36) / 39) : 0;
      const interior = (1 - outer * Math.max(cloth, nearPaper, occlusion)) * (1 - roots);
      const crown = faceRamp((edge + 6 - y) / 26);
      const part = head === 8 || head === 11 ? faceBand(d, 2, 13) * faceRamp((g - 25) / 61) : 0;
      out[row + x] = 255 * taper * interior * (1 - part) * (1 - skin) * Math.max(crown, hair);
    }
  }
  return softenDye(out, p, height);
}

// Align a borrowed cut at the temples, blending on clear forehead above
// the eyebrows. Only the upper head changes, never the eyes or the jacket.
function fitRosterHair(p, q, s, hair) {
  const base = faceLandmarks(s),
    style = faceLandmarks(s, hair);
  const shift = style[8] - base[8],
    rise = style[1] - base[1];
  const female = faceSet(s.head);
  for (let x = 0; x < 512; x++) {
    const ax = Math.abs(x - base[8]);
    const side = faceRamp((ax - 77) / 37);
    // Carry broad curls past the ear with a rounded lower edge. On the
    // fourth German print a forelock dips to just above the left brow.
    const curl = female ? faceRamp((ax - 105) / 32) * (107 - Math.max(0, ax - 155) * 0.48) : 0;
    const lock = s.origin === 2 && (s.head === 3 || hair === 3) ? faceBand(x - base[8] + 46, 12, 49) * 11 : 0;
    const seam = base[1] - 48 + side * (female ? 62 : 49) + curl + lock;
    const sx = Math.max(0, Math.min(511, x + shift));
    const feather = 10 + side * (female ? 12 : 7);
    for (let y = 0; y < seam + feather; y++) {
      const sy = Math.max(0, Math.min(374, Math.round(y + rise * faceRamp(y / 148))));
      const j = 4 * (sy * 512 + sx),
        i = 4 * (y * 512 + x);
      const mix =
        faceRamp((seam + feather - y) / (2 * feather)) * faceRamp((female ? 222 - ax : 194 - ax) / 28);
      for (let k = 0; k < 3; k++) p[i + k] += (q[j + k] - p[i + k]) * mix;
    }
  }
}
