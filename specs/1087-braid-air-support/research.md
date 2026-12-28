# Design Research
- World ownership: reuse shellBurst, terrain.impact and reinforcement arrive paths, verified at pinned BRAID head. Reject duplicate simulation in renderer.
- General requests: extend scoped force context and ledger analogous to requestBarrage, but keep independent mission resources and report-only acknowledgements. Wait for #1238 coordination before shared force edit.
- Assets: orthographic nose-up aircraft sprites, separate layered canopy/lines/body generated from repo soldier models, stable pivots and chronological clip frames. Runtime must apply canopy-only alpha; no baked opacity state.
- Aircraft are presentation of a world-owned finite lifecycle; exact art silhouettes and Defold pack sizing require review. Avoid requiring new 3D runtime actors.
