# Validation

From the repository root with Node 22, Python 3 and the tracked game art present, run the following after the relevant slice lands.

```sh
npm ci --prefix tools/defold --no-audit --no-fund
python3 scripts/check_agent_docs.py
node braid/renderer-check.cjs --inventory
node braid/renderer-check.cjs
node tools/defold/live-test.cjs
node tools/defold/paint-worker-test.cjs
node tools/defold/road/field/worker-test.cjs
NODE_PATH="$PWD/tools/defold/node_modules" node braid/destruction-risks-check.cjs
```

Review the inventory by use group. Canvas and Lab dependencies remain through the early slices. The normal check must reject known preview or PixiJS regressions and allow the engine's WebGL surface. Live equivalence uses Trench seed 7. Worker coverage includes a failed worker, terrain changes and a custom mission. The desktop Canvas test additionally needs the pinned QuickJS tree. Report a skip as a skip.

For rendering slices, compare the recorded parent and candidate with Kit. Use the same viewport, settings and input sequence. Check Meeting seed 7 in map and player views, pan, zoom, reset, then open a winter map. For R2b, compare the old local Lab with webgl=0 to the new Lab both with default settings and webgl=1. Preserve captures, console errors and asset requests. Inspect the real Defold page separately. Validate subsequent editor work by saving, reopening and playing a mission, then compare the exported mission fields. Record hardware, build identity, medians and p95 for performance comparisons.

## R3 export without the Lab

In a disposable checkout, install the locked Defold dependencies, move both `braid/lab.js` and `braid/lab.html` out of the checkout, then run the commands below. Run the local Lab checks separately in an intact checkout.

```sh
node tools/defold/live-test.cjs
node tools/defold/player-feedback-test.cjs
node tools/defold/soldier-playback-test.cjs
node tools/defold/export.cjs --live --scenario meeting --seed 7 --out "$PWD/meeting-7"
```

Compare the ordered scenario IDs, labels, force sizes, default options and daylight pixels against #1323. Check the standard and campaign factories for load errors. The generated Defold project still needs the later terrain assembly, texture packing and engine bundle steps.

## Compressed textures

Use the final project assembled by the [web workflow](../../.github/workflows/braid-defold-web.yml). Confirm that the **Encode ASTC KTX2** step ran on the build under review. The stable branch and dedicated KTX2 preview use it. Other branch previews currently skip it. The tracked Lab sheets are separate from Defold's generated files.

Run `python3 tools/defold/ktx2/check.py lua5.1` with Pillow installed. After packing, check `data/ktx-index.json` against the exported sheets, static terrain and structures, effects and daylight. On supported hardware verify that ASTC uploads actually occur. Compare with `?ktx2=0` and check PNG fallback on an unsupported device. Record the variant, hardware and texture counters for each capture.

## R4a offline fog and PNG output

In a fresh full checkout with no npm packages installed, run the following from the repository root. Keep the tracked audio manifest and sprite metadata. This check uses the repository's [PNG writer](../../tools/terrain-bake/png.js).

```sh
out=$(mktemp -d)
FOG_MASK_PNG="$out" node tools/defold/fog-mask-test.cjs
test "$(find "$out" -name '*.png' | wc -l)" -eq 21
```

Check the seven fog moments on each map. In a separate checkout with the locked packages installed, run `node tools/defold/test.cjs`. Compare decoded RGBA values for fog, screenshot differences and the transparent 2 × 2 placeholder with the R3 control. Check that screenshot counts, thresholds and bounds match. The screenshot reader and full art export still need the native package. Keep the final KTX2 assembly checks above.

## R4b climate checks

In a disposable checkout, install the locked dependencies in `tools/defold`. Move its `node_modules/@napi-rs` directory outside module resolution for the test, clear `NODE_PATH`, and verify that `require.resolve('@napi-rs/canvas')` fails. Keep Fengari for Lua checks. From `tools/defold` run the following.

```sh
node dust-spec-test.cjs
node pollen-spec-test.cjs
node smoke-test.cjs
```

Compare the recorded positions, counts, layer order and opacity with the same checks on R4a. The tests use the actual climate script. Seasonal image loads remain pending during these synchronous samples. Check the six climate menu fields in the exported world. Restore the packages before running the remaining art checks.

## R4c screenshot pixels

With Node 22 and no packages, run `node tools/defold/screen-pixels-test.cjs`. Compare identical opaque capture pairs on both revisions with `node tools/defold/screen-parity.cjs diff a.png b.png --out mark.png`. Require identical exit status, metrics, bounds and decoded marks. Non-interlaced RGB8 and opaque RGBA8 take the direct path. Retain the locked reader for other formats, embedded ICC profiles and translucent screenshots until premultiplication rounding matches. Browser captures remain with Kit.

