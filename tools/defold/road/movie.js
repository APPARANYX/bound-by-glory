// Resolve the two stills, caption and overlay geometry from the campaign
// clock alone. Coordinates are in the original 1200 by 580 art space.
function roadMovie(index, close) {
  const length = close ? 8 : 9,
    split = close ? 3.5 : 4.35;
  const moment = close ? undefined : [2.52, 4.55, 2.44][index];
  const direction = index % 2 ? 1 : -1;
  const dust = Array.from({ length: 76 }, (_, k) => [
    (k * 547) % 1200,
    (k * k * 17 + 36) % 580,
    ((k * 47) % 100) / 100
  ]);
  function sample(t, still) {
    const flip = t >= split;
    const caption = flip ? 1 : 0;
    if (still) return { caption, blend: caption };
    const portion = flip ? (t - split) / (length - split) : t / split;
    const after = t - moment;
    return {
      caption,
      blend: Math.min(1, Math.max(0, (t - split + 0.26) / 0.52)),
      scaleA: 1.035 + (0.061 * t) / split,
      scaleB: 1.11 - 0.07 * portion,
      leftA: direction * (1.1 - t * 0.54),
      leftB: direction * (-2 + portion * 3),
      opacity: Math.min(1, Math.max(0.12, t * 2.5), Math.max(0.1, (length - t) * 1.6)),
      title: Math.max(0, Math.min(1, (t - 0.24) * 2, (length - 0.1 - t) * 2, Math.abs(t - split) * 4)),
      particles: dust.map(([x, y, r]) => [
        (x + (9 + r * 24) * t) % 1200,
        (580 + y - t * (7 + 16 * r) + Math.sin(t * 1.45 + r * 7) * 6) % 580,
        0.55 + 1.8 * r,
        (0.12 + 0.15 * r) * (1 + Math.sin(r * 20 + t * 2))
      ]),
      flash: after > 0 && after < 0.8 ? 0.16 * Math.exp(-after * 7) : 0
    };
  }
  return { length, sample };
}
