# System audit — leaner runtime, fewer dead ends (2026-12-10)

Scope: `APPARANYX/bound-by-glory` at `046a10f9` (`main`), audited top-down as a system: repository
layout → runtime entry points → module loading → configuration contract → backend → tooling → docs.
The deliverable is this report plus the behavior-preserving cleanup on
`chore/system-audit-lean-20261210`. Per the request: **draft PR, no merge, no CI run, no test suite**.

## Baseline

| Surface | Size at audit |
| --- | --- |
| Tracked files | 1303 (1284 after this change) |
| Battle runtime | 138 `battle/modules/*.js` + 30 `battle/*.js` / HTML entry points |
| Tooling | 251 `scripts/` files, 332 `tools/` files (313 after this change), 48 workflows |
| Backend | 10 root PHP entry points, `runtime-contract.php` |
| Repository weight | 177 MB, of which `Assets/` is 163 MB (out of scope: no asset changes) |

The codebase is not generally messy: it has zero `TODO`/`FIXME`/`HACK` markers, no `debugger`
statements, no broken Markdown links, no workflow command that points at a missing file, and only two
`console.log` calls in the battle runtime (both in single-purpose lab/core files). The problems are
concentrated in **stale ownership metadata**, **dead code left by completed Phase E slices**, and
**opt-in tooling that is still downloaded by ordinary battles**.

## Findings and changes

### 1. Dead runtime code removed

| File | Dead code | Evidence |
| --- | --- | --- |
| `battle/engagement.js` | `resetPersonalCoverSearch` | No reference anywhere; `beginPersonalCoverSearch` and `resetSearch` remain the live paths. |
| `battle/modules/99-session-diagnostics-export.js` | `policySnapshot` | No reference; the full snapshot already reads `BattleAIPolicy.get()` inline. |
| `battle/modules/16-squad-plan-stability.js` | `EMERGENCY` constant | Defined, never read. |

Evidence method: token-level reference scan across runtime, harness, scripts and HTML, with comments
stripped, then manual context review. Named callbacks used as observable callbacks
(`persistentFollowCamera`, `damageRangePresentation`) were correctly left in place.

### 2. Two stashed graph panels still load in every ordinary battle (follow-up ready)

`runtime-contract.php` marks six AI graph modules as opt-in, but two more modules have the identical
hard gate (`!root.BattleAIGraphEditor` → immediate return): `30-macro-command-control.js` and
`35-ai-command-hierarchy.js`. While `BattleAIPolicy.stashed` is true, module 30 never defines
`BattleAIGraphEditor`, so both files are guaranteed inert in an ordinary battle; they are pure
network/parse cost.

This slice **does not change the runtime split**: `module-profiles.md` requires same-page browser
parity for every further exclusion, and this audit ran no CI/browser tests. The verified follow-up is
ready to apply in a tested slice: add both files to the `graph` optional group and to the graph array
in `module-load-profile-check.js`. Static evidence: a VM load with a browser-like `document` and no
graph gate leaves both globals undefined; with the gate, both initialize. `?editor=ai` and
`?devModules=1` would load exactly the same set as today.

### 3. Module-profile documentation had drifted from the contract

`docs/agents/module-profiles.md` said "twelve" optional modules and listed only editor, bench,
damage-range and dev-all. The contract already also owned `cpuBench` (`97a-browser-cpu-probe`) and
`agentBridge` (`99z-agent-bridge`). The page also said "minus those eight" and carried October
97/109 counts.

Corrected to fourteen optional modules, added `?cpuBench=1` and `?agentBridge=1` rows, and recorded
the current 124/138 split. The two graph panels in finding 2 are now called out as the next
candidate, with the browser-parity requirement stated. The retained-module table (the eight
observability owners that must not be excluded) is unchanged. The profile check's own "only eight"
header was stale too; it now refers to the declared opt-in set without a count that can drift.

### 4. Orphaned terrain-bake prototype removed

`tools/terrain-bake/` (19 tracked files, 1.5 MB including generated `out/` figures) had no consumer:
the repository overview already stated that its only runtime consumer, the grass demo, moved to
`ww2fps` and was removed. No script, workflow, doc or asset manifest referenced the directory.
Deleted the tool and its stale overview row. The host-only `Assets/terrain/` contract is a separate
asset concern and was not touched.

### 5. Operational docs described Phase-E-deleted flags as live

- `docs/agents/testing/offline-regression.md`
  - `tactical-march-provider-check.js`: said the provider registers nothing without
    `?tacticalController=new`; the check itself now asserts it registers with no flags.
  - `controller-single-writer-check.js`: said `?controllerSingleWriter=0` restores the private
    counter; E1 deleted both.
  - `tactical-soldier-policy-check.js`: said "independent rollback flags"; E3a deleted the Micro
    rollback flags and the check now asserts they are inert.
