# BRAID retained rendering preview
**Status**: Active

### User Story 1 — Play a soldier and inspect the same battle on the map
**Owner (layer and capability)**: BRAID Lab presentation, Astra. Simulation, visibility decisions, timing and art assets remain unchanged.
**Requirements**: FR-001, FR-002, FR-003

- **FR-001** Keep visible ground, scenery and actor sprite groups across frames. Respect occlusion, fog, removal and painter order.
- **FR-002** Execute blur and radial distortion on the GPU with bounded reuse. Keep independent controls for effects, resolution and rollback.
- **FR-003** Preserve Canvas2D by default. Offer full-size soldiers and antialiasing on the WebGL preview and report timings and counts.

## Acceptance Evidence
- SC-001 Regression and equivalence. Verify reuse and removal offline, compare paired map and player captures including fog edges, corpses, crops, roofs and blasts.
- SC-002 Physical validation and paired benchmark. Same seed, view, zoom, art and 1x playback. Require lower median player frame time and no worse p95 than Canvas on iPhone, no resets or sustained growth after warmup. Emulation is diagnostic only.
- SC-003 Rollback. No flag and webgl=0 must retain original visuals and load no Pixi. No controller benchmark applies to presentation.
