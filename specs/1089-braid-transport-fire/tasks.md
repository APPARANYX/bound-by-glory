1. Check the transport simulation and the shared estimator with `check.cjs`.
2. Compare the opt-in Lab fixture against the base using `BASE_BRAID_ROOT` and `ground-check.cjs`.
3. Verify both stereo sequences with `sound-check.cjs` and the jump, steering, landing and replay controls with `cue-check.cjs`.
4. Verify the offline build and live atlas pivots with `sprite-check.cjs`. Keep native campaign integration outside this change.
