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
