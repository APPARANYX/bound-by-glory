# Validation guide

## A2 bombing (isolated preview)

- Offline: `node braid/air-support-check.cjs`, `node braid/air-art-check.cjs`.
- Defold (primary) and Lab: append `airSupport=1&airBombing=1&airDemo=1&destruction=1` to the query. The explicit demo requests both sides' one sortie on public map points. There is no general activation or player command yet. Watch aircraft, shadows, falling bombs, all twelve impact stages, ground scars and exit; repeat with either enable switch absent.
- Native asset export adds separate aircraft/bomb PNG resources; they are uploaded only when both enable switches are on. Full native build, visual quality, and paired performance remain Kit/CI gates.

## A3 airborne preview

- Run `node braid/air-drop-check.cjs` and `node braid/air-drop-art-check.cjs` alongside the A2 checks. The Defold adapter test covers both packet formats and the roster transition.
- On Meeting seed 4, use `airSupport=1&airDrop=1&airDemo=1` with normal reinforcements and bombing absent. In the explicit demo bombing takes precedence if both kinds are enabled.
- Follow the C-47 and Ju 52 from second 2. Inspect the side exits, opening canopies, straps, shadows and canopy alpha. At second 12, each successful drop adds one paid squad. Check blocked ground, restart, fog, zoom, Lab worker and normal movement after landing. Repeat without either air flag and with `respawn=0` to verify no drop.
- The live export includes the two separate jumper and parachute textures. Only enabled drops upload them. Kit records in-game payload, visuals and performance.

## A4 fighter preview

- Run `node braid/air-strafe-check.cjs` for the fighter, combined-kind budget, friendly effects, ground, walls, overhead clearance, tank, termination and reset cases. Keep all earlier checks.
- For a fighter-only demo select Open Cover, seed 4 and `airSupport=1&airStrafe=1&airDemo=1`. Leave the other kinds absent. The demo picks bombing, then a funded drop option when enabled, then a fighter. Normal play never auto-requests a demo flight.
- Check both fighters, three bursts each, moving shadows, terrain strikes and line-of-sight clipping. Record both map and player views through second 16. Test mid-pass restart and either required flag absent. Kit verifies actual engine visuals and performance.

## A5 offline preview

Run `node braid/air-general-check.cjs`. Both HQs submit each kind to the real world service in controlled Meeting seed 4 fixtures. Reports, current availability and the adapter boundary are staged. The check rejects forged source, objective, position, time, kind and epoch, requires new evidence after a refusal, and verifies that a terminal receipt alone never establishes observation. No browser query activates this prototype.

## Remaining validation
1. Run new offline manifest and lifecycle checks when introduced by each slice. Assert flags off, rejected request, both sides, single execution, epoch reset, map boundary, budget, and disabled comparison. Drop tests include blocked placement, abort and one squad.
2. Export Defold assets using existing pack path; run the export/adapter/payload guards. Compare manifest sizes and screenshot artifacts at pinned head.
3. Kit: exact-head Defold + Lab preview, both factions, each mission, smoke/terrain/fog/zoom and three parachute layers; check ground activation only at landing and successful reset. Record screenshots/video and raw metrics. Kit alone launches browser checks and sanctioned paired benchmarks.
4. No merge/default-on unless exact-head CI, Kit gates and Ivan's specific PR approval.
