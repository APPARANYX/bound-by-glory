# BRAID renderer retirement

**Feature Branch**: `astra/braid-renderer-r0` against [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905)
**Created**: 2026-12-29
**Status**: Active

Ivan approved the staged migration and its first small slices. Defold will own game rendering on desktop and HTML5. Retire PixiJS, Canvas 2D and the Lab dependency from BRAID, including the tools needed to build, play and test it. Preserve game rules, existing artwork and editable missions.

## User Scenarios & Testing

### User Story 1 — Keep Defold previews independent (P1)

**Owner (layer and capability)**: Astra, build checks and packaging. The existing preview workflows own publication.
**Requirements**: FR-001, FR-002

A developer can see which parts still depend on the Lab and catch a preview that starts copying it again. This comes first because every subsequent change needs a baseline.

**Independent test**: Run the inventory and try a staging command that copies the old Lab. The inventory must identify the remaining consumers and the check must reject the copy. Ordinary Battle Sim previews, including their own animation labs, must pass.

### User Story 2 — Start the game without PixiJS (P1)

**Owner (layer and capability)**: Astra, presentation and export only.
**Requirements**: FR-003, FR-004

A player can start the same map on its own or inside a page with a different renderer. A developer can still inspect a local Lab scenario while it is used as a reference.

**Independent test**: Compare identical input on clean and instrumented hosts. Require zero reads of the host renderer and matching frames. Once the local Lab switches over, load it with the old graphics option present and absent. Both must open without fetching PixiJS.

### User Story 3 — Build and play without Canvas 2D or the Lab (P2)

**Owner (layer and capability)**: Astra, build, presentation and editor display. BRAID world and existing Macro, Meso and Micro owners keep all simulation state.
**Requirements**: FR-005, FR-006, FR-007, FR-008, FR-009

A creator opens a saved mission, edits it, plays it and returns to the menu. A player can switch scenarios, zoom and change view without lost detail. Retiring the remaining painters requires validated replacements first.

**Independent test**: Build desktop and HTML5 from clean checkouts with the retired dependencies unavailable. Exercise the menu, portraits, campaign, editor round trip and live game. Compare fixed moments with the last accepted build.

### Edge cases

- A host may expose stale renderer globals. Its services must stay untouched.
- Preserve the WebGL display surface. Keep KTX2 as the delivery format for compressed textures. The current web path uses ASTC 4×4 on supported devices and PNG fallback on other devices or when explicitly disabled.
- Test worker failure, map changes during loading, zoom after terrain damage, winter scenery and repeat entry into a custom mission. Discard stale imagery after reset.

## Requirements

### Functional requirements

- **FR-001** Inventory direct dependencies by file and kind across BRAID and Defold. Distinguish package, local Lab, shared code, game, build and test use. Expose evidence gaps.
- **FR-002** Keep the legacy Lab payload and launcher out of hosted Battle Sim previews. Keep the stable Defold build and manual builds available.
- **FR-003** Make the live Defold factory independent of the host page's PixiJS renderer and its globals. Prevent a PixiJS library or loader from entering the Defold game.
- **FR-004** Retire the local PixiJS loader, vendor files, dedicated controls and tests together. Preserve the local reference view and all shared asset sources until their consumers move.
- **FR-005** Move scenario choices, defaults and extracted presentation helpers out of the Lab page. Preserve menu order, saved identifiers, settings and timing.
- **FR-006** Replace offline Canvas processing and its test dependencies. Preserve decoded dimensions, pivots, frame order and alpha. Keep the KTX2 packer independent of the Lab and validate its final output after cropping and terrain assembly.
- **FR-007** Transfer static and changing scenery, effects, portraits, charts, campaign screens and editor drawing to Defold without changing simulation, input or saved mission semantics.
- **FR-008** Remove the native Canvas extension, browser and worker painters, emulation, obsolete Lab pages and remaining build or test references after their last consumers migrate.
- **FR-009** Keep each step reversible and prove visual fidelity, deterministic behavior and performance on affected targets.

## Success Criteria

- **SC-001** A fresh inventory names remaining dependencies. Known reintroductions of the Lab preview and the retired library fail the checks.
- **SC-002** The clean and instrumented hosts return identical frame data with zero foreign renderer accesses. Both local Lab entry modes finish loading with zero PixiJS requests after retirement.
- **SC-003** Both clean builds complete and load all existing scenario choices. No lost mission fields after edit, save, reopen and play. Zero active dependencies remain at closeout.
- **SC-004** With identical inputs, sampled and final game state, counters and receipts match. Fixed captures have zero unexplained differences. Record median and p95 frame time, peak memory and startup against control on the same device. Investigate any increase before acceptance.

## Acceptance Evidence

- **Regression**: Run the [offline checks](quickstart.md), including failure cases for retired paths. Review the generated outputs as well as source and lockfiles.
- **Deterministic equivalence**: Use matching seed and controls for every runtime change. Record the control and candidate commits with the results.
- **Physical validation**: Kit checks the affected views on each rendering change. Verify phone texture fallback and zoom on hardware. Inventory and static hosting checks need only offline evidence.
- **Paired benchmark**: No AI changes or AI performance claims. Compare rendering using the same device, viewport, settings, warmup and scene. Follow the [performance rules](../../.specify/memory/constitution.md) for performance claims.
- **Rollback**: Revert the individual slice against its recorded parent, newest dependent first. Use the existing renderer as control until replacement evidence is available. No controller flag changes.

## Assumptions

Scope covers `braid/`, `tools/defold/` and their packaging and verification paths. Unrelated Battle Sim labs, Git history, other projects and deployed folders are outside scope. The HTML canvas used for Defold WebGL remains supported. A diagnostic string naming a retired library is not a runtime dependency.