## R4d exported frames

Run `node tools/defold/test.cjs` and `node tools/defold/road/field/crew-test.cjs` with locked packages. Check compact sprite frame bounds and alpha, terrain width, crew padding and pose selection against R4c. The tests read PNG samples directly. Production packers still need the native library to produce the sheets.

## R4e breakables atlas

Follow the web assembly through `fieldworks/world.cjs` on Meeting 7. Run the control and candidate `fieldworks/breakable.cjs` on separate copies of that project. Require matching 2048×2048 decoded RGBA, including transparent gutters, and compare PNG sizes. Check contact shadows, mesh damage and reset on Meeting and Bocage. Finish the memory and default checks before the KTX2 steps above. The stamp painter still needs the native package.

## R4f project textures

Run `node tools/defold/project-pixels-test.cjs` and `node tools/defold/live-test.cjs` without npm packages. Compare the emitted flash and blank textures with the decoded R4e control, including edge alpha and orientation. The art packers still require their installed dependencies.

## R4g final texture verification

Run `python3 tools/defold/ktx2/verify.py "$project" --inputs` after terrain, memory and campaign assembly. The verifier checks the cropped sprite grid, preload indices, retained terrain, structures, effects and daylight. Run the normal ASTC pack step on a disposable copy. It now checks the written index, single-level headers, lengths and static fallback copies. Repeat with `python3 tools/defold/ktx2/verify.py "$project"` after packing. The fixtures in `check.py` exercise metadata with synthetic blocks. Only a real encoder run and device tests establish texture quality and successful uploads.

## R4h translucent readback

Repeat the R4c comparison with transparent PNGs including hidden colors at zero alpha. Run `node tools/defold/screen-pixels-test.cjs` without npm packages for the locked reader's 65,536 channel/alpha combinations. Run `node tools/defold/tanks-test.cjs` and `node tools/defold/trucks-test.cjs` with locked packages for the actual atlases. Keep straight PNG bytes for packing. Only historical comparison thresholds need the rounded readback convention. Inputs outside the direct PNG reader's contract still use the legacy loader.

## R4i full-size WebP conversion

Use Python 3 with Pillow and WebP support from the KTX2 toolchain. With a complete R4h Meeting 7 export, run `node tools/defold/webp-sheet-test.cjs "$control"` to compare decoded terrain and air sheets. PNG and WebP use different premultiplication rounding. Compare the full export manifest, sheets, dimensions, all decoded channels and bundled WebP originals. Hosts without Python or Pillow WebP support retain the native loader. A failed decode must fail the build. Cropped animation sheets and the remaining painters still need native dependencies.

## R4j crop bounds

Run `node tools/defold/clip-bounds-test.cjs "$control"` with Python 3 and Pillow WebP enabled against a full R4i export. Check the reported clip/frame counts, centred crop and source texels per cell. Compare every packed sheet, `sheets.json` and `ahead.json` against the same control with the native dependencies installed. Check the Node-only fallback separately. The alpha scan runs one role ahead of the resampler. Retain the current native resampler until filtered colors also match.

## R5a retained terrain checks

The web assembly calls `node tools/defold/fieldworks/defaults-test.cjs "$project"` after installing the memory pass. The test now runs the installed world module with the exported Meeting 7 stamps. Inspect layer order, projected stamp centres, UV orientation, texture reuse and reset. Run `node tools/defold/ground-tiles-test.cjs` for actual request counts and transitions. Before removing any fallback, Kit compares the same fixed camera paths at 1, 8, 16 and 32 pixels per metre with worldMesh enabled and disabled. The offline buffer checks cannot verify final compositing.

## R6a map changes during loading

Run `node tools/defold/ground-tiles-test.cjs` and the paint worker test above on Port and with `SCENARIO=ardennes`. The reset case queues old crop, water and overview replies, switches maps and requests the same keys before delivering them. Check both retained and tiled modes. Only the new map may update texture owners and revision counters. Kit repeats map switches during load with the worker enabled and with `paintWorker=0`.

## R7a direct effects records

Save the R6a control's `tools/defold/fx.js` outside the candidate checkout. Run `FX_CONTROL=/absolute/path/to/control-fx.js node tools/defold/fx-pack-test.cjs` to compare complete serialized frames and isolated smoke records at five scales. Run `node tools/defold/fx-mesh-test.cjs` for the actual Lua mesh output. Kit compares objective rings and smoke over actors at matching moments, including zoom changes. Other paths still use the recorder.