- `tools/ai-sim-harness/tactical-march-provider-check.js`: the file header contradicted its own
  first test ("without the flag it registers nothing"). Corrected.
- `docs/agents/audio.md` and `docs/testing/AUDIO_HISTORY_LAB.md`: runnable URLs still carried the
  removed `tacticalController=new`; removed it.

Historical architecture/spec records were deliberately left alone: they are dated design history,
not live configuration. `AGENTS.md`, `docs/agents/battle-architecture.md` and the Phase E as-built
notes already identify the removed flags correctly.

### 6. Backend documentation contradicted the "What We Learned" page

`battle_metrics.php` still fetches `battle_learning.php?view=dashboard`, while the repository
overview said the page no longer reads the policy/learning endpoints. Corrected: the Battle Sim page
no longer calls either endpoint while the genome is stashed; the dashboard is the one remaining
reader (historical GET, no writes).

## Deferred items (real, but not safe to change in a no-CI/no-browser slice)

1. **Duplicated write-key authentication.** `battle_policy.php` and `battle_learning.php` each
   define `require_write_key($stateDir)` with the same logic. A single owner would remove a
   security-drift hazard, but it touches the deploy manifest and
   `write-endpoint-auth-check.js`'s isolated scratch copy; do it with CI and the auth check.
2. **Stashed genome/AI Graph.** `battle/ai-policy.js`, `battle/ai-trainer.js` and graph modules
   30–38 are intentionally retained for the post-rewrite UI pass. Removing them would destroy the
   documented reactivation path. The module-profile documentation fix above is the safe part of that
   cleanup.
3. **Stashed policy/learning write endpoints.** They remain reachable but write-key gated and are
   part of the same reactivation plan. The dashboard still reads historical data. Keep until the
   genome rewrite decides their replacement contract.
4. **One-off workflows.** `audio-limits-experiment-683.yml`, `full-mix-audio-683.yml`,
   `mobile-mini-audio-683.yml`, `issue430-restart-isolation.yml` and
   `elevenlabs-connection-check.yml` look like experiment/issue artifacts. Workflow deletion is an
   owner decision and was explicitly out of scope here.
5. **Unreferenced manual asset tool.** `scripts/tripo_models.py` has no in-repo caller. It is an
   owner-run Tripo export helper with a commit history of active use; left in place rather than
   silently deleting an asset pipeline.
6. **Phase E poll helper.** `scripts/probes/poll_phase_e_precondition.py` is unreferenced, but its
   precondition is still false on this head (`T024`, `T036`, `T040`, `T041` remain open). Retire it
   after the post-Phase-E review, not before.
7. **Legacy host paths.** Live code and tools still default to `/grasstex/` (telemetry, genome
   endpoints, dashboard, benchmark viewer). The documented migration intentionally keeps a
   temporary 307 alias until an old-path audit and smoke test pass. Updating those callers is a
   separate migration slice, not an audit cleanup.
8. **Assets.** 163 MB and 308 FBX files were not analyzed for usage; asset/audio/animation changes
   are excluded by repository rules.
9. **Two graph panels in the ordinary profile.** `30-macro-command-control.js` and
   `35-ai-command-hierarchy.js` are provably inert while the graph is stashed (finding 2). They are
   ready to move into the `graph` optional group, but `module-profiles.md` requires same-page browser
   parity for every further exclusion, so they belong in a Kit-tested slice, not this no-CI audit.

## Verification performed (static only)

- `node --check` on all five modified JS files: pass.
- Dead-reference rescan: the three removed symbols have zero remaining references.
- Runtime-contract parse: 14 unique optional modules, all present on disk; 138 total, 124 ordinary.
- VM gate check for the two candidate graph modules: inert without the editor gate, defined with it
  (verification only; runtime split intentionally unchanged).
- Markdown link check and workflow script-path check: no missing targets (run before edits; new
  audit doc links are plain paths).
- No CI, no browser, no benchmark, no test suite, no merge.

## Suggested follow-up order

1. Extract the shared write-key helper with `write-endpoint-auth-check` green.
2. Finish the old-path migration and replace `/grasstex/` defaults with root-aware URLs.
3. Owner review of the one-off experiment workflows and `tripo_models.py`.
4. Retire `poll_phase_e_precondition.py` once the Phase E tasks close.
5. With browser parity evidence, apply the two-module graph exclusion from finding 2; do not exclude
   the eight retained observability modules on name alone.
