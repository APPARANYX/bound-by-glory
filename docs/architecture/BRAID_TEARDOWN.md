# BRAID: a top-down teardown and clean-room rebuild of the battle AI

**Status:** experimental study and draft implementation. No production path changes, no merge, no CI or test suite.
**Baseline:** `main` at `046a10f9773f708024f7398b91f9d883c727585c`.
**Implementation:** [`braid/`](../../braid/), with the previewable [BRAID Lab](../../braid/lab.html).
**Owner instruction:** study the whole AI system and the parked work, invent a leaner replacement, make the design calls, keep it draft, do not merge.

---

## 1. Verdict

The current AI is not short of intelligence. It is short of **one coherent way to make a decision**.

Macro, Meso, Micro, Engagement, Command Reception, Perception, the Movement Resolver, legacy branches, controller providers, leases, flags and diagnostic exporters each own a piece of the answer. A simple battlefield question — _who decides that this man should leave this cover now?_ — crosses many of those owners. The measured result is not just CPU cost. It is rare coordinated behavior, order churn, stalled men, short contact episodes and a large amount of code whose main job is to reconcile other code.

The parked experiments point at the right remedies but stop at different altitudes:

- Cursor's scheduler (#825) skips work without replacing the decision structure.
- Cursor's ECHO (#826) invents better local representations but still plugs into the old controller and Engagement.
- Claude's AI V2 (#827) builds a real chain of command and measures a large speedup, but retains the old effectors and is a 3.5k-line parallel stack with a long integration tail.
- Fable's available artifacts are optimization and audit work inside the existing shape.

**BRAID's answer is to remove the shape.** One cognitive loop runs at force, squad and soldier level. One delayed message stream carries orders, reports and callouts. Orders are areas and directions, not coordinates. Squads coordinate with a two-team token, not a lease ladder. The runtime writes only intent and reads only observations. Diagnostics are part of the decision path.

This is an experiment in **better decisions with less machinery**, not a claim of tactical superiority over the shipping game. The reference world is deliberately small; the lab makes the architecture inspectable before anyone spends an integration cycle on it.

---

## 2. Method

The study read, in full or in the sections that own the relevant contract:

