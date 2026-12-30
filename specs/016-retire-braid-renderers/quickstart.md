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