## R7b chart layout

Run `node tools/defold/field-chart-test.cjs` without packages. Save R7a's field-chart.js outside the checkout, then run `CHART_CONTROL=/absolute/path/to/field-chart.js node tools/defold/field-page-test.cjs` with the locked packages. The two map sizes each cover empty and overlapping markers. Require identical chart bytes and selection regions. Verify touch selection after zoom and return to the field menu with Kit. The chart painter remains in use.

### R4k · Daylight

Run `node tools/defold/daylight-test.cjs` without native packages. Compare decoded data/sun.png from a live export to the R7b control. Require all 512 × 512 RGBA pixels including low-alpha edges, all three octave offsets and repeat seams. With the locked packages run `NODE_PATH="$PWD/tools/defold/node_modules" node braid/terrain-atlas-check.cjs` for the retained reference. Kit checks the Defold map and player light at matching ticks, including winter, with compressed textures enabled and disabled.

### R4l · Campaign actor sheets

With Pillow WebP support, run `node tools/defold/half-sheet-test.cjs "$control"` on a complete R4k project. Compare all four sheets including transparent padding and the final incomplete row. Run `node tools/defold/road/field/crew-test.cjs` with and without Python on PATH to exercise both paths. Verify frame selection, orientation and stable pivots in the Defold campaign. The stock actor resampler remains separate.

### R4m · Stock animation sheets

Run `node tools/defold/role-pixels-test.cjs` for fixed crop, pivot and long scanline checks. With the existing Pillow WebP decoder and no native package, pass an R4l live export directory as the first argument for a complete half-size comparison. Repeat with an original-size control and a second argument of `1`. Require all sheet dimensions and decoded channels to match and both manifest files to be identical. Run with Python absent and `EXPECT_NATIVE=1` for the existing Node path. See R4o for quarter-size filtering. Report build time separately from comparison time. Check matched Defold actor captures including transitions and zoom, with both ASTC and fallback.

### R7c · Mission editor terrain updates

Save R4m's mission/paint.js outside the checkout. Run `MISSION_CONTROL=/absolute/path/to/paint.js node tools/defold/mission/terrain-plan-test.cjs` with the locked dependencies. The incremental display after each change must match a fresh control paint, including when moving or deleting a shoreline segment changes the full beach. Unchanged terrain must schedule no tiles. Repeat the editor, visual, worker and orders tests in tools/defold/mission. In the Defold editor compare shoreline edits before and after save and reopen, then play twice with identical input. The existing painter still displays the plan.

### R8a · Native adapter boundary

Run `node tools/defold/live-test.cjs`. In the control checkout save a plain factory with `node -e "process.stdout.write(require('./tools/defold/live.cjs').bundle({scenario:'meeting', seed:7, squads:2, enemySquads:2, perSquad:8}))" > /tmp/control-factory.js`. On the candidate run `node tools/defold/host-split-test.cjs /tmp/control-factory.js`. Compare 120 frames with the standard live overrides. Check that HTML5 battle and campaign outputs have neither native adapter nor bridge reads. Run the worker tests above and the winter variant. The simulated output and release check cannot replace native rendering. Supply the pinned QuickJS tree through `QJS_SRC` for `node tools/defold/canvas-test.cjs` and verify a desktop export with `--quickjs`. Do not remove the native extension or vendor files while desktop still uses them.

### R9a · Generated dependency audit

Run `node braid/renderer-check.cjs --project "$project"` on the assembled live HTML5 project before engine compilation. Repeat with `--desktop` on a QuickJS export. This standalone mode reads the output tree without requiring a Lab checkout. It rejects missing inputs, staged Lab entry points, renderer loaders, foreign hooks, Node imaging imports and native adapters in web-only builds. It lists surviving 2D and recording dependencies by output path. A zero exit with findings is a migration inventory only.

At closeout add `--require-retired` for each output. That mode must fail on the current painters. Also inspect the built packages and locks, run the source inventory, start both clean builds and obtain hardware evidence. Direct text signals cannot prove runtime behavior or inspect compiled binaries.

### R9b · Worker display checks

Save R9a's braid/lab.js outside the checkout. Run `VIEW_CONTROL=/absolute/path/to/control.js node braid/worker-view-check.cjs`. Require both tabs, markup and read state to match for all three scenarios with and without a brief. In a disposable copy without the Lab entry points run the worker-events, sim-worker, strongpoint-courses, opportunity and air-recon checks from braid/. These use the same display helpers as the reference page without slicing its source. Recheck the intact page script order with the renderer check. No change to the Defold runtime, worker protocol or simulation.

