# Contracts

This feature has no external network, file-format, CLI, or UI API contract. Its public surfaces are the existing in-page `BattleAgent` observation API (unchanged) and the runtime query flags listed in [plan.md](../plan.md).

Runtime contracts that must remain true:

- `?agentBridge=1` observations remain read-only except for the documented presentation camera.
- No new battle-page query flag is required to observe a fix. Each behavior flag only selects the old or new behavior for A/B validation.
- `?loopDiagnostics=0` restores the prior diagnostics classification/output; it does not alter gameplay state.
- `BattleAgent.call('engagement')`, `reactions`, `find`, `diagnostics`, and `timeline` keep their existing shapes. Any additional diagnostics provenance must be additive.

Validation scenarios and commands live in [quickstart.md](../quickstart.md).
