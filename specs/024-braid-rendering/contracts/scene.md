# Proposed scene contract

The contract joins existing maps, campaign missions, Mission Builder and Hinterland. This is design material. No new file type is accepted by the game in this PR.

## Required operations

| Operation | Input | Result or failure |
|---|---|---|
| Resolve | Source namespace, source version, original key, optional variant | Canonical definition and variant or a precise unresolved-reference error. No nearest-name guessing. |
| Normalize | Placement, source coordinate convention, dimensions and version | World transform and stable ID. Reject invalid scale, non-finite values, unresolved parents or cycles. |
| Project visuals | Valid scene revision, camera, time, device capabilities | Ordered parts with resolved asset keys, transforms and visible bounds. Changing backend cannot change the part list except declared quality substitutions. |
| Project terrain | Valid scene revision and authorized state changes | Existing terrain inputs keyed by placement ID, plus explicit decorative exclusions. No dependency on frame decoding or tile residency. |
| Compare | Two normalized scenes and a fixed set of probes | Report differences by object, field, source, expected value and observed value. Keep omitted, additional and reordered parts distinct. |
| Convert to playable | Valid landscape, edits, pinned versions, requested size and device class | New validated mission or an itemized refusal. Preserve the original draft on both paths. Preview remains available for unsupported play sizes. |

## Coordinate and depth conventions

World space uses metres with +x east and +z north. For a north-west landscape of height H, convert (x, y) to (x, H − y). Transform direction vectors as well as positions, with named angle units and source conventions. Apply mirroring once. Normalize before chunk assignment or geometry queries. Keep a local pivot fixed when cropping and trimming transparent padding.

The accepted Defold pass order is the baseline. Map semantic part names to its actual passes and sorting policy, including occlusion rules. Use a stable placement and part ID for equal ties after existing depth semantics. A single hard-coded depth per whole object cannot represent both trunk and crown. Culling uses the union of animated art, shadows and physical bounds where relevant. Keep UI selection outside world sorting.

## Compatibility and faults

Legacy missions and landscape v1–v5 retain their readers. Pin the source generator to reproduce edits. Live state overrides only explicitly supported mutable fields. Report errors with source, version, object ID, field and reason. Broken aliases, missing required crops, impossible geometry, invalid objective sets, unsupported versions and cost overflow block playable export. Optional image failure may select a declared equivalent fallback. An unknown physical profile cannot become passable by default.

## Acceptance example

Place a tree beside a fence across a cell boundary. Load the same scene through each consumer. Rotate the camera where supported, move the viewport, change the crown, then evict and reload the cell. The instance ID, trunk position, terrain samples and visible fence order remain identical. At most one trunk and one shadow register for that placement.