### R7d · Portrait pixels

Copy the control tools/defold/field-face.js and field-whiskers.js into a separate directory. Run `node tools/defold/portrait-pixels-test.cjs /path/to/control-directory` and `node tools/defold/field-page-test.cjs`. Require exact pixels at 512, 112 and 320 across originals, roster photos, repeated beard changes and clean resets. Check one scratch surface for full prints and one additional shared surface only for resampling. In the Defold menu edit a saved portrait, switch factions and slots, restore the original and reopen it after deployment. Source extraction, display and thumbnail filtering still use the host.

### R6b · Rain on streets and paving

At the control revision save a factory with `node -e "process.stdout.write(require('./tools/defold/live.cjs').bundle({}, {}, {'normandy-setts':[512,512]}))" > /tmp/rain-control.js`. Run `node tools/defold/rain-rings-test.cjs /tmp/rain-control.js` on the candidate. Compare 18 starts across six maps. In wet urban cases the old art recorder fails when asked for rounded paving. Compare setup with sidewalk art disabled on both sides, then require identical water with all art enabled on the candidate. The live test also exercises the rainy village without any texture metadata. Repeat worker recovery on Port and Ardennes.

In Defold compare rain, storm and clear starts in the village, town, metropolis, Port and Station. Include rapid restarts, rain over rotated streets and the station offset. Check phase, direction, density and dry resets. Record control startup exceptions separately. Offline matching of positions cannot establish visual parity.

### R4n · Truck sheets

In a disposable R6b checkout with locked dependencies, copy the candidate tools/defold/truck-pixels-test.cjs beside the control packer. Run `node tools/defold/truck-pixels-test.cjs "$empty_directory" --save`. From the candidate run the same command without `--save` with Pillow WebP available. Repeat with Python off PATH, using the absolute Node path and `EXPECT_NATIVE=1`. Both runs must preserve all RGBA samples and manifest bytes at 1, 0.5 and 0.25. Run `node tools/defold/trucks-test.cjs` for cutouts, rider frames and Defold playback data. Recheck the final web assembly and texture delivery separately. The locked decoder remains available on hosts without Pillow.

### R5b · Shared static stamps

Run `node tools/defold/fieldworks/stamps-test.cjs` without a drawing host. For a paired comparison save each data/battle.js immediately after fieldworks/world.cjs in the web assembly and pass the two files (control first) to the same command. Require identical opening frames with retained terrain on and off, including both Meeting 7 layouts. Finish assembly with breakable, memory and campaign passes. Inspect mirrored strip joins, cap positions and the custom overlay at the R5a zooms. Preserve the tile fallback until that visual evidence is accepted.

### R6c · Building coverage

For each of Port and Ardennes save the control factory from tools/defold with `SCENARIO=port node -e "const e=require('./export.cjs'),scenario=process.env.SCENARIO; process.stdout.write(require('./live.cjs').bundle({...e.labOptions(),...e.scenarios().get(scenario),scenario,seed:7,destruction:true}))" > /tmp/port.js`, changing both scenario and filename for Ardennes. Run `SCENARIO=port PAINT_CONTROL=/tmp/port.js node paint-worker-test.cjs` on the candidate. Compare page and worker results before and after terrain damage, failure and reset. Run footprint, terrain-atlas, landscape-art and combat-art checks in braid with the locked image dependency. Compare village and terrain captures, then complete the installed web and campaign tests. In Defold exercise roof fades on entry and exit, damaged buildings, rotated houses, urban distance culling and the campaign shore. Do not remove the tile path on the basis of offline results.

### R9c · Isolated reference checks

In a disposable checkout with the locked dependencies, move braid/lab.js and braid/lab.html outside the tree. Run pose-cache, twin-valleys, air-audio and terrain-atlas checks from braid with NODE_PATH pointing at tools/defold/node_modules. Run `node tools/defold/daylight-test.cjs` separately. Restore both entry files for `node braid/renderer-check.cjs --inventory`. Require the scenario option and script order to remain valid. Inspect the remaining camera and combat art reads before retiring the entry files. The six generated 2D consumers still block retirement.

### R6d · District loading

Run `node tools/defold/live-test.cjs` for no-DOM load sequences, duplicate suppression and exported weather. Run the destruction-risks check for sign failure, backoff and recovery. Compare the R9c and candidate factories with identical terrain sheet dimensions in Station, Port, Urban Village, Metropolitan, Urban Town and Meeting. Require identical setup at seed 7 for clear and rain and seed 43 for storm, with city art enabled. In Defold check benches, signs and parked cars after startup and a map switch.

