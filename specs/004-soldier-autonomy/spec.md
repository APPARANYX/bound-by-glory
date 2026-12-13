# Feature Specification: Soldier autonomy: skills by class, own cover, orders as directions, the cut-off man

**Feature Branch**: `claude/project-thread-6r40l5`

**Created**: 2026-12-07

**Status**: Active

**Input**: User description: "I want them to fight and move autonomously and the orders come in as directions so to where to fight, which they act on when able if not entirely safe, and yes a man no one can reach is cut off essentially unless he sees his other squadmates run off or finds himself alone with no response from others, the realism in that last scenario wouldn't be instant it would be like mid engagement" (Ivan, 2026-12-07). Scope chosen by Ivan the same day: own cover, orders as directions, the cut-off man. Then: "make a plan for soldier autonomy, using the skills ... define a list of skills a soldier can do and there make his capabilities and class" (Ivan, 2026-12-07 13:17Z). Flee and rally tuning stays a separate job.

**Authorization**: approved by Ivan on 2026-12-07 20:23Z ("Go, start with S0" on the thread's decision card). Each slice still merges only on his word naming its PR. Phase E slices E1 to E3c are all on `main`.

## Current state (verified 2026-12-07 on `main` `c4099bc`)

| Item | State |
| --- | --- |
| Who decides a man's movement | The Movement Resolver picks one proposal per man by priority. The squad's ordinary order (`formation`, 20) loses to every combat proposal. Chart: [soldier actions](../../docs/architecture/soldier-actions.md) (PR #859). |
| Own cover choice | Gone since Phase E E3b (#851). A man in contact moves to cover only when a controller skill gives him a covered bound (13e, at most three movers per squad) or when module 44 sends him to urgent cover because he is suppressed in the open. `controllerCombatTick` otherwise fires, pins or watches from where he stands. The cover owner (`19-engagement-cover-positions.js` `findCover`) and the soldier policy slots `cover.score` / `cover.take` (13k) still exist. |
| Playtests | #858 (18 battles, `c4099bc`): maneuvering men in cover 0.28% of meeting samples and 0.12% for attackers, against 36-41% for defenders who start in position; suppressed attacker or meeting men in cover 0.8%. Engagement state `advance` 20,848 samples against `engage` 52. #857: men bunch at arm's length and keep reorienting; one order-handoff churn alert. |
| Orders reach each man | Movement and fire-control orders go through Command Reception: voice within 45 m, sight within 90 m, fireteam or squadmate relay, about 1-2 s; an unreachable man keeps his last adopted order ([contract](../../docs/architecture/command-reception.md)). |
| Retreat and regroup | Short circuit: the Movement Resolver, Engagement `runDrill` and 19b `engagementLive` read `sq.state` / `sq.commandPhase` directly, so every man retreats or regroups on the squad's decision tick, heard or not. Pinned by `retreat-reception-gap-check.js` (PR #859). |
| Stranded retreat fallback | 15h: a man who heard a retreat, then lost contact and stood still 6 s more than 20 m from base, goes to base on his own (`lost-contact-retreat-base`). Only after a heard retreat. |
| Seeing squadmates | Perception owns view cones and per-man beliefs with provenance (`seen`/`told`/`heard`); #824 added seen deaths (`?seenDeath=0`). No belief records "I saw my squad pull back" or "nobody near me answers". |

## Clarifications

### Session 2026-12-07

- Q: How long until a cut-off man realizes he is alone? → A: No fixed timer; a cue checklist with realistic reaction times (FR-012).
- Q: Where does he fall back to? → A: The last safe rally point he knows (FR-013).
- Q: Cover success target? → A: 8 of 10 men with usable cover in reach are in it within about 10 s (SC-001).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Each soldier has a declared set of skills by class (Priority: P1, foundation)

Today the skills are squad skills chosen by the controller (march, contact fire control, covered bound, flank and assault, ambush, station, defensive posts, regroup, recon, building clearance, retreat). A soldier only answers small questions inside them (16 decision slots in 13k: stance, which cover, fire, reload, stress reaction). Nothing lets a soldier start an action himself, and his class (sergeant, gunner, scout, rifleman) changes only his weapon and a few role checks scattered through the code.

This story adds one declared list of **soldier skills**: things a man can start on his own from his own facts. Each entry names the classes that have it, the facts that trigger it, the existing owner action it requests, and where it ranks against orders and controller tasks. A class is then its list. The controller's squad skills stay; when a squad skill gives a man a task, that task outranks his own skills.

**Why this priority**: Stories 2 to 4 are the first soldier skills (take cover, move toward an order when able, fall back when cut off). Declaring them in one place keeps them modular (the AI Skills V1 rule: one descriptor, one test, one manifest entry) and gives classes real meaning.

**Requirements**: FR-017, FR-018, FR-019, FR-020, FR-021

**Owner (layer and capability)**: Micro. Engagement owns soldier skill selection and execution through the existing per-soldier tick; each skill requests existing owners only (cover owner 19, Movement Resolver, 19b fire, 46 ammunition, 23 grenades). The capability contract (`tactical-capability-contract.js`) declares the skills beside the soldier decision slots. The controller (13a) keeps squad skills and its authority over a man's task.

**Independent Test**: a manifest check lists every soldier skill with classes, trigger, owner action, rank and off flag, and fails on a skill that writes a field the wire map does not allow; a fixture shows a gunner and a rifleman given the same facts choose differently because of their lists.

**Acceptance Scenarios**:

1. **Given** the manifest, **When** a new soldier skill is added, **Then** it needs one entry, one check and no new writer, timer or flag parser beyond its own off flag.
2. **Given** a man whose squad's controller gives him a task, **When** one of his own skills also triggers, **Then** the task wins and his skill waits.
3. **Given** two classes with different lists, **When** both face the same situation, **Then** only the class that has the skill starts it.
4. **Given** every soldier skill's off flag, **Then** behavior equals today's `main`.

---

### User Story 2 - A man in a fight takes cover on his own (Priority: P1)

When a man comes under fire or sees an enemy, he finds the nearest cover he can fight from, toward the direction his squad is fighting, and goes there in a short dash or crawl, then fights from it. Nobody has to order it. A controller skill's covered bound or a firing station still takes precedence when it gives him one.

**Why this priority**: the biggest gap in the playtests (0.3% of maneuvering men in cover). Every later behavior (moving toward an order, falling back) happens cover to cover.

**Requirements**: FR-001, FR-002, FR-003, FR-004, FR-005

**Owner (layer and capability)**: Micro: Engagement owns the decision and the `bound` state; the cover owner (module 19) owns slot reservation; the Movement Resolver owns the destination (`cover-bound`). The controller keeps its covered-bound skill (13e) and stations (13f, 20); they outrank a man's own choice.

**Independent Test**: a harness fixture puts one man in the open with cover 8 m away and an enemy in view; within a bounded time he reserves that cover, moves and engages from it, with no Meso or controller order. A natural-battle probe counts in-cover samples for maneuvering men in contact.

**Acceptance Scenarios**:

1. **Given** a man in contact in the open with legal cover in range, **When** no controller task holds him, **Then** he chooses cover through the soldier policy, moves there under `cover-bound` and fights from it.
2. **Given** the same man already holds a covered-bound task or a firing station, **When** he comes into contact, **Then** he keeps that task; his own choice does not compete.
3. **Given** cover lies behind him relative to his squad's direction, **When** he is not suppressed, **Then** he prefers cover toward the direction; he accepts cover behind him only when suppressed (the existing evade rule). *Amended 2026-12-13 (Ivan, #879 W1, #928 and its 10 m follow-up): he also accepts cover up to 10 m behind him; `?coverOrderLine=0` restores the rule as first written.*
4. **Given** `?soldierCover=0`, **Then** behavior equals today's `main`.

### Single-soldier Skills Lab

The range operator can select one infantry class and replay the same visual contact on open ground or beside a low wall. Each replay starts with one native soldier and one stationary training target. The operator can pause, step, reset and export a timeline of the soldier's perception, Engagement transitions, posture, physical movement, movement owner, cover and discharges. Use the same range to add adopted-order and cut-off scenarios with S2 and S3.

**Owner (layer and capability)**: Skills Lab owns the scenario premises and display. Normal spawn, Perception, Engagement, the cover owner and Movement Resolver retain their respective authority. The range uses the live controller and records its actions so they can be distinguished from an individual cover choice.

**Acceptance**: the paired fixtures start at identical positions on the same seed and differ in the presence of physical cover. Contact appears through the soldier's own sight. Reset clears the previous trace and reproduces the same observations at the same simulation steps. The ordinary squad range remains available through its existing URL.

---

### User Story 3 - Orders are directions he acts on when able (Priority: P2)

A squad order says where to fight: an area around a point. A man who has heard it carries on fighting where he is and moves toward that area when he is able: he is not pinned, reloading, clearing a stoppage or mid-throw, and he has finished his current dash. He does not wait for full safety; he moves under fire if he is not pinned. When he can, he moves cover to cover toward the area, and once inside it he fights from the best cover there rather than from an exact slot.

**Why this priority**: it turns the order from a coordinate into a direction, which is Ivan's model, and it removes the "trade fire from wherever the formation stopped" picture.

**Requirements**: FR-006, FR-007, FR-008, FR-009

**Owner (layer and capability)**: Meso (Squad Leader, module 16) publishes the order and its area; Command Reception owns receipt and adoption; Micro (Engagement) decides when he is able and picks the next cover; the Movement Resolver alone writes his destination.

**Independent Test**: a fixture squad in contact receives a new order 40 m ahead; each man moves only after his own adoption and only when not pinned, reloading or mid-dash, hops between cover toward the area, and ends in cover inside it.

**Acceptance Scenarios**:

1. **Given** a man has adopted a new order while pinned, **When** the pin lapses, **Then** he starts toward the area without a new order.
2. **Given** a man has not yet heard the order, **When** his squadmates move, **Then** he keeps fighting under his last adopted order.
3. **Given** a man inside the order area in cover, **When** the squad order does not change, **Then** he does not shuffle to an exact slot.
4. **Given** `?orderDirections=0`, **Then** behavior equals today's `main`.

---

### User Story 4 - A man nobody can reach is cut off (Priority: P3)

Retreat and regroup reach a man only when he hears them, by voice, sight or relay. A man nobody can reach keeps fighting on his last order. He falls back on his own only when (a) he sees squadmates pull back, which reaches him like a visual signal with his normal reaction time, or (b) he passes an "oh no, I'm alone" checklist: he sees no squadmate, has heard none since he last looked, and his callout gets no answer. He only looks around when he can (not pinned, not mid-dash), so in a busy fight it comes later, mid-engagement; each cue pays his normal reaction time, changed by stress and stats. No fixed timer. Once cut off, he falls back cover to cover to the last safe rally point he knows.

**Why this priority**: it removes the retreat and regroup short circuits and makes isolation a real state the player can see.

**Requirements**: FR-010, FR-011, FR-012, FR-013, FR-014, FR-015

**Owner (layer and capability)**: Meso (16) owns the squad's retreat decision and publication; Command Reception owns receipt; Perception (squad-ai.js) owns the new beliefs (squadmate seen withdrawing, isolation); Micro (Engagement) owns the switch to `withdraw` for that man; the Movement Resolver owns the movement. The squad state stays the Squad Leader's; the readers change.

**Independent Test**: the flipped `retreat-reception-gap-check.js`: an unreachable man keeps his hold when the squad retreats, switches when he sees a squadmate withdraw within his view, and switches after the isolation delay when nobody is in range.

**Acceptance Scenarios**:

1. **Given** a squad retreats and a man is out of every link, **When** he sees no squadmate leave, **Then** he keeps fighting until the isolation delay expires.
2. **Given** the same man sees a squadmate withdraw within his view, **When** his reaction time passes, **Then** he withdraws.
3. **Given** a man hears the retreat, **When** his adoption time passes, **Then** he withdraws at once (today's behavior for a reached man, minus the tick-zero switch).
4. **Given** `?personalRetreat=0`, **Then** behavior equals today's `main`.

### Edge Cases

- The squad leader dies mid-retreat: senior-man succession already relays the retreat (`senderFor`); isolation still applies to men nobody reaches.
- A cut-off man meets another squad of his side: a friend within voice range ends isolation; whether he joins that squad is out of scope (reconstitution owns merges).
- A man fled (stress) is outside the squad; nothing here changes flee.
- The player possesses a man: the player is above every proposal; none of this applies.
- A man inside a building station: the station owner keeps him until he hears the retreat or becomes cut off, then releases him.
- No cover within reach: he fights from where he is, as today, low.
- Regroup when he is out of reach: same rule as retreat.
- A squad in retreat with a covered-bound role (13e): unchanged; the bound owner already holds him.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A man in personal contact (his own seen threat or incoming fire) whose squad's controller holds no task for him MUST choose cover himself through the existing soldier policy slots `cover.score` / `cover.take` and the cover owner's `findCover`.
- **FR-002**: His own cover choice MUST be outranked by a controller covered bound, a firing station, a squad retreat or regroup he has received, and a stress reaction; it MUST NOT add a new movement writer, priority level or timer beyond the cover owner's existing search cadence.
- **FR-003**: When not suppressed, his choice MUST prefer cover toward his adopted order's direction; cover behind him is allowed only under the existing evade rule. *Amended 2026-12-13 (Ivan, #879 W1): cover up to 10 m behind him is also allowed, still ranked below forward cover; `?coverOrderLine=0` restores the rule as first written.*
- **FR-004**: He MUST fight from the chosen cover (stance, facing and fire through the existing 13k and 19b owners) and release it through the cover owner when he leaves.
- **FR-005**: `?soldierCover=0` MUST restore today's behavior exactly.
- **FR-006**: A movement order MUST carry an area (point plus radius, derived from the existing formation spacing) as well as a point; publication stays the Squad Leader's.
- **FR-007**: A man MUST start toward an adopted order only when able: not pinned, reloading, clearing a stoppage, throwing, mid-bound or in a stress reaction. Being under fire but not pinned MUST NOT block him.
- **FR-008**: Moving toward the area MUST go cover to cover through FR-001's choice when cover exists toward the area, and straight otherwise; inside the area he MUST hold the best cover there instead of an exact slot.
- **FR-009**: `?orderDirections=0` MUST restore today's behavior exactly.
- **FR-010**: The Movement Resolver, Engagement and 19b MUST read a man's own received retreat or regroup (or his cut-off state) instead of `sq.state` / `sq.commandPhase` to switch him.
- **FR-011**: The personal retreat owner (`battle/modules/18b-personal-retreat.js`; owner change approved by Ivan, #916 Q3b, from Perception) MUST record a `seen` sighting when a man sees a squadmate withdrawing within his view cone, while his squad is in retreat or regroup (#916 Q2b). Adopting it MUST pay his normal recognition and processing time (Command Reception's visual channel numbers). The sighting is revalidated when taken in (the mate still pulling back and in sight) and lapses otherwise; a withdrawal he has acted on, or that he could see when he adopted an order, counts once.
- **FR-012**: The personal retreat owner (18b) MUST decide that a man is cut off by a checklist of cues he perceives himself, not by a fixed timer (Ivan, 2026-12-07: "realistic reaction times not set timers ... a small checklist of 'oh no I'm one'"). He checks only when he is able to look around (not pinned, not mid-dash, between bursts), so a busy fight delays it naturally. He is cut off when all three hold: (a) he sees no squadmate; (b) he has heard no squadmate since his last check, by voice, callout or friendly fire nearby (existing `heard` beliefs and callouts); (c) he called out and nobody answered (a callout through the existing callout channel, answered only by a squadmate who hears it). The checklist runs once an order addressed to him could not be delivered, or once his squad is in retreat or regroup and he has not heard it (#916 Q1b). Seeing a squadmate pull back (FR-011) is enough on its own. Each cue pays his normal recognition and processing time (Command Reception and `reactScale`, so stress and his stats change it); no new timer.
- **FR-013**: A cut-off man whose last adopted order is not a retreat MUST fall back on his own to the last safe rally point he knows (point-only in S3; cover to cover is a follow-up slice with #879, Ivan, #916 Q4b): his squad's `safePoint` (the Squad Leader's record of where the squad last stood out of contact) as of the last order he received (Ivan, 2026-12-07). Base only when he knows no safe point.
- **FR-014**: Hearing a squadmate, seeing one in range, or receiving any new order MUST end isolation; it MUST NOT resurrect a released order (the existing `controllerReleaseFinal` rule).
- **FR-015**: `?personalRetreat=0` MUST restore today's behavior exactly; `retreat-reception-gap-check.js` MUST flip to assert the contract under the default.
- **FR-016**: The [soldier action chart](../../docs/architecture/soldier-actions.md) MUST be updated in the same PR as each slice, and the short-circuit list MUST shrink by each fixed entry.
- **FR-017**: The repository MUST declare one soldier skill manifest. Each entry names the skill, the classes that have it, the facts that trigger it (his own perception, condition and adopted orders only), the existing owner action it requests, its rank against controller tasks and orders, and its off flag.
- **FR-018**: A soldier skill MUST start from the man's own facts without a controller or Squad Leader order, and MUST be outranked by a controller task assigned to him, a firing station, a received retreat or regroup, and a stress reaction.
- **FR-019**: A soldier class MUST be defined by its skill list (plus its existing loadout and stats); role checks scattered in code that decide what a class may do MUST move into the manifest as each skill is added.
- **FR-020**: The first manifest entries MUST be the behaviors of stories 2 to 4 (take cover, move toward an adopted order when able, fall back when cut off), and existing self-started behavior (urgent cover under suppression, return fire, pin, stress reactions) MUST be listed as skills without changing it.
- **FR-021**: Each soldier skill MUST appear in the [soldier action chart](../../docs/architecture/soldier-actions.md) with its classes; `soldier-action-map-check.js` MUST cover the manifest.
- **FR-022**: The opt-in single-soldier Skills Lab MUST provide the paired own-cover and open-ground fixtures, class selection, same-seed replay and an exportable timeline from live simulation observations. It MUST identify whether the S1 skill is available and retain distinct evidence of cover reservation, physical arrival and subsequent action.
- **FR-023**: A soldier cannot discharge a weapon during a physical posture change. Direct fire, area fire and possessed fire all wait for an agility-scaled 0.25–0.50 s after the new pose is complete. An interrupted transition uses the replacement pose's timing. `?postureFireSettle=0` restores the prior fire readiness behavior.

### Key Entities

- **Soldier skill**: a declared self-started action: classes, trigger facts, owner action requested, rank, off flag. Declared beside the soldier decision slots; executed through Engagement.
- **Soldier class**: a role (sergeant, gunner, scout, rifleman today) defined by its skill list, loadout and stats.
- **Order area**: the point a squad order names plus a radius; owned by the Squad Leader's publication, read through Command Reception adoption.
- **Seen-withdraw belief**: a man's own record that he saw a squadmate pull back; Perception-owned, expires like other beliefs.
- **Isolation**: a per-man Perception state (since when, why it ended); read by Engagement and the Movement Resolver, written only by Perception.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A man who comes under fire or sees an enemy, with usable cover in reach (cover the cover owner accepts: it blocks the threat's line, he can fight from it, he can reach it, nobody else holds it), is in it soon after in most cases; men with no cover in reach are not counted. Target (Ivan, 2026-12-07): 8 of 10 such men in cover within about 10 s, read by Kit's agent-bridge playtest against #858's baseline.
- **SC-002**: Engagement `engage` and `bound` states appear in a meaningful share of in-contact samples (today 52 and 7 of ~23,300 in #858), so men are seen fighting from positions, not walking in `advance`.
- **SC-003**: An unreached man no longer switches on the squad's decision tick: in the harness 0 of N unreachable men switch before their seen-withdraw or isolation trigger; in natural battles the time from squad retreat to each man's withdraw has a spread, not a single tick.
- **SC-004**: No new writer in `wire-map-baseline.json`, no rise in writer conflicts, order churn, stalls or runtime errors in the paired gate; casualties and stress may change (new behavior, not tuned to match).
- **SC-005**: Wall time neutral or explained per the speed rule (recorded, not blocking).

## Acceptance Evidence *(mandatory, this repository)*

- **Regression**: one offline check per story that fails on today's code (manifest check and class fixture; own cover fixture; order-area adoption fixture; the flipped `retreat-reception-gap-check.js`). `soldier-action-map-check.js` keeps the chart complete.
- **Deterministic equivalence**: each off flag (`?soldierCover=0`, `?orderDirections=0`, `?personalRetreat=0`) gives a same-seed battle identical to `main`.
- **Physical validation**: Muse/Kit Skills Lab and the agent-bridge playtest from #858 on each slice's exact head, with in-cover and state counts compared to #858's baseline.
- **Single-soldier range**: verify setup, class, same-seed reset and native perception on the lab PR's exact head. Validate actual autonomous cover selection with the S1 implementation on its own head, alongside the natural-battle evidence above.
- **Paired benchmark**: the three-part merge gate (standard paired over meeting, us-defend, ge-defend; causal-inaction; probe pack) per slice, flag off vs on on the same head.
- **Rollback**: one off flag per story, named above.

## Assumptions

- Slices ship in story order, one PR each: the manifest first (no behavior change), then take cover, then directions; the cut-off story is independent and could go earlier if Ivan prefers.
- Squad skills stay with the controller; this feature does not move any of them into soldiers.
- Numbers come from existing owners (cover search range and cadence, Command Reception timings, `reactScale`, formation spacing); only the isolation delay is new and is asked above.
- Flee, rally and fled-man recovery (#858 finding 2, #841) are out of scope.
- The General and Squad Leader decisions themselves do not change; only how their orders land on each man.
- Reserves, reinforcement legibility, battle endings and the UI items in #856 and #857 are out of scope.
