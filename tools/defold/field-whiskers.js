// Measured on the 512px prints before shaping. Nose base, cupid's bow,
// lip seam and bottom, chin, mouth half-width, jaw half-width at the
// corner of the mouth and halfway to the chin, horizontal jaw offset.
// prettier-ignore
const whiskerFits = [
  [[286,310,320,336,398,44,101,78,0],[278,301,321,344,401,49,109,88,0],
   [297,319,333,351,405,42,107,94,0],[292,312,324,341,399,44,104,82,0],
   [287,310,322,340,397,44,106,84,0],[283,307,320,338,395,45,106,82,0]],
  [[286,315,328,343,405,47,102,86,0],[287,314,327,342,404,45,108,85,-2],
   [300,327,337,350,410,45,94,83,0],[285,309,322,341,400,45,103,91,0],
   [269,299,308,325,392,47,109,82,0],[275,305,318,334,396,43,97,78,1]],
  [[294,321,336,353,414,44,95,77,-1],[277,305,323,342,405,57,116,94,0],
   [291,316,327,345,404,51,107,90,-1],[290,319,327,341,410,51,113,95,-2],
   [288,315,326,342,407,47,112,88,-1],[267,291,310,333,393,53,115,95,-2]],
  [[299,325,337,353,407,42,96,78,-2],[291,319,327,340,411,47,114,93,-2],
   [302,329,341,359,417,44,112,98,-4],[282,306,320,337,406,51,119,103,-4],
   [297,323,334,349,413,43,99,78,-1],[272,305,313,326,398,54,119,99,-1]]
];

