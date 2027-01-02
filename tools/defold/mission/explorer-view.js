// Hinterland has a north-west origin. Convert visible placements once at
// the boundary and use the same ground worker code as the Mission Builder.
async function openExplorerView(mobile) {
  const { art, beachArt, gameView } = await openSharedTerrain(() => mobile);
  const names = ['oak', 'ash', 'spruce', 'thorn', 'bramble'];
  const frames = gameView.tables['terrain-art.frames'];
  for (const [i, name] of names.entries()) {
    if (String(frames[name]) !== String(BraidScenery.atlasFrames[i])) throw Error('Unexpected crown ' + name);
  }
  function begin(ctx, size, view, sheets, materials) {
    const distant = view.overview || view.scale < 0.57;
    const crownMaterials = {};
    names.forEach((key, i) => {
      // A partial landscape sheet set can still use the game atlas loaded
      // by openSharedTerrain. Never pass an absent image to drawImage.
      if (!sheets['terrain-normandy']) return;
      crownMaterials[key] = {
        sheet: sheets['terrain-normandy'],
        shadow: materials.shadows[i],
        tile: distant && materials.small[i]
      };
    });
    const roofMaterial = sheets['normandy-village'] && { sheet: sheets['normandy-village'] };
    const { x, y, width, height, scale } = view;
    const cx = width / 2 - x * scale,
      cy = height / 2 - y * scale;
    // Apply the camera once to metre-space geometry, including the shadow.
    // Pre-scaling each stamp rounds fractional overview pixels differently.
    const xy = (east, north) => [east, size - north];
    const region = {
      x0: -cx / scale,
      x1: (width - cx) / scale,
      z0: size - (height - cy) / scale,
      z1: size + cy / scale
    };
    const features = [];
    function tree(tx, ty, radius, index) {
      const f = { type: 'hedge', x: tx, z: size - ty, r: 0.65, h: 5, canopy: radius };
      const key = names[index % names.length];
      beachArt.crowns.set(f, index % names.length < 3 ? gameView.variant('tree', key) : key);
      features.push(f);
    }
    function flush() {
      if (!features.length) return;
      ctx.save();
      try {
        ctx.setTransform(scale, 0, 0, scale, cx, cy);
        art.paintRegion(ctx, xy, 1, region, features, [], width, height, 'over', { crownMaterials });
      } finally {
        features.length = 0;
        ctx.restore();
      }
    }
    function roof(tx, ty, w, h, angle, variant) {
      flush();
      // The input is the outer roof extent. The shared pass adds 45 cm of eaves.
      const room = {
        type: 'building',
        x: tx,
        z: size - ty,
        a: -angle,
        hw: w / 2 - 0.45,
        hd: h / 2 - 0.45,
        roofMaterial,
        missionRoof: variant
      };
      ctx.save();
      try {
        ctx.setTransform(scale, 0, 0, scale, cx, cy);
        art.buildingTops(ctx, xy, 1, null, { terrain: { features: [room] } }, (f, hw, hd) => {
          if (!art.roof(ctx, f, hw, hd)) art.plainRoof(ctx, f, hw, hd, 1);
        });
      } finally {
        ctx.restore();
      }
    }
    // District and camp footprints can already be in a rotated parent frame.
    function localRoof(w, h, variant) {
      const f = { type: 'building', x: 0, z: 0, hw: w / 2, hd: h / 2, missionRoof: variant };
      if (roofMaterial) f.roofMaterial = { ...roofMaterial, tiles: distant && materials.roofs };
      if (!art.roof(ctx, f, w / 2, h / 2)) art.plainRoof(ctx, f, w / 2, h / 2, 1);
    }
    return { tree, flush, roof, localRoof };
  }
  return { begin, revision: gameView.status.revision };
}
