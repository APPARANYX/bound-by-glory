# Preview

Use Mission Builder → Missions → Starter missions → Normandy Hinterland · 5 km landscape preview, or load `hinterland.html?seed=107` in the built Defold web bundle. On the standalone owner preview, the same six campaign sheets are embedded for offline use.

Use Fit map, wheel or pinch to zoom and drag to pan. Select a location from the list to zoom in. Rename or move a neutral map marker. Export/import the compact landscape JSON, or reload to restore the local draft. The preview is map authoring only and intentionally cannot launch a battle. No production or legacy mission limits have been changed.

Run the offline check: `node tools/defold/mission/hinterland-test.cjs` from the repo root (with the Defold npm dependencies installed). It checks five development seeds, round-trip persistence, and two native canvas raster views using the existing campaign art. Request Kit's exact-head browser and phone verification before any merge.
