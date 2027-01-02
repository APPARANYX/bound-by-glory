# Validation guide

## Defaults in the experimental build

Defold and the Lab make all three missions available without URL flags. Each side starts with one unused sortie. A mission needs a request. Both HQs can request support by default from their delivered reports. Ordinary battles do not launch the scripted demo or take control of a soldier. Use `airGeneral=0` to disable automatic requests without disabling the mission types.

- Use `airSupport=0` to disable every mission. Use `airBombing=0`, `airDrop=0` or `airStrafe=0` to disable individual types. The values `off` and `false` also work. With `respawn=0`, drops are unavailable.
- A positive selection such as `airStrafe=1` restricts the available missions to the selected types. Add `airDemo=1` for the scripted flight. By itself, `airDemo=1` launches nothing.
- With no request, verify both budgets remain intact and no aircraft images or audio clips load. The headless world API still takes explicit options.

For direct Defold web previews, add `menus=0` to the demo query so the deployment screen does not pause the simulation or require a ground soldier before the jump. Leave it out when checking normal menu deployment.

## A2 bombing (isolated preview)

- Offline: `node braid/air-support-check.cjs`, `node braid/air-art-check.cjs`, `node braid/air-flight-check.cjs` and `node braid/air-audio-check.cjs`.
- Defold (primary) and Lab: append `airSupport=1&airBombing=1&airDemo=1&destruction=1` to the query. The explicit demo requests both sides' one sortie on public map points. Scripted demos exclude automatic requests. Watch aircraft, shadows, falling bombs, all twelve impact stages, ground scars and exit; repeat with the master or bombing explicitly disabled.
- Sound check with Kit. Use the workflow from the source branch, pin its build ref to the tested commit and use a fresh slug. Verify build.json first. On the matching Lab PR preview add airAudioBuild=SLUG for just the five A2 clips. Enable sound before the demo and reset after the clips load. Verify two passes, six releases and six impacts, no doubled grenade blast and no replay on mute or reset. Repeat with bombing off and confirm no aircraft fetch. Hosted Lab defaults to the site library without the build selector.
- Native asset export adds separate aircraft/bomb PNG resources; texture upload waits for a mission request. Full native build, visual quality, and paired performance remain Kit/CI gates.

## A3 airborne preview

- Run `node braid/air-drop-check.cjs` and `node braid/air-drop-art-check.cjs` alongside the A2 checks. The Defold adapter test covers both packet formats and the roster transition.
- On Meeting seed 4, use `airSupport=1&airDrop=1&airDemo=1` with normal reinforcements and bombing absent. In the explicit demo bombing takes precedence if both kinds are enabled.
- Follow the C-47 and Ju 52 from second 2. Inspect the door, static line, opening pack, canopy, straps, shadows and canopy alpha. At second 12 the aircraft clear the scene while the men continue to descend. On the standard 600-foot drop, check first contact at second 38.1 and one paid squad per successful drop at second 38.7. Watch the crown pull the empty cloth away and check it clears by second 41.9. Check blocked ground, restart, fog, zoom, Lab worker and normal movement after landing. Repeat without either air flag and with `respawn=0` to verify no drop.
- Repeat with `airDropAltitudeFt=300` and `airDropAltitudeFt=800`. From the first exit, expect 16.7 and 44.4 seconds respectively to contact. Confirm that the plane, the opening sequence and the size of the artwork are unchanged.
- Add `airDropPlayer=1` to take the first US jumper at the door. Steer with WASD or the stick. Verify control stays on that soldier into his first step. Repeat with V, View or Exit during the descent and check the squad lands autonomously.
- Use the matching build slug as above. With audio enabled and ready, expect a transport pass, opening canopy, rustling fabric and a successful landing per side. Listen for one set per squad. A blocked landing must stay silent at touchdown. Repeat with mute, reset, and respawn disabled.
- The live export includes the two separate jumper and parachute textures. Only enabled drops upload them. Kit records in-game payload, visuals and performance.

## A4 fighter preview

- Run `node braid/air-strafe-check.cjs` for the fighter, combined-kind budget, friendly effects, ground, walls, overhead clearance, tank, termination and reset cases. Keep all earlier checks.
- For a fighter-only demo select Open Cover, seed 4 and `airSupport=1&airStrafe=1&airDemo=1`. Leave the other kinds absent. The demo picks bombing, then a funded drop option when enabled, then a fighter. Normal play never auto-requests a demo flight.
- Use the matching build slug as above. Listen for a fighter pass, a dive and three bursts per side. Check mute and reset during a burst. No bomber or transport sounds should load in the fighter-only demo.
- Check both fighters, three bursts each, moving shadows, terrain strikes and line-of-sight clipping. Record both map and player views through second 16. Test mid-pass restart, airSupport=0 and airStrafe=0. Kit verifies actual engine visuals and performance.

