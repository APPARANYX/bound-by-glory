# Braid vendor files (?webgl=1 only)

Loaded only when the lab runs with `?webgl=1` (gl-layer.js). Nothing else in Braid uses them.

- `pixi-braid.min.js`: PixiJS 8.23.0 (MIT, `PIXI-LICENSE`) with its KTX2 loader and advanced blend modes, one IIFE exposing `window.PIXI`.
  Rebuild: `npm i pixi.js@8.23.0 esbuild`, then
  `npx esbuild braid/tools/pixi-entry.mjs --bundle --minify --format=iife --global-name=PIXI --outfile=braid/vendor/pixi-braid.min.js`.
- `ktx/libktx.js`, `ktx/libktx.wasm`: the KTX-Software transcoder Pixi's KTX2 loader runs in a worker
  (Apache-2.0, Khronos Group), copied from `node_modules/pixi.js/transcoders/ktx/`. About 370 KB gzipped.

The baked men's `.ktx2` sheets (and the half-size phone set, `.m.ktx2`) beside their `.webp` sheets come from `braid/tools/ktx2-encode.sh`.
