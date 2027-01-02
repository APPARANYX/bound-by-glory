# G8a implementation plan

The first deliverable is a shared answer to “what may this observer know now?” Keep the current solo branch and the separate multiplayer client independent. The [task list](tasks.md) distinguishes implementation checks from physical acceptance.

## Existing owners and gaps

| Source reviewed | Reuse | Gap to close |
| --- | --- | --- |
| [World](https://github.com/APPARANYX/bound-by-glory/blob/ccdaad1527bad4184130250ac3637532ce0efdc9/braid/world.js) | Per-soldier direct contacts, including separate downed contacts | Define one read-only result for every consumer. Resolve current and historical evidence once. |
| [Player view](https://github.com/APPARANYX/bound-by-glory/blob/ccdaad1527bad4184130250ac3637532ce0efdc9/braid/player-view.js), [Lab](https://github.com/APPARANYX/bound-by-glory/blob/ccdaad1527bad4184130250ac3637532ce0efdc9/braid/lab.js) and [Defold](https://github.com/APPARANYX/bound-by-glory/blob/ccdaad1527bad4184130250ac3637532ce0efdc9/tools/defold/battle.js) | Existing player memory and view adapters | Audit special cases for downed characters, cached marks, map view and effects. A renderer may draw less at a distance. It cannot grant knowledge. |
| [Scenery manifest](https://github.com/APPARANYX/bound-by-glory/blob/ccdaad1527bad4184130250ac3637532ce0efdc9/braid/scenery/manifest.cjs) and [#1438](https://github.com/APPARANYX/bound-by-glory/issues/1438) | Shared physical profiles and placement identity | Confirm authored woods and standing wheat in each map source. Missing profiles keep the last supported game behavior and count as missing coverage. Never infer a profile from sprite pixels. |
| [#1257](https://github.com/APPARANYX/bound-by-glory/pull/1257) and [#1399](https://github.com/APPARANYX/bound-by-glory/pull/1399) | Host assigns seats and already sends a subset for each observer. [Encoder](https://github.com/APPARANYX/bound-by-glory/blob/9a09ef067e800b8e93a4953417d8e3460c8422dd/braid/multiplayer/public/snapshot.mjs) separates live and downed rows. [Client](https://github.com/APPARANYX/bound-by-glory/blob/9a09ef067e800b8e93a4953417d8e3460c8422dd/braid/multiplayer/public/client.js) drops absent contacts. | Preserve this boundary. Add typed historical marks, round and seat generations, large-map positions and explicit event disclosure. Keep the separate Canvas client separate from Defold. |

## 1. Establish parity before changing terrain behavior

Capture an unchanged control at the implementation base. Record permitted observations at each simulation tick for fixed inputs in both factions. First run the shared view as a comparison only. It cannot write orders, touch the simulation random streams or expose private diagnostics to participants.

World supplies one immutable result per observer and observation tick. Scope it by match, round, observer generation, tick and subject generation. Clients receive only the fields permitted below. Do not send internal keys simply to make tests easier.

| Result | Allowed output | Removal rule |
| --- | --- | --- |
| Visible | Current permitted presentation fields and an observer-local reference | Omit the live row on the first update without permission. End any interpolation for it. |
| Last known | A historical map glyph, frozen position, observation time and expiry. No live actor link, updates or selection. | Use the earlier of valid memory expiry and last direct sighting plus five simulation seconds. At equality remove the mark. No history means no mark. |
| Unknown | No contact entry | Remain absent until new permitted evidence arrives. |
| Independent report or public event | Only the existing approved fields, time and provenance | Expire under the owning system. No promotion to personal sight. |

Use the existing simulation clock. A transport timeout may blank stale presentation for a disconnected participant. It cannot advance the simulation, refresh a mark or grant a new view. A paused replay freezes the recorded view. After a gap, never interpolate from the old point to a new sighting. A hidden state change alone cannot remove a mark early.

Keep the AI's direct inputs aligned with the same observer. Retain the existing squad and general report path, including delays, unknowns and refusal. An AI successor inherits only the soldier's lawful simulation history. No human client cache is imported into simulation memory. Distinguish historical map aids from the AI's existing memory duration.

## 2. Exercise four map sources and two solo views

Capture open ground, woods, standing wheat and hedge boundaries with standing, crouching and prone poses for each of the four map sources. This gives 48 base cases before controller, faction and viewer permutations. Use simulation terrain identity and version. Distinguish standing crops from decorative ground textures. Include an edited field, changed vegetation, map save/reload, tile seam and a non-blocking decorative object. Keep the existing physical layer independent.

Record state changes in the Lab and Defold for the same scene. Include WebGPU and the WebGL2 fallback. Exercise first-person, map, camera zoom and player switching. Check the first frame of each transition with an empty and warm cache, including batched bodies, shadows and UI. A permitted sound or environmental effect can remain independent of an undisclosed character. Retain voice rules and exclude voice recordings from evidence.

## 3. Extend the private room on its own branch

### A verified coordinate limit

On [#1399 at 9a09ef06](https://github.com/APPARANYX/bound-by-glory/blob/9a09ef067e800b8e93a4953417d8e3460c8422dd/braid/multiplayer/public/snapshot.mjs), actor and effect positions are unsigned 16-bit centimetres. A local round trip through the unmodified encoder and decoder produced the following readings in metres.

| Input on each axis | Actor decoded | Effect decoded |
| ---: | ---: | ---: |
| 0 | 0 | 0 |
| 655.35 | 655.35 | 655.35 |
| 655.36 | 0 | 0 |
| 2,000 | 33.92 | 33.92 |
| 5,000 | 412.48 | 412.48 |

To reproduce, use one active seat, one co-located smoke effect and three neutral objectives. Set both coordinates to each input. Prepare one independent frame, encode for that seat, decode and compare both axes. This is a format test. The current private meeting map was not measured at 5 km.

Before a large-map trial, version the frame and use signed 32-bit centimetres for actors, effects and historical markers. Verify origin offsets and both axes. Reject invalid coordinates and mismatched versions before play. Keep legacy small-map sessions on the existing format when the feature is off. Do not send a large map through an incompatible format on rollback.

### Per-seat delivery

The room assigns a new generation on transfer or rejoin. Send a complete independent view with round, generation and increasing tick. Discard earlier generations, late frames and duplicates. When a connection goes stale, blank the live layer until a fresh complete view arrives. Clear pending animation, cached rows, labels and map history before accepting a new seat. A downed or unassigned participant receives only the view allowed for that state. Do not create an unrestricted fallback.

Compare two independent seats plus an AI observer at the same tick. Test missing updates, delayed packets, paused clients, replacement occupants, round restart and player-to-AI transfer. Vary one undisclosed character while keeping permitted facts, independent effects, public counters and schedule fixed. Compare game payload bytes before transport, draw records and AI observations. A changed hidden row count or newly emitted linked event fails the test.

## 4. Capacity and rollout

Reuse existing spatial queries and shared immutable terrain data. Avoid a fresh full-world scan per viewer per render frame. Invalidate cached presentation on seat, round, observation, terrain or pose changes. No cache may prolong a disclosure. Measure serialized bytes per seat, host CPU, allocations, retained memory, frame gaps, simulated steps and render time.

These are proposed review budgets, not measured performance. Kit pairs identical recordings for 2 km and 5 km, sparse and clustered scenes, on the same hardware and build settings. Start with two browser clients. Then run 400 scripted seats and four clients plus 396 AI as separate 90-second cases after a fixed warm-up. Record all repeats, with at least three per case. Compare on/off on the same coordinate-capable build. Separate format cost from visibility cost. If the necessary map, build or hardware is unavailable, leave that case open.

- Target at least 9.5 simulation steps/s against the 10 Hz room clock and a p95 frame gap at or below 250 ms. No involuntary disconnects or dropped authoritative views on the loss-free run.
- Flag more than a 5% increase in p95 simulation or rendering time against the matched control. Record bandwidth separately. Fail any incorrect disclosure regardless of performance.
- Reset three times and verify zero entries retained from previous rounds. Keep real device checks separate from scripted load. Do not claim 400-player readiness from local fixtures.

### Offline load-result intake (not execution or acceptance)

The standalone reader on the solo branch audits JSON from the separate private runner. It does not start a server, open a browser, change the private build or clear SC-004. Use it on preserved results from a selected-input-capable runner (see #1496); older or different artifacts may still be reviewed independently by Kit, but this reader cannot infer their matching.

Before inspecting outcomes, preserve the UTF-8 JSON manifest and its SHA-256. The manifest has `version: 1`, `build` (full private commit SHA) and `cases` (array). Each case records `id`, `sizeMetres` (2000 or 5000), `scene` (sparse or clustered), `clients` (4 or 400), `repeat` (positive integer), `seed`, `warmupTicks` (fixed host-tick boundary, integer 2–600 inclusive, matching the private runner in #1502) and `setup` (SHA-256 of the independently preserved scene, hardware, settings and run protocol). Preserve every planned repeat, including unavailable cases. This schema does not establish that the present runner can construct both scene kinds.

The results file has `build`, `manifestSha256` and `records` (array keyed by case `id`). Each row has `control` and `personal` arms, each carrying `build`, `setup`, a distinct `recording` reference, `exitCode` and the original runner JSON as `result` (wide control and personal respectively, both fixed inputs). An absent arm or failed attempt stays absent or failed; never replace it with another repeat. Run:

```sh
node braid/g8-offline/load-evidence.cjs MANIFEST.json MANIFEST_SHA256 RESULTS.json
node braid/g8-load-evidence-check.cjs
```

The report enumerates all eight cells and at least 24 required pairs, checks the measured per-seat frame denominators, input-prefix and final hashes, tick boundaries and available numeric budgets, and separates byte totals from simulation cost. The original runner result must explicitly declare `windowMode: "fixed-ticks"`, the manifest's `warmupTicks`, and `requestedTicks` equal to the measured contiguous tick count (900–3000 ticks in whole requested seconds). A wall-clock result with coincidentally equal tick boundaries is not a fixed-window receipt. Missing declarations remain incomplete, incompatible declarations unmatched, and known failures remain failed. The setup hash still pins the independent protocol. A digest mismatch is unmatched, not proof of a gameplay defect. The reader cannot authenticate raw recordings, scene labels, hardware or manifest signing; a matching digest is not world-state identity. Render and host CPU costs, physical disclosure, real rollback, independent provenance and review remain separate. Even every synthetic or numeric row within budgets yields HOLD. Only Kit supplies the physical/load verdict; the independent reviewer audits it before Ivan considers activation.

The solo switch `g8Visibility` defaults off. The Lab and Defold select it with `g8Visibility=1`. Use explicit booleans in both launchers. Multiplayer uses a host-owned round setting. The client cannot override it. With the switch off, retain the prior solo path and original per-seat filter. Verify rollback before any default proposal. If compatibility fails, stay on the previous supported map and protocol or decline the session.

## Review boundaries

This work depends on an approved map profile for each terrain case and a compatible private host for network trials. Missing data is a recorded dependency. Do not merge the multiplayer branches, invent shared team sight, change G7, or activate [the offline G8 experiments](https://github.com/APPARANYX/bound-by-glory/pull/1182). Preserve [the ownership decision](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8282406111). No new movement writer, order loop or gameplay timer.

For generated terrain, [the pinned #1418 authoring source](https://github.com/APPARANYX/bound-by-glory/commit/8308aafefe9eb7ad2ba4b723b079eb83034738a0) stores vertices from the north-west with Y increasing southward. Convert to world Z once using map size minus Y. Preserve existing world coordinates on compiled maps. Validate the raw parcel, hedge and road data with `node braid/observation-land-check.cjs --hinterland PATH` on a verified checkout. This checks terrain data only. The large private fixtures use the existing Countryside generator.

Each slice needs exact-commit CI and a Kit verdict. Record physical comparisons, representative loads and independent review separately. Mark unavailable cases as pending.