### R6e · Wind sprites

In a disposable R6d checkout, save the generated script immediately after the bundle call in tools/defold/fx-breeze-test.cjs for each SCENARIO of meeting, ardennes, port and urban-village. On the candidate run `SCENARIO=meeting BREEZE_CONTROL=/tmp/meeting.js node tools/defold/fx-breeze-test.cjs`, updating both values for each case. Require matching serialized frames and compare retained sprite and leaf motion to the direct path. Reassemble fieldworks, breakable mesh, memory and campaign. Run the worker test on the installed factory. Inspect M1 canopy alignment, ordinary hedges and winter regional art in Defold, including a reset and the mesh rollback.

### R7e · Effect discs

With the R6e tools/defold/fx.js saved outside the tree, run `FX_CONTROL=/tmp/fx.js node tools/defold/fx-pack-test.cjs` and `node tools/defold/fx-mesh-test.cjs`. Require unchanged packet order, alpha, minimum dust size, ring width and packed geometry. In matched Defold captures inspect dust, smoke and circular flashes at low and high zoom, including transitions across layers and pause.

### R9d · Ground marks

Save a control PNG with `COMBAT_SAMPLE=/tmp/marks-before.png node braid/combat-art-check.cjs` and the locked image dependency on NODE_PATH. In a disposable candidate checkout, remove both Lab entry files and run the same command with a new output filename. Require byte equality. Run render-recovery-test.cjs and live-test.cjs from tools/defold. Compare the ground layer with the optional marks off, on and unspecified, unloaded and loaded artwork, faded marks and paused frames. Require unchanged visibility and timing in Defold.

### R9e · Camera and source boundary

Run `node braid/camera-check.cjs` in a disposable tree without braid/lab.html or braid/lab.js and with the image package on NODE_PATH. Compare CAMERA_SAMPLE PNGs against R9d using the same LIFE_INPUT. Restore the pages, run `node braid/renderer-check.cjs --inventory`, then add a temporary fixture that reads the Lab entry script and require rejection. The migration guard itself reads both pages and checks the camera pass between blur and feedback. Only the two local pages may link the entries in the scanned source set. This guard does not certify removal of runtime drawing hosts.

### R6f · Direct crop masks

Run crops-test.cjs and ground-tiles-test.cjs in tools/defold. Require byte-identical grain, grass and blank pixels, matching bottom-up rows and no late upload after a reset. Run paint-worker-test.cjs separately with SCENARIO set to meeting, port and ardennes for direct and worker replies, including empty fields. In Defold HTML5 compare `cropRuns=1` with `cropRuns=0` in Meeting and Trench at seed 7, including field edges, a ground revision, crop movement on and off, reset, worker and page. Inspect occupied cells, texture orientation, chaff, frame time and upload cost. The default stays on the previous path until device checks.

### R6g · Crop texture lifetime

Run `node tools/defold/ground-tiles-test.cjs` and `node tools/defold/crop-buffer-test.cjs`. Alternate two field maps with different mask sizes. Re-enter the same size, then reset while a mask is in flight. Confirm all stalk, gap and chaff samplers move together and the replaced resources disappear after three ground updates, with no growth over repeated cycles. Check both mask paths. Use `tileRelease=0` only as the no-release diagnostic.

### R8b · Desktop crop replies

Run `node tools/defold/ground-tiles-test.cjs`, `node tools/defold/crop-buffer-test.cjs` and the performance guards. With the pinned QuickJS tree, build the desktop game. Pass `--config=braid.cropRuns=1` and repeat R6f and R6g locally against `--config=braid.cropRuns=0`. Verify header-only replies on empty and populated fields after a normal tile, including a stale reply across reset. Check that tile pixels are never read for row replies and regular tile and waiting replies still work. Hardware validation is required before changing the default.

### R4o · Quarter-size roles

Compare against an R8b live export made with `--sprite-scale 0.25`. Run `node tools/defold/role-pixels-test.cjs /path/to/control 0.25` with Pillow WebP enabled, then repeat with Python absent from PATH and `EXPECT_NATIVE=1`. Check all decoded channels, the four campaign sheets, preload order, dimensions and manifest bytes. Fixed controls cover the two filter precisions and an exact four-to-one reduction. In matched quarter-scale Defold builds inspect idle, moving and prone poses across the first and last frame, zoom and switch roles. Require unchanged registration, edges, texture selection and fallback. Keep the half-size default.

