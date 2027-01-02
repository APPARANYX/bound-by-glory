// Same game atlas, terrain code and image readiness barrier for both editors.
async function openSharedTerrain(mobile) {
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
  return { art, beachArt, gameView };
}
