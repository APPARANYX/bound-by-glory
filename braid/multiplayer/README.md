# BRAID multiplayer server

Run a private infantry battle on a computer with Node.js 22.15+ and npm. The host runs the entire battle. Players need only a browser and the address. A headset helps when testing nearby speech. This build uses the BRAID browser renderer and simulation. The Defold launcher is unchanged.

## Start from the ZIP or Git

For the ZIP, extract it and open a terminal in the extracted `BRAID-Server` folder next to `package.json`. To use Git instead, start with these commands.

```sh
git clone --depth 1 --branch work/braid-multiplayer-compat https://github.com/APPARANYX/bound-by-glory.git
cd bound-by-glory/braid/multiplayer
```

Both versions use the same npm commands. Install with `npm ci` (or `npm install`). The only npm runtime dependency is `ws`.

```sh
npm ci
npm test
npm start
```

Open <http://127.0.0.1:8787> on the host. This local check needs no credentials. Open another tab and pick the same faction and squad for a second soldier. The first connection starts the clock. Press Ctrl+C in the terminal to stop.

## Invite players over HTTPS

Use a hostname that reaches the host and a certificate trusted by all players. Keep the key outside the game folder. Choose **one** setup below after installing. Setup writes a fresh, random join code and settings to a private `.env` in the current folder. It refuses to overwrite an existing file. The server reads this file at startup. Environment variables set by the host take precedence.

**Direct TLS** works when the machine already has a certificate. Replace the example hostname and both paths. The URL port sets the listening port. Make that TCP port reachable by invited players.

```sh
npm run setup -- https://play.example.com:8787 /absolute/fullchain.pem /absolute/privkey.pem
npm start
```

**Local HTTPS proxy** keeps Node on loopback and lets the proxy manage certificates. Replace the example hostname. With an existing Caddy installation on the same machine, a site block can be as small as the following.

