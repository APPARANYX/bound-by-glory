# Hinterland landscape preview

Open Mission Builder → Missions → Starter missions → Hinterland · 1–5 km landscape preview. The separate Canvas 2D page ships with the Defold web bundle. It previews scenery and markers only. Executable mission limits and the battle renderer are unchanged.

1. On phones, open **Map settings**. On desktop, use the right sidebar.
2. Pick a region, map size, settlement density, woodland, water and marker count. Choose **Generate landscape**. The same seed and settings reproduce the same geography.
3. Choose **Village**, **River**, **Lane**, **Fields** or an item in Scenery. Change the season, weather or time of day without regenerating. Motion toggles foliage, water and precipitation. Drag to pan, pinch or scroll to zoom, or use **Fit map**.
4. Select a marker to rename or move it. Export a JSON copy to keep a particular landscape. Import restores its settings and markers. A temporary preview protects the existing draft until you explicitly keep or replace it.

The built page accepts `hinterland.html?seed=107&size=2000&region=ardennes&season=winter&weather=snow&light=dusk&view=village`. Sizes use metres. The standalone copy embeds the same 17 campaign sheets. Regional presets are fictional and share that artwork.

With the pinned Defold npm dependencies installed, run `node tools/defold/mission/hinterland-test.cjs` from the repository root. It covers the reference landscape, the five extents, import validation, marker edits, climate pixels, motion and preview controls. Request Kit's desktop and phone verification for each pushed revision.