- [`AGENTS.md`](../../AGENTS.md), [working rules](../agents/working-rules.md), [repository overview](../agents/repository-overview.md);
- [battle architecture](../agents/battle-architecture.md), [controller](../architecture/controller.md), [Meso](../architecture/meso-squad-leader.md), [Macro](../architecture/macro-command.md), [Perception](../architecture/perception-knowledge.md), [soldier actions](../architecture/soldier-actions.md);
- [AI Skills roadmap](../architecture/AI_SKILLS_ROADMAP.md) sections 1–9, especially the measured Phase D failures and parked follow-ups;
- [AI Tactics Outline](../reference/AI_TACTICS_OUTLINE.md), [WWII small-unit contact evidence](../reference/WWII_SMALL_UNIT_CONTACT_EVIDENCE.md), [future design backlog](../plans/future-design-backlog.md);
- specs [002](../../specs/002-phase-e-legacy-retirement/spec.md), [003](../../specs/003-building-legs/spec.md), [004](../../specs/004-soldier-autonomy/spec.md), [005](../../specs/005-playtest-combat-recovery/spec.md), [006](../../specs/006-soldier-skill-tuning-lab/spec.md);
- playtest/salvage issues [#812](https://github.com/APPARANYX/bound-by-glory/issues/812) and [#837](https://github.com/APPARANYX/bound-by-glory/issues/837);
- parked PRs [#825](https://github.com/APPARANYX/bound-by-glory/pull/825), [#826](https://github.com/APPARANYX/bound-by-glory/pull/826), [#827](https://github.com/APPARANYX/bound-by-glory/pull/827), and the related performance audit [#794](https://github.com/APPARANYX/bound-by-glory/pull/794).

External references used for design direction, not copied code: utility-AI hysteresis and action commitment, data-oriented structure-of-arrays design, potential-field/local tactical movement, HTN/GOAP trade-offs, and the repository's own evidence-first acceptance rules.

---

## 3. The current system, measured

### 3.1 Size and surface area

On the baseline, the AI decision files named below total **36,361 lines**. Eight AI graph/diagnostics/export modules add **5,949 lines**. Battle JS/HTML contains **191 distinct URL query keys**.

| Group                                                                               | Files                                                                                                                                                                        |      Lines |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------: |
| Perception, squad AI, engagement, commanders, resolver                              | `squad-ai.js`, `engagement.js`, `commander-ai.js`, `commander-doctrine.js`, `commander-routes.js`, `movement-resolver.js`, `ai-policy.js`, `tactical-capability-contract.js` |      9,079 |
| Controller, squad leader skills, soldier mind, command reception, fire/cover, macro | `13*`, `15*`, `16`, `17`, `18`, `19*`, `22*`, `30-macro`, `35`, `36`, `40-ai-coordination`, `44*`, `54`, `55`                                                                |     27,282 |
| AI graph/diagnostics/export                                                         | `30-ai-graph-editor`, `31`, `32`, `33`, `34`, `38`, `97`, `99`                                                                                                               |      5,949 |
| **Total measured**                                                                  |                                                                                                                                                                              | **42,310** |

This excludes weapons, ballistics, animation, audio, transport visuals, the Skills Lab UI, benchmark harnesses and PHP. The line count is not the problem by itself. The problem is that a single decision is distributed across many of these files.

### 3.2 The same structural failure keeps appearing

The roadmap already contains the strongest teardown. Its measurements are more useful than any new opinion:

| Evidence                                                                                                                                                                           | What it says                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [#626](https://github.com/APPARANYX/bound-by-glory/pull/626): 100 paired seeds / 200 natural battles, **zero** authorized, adopted or physically completed reactive bounds         | Controlled skill success does not become natural behavior.                       |
| [#627](https://github.com/APPARANYX/bound-by-glory/pull/627): supporters existed in 94/100, settled squad + supporters in 88/100, natural reactive bound authorizations still zero | The blocker is the authorization/handoff chain, not missing cover logic.         |
| [#635](https://github.com/APPARANYX/bound-by-glory/pull/635): median contact episode 3.4–3.9 s, gaps 2.6–3.2 s; 2–3 bound authorizations per 100 battles, zero adoptions           | The chain is longer than the event it is meant to handle.                        |
| October probe pack: 98.7% of already-authorized observations waited on the bound cycle; ~90% of bound episodes were individual cover moves                                         | The coordinator is mostly waiting, and what happens is not coordinated maneuver. |
| [#858](https://github.com/APPARANYX/bound-by-glory/pull/858): maneuvering men in cover 0.28% of meeting samples, 0.12% for attackers; suppressed attacker/meeting men 0.8%         | The soldier layer does not independently solve local survival.                   |
| Spec 004: retreat/regroup short-circuit through `sq.state` / `commandPhase`; no cut-off state                                                                                      | A man no one can reach still knows what the squad knows.                         |
| Roadmap §9: phase flap, writer ping-pong, contact/march flip, second battle in one page differs                                                                                    | State ownership and lifecycle are still fragile.                                 |
| #815 combined campaign: wall ratios 1.825 / 1.674 / 1.635; the 1.25× gate was dropped for Phase E                                                                                  | Speed was recorded, not solved.                                                  |

The root cause is a **chain of authority between intention and execution**:

```text
fire control -> support/readiness -> phase/COA -> Meso lease ->
command adoption -> route -> physical arrival
```

Each step is defensible alone. The product of their probabilities is near zero. Adding another skill, gate, timer or writer makes the product smaller and the explanation harder.

### 3.3 The cost of the shape

The controller work also shows what good discipline looks like: one Movement Resolver, owner adapters, wire-map review, capability contracts and off flags. BRAID keeps those _principles_ but not the _mechanisms_. The distinction matters:

- **Principle worth keeping:** one owner per responsibility.
- **Mechanism worth removing:** many layers that each need a writer registry, a capability contract, an off flag and a rollback path to change one decision.

A clean-room design can make the principle true by construction: the runtime has one output record and one input record. There is no second movement writer to discover.

---

## 4. Parked and related work: what was learned

### 4.1 #825 — Cursor AI V2 scheduler

**What it is:** a 958-line event kernel over the existing march provider: per-consumer dirty sets, timed wakeups, earliest-deadline scheduling and dispatch counters.

**What is good:** earliest deadline wins; consumers are invalidated by mission, roster, contact and leg changes; instrumentation is part of the kernel; the approach is behavior-preserving when the schedule is disabled.

**Why it is not the rebuild:** it schedules `13c`, `15*`, the General and the existing soldier policy. It reduces how often the old decisions run, not what they are. It also inherits the controller, capability contract, provider lifecycle and all legacy state that other modules read.

**Carried into BRAID:** deadline scheduling, earliest-deadline wins, per-agent heartbeats and counters. Not carried: wrapping the existing stack.

### 4.2 #826 — Cursor ECHO / Operation Clean Slate

**What it is:** a 992-line independent provider: personal provenance-tagged tracks, a squad sketch `{phase, pulse, forward}`, alternating bound roles and micro habits.

**What is good:** belief provenance is explicit; a squad state can be a compact sketch; a pulse is cheaper than continuous replanning; the provider does not call the old Squad Leader skills.

**Why it is not the rebuild:** it is still a tactical-controller provider and still delegates physical execution to Engagement. Its own report lists soldier-policy faults on incomplete facts, no Force Command, no transport/reconstitution, no browser QA and no equal-seed benchmarks. It replaces the middle, not the top or the bottom.

**Carried into BRAID:** sketch-like squad state, provenance and the idea that a compact local representation beats a global plan. Not carried: provider integration or a second policy for the same Engagement facts.

### 4.3 #827 — Claude AI V2 chain of command

**What it is:** a 3,494-line second decision stack: kernel/mailbox/order lifecycle, individual, tactical and strategic modules. An order has an issuer record, a frozen brief and a holder copy. Layers wake on messages, casualties and arrivals.

**What is good, and unusually valuable:** it measured itself. The harness reported:

| ms per simulated second   | 80 men: legacy → V2 | 240 men: legacy → V2 |
| ------------------------- | ------------------: | -------------------: |
| Squad layer               |         8.46 → 0.40 |         22.82 → 1.13 |
| Soldier decision          |         3.86 → 0.95 |         10.20 → 2.80 |
| Movement Resolver         |         1.66 → 0.56 |          4.36 → 1.89 |
| Perception + weapon hooks |         4.76 → 2.90 |        19.21 → 13.03 |
| **Total**                 |    **19.46 → 5.31** |    **58.83 → 20.74** |

It also published negative results: resolver gating and the cover cache were not worth their complexity, and perception became the bottleneck. That is exactly the evidence a rebuild needs.

**Why it is not the rebuild:** it is still a chain of three different layers with three integration seams, retained owner effectors and about 100 page modules that expect legacy state. It improves the decision stack but leaves a large compatibility surface. It is also not lean: its strength is thoroughness, not removal.

**Carried into BRAID:** messages as the only cross-layer knowledge, order delivery latency, event-woken layers, event-driven squad thinking, and the discipline of publishing negative results. Not carried: separate strategic/tactical/individual implementations, issuer/brief/holder triple records for every order, or integration through legacy state.

### 4.4 Fable / `scanReject` / #794

Spec 002 names “Fable's event-driven squad layer and `scanReject`” as out of scope. There is no branch or PR under that name in the current refs, so this study does not invent a review of one. The available related artifacts were reviewed:

- `c4bedb5a` adds an early range reject to the perception target scan (`?scanReject=0` restores the old scan). It is the right kind of optimization: reject impossible pairs before expensive LOS, with an exact rollback.
- #794's audit (D1–D8, K1–K5) says to instrument first, separate static from dynamic occluders, version cached knowledge and preserve first-contact safety. K1 (unseen enemy death knowledge) was later fixed by #824.

**Carried into BRAID:** instrument before optimizing, and treat knowledge correctness as a performance issue too. A wrong fast answer is not an optimization. Not carried: a cache-first plan inside the existing tick.

---

## 5. What the research changed in the design

| Direction                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Design consequence                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Utility AI needs hysteresis. A new action should beat the incumbent by a margin; near-equal scores otherwise produce visible twitch. ([Utility AI enemy kit notes](https://studionightfall.itch.io/utility-ai-enemy-kit-for-unity); [Utility AI overview](https://shaggydev.com/2023/04/19/utility-ai/))                                                                                                                                                                          | Every BRAID agent has one commitment, a minimum dwell and a switch margin. Reflexes are the only hard interrupts. The lab shows candidate scores and the incumbent. |
| Data-oriented design separates hot state from logic and favors contiguous arrays over pointer-heavy object graphs. ([DOD for gameplay](https://pulsegeek.com/articles/data-oriented-design-for-gameplay-code/); [ECS/SoA discussion](https://arxiv.org/html/2606.14919v1))                                                                                                                                                                                                        | BRAID stores agent state in typed arrays and fixed belief slots. Variable payloads (orders/reports) are sparse. There is no entity framework to learn or debug.     |
| Potential fields and influence maps are useful for local movement when the goal is to combine attraction, repulsion and cover rather than plan a perfect route. ([RTS potential fields](http://www.cord.distantreader.org/stacks/journals-ojs/aiide/aiide-18670.pdf); [influence mapping in navigation](https://github.com/recastnavigation/recastnavigation/discussions/794))                                                                                                    | Orders are fields. Formation spacing, cover attraction, threat pressure and objective direction combine locally. The core does not know what a navmesh is.          |
| HTN/GOAP can express complex plans, but dynamic replanning and plan repair add machinery and failure modes; HTN experience reports also warn about developer experience. ([HTN bots](https://www.cse.lehigh.edu/~munoz/projects/HTNbots/files/HTNbot_AIIDE_05.pdf); [HTN/state-space discussion](https://www.academia.edu/145002237/HTN_or_State_Space_Who_Should_Do_Planning_in_Your_Game); [critical HTN note](https://gist.github.com/mqole/8745faf3a07cd6af01415d2f6da8ff46)) | No plan tree. A squad commits to one action and re-evaluates on events. The token protocol is a four-state coordination rule, not a planner.                        |
| The parked V2's best measured result was event-woken squad thinking; its perception became the bottleneck.                                                                                                                                                                                                                                                                                                                                                                        | BRAID makes scheduling foundational and keeps perception outside the core. The adapter is where a real perception optimization belongs.                             |

---

## 6. The new architecture

### 6.1 One loop, every echelon

```text
                    delayed messages (orders / reports / callouts)
          ┌──────────────────────────────────────────────────────────┐
          │                                                          │
   ┌──────▼──────┐        ┌──────────────┐        ┌─────────────────▼──┐
   │ Force       │ radio  │ Squad        │ voice  │ Soldier            │
   │ objective   ├───────►│ area + token ├───────►│ cover + fire + move│
   │ allocation  │        │ two teams    │        │ own beliefs        │
   └──────▲──────┘        └──────┬───────┘        └─────────────────┬──┘
          │ sitrep               │ contact report                   │
          └──────────────────────┴──────────────────────────────────┘

Every box runs the same function:
  observe -> believe -> weigh -> commit -> intend -> (maybe) tell
```

There is no `11v/11w/11x/11y` split and no Macro/Meso/Micro module family. A force, squad and soldier differ by table and reach, not by architecture.

### 6.2 The only two boundaries

```text
world -> runtime: observe(), signal(), noise()
runtime -> world: intent() = { move, x, z, mode, stance, fire, target, heading }
```

The runtime never moves a body, selects a destination writer, reads an enemy transform or touches a DOM/global. The world may reject any intent. This is the entire integration surface.

Consequences:

- Writer conflicts are impossible by construction, not policed by a registry.
- Restart is an epoch and a seed, not a cross-module cleanup protocol.
- The same runtime can drive a 2D canvas, the shipping 3D battle, a headless batch, or a player-commander interface.

### 6.3 Beliefs are fixed-size and provenance-first

Each agent has eight track slots: subject, position, velocity, confidence, source and last-seen time. New observations take a free slot first; a full table replaces its oldest occupant. A heard track cannot evict a seen track. Seen death retires a track; unseen death changes nothing.

This directly addresses the #794 K1/#824 class without reading live `dead` flags. It also bounds memory and cost, unlike an ever-growing belief map.

### 6.4 One message stream

Orders, contact reports, sitreps, objective reports, callouts and answers share one delayed queue:

- force ↔ squad: radio;
- squad ↔ soldier: voice, distance-scaled;
- beyond 90 m: hand signals / runner, slower;
- beyond `runnerRange`: no link.

A cut-off man is not a special subsystem. He is a soldier whose messages do not arrive. He calls out, waits, then falls back to the rally point in the last order he actually received. A real new order ends isolation.

### 6.5 Orders are fields; formations are emergent

An order is `{anchor, direction, radius, posture}`. Each soldier resolves it into a loose local point, then into cover. There is no central formation solver and no per-man slot publisher.

This removes three common failure classes at once:

- exact-coordinate shuffling when a man is already useful in an area;
- stale formation state after casualties;
- a second movement writer competing with local survival.

### 6.6 A token, not a lease ladder

A squad has two fireteams and one token:

```text
no contact ───────────────► advance / scout / regroup
contact + outside area ───► base-of-fire check ──► token team bounds
                                  │                     │
                                  │ no base of fire     ├─ arrived: token passes
                                  ▼                     ├─ pinned: abort, same team retries
                              hold + shoot              └─ timeout: token passes
contact + inside area ────► defend / support / hold
strength or nerve broken ─► withdraw to last safe rally
```

There is no fire-control → COA → phase → lease → adoption → route chain. The squad acts on its current belief, and the soldier acts on the task he actually received.

### 6.7 Orthogonal intent channels

Locomotion, posture and weapon are separate. A soldier can advance, crouch and fire without a state for each combination. This is why the soldier table has ten actions, not a statechart with hundreds of transitions.

### 6.8 Diagnostics are the decision path

Every switch records time, agent, action, reason, position and score context. The lab can request the full candidate list for any agent, including ineligible actions and the incumbent's hysteresis bonus. There is no second observer architecture and no diagnostics writer to conflict with gameplay.

---

## 7. Side-by-side

| Concern          | Current M3C / controller                                               | Best parked ideas                                            | BRAID                                                |
| ---------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| Echelons         | Separate Macro, Meso, Micro, Engagement policies                       | V2: three layer modules; ECHO: squad sketch + soldier policy | One loop, three tables                               |
| Knowledge        | Perception beliefs + aggregate contact + commander contexts            | V2 mailbox, ECHO provenance ledgers                          | One fixed-track belief model + one message stream    |
| Orders           | Briefs, routes, command reception, formation slots                     | V2 frozen briefs/holder copies; ECHO pulses                  | Area + direction + posture; local resolution         |
| Coordination     | Phases, COA, leases, fireteam publishers, controller providers         | V2 event-woken chain; ECHO pulse; Cursor scheduler           | Two-team token + readiness                           |
| Soldier autonomy | 13k slots inside Engagement; spec 004 still adding self-started skills | ECHO micro habits; V2 individual brain                       | Soldier owns cover/move/fire/fallback from own facts |
| Scheduling       | Many per-tick entry points and skills                                  | V2 heartbeat/events; Cursor dirty consumers                  | Deadline heap + budgeted think, all echelons         |
| State            | Objects spread across modules, wire-map registry                       | V2 per-battle world; ECHO WeakMap state                      | Typed-array SoA + sparse payloads, one epoch         |
| Diagnostics      | 5,949-line graph/export family                                         | V2 ledger; Cursor dispatch counters                          | Trace ring is the decision path; lab reads it        |
| Rollback         | 191 URL keys and per-slice flags                                       | `?ai=v2`, `?aiScratch=1`, `?aiV2=1`                          | One config object; no globals; new files only        |
| Integration      | Shipping engine                                                        | Provider seams / retained effectors                          | One adapter, engine-independent                      |

---

## 8. What was actually built

| File               |     Lines | Purpose                                                                        |
| ------------------ | --------: | ------------------------------------------------------------------------------ |
| `braid/braid.js`   |     1,044 | Runtime: state, belief, mail, scheduler, commitment, metrics, trace            |
| `braid/tactics.js` |     1,140 | Doctrine, soldier/squad/force tables, token protocol, allocation, explanations |
| `braid/terrain.js` |       360 | Height-aware hedges, low walls, trenches, foxholes, craters                    |
| `braid/world.js`   |       903 | Independent body: movement, fire, grenades, smoke, scenarios, sampling         |
| `braid/sprites.js` |       158 | Generated top-down soldier sprites                                             |
| `braid/lab.js`     |       756 | Lab interaction, A/B, metrics, inspector, overlays, export                     |
| `braid/lab.html`   |       380 | Lab shell                                                                      |
| `braid/index.html` |       476 | Quick field view                                                               |
| `braid/run.js`     |       138 | Headless runner                                                                |
| **Total**          | **5,355** | **Complete experiment, including world, terrain, sprites and UIs**             |

The decision code is the first two files: **2,184 lines**, versus 36,361 measured in the shipping decision slice. That is the meaningful comparison, not the total with a world and renderer that the old system already has.

### 8.1 Behaviors implemented from the docs

- Personal `seen` / `told` / `heard` knowledge, confidence decay, seen-death handling.
- Contact reports by voice; squad sitreps by radio; objective ownership only after a soldier sees the flag and reports it.
- Orders as areas with rally points; last-order-wins after real delivery.
- Soldier self-started cover, cover-to-cover advance, suppression, stress break, cut-off callout/answer and fallback.
- Two-team bound overwatch with base-of-fire readiness, abort on pin, arrival and timeout.
- Leader loss: six-second succession gap, then senior-survivor promotion; published tasks continue, new squad decisions pause.
- Force allocation with assignment penalties, reserve release, garrison awareness and post-capture hold.
- Deterministic same-seed replay, restart epoch, staggered heartbeats and a per-step think budget.
- Height/stance-aware terrain: hedges, low walls, enterable trenches, one-man foxholes and craters. A crouched man is protected by a trench lip; a man firing over a low wall stands and becomes exposed.
- Fragmentation grenades with arcs, scatter, blast falloff, terrain protection, suppression, friendly-fire risk and per-squad pacing; smoke grenades for leaders and scouts create real LOS-blocking volumes.
- Generated top-down soldier sprites with stance, role and walk-phase variants. Trench-line and layered strongpoint scenarios exercise the field kit.

### 8.2 The lab

The lab is part of the PR, not a future promise:

- Eight scenarios: meeting, prepared defense, trench line, strongpoint assault, cut-off man, mixed-cover drill, command delay, single-squad duel;
- balanced / cautious / aggressive doctrines;
- A/B on one seed against another doctrine, slow comms or instant comms;
- live tactical metrics, candidate-score inspector, belief/cover/vision/message overlays;
- generated top-down soldier sprites, terrain rendering, grenade arcs and smoke volumes;
- pause, single-step, 0.25× to 16× speed, JSON export;
- reachable from branch previews with `preview.php?ref=<branch>&braid=1`.

The preview launcher stages `braid/*.js` and `braid/*.html`; the Actions preview copies them and prints the lab URL.

---

## 9. Evidence from this experiment

These are **reference-world observations**, not shipping-game acceptance results.

### 9.1 Determinism

Same seed and config produced byte-identical summaries for meeting, defense and cut-off runs. The lab's A/B mode depends on this: a difference is a doctrine/communication difference, not a reroll.

### 9.2 Symmetry and outcomes

Ten 240-second meeting runs, standard spawn, then ten with the spawn sides swapped:

| Run set       | US wins | GE wins | Draws | Avg survivors US/GE | Avg kills US/GE | Avg captures |
| ------------- | ------: | ------: | ----: | ------------------: | --------------: | -----------: |
| Standard      |       7 |       2 |     1 |         21.9 / 14.3 |     25.7 / 18.1 |          4.0 |
| Spawn-swapped |       5 |       5 |     0 |         15.4 / 17.6 |     22.4 / 24.6 |          4.7 |

The sides trade wins across configurations, but this is not a balance claim: survivor and kill variance is large, and the two configurations do not have identical winners. Average ordnance was 21.8 fragmentation and 16.5 smoke grenades in the standard set, and 24.6 / 18.2 in the swapped set. The point of the experiment is that those differences are visible and inspectable, not hidden.

### 9.3 Runtime

A 240-second, 80-soldier headless battle completed in about **2.23 s wall time** in this sandbox (roughly 108× real time) with terrain, grenades and smoke active. This is not comparable to the old browser benchmark: different world, no Babylon, no animation, no navmesh, no assets. It demonstrates that the architecture itself is not the bottleneck.

### 9.4 What the lab shows

- Cover is now a real soldier decision, not a squad-skill side effect.
- Bounds have a base-of-fire precondition and abort when the moving team is pinned.
- Order latency is measurable and changes under `command-delay`.
- Cut-off produces an actual no-answer interval and fallback instead of a squad-state short circuit.
- The candidate inspector can explain why a soldier advanced, took cover, bounded or broke.

No claim is made that these are good tactics yet. That is the refinement work the lab is for.

### 9.5 What visual playtesting changed

The first hosted lab was correctly rejected as "dots moving back and forth." Headless checks had passed, but they had not tested the experience. The following changes came from actually running the lab and the trench/strongpoint scenarios:

- Replaced abstract circles with height-aware hedges, low walls, enterable trenches, one-man foxholes and craters.
- Added generated top-down soldier sprites with stance, role and walk-phase variants.
- Added fragmentation and smoke grenades, including arcs, scatter, blast protection, suppression, friendly fire, inventory and per-squad pacing.
- Fixed a terrain clamp bug, cross-trench line-of-sight, a trench-facing bug, and a same-tick reservation bug that let an entire squad throw before the first grenade was recorded.
- Made A/B start both arms on the same tick.
- Added trench-line, layered strongpoint and mixed-cover scenarios.

Seed-7 snapshot after those changes (240 s unless noted):

| Scenario             | Result       | Frag / smoke | Sheltered in contact | First fire |
| -------------------- | ------------ | -----------: | -------------------: | ---------: |
| Meeting              | US 27, GE 15 |      20 / 16 |                  19% |     53.3 s |
| Prepared defense     | US 16, GE 12 |      28 / 22 |                  28% |     40.8 s |
| Trench line (86.6 s) | US 0, GE 11  |       27 / 4 |                  35% |      0.1 s |
| Strongpoint          | US 6, GE 16  |       10 / 4 |                  56% |      0.2 s |
| Cut-off (180 s)      | US 1, GE 14  |        9 / 3 |                  12% |     70.5 s |

The strongpoint is deliberately hard: an open-ground frontal assault should not reliably clear a prepared trench line. The trench line is a high-lethality grenade fight. These are tuning scenarios, not balanced game content. The hosted lab was re-run after each change and the console is clean.

---

## 10. Design decisions, made

1. **No legacy imports.** The experiment is additive and isolated. Integration would be a new adapter, not a refactor of this code into the old owners.
2. **No behavior tree or HTN.** The behaviors needed here are shallow, reactive and commitment-heavy; a plan tree would recreate the gate chain in another notation.
3. **No GOAP.** The world already supplies valid actions; the hard problem is choosing and committing under uncertainty, not discovering action sequences.
4. **No LLM / learned commander.** Latency, determinism, fog-of-war and the owner's long-term research rule all argue against it for this core. The future backlog's "compact specialized model" would be a caller of this intent interface, not a replacement for it.
5. **No ECS framework.** Typed arrays and fixed slots are enough at this scale; a framework would be another dependency and another ownership model.
6. **No global URL flags.** One config object per runtime. A/B uses two runtime objects, not 191 query keys.
7. **No central cover or navigation owner in the core.** The adapter supplies a bounded local query; the world remains authoritative for geometry.
8. **No attempt at legacy parity.** Behavior is judged on broken behavior, tactical quality and evidence, per the controller philosophy.
9. **No CI/test files.** The lab is an interactive experiment and a headless runner; it is not a test suite.
10. **No merge.** This is a draft reference implementation and a study.

---

## 11. Risks and falsification

| Risk                                        | Why it matters                                                                 | What would falsify BRAID                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Reference world is too kind                 | Circles, hitscan and open ground hide navigation, building and animation costs | The adapter cannot preserve local cover/LOS quality at acceptable cost |
| Cover-to-cover becomes cover-to-cover churn | A short dwell can still produce oscillation                                    | Commitment switches per soldier-minute stay high without tactical gain |
| Local fields get stuck                      | Potential-field movement can find local minima around buildings                | Squads repeatedly fail to reach reachable order areas                  |
| Radio/runner limits feel arbitrary          | Communication latency changes tactics and can strand men                       | Order latency dominates combat time or produces unexplained silence    |
| Token protocol is too simple                | Real fire-and-movement needs more than two teams and one token                 | It cannot express a needed tactic without a new parallel mechanism     |
| Force allocation is shallow                 | Objective choice needs transport, reserves, reconnaissance and deception       | A/B shows worse liveness or objective use than the current controller  |
| No old-state compatibility                  | Overlays and tools read `commandPhase`, leases and `s.eng`                     | The lab cannot produce equivalent explanations from its own trace      |

The experiment is worth continuing only if the lab produces **clearer decisions and better tactical metrics with less code**, and only if the adapter preserves those properties in the real engine.

---

## 12. If the owner later authorizes integration

This is a design path, not a blocker or a request:

1. Write one adapter from the battle's perception/effectors to `observe/intent/cover`. Do not import BRAID into legacy modules.
2. Run the lab scenarios against the real body first; compare against the same scenario's current-controller recording.
3. Add real navigation, building and transport only through adapter capabilities. Keep the core free of their state.
4. Measure: time-to-cover, exposed-in-contact, order latency, bound completion, stalls, unexplained silence, writer conflicts (should remain zero by construction), restart determinism and wall time.
5. Retire old decision code only after the adapter path is accepted. Keep effectors; delete duplicate decisions, not physics.
6. Keep the lab as the development surface. If a behavior cannot be explained there, it should not ship.

---

## 13. Bottom line

The parked work proved three things: event-driven thinking is cheaper, provenance is necessary, and a compact squad sketch is enough. The shipping system's own evidence proves a fourth: **coordination chains longer than the contact episode cannot produce coordinated behavior**.

BRAID removes the chain. It spends its code on a small number of mechanisms that compose: one loop, one belief model, one message stream, one commitment rule, one token and one intent boundary. It is not finished tactics. It is a much smaller place to make tactics good.