// A repeated tint or haircut only needs to relight the same hair fibres.
// Retain the four small density maps for the current head only.
let whiskerCache;
function whiskerFibres(fit, style, seed) {
  const [nose, upper, seam, lower, chin, lip, jaw, angle, offset] = fit;
  const pencil = style === 1,
    stubble = style === 3;
  const coverage = new Float32Array(256 * 208),
    light = new Float32Array(coverage.length);
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Draw a softly tapered, slightly curved fibre into a local matte.
  function strand(x, y, dx, length, strength) {
    const bend = (rand() - 0.5) * length * 0.38;
    const shade = 0.34 + rand() ** 1.35 * 1.4 + (rand() > 0.94 ? 0.53 : 0);
    for (let n = 0; n < length; n++) {
      const t = n / length;
      const u = x + 128 + t * (dx + bend * (1 - t)),
        v = y - 225 + n;
      if (u < 0 || u >= 255 || v >= 208) continue;
      const j = (v | 0) * 256 + (u | 0);
      const f = u - (u | 0);
      const a = strength * (1 - t * t) * 0.86;
      const l = shade * (0.67 + 0.66 * t);
      for (let k = 0; k < 2; k++) {
        const w = (k ? f : 1 - f) * a;
        coverage[j + k] += (1 - coverage[j + k]) * w;
        light[j + k] += (l - light[j + k]) * w;
      }
    }
  }
  if (style >= 3) {
    for (let i = 0; i < 16000; i++) {
      const y = 231 + rand() * (chin - 231);
      const v = (y - seam) / (chin - seam);
      const edge =
        v < 0
          ? jaw - v * (118 - jaw) * 0.75
          : v < 0.5
            ? jaw - (jaw - angle - 5) * (2 * v) ** 1.5
            : (angle + 5) * Math.sqrt(2 - 2 * v);
      const x = (rand() * 2 - 1) * 122;
      const d = Math.abs(x);
      const cheek = faceRamp((d - lip + 9) / (jaw - lip + 9));
      const patch = faceRamp((25 - d) / 15);
      const corner = faceRamp((d - lip + 22) / 36);
      const start = (lower + 20 - 16 * patch) * (1 - corner) + (seam + 7 - 71 * cheek) * corner;
      const side = faceRamp((d - jaw + 20) / 20) * faceRamp((y - 228) / 73);
      // Leave a soft hollow either side of the soul patch, then blend
      // towards the cheek gradually, including below the mouth corners.
      const amount = Math.max(faceRamp((y - start + 31) / 64) ** 1.7, side) * faceRamp((edge - d) / 12);
      if (!amount || (d < lip + 2 && y < lower + 1 - 8 * (d / lip) ** 2)) continue;
      const len = (stubble ? 2.5 : 9) * (0.45 + 0.99 * rand());
      const flow = -x * 0.004 + (rand() - 0.5) * 0.95 + 0.18 * Math.sin(x * 0.25 + y * 0.09);
      strand(x + offset, y, flow * len, len, amount * (stubble ? 0.27 : 0.72));
    }
  }
  // Both moustache styles taper at the mouth corners. Preserve the cleft
  // over the upper lip and keep the tips out of the lip seam.
  const half = lip + (pencil ? -1 : style === 4 ? 14 : 7);
  for (let i = 0; i < (pencil ? 450 : style === 3 ? 770 : 1050); i++) {
    const x = (rand() * 2 - 1) * half;
    const d = Math.abs(x),
      u = d / half;
    const end =
      upper +
      (seam - upper + 4) * u * u +
      (pencil ? -1 : 1) +
      (rand() - 0.5) * (pencil ? 3 : 6) +
      (style === 4 ? 13 * u ** 5 : 0);
    const start = pencil ? end - 7 : nose + 1 + (seam - nose - 9) * u * u + (rand() - 0.5) * 7;
    if (end <= start) continue;
    const y = start + rand() * (end - start);
    const len = Math.min(end - y + rand() * 2, (stubble ? 2 : 10) * (0.65 + rand()));
    const strength =
      (0.4 + 0.6 * faceRamp(d / 10)) *
      faceRamp((half - d) / 16) *
      faceRamp((y - start + 2) / (pencil ? 4 : 13));
    const flow = (x / half) * 0.42 + Math.sign(x) * 0.22 + (rand() - 0.5) * 0.55;
    strand(x, y, flow * len, len, strength * (stubble ? 0.33 : 0.68));
  }
  return { coverage, light };
}
function fieldWhiskers(p, face, style, rgb, photo, hair = face) {
  if (!style) return;
  const army = photo ? 1 + rosterPhotos.findIndex(sheet => sheet[face] === photo) : 0;
  const fit = whiskerFits[army][face];
  const cx = photo ? printPoint(photo[6]) : facePoints[face][6];
  if (whiskerCache?.fit !== fit) whiskerCache = { fit };
  const { coverage, light } = (whiskerCache[style] ??= whiskerFibres(fit, style, 8954 + army * 12 + face));
  // Take the actual rendered hair pigment from inside the crown. A shaved
  // head has no such reference, so use the selected dye's midtone alone.
  const tint = hairTones.indexOf(rgb);
  const mid = tintLevels[tint]?.[1] ?? rgb[1] * 0.6;
  const tone = rgb.map(c => mid * (1 + 0.75 * (c / rgb[1] - 1)));
  if (hair !== 5) {
    const mean = [0, 0, 0];
    for (let y = 39; y < 63; y++)
      for (let x = 225; x < 295; x++) for (let k = 0; k < 3; k++) mean[k] += p[(y * 512 + x) * 4 + k];
    for (let k = 0; k < 3; k++) tone[k] = tone[k] * 0.47 + (mean[k] * 0.53) / 1680;
  }
  // The coverage mask is 256 wide, centred on the mouth of the 512 px print.
  const origin = 225 * 512 + cx - 128;
  const ref = photo ? photo[12][1] : facePoints[face][9][1];
  for (let i = 0; i < coverage.length; i++) {
    const a = coverage[i];
    if (!a) continue;
    const j = (origin + (i >> 8) * 512 + (i & 255)) * 4;
    const illumination = 0.67 + 0.57 * Math.min(1.4, p[j + 1] / ref);
    const shine = light[i] * illumination;
    const shadow = 1 - Math.sqrt(a) * (style === 3 ? 0.21 : 0.36) - a * 0.55;
    for (let k = 0; k < 3; k++) p[j + k] = p[j + k] * shadow + tone[k] * shine + Math.max(0, shine - a) * 16;
  }
}