### R4p · Weather textures

Run `node tools/defold/haze-pixels-test.cjs` without the native dependency, then the full effects artwork, render recovery and live comparisons. Compare all decoded channels in data/fx.png to R4o, including the 320 by 160 mist and storm rectangles and the 720 by 720 winter region. In Defold match paused and moving weather, check the wrap seam and bright flash, then inspect damaged scenery in Ardennes. The local reference still draws the same shared cloud samples.

### R4q · Full effects sheet

Run `node tools/defold/fx-pixels-test.cjs` on a Pillow WebP host. Repeat with Python removed from PATH and `EXPECT_NATIVE=1`. Require the complete R4p decoded hash, including winter damage, the white sample, transparent gutters and the 96 and 144 pixel cells. Run grenade-art-test.cjs and the live export. Compare fixed Defold captures of each region at low and high zoom, plus the alpha fringe over light and dark ground. If the artwork changes intentionally, compare matching old and new packers on those sources before replacing the control.

### R5c · Retained fieldworks output

From tools/defold run `node fieldworks/build.cjs /tmp/works --overlay` at R4q. At the candidate run the same command with another output directory and compare all standalone files, decoding works.png before comparison. Then run `node fieldworks/build.cjs /tmp/retained --overlay --retained-only` without native drawing on a Pillow WebP host. Run `node fieldworks/atlas-test.cjs /tmp/retained /tmp/works`. Repeat on the Node fallback host. Use the seven retained files with install.cjs in a fresh live export. Compare the installed Meeting 7 overlay, including low zoom, the campsite, every junction, mirrored sections and contact shadows. Compare the original workflow with the opt-in output and retain the standalone reference checks.

### R7f · Direct effects quads

Run `node tools/defold/fx-quad-test.cjs` with FX_CONTROL set to a saved R5c fx.js, then run fx-pack-test.cjs, fx-mesh-test.cjs and grenade-art-test.cjs. Check all 240 frames with both packet layouts. In paired Defold captures compare first and last site cells, debris at an oblique angle, burst progression and fading at two zoom levels. Require unchanged layer order, placement, tint and UV edges. Other effects still use recording.

### R7g · Damage layers

Run `node tools/defold/fx-wreckage-test.cjs` with FX_CONTROL set to R7f fx.js. Check the complete ground and air layers at low zoom and the threshold of three pixels per metre, both layouts, clear skies, rain and a winter storm, including hidden bursts. Run the pack and mesh checks. Compare the same broken scenery in Defold at impact, during the plume and after nine seconds. Verify stationary scars, winter grade, spark suppression in rain and the player visibility boundary.

### R6h · Map resets during PNG encoding

Run `node tools/defold/paint-worker-test.cjs` on Port and with SCENARIO=ardennes. Check normal page mode, worker recovery, unavailable worker APIs and a denied worker constructor. Leave one image ready and one encoding across a reset. Neither may leave a live blob URL. Compare the same tile, roof, crop and water pictures before and after damage. In Defold repeat with paintWorker=0, defaults and webBlob=0. Change maps during startup and zoom while tiles are arriving. Inspect outstanding URLs, worker count, texture memory and old tiles after reset. Do not count URLs owned by unrelated page elements.

### R7h · Marker overlays

Run `node tools/defold/fx-overlay-test.cjs` with FX_CONTROL pointing to R7g fx.js. Check the 384 complete overlay pairs, both pack settings, player and map, with gore on and off. Run the pack and mesh checks. In matched Defold views follow a moving marker through to its stationary frame, watching for drifting shadows, incorrect color, misplaced rings, lingering smoke and visibility changes. Verify the original fallback circles when the detailed art path is absent.

### R7i · Campaign scene timing

Run `node tools/defold/field-page-test.cjs` and `node tools/defold/road/rules-test.cjs`. In the Defold title menu watch each of the six openings and endings. Check the caption changes at 4.35 and 3.5 seconds respectively. Toggle reduced motion during the first flash. The moving layers should clear, the title and images should return to normal opacity and the clock should continue. Toggle back, pause and resume, skip to deployment, then return to Quick Play. Compare with the control using unchanged motion preferences. Retain the existing overlay display pending engine migration.

### R9f · Check both lazy menu entries

Run `node braid/renderer-check.cjs --project "$project"` after the final live export. On a disposable copy move the linked road bundle out of the project. Require rejection. Restore it, change one byte and require rejection again. The original must pass inventory and report remaining drawing dependencies. Keep the strict retirement gate red while they are present. No extra visual run is needed for this audit change.

