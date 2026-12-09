# Data Model: Combat ownership recovery

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

This feature changes state ownership and transitions, not storage. No database or persistent user data is involved.

## Entities and invariants

### Personal target (Perception-owned)

- **Fields**: target soldier id/reference; threat disposition; acquisition/tracking state already maintained by Perception.
- **Invariant**: personal knowledge, never copied to squadmates or cleared by the contact-role fix.
- **Readers**: Engagement contact report and contact-role facts; flee/trouble behavior.
- **Change here**: none. Acquisition behavior changes require a separately reproduced LOS defect.

### Combat contact report (Engagement-owned)

- **Inputs**: personal fire-line contact from men capable of fighting, suppression, incoming fire, and preparation state.
- **Invariant**: a terminal `fledPhase` man's target does not count as combat contact; real incoming fire still does.
- **Readers**: Meso at-base/reconstitution, controller contact skills, diagnostics.
- **Off switch**: `?fleeContact=0`.

### Soldier condition (Soldier-Mind-owned)

- **Fields**: stress, band, band-dwell times, peak, memory floor/held, recent dose and existing event state.
- **Invariant**: condition integration and band accounting continue through transport without enabling unrelated passenger behaviors; dismount cannot apply a long-gap jump.
- **Readers**: Engagement stress reactions, bridge readings, diagnostics.
- **Off switch**: `?passengerCondition=0`; `?nerveGainContract=0` for the separate gain-scaling contract.

### Adopted movement identity (Meso/controller-owned)

- **Fields**: controller action key, adopted movement envelope/key, `_fireteamDestination`, `_fireteamPublishKey`, `_fireteamAdoptedEnvelope`, resolver `orderDestination` as already owned.
- **Invariant**: transient stand-down does not destroy identity; a real owner change/release does. Release and replacement keys match symmetrically.
- **Writer**: existing Meso/controller publication paths only.
- **Off switch**: `?stableStandDown=0`.

### Persistent resolver order (Movement-Resolver-owned)

- **Fields**: order key/point, owner/source, publish-time signature, and owner release/replacement receipt state.
- **Invariant**: the resolver never re-stamps an adopted order on its own authority. It remains selected until its replacement or release is received through the owner path; a plan-serial change alone neither kills nor re-signs it. The resolver remains sole destination writer and does not invent a replacement from stale fields.
- **Off switch**: `?orderLifetime=0`.

### Loop alert record (diagnostics-owned)

- **Fields**: actor, kind, severity, time, goal kind, efficiency, travel/net progress, writer/source sequence, order-population change, stance reasons, retention/episode id.
- **Invariant**: survival/withdrawal regression, stable retreat, genuine oscillation and writer/authority churn are distinguishable. Real alerts are not suppressed.
- **Off switch**: `?loopDiagnostics=0` restores prior output; gameplay is unaffected.

## State transitions touched

```text
Contact role: personal target + eligible -> fire -> orient -> engage
              no personal target          -> existing suppress/watch/march choices

Terminal flee: run/wait/home + own target  -> no target-derived squad contact
               actual incoming fire       -> contact still reported
               at base + rearm            -> existing pooling/reconstitution path

Transport: boarding/embarked/disembarking -> condition tick only
           dismount                       -> normal soldier update, no elapsed-time jump

Movement identity: adopted move -> transient stand-down -> same identity resumed
                   real release/owner change -> stable hold/fallback -> next adoption

Persistent order: valid -> selectable
                  invalid/stale/released -> rejected before signature update
```

## Wire-map impact

No new mutable soldier/squad field or writer is planned. R4/R5 change the lifetime/validity of fields that existing owners already write. R6 adds diagnostics-only provenance. The implementation checks must prove `wire-map-baseline.json` does not grow.
