# Plan

## Design

- **The flight** (`braid/air-support.js`, `reserveDrop()` in `braid/world.js`). A request may carry `squads`. The reservation holds all the men, and the price is paid once. `field()` looks for clear ground from the middle of the place outwards, 60 m at the most, out of the flak's range, before anything is paid. Two squads of eight jump from a plane, and a second plane flies 22 m beside the first. `steer()` corrects each man on his way down, as before, and once more when he touches the ground. `landSticks()` brings each squad in through `arrive()`, the way every fresh squad enters. The receipt names the squads that landed.
- **Place and size** (`wantDrop()` in `braid/tactics/force/tactics.js`). From `opposition()`, `ownerOf()` and `mainObjective()`, which he already goes by. It writes a wish in his ledger: the place, how many men, and the report that shows it. It sends nobody.
- **His means** (`flightFor()` in `braid/air-general.js`). His points, his reserve, the cooldown and the next income are his own accounts. A flight is a pick of the one support decision that was there before. The world makes the same decision again from its own copy of his picture before it accepts the request (`matchesReport()`).
- **The wait** (`ledger.flight`, `awaited()` in the world's account). A floor under his points while it lasts, as `supportBudget` has for a tank. Every other purchase asks the account first, so none needs a rule of its own. After a flight, a refusal or a wait he saves for no other for three minutes.
- **After the landing** (`landings()`). The squads get an errand, as `sendToFree()` gives to a squad that goes to hold a free objective, only that this one is an attack. The one order loop sends the order. They do not make him weigh his plan again, for they are no part of it.

One thing he does not do: he never looks at who really stands there. The numbers behind the sizes come from battles that were counted afterwards.

## The sizes

From spec 022, 65 moments of 31 battles, the enemy within 50 m of the weaker place when a flight would land: nobody's yet, 2 in the middle case and 8 at most, so 16 men. The enemy's, 11 in the middle case and 19 in three cases of four, so 24. Where a squad of his has them clearly in sight (`opposition()` of 1 or more), 32.

`WAIT_S` is Ivan's "reasonable wait": one minute. It was two at first, and the battles below are why it is not.

## What the battles say

Whole battles, one side with the option and the other without it, against the same battle with neither. The figure is objective-seconds: his objectives less the enemy's, added up over the battle, compared with the battle without. "Took" is a flight whose place was his afterwards. The final rules are those of 1b362509.

| Battles                                   | Length  | Sides | Better | Worse | Same | Mean (95%)       | Flights | Took |
| ----------------------------------------- | ------- | ----- | ------ | ----- | ---- | ---------------- | ------- | ---- |
| 15 on seeds used before, first version    | 600 s   | 30    | 12     | 3     | 15   | +285             | 16      | 13   |
| 19 on fresh seeds 170 to 174, final rules | 1,200 s | 38    | 10     | 5     | 23   | +481 (92 to 874) | 16      | 14   |
| 20 on fresh seeds 172 to 182, final rules | 600 s   | 40    | 11     | 4     | 25   | +106 (0 to 210)  | 16      | 15   |

Seeds 170 to 174 also decided the length of the wait, so only the last row was never used to choose anything. Its gain is small: the interval ends at nothing. "Same" is mostly a battle in which he saw no place worth a flight.

By map, the two rows with the final rules together:

| Map          | Sides | Flights | Took | Better | Worse |
| ------------ | ----- | ------- | ---- | ------ | ----- |
| meeting      | 26    | 6       | 4    | 1      | 5     |
| countryside  | 26    | 14      | 13   | 10     | 2     |
| village      | 8     | 4       | 4    | 4      | 0     |
| strongpoint  | 8     | 4       | 4    | 4      | 0     |
| twin-valleys | 8     | 4       | 4    | 2      | 2     |
| defense      | 2     | 0       | 0    | 0      | 0     |

- **It is a risk.** The men come out of the reserve, so for a while no fresh squad comes by road. The worst battles are those: countryside 170 (American side, 2,200 objective-seconds worse) took its place with 16 men and then had none left when the enemy's fresh squads came.
- **On the meeting map it has not paid**: worse in five battles of six.
- **On the attack maps it shifts the balance.** In `village` and `strongpoint` the American side flies in the first 45 seconds and was better off every time. The German side did not fly there.
- **Thirty-two men never came together.** All 32 flights of the final rules brought 16 or 24. The reserve starts at 16 and grows by one man for each objective every 20 s, and the road squads draw on it too.

### Why the wait is one minute

With two minutes, and the reserve held back for the flight, the battles on seeds 170 to 174 showed the fault: he lost meeting 172 and 173, which he wins without waiting. The enemy at the place went from 5 to 7 men to 24 while he saved. So the wait is a minute at the most, squads by road are never held back for it, and he does not wait for men while the front is a squad short. Both battles are won again. All 19 battles with the longer wait: 10 better, 7 worse, 21 the same, +270 (-288 to 731).

Tools and raw results are outside the repository, with the project's files (`braid-generals/tools/g5j`, `braid-generals/results/g5j`). None of these battles had the radio changes of #1429.
