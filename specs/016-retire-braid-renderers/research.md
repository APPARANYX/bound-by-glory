# Baseline findings

Reviewed [the BRAID source](https://github.com/APPARANYX/bound-by-glory/tree/1e0b5b7664f1d2d8b205209f5bf3f23e323af7b5) before changing the build.

- [#1301](https://github.com/APPARANYX/bound-by-glory/pull/1301) retired Lab payloads and links in BRAID. [#1302](https://github.com/APPARANYX/bound-by-glory/pull/1302) covered main. Keep the separate Defold workflow. Repeating the cleanup would add deployment risk without reducing a dependency.
- The Defold package and factory omit the PixiJS library. Shared atlas, terrain, climate and combat art still refer to the host's BraidGL name. A private factory scope can close this gap before removing the legacy path.
- The local Lab dynamically loads PixiJS on supported devices. Deleting only its vendor directory would break the loader and two offline checks. Retire them together, preserve roof release evidence and keep the reference view usable. Defold uses its own ASTC packer.
- Export and live assembly read lab.js for settings, scenario definitions, daylight, memory and feedback. Deleting the page source first would break exports.
- Current Canvas users include offline packs and tests, the native extension, the game worker and page fallback, recording contexts, editor overlays and menus. Searching only for getContext misses the recorder. Retained meshes already cover some scenery. Inspect the remaining paths before replacing them.
