# Workflow inventory

**Kind:** current CI facts. Index: [CI and workflows](../ci-workflows.md). **Read when:** you need to know what a workflow does or when it runs. `scripts/check_agent_docs.py` fails CI when a file in `.github/workflows/` is missing from this page.

<!-- Main table moved from docs/agents/ci-workflows.md at d15687b; the second table was generated from the workflow files the old page did not list. -->

## Documented workflows

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| [`merge-eligibility-report.yml`](#merge-eligibility-reportyml) | Same-repo target-main PR label/head events; CI, Skills Lab and production deploy completion; manual dispatch on main | Report-only exact-head owner approval and eligibility for any same-repo PR (owner asked first); never merges or publishes a required check. |
| [`auto-merge.yml`](#auto-mergeyml) | Merge eligibility reporter completion (so every PR label/push/ready event and CI completion); hourly; manual dispatch (dry run by default) | Turns the owner-account `auto-merge` label into native squash auto-merge when every guard passes; disarms on a hold label, red check, guarded path, size guard or label removal. |
| [`ci.yml`](#ciyml) | PR, manual dispatch | Change detection skips the private-audio job unless actual audio inputs change and skips the full deploy-plan job unless audio/deployment inputs change… |
| [`deploy-50webs-php.yml`](#deploy-50webs-phpyml) | push to main (verify merged PR head passed CI; manual override for non-merge pushes) | Stamps `build-v<N>`, validates the merged commit independently (without duplicating the full PR CI workflow), reruns deployment checks and deploy safety, upload… |
| [`deploy-50webs-preview.yml`](#deploy-50webs-previewyml) | push `work/**`, `preview/**` | `https://test.ivandpopov.com/grasstex/preview/<slug>/battle_sim.php`… |
| [`preview-retention.yml`](#preview-retentionyml) | Every six hours and manual dispatch | Removes verified closed PR builds from the preview server. Manual runs default to a dry run. |
| [`preview.php` (on the host, not a workflow)](#previewphp-on-the-host-not-a-workflow) | `?ref=<branch>`, `#47`, or a GitHub branch/PR URL | Stages that commit's `battle/` runtime from GitHub into `preview/ref-<sha12>/` with the host's own loader and opens it (same preview contract, no writes). |
| [`battle-benchmark-standard.yml`](#battle-benchmark-standardyml) | dispatch | One scripted scenario, two arms. |
| [`battle-benchmark.yml`](#battle-benchmarkyml) | tag `benchmark-*` or dispatch (source must be on main) | 30 workers × 10 = 300 battles, 100 per type. |
| [`battle-hotpath-profile.yml`](#battle-hotpath-profileyml) | dispatch (type/seed/seconds) | Hot-path profile on one seed… |
| [`branch-housekeeping.yml`](#branch-housekeepingyml) | PR merged; daily 06:23 UTC; Mondays 06:17 UTC; dispatch (`dry_run` defaults true) | On PR merge, removes an unmoved merged head with no competing open PR head. |
| `ntfy-blocker.yml` | dispatch (`title`, `body`, `url`) | One ntfy POST to the benchmark topic for a loop-stopping blocker; send path for agents without ntfy.sh egress. See [agent roles](../roles/README.md). |
| [`agent-apply-patch.yml`](#agent-apply-patchyml) | issue labeled `agent-apply` (issue author on the approved list) | An AI agent ships a PR by filing an issue — the agent never holds a token. |
| [`agent-benchmark-launcher.yml`](#agent-benchmark-launcheryml) | push to `work/benchmark-launch/**` | Permanent launcher: an agent pushes `.github/benchmark-request.json` on a benchmark-launch branch… |
| [`audio-acoustics-preview.yml`](#audio-acoustics-previewyml) | dispatch (`preview_ref`) | Real-browser audio compatibility QA (Playwright Chromium) against the hosted preview of that ref: runs `scripts/probes/probe_listener_acoustics.cjs` to validate… |
| [`audio-mix-preview.yml`](#audio-mix-previewyml) | dispatch (`preview_ref`) | Real-browser QA of the player audio-mix menu (Start-hold Audio tab, gamepad) against the hosted preview of that ref: runs `scripts/probes/probe_audio_mix_menu.c… |
| [`causal-inaction-benchmark.yml`](#causal-inaction-benchmarkyml) | PR touching its inputs; dispatch (`seeds`, `seconds`, `side`) | Full shipping battles… |
| [`combat-sfx-generate.yml`](#combat-sfx-generateyml) | dispatch (`max_new`) — by hand only, it spends ElevenLabs credits | Generates the combat clips `Assets/audio/combat-sfx-manifest.json` declares but that do not exist yet, onset-checks and masters them, clears their placeholder l… |
| [`grenade-area-fog-qa.yml`](#grenade-area-fog-qayml) | PR touching grenade fog, browser probe or QA workflow; dispatch (`preview_ref`) | Real-browser WebGL QA: verifies instant volume-density grenade fog from `24-grenade-fx.js` through `scripts/probes/probe_grenade_area_fog.cjs` against a hosted … |
| [`issue430-restart-isolation.yml`](#issue430-restart-isolationyml) | PR touching wound/restart/repro files; manual dispatch | Real-browser regression for issue #430: verifies two consecutive 600-second same-page battles have identical full-state fingerprints in meeting/US-defend/GE-defend… |
| [`matrix-diagnostics-smoke.yml`](#matrix-diagnostics-smokeyml) | PR touching the production matrix runner/merger; dispatch | Work-branch validation of the production matrix's actual browser runner and merger, without triggering the 300-battle main-only release matrix. |
| [`targeted-fire-control.yml`](#targeted-fire-controlyml) | PR touching its inputs; dispatch (`seeds`, `side`) | Independent observe-only multi-seed MG42 fire benchmark, diagnostics filtered by unit/role. |
| [`timescale-parity-benchmark.yml`](#timescale-parity-benchmarkyml) | PR touching the fixed-step clock; dispatch (`seconds`, `seed`) | Timescale parity benchmark: proves 1x/2x/4x and throttled-FPS variants of the fixed-step clock land on the same simulated outcomes. |
| [`voice-callouts-generate.yml`](#voice-callouts-generateyml) | dispatch — by hand only, it spends ElevenLabs credits; never on `main` | Generates the voice lines `Assets/audio/manifest.json` scripts (callouts.<side>.generation) but that do not exist yet, masters them and commits them to the running branch. |

For draft #683's Howler migration, `mobile-mini-audio-683.yml` requires the Howler Mini Map run, and `full-mix-audio-683.yml` requires Howler off/standard/high. Babylon runs afterward as an informational comparison with a visible warning and retained raw report on failure. Howler failures, native preflight, shared gameplay, required asset and browser-error checks still fail normally. Full-mix CI limits test-host audio fetches to four concurrent requests and retries connection-refused transport errors at most twice; responses remain real, HTTP failures such as 404 are forwarded unchanged, and exhausted transport retries fail. Delivery statistics are retained in each report. This test-only host protection does not alter game loading or playback. This preview CI policy does not change the runtime default: explicitly use `audioBackend=howler` until the default backend is separately changed.

## Other workflows

These existed in `.github/workflows/` but had no entry in the old page. Descriptions come from each file's header comment; read the file before relying on one. Workflows whose names end in a PR number (676, 679, 680, 683) belong to that PR's experiment and run only on PRs that touch their inputs.

| Workflow | Name | Triggers | Purpose (from the workflow header) |
| --- | --- | --- | --- |
| `actions-run-retention.yml` | ⭐ Actions run retention | schedule, workflow_dispatch | Deletes completed workflow runs (with their logs and artifacts) older than KEEP_DAYS. Benchmark and QA results are read as soon as a run finishes, so a week of history is enough. Queued and running runs are never touched… |
| `audio-limits-experiment-683.yml` | Experimental listener audio budgets 683 | pull_request | Draft-PR-only research. This does not change the shipped audio configuration or add a long-running job to the normal CI workflow. This expensive browser matrix has already produced a complete seven-case artifact. Re-run … |
| `ballistic-flight-qa.yml` | Ballistic Flight and Combat Tempo 679 | pull_request, workflow_dispatch | No header comment: read the file. |
| `damage-range-browser-qa.yml` | ⭐ Damage range browser QA | pull_request, workflow_dispatch | Run the real opt-in range against this PR's PHP loader and checked-in FBX assets. Keep it separate from the fast simulation CI; this is an expensive browser smoke. |
| `elevenlabs-connection-check.yml` | ⭐ Verify ElevenLabs connection | workflow_dispatch | Manual, read-only credential probe. Never synthesize audio or spend generation credits. Keep existing voice/SFX generator workflows manual and their ELEVEN_LABS_API wiring unchanged. |
| `fbx-retarget-browser-qa.yml` | ⭐ FBX retarget browser QA | pull_request, workflow_dispatch | The pure quaternion kernel must still agree with Babylon's independent matrix retarget on every actual imported model and clip in a checked-out PHP battle. |
| `first-contact-qa.yml` | First Contact Evidence 680 | pull_request, workflow_dispatch | No header comment: read the file. |
| `full-mix-audio-683.yml` | Experimental full battlefield audio mix 683 | pull_request | No header comment: read the file. |
| `ideation-site-check.yml` | ⭐️ Commander Ideation Site QA | pull_request, workflow_dispatch | No header comment: read the file. |
| `legacy-host-redirect.yml` | Restore historical grasstex URL alias | push, workflow_dispatch | Isolated from the protected production runtime deploy. Only runs after this workflow/redirect changes or on explicit manual dispatch. |
| `mini-meeting-qa.yml` | Mini Map Balanced Meeting 676 | pull_request, workflow_dispatch | No header comment: read the file. |
| `mini-meeting-tempo.yml` | Mini Meeting Combat Tempo 679 | pull_request, workflow_dispatch | No header comment: read the file. |
| `mobile-mini-audio-683.yml` | Experimental mobile Mini Map full audio 683 | pull_request | No header comment: read the file. |
| `phase-c-m3c-dispatch.yml` | ⭐ Dispatch Phase C Standard Comparisons | pull_request, workflow_dispatch | This workflow uses GitHub's own Actions API so all three real M3C benchmark runs appear under "M3C Standard Benchmark", not only our natural-field QA. |
| `phase-c-natural-field-qa.yml` | ⭐ Phase C Natural Full-Battle Acceptance | pull_request, workflow_dispatch | No header comment: read the file. |
| `player-settings-browser-qa.yml` | ⭐ Player settings browser QA | pull_request, workflow_dispatch | Verify the desktop/player settings UI on the PR's real PHP/module graph. |
| `playtester-probe-pack.yml` | ⭐ Playtester Probe Pack | pull_request, workflow_dispatch | Paired full battles with the observe-only probes attached, off arm against on arm, same seeds. One table for outcomes (`outcome`: winner, living, kills, objectives held), causes (`playtest` and the per-behaviour probes: … |
| `retire-branches.yml` | ⭐ Retire superseded branches | workflow_dispatch | Deletes the branches listed in .github/branch-retirement.txt, archiving any with commits nothing else keeps as archive/branch/<name> tags first. Skips a branch whose tip moved since the list was made or that has an open … |
| `risk-route.yml` | ⭐ Risk route | workflow_call | Reusable: every browser QA, probe and benchmark workflow that runs on pull requests calls this first and runs only when battle_checks is true. The decision comes from scripts/classify_ci_risk.py (one table, shared with c… |
| `strategic-5km-qa.yml` | ⭐ Strategic 5km browser QA | pull_request, workflow_dispatch | No header comment: read the file. |
| `strategic-diagnostics.yml` | ⭐ Strategic Diagnostic Replay | pull_request, workflow_dispatch | Browser benchmark evidence, not a synthetic harness. Does not alter AI decisions. |
| `strategic-interception-qa.yml` | ⭐ Strategic Interception Native QA | pull_request, workflow_dispatch | No header comment: read the file. |
| `strategic-interception-triage.yml` | ⭐ Strategic Interception Decision Triage | pull_request, workflow_dispatch | No header comment: read the file. |
| `tactical-controller-natural.yml` | ⭐ New Tactical Controller Natural A-B | pull_request, workflow_dispatch | No header comment: read the file. |
| `tactical-map-browser-qa.yml` | ⭐ Tactical map browser QA | pull_request, workflow_dispatch | No header comment: read the file. |
| `tactical-observation-qa.yml` | ⭐ Tactical Observation Browser QA | pull_request, workflow_dispatch | No header comment: read the file. |
| `tactical-skills-lab-drills.yml` | ⭐ Tactical Skills Lab Microdrills | pull_request, workflow_dispatch | No header comment: read the file. |
| `tactical-skills-lab-qa.yml` | ⭐ Native Tactical Skills Lab QA | pull_request, workflow_dispatch | Runtime PRs run the range gate; docs, housekeeping and CI-config-only PRs skip it. This preflight must pass before spending CI on full-battle benchmarks. |
| `tactical-sprint-clip-audit.yml` | ⭐ Sprint Gait to FBX Clip Audit | pull_request, workflow_dispatch | Read-only, no injected tactical decisions. Collect the exact lower-body FBX selected for native US sprint movement at each fixed 0.15-second sim step. |

## Workflow details

One section per workflow above; read only the one you need.

### `merge-eligibility-report.yml`

**Mode:** report only ([#893](https://github.com/APPARANYX/bound-by-glory/issues/893)). This workflow has read-only GitHub permissions and does not publish statuses, change PRs, configure repository settings, or merge. It checks out the exact main base SHA for same-repo PR events and the immutable main workflow SHA for workflow-run/dispatch events, never a PR head or merge ref. The public repository's default Actions policy blocks `pull_request_target` (enforced Dec 2, 2026); use read-only `pull_request` instead, without weakening that policy. A PR workflow definition is not independently trusted: the reporter rejects any PR whose reporter workflow/script blobs differ from current main and excludes its own report runs from CI eligibility. Main-triggered reports verify capture run metadata binds the same PR, head, branch, base and repository before reading the artifact. The owner's existing named-PR merge rule remains mandatory.

After this workflow is on main, an `auto-merge` label applied by the configured `Teethree89` account captures the exact PR head and base from the webhook in a short-lived Actions artifact. The check proves that this GitHub account applied the label, not that Ivan personally applied it: agents share this account. It is not independent owner authentication. Only an unambiguous current label event from that account counts for this report-only experiment. The reporter checks the evidence's originating workflow, actor, run and repository. Label removal/reapplication, force-push, changed head/base, missing records and expired artifacts hold the candidate; reapply the label on the new head/base if still wanted. Because the captured base must match current main, a PR with stale base/CI evidence can hold until refreshed and relabeled. The capture binds the PR update timestamp to the corresponding issue event; any ambiguity fails closed. Run summaries (Actions tab) show the decision, checked run IDs and reason.

Scope (widened 2026-12-10 from the initial docs-only allowlist): any same-repo PR whose diff is complete and names only plain paths (added, modified, removed or renamed regular files; no symlinks, submodules or copies) and whose reporter workflow and script are unchanged from main. Kit is not evaluated by the reporter: a `needs-kit-testing`, `test-failed` or other blocking label holds, and `test-passed` alone never makes a PR eligible. Authenticating exact-head Kit verdicts remains a separate prerequisite, not a comment/label parser.

The report requires current, clean, non-parked same-repo PRs, no blocking labels or outstanding change requests, both exact-head/current-base CI and Native Skills Lab routing runs (only the known routed job skips accepted), and the successful **actual upload** job of the production deploy on current main. Dependencies on any other open PR head hold. When several candidates qualify, only the lowest-numbered eligible one is reported next; this is a snapshot, not an execution lock or a merge promise. Re-evaluate manually from the default branch if an event races or evidence is missing. Before activation, establish and have Ivan approve an exclusive owner authorization signal that the agents cannot produce (or retain the explicit named-PR manual merge rule). **Owner signal (Ivan, 2026-12-10):** the exact words "Approved for auto merge", by voice or text from Ivan's own account, naming the PR. No agent may write, relay or paraphrase that phrase without Ivan's explicit approval. An agent may ask Ivan whether he wants a PR auto-merged, and he answers with the phrase. Because agents also post as `Teethree89`, the reporter cannot verify the author of the phrase on GitHub; the rule binds the agents, not the check. **Procedure (Ivan, 2026-12-10):** when Ivan gives the phrase (or tells an agent directly to label a named PR for auto-merge), that agent adds the `auto-merge` label to the PR. Once [`auto-merge.yml`](#auto-mergeyml) is live (its `AUTO_MERGE_TOKEN` secret set), the label is the only step: the workflow turns on native auto-merge or merges. Until then the agent also turns on GitHub native auto-merge (squash) while a required check is still pending; if every required check has already passed, GitHub refuses native auto-merge and the agent merges the PR directly. Required checks on `main`: `Syntax`, `Sim regressions`, `native-skills-lab`. No agent adds the label without Ivan's word. **Scope (Ivan, 2026-12-10):** any same-repo PR, not only docs, with a complete diff of plainly named regular files (no symlinks or submodules) and an unmodified reporter workflow and script. Before adding the label the agent always asks Ivan first, and asks only for quick PRs that can merge without review or Kit testing; a `needs-kit-testing` (or other blocking) label holds. Slice PRs in the punch-list loop keep their own review and Kit gate. Demonstrate live account-label capture, CI completion, head invalidation and deployment sequencing, and separately approve trusted required-check publication, protection, native auto-merge and production event delivery. Do not treat this report as merge authorization.

### `auto-merge.yml`

**Mode:** live once the repository secret `AUTO_MERGE_TOKEN` exists ([#893](https://github.com/APPARANYX/bound-by-glory/issues/893)); without it every run is a dry run that only writes its summary. Off switch: repository variable `AUTO_MERGE=off` (the job skips; nothing is armed or disarmed). `scripts/auto_merge.py` does the work; its guard tests are `scripts/test_auto_merge.py` (run in CI's agent-docs step).

**Trigger:** completion of `merge-eligibility-report.yml`, which itself runs on every same-repo PR label change, push, edit, reopen, ready-for-review and convert-to-draft, and on every CI, Skills Lab and deploy completion. So a Kit pass (`needs-kit-testing` swapped for `test-passed`), a removed `hold`, or CI going from red to green re-evaluates the PR without anyone timing it. An hourly schedule is a safety net; manual dispatch defaults to a dry run. It runs only main's own workflow and scripts (sparse checkout of the triggering main SHA, no credentials persisted), never PR code, so a PR cannot change what decides its own merge.

**What it does:** each run reads every open PR. A PR is **armed** when it carries `auto-merge`, the latest `auto-merge` label event came from the owner account (`Teethree89`) with no force-push or base retarget after it, and every guard passes; arming turns on GitHub native auto-merge (squash) pinned to the current head, or merges directly with the head SHA pinned when GitHub already reports the PR clean. GitHub then enforces main's required checks (`Syntax`, `Sim regressions`, `native-skills-lab`), so red required CI never merges. A PR that is armed is **disarmed** when a guard fails or the `auto-merge` label is removed. Native auto-merge someone turned on by hand on a PR that never had the label is left alone.

**Guards (all hold):** open, not draft, targets main, same-repo head (fork PRs never qualify and never see the token); title not `[PARKED]`, `[DRAFT]`, `[WIP]` or containing "do not merge"; no hold label (`needs-kit-testing`, `test-mixed`, `test-failed`, `hold`, `blocked`, `do-not-merge`, `wip`, `ci-full`); no merge conflict; no outstanding changes-requested review; no completed check run that failed, was cancelled or timed out on the head; a complete diff of plain paths; no guarded path (anything under `.github/`, the CI-steering scripts listed as `CI_CONFIG_FILES` in `scripts/classify_ci_risk.py`, the auto-merge and eligibility scripts and their tests, `.gitmodules`, and names that look like secrets: `.env`, `secret`, `credential`, `token`, `private-key`, `.pem`, `.key`); size guard: at most 500 deleted lines, 5 deleted files and 60 changed files. Pushes after the label are allowed (an agent fixing red CI), and every guard is re-checked on each push.

**Token:** `AUTO_MERGE_TOKEN` is a fine-grained personal access token (or GitHub App token) for this repository only, with Contents and Pull requests read/write and no Workflows permission. A merge made with `GITHUB_TOKEN` would not start the push-to-main production deploy; this token does. Without Workflows permission GitHub also refuses to merge any PR that changes a workflow, a second lock behind the `.github/` guard.

**Live test:** 2026-12-10, a one-line docs PR labelled `auto-merge` by the owner account was the first end-to-end run (see the PR that added this line). A second test PR, labelled while its checks were still running, exercised the arm-then-merge path.

**Who can trigger it:** only accounts with write access to the repository can add labels or push same-repo branches, so outsiders cannot label their own PR or reach the token. The trade-off to keep in view: every agent posts as the shared `Teethree89` account, so the workflow proves that account added the label, not that Ivan did. The binding rule is the agents' own: they ask Ivan before adding the label, only for quick PRs that can merge without review or Kit testing, and add it only on his "Approved for auto merge" for that PR.

### `ci.yml`

**Trigger:** PR, manual dispatch

Change detection skips the private-audio job unless actual audio inputs change and skips the full deploy-plan job unless audio/deployment inputs change; syntax (JS/PHP/Py/sh/JSON), prettier ratchet (every JS file the PR touches must satisfy `.prettierrc.json`; legacy files converge as they are edited), audio library, sim regressions (all harness checks + 8 seeds + the five standalone scripts/ checks: formation-frame stability, macro mission command, movement-order ownership, meso-micro movement ownership, physical waypoint refill), deploy plan + deploy safety + prepared clips current

### `deploy-50webs-php.yml`

**Trigger:** push to main (verify merged PR head passed CI; manual override for non-merge pushes)

Stamps `build-v<N>`, validates the merged commit independently (without duplicating the full PR CI workflow), reruns deployment checks and deploy safety, uploads by content hash to production

### `deploy-50webs-preview.yml`

**Trigger:** push `work/**`, `preview/**`

`https://test.ivandpopov.com/grasstex/preview/<slug>/battle_sim.php`; never touches prod, makes no telemetry/learning writes; its `mirror --delete` skips JSON and lab files

### `preview-retention.yml`

The Battle Sim upload no longer copies the BRAID Lab or its sprites. Defold publishes its own builds. The scheduled job runs from main at 02:43, 08:43, 14:43 and 20:43 UTC. It uses the existing 50webs credentials and web root. Run **BRAID preview cleanup** manually on main with **dry_run** checked to inspect eligible paths and sizes without deleting files.

The job waits at least six hours after both PR closure and publication. It checks the folder name, source ref and full commit against the closed PR. For Lab previews it removes only `preview/<slug>/braid/`, leaving the launcher, other previews and calibrations alone. Legacy Defold previews need matching release and debug manifests. New `braid-defold-v2` previews declare their variants and bind a file inventory to the release marker. After seven days an inactive managed preview can expire even under a custom slug. Open PR refs, bases and commits, protected folders, unverified legacy custom builds and unlisted files stay protected. Active deployments defer deletion. The host must support typed FTP directory listings (MLSD). PR runs use an offline fixture with no server credentials.

### `preview.php` (on the host, not a workflow)

**Trigger:** `?ref=<branch>`, `#47`, or a GitHub branch/PR URL

Stages that commit's `battle/` runtime from GitHub into `preview/ref-<sha12>/` with the host's own loader and opens it (same preview contract, no writes). Only this repo's branches and same-repo PRs (a PR uses its head commit, so merged ones still open); keeps the 12 most recent. Branch FBX, clips, weapons and `Assets/effects` PNGs come too: files identical to production are hard links, and new ones download (≤300 MB). A branch that changes `battle_sim_local.php` still needs the Actions preview. Optional `state/github-token.php` (`<?php return '<token>';`) lifts the 60/h API limit.

### `battle-benchmark-standard.yml`

**Trigger:** dispatch

**One scripted scenario, two arms.** One seed (`seed`, used exactly as given; default `scripted-scout-0003`) is stepped unmeasured to first contact, measured for 60 simulated seconds, then run to the end of the battle with a record at every 60 simulated seconds and one at the end (`windows`, default `contact+60,every60`; `battle_type` picks meeting / us-defend / ge-defend), once with `query_off` and once with `query_on` as page flags, one after the other on one runner (so wall time is comparable), then compared with `compare_benchmark_arms.cjs` (the counters are in the workflow). Each segment is one full benchmark record (`<seed>-contact`, `<seed>-t180`, `<seed>-t240`, … `<seed>-end`; every field of the old record, counted inside the segment, with kills, survivors, captures, `timeline` and `stress` as of its close, copied when it closes, and a `window` block), so the old stats and telemetry are all there; segments that touch carry the stall and objective trackers across, so a stall over a checkpoint is one stall. `end` is the winner or the time limit, and covers what is left since the last checkpoint; an arm that ends earlier has fewer `tN` records and a shorter `end`, and a checkpoint only one arm reached shows as `unpaired`. Both queries empty is a control and the arms must be identical (two fresh runs of one seed were, field for field bar wall time). **The run processes its own result** (`scripts/process_benchmark_results.cjs`): a verdict (inert, one battle, quiet, weak or moved, with the Bonferroni line named and the chance count stated), the paired table, the seeds that part earliest and slim viewer files (`off.json`, `on.json`: the full-length record of a scripted run; in seeds mode the 8 seeds whose timelines part earliest). It is the head of the run summary, is printed in the job log, and is pushed (`scripts/publish_benchmark_result.sh`) to the `benchmark-results` branch at `benchmarks/results/scripted/runs/<run>/` (`summary.md`, `result.json`, `compare.json`, `off.json`, `on.json`; the newest 30 runs stay; `benchmarks/results/standard` is not touched), so read a run with `get_file_contents` on that path, not by downloading an artifact. The notification's click opens `ai_flow_live.html?bench=<run>&view=brain3d` with both arms loaded: on the server's map once its viewer has the loading code (it has it when this reaches `main`), until then on the viewer of the branch that ran (`/preview/<slug>/`, which the preview deploy now uploads), and on the run page if neither is up; the full artifacts keep every record. `BATTLE_BENCHMARK_WINDOWS` is the runner's switch, and without it the runner is the whole battle as one record (the milestone `battle-benchmark.yml` still uses that). **`seeds` above 1 is a paired run across seeds**: `seed` is then the prefix, the seeds are `<prefix>-0001` to `<prefix>-<N>`, `scripts/plan_benchmark_shards.cjs` spreads them over up to 20 shard jobs (`BATTLE_BENCHMARK_FIRST` numbers a shard's seeds) that each play both arms on one runner over `windows` (default `contact+120`, the first two minutes of fighting, one record per seed), and a last job pools the shards and compares them paired by seed (`compare_benchmark_arms.cjs`, `--count casualties` among the counters; `scripts/format_benchmark_compare.cjs` renders the table in the run summary). One shard failing leaves its seeds out of the pairs and fails the run.

### `battle-benchmark.yml`

**Trigger:** tag `benchmark-*` or dispatch (source must be on main)

30 workers × 10 = **300 battles**, 100 per type. Major milestones only.

### `battle-hotpath-profile.yml`

**Trigger:** dispatch (type/seed/seconds)

Hot-path profile on one seed

### `branch-housekeeping.yml`

**Trigger:** PR merged; daily 06:23 UTC; Mondays 06:17 UTC; dispatch (`dry_run` defaults true)

On PR merge, removes an unmoved merged head with no competing open PR head. Mondays, the regular sweep removes branches with no unmatched patches, no open PR and tips ≥7 days old. Every day, a separate benchmark-launch sweep considers `work/benchmark-launch/*` tips ≥2 days old **only when** the tip edits just `.github/benchmark-request.json`, the exact launch SHA has a successful launcher run, no related run is active, and no open PR depends on the branch. Before a guarded lease deletion, it pins a non-main launch parent as a `archive/benchmark-source/<sha>` tag and verifies a request/provenance JSON archive in `benchmark-results/benchmarks/launch-requests/<sha>.json`. Self-dependent launcher refs, unmatched changes outside the request, failed launches, and errors are kept. Scheduled sweeps are live; manual dispatch defaults to dry-run. Workflow-registration auditing is read-only.

### `agent-apply-patch.yml`

**Trigger:** issue labeled `agent-apply` (issue author on the approved list)

An AI agent ships a PR by filing an issue — the agent never holds a token. Parses the issue's base64 `git format-patch` payload (or plain unified diff), applies it and opens a PR. Format, actor allowlist and credential redaction: [agent-apply workflow](../agent-apply-workflow.md).

### `agent-benchmark-launcher.yml`

**Trigger:** push to `work/benchmark-launch/**`

Permanent launcher: an agent pushes `.github/benchmark-request.json` on a benchmark-launch branch; this job dispatches existing benchmark workflows only. Agents never edit benchmark implementations or create per-run workflow files.

### `audio-acoustics-preview.yml`

**Trigger:** dispatch (`preview_ref`)

Real-browser audio compatibility QA (Playwright Chromium) against the hosted preview of that ref: runs `scripts/probes/probe_listener_acoustics.cjs` to validate a real Babylon 9 audio graph (module 12a listener acoustics).

### `audio-mix-preview.yml`

**Trigger:** dispatch (`preview_ref`)

Real-browser QA of the player audio-mix menu (Start-hold Audio tab, gamepad) against the hosted preview of that ref: runs `scripts/probes/probe_audio_mix_menu.cjs` (module 00a player mix).

### `causal-inaction-benchmark.yml`

**Trigger:** PR touching its inputs; dispatch (`seeds`, `seconds`, `side`)

Full shipping battles; each instrumented seed is replayed without the probe (probe-free control must match). Details: [causal-inaction benchmark](../causal-inaction-benchmark.md).

### `combat-sfx-generate.yml`

**Trigger:** dispatch (`max_new`) — by hand only, it spends ElevenLabs credits

Generates the combat clips `Assets/audio/combat-sfx-manifest.json` declares but that do not exist yet, onset-checks and masters them, clears their placeholder lines and commits them to the running branch. Existing clips are never regenerated, so a rerun spends nothing. Details: [audio](../audio.md).

### `grenade-area-fog-qa.yml`

**Trigger:** PR touching grenade fog, browser probe or QA workflow; dispatch (`preview_ref`)

Real-browser WebGL QA: verifies instant volume-density grenade fog from `24-grenade-fx.js` through `scripts/probes/probe_grenade_area_fog.cjs` against a hosted preview ref.

### `issue430-restart-isolation.yml`

**Trigger:** PR touching wound/restart/repro files; manual dispatch

Real-browser regression for issue #430: verifies two consecutive 600-second same-page battles have identical full-state fingerprints in meeting/US-defend/GE-defend; also tests isolated-page 1×/4×/8× parity. Kept separately from the cheap static restart harness check.

### `matrix-diagnostics-smoke.yml`

**Trigger:** PR touching the production matrix runner/merger; dispatch

Work-branch validation of the production matrix's actual browser runner and merger, without triggering the 300-battle main-only release matrix. Details: [matrix diagnostics](../matrix-diagnostics.md).

### `targeted-fire-control.yml`

**Trigger:** PR touching its inputs; dispatch (`seeds`, `side`)

Independent observe-only multi-seed MG42 fire benchmark, diagnostics filtered by unit/role. PRs run a two-seed smoke per scenario; dispatch defaults to 20. Details: [targeted-fire benchmark](../targeted-fire-benchmark.md).

### `timescale-parity-benchmark.yml`

**Trigger:** PR touching the fixed-step clock; dispatch (`seconds`, `seed`)

Timescale parity benchmark: proves 1x/2x/4x and throttled-FPS variants of the fixed-step clock land on the same simulated outcomes. Details: [timescale parity](../timescale-parity.md).

### `voice-callouts-generate.yml`

**Trigger:** dispatch — by hand only, it spends ElevenLabs credits; never on `main`

Generates the voice lines `Assets/audio/manifest.json` scripts (callouts.<side>.generation) but that do not exist yet, masters them and commits them to the running branch. Existing lines are never regenerated or touched.

## Credential checks

### ElevenLabs credential verification (zero generation credits)

`elevenlabs-connection-check.yml` is a permanent **manual-only, read-only** workflow.
Run it from GitHub Actions to validate the current `ELEVEN_LABS_API` binding using
ElevenLabs `GET /v1/user`. It prints no key or account details, and does not generate audio.
A 403 can reflect scoped access to the user endpoint rather than a disabled TTS/SFX key.
The voice and combat generation workflows remain independently manual and unchanged.
