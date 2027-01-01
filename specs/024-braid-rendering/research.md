# Baselines and design decisions

**Snapshot** 31 December 2026 · [#905 source](https://github.com/APPARANYX/bound-by-glory/tree/32a27decbf2882874c47fb8ff5585efddf15f506) · [#1418 source](https://github.com/APPARANYX/bound-by-glory/tree/8308aafefe9eb7ad2ba4b723b079eb83034738a0)

| Finding | Decision and consequence |
|---|---|
| The [HTML5 workflow](https://github.com/APPARANYX/bound-by-glory/blob/32a27decbf2882874c47fb8ff5585efddf15f506/.github/workflows/braid-defold-web.yml) pins 1.14.2. The project generator writes an audio extension manifest. | Preserve the extension entries. Compare built graphics options and the actual running adapter. A canvas tag and browser support alone cannot prove which adapter is active. |
| The KTX2 step is conditional on specific ref and slug pairs. The loader checks a WebGL ASTC extension. The memory estimator observes GL allocations. | Keep compression identical between R1 arms and mark its state. R2 must test packaged output rather than assuming an arbitrary preview received it. R3 cannot interpret a missing WebGL count as zero WebGPU memory. |
| Spec 016 and #1320 already cover renderer retirement. The inspected Mission Builder exporter includes paint.js, and #1418 includes another authoring painter. | Inspect emitted bundles and reachable callers at the start of U1 and U4. Adopt any already-landed replacements. Retiring a redundant scene path must not remove shared generators, importers or unrelated HTML controls. |
| #1413 → #1416 → #1418 is a separate stack. Its catalog, urban planner, parked truck parts, fieldworks stamps, layers and optional sheet loading are useful inputs. | Pin or integrate reviewed changes before relying on them. Do not copy a second catalog or assume that authoring previews already provide playable physics. |
| The current studio engine validates 250–800 m, up to 1,200 objects, six objectives and a combined line length of 60 times the side length in metres. A tree has separate trunk and crown dimensions. | Keep version 1 behavior intact. P1 needs a new validated route, including objective IDs, UI, storage and costs. A blanket limit increase or a sprite-sized collider would change gameplay. |
| An Explorer point uses a north-west origin and downward y. The game uses north-positive z. | Convert once at the boundary and numerically test corners, angles, reflection, bridge endpoints and round trips. |

## Alternatives and decisions

- A separate WebGPU renderer would duplicate Defold materials, ordering and device recovery. R1 evaluates Defold's packaged adapters instead.
- Generating physics from transparent pixels would make art variants affect play. A definition carries independent visual and physical references.
- A full-resolution landscape image scales with total area. P2 budgets visible resources separately from world state.
- The observed phone frame rate and prior Explorer timings describe historical runs. They do not constitute a matched baseline, an absolute floor or new-backend acceptance.

## Sources to verify again at implementation

[Defold application manifest](https://defold.com/manuals/app-manifest/) · [Defold render pipeline](https://defold.com/manuals/render/) · [renderer retirement #1320](https://github.com/APPARANYX/bound-by-glory/issues/1320) · [Hinterland #1412](https://github.com/APPARANYX/bound-by-glory/issues/1412)

Record exact toolchain support, default adapter priority, fallback behavior, available hardware and predeclared memory budgets at the relevant gate. Unsupported capabilities and unavailable measurements remain explicit gaps.
