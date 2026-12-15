# BRAID sprite baker: Phase 1 research

Branch `experiment/braid-sprite-baker`, assigned by Ivan via Kit on #905 (7718326341). Tools and presentation only. This branch is never merged to `main` and doesn't change any BRAID runtime or AI file. `braid/sprites.js` stays the fallback renderer.

Ivan's full 19:09 EST spec hasn't reached this thread yet. Anything below that depends on it is marked **open**, and I haven't guessed those values.

## What's fixed by the summary

- A true 90° top-down orthographic camera, with no perspective and no tilt.
- The proof of concept is the US paratrooper carrying the M1 Garand. Mass production waits until Phases 1–3 are approved.
- Locomotion is sampled deterministically at 24 frames per cycle and played by distance travelled, never by wall time. That matches `braid/sprites.js`, so a blocked man can't skate.
- A manifest describes every baked sheet.
- Output lives under `tools/sprite-baker/`.

## What the repo already has

| What                  | Where                                                                                                                                | Use for the baker                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rigged soldier models | `Assets/soldiers/*.fbx`. `us-paratrooper.fbx` is the battle's default US model (`battle/modules/53-fbx-soldier-backend.js:61`).      | Source mesh. It has 66 bones and is about 100 units tall as imported.                                                                                                        |
| Weapons               | `Assets/weapons/m1-garand.fbx` (prepared by `tools/prepare-weapon-model.py`, barrel along +Z)                                        | Source weapon.                                                                                                                                                               |
| Clip library          | `Assets/animations/*.fbx` (Mixamo rifle set), plus `prepared-clips.bin`                                                              | Animation source.                                                                                                                                                            |
| Clip table            | `battle/modules/53-fbx-clip-table.js` (`BattleFbxClips`)                                                                             | Names the clips the game plays: idle, aim, crouch, prone, prone forward and back, fire, reload, and 8-way walk, run, sprint and crouch families.                             |
| Grip calibration      | `battle/modules/52-fbx-weapon-calibration.js` (`WEAPON_POINTS['m1-garand.fbx']`, per-model overrides, Motion Lab sidecars)           | Puts the Garand in the hands exactly as the game does.                                                                                                                       |
| Retarget and pose     | `52-fbx-model-retarget.js`, `52-fbx-render-pose.js`, `53-fbx-soldier-backend.js` (`BattleFbxSoldier.modelClip`, `.grips`, `.speeds`) | Clip retargeting and the per-clip ground speed needed for distance-driven playback.                                                                                          |
| Motion Lab            | `labs/fbx-animation-lab.html`                                                                                                        | It already imports with Babylon 9.27.1 and normalises the model to 1.80 m. Its notes say calibration is only valid if import goes through the same FBX loader as the battle. |
| Fallback renderer     | `braid/sprites.js`                                                                                                                   | Procedural canvas figures, cached 24-pose cycles driven by distance. It has to keep working when baked sheets are missing.                                                   |

## Renderer choice

**Blender isn't available in this sandbox.** There's no `blender` binary and no `bpy` module. `tools/blender-presets/` and the `*.py` model scripts assume a desktop Blender.

**Proposal: bake in headless Chromium using the battle's own Babylon 9.27.1 and FBX loader.**

- **Consistency with the game.** Sprites are posed by the same import, retarget and grip code the 3D battle uses. A Blender bake would need the calibration ported, and a second importer could pose the hands differently.
- **Runs anywhere.** It needs Node, Playwright and Chromium, with no GPU, because SwiftShader provides WebGL2. That also means it can run in CI if wanted.
- **Determinism.** The spike's PNG is byte-identical across two runs (below). A fixed frame step, fixed lights and SwiftShader should keep it that way. Phase 2 checks this on full sheets.

**The cost** is that we give up Blender's offline lighting (Cycles/Eevee) for Babylon's real-time lighting. Whether the sprites look "cinematic" enough comes down to the approval criteria in the full spec, which is **open**. If Ivan wants Blender-quality lighting, the fallback is a Blender script run on a desktop. It would bake from the same manifest and skip calibration reuse.

