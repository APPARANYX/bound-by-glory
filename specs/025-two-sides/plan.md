# Plan

Three small changes in the force's own loop (`braid/tactics/force/tactics.js`), and no new order path, timer or movement writer.

- `landings` ends the errand of a flight. It now also notes which squads go on and to what, in the ledger that already keeps his fresh squads (`freshAt`), and the plan is committed around them as it is around men who came by road.
- `fillEffort` takes those squads into the main attack at once, by `openWay`, his rule for a squad sent across his own map.
- `ledgerUpdate` and `planBroken` do not call that attack failed while they are on their way (`joining`, `JOIN_S` 90 s).

## Marks, written 2027-01-01 before the first battle on these seeds

Seeds 195 up. Every battle three ways: without flights, with them (`sizedDrop`), and with them and `twoSides`. The lead is objective-seconds, his less the enemy's. Only one side has the flights.

1. Landing, the Americans: with both options no more than 100 behind what they reach without flights.
2. All maps together: `twoSides` no worse than `sizedDrop` alone, and on no map worse by more than 300.
3. After a flight has won its place the main objective falls within 180 s more often than with `sizedDrop` alone.
4. Off or omitted: the same battle as on the base, man for man.

If 1 or 2 fails it does not go in. The full test of G5 (#1441) is then run again with both options.

## Result so far (2027-01-01)

Landing, the Americans, seeds 195 to 206, 600 s, 12 battles each way at `cabba8b1`:

|                            | Won      | Lead | After the flight the main objective falls within 180 s |
| -------------------------- | -------- | ---- | ------------------------------------------------------ |
| without flights            | 1 of 12  | -567 |                                                        |
| `sizedDrop`                | 9 of 12  | +242 | 6 of 12                                                |
| `sizedDrop` and `twoSides` | 10 of 12 | +225 | 9 of 12                                                |

- Mark 1 is passed on these landings. The flights help there. That the Americans lose the landing with them (#1441, seeds 183 to 186) is not the rule: those four battles were a bad draw.
- Mark 3 points the right way, and 12 battles do not prove it.
- Mark 2, the other maps, is open. Ivan stopped the large batches ("just do one test not 50"). One battle on strongpoint 195: the flight takes C at 50 s, B falls at 220 s, and the Americans hold both at the end. One on countryside 195: won without a flight.
- Mark 4 was checked on landing 185 for 200 s with the option omitted: the same battle as on `b4f67653`.

## Switched on (2027-01-01)

Ivan, on a card that named 16% more men lost and 9% slower steps in the full test (#1441): "Yes, switch it on". What is on is what changes a battle: `sizedDrop` and `twoSides`. The records and comparisons of steps a to i (`g5Assessment` and what hangs on it) change no battle and cost 3% of a step, so they stay opt in.
