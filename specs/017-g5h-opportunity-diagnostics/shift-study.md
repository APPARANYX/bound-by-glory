# Would it pay to send men elsewhere?

Ivan chose this prototype on 2026-12-30, before any change to how the generals shift: let the review estimate marches from the map, let squads in contact and objectives nobody has looked at count, and see whether going elsewhere would have paid.

**Answer.** Yes for reinforcing, hardly for taking another objective. In 27 full battles a side lost an objective 64 times. It was warned every time, and 21 times a spare squad could have been back before it fell. In 18 of those 21 that squad was in a firefight, which today's rules forbid it to leave. Sending a squad to take something else found the place empty in 22 of 212 cases.

It is a study on paper. `braid/shift-study.cjs` plays a battle as it is, notes every 5 s what each general believes and what is true, and judges afterwards. No game file loads it and no battle changes.

## What was asked at each moment

- **March**: straight distance over 1.5 m/s. Against 942 reported walks the estimate is right in the middle (1.03 times the real time), but one walk in ten takes more than three times as long.
- **In a firefight**: 60 m back first, the length of the pull-back the generals already order, then the march.
- **Who can go**: one squad of the attack, if the ones that stay are still as many as the enemy groups reported in front of them. Or the whole attack. Reserve, garrisons and squads in distress stay.
- **What it found**: who really stood within 50 m of the objective when the squad would have arrived.

27 battles of 1,200 s, both sides, the maps and seeds of the [census](findings.md) without its recon repeats. No held-out seed.

## Reinforcing an objective of his

| Objectives lost | 64 |
| --- | --- |
| He had been told of the enemy there in the 3 minutes before | 64 |
| A spare squad could have been back in time | 21 |
| The same if every march takes half as long again | 18 |
| That squad was in contact and would have had to break off | 18 of 21 |
| The attack it would have left did not take its own objective within 3 minutes | 14 of 21 |
| With the squad he would have had as many men there as the enemy, and without it not | 6 of 21 |
| He had as many men there already and lost it all the same | 7 of 21 |

## Taking another objective

One squad, 212 cases where the arrival can be judged:

| What he believed of it | Cases | Empty | Up to 4 enemies | Held |
| --- | --- | --- | --- | --- |
| Reported empty | 38 | 9 | 8 | 21 |
| Nobody had looked | 75 | 13 | 6 | 56 |
| One enemy group reported | 99 | 0 | 8 | 91 |

He never took one of the 13 unseen, empty ones later in the battle. 14 of all 22 were on Twin Valleys. Moving the whole attack is no better: empty in 18 of 171.

## What it means for a change to the live general

1. **Reinforce first.** That is where the losses are. Taking another objective comes second, and only one reported empty or not looked at.
2. **Contact must not forbid it.** Otherwise 18 of the 21 are lost.
3. **Not having looked must not forbid it either.** He knows from his map where every objective is. What he lacks is how strongly it is held, and unseen ones stood empty more often than reported ones with an enemy group.
4. **Rally farther than 60 m.** None of 331 pull-backs the generals ordered had its squad out of contact a minute later. The enemy sees farther than that. They lost 0.47 men a minute against 0.40 for squads left in the attack, so breaking off costs little more than staying. That is not a fair trial, since he pulls back the squads that are worst off.
5. **He counts the enemy too low.** One reported enemy group stood for 27 men within 100 m of the objective in the middle case, two for 39, three for 52. Three squads against "two groups" is usually not three against two. In half of the 250 cases his attack was outnumbered before anyone left. A rule on who can be spared needs a more careful count.
6. **Commit.** A squad that turns round again pays for breaking off and gets nothing. Once it goes, it goes until it arrives or the objective has fallen.

## Limits

- What stood there is what stood there in a battle where no squad came. The enemy would have reacted, and the front the squad left could have given way.
- Empty on arrival is not a capture, and being back in time is not a successful defense. Only head-to-head battles can show that he plays better.
- Same general on both sides, 27 battles. Counts, not rates with error bars.

## Reproduction

```
node braid/shift-study-check.cjs                         # controlled cases
node braid/shift-study.cjs landing:132                   # one battle, both sides
node braid/shift-study.cjs landing:132 --json > a.json   # keep the notes
node braid/shift-study.cjs --merge a.json b.json         # judge several together
```
