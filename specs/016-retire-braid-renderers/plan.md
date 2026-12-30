# Implementation plan for BRAID renderer retirement

[Specification](spec.md) · [Evidence and constraints](research.md) · [Inventory format](data-model.md) · [Validation](quickstart.md)

## Summary

Start from #905 at `1e0b5b7664f1d2d8b205209f5bf3f23e323af7b5`. The first milestone is a repeatable inventory, continued separation of hosted previews and removal of PixiJS dependencies. Preserve direct comparisons with that revision. The [task list](tasks.md) distinguishes subsequent Canvas migrations.

## Technical context and project structure

Use the existing Node 22 suite, Defold exporter, HTML5 host, desktop QuickJS adapter and test workflow. Keep checks in `braid/*-check.cjs` or `tools/defold/`. Keep existing WebP and KTX2 art. No new packages, services, save formats or changes to world state. A scan is a list of direct source signals. Generated artifacts and actual startup need independent checks.

| Slice | Boundary and validation |
| --- | --- |
| R0 + inherited R1 | Record the dependency inventory. Reject Lab publication regressions in preview staging and launcher code. Exercise the guards with in-memory examples. Leave server folders and hosting behavior alone. |
| R2a | Isolate the generated battle factory from host renderer globals. Run the same factory with and without instrumented globals. Retain the normal atlas, painter and control comparisons. |
| R2b | Retire the local Lab's PixiJS path. Keep its existing Canvas reference mode during migration. Replace Pixi-only checks with loading and resource lifecycle checks. Keep the Defold texture pipeline. |
| R3 | Extract scenario catalog, defaults, daylight, memory and feedback one consumer at a time. Compare every scenario and option, then prove export works with the Lab absent. |
| R4 | Separate asset packing, image comparisons and test fixtures. Compare decoded outputs before dropping the Node canvas package and lock entries. |
| R5 | Move static scenery first. Reuse the integrated retained terrain and breakable meshes. Verify fixed zooms and layer order before removing any coverage fallback. |
| R6 | Replace the remaining tile, roof, weather and damage painters including both worker and page paths. Validate repeated resets and memory recovery. |
| R7 | Split effects recording, menu and portrait drawing, campaign and editor display into independent changes. Test fixed captures and mission round trips. |
| R8 | Remove the native compatibility extension and vendor files only after the host and QuickJS consumers are gone. Keep the simulation bridge. Build desktop and web. |
| R9 | Remove obsolete Lab entry points, packaging and checks after their last consumers migrate. Audit source, generated outputs and clean installs. Archive comparisons by commit. |

## Constitution check

Before and after design, the [constitution](../../.specify/memory/constitution.md) is satisfied by one presentation owner, no tactical changes, independent evidence and rollback per slice. The inventory and staging checks run offline. Rendering changes require controlled comparisons and [Kit evidence](../../docs/agents/handoffs.md). Keep deployment and acceptance under the [working rules](../../docs/agents/working-rules.md). Stop if a replacement would change simulation ownership or the serialized mission contract.

## Complexity

During migration the local reference view and the game share code. Keeping that view functional allows direct comparisons until R9. Do not introduce another renderer or maintain a second scenario table.
