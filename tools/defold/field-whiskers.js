// Coordinates in the 512 px source cells, before face shaping. Draw in small
// batches so even the short beard needs only a handful of canvas strokes.
function fieldWhiskers(ctx, face, style, rgb, photo) {
  if (!style) return;
  // Center, nose base, upper lip, mouth seam, lower lip, half mouth,
  // half jaw and bottom of chin.
  const [cx, nose, upper, seam, lower, lip, jaw, chin] = photo
    ? [
        printPoint(photo[6]),
        printPoint(photo[5]) + 9,
        printPoint(photo[7]) - 12,
        printPoint(photo[7]),
        printPoint(photo[7]) + 17,
        44,
        101,
        printPoint(photo[8]) - 5
      ]
    : [
        [265, 285, 310, 320, 335, 43, 105, 401],
        [261, 277, 299, 322, 344, 48, 109, 404],
        [264, 297, 319, 333, 351, 40, 106, 407],
        [264, 291, 312, 324, 342, 43, 104, 400],
        [263, 287, 310, 322, 340, 45, 107, 399],
        [263, 283, 307, 320, 338, 44, 106, 400]
      ][face];
  const pencil = style === 1,
    stubble = style === 3;
  let seed = 6214 + face;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ctx.save();
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 12; pass++) {
    const shade = [0.35, 0.43, 0.72, 0.54, 0.8, 0.6, 0.5, 0.92, 0.56, 1.1, 0.65, 1.45][pass];
    const highlight = pass > 8 && shade > 1;
    ctx.strokeStyle =
      'rgb(' + rgb.map(v => Math.min(255, Math.round(v * shade + (highlight ? 25 : 0)))).join(',') + ')';
    ctx.globalAlpha = (highlight ? 0.22 : pass < 2 ? 0.31 : 0.56) * (stubble ? 0.56 : 1);
    ctx.lineWidth = pass < 2 ? (stubble ? 1.6 : 2.4) : highlight ? 0.55 : stubble ? 0.78 : 0.85;
    ctx.beginPath();
    if (style >= 3) {
      for (let i = 0; i < (stubble ? 740 : 1040); i++) {
        const dx = (rand() * 2 - 1) * jaw,
          d = Math.abs(dx),
          u = d / jaw;
        const y = 240 + rand() * 168;
        // Sideburns narrow toward the ears. Keep a clean strip around the
        // lower lip and leave two lighter areas on either side of the chin.
        const top =
          d < lip
            ? lower + 2 + 14 * Math.sin(Math.min(d / 50, 1) * Math.PI) ** 2
            : seam + 13 - 104 * ((d - lip) / (jaw - lip)) ** 2.25;
        const bottom = chin - 72 * u * u - 39 * u ** 25;
        if (y < top + (rand() - 0.5) * 22 || y > bottom + (rand() - 0.5) * 7) continue;
        if ((d < lip && y < lower + 3) || (d > 24 && d < lip && y < lower + 10 && rand() < 0.75)) continue;
        const x = cx + dx;
        const len = (stubble ? 2.4 : 10) * (0.45 + 0.8 * rand());
        const flow = -dx * 0.0028 + (rand() - 0.5) * 0.9;
        ctx.moveTo(x, y);
        ctx.lineTo(x + flow * len, y + len);
      }
    }
    // The center hairs fall vertically. Outer hairs follow the lip toward
    // the corners and end slightly lower on the chevron.
    const width = lip + (pencil ? -4 : style === 4 ? 7 : 4);
    for (let i = 0; i < (pencil ? 50 : stubble ? 47 : 120); i++) {
      const dx = (rand() * 2 - 1) * width,
        d = Math.abs(dx),
        u = d / width;
      if (d < rand() * (pencil ? 3 : 1) || u > 0.83 + rand() * 0.22) continue;
      const end =
        upper +
        (pencil ? -2 : stubble ? -2 : 4) +
        (seam - upper + (pencil ? 0 : 2)) * u ** 2.35 +
        (rand() - 0.5) * (pencil ? 2 : 6);
      const start = pencil
        ? end - 6
        : nose + 6 + (seam - nose - 7) * u ** 1.95 + Math.max(0, 3 - d * 0.45) + (rand() - 0.5) * 8;
      const length = end - start;
      const y = start + Math.max(0, length) * rand();
      const len = stubble ? rand() * 2 : Math.min(Math.max(1, end - y + rand() * 3), 4 + 12 * rand());
      const x = cx + dx;
      const flow = (dx / width) * 0.85 + Math.sign(dx) * Math.min(0.2, d * 0.03) + (rand() - 0.5) * 0.49;
      ctx.moveTo(x, y - 1);
      ctx.quadraticCurveTo(x + flow * len * 0.65, y + len * 0.35, x + flow * len, y + len);
    }
    ctx.stroke();
  }
  ctx.restore();
}
