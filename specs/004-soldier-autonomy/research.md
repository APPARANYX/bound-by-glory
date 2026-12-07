# Research: Soldier autonomy

All facts verified on `main` `c4099bc` (2026-12-07).

## R1. Where a soldier skill runs

- **Decision**: inside Engagement's per-soldier tick (`controllerCombatTick`, and the untaken-squad branch of `runDrill`), before a non-moving drill.
- **Rationale**: Engagement already owns state, stance and combat proposals; the controller assigns drills there (`controllerCombatTasks`). Running skills there adds no new tick or writer.
- **Alternatives**: a skill provider in the controller (13a) was rejected because it would make every skill controller-sent, the opposite of the owner's request; a separate soldier tick was rejected (second timer).

## R2. Manifest home

- **Decision**: new module `13l-soldier-skills.js`, declared in the capability contract beside `SOLDIER_DECISIONS`.
- **Rationale**: the contract already validates soldier decision slots; 13k holds pure choices, not triggers. AI Skills V1 asks for one descriptor, one test and one manifest entry per skill.
- **Alternatives**: extending 13k's `choose` switch (mixes questions with self-started actions); role checks left in place (no class definition).

## R3. Take-cover mechanics

- **Decision**: reuse `findCover` (module 19), `cover.score` / `cover.take` (13k) and module 44's reserve, `bound`, `cover-bound` and arrival path, without the urgent marker.
- **Rationale**: the playtest gap (#858) is a missing trigger, not a missing mechanism: since E3b nothing asks for cover unless suppressed in the open or given a controller bound.
- **Alternatives**: widening 13e's covered bound to every man (still controller-sent, capped at three movers).

## R4. Cut-off cues instead of a timer

- **Decision**: a three-cue checklist (no squadmate seen; none heard since his last look; a callout unanswered), checked only when he can look around, each cue paying his recognition and processing time; seeing a squadmate withdraw suffices alone.
- **Rationale**: owner direction 2026-12-07 ("realistic reaction times not set timers"). Callouts already model range, speaking time and misses under gunfire noise (`09-tactical-callouts.js` `TUNING`), so an unanswered call is a real event.
- **Alternatives**: a fixed 20-40 s delay (rejected by the owner).

## R5. Fall-back destination

- **Decision**: the squad's `safePoint` (module 15k `noteSafePoint`: where the squad last stood out of contact) as he last knew it, stamped when he adopts an order; base if none.
- **Rationale**: owner direction 2026-12-07 ("last safe rally point"); the field and its owner already exist.
- **Alternatives**: the live `sq.rally` (moves with the front; omniscient for a cut-off man).

## R6. Retreat readers

- **Decision**: three readers (resolver `choose`, Engagement `runDrill`, 19b `engagementLive`) read his adopted retreat/regroup envelope or his cut-off state under `?personalRetreat`.
- **Rationale**: the squad state stays the Squad Leader's; only who reads it changes. The adoption record already exists (Command Reception `adoptedView`).
