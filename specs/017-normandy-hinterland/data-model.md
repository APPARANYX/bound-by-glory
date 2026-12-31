# Landscape authoring contract v1

Separate format `braid-landscape` with version 1, preset `normandy-hinterland`, size 5000, unsigned 32-bit seed, and exactly twelve marker records with stable A–L IDs, names (1–50 characters) and finite in-bounds coordinates. The full generated preview uses metres with origin at the northwest and positive y down; any future conversion to the existing north-positive world contract must explicitly transform it.

The deterministic generator privately produces parcel polygons, decorative hedge polylines, connected decorative road polylines, settlement scenery and incidental roadside farms. All arrays use stable IDs. The compact authoring file records seed/version and marker edits; restoring it regenerates original geography. It cannot encode unit orders, playable scenario logic or third-party code. It is not a `braid-mission` file.
