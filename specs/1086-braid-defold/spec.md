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
No tactical change, physical validation or paired benchmark. Roll back by deleting the generated directory and reverting tooling. The original static export stays available. Mobile certification remains separate.

### User Story 2 — Run the live battle in Defold

**Owner (layer and capability)**: Astra, export and presentation. BRAID world retains sole ownership of movement, decisions, collision, damage, casualties and objectives.
**Requirements**: FR-005, FR-006, FR-007

- **FR-005** Bundle the existing simulation for live fixed steps and route possession, movement and combat through its public API. No duplicate tactical logic.
- **FR-006** Show live poses, combat, weather, destruction, visibility and player HUD in Defold.
- **FR-007** Validate a generated battle against the source and execute a native smoke test. Keep the static converter and source game independent.

SC-004. Same seed and controls produce matching tick samples in the source and bundle. Show movement, AI activity, firing and actual damage. SC-005. A native build initializes and exercises the live loop. GPU, phone and performance claims require separate evidence.
