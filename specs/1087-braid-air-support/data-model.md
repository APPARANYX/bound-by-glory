# Data model (proposed)
- AirConfig: independently enabled feature flags, per-side scenario availability and bounded game support budget. Both playable clients enable all three mission types by default.
- AirRequest: epoch, requestId, side, type, report-derived objective/point and provenance. Accepted/rejected receipt is idempotent.
- AirMission: world-owned request, lifecycle enum, elapsed clock, reservation ledger reference, deterministic presentation events. Terminal mission cannot execute twice.
- AirDropPassenger: not a living ground actor while in flight; visual phase + legal arrival result; squad registration is atomic with paid reserve consumption. Terminal receipt prevents respawn duplication.
- AirPresentation: immutable event/snapshot with sprite key, heading, altitude, phase, normalized time; no gameplay truth changes. Effects separated into aircraft, shadow, straps, soldier, canopy, blast, dust and debris layers.