### A4.1 fighter comparison

Launch Defold with `?menus=0&scenario=open-cover&seed=4&airStrafe=1&airDemo=1&sound=1` to bypass the main menu. Check tracer visibility at starting zoom before zooming in. Compare the same run with `airBattery=0`. From 4.1 to 7.1 seconds expect eight P-47 stations (320 rounds) and two Fw 190 MG 131s plus four MG 151/20s (80 rounds and 144 shells). Check overlapping tracers, distinct firing audio, interrupted tracks at cover and larger cannon puffs. The 96 m sweep and small ground fragment radius are game settings. No automatic calls or extra missions. Disable sound and restart during a pass. Record mobile frame times in both modes.

## Remaining validation
1. Run new offline manifest and lifecycle checks when introduced by each slice. Assert flags off, rejected request, both sides, single execution, epoch reset, map boundary, budget, and disabled comparison. Drop tests include blocked placement, abort and one squad.
2. Export Defold assets using existing pack path; run the export/adapter/payload guards. Compare manifest sizes and screenshot artifacts at pinned head.
3. Kit: exact-head Defold + Lab preview, both factions, each mission, smoke/terrain/fog/zoom and three parachute layers; check ground activation only at landing and successful reset. Record screenshots/video and raw metrics. Kit alone launches browser checks and sanctioned paired benchmarks.
4. Record exact-head CI and live test results separately. Ivan approved #1240 with default availability in the experimental build. Live testing of automatic HQ decisions remains separate.

### A5 bearing prototype

Run `node braid/air-general-check.cjs` with the supplied Meeting seed 4 fixtures. This continues the offline #1251 policy. This check supplies controlled inputs independently of the force loop.

- Each squad report contributes at most one fresh contact. The first distinct pair near the objective that fits the selected fighter sweep sets the midpoint and line. Use the existing 15 m duplicate convention. Resolve orientation consistently for each faction. Widely separated reports outside that sweep retain the previous mission choice.
- A lone contact stays the aim point. Its bearing follows the nearest eligible mapped wall, hedgerow or trench. The controlled `mappedCover` input contains only scoped scenario geometry for this side and epoch. Skip point cover and moving objects. Without a known line, retain the faction approach.
- Require valid source, send, observation and delivery times, and independently validate both reports and requested bearing. Reject proximity to reported friendlies including at the shifted map-edge centre. A retry cannot change the bearing. The heading is in radians clockwise from map north.
- Check both HQs, reversal, duplicate reports, forged inputs, vertical and diagonal passes, wall stops, audio positions, map edges and landing at the receipt deadline. Disabled or absent bearings preserve the old path. Clearing the option rolls back the change. The integrated checks below cover the force decision separately.

### A5 default integration

Run `node braid/air-hq-check.cjs` for the Meeting 4 integration fixtures. They use the real radio receiver and controlled observations. They do not measure natural frequency.

1. In the exact Defold build, compare `?menus=0&scenario=meeting&seed=4` with the same query plus `&airGeneral=0`. Leave the demo off and use the default general. Lab accepts the same rollback switch.
2. Check the HQ brief and the corresponding world receipt. Each side can spend one slot per epoch. A replan preserves it. A paid drop must respect a pending ordinary replacement. A pending support mission blocks a second support request until acknowledged and observed or aborted.
3. For Kit’s natural check, record the exact build and options, both sides’ request or abstention, frame cost and any visible or audible faults. A quiet battle alone cannot establish a successful dispatch. Use only Meeting seed 4. No held-out or frozen tests.
4. Set `airGeneral=0` and restart to roll back the hook. Verify the ordinary support budget stays untouched without demos. The default fighter profile remains independent. Use `airBattery=0` to restore the original pass without disabling HQ requests.

### Checking a short flight in Defold

Add `&airAudit=1` to both Meeting 4 URLs above. In spectator map view this replaces the secondary status line. `AIR ON` means the automatic decision hook is installed. `AIR OFF` is the control. A dash pair means that HQ has no request in the current epoch. A demo is labelled separately. The readout is hidden when playing a soldier and absent by default.

Each HQ retains the mission type, request time in game seconds and ledger status after a plane leaves. A scheduled request requires a spent World slot. A rejected or unconfirmed request does not establish dispatch. A completed receipt alone cannot prove graphics or sound. Capture the status and the flight separately, with continuous video through the first contact and a final screenshot at 180 seconds. Verify that a reload clears both entries. No US or GE reinforcement pool movement is required for a fighter or bomber.