## Spike result (Phase 1 evidence)

`tools/sprite-baker/spike/` holds one top-down orthographic render. Run it with:

```
PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node tools/sprite-baker/spike/run.mjs
```

What it showed:

- Babylon 9.27.1 runs on WebGL2 in headless Chromium, on SwiftShader (Vulkan).
- `us-paratrooper.fbx` imports with 1 mesh and 1 skeleton (66 bones). `m1-garand.fbx` imports as 1 mesh.
- The 256×256 PNG is byte-identical across two runs.
- In this sandbox Chromium needs `--single-process --no-zygote`. Without them the renderer process never starts and navigation times out. Files are served by request interception, because no local server is reachable.
- `first-render-tpose.png` is deliberately unposed. It shows the bind T-pose from straight above. The Garand isn't attached or scaled yet, so it fills the frame as the grey shape. Posing, attaching the weapon and framing are all Phase 2 work.

## Phase 2 harness plan (proposal)

1. **Page:** load Babylon, the loaders, `53-fbx-clip-table.js`, the calibration module and the retarget modules from `battle/modules/`. They're read-only, and nothing there gets copied or edited. Normalise the model to 1.80 m as the Motion Lab does, and seat the Garand with the battle's grip and fore-end points.
2. **Camera:** orthographic, looking straight down (−Y), with a fixed world-units-per-pixel scale so every sheet shares one scale. Lighting is a fixed sun and sky, with a transparent background.
3. **Sampling:** for each clip and each heading, step the clip to frame k/24 of its cycle (k = 0..23). The clip time comes from cycle phase, never wall time. The manifest records each clip's ground speed (`BattleFbxSoldier.speeds`), so the runtime advances phase by distance ÷ stride length.
4. **Output:** a PNG sheet for each clip and heading set, plus `manifest.json` (fields **open**: see below) and a contact sheet for review.
5. **Checks:** a byte-identical rebake; a check that the Garand stays in the hands (grip-point distance to the hand bone); and a check that the fallback renderer is still used when a sheet is missing.

Phase 3 is POC contact sheets for the paratrooper with Garand, for Ivan's approval. No battle wiring happens before that approval.

## Sync pass (Ivan, #905 7718785882)

When the production soldier models, textures, animations or calibration change, one command brings the sprites back in line:

```
node tools/sprite-baker/sync.mjs [--dry-run]
```

1. **Detect.** The manifest stores, for every baked sheet, the git blob hash of each source it was baked from, plus the commit it was baked at. The sources are:
   - the model FBX and its textures;
   - each clip FBX, or its entry in `prepared-clips.bin`;
   - the weapon FBX;
   - the calibration inputs (`52-fbx-weapon-calibration.js` and any `Assets/soldiers/<model>.json` sidecar);
   - the retarget and pose modules;
   - the baker's own code and settings (camera, lights, scale).

   `sync` rehashes those files and lists every sheet with at least one changed input, along with which input changed.

2. **Rebake only those sheets.** Untouched sheets are kept byte for byte. A change to the baker's own code or settings invalidates everything, and `sync` says so before baking.
3. **Regenerate the manifest** with the new hashes and the new commit. The commit and hashes are recorded, never the time, so two runs on the same tree give an identical manifest.
4. **Contact-sheet diff for Ivan.** For each rebaked sheet the diff shows old and new side by side with a per-frame pixel-difference overlay. It also lists sheets whose bytes didn't change even though an input did, for example a texture edit that isn't visible from above. Nothing is promoted to the files the battle loads until Ivan approves the diff.

`--dry-run` stops after step 1. Because a rebake of unchanged inputs is byte-identical, which was already shown for the spike, the pixel diff is a true change signal and not render noise.

## Open: needs Ivan's full spec