### R5d · Contact polygons

Build the live Meeting seed 7 project through fieldworks/breakable.cjs. Check wall splits, house breach, collapse and reset in the contact suite. In Defold compare contactShadows=1 and 0, then turn off breakableMesh. Inspect the direction and thickness of each shadow as the light and view change. Leave all rollback paths available.

### R5e · Retained stamps

Build Meeting seed 7 through the installed fieldworks and road checks on both heads. Compare breakables.png byte for byte. Verify transparent gutters, low rubble and both standing and collapsed obstacles. In Defold inspect them with contact shadows enabled and disabled. The tiled fallback must still work.

### R7j · Moving marker geometry

Run the grenade-art, fx-pack and fx-mesh tests in tools/defold. In a matched Defold replay compare the projected sprites, ground indicators, shadows and smoke, including the transition to stationary artwork. Toggle grenadeArt=0 for the simple markers. Preserve visibility, scale limits and packed geometry.

### R7k · Mission viewport recovery

Run mission/editor-test.cjs, visual-test.cjs, orders-test.cjs and terrain-plan-test.cjs under tools/defold. In a matched Defold Mission Builder session zoom a starter, toggle the grid, hide the iframe during resize and send zoom while hidden. Reopen, verify markers and ruler, edit a road, undo, save, export, import, play and return. Check that a gesture interrupted by hiding the map never commits a partial edit.

### R7l · Lighthouse

Run node tools/defold/player-feedback-test.cjs. Require exactly 24 retained triangles and match all visible corners and colours against the moving reference at 40 times. In Defold Quick Play choose Port at night, dusk and noon. Compare reduced motion and beamTurn=0. Verify the tower origin stays fixed during zoom.

### R6i · Staggered terrain replies

Run `node tools/defold/ground-tiles-test.cjs` and `GROUND_CONTROL=/path/to/previous/ground.lua node tools/defold/paint-worker-test.cjs` with `SCENARIO=port` and `SCENARIO=ardennes`. Match initial and changed textures, sheets and crop rows. Compare overview completions separately from load-dependent request counts. Check both mesh and tiled overviews after reset.

### R8c · Desktop terrain ownership

Run `node tools/defold/live-test.cjs`. Check that a load callback can request a new sheet, earlier requests finish first and a failed bridge output releases its pixels. Verify a cold desktop battle and a campaign restart with the pinned engine before accepting. Do not remove the native sources yet.

### R7m · Bird geometry

Run `node tools/defold/fx-birds-test.cjs` with optional `FX_CONTROL` and `TRACES_CONTROL` paths to the previous fx.js and field-traces.js. Run the pack and traces comparisons for Meeting and Ardennes. Check the three px/m cutoff, observer changes, pause, fade and reduced motion. Preserve drawing order before sky effects.

### R9g · Generated project wiring

Run `node braid/renderer-check.cjs --project "$project"` on the assembled project. In a disposable copy change the HTML5 shell, collection, render setup or either resource root in game.project. Each change must fail. Remove fx/braid.render_script and require rejection too. The normal audit still lists active painters. Require separate compiled and device checks.

### R6j · Worker handoff failures

Run `node tools/defold/paint-handoff-test.cjs` and `node tools/defold/paint-worker-test.cjs` for Port and with `SCENARIO=ardennes`. Verify startup fallback, exactly one replay for each terrain edit, one retry per outstanding ID, no stale URLs on reset and equal final pictures with and without the worker.

### R4r · Formation sheets without drawing

Run `node tools/defold/test.cjs` and `node tools/defold/role-pixels-test.cjs`. Compare `--clips all --pixels 1024` both with and without `--compact` using fresh non-live output directories against the preceding export. Require identical decoded sheets, clips.json, per-clip resources and frame edges at all supported divisors. Python with Pillow can decode the grids without the native module. The comparison terrain still needs its painter.

### R5f · Retained atlas transfer

Generate the fieldworks project and run `node tools/defold/fieldworks/breakable.cjs "$project"` on a fresh world installation. Compare breakables.png to the preceding atlas including all transparent padding. Keep the bounds, overlap, nonempty and final decoded round-trip checks. Terrain drawing still uses the reference painter.

### R4s · Role and crew decoder parity

Compare against full live control exports using `node tools/defold/role-pixels-test.cjs CONTROL SCALE` for 0.25, 0.5 and 1. Repeat with `EXPECT_NATIVE=1` on a host without Pillow. Run `node tools/defold/road/field/crew-test.cjs`. Check all four crew sheets and the actor pivots in campaign and ordinary play. A fallback decode must not premultiply stored pixels again.

