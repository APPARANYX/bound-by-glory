# Defold scenario orders and triggers

**Feature Branch**: `work/braid-scenario-core` and its ordered drafts
**Status**: Active
**Created**: 2026-12-29

Ivan requested an editable four-crossing scenario and ordered draft PRs based on #1300, #1305 and #1308. The editor targets local Defold web games. Multiplayer, campaign progression changes and automatic merges are outside scope.

### User Story 1 - Open and replay an authored battlefield

**Owner (layer and capability)**: Astra, Defold menu and versioned map import.
**Requirements**: FR-001, FR-002

- **FR-001** A player can open the existing v1 builder from the title, save, import, export, play either side, edit again and return to ordinary Quick Play.
- **FR-002** Share the campaign map compiler, painter and worker with isolated inputs. Reject invalid data and keep campaign progress and stock forces separate.

### User Story 2 - Run a scripted scenario

**Owner (layer and capability)**: Astra, scenario intent and events. Macro issues squad orders through Core. Meso and Micro retain execution. The existing driver owns all vehicle movement. World owns collision, time, reinforcement and victory.
**Requirements**: FR-003, FR-004, FR-005, FR-006

- **FR-003** Accept bounded v2 JSON, stable references, individuals and groups, ordered stops, hold, return, follow, one pass, loop, wait and resume. Allow a unit to stay under general control.
- **FR-004** Check assigned sectors, exclusions and locks in path search and actual motion, including recovery. No teleport or enemy tracking.
- **FR-005** Combine start, clock, waypoint, entry, exit, capture, loss, clearance, engineering, group and order events with all or any and delay. Evaluate on the battle clock.
- **FR-006** Expose support, roster and replacement policy, separate faction reinforcement rules, time limit and victory. Demonstrate the four crossings as an ordinary editable file.

### User Story 3 - Author and test visually

**Owner (layer and capability)**: Astra, Defold editor interactions and presentation.
**Requirements**: FR-007, FR-008

- **FR-007** Select a unit or group, click or drag numbered stops, insert, reorder, delete, draw named polygons, distinguish routes by color, inspect dependencies and edit their properties.
- **FR-008** Persist the complete graph across duplicate, undo, save and export. Diagnose invalid references, locked or blocked routes and conflicting boundaries before launch.

## Acceptance evidence

- SC-001. Exercise v1 import, deployment, team lock and stock reset. Existing campaign and Quick Play controls must pass.
- SC-002. With engineering sites released separately, eight independently routed drivers cross through four exits, lock individually, visit their distinct inland stops and hold. Check physics step lengths, reverse recovery and ordinary HQ pressure. No scripted vehicle coordinates after spawning.
- SC-003. Test invalid graphs, delays, interruption, group overrides, geometry, support and faction defaults. Check touch and pointer operations and file round trips. Kit verifies each published head in a Defold browser build.
