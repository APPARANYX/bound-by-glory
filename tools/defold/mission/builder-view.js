// Opt-in. Own the drawing surface only. The editor retains its camera,
// selection, order overlays, saved objects and the existing play boundary.
let builderView;
function builderFallback(error) {
  builderView = null;
  map.dataset.renderer = 'legacy';
  console.warn('Builder terrain fallback', error.message);
}
async function openBuilderView() {
  map.dataset.renderer = 'legacy';
  if (new URLSearchParams(window.location?.search).get('sharedBuilderView') !== '1') return;
  try {
    builderView = await makeBuilderView();
    map.dataset.renderer = 'defold';
  } catch (error) {
    builderFallback(error);
  }
}

async function makeBuilderView() {
  const globalThis = {},
    module = undefined,
    options = { sharedGameView: '1', __paint: true };
  const location = {
    search: '?terrainArt=normandy&scenario=mission&detail=' + (mobile() ? 'mobile' : 'full')
  };
  const sheets = [];
  function Image() {
    const image = new window.Image();
    sheets.push(image);
    return image;
  }
  /* DEFOLD_TERRAIN */
  if (gameView.status.mode !== 'shared') throw Error('Scene table mismatch ' + gameView.status.mismatch);
  BraidClimate.prepareDistrict({});
  // All startup requests are issued synchronously. Keep the original game's
  // sheet callbacks and wait for them before publishing any surface.
  await Promise.all(
    sheets.map(
      image =>
        new Promise((resolve, reject) => {
          const loaded = image.onload;
          image.onload = () => {
            try {
              if (image.naturalWidth !== 1254 || image.naturalHeight !== 1254)
                throw Error('Empty terrain sheet');
              loaded?.call(image);
              resolve();
            } catch (error) {
              reject(error);
            }
          };
          image.onerror = () => reject(Error('Missing Defold terrain sheet'));
        })
    )
  );
  const art = globalThis.BraidTerrainArt;
  let shore;
  function coast(chapter) {
    if (chapter !== 1 && chapter !== 2) {
      shore = null;
      return;
    }
    if (shore?.chapter === chapter) return shore.sheet;
    const image = new window.Image(),
      entry = (shore = { chapter });
    image.onload = () => {
      if (!builderView || entry !== shore || mission.chapter !== chapter) return;
      entry.sheet = image;
      paint();
      redraw();
    };
    image.onerror = () => {
      if (!builderView || entry !== shore || mission.chapter !== chapter) return;
      builderFallback(Error('Missing shore ' + chapter));
      paint();
      redraw();
    };
    image.src = 'sprites/terrain/shore-' + chapter + '.webp';
  }
  // Retain the full feature order for the worker's index-seeded crowns and
  // walls. Only restrict the pixels to repaint when that order is stable.
  let previous;
  function draw(ctx, draft, viewport) {
    const terrain = E.compile(draft);
    const { features, roads, size } = terrain;
    beachArt.init(draft, { missionMap: terrain });
    beachArt.indexTrees(features);
    beachArt.sheet = viewport ? coast(draft.chapter) : null;
    beachArt.span = size;
    const { width: w, height: h } = ctx.canvas;
    const matrix = ctx.getTransform(),
      { e, f } = matrix,
      // Some canvas hosts round the transform to float32. Derive the
      // full draft scale from exact pixel dimensions like the game worker.
      L = viewport ? w / size : matrix.a;
    let plan, layout;
    if (viewport) {
      layout = JSON.stringify([
        draft.chapter,
        !!beachArt.sheet,
        draft.objects.map(o => [o.type, o.skin]),
        features.map(o => o.type)
      ]);
      plan = missionTerrainPlan(draft, w, h, matrix, previous?.layout === layout ? previous.state : null);
      if (!plan.tiles.length) return;
    }
    const xy = (x, z) => [e + x * L, f + (size - z) * L];
    const region = { x0: -e / L, x1: (w - e) / L, z0: size - (h - f) / L, z1: size + f / L };
    ctx.save();
    try {
      ctx.resetTransform();
      if (plan) {
        const clip = new Path2D();
        for (const { x, y, step } of plan.tiles) clip.rect(x, y, step, step);
        ctx.clip(clip);
      }
      for (const layer of ['ground', 'over']) {
        art.paintRegion(ctx, xy, L, region, features, roads, w, h, layer, terrain.scenery);
      }
      // The campaign detaches roofs for fading. An editor has no indoor
      // observer, so compose them fully opaque at the same padded extents.
      art.buildingTops(ctx, xy, L, region, { terrain }, (room, hw, hd) => {
        if (!beachArt.roof(ctx, room, L) && !art.roof(ctx, room, hw, hd)) art.plainRoof(ctx, room, hw, hd, L);
      });
      // Concrete rooms are omitted by the normal masonry pass.
      for (const room of features)
        if (room.type === 'building' && room.concrete) {
          ctx.save();
          ctx.translate(...xy(room.x, room.z));
          ctx.rotate(-room.a);
          beachArt.roof(ctx, room, L);
          ctx.restore();
        }
      if (plan) previous = { layout, state: plan.state };
    } finally {
      ctx.restore();
    }
  }
  return draw;
}

function paintBuilder(ctx, draft, viewport = false) {
  if (builderView) {
    try {
      return builderView(ctx, draft, viewport);
    } catch (error) {
      builderFallback(error);
    }
  }
  paintTerrain(ctx, draft, Art, viewport);
}