### R6k · Sheet replacement on HTML5

Run `node tools/defold/web-image-test.cjs`, `node tools/defold/render-recovery-test.cjs` and both paint-worker scenarios. Reverse two decode completions, induce a failed draw and replace a sheet inside its load callback. Require only the current sheet to publish and verify the page load count returns to zero after every load or error.

### R4t · Shared sheet conversion

Run `node tools/defold/webp-sheet-test.cjs CONTROL` with a complete control export. Repeat with `EXPECT_NATIVE=1` on Node-only hosts. Run `node tools/defold/truck-pixels-test.cjs CONTROL_DIR` using the three saved truck controls. Require identical decoded output and manifests. Verify that a missing Python decoder keeps working through the existing fallback.

### R7n · One portrait work surface

Run `node tools/defold/field-page-test.cjs` and `node tools/defold/portrait-pixels-test.cjs CONTROL` with the preceding field-face.js and field-whiskers.js in CONTROL. Match every pixel at 512, 112 and 320, including repeated size changes, delayed display reads and persisted gallery choices. Check browser self-copy behavior before acceptance.

### R4u · Final KTX2 metadata and recovery

Run `python3 tools/defold/ktx2/check.py lua5.1` and verify final packed output against its PNG inputs. On a disposable local Defold build test missing or broken ktx-index.json and an incorrectly oriented container. Require PNG fallback and intact dimensions. On a valid build check real ASTC uploads, then `ktx2=0` and unsupported hardware. Metadata fixtures do not demonstrate compressed image fidelity.

### R6l · Recover a failed terrain encode

Run `node tools/defold/paint-handoff-test.cjs` and `node tools/defold/render-recovery-test.cjs`. Fail the middle URL of three ready layers and reject a worker encode separately. Require one reply per ID, release each successful URL once and compare the retry with the same page using `webBlob=0`.

### R8d · Replace a pending desktop sheet

Run `node tools/defold/live-test.cjs` and exercise desktop sheet reassignment before delivery, before a deferred callback and inside a load callback. Only the last sheet may signal completion. Ensure a switch to a game-owned sprite releases the previous surface reference and pending demand.

### R7o · Mission meadow pixels

Run the five mission tests (terrain-plan, editor, visual, orders and worker). Compare seed 7 and 107 at 192, 640, 1024 and 1536 px, edit the shoreline, reseed and reopen. Require exact RGBA, unchanged orders and save data and no reuse of a thumbnail as the large ground.

### R9h · Trace the generated view

Run `node braid/renderer-check.cjs --project "$out"` on a live project. In separate disposable copies disconnect each view, HUD and render script link or remove hud.gui_script. Require rejection, then confirm the original reports every surviving renderer dependency.

### R6m · Pack web water levels

Run `node tools/defold/render-recovery-test.cjs` and the Port and Ardennes paint-worker tests. Compare all ten levels from both 256 and 512 px sources. Inspect water edges, foam and small-scale shimmer on page and worker after map resets.

### R4v · Check retained texture slots

Run `python3 tools/defold/ktx2/check.py lua5.1` and verify.py with --inputs on the fully assembled project. Reverse the two textures in a disposable soil.mesh. Packing must fail before modifying the meshes. After a normal pack run verify.py again without --inputs and compare both ASTC and forced PNG on hardware.

### R6n · Scenery sheet recovery

Run `node tools/defold/render-recovery-test.cjs`. Fail the first scenery sheet load, then both attempts. Require a normal-sized sheet after one failure, no upload after two and a new attempt after a battle change. Check both page and worker.

### R4w · Standalone effects atlas checks

Run `node tools/defold/fx-pixels-test.cjs` with Pillow WebP available and native Canvas blocked. Repeat with Python off PATH and `EXPECT_NATIVE=1` with the locked dependencies installed. Require the full sheet digest and all four cell, gutter and shadow checks on both paths. Run `node tools/defold/grenade-art-test.cjs` with the reference dependencies restored for its independent transform and exported battle checks.

### R7p · Installed mission comparison

After the campaign installation step in both trusted local web projects, run `node tools/defold/mission/project-test.cjs "$control" "$candidate"` from the checkout with the locked Defold dependencies installed. Pass the project roots, not the HTML5 release folders. Use the same simulation and settings. Record both commits. All three starter maps and a hand-edited map must survive save, reopen and transfer. Compare both sides through the first twelve player ticks. This Node fixture uses a simulated document and storage. Keep the separate device checks and the full orders exercise.
