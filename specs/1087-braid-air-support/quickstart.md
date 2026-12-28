# Validation guide

## A2 bombing (isolated preview)

- Offline: `node braid/air-support-check.cjs`, `node braid/air-art-check.cjs`, `node braid/air-flight-check.cjs` and `node braid/air-audio-check.cjs`.
- Defold (primary) and Lab: append `airSupport=1&airBombing=1&airDemo=1&destruction=1` to the query. The explicit demo requests both sides' one sortie on public map points. There is no general activation or player command yet. Watch aircraft, shadows, falling bombs, all twelve impact stages, ground scars and exit; repeat with either enable switch absent.
- Sound check with Kit. Use the workflow from the source branch, pin its build ref to the tested commit and use a fresh slug. Verify build.json first. On the matching Lab PR preview add airAudioBuild=SLUG for just the five A2 clips. Enable sound before the demo and reset after the clips load. Verify two passes, six releases and six impacts, no doubled grenade blast and no replay on mute or reset. Repeat with bombing off and confirm no aircraft fetch. Hosted Lab defaults to the site library without the build selector.
- Native asset export adds separate aircraft/bomb PNG resources; they are uploaded only when both enable switches are on. Full native build, visual quality, and paired performance remain Kit/CI gates.

## Remaining validation
1. Run new offline manifest and lifecycle checks when introduced by each slice. Assert flags off, rejected request, both sides, single execution, epoch reset, map boundary, budget, and disabled comparison. Drop tests include blocked placement, abort and one squad.
2. Export Defold assets using existing pack path; run the export/adapter/payload guards. Compare manifest sizes and screenshot artifacts at pinned head.
3. Kit: exact-head Defold + Lab preview, both factions, each mission, smoke/terrain/fog/zoom and three parachute layers; check ground activation only at landing and successful reset. Record screenshots/video and raw metrics. Kit alone launches browser checks and sanctioned paired benchmarks.
4. No merge/default-on unless exact-head CI, Kit gates and Ivan's specific PR approval.
