# G5h findings: why the opportunity review never compares anything

**Answer.** The reports are good enough to notice an opportunity. They can hardly ever prove the walks the review asks for. A comparison needs three fresh walks at once, each with its exposure measured, and the rules for measuring exposure throw away every walk longer than 30 s. In 30 full battles no stop ever had even one of its two walks proven. On Twin Valleys and Countryside a comparison is impossible whatever happens in the battle.

**G5i is not ready to start.** It would have no comparison to validate. See [what would have to change](#what-would-have-to-change).

## The original result

| Twin Valleys, seed 4, 360 s | Commitments | Eligible |
| --- | --- | --- |
| G5g head `7872d34c`, as Kit ran it | 13 | 0 |
| Base of this slice `bafa77e4` | 12 | 0 |
| This slice, same battle | 12 kept, 14 reviews | 0 |

Kit's result reproduces exactly. The current base has one commitment fewer because later merges changed the course of the battle. Two of the 14 reviews were replaced within the same decision (a plan done, then the next objective), so neither the brief nor G5g's observer ever showed them.

## Natural battles

30 battles of 1,200 s, both sides, development seeds 132 to 134 and Twin Valleys 4, on ten maps: three each on Port, Landing, Close village, Bocage and Meeting, two each on Countryside, Strongpoint, Defense and Village, four on Twin Valleys, and repeats of Twin Valleys 4, Twin Valleys 132 and Port 132 with `airRecon=1`. (Close village is the map `urban-village`.) No held-out seed was run.

| | Both sides |
| --- | --- |
| Reviews | 1,246 (1,167 kept, 79 replaced at once) |
| Stopped: main objective already held | 634 |
| Stopped: direct attack vetoed by the general's own rules | 339 |
| Stopped: opening plan, no reports yet | 60 |
| Stopped: no other objective left to take | 47 |
| Went on to weigh the stops | 166 |
| Stops proposed, over all reviews | 868 (92 legal) |
| **Eligible comparisons** | **0** |

US and German generals stop for the same reasons in much the same proportions.

### What each stop lacked, every condition tested by itself

| Condition that failed | Stops of 868 | |
| --- | --- | --- |
| No proven walk from the squads to the stop | 868 | 645 of them because the squads were at no named place |
| No proven walk from the stop to the main objective | 868 | no review found one reported |
| Different squads than the direct attack | 546 | |
| Main effort below 60% of reported power, or power unknown | 471 | |
| A squad of it in contact | 461 | |
| Nobody has the stop in sight | 340 | 200 of 228 on Twin Valleys |
| Farther than 300 m | 281 | |
| Not weaker than the main objective | 255 | |
| Not weaker than the objective under attack | 181 | |
| No squad free to go | 167 | |

A stop usually fails several, so these add up to more than 868. No stop failed only the walks.

### Between commitments

Once a second the census asked each general whether his reports could support a comparison, with no plan being weighed. Of 72,060 answers:

| | Share |
| --- | --- |
| Main objective held, nothing to postpone | 46% |
| **A weaker stop in sight, but no walk reported from it to the main objective** | **22%** |
| Main objective in sight, no stop weaker than it | 13% |
| No stop in sight | 12% |
| Main objective not in sight, or reported empty | 7% |
| Evidence complete | 0 |

This count is generous. It asks only that a walk was reported in the last 30 s, not that its exposure was measured, and it does not ask which squads are free to go. Even so no second of any battle had all of it. So the timing of the reviews is not the cause, and measuring exposure better would not be enough by itself.

## Root cause

1. **A walk over 30 s can never count.** Exposure is measured against one enemy seen before the man leaves ([G3c](../003-g3c-foot-exposure/spec.md)). That sighting expires after 30 s, so by the time a longer walk ends its exposure is unknown, and G5g needs it known. Of 1,149 reported walks, 1,000 took longer than 30 s. One had its exposure measured. The general's own check allows walks of up to 150 s, so most of that range is unreachable.
2. **The maps are larger than that.** The fastest man there can be, on a road all the way, covers less than 162 m in 30 s. The best three walks for a comparison are at least 373 m on Twin Valleys and 287 m on Countryside. Of 20 maps with two seeds each, 12 of 40 have any three walks within that ceiling. At the ordinary run of 2.8 m/s none has.
3. **The proof comes after the fact.** The walk from the stop to the main objective is proven only when his own men have just made it. The stop is by definition not his. The squads must also be standing at a named place while others have already walked from there to both objectives.

Each rule is sound by itself and was specified on purpose. Together they cannot be met. The controlled G5g case passes because its walks take 12, 18 and 24 s.

**This reaches beyond G5g.** The live general needs the same proof to move his attack to another objective. In six further battles 0 of 201 such proposals were legal. Most failed an earlier rule first, but none could have passed this one on a large map. That is live behavior, so this slice reports it and does not touch it.

## Every suspect

| Suspect | Verdict |
| --- | --- |
| Missing or stale reports | Part of it. 340 of 868 stops out of sight, 43 with a stale report from a squad that would go |
| Too little reconnaissance | Yes on Twin Valleys. An `airRecon` reading does not count as a sighting, and the three battles with it gave 0 as well |
| Discovery and ownership of objectives | Works. The main objective is held almost half the time, and then there is nothing to postpone |
| Missing route relationships | **Main cause** |
| Too strict filtering | The rules one by one are legitimate. The walk rules together cannot be met |
| Timing of the review | Not the cause: no second of any battle had the evidence |
| Support Points account | Works. Never missing. Funding was never worked out because no travel time was known |
| Flags and their order | Work, in the Lab's options and in the game's own option reader and worker |
| Scenario | Twin Valleys and Countryside can never give a comparison |
| State lost | Found and fixed in the record: 79 reviews replaced within one decision. None was eligible |
| No opportunity there | Not the cause. A weaker stop was in sight 22% of the time |

## What was changed

- The record of each review, off by default (`g5Diagnostics`), and the offline census.
- Reviews replaced within one decision are now kept. This was the one defect inside the G5g observer.
- A walk that was reported complete but without exposure is named "exposure not measured". G5c shows it as `complete`, which reads like a success.
- The review's own rules, texts and results are unchanged. No condition was loosened to raise the count.

## Examples

**Countryside 132, US, 278 s, after losing B.** The nearest to a real opportunity. He believes C almost empty (0.06, seen 2.3 s ago) and B defended (0.71, seen 1.9 s ago). The same two squads would go to either. He attacks C. No comparison, because one of the squads is in contact, which vetoes the direct attack, and because no walk to C, to B or from C to B was reported.

**Bocage 132, US, 107 s.** All three objectives in sight 1.8 s ago: A 1.40, B 1.85, C 1.85. A is the weaker first stop, for the same two squads. Both are in contact and between places, so no walk starts where they are.

**Twin Valleys 4, German, 161 s.** Attacking B (0.97). None of the four other objectives in sight, three beyond 300 m, no walks.

Print them with `node braid/opportunity-census.cjs countryside:132 --trace`. The table of conditions set aside comes from `--json` results put together with `--merge`.

## Cost and equivalence

- 0.25 ms a review at the median, 0.9 ms at worst, 2.5 ms in 200 s of Meeting (about 0.02% of its computing time). Off, nothing is computed.
- Twin Valleys 4 for 3,600 ticks: identical with the record on, off and omitted (`3d9d7ac4…`). G5g's own digest equals the base before this slice (`ad04f810…`).

## Limits

- Battles with the same general on both sides, and 30 of them. The counts describe these battles, they are not rates with error bars.
- The conditions are tested on the squads he proposed. Other squads could fail differently.
- Capture and retention: 71 samples in 30 battles, 34 captured, 29 held for 60 s, one window cut short. Too few and too mixed for odds, and none concerns a comparison.
- The record has no display in Defold. It is in the HQ brief and in the census.

## What would have to change

The census kept 913 of the 1,246 reviews in full, with 674 stops. Setting conditions aside one group at a time shows how many of those stops would have had nothing else against them. This is a question to the record. It is not a comparison and not a result.

| Set aside | Stops left | In battles |
| --- | --- | --- |
| The walks | 0 | 0 of 30 |
| The walks and the rules for ordering a shift (contact, distance, weaker than the current axis) | 16 | 8 of 30 |
| Those, and that the same squads must go from the same place | 30 | 16 of 30 |

So the walks are the main cause, but mending them alone would still give nothing. The review holds a judgement about timing to the rules for giving an order. None of the following is G5h, and each needs Ivan's word.

1. **Recommended, both together: a march estimate, and a review that is not bound by the order rules.** A general knows his map. Distance over marching pace gives him a travel time without anyone having walked it. It must be labelled an estimate, with exposure unknown. And a squad in contact, or a stop too far to shift to right now, should keep vetoing the order but not the question whether going there first would have been better. Both feed only the review. On these battles that is 16 stops to look at instead of 0, which is few, so more battles would be needed.
2. **Look before choosing.** On Twin Valleys most stops are out of sight. Count a recon reading as a dated sighting of unknown strength, or send scouts.
3. **Separately, live behavior:** decide whether a walk over 30 s should ever prove a shift. That changes how both generals fight and needs its own slice, switch and head-to-head test.

Ivan chose 1 on 2026-12-30, as a prototype on paper. [The study](shift-study.md) has the answer, and it points at reinforcing before taking.

After 1 the census can be run again on the same battles. G5i makes sense once it shows eligible comparisons in several independent battles.
