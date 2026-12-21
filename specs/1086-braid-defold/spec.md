# BRAID to Defold converter

**Status**: Active

Ivan requested a converter following #1086. Target the standalone BRAID Lab. A new offline project is the sole output. Keep the browser game and all its assets intact.

### User Story 1 — Inspect a seeded scenario in Defold

**Owner (layer and capability)**: Astra, offline export only. The existing world, painter, atlas and weapons modules own the source data.
**Requirements**: FR-001, FR-002, FR-003, FR-004

- **FR-001** Export the requested scenario, seed, initial roster, features, roads, objectives and a baked terrain image.
- **FR-002** Convert role and faction sheets to animation resources with original order, timing and metadata. Support a small default selection and batch export.
- **FR-003** Compile the BRAID weapons module to callable Lua. Check results against the source.
- **FR-004** Produce an isolated Defold project that displays the map and roster. Reject invalid inputs and existing destinations.

## Acceptance Evidence

SC-001. Compare a fixed export with the source world and decoded sheets. Build with Bob.
SC-002. Match issued weapons, dispersion, hit scaling and flight results within numeric tolerance on both sides.
SC-003. Reject bad requests without publishing a partial project.
No tactical change, physical validation or paired benchmark. Roll back by deleting the generated directory and reverting tooling. Live AI, dynamic painting, combat controls and mobile certification are outside this converter.
