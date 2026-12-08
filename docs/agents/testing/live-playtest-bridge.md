# Live playtest agent bridge

**Kind:** reference and how-to. Lets an agent watch and drive a live battle while the owner plays. Who may use it: [Muse ownership exception](../handoffs.md#owner-attended-live-playtests).

## Parts

| Part | Where | What it does |
| --- | --- | --- |
| Page bridge | `battle/modules/99z-agent-bridge.js` | An optional module (`runtime-contract.php`): the page loads it only with `?agentBridge=1`, and `preview.php` forwards `agentBridge` and `agentBridgePort`. Adds `window.BattleAgent` and connects out to `ws://127.0.0.1:8765` (`?agentBridgePort=N` changes the port, `0` = API only, no socket). A small badge, bottom left, shows the link state. |
| MCP server | `tools/agent-bridge-mcp/server.mjs` | Local stdio MCP server. Listens on `127.0.0.1` only and accepts pages from `BBG_BRIDGE_ORIGINS` (default `https://test.ivandpopov.com`, `http://localhost`, `http://127.0.0.1`). |

The bridge reads state through `BattleDiagnosticsExport`, `BattleAITimeline`, `BattleSoldierMind` (module 17 condition, declared in its `READERS` table as an export reader) and the roster. Its controls are the operator entry points the page UI and Skills Lab already use: `pause`, `resume`, `setTimeScale`, the fixed 0.15 s clock and `restart`. It never writes squad, soldier, order or movement state, and it has no eval.

## Tools

`battle_connection`, `battle_status`, `battle_squads`, `battle_soldiers`, `battle_reactions`, `battle_engagement`, `battle_find`, `battle_timeline`, `battle_diagnostics` (compact, full, loops, orders), `battle_pause`, `battle_resume`, `battle_set_speed`, `battle_step` (N sim-seconds on the fixed clock, then paused), `battle_restart`, `battle_reload` (change URL flags; the bridge reconnects), `battle_camera` (soldier, squad or x/z; `mode` for an over-the-shoulder view), `battle_screenshot` (PNG, takes the same framing arguments).

### Seeing the battle: use a follow camera

The page's default camera `cam` is a `UniversalCamera` with no orbit radius, so `battle_camera` can aim it but a distant battle still fills one pixel. **Open the page with `?follow=1` for playtesting.** `follow=1` builds a close `ArcRotateCamera` that follows the busiest living soldier (`createPersistentFollow`, `battle/camera-controls.js`); `orbit=1` implies follow and slowly circles him. Both take `followDist`, `followHeight`, `followBeta`, `followAlpha` and `orbitSpeed`, all URL-driven so a frame is reproducible.

To see **what a soldier is looking at and shooting at**, use `battle_camera` with `mode`:

| mode | where the camera sits |
| --- | --- |
| `target` (default) | aims from where it already is |
| `forward` / `shoulder` | behind the man, looking down his own bore |
| `eyes` | at his head, looking where he looks |

The reply carries his `facing` (yaw, degrees, forward vector), his `aim` (target id, position, range, bearing off his bore), and `moved` — so a camera that cannot be moved says so instead of silently doing nothing. `battle_screenshot` accepts the same arguments and frames itself before the shot.

### Keeping readings small

Several payloads are far larger than a reply budget, and truncation cuts the head, so the interesting part was unreachable. These are now opt-in:

| reading | default | full payload |
| --- | --- | --- |
| `battle_diagnostics kind=loops` | the Loop Watch alerts only | `verbose: true` |
| `battle_timeline` | markers only (`kinds` filters them) | `samples: N`, `observer: true` |
| `battle_squads` | slim rows | `verbose: true` (adds `mission.observations`) |
| `battle_soldiers` | living men, with a `dead` count | `includeDead: true` |

`battle_engagement` gives the per-faction engagement histogram and per-squad participation counts (men holding a target, in `engage`, in cover, prone, suppressed, stopped) in one small call. `battle_find` filters squads by `inContact`, `noTargets` or `stalled` so you can go straight to the one worth reading.

`battle_status` carries `roster` and `dead` per side as well as `alive`: reinforcement squads lift `alive`, so `dead` is the loss measure.

### Determinism

Free-running at a high `timeScale` is wall-clock coupled, so the same seed does not replay between two loads with different rendering cost. Pin anything you intend to quote to `battle_step`, which advances the fixed 0.15 s clock.

## Reaction readings

Playtesting sees the whole reaction gamut, not only screenshots:

- **Individual** (`battle_soldiers`): every man carries `mind` — stress (0 calm .. 1 broken), band (`steady`/`shaken`/`rattled`/`broken`) and since when, peak, nerve, wounds, in cover, fled, shocks, recent stress dose, seconds per band, memory floor/held — plus engagement state (including the stress reactions `cower`/`flee`/`freeze`/`rage`), target, suppression, stance, weapon/ammo/reload, movement owner and stop reason.
- **Squad** (`battle_squads`, `battle_soldiers` header, `battle_reactions`): state, command phase/role, leader alive, in contact, and the condition roll-up (mean/max stress, shaken/rattled/broken counts). Compact diagnostics carries the same roll-up; a retreating squad also carries its rally gate and per-man retreat table.
- **General** (`battle_reactions`, `battle_squads`): each squad's Macro mission as briefed — intent, action, status, objective — beside the squad's own state, so a brief and its execution can be compared in one reading. Objectives, order provenance and loop alerts stay in `battle_diagnostics`.

`battle_reactions` is the one-call table: per-faction band and reaction counts, suppressed count, mean/max stress, per-squad rows, and every man currently reacting or suppressed.

## Set up (owner's Mac)

```bash
cd tools/agent-bridge-mcp && npm install
claude mcp add battle -- node "$PWD/server.mjs"
```

Then open the battle in Chrome on the same Mac, for example
`https://test.ivandpopov.com/grasstex/battle_sim.php?agentBridge=1`, and keep the tab in front (background tabs throttle). Chrome may ask once to allow the page to reach devices on the local network: allow it. Ask the agent to call `battle_connection` first.

Without the MCP server, any agent with page access (Claude in Chrome, a Muse Playwright run) can call the same API: `await BattleAgent.call('status')`, `BattleAgent.call('step', {seconds: 3})`.

## Preview limitation (pre-merge)

Launcher previews (`preview.php?ref=…`) stage the trusted host loader and `runtime-contract.php`, never branch PHP ([deployment](../deployment-assets.md)). So on a branch that adds a new optional module or preview option, the launcher preview does not know the new flag yet: the module downloads inert on every load and the flag is not forwarded, until the change merges and deploys. That is what the #854 gate saw. To preview-test a new optional module before merge, use the branch-preview Actions workflow, which stages the branch's own loader and contract together. After merge and deploy, production and launcher previews both load the bridge only with `?agentBridge=1` (guarded by `module-load-profile-check.js`).

## Checks

- `node tools/ai-sim-harness/agent-bridge-check.js`: off by default, observe calls write nothing, controls use only the operator entry points.
- `cd tools/agent-bridge-mcp && npm install && npm run check`: starts the real MCP server and drives the real page module end to end over a WebSocket.
