# Landscape authoring contract v1

Separate format `braid-landscape` with version 1, preset `normandy-hinterland`, size 5000, unsigned 32-bit seed, and exactly twelve marker records with stable A–L IDs, names (1–50 characters) and finite in-bounds coordinates. The full generated preview uses metres with origin at the northwest and positive y down; any future conversion to the existing north-positive world contract must explicitly transform it.

The deterministic generator privately produces parcel polygons, decorative hedge polylines, connected decorative road polylines, settlement scenery and incidental roadside farms. All arrays use stable IDs. The compact authoring file records seed/version and marker edits; restoring it regenerates original geography. It cannot encode unit orders, playable scenario logic or third-party code. It is not a `braid-mission` file.

## Version 2 — organic rural art variation

Version 2 keeps the same seed, 5,000 m extent and twelve editable marker records, while adding curved parcel edges, different boundary materials (hedge, wooden fence and stone wall), illustrated waterways, irregular ponds, bridge artwork and shaded lane verges. These are preview-only scenery; no elevation, collision, traversability or live mission behavior is defined. Version 1 exports still restore with the original generator. The new preview uses a separate local storage key to avoid replacing older saved layouts.

## Configurable landscapes (v4)

The new record keeps the landscape format, metre coordinates and preset identifier. The options object stores the following values.

- `size` matches the top-level extent, 1000 through 5000 in 1000 m steps.
- `count` is 1–12 or 0 for automatic counts of 3, 5, 7, 9 and 12 in order of size. The saved marker array must match.
- `region` accepts normandy, ardennes, tuscany, polders or desert. Settlement, woodland and water are separate low, normal or high selectors named `settlement`, `woodland` and `water`.
- `season`, `weather` and `light` use the BRAID climate vocabulary. They affect display only. The default is summer, clear, noon.

The preview writes a v4 storage key and can open the previous v3 draft without modifying its original bytes. Old exports keep their geometry. Changing conditions on a v3 draft promotes its next save to v4. Version 1 and 2 layouts require Generate before using the new conditions.