- Manifest fields.
- Heading count. The clip table has 8-way families; does the sheet need 8, 16 or 32 headings?
- Which clips are in the POC set.
- Target pixel size per frame, and the world-to-pixel scale.
- The source models, if they aren't `us-paratrooper.fbx` and `m1-garand.fbx`.
- Phase 3 approval criteria.
- Whether the "cinematic" look needs Blender-grade lighting. That decides whether the Chromium bake is enough.

## Phase 2 progress log

- **2026-12-15, `spike/pose.html` (work in progress, not working yet).** It imports `Rifle Walk Forward - Walk Forward.fbx` onto the paratrooper with Babylon's own `ImportAnimationsAsync`, the way the Motion Lab does, and steps frames by phase.
  - **37 of the clip's 91 tracks find no target.** They are the leg chains, which the FBX loader routes through `__fbx_inheritScale` helper nodes. So a plain name-matched import doesn't animate the legs.
  - **The render is still blank once the real root (`__fbx_root__`) is scaled to 1.80 m.** Framing and culling still need fixing.
  - **Decision for the next step:** drive the pose through the battle's own clip pipeline (`52-fbx-clip-converter.js` `convertClip`, `sourceRig`, `52-fbx-model-retarget.js`) instead of the raw import. That's what the 3D battle plays, so the sprites match it. The raw import was only a shortcut.
- **2026-12-15, `spike/walk.html`: posing works through the battle's own backend.**
  - **Setup:** the page loads `battle/core-runtime.js`, `battle/soldier.js` and every `battle/modules/5[23]-fbx-*.js` module, read-only and unedited. `BattleFbxSoldier.load(scene)` loads 118 clips onto the 66-bone rig in about 2.3 s. `BattleSoldierModel.createSoldier(scene, 'us', 'rifleman')` gives the paratrooper.
  - **Driving the clip:** the soldier is moved forward at the clip's own ground speed, which is 1.53 m/s for `walk0`. Each frame calls `animationBinding.update(soldier, state, duration/N)`, exactly as the battle drives him. Frames come after a warm-up of 3 cycles.
  - **Output:** top-down orthographic on the left, side view on the right (`ref/walk0-f2of8-top-side.png`).
  - **Correction to `7867a1e4`:** that commit message calls the frames deterministic, but they weren't. `52-fbx-animation-state.js` and `soldier.js` call `Math.random`. The page now seeds `Math.random` and stubs `performance.now` before any script loads. Since then, 8 of 8 frames are byte-identical across two runs.
  - **Next:** the Garand isn't equipped yet (`soldier.weapon` is unset), and he needs to face each heading. Pixel scale and heading count are still open, waiting on the spec.
- **2026-12-15, rifleman library (Ivan approved the POC, #905 7733838293).**
  - **`library.js`** has 65 clips per faction. The 6 approved POC clips stay on the state-machine path, and re-baking them with the library code gives byte-identical sheets. Most other clips are set straight on his lower layer at each frame's phase. Deaths and the fallen freeze use a 4.8 m frame at the same px per metre.
  - **Follow framing.** A clip whose hips travel more than 0.8 m from the root (most deaths, flee-enter, flinch) is framed on the hips. The manifest then records `rootMasterPx` per frame, so the runtime can still place the man's ground point. deathRunning carries him about 3.6 m forward. That's the clip's own motion.
  - **Bake.** Both factions: US paratrooper with the Garand, German paratrooper with the Kar98k. That's 130 sheets in about 9 minutes with 6 workers. All 130 have 24 of 24 unique frames, and there are 0 failures.
  - **`sync.mjs`.** It rehashes each sheet's recorded inputs. With nothing changed it reports 0 of 130. With the Kar98k marked changed it selects the 65 German sheets, and with one clip file marked changed it selects 2. It rebakes only those sheets and writes `sync-report.html`, showing old, new and changed pixels. The diff path was checked by swapping in a wrong old sheet.
  - **`export.mjs`.** It writes the 256-class WebP sheets and `atlas.json` for BRAID: 130 sheets, 8.6 MB. Two runs give byte-identical output.
