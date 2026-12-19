# Rendering plan
Stack one independently reversible Lab preview on #1042 at 4ca77c1. Keep the Lab as sole owner of draw order. Reconcile contiguous sprite runs by phase and actor ID. Flush at transitions to vector work or scene reads. Trim hidden sprites. Keep dynamic paths and HUD in the compatibility context. Replace additive blur taps and nested circular clips with textured quads using the vendored Pixi WebGL backend. Compare with webglRetained=0 and roll back with webgl=0.

Constitution review and analysis — no simulation changes or concurrent writers. Main risk is memory on touch devices. Track texture counts and validate on hardware before enabling. No unresolved scope conflicts.
