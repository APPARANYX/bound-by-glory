// Campaign scenery owns its own texture pages. A descriptor is immutable
// even when an impact retires the feature before the page is decoded.
function sceneryFrame(b) {
  const active = new Map();
  let serial = 0,
    revision = -1;
  return function (data) {
    if (!persistentScenery) return;
    const added = [],
      removed = [];
    const sync = (f, kind, visible) => {
      if (!visible) {
        if (active.has(f)) removed.push(active.get(f));
        active.delete(f);
        return;
      }
      if (active.has(f)) return;
      active.set(f, ++serial);
      const hw = kind === 3 ? f.length / 2 : f.hw;
      const hd = kind === 3 ? f.w / 2 : f.hd;
      const a = f.a || 0,
        c = Math.abs(Math.cos(a)),
        s = Math.abs(Math.sin(a));
      // Pass the original world angle to the painter so baked lighting
      // and the seeded variants still match the map. Include shadow bleed.
      const w = 2 * (hw * c + hd * s + 2.5),
        h = 2 * (hw * s + hd * c + 2.5);
      const scale = Math.min(16, 1020 / Math.max(w, h));
      added.push([serial, f.x, f.z, hw, hd, a, kind, scale, Math.ceil(w * scale), Math.ceil(h * scale)]);
    };
    if (data.revision !== revision) {
      revision = data.revision;
      const features = b.terrain.features;
      for (const f of features) {
        if (f.works === 'hedgehog' || f.works === 'teeth')
          sync(f, f.works === 'hedgehog' ? 1 : 2, f.type !== 'breach');
      }
    }
    // These rows belong to the work sites, not terrain.features. Completion
    // can change independently of the terrain revision.
    for (const site of b.engineers?.sites || []) if (site.skin === 'teeth') sync(site, 3, !site.done);
    if (removed.length) data.sceneryGone = removed;
    if (!added.length) return;
    const pages = [];
    let x = 0,
      y = 0,
      row = 0,
      page;
    for (const r of added.sort((a, b) => b[9] - a[9])) {
      const w = r[8] + 4,
        h = r[9] + 4;
      if (x + w > 1024) {
        x = 0;
        y += row;
        row = 0;
      }
      if (!page || y + h > 1024) {
        page = { side: 1, items: [] };
        pages.push(page);
        x = y = row = 0;
      }
      r.push(x + 2, y + 2);
      page.items.push(r);
      x += w;
      row = Math.max(row, h);
      while (page.side < Math.max(x, y + h)) page.side *= 2;
    }
    data.sceneryPages = pages;
  };
}

function scenerySheet(canvas, page) {
  canvas.width = canvas.height = page.side;
  const g = canvas.getContext('2d');
  for (const [, x, z, hw, hd, a, kind, scale, w, h, left, top] of page.items) {
    const cx = left + w / 2,
      cy = top + h / 2;
    g.save();
    g.beginPath();
    g.rect(left, top, w, h);
    g.clip();
    if (kind === 3) {
      g.translate(cx, cy);
      g.scale(scale, scale);
      g.rotate(-a);
      globalThis.BraidEngineerArt.draw(g, { x, z, a, length: 2 * hw, w: 2 * hd, skin: 'teeth' });
    } else {
      beachArt.local(g, { x, z, hw, hd, a, works: kind === 1 ? 'hedgehog' : 'teeth' }, () => [cx, cy], scale);
    }
    g.restore();
  }
  return canvas;
}
