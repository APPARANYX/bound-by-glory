# Design findings

The current builder sanitizes 250–800 m maps, 1,200 objects and six marker labels. Increasing those limits without separately reviewing memory, geometry and compatibility could break existing maps; therefore the first slice uses a distinct preview-only landscape contract. The established Defold renderer is not replaced.

The campaign terrain sheet, village roofs, grass, earth, wheat and woodland sprite assets already exist in braid/sprites/terrain and are staged by the Defold HTML5 bundle. The authoring preview reads them directly and provides bounded canvas drawing, consistent with the existing builder's use of a separate editor canvas. Runtime behavior, AI, and KTX2 settings are outside scope.

No external geography or real-world locations are used. Tests operate only on invented map geometry and art. A separate plan is needed before full large-map authoring and executable mission integration.
