# Implementation plan — Normandy Hinterland

Base: BRAID experiment PR #905, `f7d925ff07499c838050d38fd3548b9399967f5a`.
Specification review: Ivan approved #1413 and explicitly requested implementation and a visual preview. First slice is landscape-only, not a playable battle scenario.

## Architecture and scope

- A new deterministic landscape module in `tools/defold/mission/hinterland.js` owns a fictional layout independent of the simulation and existing mission templates. It creates a 5,000 m square, variable irregular parcels, broad woodland clusters, decorative hedges, interconnected curving roads, named settlements and incidental roadside farms, and twelve neutral annotations.
- Existing campaign sheets provide artwork. A standalone, viewport-only authoring painter and preview are packaged alongside Mission Builder. At fit or during interaction use a single bounded overview raster; on settling redraw visible details. No full-resolution 25 km² texture, engine changes, KTX2 changes, or changes to existing small-map mission validation.
- Seed and version recreate the geography; the compact landscape document records editable marker names/positions. Do not silently import this distinct format as a playable mission. Manual terrain editing and conversion to a larger executable mission are subsequent work, not this first preview.
- Mission Builder's starter menu links to the opt-in preview. Backward compatibility: other templates, map sizes, validation, save files and gameplay are unchanged.
- A geometry/data test across fixed development seeds and a native canvas raster check use the repo's campaign art. This is not browser QA. Kit owns exact-head desktop/phone preview validation; record timings, image load results, map bounds, zoom/pan and persistence.

## Constitution check

One landscape data owner and one authoring presentation reader. No new Macro/Meso/Micro owner; no gameplay behavior, weapon, command or order changes. Determinism checked offline only, no battle benchmark. Existing maps remain opt-out controls. Roll back first slice by removing its menu entry/export and dedicated files. No modifications to Main or #905 directly. Explicit owner approval and green exact-head CI required before merging. Existing full suite remains required.

## Delivery increments

1. Opt-in visual authoring preview and seed/marker data contract; geometry and non-browser raster evidence. Native HTML5 artifact for immediate owner visual feedback.
2. Kit desktop/phone QA on the exact deployed Defold bundle and owner review of foliage/road/settlement art. Refine preview based on that evidence.
3. After separate review of large-map compatibility, implement authoring terrain edits and safely support the generated landscape in Mission Builder's existing versioned file flow. Do not change the legacy small-map format by silently accepting a new file kind. No claim of executable battle support until separately validated.

## Configurable preview extension

One versioned landscape record feeds generation, climate presentation and the regional variants in that order. Pass the extent per map. Cap retries and the number of markers. Preserve the v1–3 generation path and never bake lighting into geography. Composite conditions only on the visible surface, sharing a single active set of materials. No gameplay or renderer migration. Review found one scale dependency spanning the camera, generator and save validation, so these ship together on #1418.
