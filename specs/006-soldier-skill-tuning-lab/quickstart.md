# Quickstart: Soldier Skill Tuning Lab

## Prerequisites

- Exact implementation head and its preview.
- `?skillsLab=1&labMode=soldier` for the UI; add `&agentBridge=1` for agent checks.
- Default URLs remain valid for existing probes.

## 1. Fast tune/reset loop

1. Open single-soldier mode with the nearby-wall default and note the effective configuration.
2. Set take-cover range to 120 m and apply/reset.
3. Confirm no page navigation and that the tunables remain visible.
4. Run 10 simulated seconds, reset, and replay the same 10 seconds.
5. Compare exported timelines and effective configurations; they must match.

Expected: the default 26 m range refuses a 100 m cover; the 120 m override considers it and reports any remaining native refusal.

## 2. Skill drill matrix

Run each manifest skill with its native stimulus. Verify trigger/refusal/effect evidence, class restrictions and owner-specific deadlines. Confirm no direct fixture state writes and no runtime errors.

## 3. Layout editing

1. Reset the drill and confirm the blue start marker is visible under the soldier.
2. Drag the marker to a new point; the soldier respawns there and `effectiveConfig.drill.soldierStart` records it.
3. Select `+ Wall` and `+ Hedge`; confirm the default wall remains, both features appear in the list, and they are physical cover.
4. Remove one feature and confirm it disappears from the scene and the exported feature list.
5. Reset and replay the same seed/layout; timelines must match.
6. Advance time and confirm the start marker can no longer be dragged until reset.

Expected: invalid coordinates/dimensions are rejected without changing geometry, and `?skillLabTuning=0` hides layout controls and disables layout mutation methods.

## 4. Agent loop

1. Connect the local bridge/MCP to the isolated lab.
2. Call `skillsLabConfigure` for a 100 m cover drill.
3. Call `skillsLabSetTunables` with take-cover range 120 m.
4. Call `skillsLabReset`, advance, and read `skillsLabSnapshot`.
5. Submit an unknown key and an out-of-range patch; both must fail without mutation.

## 5. Offline checks

```bash
node tools/ai-sim-harness/soldier-skills-lab-check.js
node tools/ai-sim-harness/soldier-skill-tuning-check.js
node tools/ai-sim-harness/agent-bridge-check.js
python3 scripts/check_agent_docs.py
```

Expected: default equivalence, reset equality, tuning validation, owner adapters, natural stimuli and agent allowlist checks pass. Any production benchmark requirement is recorded separately if defaults change.