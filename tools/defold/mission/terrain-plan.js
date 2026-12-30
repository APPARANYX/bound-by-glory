// Pure editor display data. Keep terrain order, device-pixel tile edges
// and invalidation independent of the target used to display the mission.
function missionTerrainPlan(m, width, height, matrix, prior) {
  function bounds(o, size) {
    const { x, z, x2 = x, z2 = z, w = 0, h = 0, r = 0 } = o;
    const pad = h ? Math.hypot(w, h) * 0.5 + 12 : r ? r * 2.6 + 2 : w * 1.5 + 6;
    return [
      Math.min(x, x2) - pad,
      size - Math.max(z, z2) - pad,
      Math.max(x, x2) + pad,
      size - Math.min(z, z2) + pad
    ];
  }
  function changedArea(prev, items, size) {
    if (!prev) return [0, 0, size, size];
    let i = 0,
      n = items.length,
      b = prev.length;
    while (i < n && i < b && items[i].key === prev[i].key) i++;
    while (n > i && b > i && items[n - 1].key === prev[b - 1].key) {
      n--;
      b--;
    }
    if (i === n && i === b) return null;
    let l = size,
      t = size,
      r = 0,
      d = 0;
    for (const { box } of [...items.slice(i, n), ...prev.slice(i, b)]) {
      l = Math.min(l, box[0]);
      t = Math.min(t, box[1]);
      r = Math.max(r, box[2]);
      d = Math.max(d, box[3]);
    }
    return [l, t, r, d];
  }

  const objects = m.objects.filter(o => !['objective', 'us', 'ge'].includes(o.type));
  const tides = m.objects.filter(o => o.skin === 'tide').sort((a, b) => a.x - b.x);
  const scale = matrix.a;
  const { size, seed } = m;
  if (
    scale <= 0 ||
    Math.abs(width - size * scale) > 1 ||
    matrix.d !== scale ||
    matrix.b ||
    matrix.c ||
    matrix.e ||
    matrix.f
  ) {
    return { objects, tides, tiles: null };
  }
  // Shore segments form one connected polygon with a map-wide beach wash.
  // Editing even one endpoint can change tiles far outside that segment.
  const key = JSON.stringify([size, seed, width, height, scale, tides]);
  const tiles = [];
  const items = objects.map(o => ({ key: JSON.stringify(o), box: bounds(o, size) }));
  const dirty = changedArea(prior && prior.key === key && prior.items, items, size);
  const state = { key, items };
  if (!dirty) return { objects, tides, tiles, state };
  const step = Math.ceil(width / Math.max(1, Math.round(width / 510)));
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step) {
      const x1 = x / scale,
        y1 = y / scale,
        x2 = (x + step) / scale,
        y2 = (y + step) / scale;
      const intersects = ([l, t, r, b]) => l < x2 && t < y2 && r > x1 && b > y1;
      if (!intersects(dirty)) continue;
      tiles.push({ x, y, step, objects: objects.filter((_, i) => intersects(items[i].box)) });
    }
  return { objects, tides, tiles, state };
}
