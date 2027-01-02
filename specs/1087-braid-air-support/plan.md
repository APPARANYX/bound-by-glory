# Implementation Plan: BRAID Air Support
Base `e78fe5dd258c94f2cc72c73ea9d374abb9a5cf4c`. Follow AGENTS.md, working rules, constitution, Spec Kit and handoffs. Ivan approved A1–A4 availability by default in the experimental build on 2026-12-28.

## Technical context and verified seams
- Shared authoritative simulation in braid/world.js; current artillery uses installBarrage/requestBarrage, shellBurst/burstMen, terrain.impact and separate RNG. Existing reinforcement arrive()/reinforceStep() use rt.spawn, spawnMen, freeNear, squad pool and normal tactical registration.
- Macro force logic in braid/tactics/force/tactics.js: recoverySupport(c,P) consumes reported contacts, ledger.barrage, requestBarrage acknowledgement and afterBarrage reports. Extend a scoped adapter with a distinct support request, not a new soldier-order path. #1238 owns concurrent G4b changes: do not edit its branch or restack its force changes without coordination.
- tools/defold/battle.js serializes shared simulation; presentation export via tools/defold/export.cjs, project.cjs and Defold FX/actors layers. Lab/world parity must share events rather than simulate aircraft twice.
- Existing soldier FBX `Assets/soldiers/{us,ge}-paratrooper.fbx` is actual model source; baker uses overhead orthographic camera. Sprite art can be stored under braid/sprites/air with a named manifest; runtime pack format chosen after budget check.

## Slice order (one draft PR per slice)
A1 — original aircraft/airborne/VFX art and manifest plus presentation-only preview/asset and payload verification. No simulation change.
A2 — world mission lifecycle and bomb effects, finite support resource, flag/reset and one-shot impact proof; reuse existing blast/terrain owner. Wire Defold and Lab from immutable snapshots.
A3 — airborne resource/arrival, animation timeline, legal touchdown and ordinary squad registration. Reserve and landing ledgers tested; no airborne ground actor.
A4 — strafing support action, visuals and existing combat resolver; independent from bombing and airborne drops.
A5 — report-bound Macro requests, budget/availability adapter, acknowledgment and post-mission report behavior. Coordinate with #1238; no second live force arbiter. Verify default-on HQ requests in both playable clients and preserve the previous behavior with airGeneral=0.
A6 — convergence: Kit physical gates and performance/payload; no enablement or merge without separate approval.

## Constitution check
I/II: exact-head offline tests plus off-state comparison with immutable control.
III: Macro requests; World alone executes and funds; soldier Micro owns only grounded actors. No duplicate timer or damage loop.
IV: no enemy truth in general inputs; presentation only consumes snapshots; no combat RNG used for rendering.
V–VII: defer browser/benchmarks to Kit. No frozen/held-out testing. Quantify payload and frame costs.
VIII–X: dedicated branch each slice, ownership coordination in #905/#1238 and exact-head handoffs. Gate each slice; flags and traceability maintained.

## Performance design
Keep aircraft persistent presentation pool bounded by mission budget; use atlas/coarse animation, alpha only canopy, reuse distant sprites; capped dust/debris and short-lived effect events; persistent crater via existing field mark path. No per-plane or per-jumper all-world scans per render. Measure assets, snapshot bytes, texture memory, script and p99 frame cost for each stage.
