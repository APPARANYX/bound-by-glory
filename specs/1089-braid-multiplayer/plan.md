# Implementation plan

Use the BRAID branch under #905. One Node host serves a small client with the existing terrain painter and soldier sheets. A worker owns one seeded World, including its simulation clock. It grants exclusive soldier indices to connections and uses the normal intent path for each. Keep the existing single-player API and scheduler defaults intact. No changes to the AI controller, orders, tactics, weapons or generators.

The fixed-step worker supplies per-seat snapshots and authoritative voice membership to the socket loop. Full snapshots can be dropped independently for a slow reader. The host coalesces movement while retaining short trigger taps. It cannot accept target health, position, faction changes or voice recipient lists from the wire. The voice relay forwards short encoded frames only to eligible listeners. Match traffic and voice share one authenticated WebSocket per participant. This keeps setup small for the private field test. Retransmission delays under loss and high talker density require separate WAN measurements.

The host defaults to a private local process. An operator can provide an HTTPS origin with a reverse proxy and a join code for network play. No credentials are embedded. The room clears when empty. Simultaneous browser and microphone checks belong to Kit. The Node checks cover seat capacity, rollback, client isolation, traffic and timing. The server has no dependency on a PHP deployment.

## Constitution check

The only extra writer supplies a player's input to the existing decision owner for a reserved body. World is authoritative, and the renderer receives filtered poses. Opt in only through the dedicated host. Each requirement maps to a test or explicit pending physical check. No legacy changes, deployment, merge or published capacity claim are part of this work.