```caddyfile
play.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

```sh
npm run setup -- https://play.example.com
npm start
```

The proxy must forward the whole origin including WebSocket upgrades on `/battle` and preserve the browser Origin header. A static web host alone cannot run the simulation. Use a dedicated origin, with no path prefix. Do not serve the extracted folder with a file server.

Share the HTTPS address and the value of `BRAID_CODE` privately. Never send the entire settings file or certificate key. The join code controls entry to the match and voice. The lobby, assets and aggregate `/status` remain available without a code. There are no accounts, bans or public matchmaking. Keep the service on a trusted network or behind your own access controls. Rotate the code by editing the file and restarting between rounds. Keep it at least 12 characters. Renew certificates outside this app and restart direct TLS after renewal.

## Play

Choose US Army or German Army and the same squad number as friends, or let the server assign an open seat. Each squad holds eight soldiers including one medic. The 500 m meeting map starts with 25 squads per side. Unclaimed soldiers fight under BRAID AI. There is no queue. A disconnect hands the soldier back. When wounded, wait for a medic or take another unoccupied ally. A full side may have no replacement available. Friendly fire applies.

| Action                       | Control                                              |
| ---------------------------- | ---------------------------------------------------- |
| Move and sprint              | WASD and Shift                                       |
| Aim, fire and steady         | Mouse, left button and right button                  |
| Change stance                | C crouches and Z goes prone. Press again to stand.   |
| Aid a nearby ally as a medic | Stand still within 1.6 m and hold E                  |
| Zoom and map                 | Wheel and M, or tap the score                        |
| Local voice                  | Hold V. Both sides can hear within 35 m.             |
| Squad radio                  | Hold B. Only living squadmates on your side hear it. |

Touch controls use a movement stick and an aiming stick. Push the aim stick past its firing ring to shoot. Tap Enable mic once to allow capture, then hold a channel. Mic access starts off. Mute incoming silences playback. Disable mic releases the input device. Lost focus, incapacity or disconnect stops transmission. The server relays short audio frames without writing them to disk. HTTPS protects the connection to the host. The host can access speech. Up to four simultaneous speakers reach each listener, including at most three local voices.

The host can opt into personal views by setting `BRAID_G8_VISIBILITY=1` before starting a private round. Use the bundled client. Older clients cannot join that round. A hollow diamond on the map shows the last personal sighting for up to five simulation seconds. A stalled view clears after 250 ms and waits for a fresh update. To restore the original 500 m room, stop the host, unset the variable and restart. The switch does not change the map or enable a spectator view.

With personal views enabled, set `BRAID_MAP_METRES` to `2000` or `5000` to select the seeded Countryside map. The host decides the map before anyone joins. Leave it unset for Meeting. To roll back, unset both map and personal-view settings and restart. A legacy client cannot represent the large maps.

The loopback runner accepts `--size=2000` or `--size=5000` after the seat count and seconds. Pair `--wide-control --fixed` with `--personal --fixed` for the same map. The control is available only in a local diagnostic. The runner reports actual map size, gap samples, missing updates and worker memory. A script does not establish browser performance or identical input receipt.

For each scripted seat, `byClient` reports snapshot bytes, frames, missing ticks and the longest interval between measured receipts (null for fewer than two). The measurement includes `firstTick` through `lastTick`. In-flight snapshots have up to one second to arrive after sampling stops. This drain adds no simulation samples or extra ticks. Snapshot byte counts exclude voice. Overall downstream throughput counts socket payloads including voice received during the wall-clock interval only.

The loopback runner also reports `inputEvidence.before` and `after`. These are cumulative SHA-256 fingerprints of selected controller requests by simulated body index and host tick, including idle and inactive seats. They include the warm-up prefix and reset with the room. Match both tick boundaries and digests for paired runs on the same build, seed and setup. A mismatch leaves input matching open. A digest does not record each incoming socket message, prove world-state equivalence or certify a physical comparison. Row capture is included in step cost; the separate `digestP95Ms` measures digest processing outside that interval. No input rows or digests are sent to players or public status.

For an opt-in paired diagnostic, add the **same** `--warmup-ticks=N` (2–600) to both fixed assigned-mode runs. Select the warm-up boundary before collecting results. The join and first view for every seat must complete by that host tick; otherwise the run fails. The measurement includes exactly the next ten host ticks per requested second. Missing or discontinuous host boundaries, a changed round or a timeout fail rather than shifting the sample window. The report includes `windowMode`, `warmupTicks` and `requestedTicks`; `seconds` still measures elapsed wall time, not a promised duration. Matching tick windows alone do not establish matched inputs; compare both cumulative digests and retain the independent wall-duration and delivery gates. Ordinary wall-time runs are unchanged.

The battle ends on elimination or at 15 minutes. Each held objective scores 20 points, plus a point per enemy killed or down. Everyone returns to the lobby. The room resets when empty. Set `BRAID_SQUADS` (1–25 per side), `BRAID_SECONDS` (1–3600) or `BRAID_SEED` in the host environment before startup to change these defaults. Multiplayer mode stays isolated from the solo game.

## Verify and update

`npm test` runs the runtime, voice, room and socket tests. The optional `npm run load -- 400 90` creates a **separate loopback room** with 400 scripted connections, movement, combat on sight and 13 synthetic audio sources. Use `npm run load -- 4 30` for four clients with AI filling the remaining seats. Append `--volley` to exercise synchronized gunfire, including friendly casualties. These are short local checks. The results exclude browser rendering, asset download, TLS and internet conditions. Ten steps per second is the real-time target. Watch the 95th-percentile frame gap and skipped frames too.

For Git updates, stop the server, run `git pull --ff-only`, then repeat the install and test commands. For ZIP updates, extract to a new folder and move your private settings across. Do not mix versions mid-round.

Repository maintainers can build the ZIP from the repository root with `python3 scripts/package_braid_server.py BRAID-Server.zip`. The archive excludes private audio, TLS credentials, dependencies and local settings.
