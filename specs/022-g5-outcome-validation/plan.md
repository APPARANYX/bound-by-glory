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

## Results: the battles of G5h

57 moments in 25 of the 27 battles. In the other two no place was weaker than the main objective. "Straight" and "by way" are the two ways of the review.

| Question                                         | What came out                                                                                                                             | Holds     |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Are his travel times right?                      | 14 of 155 squads were at the first place within 4/3 of the estimate, 18 within 360 s. Straight: 32 and 66                                 | No        |
| Is the weaker place really weaker?               | At 54 of 57 moments. 11 of the enemy within 100 m of it in the middle case, 22 of the main objective. Within 50 m: 50 of 57, 5 against 12 | Yes       |
| Is going there first better than going straight? | 137 s worse (56 to 214 s). Better 14 times, worse 30, no difference 13. 5 more men lost for the same killed (1 to 9)                      | No, worse |
| Is it better than what he did?                   | 112 s worse (44 to 173 s)                                                                                                                 | No, worse |
| Do his figures tell when it is better?           | No: -0.16 (-0.45 to 0.17)                                                                                                                 | No        |

The squads did not get there because they did not get away. 142 of the 155 were in a fight, and an order to go elsewhere does not end one. 36 of the 57 ended with his own rules calling the attack on the first place failed, after 93 s in the middle case.

### Two more ways, tried on the same battles

Neither was in the table above. Both came out of these results and out of what Ivan said about them on 2026-12-31, so they are ideas to be checked on the fresh battles, not findings.

- **Committed.** The squads really leave: they do not stop for a fight until they are inside, and his rules do not call it failed for 240 s.
- **A drop.** "What about airborne drops?" He goes on with his attack, and one squad from his reinforcements jumps on the weaker place, as soon as the game's own rules let him pay for it (25 Support Points), within two minutes. A second version drops as many squads as he has men for, up to four, for the price of one: "they can be multiples of it". The game has only drops of one squad today.

Each against what he did, over all 57 moments:

| Way                 | Worth, s (range)    | Men (range)    | Better | Worse | Same | First place taken |
| ------------------- | ------------------- | -------------- | ------ | ----- | ---- | ----------------- |
| By way, as reviewed | -112 (-173 to -44)  | -5 (-8 to -2)  | 14     | 27    | 16   | 27                |
| By way, committed   | 54 (-55 to 158)     | 1 (-6 to 8)    | 23     | 23    | 11   | 39                |
| One squad dropped   | **99 (32 to 168)**  | **6 (3 to 9)** | 19     | 9     | 29   | 30                |
| All he has dropped  | **115 (62 to 180)** | **6 (3 to 8)** | 19     | 9     | 29   | 32                |
| What he did         |                     |                |        |       |      | 17                |

- Leaving a fight for good is no worse than staying in it, and no better. In 11 of the 57 nobody of those squads was left at the end.
- He could pay for a drop at 32 of the 57 moments, 25 of 30 in the first 200 s and 2 of 15 after 400 s. In the three he was asked about afterwards the points had gone to other support. Where he dropped, it was worth 182 s and 11 men, and he had the place at 27 of 32 moments, 44 s after the review in the middle case, against 13.
- More than one squad was no better than one: 17 s (-23 to 61).
- Men are counted on their feet, so part of the gain in men is the squad itself, which came from his reserve. The count for the fresh battles includes the reserve.
- One of the 57 places is in range of the enemy's flak in the game. These battles have no flak.

## The rule for the fresh battles

Written before any of them was fought:

> When a review finds a place weaker than the main objective, he drops one squad on it as soon as he can pay for it, within two minutes, and goes on with his attack.

It holds if it is worth more than what he did over its whole range, over all moments, whether he could pay or not. The same battles answer the five questions above again for the review as it is. The bigger drop is fought beside it, to see whether the second and third squad add anything.

The battles above were fought before [#1406](https://github.com/APPARANYX/bound-by-glory/pull/1406) to [#1409](https://github.com/APPARANYX/bound-by-glory/pull/1409) changed the fighting itself: suppressive fire wounds, men carry a basic load, a comrade's fall shakes them, and a nest's gun is shielded. The fresh battles are fought in the game with those rules, since that is the game he would drop a squad in. If the rule holds there, it holds for more than the battles it came from.
