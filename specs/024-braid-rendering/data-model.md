# Object and scene data model

**Proposal for M1–M5** · [Consumer contract](contracts/scene.md)

## Definition and instance boundaries

| Record | Stable fields and authority | Constraints |
|---|---|---|
| Manifest | Content version, schema version, approved asset revision, definitions, alias table and migrations | Unique immutable IDs. Alias resolution ends at exactly one canonical ID. A removed ID remains reserved. |
| Definition | Object ID, picker family, permitted contexts, variant keys, visual parts, physical profile reference, optional child slots | Every object is explicitly decorative, physical, composite or a non-placeable reference. Art and logic may share an ID without sharing a bounding box. |
| Visual part | Part ID, source sheet and crop or existing metadata reference, local pivot, world size, local transform, animation, shadow, material, semantic pass and ordering key | Atlas pixels use top-left origin and positive dimensions. Pivots use normalized local coordinates. Generated exports keep original and packed dimensions distinct. |
| Variant | Variant ID, accepted region and season overrides, part overrides | A different image cannot change physical behavior. A physical difference requires a declared profile or distinct type with migration review. |
| Physical profile | Profile ID, local shapes, openings, height bands, movement, sight and cover references, state variants | Resolve through the existing terrain owner. Explicit empty profiles are valid for decorations. Unknown profiles fail validation. No parallel physics or cover solver. |
| Placement | Stable instance ID, canonical definition and variant, map position, orientation, authored size, optional parent and local transform | One authoritative transform per instance. A group expands to stable child IDs. Each physical component registers once. |
| Scene | World bounds, map revision, generator version and seed where applicable, manifest version, placements, environmental settings, edits and marker IDs | Separate canonical content from transient view state. Camera, cache, active adapter, animation phase and resolution never enter physical identity. |
| Runtime state | Existing world owner supplies current state and revision | State changes invalidate affected visuals and terrain queries together. An evicted image does not reset the object. |

## Examples to resolve against source during M1

- **Tree** has one picker entry. Oak, ash and spruce select artwork. The trunk supplies physical geometry, and the canopy can sway and overlap adjacent cells.
- **House** has a footprint with openings, walls, roof, shadow and optional garden parts. An open doorway must remain open after rotation. Hiding the roof does not remove its walls.
- **Bridge** has deck, end pieces and shadow. The terrain owner supplies the crossing surface. A change to the water animation cannot remove that crossing.
- **Truck** can refer to civilian scenery or the appropriate existing game presentation. Body and wheel crops form one visual object. A parked illustration never implicitly creates a live vehicle.
- **Trench** can have several stamps and joined sections. The approved terrain geometry supplies the physical interpretation. Repeated stamps never duplicate physical geometry.

## Lifecycle

Resolve legacy aliases → validate definition and instance → build a canonical scene → compile presentation and terrain projections separately → verify references → publish atomically. Keep the last accepted scene on failure. Draft edits create a new revision. Discard stale callbacks after a seed swap. Release presentation resources when no visible scene references them.

Persist authored IDs and edits independently of generated artwork. A generator-version migration must be explicit and reversible on a copy. Report every unsupported reference before writing anything.
