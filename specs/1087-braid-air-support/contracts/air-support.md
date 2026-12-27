# Air-support seam
A scoped general may submit a request for a scenario-available support type, with own-report provenance; the world validates force identity, bounds, flags, budget, epoch and duplicate id and returns an accepted scheduled receipt or rejection. World is sole clock and effect owner; renderer observes phase/transform/effect events but never schedules damage or spawns money/manpower. General sees its own request/availability and ordinary reports, not victim or hidden enemy coordinates. Each completed/aborted request has one terminal receipt. Off flags remove the new request route/queue; no RNG or state changes. A2 world adapter: `requestAirSupport(forceId, {epoch, id, kind: 'bomb', x, z})` returns an immutable-by-copy scheduled receipt or null. `airSupportResult(forceId, id, epoch)` returns the same scoped terminal acknowledgement by value after exit or abort, without casualties or target data. Each faction gets one provisional game support slot; the master switch and at least one available mission must be strictly true. A test demo uses a public map point and never changes general policy.

## A3 drop

`kind: 'drop'` requires `airSupport`, `airDrop`, the reinforcement pool and a squad of 1–16. A retry must match kind, epoch, side, id and coordinates. Bombing and drops share the existing single sortie per faction. A drop holds one squad from the ordinary pool and its runtime capacity. The world validates a complete formation before release and again at touchdown. On failure or abort, the world releases held manpower and capacity without refunding the sortie. An epoch change clears the sortie ledger. New requests follow the world clock even during a direct AI reset.

Only a successful arrival creates a ground squad through the existing arrival path. Visual passengers never receive orders. The map shows the whole descent. In a soldier view, ground shadows and the final quarter of descent require line of sight. The canopy alone fades with height. The general has no live air request path in this slice.

## A4 fighter

`kind: 'strafe'` requires `airSupport` and `airStrafe`. It spends the same single scenario slot as bombing or a drop. The world schedules three game bursts of five rounds from each fighter, with no target search. Each resolved event uses the common direct-fire resolver for line of sight, body intersection and consequences. The height-aware terrain test accounts for tank hulls without invoking the horizontal player-only tank check. A passing aircraft supplies no ground contact. Only the viewer's normal shot/impact pipeline emits tracers and impacts. No passenger, ground shooter, bomb or strike-specific damage writer is created.

## A5 offline caller and proposed adapter

Only the Node check imports `braid/tactics/force/air-general.cjs`. Its inputs are an issued objective, a scoped list of own squad IDs and delivered reports, the side's belief, a dated availability publication and the HQ ledger. `consider` records one air request or follows its receipt. `matchesReport` checks the request against an independently supplied view before dispatch. World charging still happens through the existing adapter. A terminal acknowledgement contains no hit truth. Observation requires a later report.

The provisional game policy uses a fighter for one local track, bombing for multiple distinct tracks when available, or a paid transport for a depleted defending squad with no reported local contact. The offensive options require current friendly reports with a 65-unit exclusion. No reserve assignment changes. These are design choices for review, not calibrated parameters.

### Live dependencies
- Agree ownership with #1238 before changing the existing force table, scoped adapter or artillery decision. T006 and T008 remain open until Kit signs off.
- Publish a current, side-only world availability view, bind request and result to the active HQ, recheck provenance and run both artillery and air through one decision. Require the reciprocal `holdsSupport` check for pending support. Test normal respawn competition.
- Keep `airGeneral` absent by default. The prototype does not install a command, query switch, callback or alternate battle path. Natural decision and performance evidence must come from the eventual integrated head.
