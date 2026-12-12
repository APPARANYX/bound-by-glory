# Native Tactical Skills Lab

**Kind:** current testing contract. Index: [testing](../testing.md). **Read when:** a change touches a tactical skill, or a battle benchmark is about to be requested.

The [native Tactical Skills Lab](../../../battle/skills-lab.js) (`?skillsLab=1`; it runs the tactical controller, the only tactical AI since Phase E E3c) is the standard skills test. CI runs [Native Tactical Skills Lab QA](../../../.github/workflows/tactical-skills-lab-qa.yml) on runtime PRs; Muse runs it by hand when asked.

## Single-soldier range

Choose **Single soldier** in the range-mode menu, or append `skillsLab=1&labMode=soldier` to a direct battle preview URL. Choose a class and a drill, then play or step. The same seed places one soldier opposite one stationary target at 35 m. **Nearby wall** supplies real cover off the initial sightline. **Open ground** repeats the encounter with the wall removed. The objective marker shows the flag without decorative sandbags in both drills.

The timeline reports personal contact, Engagement decisions, posture, movement receipts, cover reservation and occupancy, weapon interruptions and shots. **Reset seed** starts a fresh trace. **Export JSON** includes the latest reading and the timeline under `soldier`. The **Own cover** status shows whether Spec 004's `take-cover` skill is pending, on or off.

**Staged order and pin (Spec 004 S2).** These URL-only premises work in the **Nearby wall** drill and stay inert when absent:
- `labOrder=across` publishes the Squad Leader's persistent personal movement order every step through Squad Command, from `labOrderAt` (seconds, default 4.5, once he holds his cover). The order point lies across the open ground at x 0, z 5.
- `labOrder=inside` instead places the point 0.6 of the order area beside his cover.
- `labPin=<seconds>` (1-30) pins him once at `labPinAt` (default: the order start) through `SquadAI.pin`. Fortitude scales the pin.

The export's `soldier.staged` reports the order, the pin window, the gap to the point and the first `follow-direction` gate that fails. Each timeline reading adds `gate` and `pinned`. Like a staged retreat, these are premises, not spontaneous tactical success.

**Long-range cover runs meet the leader anchor (#879).** With `take-cover.maxRange` tuned well past the default 26 m (for example 120 m with `configure({targetDistanceM: 120, coverOffsetM: 100})`), the lone soldier reserves a slot about 98 m away at 0.15 s, before he becomes his one-man squad's leader at about 6 s. If the bound is then interrupted (a pin, a grenade), every re-search rejects every slot with `leader-anchor-limit`: a leader may not take cover more than 18 m from the squad anchor, which is his start point. A bound that stops short in this setup and never resumes is this lab artifact, not evidence that interrupted bounds are lost in battle ([finding](https://github.com/APPARANYX/bound-by-glory/issues/879#issuecomment-7661338011); Kit's call: leave the limit as it is for now). To study an interrupted bound, use the squad range, or keep the slot within 18 m of his start.

**Seen** means the soldier is tracking the contact. **Last seen** marks a retained sighting after tracking ends. The weapon line shows when the soldier is recovering his rifle after a grenade throw.

## Preflight before any battle benchmark

<!-- Moved from AGENTS.md at d15687b. -->

Before any standard, causal, targeted-fire, probe-pack, timescale, matrix or other battle/AI benchmark is requested, the Skills Lab QA must have passed on the **exact same source commit**, with a passing `scripts/probes/probe_skills_lab.cjs` result. Check the controller flag, live soldier/target identities, real simulation steps, skill/action ownership and repeatable same-seed reset. Then exercise **the specific skill being benchmarked** in the visible lab and inspect real owner receipts, physical motion, fire/suppression and cancellation reasons. Staged casualties, synthetic contact and fixtures are premises, not spontaneous tactical success.

If the preflight fails, is unavailable for that source, or shows a skill regression, fix that before spending CI time on battle benchmarks. A green launch job is not a lab pass. Put the passing lab run and head SHA in the benchmark handoff. Lab success is required but not sufficient: equal-seed full-battle A/B acceptance still follows.

## Controller covered maneuver checks

<!-- Moved from docs/agents/testing.md at d15687b. -->

`tactical-covered-maneuver-check.js` exercises both directional lifecycles through the shipping
controller, Meso, personal adoption, Engagement, ammunition and movement integrator. Its named
geometry fixture isolates lifecycle and uses long training magazines; it does not prove terrain
or ordinary combat-load acceptance. `covered-bounds-check.js` tests the native route sampler.
Hosted natural contact QA exports controller maneuver census/history; paired standard benchmarks
carry the same data under `coveredBounds.controller`. Require real-map direction, independently
qualified discharge continuity, physical arrival and role swaps before tactical acceptance.

The native first-contact and ballistic-flight meeting probes report grenade friendly wounds and deaths as physical outcomes; they do not require zero friendly fire. They require nonnegative integer counts with friendly losses included in the totals. Deterministic grenade checks separately cover unsafe commitment/release rejection, legal release followed by late friendly entry, and injury/kill attribution. Do not add automatic grenade avoidance or damage immunity to make a live meeting pass.
