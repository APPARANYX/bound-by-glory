# Defold field plan

## Evidence and scope

On #1279 at 1444c561 the chapter factory always disables vehicles, requests a wire cut and loses on timeout. The opening roster has six squads of eight. The shared planner, other maps and turn-based campaign have separate contracts.

## Design and ownership

Use the existing worker adapter to enable this change only in the playable first chapter. Use the vehicle roster and pose integrator for both live vehicles and pre-existing wrecks. Preserve vision, normal crew logic, route validation, collision and track motion. Use the existing destruction renderer to animate low smoke on old hulls.

The campaign worksite retains the only completion transition. Each squad can draw from the two shared supply pickups. Each pair waits behind its own crossing, then takes a normal movement goal through it. Four sectors track friendly access and enemy occupation of the authored trenches, pillboxes and emplacements. A return by defenders contests the sector again. Feed live infantry counts to the end check and the field HUD from the same roster. No deadline check in this branch. Keep elapsed time for statistics and animation.

## Constitution and risk checks

One writer per capability. No new target data, combat rules or player input path. Verify path clearance in the real terrain and watch for blocked lanes or passengers moved by overlap. The playable fallback is `?beachArmor=0`. Browser evidence and frame timing belong to Kit. Keep the parent draft intact.
