# Were the comparisons right? Method and results

**Answer.** Not in yet. What follows was written before any of the battles was judged.

## Method

- `braid/opportunity-trials.cjs` plays a battle, takes its reviews from the record of `g5Estimates`, and plays it again twice for each review, up to 360 s after it.
- Which reviews: for each side the first one with a comparison and the first one at least 240 s later. Of several objectives, the one with the least extra travel. The choice is made before anything is fought.
- From that moment his plan is replaced by the way that is being tried. His squads break off as they do for his next move ([spec 020](../020-general-next-move/spec.md)): they do not stop for a fight on the way until they are near the objective. When he makes another plan for any other reason than a failed attack, the way is put back.
- Worth of a way: for 360 s, each second an objective is his counts one, each second it is the enemy's counts minus one. Losses are kept beside it.
- Ranges are the middle 95% over whole battles drawn again at random, since two moments of one battle are not independent.
- Battles: the 27 different ones of G5h (ten maps, seeds 132 to 134 and Twin Valleys 4). Fresh ones to confirm: the same ten maps, seeds 167 to 169. Nobody looks at those before the rule is written here.

## What counts, written down first

| Question                                         | Right when                                                                                                                                                                              |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Are his travel times right?                      | Half of the squads or more are there within 4/3 of the estimate, and the middle one took 3/4 to 4/3 of it                                                                               |
| Is the weaker place really weaker?               | At 3 of 4 moments fewer enemies stand within 100 m of it than of the main objective                                                                                                     |
| Is going there first better than going straight? | The mean difference in worth is above zero over its whole range. Below zero over its whole range: worse. Else: no difference shown                                                      |
| Is it better than what he did?                   | The same, against the original battle                                                                                                                                                   |
| Do his figures tell when it is better?           | What the review promises (the seconds each objective would be his if it fell on arrival) goes up together with what came of it: the rank correlation is above zero over its whole range |
| Is there a rule for G5j?                         | One rule at most, written here first, better than what he did over its whole range on the fresh battles                                                                                 |

G5j may start on the review as it is only if the fourth and the fifth hold on the fresh battles, or on a rule only if the last one does.
